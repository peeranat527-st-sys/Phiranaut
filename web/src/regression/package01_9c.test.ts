/**
 * Package 01.9c — 2D plan / elevation geometry (ported from the local 01.6 work).
 * Hand checks (demo: grids X 0/4/8/12 m, Y 0/5/10 m; columns 400×400 × 3 m; beams 250×500):
 *  - plan Floor 2: 17 beams on it, 12 columns below (Base→F2), 12 above (F2→F3)
 *  - column outline in plan 400 × 400 = 160 000 mm²; beam A1–B1 in plan 4000 × 250 = 1 000 000 mm²
 *  - elevation on grid A (X = 0): 3 columns × 3 stories = 9, 2 beams × 3 stories = 6
 *  - column in elevation 400 × 3000 = 1 200 000 mm²; beam (span 5 m) 5000 × 500 = 2 500 000 mm²
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { memberClearLength, updateBeams } from '../core/model/members';
import { indexById } from '../core/model/project';
import type { Project } from '../core/model/schema';
import { columnBaseNodes, createFootings } from '../core/model/foundations';
import { addOpening, createSlabsFromBays, rectPolygon, slabBays } from '../core/model/slabs';
import { sortedStories } from '../core/model/story';
import { convexHull, elevationView, planView, type P2 } from '../render/views2d';

const area = (poly: P2[]) => Math.abs(poly.reduce((s, q, i) => { const r = poly[(i + 1) % poly.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
const sid = (p: Project, name: string) => p.stories.find(s => s.name === name)!.id;
const gid = (p: Project, axis: 'x' | 'y', label: string) => p.grids[axis].find(g => g.label === label)!.id;
/** beam from (0,0) to (4000,0) on Floor 2 */
const a1b1 = (p: Project) => {
  const n = indexById(p.nodes);
  return p.members.find(m => {
    const a = n.get(m.startNode)!, b = n.get(m.endNode)!;
    return m.type === 'beam' && a.z === 3000 && b.z === 3000 && Math.min(a.x, b.x) === 0 && Math.max(a.x, b.x) === 4000 && a.y === 0 && b.y === 0;
  })!;
};

describe('Package 01.9c: convex hull', () => {
  it('drops interior and duplicate points', () => {
    expect(area(convexHull([[0, 0], [2, 0], [2, 1], [0, 1], [1, 0.5], [2, 0]]))).toBe(2);
    expect(convexHull([[0, 0], [1, 1], [2, 2]])).toHaveLength(2); // collinear
  });
});

describe('Package 01.9c: plan view', () => {
  it('Floor 2: beams on it, columns below (solid) and above (outline)', () => {
    const p = buildDemoProject();
    const v = planView(p, sid(p, 'Floor 2'));
    expect(v.shapes.filter(s => s.type === 'beam')).toHaveLength(17);
    expect(v.shapes.filter(s => s.where === 'below')).toHaveLength(12);
    expect(v.shapes.filter(s => s.where === 'above')).toHaveLength(12);
    expect(v.datums).toHaveLength(7); // 4 + 3 grid lines
    expect(v.shapes.findIndex(s => s.type === 'beam')).toBe(24); // columns drawn first
  });

  it('outlines are the real section size', () => {
    const p = buildDemoProject();
    const v = planView(p, sid(p, 'Floor 2'));
    for (const c of v.shapes.filter(s => s.type === 'column')) expect(area(c.outline)).toBeCloseTo(160000, 6);
    const b = v.shapes.find(s => s.id === a1b1(p).id)!;
    expect(area(b.outline)).toBeCloseTo(1_000_000, 6);
    const ys = b.outline.map(q => q[1]);
    expect([Math.min(...ys), Math.max(...ys)].map(y => +y.toFixed(6))).toEqual([-125, 125]);
  });

  it('cardinal point 4 moves the plan outline sideways by 125 mm; the analytical line stays', () => {
    let p = buildDemoProject();
    const id = a1b1(p).id;
    p = updateBeams(p, [id], { cardinalPoint: 4 });
    const b = planView(p, sid(p, 'Floor 2')).shapes.find(s => s.id === id)!;
    const ys = b.outline.map(q => q[1]);
    expect(Math.abs(Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(125, 6);
    expect(b.line.map(q => q[1])).toEqual([0, 0]);
  });

  it('a member that cannot be drawn keeps its analytical line and the reason', () => {
    let p = buildDemoProject();
    p = { ...p, sections: p.sections.map(s => (s.id === 'SEC-B250' ? { ...s, dims: { b: 0, h: 500 } } : s)) };
    const b = planView(p, sid(p, 'Floor 2')).shapes.find(s => s.type === 'beam')!;
    expect(b.outline).toEqual([]);
    expect(b.invalid).toBeTruthy();
  });
});

describe('Package 01.9c: elevation view', () => {
  it('grid A shows the members in that frame with story levels and cross grids', () => {
    const p = buildDemoProject();
    const v = elevationView(p, 'x', gid(p, 'x', 'A'));
    expect(v.shapes.filter(s => s.type === 'column')).toHaveLength(9);
    expect(v.shapes.filter(s => s.type === 'beam')).toHaveLength(6);
    expect(v.levels.map(l => l.label)).toEqual(['Base', 'Floor 2', 'Floor 3', 'Roof']);
    expect(v.datums.map(d => d.label)).toEqual(['1', '2', '3']);
    for (const c of v.shapes.filter(s => s.type === 'column')) expect(area(c.outline)).toBeCloseTo(1_200_000, 6);
    for (const b of v.shapes.filter(s => s.type === 'beam')) expect(area(b.outline)).toBeCloseTo(2_500_000, 6);
  });

  it('a sloped beam (level offset) is drawn sloped: area = clear length × depth', () => {
    let p = buildDemoProject();
    const v0 = elevationView(p, 'x', gid(p, 'x', 'A'));
    const id = v0.shapes.find(s => s.type === 'beam')!.id;
    p = updateBeams(p, [id], { levelOffsets: { start: -500, end: 0 } });
    const b = elevationView(p, 'x', gid(p, 'x', 'A')).shapes.find(s => s.id === id)!;
    const Lc = memberClearLength(p, p.members.find(m => m.id === id)!);
    expect(Lc).toBeCloseTo(Math.hypot(5000, 500), 6);
    expect(area(b.outline)).toBeCloseTo(Lc * 500, 4);
  });

  it('grid line 1 (constant Y) uses X as the horizontal axis', () => {
    const p = buildDemoProject();
    const v = elevationView(p, 'y', gid(p, 'y', '1'));
    expect(v.shapes.filter(s => s.type === 'column')).toHaveLength(12);
    expect(v.shapes.filter(s => s.type === 'beam')).toHaveLength(9);
    expect(v.datums.map(d => d.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(() => elevationView(p, 'y', 'GX-404')).toThrow(/ไม่พบเส้นกริด/);
  });
});

describe('Package 01.9c: slabs and footings in plan (main\'s 01.6 / 01.7 objects)', () => {
  it('slabs of the story with openings as holes; footings on the lowest story only', () => {
    let p: Project = { ...buildDemoProject(), slabs: [], footings: [], piles: [] }; // the demo has its own; start clean
    const f2 = sid(p, 'Floor 2');
    const bays = slabBays(p, f2);
    p = createSlabsFromBays(p, f2, [bays[0].key], { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' }).project;
    const slab = p.slabs[0];
    p = addOpening(p, slab.id, { kind: 'stair', boundary: rectPolygon(2000, 2500, 1000, 2000) }).project;
    const a = planView(p, f2).areas;
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ id: slab.id, pick: 'slab' });
    expect(area(a[0].outline)).toBeCloseTo(4000 * 5000, 6); // bay A–B / 1–2
    expect(area(a[0].holes[0])).toBeCloseTo(1000 * 2000, 6);
    expect(planView(p, sid(p, 'Floor 3')).areas).toHaveLength(0);
    p = createFootings(p, columnBaseNodes(p), { kind: 'spread', B: 1500, L: 1800, H: 400, materialId: 'MAT-C24' }).project;
    const base = planView(p, sortedStories(p)[0].id).areas.filter(x => x.pick === 'footing');
    expect(base).toHaveLength(12);
    for (const x of base) expect(area(x.outline)).toBeCloseTo(1500 * 1800, 6);
    expect(planView(p, f2).areas.filter(x => x.pick === 'footing')).toHaveLength(0);
  });
});
