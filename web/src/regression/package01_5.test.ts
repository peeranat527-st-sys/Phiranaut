/**
 * Package 01.5 — schema v4 (Founder approved 2026-12-11).
 * Hand checks (demo beams 250 × 500, spans 4000 mm along X):
 *  - cardinal 8 (top centre): node line on the top face → centroid 250 mm below the node line
 *  - cardinal 1 (bottom left): centroid +125 local y, +250 local z from the node line
 *  - level offsets start 0 / end +3000 on a 4000 mm span: physical length √(4000² + 3000²) = 5000 mm,
 *    volume 0.25 × 0.5 × 5 = 0.625 m³ (was 0.5 m³)
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { sampleMaterials } from '../core/library/materials';
import { addSection } from '../core/library/sections';
import { setGrid } from '../core/model/grid';
import { importLegacyModel } from '../core/model/legacyImport';
import { BEAM_V4_DEFAULTS, createBeamByCoords, memberClearLength, memberPhysicalLength, memberVolume, updateBeams } from '../core/model/members';
import { beamUsage, derivedBeamUsage, memberSchedule } from '../core/model/modeling';
import { cardinalShift, physicalLine } from '../core/model/physical';
import { createProject } from '../core/model/project';
import type { Beam, Member, Project } from '../core/model/schema';
import { SCHEMA_VERSION } from '../core/model/schema';
import { parseProjectWithReport, serializeProject } from '../core/model/serialize';
import { setStories } from '../core/model/story';
import { memberRenderSpec } from '../render/memberSpec';
import * as memberLocalAxesMod from '../core/coords/transform';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const beams = (p: Project) => p.members.filter((m): m is Beam => m.type === 'beam');
/** a demo beam spanning 4000 mm along X */
function xBeam(p: Project): Beam {
  const n = new Map(p.nodes.map(q => [q.id, q]));
  return beams(p).find(b => Math.abs(n.get(b.endNode)!.x - n.get(b.startNode)!.x) === 4000 && n.get(b.endNode)!.y === n.get(b.startNode)!.y)!;
}

describe('schema v4', () => {
  it('version 8 (review M-06); new beams get cardinal point 8, no override, zero level offsets', () => {
    expect(SCHEMA_VERSION).toBe(9);
    const p = buildDemoProject();
    expect(p.schemaVersion).toBe(9);
    expect(beams(p).every(b => b.cardinalPoint === 8 && b.usageOverride === null && b.levelOffsets.start === 0 && b.levelOffsets.end === 0)).toBe(true);
    expect(BEAM_V4_DEFAULTS.cardinalPoint).toBe(8);
  });

  it('v3 files migrate to v4 keeping the old geometry (cardinal 10) and unknown fields', () => {
    const v3 = JSON.parse(serializeProject(buildDemoProject()));
    v3.schemaVersion = 3;
    for (const m of v3.members) { delete m.usageOverride; delete m.levelOffsets; delete m.cardinalPoint; }
    v3.members[0].vendorTag = 'keep-me';
    const r = parseProjectWithReport(JSON.stringify(v3)) as Any;
    expect(r.migratedFrom).toBe(3);
    expect(r.project.schemaVersion).toBe(9);
    const bs = r.project.members.filter((m: Any) => m.type === 'beam');
    expect(bs.every((b: Any) => b.cardinalPoint === 10 && b.usageOverride === null && b.levelOffsets.start === 0 && b.levelOffsets.end === 0)).toBe(true);
    expect(r.project.members.filter((m: Any) => m.type === 'column').some((c: Any) => 'cardinalPoint' in c)).toBe(false);
    expect(r.project.members[0].vendorTag).toBe('keep-me');
    expect(r.unknownFields).toContain('members[0].vendorTag');
  });

  it('v4 round trip is lossless', () => {
    let p = buildDemoProject();
    const b = xBeam(p);
    p = updateBeams(p, [b.id], { cardinalPoint: 3, usageOverride: 'secondary', levelOffsets: { start: -100, end: 200 } });
    const back = parseProjectWithReport(serializeProject(p)).project;
    expect(back).toEqual(p);
  });

  it('out-of-range cardinal point or unknown usage is refused by the file schema', () => {
    for (const bad of [{ cardinalPoint: 0 }, { cardinalPoint: 12 }, { cardinalPoint: 8.5 }, { usageOverride: 'unsupported' }]) {
      const doc = JSON.parse(serializeProject(buildDemoProject()));
      Object.assign(doc.members.find((m: Any) => m.type === 'beam'), bad);
      expect(() => parseProjectWithReport(JSON.stringify(doc)), JSON.stringify(bad)).toThrow();
    }
  });

  it('legacy import keeps the centroid on the analytical line (cardinal 10)', () => {
    const legacy = {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 4, y: 0, z: 0 }],
      members: [{ id: 1, i: 1, j: 2, sec: 'S1' }],
      sections: { S1: { b: 0.25, h: 0.5 } },
    };
    const { project } = importLegacyModel(legacy as Any);
    expect(beams(project)).toHaveLength(1);
    expect(beams(project)[0].cardinalPoint).toBe(10);
  });
});

describe('cardinal point (insertion point)', () => {
  it('shift of the centroid from the node line, local (y, z)', () => {
    expect(cardinalShift(8, 250, 500)).toEqual([0, -250]);
    expect(cardinalShift(2, 250, 500)).toEqual([0, 250]);
    expect(cardinalShift(1, 250, 500)).toEqual([125, 250]);
    expect(cardinalShift(9, 250, 500)).toEqual([-125, -250]);
    expect(cardinalShift(5, 250, 500)).toEqual([0, 0]);
    expect(cardinalShift(10, 250, 500)).toEqual([0, 0]);
    expect(cardinalShift(11, 250, 500)).toEqual([0, 0]);
  });

  it('demo beam with cardinal 8 is drawn with its top face on the story level; analytical line unchanged', () => {
    const p = buildDemoProject();
    const b = xBeam(p);
    const n = new Map(p.nodes.map(q => [q.id, q]));
    const a = n.get(b.startNode)!, e = n.get(b.endNode)!;
    const spec = memberRenderSpec(b, a, e, p.sections.find(s => s.id === b.sectionId)) as Any;
    expect(spec.kind).toBe('solid');
    expect(spec.mid[2]).toBeCloseTo(a.z - 250, 9); // centroid 250 below → top face at the level
    expect(spec.start).toEqual([a.x, a.y, a.z]); // analytical
    expect(spec.end).toEqual([e.x, e.y, e.z]);
    // same beam at cardinal 10 is centred on the line
    const c = memberRenderSpec({ ...b, cardinalPoint: 10 }, a, e, p.sections.find(s => s.id === b.sectionId)) as Any;
    expect(c.mid[2]).toBeCloseTo(a.z, 9);
  });

  it('the shift follows the member local axes (rotation 90°)', () => {
    const b = { type: 'beam', rotation: Math.PI / 2, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 8 } as unknown as Beam;
    const pl = physicalLine(b, [0, 0, 0], [4000, 0, 0], 250, 500)!;
    // local axes after rotating 90° about the member axis; the centroid must sit at −250 along local z
    const { memberLocalAxes } = memberLocalAxesMod;
    const ax = memberLocalAxes([0, 0, 0], [4000, 0, 0], Math.PI / 2);
    expect(pl.start[0]).toBeCloseTo(-250 * ax.z[0], 9);
    expect(pl.start[1]).toBeCloseTo(-250 * ax.z[1], 9);
    expect(pl.start[2]).toBeCloseTo(-250 * ax.z[2], 9);
    expect(Math.hypot(...pl.start)).toBeCloseTo(250, 9);
    expect(Math.abs(ax.z[2])).toBeLessThan(1e-9); // z is horizontal after the rotation, so the shift is horizontal
  });
});

describe('level offsets', () => {
  it('raising one end gives a sloped physical beam: length 5000, volume 0.625 m³', () => {
    let p = buildDemoProject();
    const b = xBeam(p);
    const v0 = memberVolume(p, b);
    expect(v0 / 1e9).toBeCloseTo(0.5, 9);
    p = updateBeams(p, [b.id], { levelOffsets: { end: 3000 } });
    const nb = p.members.find(m => m.id === b.id)!;
    expect(memberPhysicalLength(p, nb)).toBeCloseTo(5000, 9);
    expect(memberClearLength(p, nb)).toBeCloseTo(5000, 9);
    expect(memberVolume(p, nb) / 1e9).toBeCloseTo(0.625, 9);
    // analytical nodes did not move
    expect(p.nodes).toEqual(buildDemoProject().nodes);
  });

  it('equal offsets move the whole beam (drop beam / raised beam) without changing its length', () => {
    let p = buildDemoProject();
    const b = xBeam(p);
    p = updateBeams(p, [b.id], { levelOffsets: { start: -300, end: -300 } });
    const nb = p.members.find(m => m.id === b.id)!;
    const n = new Map(p.nodes.map(q => [q.id, q]));
    const spec = memberRenderSpec(nb, n.get(nb.startNode), n.get(nb.endNode), p.sections.find(s => s.id === nb.sectionId)) as Any;
    expect(spec.mid[2]).toBeCloseTo(n.get(nb.startNode)!.z - 300 - 250, 9);
    expect(memberPhysicalLength(p, nb)).toBeCloseTo(4000, 9);
  });

  it('refuses non-numeric offsets; a short beam with a raised end gets its sloped length', () => {
    let p = createProject({ name: 'lo' });
    p = { ...p, materials: sampleMaterials() };
    p = setGrid(p, 'x', [0, 1000]);
    p = setGrid(p, 'y', [0]);
    p = setStories(p, [{ name: 'Base', elevation: 0 }, { name: 'L1', elevation: 3000 }]);
    p = addSection(p, { id: 'SEC-B', name: 'B', shape: 'rect', dims: { b: 250, h: 500 }, materialId: 'MAT-C24' });
    const r = createBeamByCoords(p, [0, 0, 3000], [1000, 0, 3000], { sectionId: 'SEC-B', materialId: 'MAT-C24' });
    p = r.project;
    expect(() => updateBeams(p, [r.id], { levelOffsets: { start: NaN } })).toThrow(/ตัวเลข/);
    p = updateBeams(p, [r.id], { levelOffsets: { start: 0, end: 0 } });
    const withOffsets = updateBeams(p, [r.id], { levelOffsets: { end: 500 } });
    expect(memberPhysicalLength(withOffsets, withOffsets.members.find(m => m.id === r.id)!)).toBeCloseTo(Math.hypot(1000, 500), 9);
  });
});

describe('updateBeams', () => {
  it('applies to beams only; columns in the selection are unchanged; no beam → error', () => {
    const p = buildDemoProject();
    const col = p.members.find(m => m.type === 'column')!;
    const b = xBeam(p);
    const q = updateBeams(p, [col.id, b.id], { cardinalPoint: 2 });
    expect(q.members.find(m => m.id === col.id)).toEqual(col);
    expect((q.members.find(m => m.id === b.id) as Beam).cardinalPoint).toBe(2);
    expect(() => updateBeams(p, [col.id], { cardinalPoint: 2 })).toThrow(/ไม่ได้เลือกคาน/);
    expect(() => updateBeams(p, [b.id], { cardinalPoint: 12 as Any })).toThrow(/1–11/);
    expect(() => updateBeams(p, [b.id], { usageOverride: 'unsupported' as Any })).toThrow();
  });
});

describe('structural usage override', () => {
  it('the override wins; the derived value is still available; schedule marks it', () => {
    let p = buildDemoProject();
    const b = xBeam(p);
    const derived = derivedBeamUsage(p, b);
    expect(derived).toBe('girder');
    p = updateBeams(p, [b.id], { usageOverride: 'secondary' });
    const nb = p.members.find(m => m.id === b.id) as Beam;
    expect(beamUsage(p, nb)).toBe('secondary');
    expect(derivedBeamUsage(p, nb)).toBe('girder');
    const row = memberSchedule(p).rows.find(r => r.id === b.id)!;
    expect(row.usage).toBe('secondary');
    expect(row.usageOverridden).toBe(true);
    // back to automatic
    p = updateBeams(p, [b.id], { usageOverride: null });
    expect(beamUsage(p, p.members.find(m => m.id === b.id) as Beam)).toBe('girder');
    expect(memberSchedule(p).rows.find(r => r.id === b.id)!.usageOverridden).toBe(false);
  });
});

describe('generators still give the demo quantities (cardinal point does not change volume)', () => {
  it('36 columns 17.28 m³, beams 28.5 m³', () => {
    const p = buildDemoProject();
    const vol = (t: string) => p.members.filter(m => m.type === t).reduce((a, m) => a + memberVolume(p, m), 0) / 1e9;
    expect(vol('column')).toBeCloseTo(17.28, 6);
    expect(vol('beam')).toBeCloseTo(28.5, 6);
    // generator defaults: every generated beam carries the v4 defaults, every column has none
    expect(p.members.filter(m => m.type === 'beam').every(m => (m as Beam).cardinalPoint === 8 && (m as Beam).usageOverride === null)).toBe(true);
    expect(p.members.filter(m => m.type === 'column').some(m => 'cardinalPoint' in m)).toBe(false);
    expect(p.members.filter(m => m.type === 'column')).toHaveLength(36);
  });
});

// ---------------------------------------------------------------- closeout fixes (01.1–01.4 open items)
import { describeSection } from '../core/library/sections';
import { gridBubbleSize, labelBox } from '../render/labels';

describe('describeSection uses the section-size unit (01.3 open item)', () => {
  const rect = { shape: 'rect' as const, dims: { b: 250, h: 500 } };
  it('mm by default, cm and m when chosen', () => {
    expect(describeSection(rect)).toBe('250 × 500 mm');
    expect(describeSection(rect, { unit: 'cm', digits: 1 })).toBe('25 × 50 cm');
    expect(describeSection(rect, { unit: 'm', digits: 3 })).toBe('0.25 × 0.5 m');
    expect(describeSection({ shape: 'circle', dims: { d: 600 } }, { unit: 'cm', digits: 0 })).toBe('Ø60 cm');
    expect(describeSection({ shape: 'rect', dims: { b: 250 } } as Any)).toBe('250 × ? mm');
  });
});

describe('3D labels (Known Bugs 1 and 4)', () => {
  it('grid bubbles are 0.7 × the smallest grid spacing (100–1200 mm) so neighbours never overlap', () => {
    expect(gridBubbleSize([0, 4000, 8000], [0, 5000])).toBe(1200);
    expect(gridBubbleSize([0, 1000, 2000], [0, 5000])).toBe(700);
    expect(gridBubbleSize([0, 1000, 1200], [])).toBeCloseTo(140, 9);
    expect(gridBubbleSize([0, 50], [])).toBeCloseTo(35, 9); // review m03: no floor
    expect(gridBubbleSize([0], [])).toBe(900);
    for (const sp of [20, 50, 150, 300, 600, 1000, 1700]) expect(gridBubbleSize([0, sp], [])).toBeLessThan(sp);
  });
  it('label box sizes', () => {
    const m = (_f: string, s: string) => s.length * 6;
    expect(labelBox('A', 'bubble', m)).toMatchObject({ w: 24, h: 24 });
    expect(labelBox('B12', 'member', m)).toMatchObject({ w: 22, h: 14 });
    expect(labelBox('Floor 2 +3.00', 'tag', m).w).toBe(13 * 6 + 8);
  });
  it('no drei <Html> is used by the viewport any more', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve, dirname } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const src = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../render/Viewport.tsx'), 'utf8');
    expect(src).not.toMatch(/<Html[\s>]/);
    expect(src).not.toMatch(/\bHtml\b.*from '@react-three\/drei'/);
  });
});

// ---------------------------------------------------------------- Independent Review (Codex) fixes
import { previewMerge, mergeDuplicateNodes, cardinalInDirection } from '../core/model/nodes';
import { validateProject } from '../core/validation/validate';
import { assertMemberIntegrity } from '../core/model/integrity';
import { projectQuantities } from '../core/model/quantities';
import { memberQuantityStatus } from '../core/model/members';
import { copyToStories } from '../core/model/modeling';
import { ownerStory } from '../core/model/story';
import { cardinalPointPending } from '../core/model/physical';

/** one-beam project; nodes off any story/grid */
function oneBeam(a: [number, number, number], b: [number, number, number], beam: Partial<Beam>, opts: { sec?: Any } = {}): Project {
  let p = createProject({ name: 'c01' });
  p = { ...p, materials: sampleMaterials() };
  p = addSection(p, { id: 'SEC-B', name: 'B', shape: 'rect', dims: { b: 250, h: 500 }, materialId: 'MAT-C24', ...(opts.sec ?? {}) });
  const n = (id: string, c: [number, number, number]) => ({ id, x: c[0], y: c[1], z: c[2], storyId: null, grid: { x: null, y: null }, restraintId: null, metadata: {} });
  const m: Beam = { id: 'B-1', type: 'beam', startNode: 'N-1', endNode: 'N-2', sectionId: 'SEC-B', materialId: 'MAT-C24', rotation: 0, offsets: { start: 0, end: 0 }, releaseId: null, metadata: {}, storyId: null, usageOverride: null, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 10, ...beam } as Beam;
  return { ...p, nodes: [n('N-1', a), n('N-2', b)], members: [m] };
}
const codes = (p: Project) => validateProject(p).filter(i => i.severity === 'error').map(i => i.code);

describe('review C01: validation, integrity and quantities use the physical line', () => {
  it('physical line shorter than the offsets → INVALID_OFFSET, integrity refuses, quantity invalid', () => {
    // nodes 3000 apart vertically, end lowered 2500 → physical 500; end offset 1000 > 500
    const p = oneBeam([0, 0, 0], [0, 0, 3000], { levelOffsets: { start: 0, end: -2500 }, offsets: { start: 1000, end: 0 } });
    expect(codes(p)).toContain('INVALID_OFFSET');
    expect(() => assertMemberIntegrity(p)).toThrow(/end offset รวมยาวกว่าชิ้นส่วน/);
    expect(memberQuantityStatus(p, p.members[0])).toBe('invalid');
    expect(projectQuantities(p).status).toBe('blocked');
  });
  it('physical line longer than the analytical one: offsets that fit the physical line are valid (5000 − 4500 = 500 mm)', () => {
    const p = oneBeam([0, 0, 0], [4000, 0, 0], { levelOffsets: { start: 0, end: 3000 }, offsets: { start: 4500, end: 0 } });
    expect(codes(p)).toEqual([]);
    expect(() => assertMemberIntegrity(p)).not.toThrow();
    expect(memberVolume(p, p.members[0]) / 1e9).toBeCloseTo(0.0625, 9); // 0.25 × 0.5 × 0.5
    expect(projectQuantities(p).status).toBe('provisional');
  });
  it('level offsets that collapse the physical line → ZERO_LENGTH_PHYSICAL', () => {
    const p = oneBeam([0, 0, 0], [0, 0, 3000], { levelOffsets: { start: 0, end: -3000 } });
    expect(codes(p)).toContain('ZERO_LENGTH_PHYSICAL');
    expect(() => assertMemberIntegrity(p)).toThrow(/ยาวเป็นศูนย์/);
  });
  it('physical length out of numeric range → NON_FINITE_GEOMETRY', () => {
    const p = oneBeam([0, 0, 0], [4000, 0, 0], { levelOffsets: { start: -1.7e308, end: 1.7e308 } });
    expect(codes(p)).toContain('NON_FINITE_GEOMETRY');
  });
  it('the store gate sees level offset changes (geometryChangedMembers)', async () => {
    const { geometryChangedMembers } = await import('../core/model/integrity');
    const p = buildDemoProject();
    const b = xBeam(p);
    const q = updateBeams(p, [b.id], { levelOffsets: { end: 100 } });
    expect(geometryChangedMembers(p, q)).toContain(b.id);
  });
});

describe('review C02: merge preview compares the v4 beam fields', () => {
  function twin(b2: Partial<Beam>, reversed = false): Project {
    const p = oneBeam([0, 0, 0], [4000, 0, 0], {});
    const n3 = { ...p.nodes[0], id: 'N-3', y: 0.5 };
    const b = { ...p.members[0], id: 'B-2', startNode: reversed ? 'N-2' : 'N-3', endNode: reversed ? 'N-3' : 'N-2', ...b2 } as Beam;
    return { ...p, settings: { ...p.settings, mergeTolerance: 1 }, nodes: [...p.nodes, n3], members: [...p.members, b] };
  }
  it('different level offsets, cardinal point or usage → conflict; merge refuses without a choice', () => {
    const p = twin({ cardinalPoint: 8, levelOffsets: { start: 250, end: 1000 }, usageOverride: 'cantilever' });
    const pv = previewMerge(p);
    expect(pv.memberConflicts).toHaveLength(1);
    expect(pv.memberConflicts[0].differences).toEqual(expect.arrayContaining(['levelOffsets', 'cardinalPoint', 'usageOverride']));
    expect(() => mergeDuplicateNodes(p)).toThrow();
    const key = pv.memberConflicts[0].key;
    const r = mergeDuplicateNodes(p, 1, { members: { [key]: 'B-2' }, nodes: {} });
    expect(r.project.members.map(m => m.id)).toEqual(['B-2']);
    expect((r.project.members[0] as Beam).cardinalPoint).toBe(8);
  });
  it('reversed twin: offsets swap and left/right cardinal points mirror — identical members are not a conflict', () => {
    expect([1, 3, 4, 6, 7, 9, 2, 5, 8, 10, 11].map(c => cardinalInDirection(c, false))).toEqual([3, 1, 6, 4, 9, 7, 2, 5, 8, 10, 11]);
    const same = twin({ cardinalPoint: 3, levelOffsets: { start: 0, end: 0 } }, true);
    const sameP = { ...same, members: [{ ...same.members[0], cardinalPoint: 1, levelOffsets: { start: 0, end: 0 } } as Beam, same.members[1]] };
    expect(previewMerge(sameP).memberConflicts).toEqual([]);
    const lo = twin({ levelOffsets: { start: 100, end: 0 } }, true); // B-2 reversed: its start is B-1's end
    const loP = { ...lo, members: [{ ...lo.members[0], levelOffsets: { start: 0, end: 100 } } as Beam, lo.members[1]] };
    expect(previewMerge(loP).memberConflicts).toEqual([]);
  });
});

describe('review M01: schedule never shows a number for invalid geometry', () => {
  it('negative end offset → status invalid, no volume', () => {
    const p = oneBeam([0, 0, 0], [4000, 0, 0], { offsets: { start: -100, end: 0 } });
    const row = memberSchedule(p).rows[0];
    expect(row.status).toBe('invalid');
    expect(Number.isNaN(row.volume)).toBe(true);
    expect(memberSchedule(p).groups[0].status).toBe('invalid');
  });
});

describe('review M02: cardinal 11 pending for channel and angle (01.8a: centroid 10 is computed)', () => {
  it('flag and validation warning', () => {
    expect(cardinalPointPending(11, 'channel')).toBe(true);
    expect(cardinalPointPending(10, 'angle')).toBe(false); // Package 01.8a: centroid known
    expect(cardinalPointPending(11, 'rect')).toBe(false);
    expect(cardinalPointPending(8, 'channel')).toBe(false);
    const p = oneBeam([0, 0, 0], [4000, 0, 0], { cardinalPoint: 11 }, { sec: { shape: 'channel', dims: { h: 300, b: 100, tw: 6, tf: 10 } } });
    expect(validateProject(p).map(i => i.code)).toContain('CARDINAL_POINT_PENDING');
  });
});

describe('review M03: owner story', () => {
  it('highest story at/below; below every story → lowest', () => {
    let p = createProject({ name: 'o' });
    p = setStories(p, [{ name: 'Base', elevation: 0 }, { name: 'L1', elevation: 3000 }]);
    expect(ownerStory(p, -500)!.name).toBe('Base');
    expect(ownerStory(p, 0)!.name).toBe('Base');
    expect(ownerStory(p, 2990)!.name).toBe('Base');
    expect(ownerStory(p, 3000)!.name).toBe('L1');
    expect(copyToStories).toBeTypeOf('function');
  });
});

describe('review M04: structural usage needs a path to a real support', () => {
  function triangle(withColumn: boolean, bc?: Any): Project {
    let p = createProject({ name: 't' });
    p = { ...p, materials: sampleMaterials() };
    p = addSection(p, { id: 'SEC-B', name: 'B', shape: 'rect', dims: { b: 250, h: 500 }, materialId: 'MAT-C24' });
    const n = (id: string, x: number, y: number, z = 3000, restraintId: string | null = null) => ({ id, x, y, z, storyId: null, grid: { x: null, y: null }, restraintId, metadata: {} });
    const beam = (id: string, a: string, b: string) => ({ id, type: 'beam', startNode: a, endNode: b, sectionId: 'SEC-B', materialId: 'MAT-C24', rotation: 0, offsets: { start: 0, end: 0 }, releaseId: null, metadata: {}, storyId: null, usageOverride: null, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 8 });
    const nodes = [n('A', 0, 0, 3000, bc ? 'BC-1' : null), n('B', 4000, 0), n('C', 0, 3000)];
    const members: Any[] = [beam('B1', 'A', 'B'), beam('B2', 'B', 'C'), beam('B3', 'C', 'A')];
    if (withColumn) { nodes.push(n('G', 0, 0, 0)); members.push({ ...beam('C1', 'G', 'A'), type: 'column', baseStoryId: null, topStoryId: null }); }
    return { ...p, nodes, members, future: { ...p.future, boundaryConditions: bc ? [bc] : [] } } as Project;
  }
  it('a ring of beams with no column or restraint is unsupported, not secondary', () => {
    const p = triangle(false);
    for (const b of beams(p)) expect(derivedBeamUsage(p, b)).toBe('unsupported');
  });
  it('a column at one corner grounds the ring', () => {
    const p = triangle(true);
    const u = Object.fromEntries(beams(p).map(b => [b.id, derivedBeamUsage(p, b)]));
    expect(u.B1).toBe('secondary'); // column at A, carried by B2 at B
    expect(u.B2).toBe('secondary');
  });
  it('a restraint counts only when it references a boundary condition that fixes Uz', () => {
    const missing = triangle(false); missing.nodes[0] = { ...missing.nodes[0], restraintId: 'BC-X' };
    for (const b of beams(missing)) expect(derivedBeamUsage(missing, b)).toBe('unsupported');
    const free = triangle(false, { id: 'BC-1', name: 'roller-x', dof: [true, false, false, false, false, false] });
    for (const b of beams(free)) expect(derivedBeamUsage(free, b)).toBe('unsupported');
    const pin = triangle(false, { id: 'BC-1', name: 'pin', dof: [true, true, true, false, false, false] });
    expect(derivedBeamUsage(pin, beams(pin)[0])).not.toBe('unsupported');
  });
});

describe('review M06 / m01: unknown fields and integer bounds', () => {
  it('"constructor" is kept and reported; "__proto__" is removed and reported as ignored', () => {
    const text = serializeProject(buildDemoProject()).replace('{', '{"constructor":"retained","__proto__":{"polluted":true},');
    const r = parseProjectWithReport(text) as Any;
    expect(r.unknownFields).toEqual(expect.arrayContaining(['constructor', '__proto__ (ignored)']));
    expect(Object.prototype.hasOwnProperty.call(r.project, 'constructor')).toBe(true);
    expect(({} as Any).polluted).toBeUndefined();
    expect(JSON.parse(serializeProject(r.project)).constructor).toBe('retained');
  });
  it('a unit preset keeps extension keys', async () => {
    const { applyUnitPreset, UNIT_PRESETS } = await import('../core/units/units');
    const p = buildDemoProject();
    const units = { ...p.settings.units, vendorUnit: 'x', structureLength: { ...p.settings.units.structureLength, vendorFormat: 'y' } } as Any;
    const out = applyUnitPreset(units, Object.values(UNIT_PRESETS)[0].units) as Any;
    expect(out.vendorUnit).toBe('x');
    expect(out.structureLength.vendorFormat).toBe('y');
    expect(out.structureLength.unit).toBe(Object.values(UNIT_PRESETS)[0].units.structureLength.unit);
  });
  it('projectVersion above 2^53 − 1 is refused (same bound in Python)', () => {
    const doc = JSON.parse(serializeProject(buildDemoProject()));
    doc.meta.projectVersion = 9007199254740992;
    expect(() => parseProjectWithReport(JSON.stringify(doc))).toThrow();
  });
});

// ---------------------------------------------------------------- Re-review (Codex, PR #5) fixes
describe('re-review C01: physical end coordinates out of range', () => {
  it('z = 1e308 with level offsets 1e308 at both ends: length is finite but the member cannot be placed', () => {
    const p = oneBeam([0, 0, 1e308], [4000, 0, 1e308], { levelOffsets: { start: 1e308, end: 1e308 } });
    expect(memberPhysicalLength(p, p.members[0])).toBe(4000); // the difference formula still works
    expect(codes(p)).toContain('NON_FINITE_GEOMETRY');
    expect(() => assertMemberIntegrity(p)).toThrow(/เกินช่วงตัวเลข/);
    expect(memberQuantityStatus(p, p.members[0])).toBe('invalid');
    expect(Number.isNaN(memberVolume(p, p.members[0]))).toBe(true);
    expect(projectQuantities(p).status).toBe('blocked');
    const n = new Map(p.nodes.map(q => [q.id, q]));
    expect(memberRenderSpec(p.members[0], n.get('N-1'), n.get('N-2'), p.sections[0]).kind).toBe('invalid');
  });
  it('the fixed short / long cases are unchanged', () => {
    expect(codes(oneBeam([0, 0, 0], [0, 0, 3000], { levelOffsets: { start: 0, end: -2500 }, offsets: { start: 1000, end: 0 } }))).toContain('INVALID_OFFSET');
    const long = oneBeam([0, 0, 0], [4000, 0, 0], { levelOffsets: { start: 0, end: 3000 }, offsets: { start: 4500, end: 0 } });
    expect(codes(long)).toEqual([]);
    expect(memberVolume(long, long.members[0]) / 1e9).toBeCloseTo(0.0625, 9);
  });
});

describe('re-review m02: the renderer uses the same difference vector as the quantities', () => {
  it('far from the origin a 1 mm level difference is kept (z = 1e16)', () => {
    const p = oneBeam([0, 0, 1e16], [4000, 0, 1e16], { levelOffsets: { start: 0, end: 1 } });
    const n = new Map(p.nodes.map(q => [q.id, q]));
    const spec = memberRenderSpec(p.members[0], n.get('N-1'), n.get('N-2'), p.sections[0]) as Any;
    expect(spec.kind).toBe('solid');
    expect(spec.phys).toBe(memberClearLength(p, p.members[0]));
    expect(spec.axes.x[2]).toBeCloseTo(1 / Math.hypot(4000, 1), 12); // not horizontal
  });
});

describe('re-review C02: placement on opposite sides of the node line is a conflict', () => {
  function pair(r2: number, cp2: number, reversed = false): Project {
    const p = oneBeam([0, 0, 0], [4000, 0, 0], { cardinalPoint: 8, rotation: 0 });
    const n3 = { ...p.nodes[0], id: 'N-3', y: 0.5 };
    const b = { ...p.members[0], id: 'B-2', startNode: reversed ? 'N-2' : 'N-3', endNode: reversed ? 'N-3' : 'N-2', rotation: r2, cardinalPoint: cp2 } as Beam;
    return { ...p, settings: { ...p.settings, mergeTolerance: 1 }, nodes: [...p.nodes, n3], members: [...p.members, b] };
  }
  it('cardinal 8 with rotation 0 and π: centroids at z = −250 and +250 → conflict, merge needs a choice', () => {
    const p = pair(Math.PI, 8);
    const n = new Map(p.nodes.map(q => [q.id, q]));
    const z = (m: Member) => (memberRenderSpec(m, n.get(m.startNode), n.get(m.endNode), p.sections[0]) as Any).mid[2];
    expect(z(p.members[0])).toBeCloseTo(-250, 6);
    expect(z(p.members[1])).toBeCloseTo(250, 6);
    const pv = previewMerge(p);
    expect(pv.memberConflicts).toHaveLength(1);
    expect(pv.memberConflicts[0].differences).toContain('placement');
    expect(() => mergeDuplicateNodes(p)).toThrow();
  });
  it('same physical placement is not a conflict: identical twin, reversed twin, and cardinal 2 at rotation π', () => {
    expect(previewMerge(pair(0, 8)).memberConflicts).toEqual([]);
    // reversed member, rotation 0: local z still up, so cardinal 8 (top centre) is the same place
    expect(previewMerge(pair(0, 8, true)).memberConflicts).toEqual([]);
    // rotation π flips local z: bottom centre (2) then means the top of the section is on the line
    expect(previewMerge(pair(Math.PI, 2)).memberConflicts).toEqual([]);
  });
  it('reversed twin offset to one side mirrors correctly (cardinal 4 ↔ 6)', () => {
    const p = oneBeam([0, 0, 0], [4000, 0, 0], { cardinalPoint: 4 });
    const q = pair(0, 6, true);
    const same = { ...q, members: [{ ...q.members[0], cardinalPoint: 4 } as Beam, q.members[1]] };
    expect(previewMerge(same).memberConflicts).toEqual([]);
    const diff = { ...q, members: [{ ...q.members[0], cardinalPoint: 4 } as Beam, { ...q.members[1], cardinalPoint: 4 } as Beam] };
    expect(previewMerge(diff).memberConflicts[0].differences).toContain('placement');
    expect(p.members).toHaveLength(1);
  });
});

describe('re-review M04: a support path may not run back through the beam itself', () => {
  it('A–B–C with a Uz restraint only at A: AB is a cantilever, BC is unsupported', () => {
    let p = createProject({ name: 'm04' });
    p = { ...p, materials: sampleMaterials() };
    p = addSection(p, { id: 'SEC-B', name: 'B', shape: 'rect', dims: { b: 250, h: 500 }, materialId: 'MAT-C24' });
    const n = (id: string, x: number, y: number, restraintId: string | null = null) => ({ id, x, y, z: 3000, storyId: null, grid: { x: null, y: null }, restraintId, metadata: {} });
    const beam = (id: string, a: string, b: string) => ({ id, type: 'beam', startNode: a, endNode: b, sectionId: 'SEC-B', materialId: 'MAT-C24', rotation: 0, offsets: { start: 0, end: 0 }, releaseId: null, metadata: {}, storyId: null, usageOverride: null, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 8 });
    const q = { ...p, nodes: [n('A', 0, 0, 'BC-1'), n('B', 4000, 0), n('C', 4000, 3000)], members: [beam('AB', 'A', 'B'), beam('BC', 'B', 'C')], future: { ...p.future, boundaryConditions: [{ id: 'BC-1', name: 'pin', dof: [true, true, true, false, false, false] }] } } as Project;
    const u = Object.fromEntries(beams(q).map(b => [b.id, derivedBeamUsage(q, b)]));
    expect(u.AB).toBe('cantilever'); // was 'secondary': BC is only grounded through AB itself
    expect(u.BC).toBe('cantilever'); // carried by AB at B, free at C
  });
});

describe('re-review M03: reference story chosen by the user', () => {
  it('copyToStories uses the named reference story', () => {
    let p = createProject({ name: 'm03' });
    p = { ...p, materials: sampleMaterials() };
    p = setStories(p, [{ name: 'Base', elevation: 0 }, { name: 'L1', elevation: 3000 }, { name: 'L2', elevation: 6000 }]);
    p = addSection(p, { id: 'SEC-B', name: 'B', shape: 'rect', dims: { b: 250, h: 500 }, materialId: 'MAT-C24' });
    const r0 = createBeamByCoords(p, [0, 0, -500], [4000, 0, 500], { sectionId: 'SEC-B', materialId: 'MAT-C24' });
    const sid = (nm: string) => r0.project.stories.find(s => s.name === nm)!.id;
    // reference L1 (3000) → target L2 (6000): +3000
    const r = copyToStories(r0.project, [r0.id], [sid('L2')], sid('L1'));
    const c = r.project.members.find(m => m.id === r.ids[0])!;
    const zs = [c.startNode, c.endNode].map(id => r.project.nodes.find(x => x.id === id)!.z).sort((a, b) => a - b);
    expect(zs).toEqual([2500, 3500]);
    expect(r.report.fromStoryId).toBe(sid('L1'));
  });
});

describe('PR #6 review: placement comparison does not depend on distance from the origin', () => {
  it('cardinal 8 vs 2 at z = 1e12 (centroids 500 mm apart) is a conflict, same as at z = 0', () => {
    for (const z0 of [0, 1e12]) {
      const p = oneBeam([0, 0, z0], [4000, 0, z0], { cardinalPoint: 8 });
      const n3 = { ...p.nodes[0], id: 'N-3', y: 0.5 };
      const b2 = { ...p.members[0], id: 'B-2', startNode: 'N-3', cardinalPoint: 2 } as Beam;
      const q = { ...p, settings: { ...p.settings, mergeTolerance: 1 }, nodes: [...p.nodes, n3], members: [...p.members, b2] };
      const c = previewMerge(q).memberConflicts;
      expect(c, `z0=${z0}`).toHaveLength(1);
      expect(c[0].differences).toEqual(expect.arrayContaining(['placement', 'cardinalPoint']));
      // identical twin far from the origin still merges
      const same = { ...q, members: [q.members[0], { ...b2, cardinalPoint: 8 } as Beam] };
      expect(previewMerge(same).memberConflicts, `twin z0=${z0}`).toEqual([]);
    }
  });
});
