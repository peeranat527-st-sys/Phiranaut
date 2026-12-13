/**
 * Slabs and openings (Package 01.7, schema v6, ADR-026).
 *
 *  - kinds: slab on ground, cast-in-place slab on beams, precast planks (+ cast topping)
 *  - a slab is a plan polygon (mm) at its story: top of slab = story elevation + levelOffset, so
 *    a slab follows its story when the story elevation changes
 *  - openings (stair, shaft …) are polygons strictly inside the slab
 *  - created from grid bays (cells with beams on all 4 sides are offered first) or from a polygon
 *
 * Geometry only: no load, no reinforcement, no deflection. Thickness limits are SAMPLE values.
 * The engine (engine/civilverse_engine/validate.py) uses the same geometry functions and rules.
 */
import { GEOM_EPS_MM } from './foundations';
import { gridsOnStory } from './grid';
import { indexById, nextIds } from './project';
import { MAX_OBJECTS, type OpeningKind, type Project, type Slab, type SlabKind, type SlabOpening } from './schema';

export type XY = { x: number; y: number };

export const SLAB_KIND_LABEL: Record<SlabKind, string> = { onGround: 'พื้นวางบนดิน', castInPlace: 'พื้นหล่อในที่ (บนคาน)', precast: 'พื้นสำเร็จรูป (แผ่นพื้น + topping)' };
export const OPENING_KIND_LABEL: Record<OpeningKind, string> = { stair: 'ช่องบันได', shaft: 'ช่องท่อ', other: 'ช่องเปิดอื่น' };

export const SLAB_RULES = {
  sample: true,
  source: 'SAMPLE — ความหนาขั้นต่ำเป็นค่าตัวอย่าง ยังไม่ได้ตรวจกับมาตรฐาน (มยผ./วสท./ผู้ผลิตแผ่นพื้น) · ต้องให้ Founder ยืนยันก่อนใช้งานจริง',
  /** minimum slab (precast: plank) thickness, mm — sample */
  minThickness: { onGround: 100, castInPlace: 100, precast: 50 } as Record<SlabKind, number>,
  /** minimum cast topping on precast planks, mm — sample */
  minTopping: 50,
  /** a precast edge is a bearing edge when |cos(edge, span)| ≤ this (edge within ~6° of perpendicular to the span) */
  bearingCos: 0.1,
};

/** Default sizes for new slabs (mm) — SAMPLE values for modelling, not a design. */
export const SLAB_DEFAULTS: Record<SlabKind, { thickness: number; topping: number }> = {
  onGround: { thickness: 100, topping: 0 },
  castInPlace: { thickness: 120, topping: 0 },
  precast: { thickness: 50, topping: 50 },
};

// ------------------------------------------------------------------ plane geometry
const orient = (a: XY, b: XY, c: XY) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

export function signedArea(pts: readonly XY[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; }
  return a / 2;
}

export function segmentDistance(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Do segments ab and cd cross or come within eps of each other (touching counts)? */
export function segmentsMeet(a: XY, b: XY, c: XY, d: XY, eps: number): boolean {
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
  return Math.min(segmentDistance(c, a, b), segmentDistance(d, a, b), segmentDistance(a, c, d), segmentDistance(b, c, d)) <= eps;
}

/** Limits of the schema (SlabSchema: boundary ≤ 1000 points, openings ≤ 1000 per slab). */
export const MAX_POLYGON_POINTS = 1000;
export const MAX_OPENINGS = 1000;

export type PolygonProblem = 'few' | 'tooMany' | 'nonFinite' | 'duplicate' | 'zeroArea' | 'selfIntersect';
export const POLYGON_PROBLEM_LABEL: Record<PolygonProblem, string> = {
  few: 'มีจุดน้อยกว่า 3 จุด',
  tooMany: `มีจุดเกิน ${MAX_POLYGON_POINTS} จุด`,
  nonFinite: 'มีพิกัดที่ไม่ใช่ตัวเลข/เกินช่วง',
  duplicate: 'มีจุดซ้ำกันติดกัน',
  zeroArea: 'พื้นที่เป็นศูนย์',
  selfIntersect: 'เส้นขอบตัดกันเอง',
};

/** First problem of a polygon (null when it is a simple polygon with area). tol = merge tolerance, mm. */
export function polygonProblem(pts: readonly XY[], tol: number): PolygonProblem | null {
  const n = pts.length;
  if (n < 3) return 'few';
  if (n > MAX_POLYGON_POINTS) return 'tooMany'; // PR #10 review: the file must stay readable (schema limit)
  if (!pts.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) return 'nonFinite';
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; if (Math.hypot(q.x - p.x, q.y - p.y) <= tol) return 'duplicate'; }
  const A = signedArea(pts);
  if (!Number.isFinite(A)) return 'nonFinite';
  if (!(Math.abs(A) > tol * tol)) return 'zeroArea';
  const eps = GEOM_EPS_MM;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    // spike: the next edge folds back onto this one
    const c = pts[(i + 2) % n];
    const ux = a.x - b.x, uy = a.y - b.y, vx = c.x - b.x, vy = c.y - b.y;
    if (Math.abs(ux * vy - uy * vx) <= 1e-9 * Math.hypot(ux, uy) * Math.hypot(vx, vy) && ux * vx + uy * vy > 0) return 'selfIntersect';
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // adjacent through the closing vertex
      if (segmentsMeet(a, b, pts[j], pts[(j + 1) % n], eps)) return 'selfIntersect';
    }
  }
  return null;
}

/** 1 inside, 0 on the boundary (within eps), −1 outside. */
export function pointInPolygon(p: XY, poly: readonly XY[], eps = GEOM_EPS_MM): 1 | 0 | -1 {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (segmentDistance(p, a, b) <= eps) return 0;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside ? 1 : -1;
}

type Tri = [XY, XY, XY];
/** Ear-clipping triangulation of a simple polygon (any orientation). */
export function triangulate(poly: readonly XY[]): Tri[] {
  const pts = signedArea(poly) < 0 ? [...poly].reverse() : [...poly];
  const idx = pts.map((_, i) => i);
  const out: Tri[] = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 4 * pts.length * pts.length) {
    let clipped = false;
    for (let k = 0; k < idx.length; k++) {
      const ia = idx[(k + idx.length - 1) % idx.length], ib = idx[k], ic = idx[(k + 1) % idx.length];
      const a = pts[ia], b = pts[ib], c = pts[ic];
      const o = orient(a, b, c);
      if (Math.abs(o) <= 1e-12 * Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y)) { idx.splice(k, 1); clipped = true; break; } // collinear vertex
      if (o < 0) continue; // reflex
      let ear = true;
      for (const m of idx) {
        if (m === ia || m === ib || m === ic) continue;
        const p = pts[m];
        if (orient(a, b, p) >= 0 && orient(b, c, p) >= 0 && orient(c, a, p) >= 0) { ear = false; break; }
      }
      if (ear) { out.push([a, b, c]); idx.splice(k, 1); clipped = true; break; }
    }
    if (!clipped) break; // numerically stuck (should not happen for a valid simple polygon)
  }
  if (idx.length === 3) out.push([pts[idx[0]], pts[idx[1]], pts[idx[2]]]);
  return out;
}

/** Interiors of two triangles intersect by more than eps (separating-axis test; touching = no). */
function trianglesOverlap(t: Tri, u: Tri, eps: number): boolean {
  for (const tri of [t, u]) {
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3];
      const nx = -(b.y - a.y), ny = b.x - a.x, L = Math.hypot(nx, ny);
      if (!(L > 0)) return false;
      const pr = (q: XY) => (q.x * nx + q.y * ny) / L;
      const p1 = t.map(pr), p2 = u.map(pr);
      if (Math.max(...p1) <= Math.min(...p2) + eps || Math.max(...p2) <= Math.min(...p1) + eps) return false;
    }
  }
  return true;
}

const bbox = (pts: readonly XY[]) => ({ x0: Math.min(...pts.map(p => p.x)), x1: Math.max(...pts.map(p => p.x)), y0: Math.min(...pts.map(p => p.y)), y1: Math.max(...pts.map(p => p.y)) });

/** Do two simple polygons share area (more than a touching edge or corner)? */
export function polygonsOverlap(A: readonly XY[], B: readonly XY[], eps = GEOM_EPS_MM): boolean {
  const a = bbox(A), b = bbox(B);
  if (a.x1 <= b.x0 + eps || b.x1 <= a.x0 + eps || a.y1 <= b.y0 + eps || b.y1 <= a.y0 + eps) return false;
  const ta = triangulate(A), tb = triangulate(B);
  for (const t of ta) for (const u of tb) if (trianglesOverlap(t, u, eps)) return true;
  return false;
}

/** Is the opening strictly inside the slab (no vertex on or outside the slab edge, no edge touching it)? */
export function openingInside(O: readonly XY[], S: readonly XY[], eps = GEOM_EPS_MM): boolean {
  if (!O.every(p => pointInPolygon(p, S, eps) === 1)) return false;
  for (let i = 0; i < O.length; i++) for (let j = 0; j < S.length; j++) if (segmentsMeet(O[i], O[(i + 1) % O.length], S[j], S[(j + 1) % S.length], eps)) return false;
  return true;
}

/** Proper crossing of segments ab and cd (interiors cross; touching does not count). */
function properCross(a: XY, b: XY, c: XY, d: XY): boolean {
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
  return ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0));
}
/**
 * Is polygon B within polygon O (on the boundary counts)? Used for a slab placed inside another slab's
 * opening. PR #10 review: every edge of B is split at each point where it meets O's boundary (crossings
 * and O's vertices on it), and the middle of EVERY piece must be inside or on O; and no vertex of O may be
 * strictly inside B (a notch of O poking into B). Sampling only end and mid points missed pieces outside O.
 */
export function polygonWithin(B: readonly XY[], O: readonly XY[], eps = GEOM_EPS_MM): boolean {
  if (O.some(v => pointInPolygon(v, B, eps) === 1)) return false;
  for (let i = 0; i < B.length; i++) {
    const a = B[i], b = B[(i + 1) % B.length];
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    if (!(L2 > 0)) continue;
    const ts = [0, 1];
    for (let j = 0; j < O.length; j++) {
      const c = O[j], d = O[(j + 1) % O.length];
      if (properCross(a, b, c, d)) {
        const den = dx * (d.y - c.y) - dy * (d.x - c.x);
        ts.push(((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den);
      }
      if (segmentDistance(c, a, b) <= eps) ts.push(((c.x - a.x) * dx + (c.y - a.y) * dy) / L2);
    }
    ts.sort((u, v) => u - v);
    for (let k = 0; k + 1 < ts.length; k++) {
      const t0 = Math.max(0, ts[k]), t1 = Math.min(1, ts[k + 1]);
      if (!(t1 > t0)) continue;
      const tm = (t0 + t1) / 2;
      if (pointInPolygon({ x: a.x + tm * dx, y: a.y + tm * dy }, O, eps) < 0) return false;
    }
    if (pointInPolygon(a, O, eps) < 0) return false;
  }
  return true;
}
/** Do two slabs share area, leaving out the area of their openings (a slab inside another's opening is fine)? */
export function slabsOverlap(A: Pick<Slab, 'boundary' | 'openings'>, B: Pick<Slab, 'boundary' | 'openings'>): boolean {
  if (!polygonsOverlap(A.boundary, B.boundary)) return false;
  if (A.openings.some(o => polygonWithin(B.boundary, o.boundary)) || B.openings.some(o => polygonWithin(A.boundary, o.boundary))) return false;
  return true;
}

/** Is segment ab covered (within tol) by the union of the given collinear segments? */
export function edgeCovered(a: XY, b: XY, segs: readonly (readonly [XY, XY])[], tol: number): boolean {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(L > tol)) return true;
  const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
  const iv: [number, number][] = [];
  for (const [c, d] of segs) {
    const dc = Math.abs((c.x - a.x) * uy - (c.y - a.y) * ux), dd = Math.abs((d.x - a.x) * uy - (d.y - a.y) * ux);
    if (!(dc <= tol && dd <= tol)) continue;
    const t1 = (c.x - a.x) * ux + (c.y - a.y) * uy, t2 = (d.x - a.x) * ux + (d.y - a.y) * uy;
    const lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(L, Math.max(t1, t2));
    if (hi > lo) iv.push([lo, hi]);
  }
  iv.sort((p, q) => p[0] - q[0]);
  let reach = 0;
  for (const [lo, hi] of iv) { if (lo > reach + tol) return false; reach = Math.max(reach, hi); }
  return reach >= L - tol;
}

export function rectPolygon(cx: number, cy: number, w: number, l: number): XY[] {
  return [{ x: cx - w / 2, y: cy - l / 2 }, { x: cx + w / 2, y: cy - l / 2 }, { x: cx + w / 2, y: cy + l / 2 }, { x: cx - w / 2, y: cy + l / 2 }];
}
const ccw = (pts: readonly XY[]): XY[] => (signedArea(pts) < 0 ? [...pts].reverse() : [...pts]).map(p => ({ x: p.x, y: p.y }));

// ------------------------------------------------------------------ slab properties
export function slabTopZ(p: Project, s: Slab): number {
  const st = p.stories.find(q => q.id === s.storyId);
  return st ? st.elevation + s.levelOffset : NaN;
}
/** Total depth drawn: thickness (+ topping for precast). */
export const slabDepth = (s: Slab) => s.thickness + (s.kind === 'precast' ? s.topping : 0);
/** Net plan area = boundary − openings, mm². */
export function slabNetArea(s: Slab): number {
  return Math.abs(signedArea(s.boundary)) - s.openings.reduce((a, o) => a + Math.abs(signedArea(o.boundary)), 0);
}
/** Cast-in-place concrete volume, mm³: net area × thickness (precast: × topping only). */
export function slabConcreteVolume(s: Slab): number {
  return slabNetArea(s) * (s.kind === 'precast' ? s.topping : s.thickness);
}
export function slabQuantities(p: Project): { castVolume: number; precastArea: number } {
  let castVolume = 0, precastArea = 0;
  for (const s of p.slabs) { castVolume += slabConcreteVolume(s); if (s.kind === 'precast') precastArea += slabNetArea(s); }
  return { castVolume, precastArea };
}

/** Plan segments of the beams on a story (analytical lines between their nodes). */
export function storyBeamSegments(p: Project, storyId: string): [XY, XY][] {
  const nodes = indexById(p.nodes);
  const out: [XY, XY][] = [];
  for (const m of p.members) {
    if (m.type !== 'beam' || m.storyId !== storyId) continue;
    const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
    if (a && b && [a.x, a.y, b.x, b.y].every(Number.isFinite)) out.push([{ x: a.x, y: a.y }, { x: b.x, y: b.y }]);
  }
  return out;
}
/** Which edges of a polygon (edge i = point i → i+1) lie on beams of the story. */
export function supportedEdges(p: Project, storyId: string, poly: readonly XY[]): boolean[] {
  const segs = storyBeamSegments(p, storyId), tol = p.settings.mergeTolerance;
  return poly.map((a, i) => edgeCovered(a, poly[(i + 1) % poly.length], segs, tol));
}
/** Precast: edges about perpendicular to the span direction (where the planks bear). */
export function bearingEdges(s: Pick<Slab, 'boundary' | 'spanAngle'>): boolean[] {
  const dx = Math.cos(s.spanAngle), dy = Math.sin(s.spanAngle);
  return s.boundary.map((a, i) => {
    const b = s.boundary[(i + 1) % s.boundary.length], L = Math.hypot(b.x - a.x, b.y - a.y);
    return L > 0 && Math.abs(((b.x - a.x) * dx + (b.y - a.y) * dy) / L) <= SLAB_RULES.bearingCos;
  });
}

// ------------------------------------------------------------------ grid bays
export interface Bay {
  key: string;
  label: string;
  polygon: XY[];
  /** bottom, right, top, left edge on beams of the story */
  edges: boolean[];
  supported: boolean;
  /** a slab of this story already covers part of the bay */
  occupied: boolean;
}
/** Grid cells of a story, with beam support on each side (row by row, from the first Y line). */
export function slabBays(p: Project, storyId: string): Bay[] {
  const gx = gridsOnStory(p, 'x', storyId), gy = gridsOnStory(p, 'y', storyId); // v9
  const mine = p.slabs.filter(s => s.storyId === storyId && polygonProblem(s.boundary, p.settings.mergeTolerance) === null);
  const out: Bay[] = [];
  for (let j = 0; j + 1 < gy.length; j++) for (let i = 0; i + 1 < gx.length; i++) {
    const poly = [{ x: gx[i].coord, y: gy[j].coord }, { x: gx[i + 1].coord, y: gy[j].coord }, { x: gx[i + 1].coord, y: gy[j + 1].coord }, { x: gx[i].coord, y: gy[j + 1].coord }];
    const edges = supportedEdges(p, storyId, poly);
    out.push({
      key: `${gx[i].id}:${gx[i + 1].id}:${gy[j].id}:${gy[j + 1].id}`,
      label: `${gx[i].label}-${gx[i + 1].label}/${gy[j].label}-${gy[j + 1].label}`,
      polygon: poly, edges, supported: edges.every(Boolean),
      occupied: mine.some(s => polygonsOverlap(s.boundary, poly)),
    });
  }
  return out;
}

// ------------------------------------------------------------------ edits
export interface SlabOptions {
  kind: SlabKind;
  thickness: number;
  topping?: number;
  levelOffset?: number;
  /** rad about global Z; precast span direction */
  spanAngle?: number;
  materialId: string;
}

function checkOptions(p: Project, o: SlabOptions) {
  if (!(Number.isFinite(o.thickness) && o.thickness > 0)) throw new Error('ความหนาพื้นต้องมากกว่า 0');
  const top = o.topping ?? 0;
  if (!(Number.isFinite(top) && top >= 0)) throw new Error('ความหนา topping ต้องไม่ติดลบ');
  if (!Number.isFinite(o.levelOffset ?? 0) || !Number.isFinite(o.spanAngle ?? 0)) throw new Error('ค่าระดับ/ทิศทางพาดต้องเป็นตัวเลข');
  if (!p.materials.some(m => m.id === o.materialId)) throw new Error(`ไม่พบวัสดุ ${o.materialId}`);
}

/** Create slabs from plan polygons (mm) on a story. Every polygon must be simple. */
export function createSlabs(p: Project, storyId: string, polygons: readonly (readonly XY[])[], o: SlabOptions): { project: Project; slabIds: string[] } {
  if (!p.stories.some(s => s.id === storyId)) throw new Error(`ไม่พบชั้น ${storyId}`);
  checkOptions(p, o);
  polygons.forEach((poly, i) => {
    const pr = polygonProblem(poly, p.settings.mergeTolerance);
    if (pr) throw new Error(`รูปพื้นที่ ${i + 1}: ${POLYGON_PROBLEM_LABEL[pr]}`);
  });
  if (p.slabs.length + polygons.length > MAX_OBJECTS) throw new Error(`จำนวนพื้นเกิน ${MAX_OBJECTS} แผ่น`);
  const ids = nextIds('SL', p.slabs.map(s => s.id), polygons.length);
  const slabs: Slab[] = polygons.map((poly, i) => ({
    id: ids[i], kind: o.kind, name: '', storyId, levelOffset: o.levelOffset ?? 0, boundary: ccw(poly),
    thickness: o.thickness, topping: o.kind === 'precast' ? o.topping ?? 0 : 0, spanAngle: o.spanAngle ?? 0,
    openings: [], materialId: o.materialId, metadata: {},
  }));
  return { project: { ...p, slabs: [...p.slabs, ...slabs] }, slabIds: ids };
}

/** Create one slab per grid bay (keys from slabBays). Bays already holding a slab of the story are skipped. */
export function createSlabsFromBays(p: Project, storyId: string, bayKeys: readonly string[], o: SlabOptions): { project: Project; slabIds: string[]; skipped: string[] } {
  const bays = new Map(slabBays(p, storyId).map(b => [b.key, b]));
  const missing = bayKeys.filter(k => !bays.has(k));
  if (missing.length) throw new Error(`ไม่พบช่องกริด ${missing.join(', ')}`);
  const take = bayKeys.filter(k => !bays.get(k)!.occupied);
  const skipped = bayKeys.filter(k => bays.get(k)!.occupied).map(k => bays.get(k)!.label);
  const r = createSlabs(p, storyId, take.map(k => bays.get(k)!.polygon), o);
  const labels = new Map(take.map((k, i) => [r.slabIds[i], bays.get(k)!.label]));
  return { project: { ...r.project, slabs: r.project.slabs.map(s => (labels.has(s.id) ? { ...s, name: labels.get(s.id)! } : s)) }, slabIds: r.slabIds, skipped };
}

export type SlabPatch = Partial<Pick<Slab, 'name' | 'kind' | 'levelOffset' | 'thickness' | 'topping' | 'spanAngle' | 'materialId' | 'boundary'>>;
export function updateSlab(p: Project, id: string, patch: SlabPatch): Project {
  const s = p.slabs.find(q => q.id === id);
  if (!s) throw new Error(`ไม่พบพื้น ${id}`);
  const next: Slab = { ...s, ...patch, boundary: patch.boundary ? ccw(patch.boundary) : s.boundary };
  if (next.kind !== 'precast') next.topping = 0;
  checkOptions(p, next);
  const pr = polygonProblem(next.boundary, p.settings.mergeTolerance);
  if (pr) throw new Error(`รูปพื้น: ${POLYGON_PROBLEM_LABEL[pr]}`);
  return { ...p, slabs: p.slabs.map(q => (q.id === id ? next : q)) };
}

export function deleteSlabs(p: Project, ids: readonly string[]): Project {
  const S = new Set(ids);
  return { ...p, slabs: p.slabs.filter(s => !S.has(s.id)) };
}

/** Add an opening; it must be a simple polygon strictly inside the slab and clear of the other openings. */
export function addOpening(p: Project, slabId: string, o: { kind: OpeningKind; name?: string; boundary: readonly XY[] }): { project: Project; openingId: string } {
  const s = p.slabs.find(q => q.id === slabId);
  if (!s) throw new Error(`ไม่พบพื้น ${slabId}`);
  const pr = polygonProblem(o.boundary, p.settings.mergeTolerance);
  if (pr) throw new Error(`ช่องเปิด: ${POLYGON_PROBLEM_LABEL[pr]}`);
  if (!openingInside(o.boundary, s.boundary)) throw new Error(`ช่องเปิดต้องอยู่ภายในพื้น ${s.id} ทั้งหมด (ไม่แตะขอบพื้น) — ถ้าต้องการช่องชิดขอบให้แก้รูปพื้นแทน`);
  if (s.openings.length >= MAX_OPENINGS) throw new Error(`พื้นมีช่องเปิดครบ ${MAX_OPENINGS} ช่องแล้ว`);
  const hit = s.openings.find(q => polygonsOverlap(q.boundary, o.boundary));
  if (hit) throw new Error(`ช่องเปิดซ้อนกับ ${hit.id}`);
  const [id] = nextIds('OP', p.slabs.flatMap(q => q.openings.map(x => x.id)), 1);
  const op: SlabOpening = { id, kind: o.kind, name: o.name ?? '', boundary: ccw(o.boundary), metadata: {} };
  return { project: { ...p, slabs: p.slabs.map(q => (q.id === slabId ? { ...q, openings: [...q.openings, op] } : q)) }, openingId: id };
}

export function removeOpening(p: Project, slabId: string, openingId: string): Project {
  return { ...p, slabs: p.slabs.map(q => (q.id === slabId ? { ...q, openings: q.openings.filter(o => o.id !== openingId) } : q)) };
}

/**
 * Parse a pasted point list, one point per line: `x, y` (comma, semicolon, tab or spaces).
 * Values in the display unit, converted by toMm. Blank lines and lines starting with # are ignored.
 */
export function parsePointList(text: string, toMm: (v: number) => number = v => v): { points: XY[]; errors: string[] } {
  const points: XY[] = [], errors: string[] = [];
  const num = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
  text.split(/\r?\n/).forEach((line, i) => {
    const t = line.trim(), L = `บรรทัด ${i + 1}`;
    if (!t || t.startsWith('#')) return;
    const parts = t.split(t.includes('\t') ? /\t/ : /[,;]/.test(t) ? /[,;]/ : / +/).map(s => s.trim());
    if (parts.length !== 2 || parts.some(s => s === '')) { errors.push(`${L}: ต้องมีค่า x, y สองค่า`); return; }
    if (!parts.every(s => num.test(s))) { errors.push(`${L}: "${parts.join(', ')}" ไม่ใช่ตัวเลข`); return; }
    const x = toMm(Number(parts[0])), y = toMm(Number(parts[1]));
    if (!Number.isFinite(x) || !Number.isFinite(y)) { errors.push(`${L}: พิกัดเกินช่วงตัวเลข`); return; }
    points.push({ x, y });
  });
  return { points, errors };
}
