/**
 * Package 01.7 — slabs (schema v6): slab on ground, cast-in-place on beams, precast planks + topping,
 * openings, slabs from grid bays or polygons (geometry only).
 *
 * Hand checks (demo: grid 3 × 2 bays of 4 m × 5 m = 12 m × 10 m)
 *  - slab on ground 120 m² × 0.10 = 12.0 m³
 *  - floor 2: (120 − 1.2 × 2.4) m² × 0.12 = 117.12 × 0.12 = 14.0544 m³; floor 3: 120 × 0.12 = 14.4 m³
 *  - roof precast: 120 m² of planks, topping 120 × 0.05 = 6.0 m³
 *  - cast concrete 12.0 + 14.0544 + 14.4 + 6.0 = 46.4544 m³
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { sortedStories, deleteStory, duplicateStory, updateStory } from '../core/model/story';
import type { Project, Slab } from '../core/model/schema';
import { parseProjectWithReport, serializeProject } from '../core/model/serialize';
import { projectQuantities } from '../core/model/quantities';
import {
  addOpening, bearingEdges, createSlabs, createSlabsFromBays, edgeCovered, openingInside, parsePointList, pointInPolygon, polygonProblem,
  polygonsOverlap, polygonWithin, rectPolygon, removeOpening, signedArea, slabBays, slabConcreteVolume, slabNetArea, slabTopZ, triangulate, updateSlab,
} from '../core/model/slabs';
import { validateProject } from '../core/validation/validate';

const codes = (p: Project) => validateProject(p).map(i => `${i.severity}:${i.code}`);
const P = (...xy: number[]) => Array.from({ length: xy.length / 2 }, (_, i) => ({ x: xy[2 * i], y: xy[2 * i + 1] }));
const L_SHAPE = P(0, 0, 6000, 0, 6000, 3000, 3000, 3000, 3000, 6000, 0, 6000); // 27 m²
const slabOf = (p: Project, name: string, storyIdx: number) => p.slabs.find(s => s.name === name && s.storyId === sortedStories(p)[storyIdx].id)!;

describe('plane geometry', () => {
  it('polygon problems', () => {
    expect(polygonProblem(P(0, 0, 1000, 0), 1)).toBe('few');
    expect(polygonProblem(P(0, 0, 1000, 0, 1000, 0.5, 0, 1000), 1)).toBe('duplicate');
    expect(polygonProblem(P(0, 0, 1000, 0, 2000, 0), 1)).toBe('zeroArea');
    expect(polygonProblem(P(0, 0, 1000, 1000, 1000, 0, 0, 1000), 1)).toBe('zeroArea'); // symmetric bow tie: lobes cancel
    expect(polygonProblem(P(0, 0, 3000, 1000, 3000, 0, 0, 2000), 1)).toBe('selfIntersect'); // bow tie
    expect(polygonProblem(P(0, 0, 2000, 0, 1000, 0, 1000, 1000), 1)).toBe('selfIntersect'); // spike folding back
    expect(polygonProblem(P(0, 0, 4000, 0, 4000, 4000, 2000, 0.0000001, 0, 4000), 1)).toBe('selfIntersect'); // pinched on an edge
    expect(polygonProblem(P(0, 0, NaN, 0, 0, 1), 1)).toBe('nonFinite');
    expect(polygonProblem(L_SHAPE, 1)).toBeNull();
    expect(polygonProblem([...L_SHAPE].reverse(), 1)).toBeNull();
  });
  it('triangulation keeps the area of concave polygons', () => {
    for (const poly of [L_SHAPE, [...L_SHAPE].reverse(), P(0, 0, 10, 0, 10, 10, 5, 2, 0, 10), P(0, 0, 3000, 0, 3000, 1000, 6000, 1000, 6000, 0, 9000, 0, 9000, 3000, 0, 3000)]) {
      const t = triangulate(poly);
      expect(t.length).toBeLessThanOrEqual(poly.length - 2); // collinear vertices left after clipping are dropped
      expect(t.reduce((a, tri) => a + Math.abs(signedArea(tri)), 0)).toBeCloseTo(Math.abs(signedArea(poly)), 6);
    }
    expect(Math.abs(signedArea(L_SHAPE)) / 1e6).toBe(27);
  });
  it('overlap: touching edges/corners are not an overlap; the notch of an L is outside it', () => {
    const a = rectPolygon(2000, 2500, 4000, 5000), b = rectPolygon(6000, 2500, 4000, 5000), c = rectPolygon(6000, 7500, 4000, 5000);
    expect(polygonsOverlap(a, b)).toBe(false);
    expect(polygonsOverlap(a, c)).toBe(false);
    expect(polygonsOverlap(a, rectPolygon(2000 + 3999, 2500, 4000, 5000))).toBe(true);
    expect(polygonsOverlap(L_SHAPE, rectPolygon(4500, 4500, 3000, 3000))).toBe(false); // fills the notch exactly
    expect(polygonsOverlap(L_SHAPE, rectPolygon(4499, 4499, 3000, 3000))).toBe(true);
    expect(polygonsOverlap(a, a)).toBe(true);
  });
  it('point in polygon and opening inside (strict)', () => {
    expect(pointInPolygon({ x: 1000, y: 1000 }, L_SHAPE)).toBe(1);
    expect(pointInPolygon({ x: 4500, y: 4500 }, L_SHAPE)).toBe(-1);
    expect(pointInPolygon({ x: 3000, y: 4500 }, L_SHAPE)).toBe(0);
    expect(openingInside(rectPolygon(1500, 1500, 1000, 1000), L_SHAPE)).toBe(true);
    expect(openingInside(rectPolygon(500, 1500, 1000, 1000), L_SHAPE)).toBe(false); // touches the edge x = 0
    // all four vertices inside the L, but the edge between (2500,4000) and (4000,2500)… crosses the notch corner region
    expect(openingInside(P(2500, 2500, 5000, 2500, 2500, 5000), L_SHAPE)).toBe(false);
  });
  it('edge coverage by collinear segments within tolerance', () => {
    const segs: [{ x: number; y: number }, { x: number; y: number }][] = [[{ x: 0, y: 0 }, { x: 2000, y: 0.5 }], [{ x: 2000, y: 0 }, { x: 4000, y: 0 }]];
    expect(edgeCovered({ x: 0, y: 0 }, { x: 4000, y: 0 }, segs, 1)).toBe(true);
    expect(edgeCovered({ x: 0, y: 0 }, { x: 4000, y: 0 }, segs.slice(0, 1), 1)).toBe(false);
    expect(edgeCovered({ x: 0, y: 0 }, { x: 4000, y: 0 }, [[{ x: 0, y: 0 }, { x: 1990, y: 0 }], [{ x: 2010, y: 0 }, { x: 4000, y: 0 }]], 1)).toBe(false); // 20 mm gap
  });
  it('parse a pasted point list', () => {
    const r = parsePointList('0, 0\n6\t0\n6 3\n# note\n0;3', v => v * 1000);
    expect(r.errors).toEqual([]);
    expect(r.points).toEqual(P(0, 0, 6000, 0, 6000, 3000, 0, 3000));
    expect(parsePointList('1,2,3\nx, 1\n1e309, 0').errors).toEqual(['บรรทัด 1: ต้องมีค่า x, y สองค่า', 'บรรทัด 2: "x, 1" ไม่ใช่ตัวเลข', 'บรรทัด 3: พิกัดเกินช่วงตัวเลข']);
  });
});

describe('schema v6 and the demo', () => {
  it('v5 files get an empty slab list and show.slabs; v6 round trip is lossless', () => {
    const v5 = JSON.parse(serializeProject(buildDemoProject()));
    v5.schemaVersion = 5;
    delete v5.slabs; delete v5.view.show.slabs;
    v5.slabsNote = 'kept';
    const r = parseProjectWithReport(JSON.stringify(v5));
    expect(r.migratedFrom).toBe(5);
    expect(r.project.slabs).toEqual([]);
    expect(r.project.view.show.slabs).toBe(true);
    expect((r.project as unknown as Record<string, unknown>).slabsNote).toBe('kept');
    const p = buildDemoProject();
    expect(parseProjectWithReport(serializeProject(p)).project).toEqual(p);
  });
  it('demo: 19 slabs, hand-check quantities, no validation errors or slab warnings', () => {
    const p = buildDemoProject();
    expect(p.slabs).toHaveLength(19);
    const q = projectQuantities(p);
    expect(q.status).toBe('provisional');
    expect(q.slabVolume! / 1e9).toBeCloseTo(46.4544, 9);
    expect(q.precastArea! / 1e6).toBeCloseTo(120, 9);
    expect(slabNetArea(slabOf(p, 'A-B/1-2', 1)) / 1e6).toBeCloseTo(20 - 2.88, 9);
    expect(codes(p).filter(c => c.startsWith('error:') || c.includes('SLAB'))).toEqual([]);
    expect(slabTopZ(p, slabOf(p, 'A-B/1-2', 3))).toBe(9000);
  });
});

describe('bays and creation', () => {
  it('bays: 6 per story, framed on all sides above the base, none on the base; occupied after creation', () => {
    const p = buildDemoProject();
    const [base, f2] = sortedStories(p);
    expect(slabBays(p, f2.id).map(b => [b.label, b.supported, b.occupied])).toEqual(
      ['A-B/1-2', 'B-C/1-2', 'C-D/1-2', 'A-B/2-3', 'B-C/2-3', 'C-D/2-3'].map(l => [l, true, true]));
    expect(slabBays(p, base.id).every(b => !b.supported && b.occupied)).toBe(true);
    const bare = { ...p, slabs: [] };
    expect(slabBays(bare, f2.id).every(b => !b.occupied)).toBe(true);
  });
  it('createSlabsFromBays skips bays already holding a slab', () => {
    const p = buildDemoProject();
    const f2 = sortedStories(p)[1];
    const keys = slabBays(p, f2.id).map(b => b.key);
    const r = createSlabsFromBays(p, f2.id, keys, { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' });
    expect(r.slabIds).toEqual([]);
    expect(r.skipped).toHaveLength(6);
  });
  it('createSlabs refuses invalid polygons, a missing story or material', () => {
    const p = buildDemoProject();
    const s = sortedStories(p)[1].id;
    expect(() => createSlabs(p, s, [P(0, 0, 3000, 1000, 3000, 0, 0, 2000)], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' })).toThrow(/ตัดกันเอง/);
    expect(() => createSlabs(p, 'ST-X', [L_SHAPE], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' })).toThrow(/ไม่พบชั้น/);
    expect(() => createSlabs(p, s, [L_SHAPE], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-X' })).toThrow(/ไม่พบวัสดุ/);
    expect(() => createSlabs(p, s, [L_SHAPE], { kind: 'castInPlace', thickness: 0, materialId: 'MAT-C24' })).toThrow(/มากกว่า 0/);
    const r = createSlabs(p, s, [[...L_SHAPE].reverse()], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' });
    expect(signedArea(r.project.slabs.at(-1)!.boundary)).toBeGreaterThan(0); // stored counter-clockwise
  });
  it('openings: strictly inside, not overlapping; removing one restores the area', () => {
    const p = buildDemoProject();
    const s = slabOf(p, 'B-C/1-2', 1); // 4000..8000 × 0..5000
    expect(() => addOpening(p, s.id, { kind: 'shaft', boundary: rectPolygon(4300, 2500, 600, 600) })).toThrow(/ภายในพื้น/); // touches x = 4000
    const r = addOpening(p, s.id, { kind: 'shaft', boundary: rectPolygon(5000, 2500, 600, 600) });
    expect(() => addOpening(r.project, s.id, { kind: 'shaft', boundary: rectPolygon(5200, 2500, 600, 600) })).toThrow(/ซ้อนกับ/);
    expect(() => addOpening(r.project, s.id, { kind: 'shaft', boundary: rectPolygon(5600, 2500, 600, 600) })).not.toThrow(); // touching only
    const q = r.project.slabs.find(x => x.id === s.id)!;
    expect(slabConcreteVolume(q) / 1e9).toBeCloseTo((20 - 0.36) * 0.12, 9);
    expect(removeOpening(r.project, s.id, r.openingId).slabs.find(x => x.id === s.id)!.openings).toEqual([]);
  });
  it('updateSlab: kind other than precast drops the topping; invalid boundary refused', () => {
    const p = buildDemoProject();
    const s = slabOf(p, 'A-B/1-2', 3);
    const q = updateSlab(p, s.id, { kind: 'castInPlace', thickness: 150 }).slabs.find(x => x.id === s.id)!;
    expect([q.kind, q.thickness, q.topping]).toEqual(['castInPlace', 150, 0]);
    expect(() => updateSlab(p, s.id, { boundary: P(0, 0, 1, 0) })).toThrow();
  });
});

describe('stories carry their slabs', () => {
  it('slab top follows a story elevation change; delete refuses then cascades; duplicate copies slabs and openings', () => {
    const p = buildDemoProject();
    const f2 = sortedStories(p)[1];
    const s = slabOf(p, 'A-B/1-2', 1);
    const up = updateStory(p, f2.id, { elevation: 3200 }, true);
    expect(slabTopZ(up, up.slabs.find(x => x.id === s.id)!)).toBe(3200);
    expect(() => deleteStory(p, f2.id)).toThrow(/พื้น 6 แผ่น/);
    expect(deleteStory(p, f2.id, true).slabs.some(x => x.storyId === f2.id)).toBe(false);
    const d = duplicateStory(p, f2.id, 'Floor 2b', 4500);
    const copies = d.slabs.filter(x => x.storyId === d.stories.at(-1)!.id);
    expect(copies).toHaveLength(6);
    expect(new Set(d.slabs.map(x => x.id)).size).toBe(d.slabs.length);
    const ops = d.slabs.flatMap(x => x.openings.map(o => o.id));
    expect(ops).toHaveLength(2);
    expect(new Set(ops).size).toBe(2);
  });
});

describe('validation', () => {
  const base = () => buildDemoProject();
  const edit = (p: Project, id: string, f: (s: Slab) => Slab): Project => ({ ...p, slabs: p.slabs.map(s => (s.id === id ? f(structuredClone(s)) : s)) });
  it('SLAB_OVERLAP: two slabs on one bay → error, quantities blocked; at different depths or inside an opening → fine', () => {
    let p = base();
    const f2 = sortedStories(p)[1];
    const s = slabOf(p, 'B-C/1-2', 1);
    const twin = createSlabs(p, f2.id, [s.boundary], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' }).project;
    expect(codes(twin)).toContain('error:SLAB_OVERLAP');
    expect(projectQuantities(twin).status).toBe('blocked');
    const low = createSlabs(p, f2.id, [s.boundary], { kind: 'castInPlace', thickness: 120, levelOffset: -120, materialId: 'MAT-C24' }).project;
    expect(codes(low)).not.toContain('error:SLAB_OVERLAP'); // stacked, touching at −120
    p = addOpening(p, s.id, { kind: 'stair', boundary: rectPolygon(6000, 2500, 2000, 2000) }).project;
    const landing = createSlabs(p, f2.id, [rectPolygon(6000, 2500, 2000, 2000)], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' }).project;
    expect(codes(landing)).not.toContain('error:SLAB_OVERLAP');
  });
  it('support and kind warnings', () => {
    const p = base();
    const [b0, f2] = sortedStories(p);
    const onBase = createSlabs(p, b0.id, [rectPolygon(20000, 2500, 4000, 5000)], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' }).project;
    expect(codes(onBase)).toContain('warning:SLAB_EDGE_UNSUPPORTED');
    const roof = slabOf(p, 'A-B/1-2', 3);
    expect(bearingEdges(roof)).toEqual([false, true, false, true]); // planks span X → bear on the edges along Y
    expect(codes(edit(p, roof.id, s => ({ ...s, spanAngle: Math.PI / 4 })))).toContain('warning:SLAB_PRECAST_BEARING');
    expect(codes(edit(p, roof.id, s => ({ ...s, spanAngle: Math.PI / 2 })))).not.toContain('warning:SLAB_PRECAST_BEARING'); // span Y also framed
    const g = p.slabs.find(s => s.kind === 'onGround')!;
    expect(codes(edit(p, g.id, s => ({ ...s, storyId: f2.id })))).toContain('warning:SLAB_ON_GROUND_ABOVE_BASE');
    expect(codes(edit(p, g.id, s => ({ ...s, topping: 30 })))).toContain('warning:SLAB_TOPPING_IGNORED');
    expect(codes(edit(p, g.id, s => ({ ...s, thickness: 80 })))).toContain('warning:SLAB_THIN');
    expect(codes(edit(p, roof.id, s => ({ ...s, topping: 30 })))).toContain('warning:SLAB_THIN');
  });
  it('errors: story, material, boundary, openings, numeric range', () => {
    const p = base();
    const s = slabOf(p, 'B-C/1-2', 1);
    const e = (f: (x: Slab) => Slab) => codes(edit(p, s.id, f)).filter(c => c.startsWith('error:'));
    expect(e(x => ({ ...x, storyId: 'ST-X' }))).toEqual(['error:SLAB_STORY_MISSING']);
    expect(e(x => ({ ...x, materialId: 'MAT-X' }))).toEqual(['error:INVALID_MATERIAL_REF']);
    expect(e(x => ({ ...x, boundary: P(4000, 0, 8000, 5000, 8000, 0, 4000, 6000) }))).toEqual(['error:SLAB_INVALID_BOUNDARY']);
    const op = (b: { x: number; y: number }[], id = 'OP-900') => ({ id, kind: 'shaft' as const, name: '', boundary: b, metadata: {} });
    expect(e(x => ({ ...x, openings: [op(rectPolygon(4000, 2500, 600, 600))] }))).toEqual(['error:OPENING_OUTSIDE_SLAB']);
    expect(e(x => ({ ...x, openings: [op(rectPolygon(5000, 2500, 600, 600)), op(rectPolygon(5200, 2500, 600, 600), 'OP-901')] }))).toEqual(['error:OPENING_OVERLAP']);
    expect(e(x => ({ ...x, openings: [op(P(5000, 2000, 5600, 2600, 5600, 2000, 5000, 2600))] }))).toEqual(['error:OPENING_INVALID_BOUNDARY']);
    expect(e(x => ({ ...x, openings: [op(rectPolygon(5000, 2500, 600, 600)), op(rectPolygon(7000, 2500, 600, 600))] }))).toEqual(['error:DUPLICATE_ID']);
    const far = { ...p, stories: p.stories.map(t => (t.id === s.storyId ? { ...t, elevation: 1.7e308 } : t)) };
    expect(codes(edit(far, s.id, x => ({ ...x, levelOffset: 1.7e308 })))).toContain('error:NON_FINITE_GEOMETRY');
  });
  it('a slab inside an L-shaped notch of another is not an overlap', () => {
    const p = base();
    const f2 = sortedStories(p)[1].id;
    const q = createSlabs({ ...p, slabs: [] }, f2, [L_SHAPE, rectPolygon(4500, 4500, 3000, 3000)], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' }).project;
    expect(codes(q)).not.toContain('error:SLAB_OVERLAP');
    expect(polygonWithin(rectPolygon(4500, 4500, 3000, 3000), L_SHAPE)).toBe(false);
  });
});

// ---------------------------------------------------------------- Codex review of PR #10 (commit a582b52)
import { deleteMaterial, materialUsage } from '../core/library/materials';
import { slabsOverlap } from '../core/model/slabs';
import { useApp } from '../store/store';
import { deleteSelection } from '../ui/actions';

describe('PR #10 review', () => {
  it('P2-1: a slab is not "inside an opening" when one piece of its edge runs outside the opening (notch at a vertex)', () => {
    const O = P(0, 0, 10000, 0, 10000, 2000, 3000, 2000, 2500, 1500, 2000, 2000, 0, 2000);
    const B = rectPolygon(5000, 1500, 8000, 1000); // x 1000–9000, y 1000–2000
    expect(pointInPolygon({ x: 2500, y: 1750 }, O)).toBe(-1);
    expect(polygonWithin(B, O)).toBe(false);
    expect(polygonWithin(rectPolygon(6000, 1000, 4000, 1000), O)).toBe(true); // clear of the notch
    expect(polygonWithin(O, O)).toBe(true);
    // big slab with O as its opening, B at the same level → overlap is reported and quantities blocked
    let p = buildDemoProject();
    const f3 = sortedStories(p)[2].id;
    p = createSlabs({ ...p, slabs: p.slabs.filter(s => s.storyId !== f3) }, f3, [rectPolygon(5000, 1000, 12000, 4000)], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' }).project;
    const big = p.slabs.at(-1)!;
    p = addOpening(p, big.id, { kind: 'stair', boundary: O }).project;
    p = createSlabs(p, f3, [B], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' }).project;
    expect(slabsOverlap(p.slabs.find(s => s.id === big.id)!, p.slabs.at(-1)!)).toBe(true);
    expect(codes(p)).toContain('error:SLAB_OVERLAP');
    expect(projectQuantities(p).status).toBe('blocked');
  });
  it('P2-3: deleting a slab together with a beam deletes both in one step', () => {
    useApp.getState().load(buildDemoProject(), null, 'reset');
    const s0 = useApp.getState().project;
    const slab = s0.slabs[1].id, beam = s0.members.find(m => m.type === 'beam')!.id;
    useApp.getState().select([{ kind: 'slab', id: slab }, { kind: 'member', id: beam }]);
    deleteSelection();
    const s1 = useApp.getState().project;
    expect(s1.slabs.some(s => s.id === slab)).toBe(false);
    expect(s1.members.some(m => m.id === beam)).toBe(false);
    useApp.getState().undo();
    expect(useApp.getState().project).toBe(s0);
  });
  it('P1-4: an edit of a slab only, then Undo → Redo, keeps the project dirty', () => {
    useApp.getState().load(buildDemoProject(), null, 'reset');
    const s = useApp.getState().project.slabs[0];
    useApp.getState().apply('thickness', q => updateSlab(q, s.id, { thickness: 150 }));
    expect(useApp.getState().dirty).toBe(true);
    useApp.getState().undo();
    expect(useApp.getState().dirty).toBe(false);
    useApp.getState().redo();
    expect(useApp.getState().dirty).toBe(true);
  });
  it('P2-5: polygons above the schema limit (1000 points) are refused before the model changes', () => {
    const p = buildDemoProject();
    const f2 = sortedStories(p)[1].id;
    const circle = (n: number, r: number, cx = 30000, cy = 0) => Array.from({ length: n }, (_, i) => ({ x: cx + r * Math.cos((2 * Math.PI * i) / n), y: cy + r * Math.sin((2 * Math.PI * i) / n) }));
    expect(polygonProblem(circle(1001, 5000), 1)).toBe('tooMany');
    expect(polygonProblem(circle(1000, 5000), 1)).toBeNull();
    expect(() => createSlabs(p, f2, [circle(1001, 5000)], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' })).toThrow(/เกิน 1000/);
    const r = createSlabs(p, f2, [circle(1000, 5000)], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' });
    const id = r.slabIds[0];
    expect(() => addOpening(r.project, id, { kind: 'shaft', boundary: circle(1001, 1000) })).toThrow(/เกิน 1000/);
    expect(() => updateSlab(r.project, id, { boundary: circle(1001, 5000) })).toThrow(/เกิน 1000/);
    expect(parseProjectWithReport(serializeProject(r.project)).project.slabs.find(s => s.id === id)!.boundary).toHaveLength(1000);
  });
  it('P2-6: a material used only by slabs (or foundations) cannot be deleted', () => {
    let p = buildDemoProject();
    p = { ...p, materials: [...p.materials, { ...structuredClone(p.materials.find(m => m.id === 'MAT-C24')!), id: 'MAT-SLAB', name: 'slab only' }] };
    p = updateSlab(p, p.slabs[0].id, { materialId: 'MAT-SLAB' });
    expect(materialUsage(p, 'MAT-SLAB').slabs).toEqual([p.slabs[0].id]);
    expect(() => deleteMaterial(p, 'MAT-SLAB')).toThrow(/1 พื้น/);
    const f = { ...p, footings: p.footings.map((x, i) => (i === 0 ? { ...x, materialId: 'MAT-SLAB' } : x)), slabs: p.slabs.map((x, i) => (i === 0 ? { ...x, materialId: 'MAT-C24' } : x)) };
    expect(() => deleteMaterial(f, 'MAT-SLAB')).toThrow(/1 ฐานราก/);
    const free = { ...f, footings: f.footings.map((x, i) => (i === 0 ? { ...x, materialId: 'MAT-C24' } : x)) };
    expect(deleteMaterial(free, 'MAT-SLAB').materials.some(m => m.id === 'MAT-SLAB')).toBe(false);
  });
});
