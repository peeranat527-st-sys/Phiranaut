/**
 * Package 01.9 — roof plane geometry (pure, no schema change): the planes, ridge / hip /
 * valley lines of flat, shed, gable, hip and butterfly roofs over a rectangle. Used by the
 * steel rafter roof framing (rafters.ts). Sloped roof SLABS are not created: slabs are flat
 * plan polygons in the schema (Package 01.7); roof cladding comes with loads (Package 02).
 *
 * Footprint = the rectangle of the wall / beam lines (x0..x1, y0..y1) at level `eaveZ`.
 * For pitched shapes the planes pass through the footprint edges at `eaveZ`, so an
 * overhang `o` drops the outer edge by o·tanθ. Butterfly: the valley is at `eaveZ`
 * and the outer edges rise. Hip: the ridge always runs along the longer side
 * (square footprint → pyramid, no ridge).
 */
import type { Vec3 } from '../coords/transform';

export const ROOF_SHAPES = ['flat', 'shed', 'gable', 'hip', 'butterfly'] as const;
export type RoofShape = (typeof ROOF_SHAPES)[number];
export const ROOF_SHAPE_LABEL: Record<RoofShape, string> = {
  flat: 'Flat (หลังคาแบน/ดาดฟ้า)',
  shed: 'Shed (เพิงหมาแหงน)',
  gable: 'Gable (จั่ว)',
  hip: 'Hip (ปั้นหยา)',
  butterfly: 'Butterfly (ผีเสื้อ/ตัววี)',
};
export const MAX_ROOF_PITCH = 75; // degrees

export interface RoofOptions {
  shape: RoofShape;
  /** wall / beam lines, mm */
  footprint: { x0: number; x1: number; y0: number; y1: number };
  /** mm: level where the planes meet the footprint (butterfly: the valley) */
  eaveZ: number;
  /** degrees from horizontal (ignored for flat) */
  pitchDeg: number;
  /** mm ≥ 0, all round */
  overhang: number;
  /** direction of the ridge (gable), valley (butterfly) or of the slope's contour lines (shed) */
  ridgeAxis: 'x' | 'y';
  /** shed only: high side at the low-coordinate edge instead of the high one */
  flip?: boolean;
}

/** 'post' = short column (เสาตุ๊กตา) from a footprint corner at eaveZ up to a roof plane above it */
export type RoofLineKind = 'ridge' | 'hip' | 'valley' | 'post';
export interface RoofLine { kind: RoofLineKind; a: Vec3; b: Vec3 }
export interface RoofPiece { pts: Vec3[]; part: 'main' | 'overhang' }
export interface RoofGeometry {
  /** whole roof planes (one per slope) */
  planes: Vec3[][];
  /**
   * The planes cut at the footprint (wall / beam lines): the part inside has its corners on
   * the footprint corners (the column tops), the overhang shares nodes with it — so the roof
   * is connected to the frame in the analytical model. Without overhang: pieces = planes.
   */
  pieces: RoofPiece[];
  lines: RoofLine[];
  /** mm: highest point above eaveZ */
  rise: number;
}

/** Pure geometry of the roof planes and ridge / hip / valley lines (mm). */
export function roofGeometry(o: RoofOptions): RoofGeometry {
  const { x0, x1, y0, y1 } = o.footprint;
  if (![x0, x1, y0, y1, o.eaveZ, o.overhang, o.pitchDeg].every(Number.isFinite)) throw new Error('ค่าหลังคาต้องเป็นตัวเลข');
  if (!(x1 > x0) || !(y1 > y0)) throw new Error('ขอบเขตหลังคาต้องมีความกว้างทั้งแกน X และ Y');
  if (o.overhang < 0) throw new Error('ระยะชายคาต้องไม่ติดลบ');
  if (o.shape !== 'flat' && !(o.pitchDeg > 0 && o.pitchDeg <= MAX_ROOF_PITCH)) throw new Error(`ความชันหลังคาต้องมากกว่า 0 และไม่เกิน ${MAX_ROOF_PITCH}°`);
  const t = o.shape === 'flat' ? 0 : Math.tan((o.pitchDeg * Math.PI) / 180);
  const ov = o.overhang, z0 = o.eaveZ;
  // hip: ridge along the longer side; others: as chosen
  const axis = o.shape === 'hip' ? (x1 - x0 >= y1 - y0 ? 'x' : 'y') : o.ridgeAxis;
  // local frame: u along the ridge, v across it
  const [u0, u1, v0, v1] = axis === 'x' ? [x0, x1, y0, y1] : [y0, y1, x0, x1];
  const P = (u: number, v: number, z: number): Vec3 => (axis === 'x' ? [u, v, z] : [v, u, z]);
  const U0 = u0 - ov, U1 = u1 + ov, V0 = v0 - ov, V1 = v1 + ov, vm = (v0 + v1) / 2, half = (v1 - v0) / 2;
  const planes: Vec3[][] = [], lines: RoofLine[] = [];
  let rise = 0;
  switch (o.shape) {
    case 'flat':
      planes.push([P(U0, V0, z0), P(U1, V0, z0), P(U1, V1, z0), P(U0, V1, z0)]);
      break;
    case 'shed': {
      // z = z0 + t·(v − v0) (or mirrored); planes pass through the low wall line at z0
      const z = (v: number) => z0 + t * (o.flip ? v1 - v : v - v0);
      planes.push([P(U0, V0, z(V0)), P(U1, V0, z(V0)), P(U1, V1, z(V1)), P(U0, V1, z(V1))]);
      rise = Math.max(z(V0), z(V1)) - z0;
      break;
    }
    case 'gable': {
      const zl = z0 - t * ov, zr = z0 + t * half;
      planes.push([P(U0, V0, zl), P(U1, V0, zl), P(U1, vm, zr), P(U0, vm, zr)]);
      planes.push([P(U0, vm, zr), P(U1, vm, zr), P(U1, V1, zl), P(U0, V1, zl)]);
      lines.push({ kind: 'ridge', a: P(U0, vm, zr), b: P(U1, vm, zr) });
      rise = zr - z0;
      break;
    }
    case 'butterfly': {
      const zh = z0 + t * (half + ov);
      planes.push([P(U0, V0, zh), P(U1, V0, zh), P(U1, vm, z0), P(U0, vm, z0)]);
      planes.push([P(U0, vm, z0), P(U1, vm, z0), P(U1, V1, zh), P(U0, V1, zh)]);
      lines.push({ kind: 'valley', a: P(U0, vm, z0), b: P(U1, vm, z0) });
      rise = zh - z0;
      break;
    }
    case 'hip': {
      // eaves on the outer rectangle at zl; ridge inset by the half-width b of the outer rectangle
      const zl = z0 - t * ov, b = (V1 - V0) / 2, zr = zl + t * b;
      const ra = U0 + b, rb = U1 - b;
      const tol = 1e-6 * Math.max(U1 - U0, V1 - V0);
      const A = P(U0, V0, zl), B = P(U1, V0, zl), C = P(U1, V1, zl), D = P(U0, V1, zl);
      if (rb - ra > tol) {
        const R1 = P(ra, vm, zr), R2 = P(rb, vm, zr);
        planes.push([A, B, R2, R1], [B, C, R2], [C, D, R1, R2], [D, A, R1]);
        lines.push({ kind: 'ridge', a: R1, b: R2 }, { kind: 'hip', a: A, b: R1 }, { kind: 'hip', a: D, b: R1 }, { kind: 'hip', a: B, b: R2 }, { kind: 'hip', a: C, b: R2 });
      } else {
        const apex = P((U0 + U1) / 2, vm, zr);
        planes.push([A, B, apex], [B, C, apex], [C, D, apex], [D, A, apex]);
        for (const q of [A, B, C, D]) lines.push({ kind: 'hip', a: q, b: apex });
      }
      rise = zr - z0;
      break;
    }
  }
  const tolC = 1e-6 * Math.max(x1 - x0, y1 - y0, 1);
  const pieces = ov <= tolC ? planes.map(pts => ({ pts, part: 'main' as const })) : planes.flatMap(pl => cutAtFootprint(pl, o.footprint, axis, tolC));
  // ridge / hip / valley lines are split where they pass a roof corner (e.g. a hip over a corner column)
  const corners = pieces.flatMap(pc => pc.pts);
  const split = lines.flatMap(l => splitLine(l, corners, tolC));
  // posts where a roof plane passes ABOVE a footprint corner (shed high side, butterfly outer edges)
  for (const [cx, cy] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
    const top = corners.find(q => Math.abs(q[0] - cx) <= tolC && Math.abs(q[1] - cy) <= tolC && q[2] > z0 + tolC);
    if (top && !corners.some(q => Math.abs(q[0] - cx) <= tolC && Math.abs(q[1] - cy) <= tolC && Math.abs(q[2] - z0) <= tolC)) split.push({ kind: 'post', a: [cx, cy, z0], b: top });
  }
  return { planes, pieces, lines: split, rise };
}

// ---------------------------------------------------------------- cutting at the footprint
type P2 = [number, number];
const area2 = (q: readonly P2[]) => q.reduce((a, p, i) => { const n = q[(i + 1) % q.length]; return a + p[0] * n[1] - n[0] * p[1]; }, 0) / 2;
const ccw = (q: P2[]) => (area2(q) < 0 ? [...q].reverse() : q);
const same = (a: P2, b: P2, tol: number) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol;

/** Clip a convex polygon by the half-plane  s·(p[k] − c) ≥ 0. */
function clipHalf(q: P2[], k: 0 | 1, c: number, sgn: 1 | -1): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length];
    const da = sgn * (a[k] - c), db = sgn * (b[k] - c);
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
  }
  return out;
}
/** distance-free test: is p on segment ab (within tol)? returns the parameter or null */
function onSeg(p: P2, a: P2, b: P2, tol: number): number | null {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  if (L2 === 0) return null;
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2;
  const ex = a[0] + t * dx - p[0], ey = a[1] + t * dy - p[1];
  return t >= -tol / Math.sqrt(L2) && t <= 1 + tol / Math.sqrt(L2) && Math.hypot(ex, ey) <= tol ? t : null;
}
const onBoundary = (p: P2, q: readonly P2[], tol: number) => q.some((a, i) => onSeg(p, a, q[(i + 1) % q.length], tol) !== null);

/**
 * Outer convex polygon O minus inner convex polygon I ⊂ O (plan). For every run of I edges
 * that are not on O's boundary, one piece: O's boundary from the run's end vertex back round
 * to its start, then the run reversed. Returns null when I shares no edge with O (a ring).
 */
function difference(O: P2[], I: P2[], tol: number): P2[][] | null {
  // O with I's boundary vertices inserted, CCW
  const aug: P2[] = [];
  O.forEach((a, i) => {
    const b = O[(i + 1) % O.length];
    aug.push(a);
    I.map(p => ({ p, t: onSeg(p, a, b, tol) })).filter(x => x.t !== null && !same(x.p, a, tol) && !same(x.p, b, tol)).sort((x, y) => x.t! - y.t!).forEach(x => aug.push(x.p));
  });
  const n = I.length;
  const shared = I.map((a, i) => { const b = I[(i + 1) % n]; return onBoundary(a, O, tol) && onBoundary(b, O, tol) && onBoundary([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], O, tol); });
  if (!shared.some(Boolean)) return null;
  const out: P2[][] = [];
  const start = shared.indexOf(true);
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (shared[i] || !shared[(i - 1 + n) % n]) continue; // a non-shared run starts at vertex i
    let j = i;
    const run: P2[] = [I[i]];
    while (!shared[j]) { j = (j + 1) % n; run.push(I[j]); }
    const a = run[0], b = run[run.length - 1];
    const ia = aug.findIndex(q => same(q, a, tol)), ib = aug.findIndex(q => same(q, b, tol));
    if (ia < 0 || ib < 0) return null;
    const walk: P2[] = [];
    for (let m = ia; ; m = (m + 1) % aug.length) { walk.push(aug[m]); if (m === ib) break; }
    const piece = [...walk, ...run.slice(1, -1).reverse()];
    if (Math.abs(area2(piece)) > tol * tol) out.push(piece);
  }
  return out;
}

/** unit normal of a planar loop (Newell's method), null when the loop has no area */
function planeNormal(pts: readonly Vec3[]): Vec3 | null {
  let nx = 0, ny = 0, nz = 0;
  const o = pts[0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const [ax, ay, az] = [a[0] - o[0], a[1] - o[1], a[2] - o[2]], [bx, by, bz] = [b[0] - o[0], b[1] - o[1], b[2] - o[2]];
    nx += (ay - by) * (az + bz); ny += (az - bz) * (ax + bx); nz += (ax - bx) * (ay + by);
  }
  const L = Math.hypot(nx, ny, nz);
  return L > 0 && Number.isFinite(L) ? [nx / L, ny / L, nz / L] : null;
}

function cutAtFootprint(plane: Vec3[], fp: RoofOptions['footprint'], axis: 'x' | 'y', tol: number): RoofPiece[] {
  const nrm = planeNormal(plane);
  if (!nrm || Math.abs(nrm[2]) < 1e-9) return [{ pts: plane, part: 'main' }];
  const [nx, ny, nz] = nrm, [px, py, pz] = plane[0];
  const lift = (q: P2): Vec3 => [q[0], q[1], pz - (nx * (q[0] - px) + ny * (q[1] - py)) / nz];
  const pieces = (O: P2[]): RoofPiece[] => {
    let I = O;
    I = clipHalf(I, 0, fp.x0, 1); I = clipHalf(I, 0, fp.x1, -1); I = clipHalf(I, 1, fp.y0, 1); I = clipHalf(I, 1, fp.y1, -1);
    I = ccw(I.filter((q, i) => !same(q, I[(i + 1) % I.length], tol)));
    if (I.length < 3 || Math.abs(area2(I)) <= tol * tol) return [{ pts: O.map(lift), part: 'overhang' }];
    if (Math.abs(area2(I) - area2(O)) <= tol * Math.sqrt(Math.abs(area2(O)))) return [{ pts: O.map(lift), part: 'main' }];
    const rest = difference(O, I, tol);
    if (rest === null) {
      // ring (flat / shed with overhang all round): cut through the middle, across the ridge axis direction
      const k: 0 | 1 = axis === 'x' ? 1 : 0, c = k === 1 ? (fp.y0 + fp.y1) / 2 : (fp.x0 + fp.x1) / 2;
      return [clipHalf(O, k, c, -1), clipHalf(O, k, c, 1)].map(ccw).flatMap(pieces);
    }
    return [{ pts: I.map(lift), part: 'main' }, ...rest.map(q => ({ pts: q.map(lift), part: 'overhang' as const }))];
  };
  return pieces(ccw(plane.map(q => [q[0], q[1]] as P2)));
}

function splitLine(l: RoofLine, pts: readonly Vec3[], tol: number): RoofLine[] {
  const d = [l.b[0] - l.a[0], l.b[1] - l.a[1], l.b[2] - l.a[2]], L = Math.hypot(d[0], d[1], d[2]);
  const ts = new Map<string, number>();
  for (const q of pts) {
    const t = ((q[0] - l.a[0]) * d[0] + (q[1] - l.a[1]) * d[1] + (q[2] - l.a[2]) * d[2]) / (L * L);
    if (t * L <= tol || (1 - t) * L <= tol) continue;
    const e = Math.hypot(l.a[0] + t * d[0] - q[0], l.a[1] + t * d[1] - q[1], l.a[2] + t * d[2] - q[2]);
    if (e <= tol) ts.set(t.toFixed(9), t);
  }
  const cuts = [0, ...[...ts.values()].sort((a, b) => a - b), 1];
  const at = (t: number): Vec3 => (t === 0 ? l.a : t === 1 ? l.b : [l.a[0] + t * d[0], l.a[1] + t * d[1], l.a[2] + t * d[2]]);
  return cuts.slice(1).map((t, i) => ({ kind: l.kind, a: at(cuts[i]), b: at(t) }));
}
