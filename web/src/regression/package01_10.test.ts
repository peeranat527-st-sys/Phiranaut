/**
 * Package 01.10 — story range of grid lines (schema v9) and the AutoCAD-like Draw Grid tool.
 * Hand checks = docs/handoff/PACKAGE_01_10_STORY_GRIDS_SPEC.md §5:
 *  1. stories BASE −1.0, GF 0, 2F 3.2, ROOF 6.4; grid CP range GF→2F: applies on GF and 2F, not on BASE / ROOF
 *  2. range given upside down (2F→GF) = same result
 *  3. a story added inside the range (MEZZ +1.6) is covered
 *  4. delete a range end: 2F deleted → GF→MEZZ (with MEZZ) or GF→GF (without)
 *  5. column / node on a grid that does not apply to the story → error, nothing created
 *  6. two clicks (1 234, 5 049) → (8 000, 5 300): |dx| 6 766 ≥ |dy| 251 → Y line; 50 mm step → y = 5 050
 *  7. offset B (x = 4 000) by 1.5 m → X line at 5 500 with the next free label
 *  8. migration v8 → v9: every grid line gets storyRange null, nothing else changes
 */
import { describe, expect, it } from 'vitest';
import {
  addGridLine, gridAppliesTo, gridIntersections, gridLineFromPoints, gridsOnStory, lastGridLine, nearestParallel,
  offsetGridLine, requireGridOnStory, setGridStoryRange, snapGridDrawPoint, snapToGrid, storyRangeText, coordsFromSpacings, setGrid,
} from '../core/model/grid';
import { ensureNode, ensureNodeAtGrid } from '../core/model/nodes';
import { createProject } from '../core/model/project';
import { migrate, parseProjectWithReport, serializeProject } from '../core/model/serialize';
import { SCHEMA_VERSION, type Project } from '../core/model/schema';
import { addStory, deleteStory } from '../core/model/story';
import { generateBeams, generateColumns } from '../core/model/members';
import { slabBays } from '../core/model/slabs';
import { validateProject } from '../core/validation/validate';
import { planView, elevationView } from '../render/views2d';
import { buildDemoProject } from '../core/demo/demoModel';

const sid = (p: Project, name: string) => p.stories.find(s => s.name === name)!.id;
const g = (p: Project, axis: 'x' | 'y', label: string) => p.grids[axis].find(q => q.label === label)!;

/** Benchmark-like project: grids A 0 / B 4 m, 1 0 / 2 4 m, plus CP at y = −5.5 m limited to GF → 2F. */
function house(): Project {
  let p = createProject({ name: 'grid ranges' });
  p = setGrid(p, 'x', coordsFromSpacings([4000]));
  p = setGrid(p, 'y', coordsFromSpacings([4000]));
  for (const [n, e] of [['BASE', -1000], ['GF', 0], ['2F', 3200], ['ROOF', 6400]] as const) p = addStory(p, n, e);
  p = addGridLine(p, 'y', -5500, 'CP', { from: sid(p, 'GF'), to: sid(p, '2F') });
  return p;
}

describe('Package 01.10 — grid story range (schema v9)', () => {
  it('schema is v9 and new lines default to every story', () => {
    expect(SCHEMA_VERSION).toBe(9);
    const p = house();
    expect(g(p, 'x', 'A').storyRange).toBeNull();
    expect(storyRangeText(p, g(p, 'x', 'A'))).toBe('ทุกชั้น');
    expect(storyRangeText(p, g(p, 'y', 'CP'))).toBe('GF – 2F');
  });

  it('hand check 1: CP applies on GF and 2F only', () => {
    const p = house(), cp = g(p, 'y', 'CP');
    expect(['BASE', 'GF', '2F', 'ROOF'].map(n => gridAppliesTo(p, cp, sid(p, n)))).toEqual([false, true, true, false]);
    expect(gridAppliesTo(p, cp, null)).toBe(true); // a node off the story levels sees every line
    expect(gridsOnStory(p, 'y', sid(p, 'ROOF')).map(q => q.label)).toEqual(['1', '2']);
    expect(gridsOnStory(p, 'y', sid(p, 'GF')).map(q => q.label)).toEqual(['CP', '1', '2']);
    expect(gridIntersections(p, sid(p, 'ROOF'))).toHaveLength(4);
    expect(gridIntersections(p, sid(p, 'GF'))).toHaveLength(6);
    expect(snapToGrid(p, 10, -5480, 400, sid(p, 'ROOF'))).toBeNull();
    expect(snapToGrid(p, 10, -5480, 400, sid(p, 'GF'))?.gy.label).toBe('CP');
  });

  it('hand check 2: an upside-down range gives the same result', () => {
    let p = house();
    p = setGridStoryRange(p, g(p, 'y', 'CP').id, { from: sid(p, '2F'), to: sid(p, 'GF') });
    const cp = g(p, 'y', 'CP');
    expect(['BASE', 'GF', '2F', 'ROOF'].map(n => gridAppliesTo(p, cp, sid(p, n)))).toEqual([false, true, true, false]);
    expect(storyRangeText(p, cp)).toBe('GF – 2F');
  });

  it('hand check 3: a story added inside the range is covered', () => {
    const p = addStory(house(), 'MEZZ', 1600);
    expect(gridAppliesTo(p, g(p, 'y', 'CP'), sid(p, 'MEZZ'))).toBe(true);
  });

  it('hand check 4: deleting a range end shrinks the range (or clears it)', () => {
    const withMezz = deleteStory(addStory(house(), 'MEZZ', 1600), sid(addStory(house(), 'MEZZ', 1600), '2F'));
    expect(storyRangeText(withMezz, g(withMezz, 'y', 'CP'))).toBe('GF – MEZZ');
    const p = house();
    const q = deleteStory(p, sid(p, '2F'));
    expect(storyRangeText(q, g(q, 'y', 'CP'))).toBe('GF');
    const r = deleteStory(q, sid(q, 'GF'));
    expect(g(r, 'y', 'CP').storyRange).toBeNull();
    expect(validateProject(r).some(i => i.code === 'INVALID_GRID_STORY_RANGE')).toBe(false);
  });

  it('hand check 5: a grid that does not apply to the story cannot be used there', () => {
    const p = house();
    expect(() => requireGridOnStory(p, g(p, 'y', 'CP'), sid(p, 'ROOF'))).toThrow(/CP ใช้เฉพาะชั้น GF – 2F/);
    expect(() => ensureNodeAtGrid(p, g(p, 'x', 'A').id, g(p, 'y', 'CP').id, sid(p, 'ROOF'))).toThrow(/CP/);
    expect(ensureNodeAtGrid(p, g(p, 'x', 'A').id, g(p, 'y', 'CP').id, sid(p, 'GF')).created).toBe(true);
  });

  it('a node gets a grid reference only from lines that apply at its level', () => {
    const p = house();
    const roof = ensureNode(p, { x: 0, y: -5500, z: 6400 });
    expect(roof.project.nodes.at(-1)!.grid).toEqual({ x: g(p, 'x', 'A').id, y: null });
    const gf = ensureNode(p, { x: 0, y: -5500, z: 0 });
    expect(gf.project.nodes.at(-1)!.grid).toEqual({ x: g(p, 'x', 'A').id, y: g(p, 'y', 'CP').id });
  });

  it('generators, slab bays and 2D views use the lines of the story only', () => {
    const demo = buildDemoProject();
    let p: Project = { ...house(), materials: demo.materials, sections: demo.sections };
    const d = { sectionId: p.sections[0].id, materialId: p.sections[0].materialId };
    const roofBeams = generateBeams(p, sid(p, 'ROOF'), d).members.length;
    const gfBeams = generateBeams(p, sid(p, 'GF'), d).members.length;
    expect(roofBeams).toBe(4); // 2 × 2 grid → 4 beams
    expect(gfBeams).toBe(7); // + CP line (1) + A/B from CP to 1 (2)
    // columns need both lines on the story below and above: CP only between GF and 2F
    p = generateColumns(p, d);
    const cols = p.members.filter(m => m.type === 'column');
    expect(cols).toHaveLength(4 * 3 + 2); // A/B × 1/2 on 3 story pairs + A/B × CP on GF→2F
    expect(slabBays(p, sid(p, 'ROOF'))).toHaveLength(1);
    expect(slabBays(p, sid(p, 'GF'))).toHaveLength(2);
    expect(planView(p, sid(p, 'ROOF')).datums.map(x => x.label).sort()).toEqual(['1', '2', 'A', 'B']);
    expect(planView(p, sid(p, '2F')).datums.map(x => x.label)).toContain('CP');
    const cp = elevationView(p, 'x', g(p, 'x', 'A').id).datums.find(x => x.label === 'CP')!;
    expect(cp.a[1]).toBeGreaterThanOrEqual(-1000); // drawn over GF→2F (+ margin), not the whole height
    expect(cp.b[1]).toBeLessThan(6400);
  });

  it('validation: invalid range and a node referencing a line outside its range (TS = Python rules)', () => {
    let p = house();
    p = { ...p, grids: { ...p.grids, y: p.grids.y.map(q => (q.label === 'CP' ? { ...q, storyRange: { from: 'ST-99', to: sid(p, 'GF') } } : q)) } };
    expect(validateProject(p).filter(i => i.code === 'INVALID_GRID_STORY_RANGE')).toHaveLength(1);
    expect(gridAppliesTo(p, g(p, 'y', 'CP'), sid(p, 'ROOF'))).toBe(true); // missing story → never hides the line silently
    let q = house();
    q = ensureNodeAtGrid(q, g(q, 'x', 'A').id, g(q, 'y', 'CP').id, sid(q, 'GF')).project;
    q = setGridStoryRange(q, g(q, 'y', 'CP').id, { from: sid(q, '2F'), to: sid(q, 'ROOF') });
    expect(validateProject(q).filter(i => i.code === 'GRID_REF_OUTSIDE_STORY_RANGE')).toHaveLength(1);
  });

  it('setGridStoryRange refuses unknown stories', () => {
    const p = house();
    expect(() => setGridStoryRange(p, g(p, 'y', 'CP').id, { from: 'ST-99', to: 'ST-01' })).toThrow(/ST-99/);
    expect(() => addGridLine(p, 'x', 9000, 'Z', { from: 'ST-99', to: 'ST-01' })).toThrow(/ST-99/);
  });
});

describe('Package 01.10 — Draw Grid (AutoCAD-like)', () => {
  it('hand check 6: ortho rule and the 50 mm step', () => {
    expect(gridLineFromPoints({ x: 1234, y: 5049 }, { x: 8000, y: 5300 })).toEqual({ axis: 'y', coord: 5049 });
    expect(gridLineFromPoints({ x: 1234, y: 5049 }, { x: 1300, y: 9000 })).toEqual({ axis: 'x', coord: 1234 });
    const p = house();
    expect(snapGridDrawPoint(p, 1234, 5049, sid(p, 'GF'), 400)).toEqual({ x: 1250, y: 5050, snap: '' });
    // near a grid line → that coordinate; near an intersection → the intersection
    expect(snapGridDrawPoint(p, 3900, 2010, sid(p, 'GF'), 400)).toEqual({ x: 4000, y: 2000, snap: 'กริด B' });
    expect(snapGridDrawPoint(p, 3900, 3880, sid(p, 'GF'), 400)).toMatchObject({ x: 4000, y: 4000 });
    // CP is not on ROOF: no snap to it there
    expect(snapGridDrawPoint(p, 2010, -5460, sid(p, 'ROOF'), 400)).toEqual({ x: 2000, y: -5450, snap: '' });
  });

  it('hand check 7: offset B by 1.5 m → X 5 500, next free label, same range', () => {
    let p = house();
    p = offsetGridLine(p, g(p, 'x', 'B').id, 1500);
    const n = lastGridLine(p, 'x');
    expect(n.coord).toBe(5500);
    expect(n.label).toBe('C');
    p = offsetGridLine(p, g(p, 'y', 'CP').id, -1000, 'CP2');
    expect(lastGridLine(p, 'y')).toMatchObject({ label: 'CP2', coord: -6500 });
    expect(storyRangeText(p, lastGridLine(p, 'y'))).toBe('GF – 2F');
    expect(() => offsetGridLine(p, g(p, 'x', 'B').id, 0)).toThrow();
    expect(() => offsetGridLine(p, g(p, 'x', 'A').id, 4000)).toThrow(/อยู่แล้ว/); // lands on B
  });

  it('nearest parallel line for the dimension readout (story aware)', () => {
    const p = house();
    expect(nearestParallel(p, 'y', 5050, sid(p, 'GF'))).toMatchObject({ line: { label: '2' }, distance: 1050 });
    expect(nearestParallel(p, 'y', -5000, sid(p, 'ROOF'))!.line.label).toBe('1');
    expect(nearestParallel(p, 'y', -5000, sid(p, 'GF'))!.line.label).toBe('CP');
  });
});

describe('Package 01.10 — migration v8 → v9 (hand check 8)', () => {
  it('every grid line gets storyRange null and the file round-trips', () => {
    const p = house();
    const v8 = JSON.parse(serializeProject(p));
    v8.schemaVersion = 8;
    for (const ax of ['x', 'y']) for (const line of v8.grids[ax]) delete line.storyRange;
    const m = migrate(v8) as { schemaVersion: number; grids: { x: { storyRange: unknown }[]; y: { storyRange: unknown }[] } };
    expect(m.schemaVersion).toBe(9);
    expect([...m.grids.x, ...m.grids.y].every(q => q.storyRange === null)).toBe(true);
    const r = parseProjectWithReport(JSON.stringify(v8));
    expect(r.migratedFrom).toBe(8);
    expect(r.unknownFields).toEqual([]);
    expect(r.project.nodes).toEqual(p.nodes);
    // v9 round trip keeps the range
    const back = parseProjectWithReport(serializeProject(p)).project;
    expect(g(back, 'y', 'CP').storyRange).toEqual(g(p, 'y', 'CP').storyRange);
  });
});
