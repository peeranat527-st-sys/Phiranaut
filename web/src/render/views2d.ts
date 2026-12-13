/**
 * Package 01.9c — 2D Plan / Elevation views (ETABS: tiled Plan + 3D; Revit: a plan per level).
 * Pure geometry, no DOM. Members are drawn from the SAME physical spec as the 3D view
 * (memberRenderSpec: cardinal point + level offset), projected onto the view plane:
 * the outline of a member is the convex hull of the 8 corners of its box, so a rotated
 * column, a sloped beam or a shifted cardinal point look the same as in 3D.
 *
 * Plan of story S (looking down −Z): beams on S, columns BELOW S (top story = S, solid)
 * and columns ABOVE S (base story = S, dashed outline) — the usual structural plan.
 * Elevation on grid line G: every member whose two nodes lie on G (within merge tolerance),
 * seen from the negative side of the line, horizontal axis = position along the line.
 */
import type { Member, Project } from '../core/model/schema';
import { indexById } from '../core/model/project';
import { bbox2, finiteRange } from '../core/coords/extent';
import { gridRangeLimits, gridsOnStory, sortedGrid } from '../core/model/grid';
import { ownerStory, sortedStories } from '../core/model/story';
import { memberRenderSpec } from './memberSpec';

export type P2 = [number, number];

export interface Shape2D {
  id: string;
  type: Member['type'];
  /** 'below' | 'above' for columns in plan; 'on' otherwise */
  where: 'on' | 'below' | 'above';
  /** physical outline (convex polygon, mm); empty when the member cannot be drawn */
  outline: P2[];
  /** analytical line node → node */
  line: [P2, P2];
  invalid: string | null;
}
export interface Datum2D { id: string; label: string; a: P2; b: P2 }
/** an area seen in plan: a slab (with its openings as holes) or a footing outline */
export interface Area2D { id: string; pick: 'slab' | 'footing'; kind: string; outline: P2[]; holes: P2[][] }
export interface View2D { shapes: Shape2D[]; areas: Area2D[]; datums: Datum2D[]; levels: Datum2D[]; box: { min: P2; max: P2 } }

/** Andrew's monotone chain; returns the hull counter-clockwise without repeating the first point. */
export function convexHull(pts: readonly P2[]): P2[] {
  const p = [...new Map(pts.map(q => [`${q[0].toFixed(6)}|${q[1].toFixed(6)}`, q])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: P2[] = [], hi: P2[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-9) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 1e-9) hi.pop(); hi.push(q); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

type Proj = (v: readonly [number, number, number]) => P2;

function shapeOf(p: Project, m: Member, proj: Proj, where: Shape2D['where'], nodes = indexById(p.nodes), secs = indexById(p.sections)): Shape2D | null {
  const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
  if (!a || !b) return null;
  const line: [P2, P2] = [proj([a.x, a.y, a.z]), proj([b.x, b.y, b.z])];
  const s = memberRenderSpec(m, a, b, secs.get(m.sectionId));
  if (s.kind === 'invalid') return { id: m.id, type: m.type, where, outline: [], line, invalid: s.reason };
  const corners: P2[] = [];
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
    const c = (q: number) => s.mid[q] + i * (s.phys / 2) * s.axes.x[q] + j * (s.width / 2) * s.axes.y[q] + k * (s.depth / 2) * s.axes.z[q];
    corners.push(proj([c(0), c(1), c(2)]));
  }
  return { id: m.id, type: m.type, where, outline: convexHull(corners), line, invalid: null };
}

function boxOf(v: Omit<View2D, 'box'>): View2D['box'] {
  // review M-03: one pass with an accumulator (no spread of large arrays), non-finite points skipped
  function* pts() {
    for (const s of v.shapes) { yield* s.outline; yield* s.line; }
    for (const a of v.areas) yield* a.outline;
    for (const d of v.datums) { yield d.a; yield d.b; }
    for (const d of v.levels) { yield d.a; yield d.b; }
  }
  const b = bbox2(pts());
  if (!b) return { min: [0, 0], max: [1000, 1000] };
  // zero extent (a single point): give the box a size so the viewBox is valid
  if (b.max[0] - b.min[0] < 1) { b.min[0] -= 500; b.max[0] += 500; }
  if (b.max[1] - b.min[1] < 1) { b.min[1] -= 500; b.max[1] += 500; }
  return b;
}

/** Grid lines drawn across the extent of the model, extended by `ext` mm. */
function planGrids(p: Project, ext: number, storyId: string): Datum2D[] {
  const xs = gridsOnStory(p, 'x', storyId), ys = gridsOnStory(p, 'y', storyId); // v9: lines of this story only
  const rx = finiteRange([...xs.map(g => g.coord), ...p.nodes.map(n => n.x)]), ry = finiteRange([...ys.map(g => g.coord), ...p.nodes.map(n => n.y)]);
  if (!rx || !ry) return [];
  const x0 = rx[0] - ext, x1 = rx[1] + ext, y0 = ry[0] - ext, y1 = ry[1] + ext;
  return [
    ...xs.map(g => ({ id: g.id, label: g.label, a: [g.coord, y0] as P2, b: [g.coord, y1] as P2 })),
    ...ys.map(g => ({ id: g.id, label: g.label, a: [x0, g.coord] as P2, b: [x1, g.coord] as P2 })),
  ];
}

/**
 * Areas on the plan of a story: the slabs of that story (plan polygons, openings as holes,
 * Package 01.7) and, on the lowest story, the footing outlines (Package 01.6, rotated rectangles).
 */
function planAreas(p: Project, storyId: string): Area2D[] {
  const out: Area2D[] = p.slabs.filter(s => s.storyId === storyId).map(s => ({
    id: s.id, pick: 'slab' as const, kind: s.kind, outline: s.boundary.map(q => [q.x, q.y] as P2), holes: s.openings.map(o => o.boundary.map(q => [q.x, q.y] as P2)),
  }));
  if (sortedStories(p)[0]?.id === storyId) for (const f of p.footings) {
    const c = Math.cos(f.rotation), s = Math.sin(f.rotation), hb = f.size.B / 2, hl = f.size.L / 2;
    const corner = (u: number, v: number): P2 => [f.center.x + u * c - v * s, f.center.y + u * s + v * c];
    out.push({ id: f.id, pick: 'footing', kind: 'footing', outline: [corner(-hb, -hl), corner(hb, -hl), corner(hb, hl), corner(-hb, hl)], holes: [] });
  }
  return out;
}

export function planView(p: Project, storyId: string, ext = 1500): View2D {
  const proj: Proj = v => [v[0], v[1]];
  const nodes = indexById(p.nodes), secs = indexById(p.sections);
  const shapes: Shape2D[] = [];
  // members off the story levels (roof framing above the Roof level, sloped beams) have no story
  // reference: they belong to their owner story, as in the 3D Active Story filter (PR #12 review)
  const owner = (m: Member) => {
    const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
    return a && b ? ownerStory(p, Math.min(a.z, b.z))?.id ?? null : null;
  };
  for (const m of p.members) {
    const where = m.type === 'beam'
      ? (m.storyId ?? owner(m)) === storyId ? 'on' : null
      : m.topStoryId === storyId ? 'below' : m.baseStoryId === storyId ? 'above'
        : !m.topStoryId && !m.baseStoryId && owner(m) === storyId ? 'above' : null;
    if (!where) continue;
    const s = shapeOf(p, m, proj, where, nodes, secs);
    if (s) shapes.push(s);
  }
  // columns first (drawn under beams); a column below wins over the same column above
  shapes.sort((a, b) => (a.type === b.type ? 0 : a.type === 'column' ? -1 : 1));
  const v = { shapes, areas: planAreas(p, storyId), datums: planGrids(p, ext, storyId), levels: [] };
  return { ...v, box: boxOf(v) };
}

/** Elevation on grid line `gridId` of axis 'x' (constant X; horizontal = Y) or 'y' (constant Y; horizontal = X). */
export function elevationView(p: Project, axis: 'x' | 'y', gridId: string, ext = 1500): View2D {
  const g = p.grids[axis].find(q => q.id === gridId);
  if (!g) throw new Error('ไม่พบเส้นกริด');
  const tol = p.settings.mergeTolerance;
  const on = (v: number) => Math.abs(v - g.coord) <= tol;
  const k = axis === 'x' ? 0 : 1, h = axis === 'x' ? 1 : 0;
  const proj: Proj = v => [v[h], v[2]];
  const nodes = indexById(p.nodes), secs = indexById(p.sections);
  const shapes: Shape2D[] = [];
  for (const m of p.members) {
    const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
    if (!a || !b || !on([a.x, a.y][k]) || !on([b.x, b.y][k])) continue;
    const s = shapeOf(p, m, proj, 'on', nodes, secs);
    if (s) shapes.push(s);
  }
  const cross = sortedGrid(p, axis === 'x' ? 'y' : 'x');
  const st = sortedStories(p);
  const hs = [...cross.map(c => c.coord), ...shapes.flatMap(s => s.line.map(q => q[0]))];
  const zs = [...st.map(s => s.elevation), ...shapes.flatMap(s => s.line.map(q => q[1]))];
  const rh = finiteRange(hs) ?? [0, 0], rz = finiteRange(zs) ?? [0, 0];
  const h0 = rh[0] - ext, h1 = rh[1] + ext;
  const z0 = rz[0] - ext / 2, z1 = rz[1] + ext / 2;
  const v = {
    shapes,
    // v9: a line with a story range is drawn over its own stories only (plus a short margin)
    datums: cross.map(c => {
      const lim = gridRangeLimits(p, c);
      const lo = lim ? Math.max(z0, lim[0] - ext / 4) : z0, hi = lim ? Math.min(z1, lim[1] + ext / 4) : z1;
      return { id: c.id, label: c.label, a: [c.coord, lo] as P2, b: [c.coord, hi] as P2 };
    }),
    levels: st.map(s => ({ id: s.id, label: s.name, a: [h0, s.elevation] as P2, b: [h1, s.elevation] as P2 })),
    areas: [] as Area2D[], // slabs are drawn in plan only (Package 01.7)
  };
  return { ...v, box: boxOf(v) };
}
