/**
 * Package 01.4 — modelling workflows studied from Revit Structure.
 * Hand checks (demo: columns 400×400 × 3 m, beams 250×500, spans 4 m (x) and 5 m (y)):
 *  - column volume 0.4 × 0.4 × 3 = 0.48 m³ → 36 columns = 17.28 m³
 *  - beams per story: 9 × 4 m + 8 × 5 m = 76 m → 3 stories = 228 m
 *  - beam volume 0.25 × 0.5 × 228 = 28.5 m³
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { sampleMaterials } from '../core/library/materials';
import { addSection } from '../core/library/sections';
import { setGrid } from '../core/model/grid';
import { createBeamByCoords, deleteMembers, generateColumns } from '../core/model/members';
import { beamUsage, copyToStories, memberSchedule, selectSimilar, toCsv, usageContext } from '../core/model/modeling';
import { createProject } from '../core/model/project';
import type { Beam, Project } from '../core/model/schema';
import { setStories } from '../core/model/story';
import { validateProject } from '../core/validation/validate';

const D = { sectionId: 'SEC-B', materialId: 'MAT-C24' };
const sid = (p: Project, name: string) => p.stories.find(s => s.name === name)!.id;

/** 8 m × 5 m bay, columns at the corners, girders on x = 0 / 8 m split at mid-span, one secondary beam. */
function bay() {
  let p = createProject({ name: 'bay' });
  p = { ...p, materials: sampleMaterials() };
  p = setGrid(p, 'x', [0, 8000]);
  p = setGrid(p, 'y', [0, 5000]);
  p = setStories(p, [{ name: 'Base', elevation: 0 }, { name: 'L1', elevation: 3000 }]);
  p = addSection(p, { id: 'SEC-B', name: 'B', shape: 'rect', dims: { b: 250, h: 500 }, materialId: 'MAT-C24' });
  p = generateColumns(p, D);
  const ids: Record<string, string> = {};
  const beam = (k: string, a: [number, number], b: [number, number]) => {
    const r = createBeamByCoords(p, [a[0], a[1], 3000], [b[0], b[1], 3000], D);
    p = r.project; ids[k] = r.id;
  };
  beam('g1a', [0, 0], [0, 2500]); beam('g1b', [0, 2500], [0, 5000]);
  beam('g2a', [8000, 0], [8000, 2500]); beam('g2b', [8000, 2500], [8000, 5000]);
  beam('gx1', [0, 0], [8000, 0]); beam('gx2', [0, 5000], [8000, 5000]);
  beam('sec', [0, 2500], [8000, 2500]);
  beam('cant', [8000, 5000], [10000, 5000]);
  beam('free', [20000, 0], [24000, 0]);
  return { p, ids };
}

const usage = (p: Project, id: string) => beamUsage(p, p.members.find(m => m.id === id) as Beam);

describe('Package 01.4: structural usage (derived from topology, Revit-style)', () => {
  it('every demo beam sits on columns at both ends → girder', () => {
    const p = buildDemoProject();
    const ctx = usageContext(p);
    const beams = p.members.filter((m): m is Beam => m.type === 'beam');
    expect(beams).toHaveLength(51);
    expect(new Set(beams.map(b => beamUsage(p, b, ctx)))).toEqual(new Set(['girder']));
  });

  it('a girder split at mid-span stays a girder; the beam framing into it is secondary', () => {
    const { p, ids } = bay();
    for (const k of ['g1a', 'g1b', 'g2a', 'g2b', 'gx1', 'gx2']) expect(usage(p, ids[k]), k).toBe('girder');
    expect(usage(p, ids.sec)).toBe('secondary');
  });

  it('one free end → cantilever; no support at all → unsupported', () => {
    const { p, ids } = bay();
    expect(usage(p, ids.cant)).toBe('cantilever');
    expect(usage(p, ids.free)).toBe('unsupported');
  });

  it('a restraint counts as a primary support (01.5 review M04: it must reference a boundary condition fixing Uz)', () => {
    const { p, ids } = bay();
    const b = p.members.find(m => m.id === ids.free)!;
    const q = { ...p, future: { ...p.future, boundaryConditions: [{ id: 'BC-FIX', name: 'fixed', dof: [true, true, true, true, true, true] }] }, nodes: p.nodes.map(n => (n.id === b.startNode || n.id === b.endNode ? { ...n, restraintId: 'BC-FIX' } : n)) };
    expect(usage(q, ids.free)).toBe('girder');
  });
});

describe('Package 01.4: select all instances', () => {
  it('same type + section in the whole project, or on the same story', () => {
    const p = buildDemoProject();
    const f2 = sid(p, 'Floor 2');
    const one = p.members.find(m => m.type === 'beam' && m.storyId === f2)!;
    expect(selectSimilar(p, [one.id], 'project')).toHaveLength(51);
    const onStory = selectSimilar(p, [one.id], 'story');
    expect(onStory).toHaveLength(17);
    expect(onStory.every(id => (p.members.find(m => m.id === id) as Beam).storyId === f2)).toBe(true);
    const col = p.members.find(m => m.type === 'column')!;
    expect(selectSimilar(p, [col.id, one.id], 'project')).toHaveLength(87);
  });
});

describe('Package 01.4: copy to stories (Paste Aligned to Selected Levels)', () => {
  it('copies Floor 2 beams to Floor 3 after they were deleted there; same plan, new story', () => {
    let p = buildDemoProject();
    const f2 = sid(p, 'Floor 2'), f3 = sid(p, 'Floor 3');
    const f3beams = p.members.filter(m => m.type === 'beam' && m.storyId === f3).map(m => m.id);
    p = deleteMembers(p, f3beams);
    const src = p.members.filter(m => m.type === 'beam' && m.storyId === f2).map(m => m.id);
    const r = copyToStories(p, src, [f3]);
    expect(r.report.fromStoryId).toBe(f2);
    expect(r.ids).toHaveLength(17);
    expect(r.report.perStory[0].skippedDuplicates).toEqual([]);
    expect(r.ids.every(id => (r.project.members.find(m => m.id === id) as Beam).storyId === f3)).toBe(true);
    expect(r.project.nodes).toHaveLength(p.nodes.length); // snapped to the existing Floor 3 nodes
    expect(validateProject(r.project).filter(i => i.severity === 'error')).toEqual([]);
  });

  it('existing members are skipped and reported; a column copied above the roof is refused', () => {
    const p = buildDemoProject();
    const f2 = sid(p, 'Floor 2'), f3 = sid(p, 'Floor 3'), roof = sid(p, 'Roof');
    const cols = p.members.filter(m => m.type === 'column' && m.baseStoryId === f2).map(m => m.id);
    const r = copyToStories(p, cols, [f3, roof]);
    expect(r.ids).toEqual([]);
    expect(r.report.perStory).toEqual([{ storyId: f3, created: [], skippedDuplicates: cols }]);
    expect(r.report.refused).toHaveLength(1);
    expect(r.report.refused[0].storyId).toBe(roof);
    expect(r.project.members).toHaveLength(p.members.length);
  });

  it('the source story itself is refused; a selection off the story levels is copied keeping its height (Package 01.5)', () => {
    const { p, ids } = bay();
    const l1 = sid(p, 'L1');
    expect(copyToStories(p, [ids.sec], [l1]).report.refused[0].reason).toBe('เป็นชั้นต้นทาง');
    // beam at +1500 between Base (0) and L1 (3000): reference story = Base, copy to L1 lands at +4500
    const q = createBeamByCoords(p, [0, 0, 1500], [8000, 0, 1500], D);
    const r = copyToStories(q.project, [q.id], [l1]);
    expect(r.report.fromStoryId).toBe(sid(p, 'Base'));
    expect(r.report.refused).toEqual([]);
    const c = r.project.members.find(m => m.id === r.ids[0])!;
    const n = r.project.nodes.find(x => x.id === c.startNode)!;
    expect(n.z).toBe(4500);
    expect(n.storyId).toBeNull();
  });

  it('below the lowest story: the lowest story is the reference; a named reference story is used as given (01.5 review M03)', () => {
    const { p } = bay();
    // pile-like member from −500 to +500 below/through Base (0)
    const q = createBeamByCoords(p, [0, 0, -500], [8000, 0, 500], D);
    const r = copyToStories(q.project, [q.id], [sid(p, 'L1')]);
    expect(r.report.fromStoryId).toBe(sid(p, 'Base'));
    const c = r.project.members.find(m => m.id === r.ids[0])!;
    const zs = [c.startNode, c.endNode].map(id => r.project.nodes.find(n => n.id === id)!.z).sort((x, y) => x - y);
    expect(zs).toEqual([2500, 3500]);
    // explicit reference story: L1 → Base would move by −3000; unknown id → error
    const r2 = copyToStories(q.project, [q.id], [sid(p, 'Base')], sid(p, 'L1'));
    expect(r2.report.refused).toEqual([]);
    expect(() => copyToStories(q.project, [q.id], [sid(p, 'L1')], 'NOPE')).toThrow(/ไม่พบชั้นอ้างอิง/);
  });
});

describe('Package 01.4: member schedule', () => {
  it('totals by section match the hand check', () => {
    const { rows, groups } = memberSchedule(buildDemoProject());
    expect(rows).toHaveLength(87);
    expect(rows[0].type).toBe('column');
    const col = groups.find(g => g.type === 'column')!, beam = groups.find(g => g.type === 'beam')!;
    expect(col.count).toBe(36);
    expect(col.volume / 1e9).toBeCloseTo(17.28, 9);
    expect(beam.count).toBe(51);
    expect(beam.length / 1000).toBeCloseTo(228, 9);
    expect(beam.volume / 1e9).toBeCloseTo(28.5, 9);
    expect(rows.find(r => r.type === 'beam')!.usage).toBe('girder');
  });

  it('a pending section makes the group volume pending (NaN), not zero', () => {
    let p = buildDemoProject();
    p = { ...p, sections: p.sections.map(s => (s.id === 'SEC-B250' ? { ...s, dims: { b: 0, h: 500 } } : s)) };
    const beam = memberSchedule(p).groups.find(g => g.type === 'beam')!;
    expect(beam.volume).toBeNaN();
    expect(beam.length / 1000).toBeCloseTo(228, 9);
  });

  it('CSV quotes commas, quotes and new lines', () => {
    expect(toCsv(['a', 'b'], [['x,y', 'say "hi"'], [1, 'l1\nl2']])).toBe('a,b\r\n"x,y","say ""hi"""\r\n1,"l1\nl2"');
  });
});
