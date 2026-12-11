/**
 * Package 01.9b — steel rafter roof framing (no trusses): gable, hip and shed roofs of
 * box-section rafters with light-gauge C purlins — the usual Thai house roof
 * (อกไก่ · จันทัน · ตะเฆ่สัน · จันทันพราง · แป · ดั้ง).
 *
 * Same principles as the truss framing (Package 01.9a, ideas from Revit / Robot): every
 * piece is a beam (posts are columns) with metadata.framingRole; purlins cross the rafters
 * at shared nodes (split at every rafter) so the framing is one connected analytical model;
 * existing beams under a rafter / post are split there. Purlins and braces are pinned
 * (R-PIN), rafters / hips / ridge are continuous. Geometry only — sections and spacing are
 * the user's input, no loads and no design.
 *
 * Geometry follows the roof planes of roofs.ts: all planes pass through the footprint
 * edges at eaveZ with the same pitch, so the hips run at 45° in plan and purlin rows at the
 * same height meet exactly on the hips.
 */
import { memberLocalAxes, type Vec3 } from '../coords/transform';
import { addSection } from '../library/sections';
import { createBeamBetween, createColumnBetween } from './members';
import { ensureNode } from './nodes';
import { indexById } from './project';
import type { Beam, Project } from './schema';
import { roofGeometry } from './roofs';
import { CENTROID, PIN_RELEASE, PIN_RELEASE_ID, splitBeamsAt } from './trusses';

export const RAFTER_ROOF_SHAPES = ['gable', 'hip', 'shed'] as const;
export type RafterRoofShape = (typeof RAFTER_ROOF_SHAPES)[number];
export const RAFTER_ROOF_LABEL: Record<RafterRoofShape, string> = {
  gable: 'จั่ว (Gable)',
  hip: 'ปั้นหยา (Hip)',
  shed: 'เพิง (Shed)',
};
export const RAFTER_ROLES = ['ridge', 'hip', 'valley', 'rafter', 'jack', 'tie', 'post', 'strut', 'purlin', 'brace'] as const;
export type RafterRole = (typeof RAFTER_ROLES)[number];
export const RAFTER_ROLE_LABEL: Record<RafterRole, string> = {
  ridge: 'อกไก่', hip: 'ตะเฆ่สัน', valley: 'ตะเฆ่ราง', rafter: 'จันทัน', jack: 'จันทันพราง', tie: 'ขื่อ', post: 'ดั้ง', strut: 'ค้ำยันจันทัน', purlin: 'แป', brace: 'ค้ำยันทแยง',
};
export const MAX_RAFTER_PITCH = 60;

export interface RafterRoofOptions {
  shape: RafterRoofShape;
  /** wall / beam lines, mm */
  footprint: { x0: number; x1: number; y0: number; y1: number };
  /** mm: level of the eave beams (rafters bear on the footprint edges here) */
  eaveZ: number;
  pitchDeg: number;
  /** mm, horizontal, all round (gable: also past the gable ends) */
  overhang: number;
  /** gable / shed: ridge (or the high edge) direction. Hip: ignored (ridge on the long side) */
  ridgeAxis: 'x' | 'y';
  /** shed: high side at the low-coordinate edge */
  flip?: boolean;
  /** mm, max centre-to-centre of rafters along the eave */
  maxRafterSpacing: number;
  /** mm, max purlin spacing measured along the slope */
  maxPurlinSpacing: number;
  /**
   * Package 01.11 — more rectangles roofed with the same shape, pitch and eave level (L / T /
   * cross roofs; gable and hip only). Each is roofed on its own (ridge along its long side)
   * and the roof is their upper envelope: lines under another part are removed and the creases
   * where the parts meet become valleys (ตะเฆ่ราง) or hips.
   */
  wings?: { x0: number; x1: number; y0: number; y1: number }[];
}

export interface RafterLine { role: RafterRole; a: Vec3; b: Vec3; /** index of the rectangle (0 = footprint, 1… = wings) */ part?: number }
export interface RafterLayout {
  lines: RafterLine[];
  /** mm: ridge (shed: high support) above eaveZ */
  rise: number;
  /** actual rafter spacing along the eave (common rafters) */
  rafterSpacing: number;
  /** purlin rows per slope */
  purlinRows: number;
  /** plan lines (u along the ridge) under which posts may stand: ridge / high support */
  postLines: { a: Vec3; b: Vec3 }[];
  warnings: string[];
}

/** equal division of [a, b] into ceil(len / max) parts: all points incl. both ends */
const divide = (a: number, b: number, max: number): number[] => {
  const n = Math.max(1, Math.ceil(Math.abs(b - a) / max - 1e-9));
  return Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);
};

/** Pure geometry of the framing lines (mm). Braces, ties, struts and posts are added by the generator. */
export function rafterRoofLayout(o: RafterRoofOptions): RafterLayout {
  if (!o.wings?.length) return partLayout(o);
  if (o.shape === 'shed') throw new Error('หลังคาเพิงรวมหลายผืนไม่ได้ — ใช้จั่วหรือปั้นหยา');
  return combinedLayout(o);
}

function partLayout(o: RafterRoofOptions, axisOverride?: 'x' | 'y'): RafterLayout {
  const { x0, x1, y0, y1 } = o.footprint;
  if (![x0, x1, y0, y1, o.eaveZ, o.overhang, o.pitchDeg, o.maxRafterSpacing, o.maxPurlinSpacing].every(Number.isFinite)) throw new Error('ค่าโครงหลังคาต้องเป็นตัวเลข');
  if (!(x1 > x0) || !(y1 > y0)) throw new Error('ขอบเขตหลังคาต้องมีความกว้างทั้งแกน X และ Y');
  if (o.overhang < 0) throw new Error('ระยะชายคาต้องไม่ติดลบ');
  if (!(o.pitchDeg > 0 && o.pitchDeg <= MAX_RAFTER_PITCH)) throw new Error(`ความชันต้องมากกว่า 0 และไม่เกิน ${MAX_RAFTER_PITCH}°`);
  if (!(o.maxRafterSpacing > 0) || !(o.maxPurlinSpacing > 0)) throw new Error('ระยะจันทันและระยะแปต้องมากกว่า 0');
  const t = Math.tan((o.pitchDeg * Math.PI) / 180), cos = Math.cos((o.pitchDeg * Math.PI) / 180);
  const axis = o.shape === 'hip' ? (x1 - x0 >= y1 - y0 ? 'x' : 'y') : axisOverride ?? o.ridgeAxis;
  const [u0, u1, v0, v1] = axis === 'x' ? [x0, x1, y0, y1] : [y0, y1, x0, x1];
  const P = (u: number, v: number, z: number): Vec3 => (axis === 'x' ? [u, v, z] : [v, u, z]);
  const ov = o.overhang, z0 = o.eaveZ, sR = o.maxRafterSpacing, sP = o.maxPurlinSpacing * cos; // sP: horizontal
  const U0 = u0 - ov, U1 = u1 + ov, V0 = v0 - ov, V1 = v1 + ov;
  const tol = 1e-6 * Math.max(U1 - U0, V1 - V0);
  const lines: RafterLine[] = [], postLines: RafterLayout['postLines'] = [], warnings: string[] = [];
  const L = (role: RafterRole, a: Vec3, b: Vec3) => lines.push({ role, a, b });
  /** purlin rows: horizontal distances from the outer edge, overhang and main zones divided separately */
  const rowsFrom = (mainLen: number) => {
    const out = ov > tol ? divide(0, ov, sP).slice(0, -1) : [];
    return [...out, ...divide(ov, ov + mainLen, sP)];
  };
  let rise = 0, rafterSpacing = 0, purlinRows = 0;
  switch (o.shape) {
    case 'gable': {
      const half = (v1 - v0) / 2, vm = (v0 + v1) / 2, zl = z0 - t * ov, zr = z0 + t * half;
      rise = zr - z0;
      const us = divide(u0, u1, sR);
      rafterSpacing = us[1] - us[0];
      L('ridge', P(U0, vm, zr), P(U1, vm, zr));
      for (const u of us) { L('rafter', P(u, V0, zl), P(u, vm, zr)); L('rafter', P(u, vm, zr), P(u, V1, zl)); }
      const rows = rowsFrom(half).slice(0, -1); // the top row is the ridge itself
      purlinRows = rows.length;
      for (const d of rows) for (const v of [V0 + d, V1 - d]) L('purlin', P(U0, v, zl + t * d), P(U1, v, zl + t * d));
      postLines.push({ a: P(u0, vm, zr), b: P(u1, vm, zr) });
      break;
    }
    case 'shed': {
      // z = z0 + t·(distance from the low support line); planes through the low line at z0
      const zOf = (v: number) => z0 + t * (o.flip ? v1 - v : v - v0);
      const vh = o.flip ? v0 : v1; // high support line
      rise = t * (v1 - v0);
      const us = divide(u0, u1, sR);
      rafterSpacing = us[1] - us[0];
      L('ridge', P(U0, vh, zOf(vh)), P(U1, vh, zOf(vh)));
      for (const u of us) L('rafter', P(u, V0, zOf(V0)), P(u, V1, zOf(V1)));
      // rows: low overhang, main, high overhang — divided separately so rows fall on both support lines
      const vs = [...(ov > tol ? divide(V0, v0, sP).slice(0, -1) : []), ...divide(v0, v1, sP), ...(ov > tol ? divide(v1, V1, sP).slice(1) : [])];
      purlinRows = vs.length;
      for (const v of vs) L('purlin', P(U0, v, zOf(v)), P(U1, v, zOf(v)));
      postLines.push({ a: P(u0, vh, zOf(vh)), b: P(u1, vh, zOf(vh)) });
      break;
    }
    case 'hip': {
      const b = (V1 - V0) / 2, vm = (v0 + v1) / 2, zl = z0 - t * ov, zr = zl + t * b;
      rise = zr - z0;
      const ra = U0 + b, rb = U1 - b;
      const hasRidge = rb - ra > tol;
      const R1 = P(ra, vm, zr), R2 = P(rb, vm, zr);
      if (hasRidge) L('ridge', R1, R2);
      for (const [c, r] of [[P(U0, V0, zl), R1], [P(U0, V1, zl), R1], [P(U1, V0, zl), R2], [P(U1, V1, zl), R2]] as const) L('hip', c, r);
      // long sides: common rafters between the ridge ends, jack rafters out to the corners
      const commons = hasRidge ? divide(ra, rb, sR) : [ra];
      const nj = Math.max(1, Math.ceil((ra - U0) / sR - 1e-9)), dj = (ra - U0) / nj;
      const jacks = Array.from({ length: nj - 1 }, (_, k) => ra - (k + 1) * dj).flatMap(u => [u, U1 - (u - U0)]);
      rafterSpacing = commons.length > 1 ? commons[1] - commons[0] : dj;
      const minJack = 0.2 * sR;
      for (const u of commons) { L('rafter', P(u, V0, zl), P(u, vm, zr)); L('rafter', P(u, V1, zl), P(u, vm, zr)); }
      for (const u of jacks) {
        const d = Math.min(u - U0, U1 - u); // plan length to the hip
        if (d < minJack) continue;
        L('jack', P(u, V0, zl), P(u, V0 + d, zl + t * d));
        L('jack', P(u, V1, zl), P(u, V1 - d, zl + t * d));
      }
      // hip ends: centre rafter to the ridge end, jack rafters either side
      const nv = Math.max(1, Math.ceil(b / sR - 1e-9)), dv = b / nv;
      L('rafter', P(U0, vm, zl), R1); L('rafter', P(U1, vm, zl), R2);
      for (let k = 1; k < nv; k++) for (const v of [vm - k * dv, vm + k * dv]) {
        const d = Math.min(v - V0, V1 - v);
        if (d < minJack) continue;
        L('jack', P(U0, v, zl), P(U0 + d, v, zl + t * d));
        L('jack', P(U1, v, zl), P(U1 - d, v, zl + t * d));
      }
      // purlin rows = rectangles inset by d at height zl + t·d; their corners lie on the hips
      const rows = rowsFrom(b - ov).filter(d => b - d > tol);
      purlinRows = rows.length;
      for (const d of rows) {
        const z = zl + t * d, a = P(U0 + d, V0 + d, z), bb = P(U1 - d, V0 + d, z), c = P(U1 - d, V1 - d, z), e = P(U0 + d, V1 - d, z);
        L('purlin', a, bb); L('purlin', bb, c); L('purlin', c, e); L('purlin', e, a);
      }
      if (hasRidge) postLines.push({ a: R1, b: R2 });
      else postLines.push({ a: R1, b: R1 });
      break;
    }
  }
  if (rafterSpacing > sR + 1e-6) warnings.push('ระยะจันทันเกินที่กำหนด');
  return { lines, rise, rafterSpacing, purlinRows, postLines, warnings };
}

// ---------------------------------------------------------------- combined roofs (Package 01.11)
interface Face { pts: [number, number][]; n: Vec3; d: number; ccw: number }
const faceOf = (pl: Vec3[]): Face | null => {
  const a = pl[0], b = pl[1], c = pl[2];
  let n = cross(sub(b, a), sub(c, a));
  if (Math.abs(n[2]) < 1e-12 * dot(n, n)) return null;
  if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
  const pts = pl.map(q => [q[0], q[1]] as [number, number]);
  const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  return { pts, n, d: dot(n, a), ccw: Math.sign(area) };
};
const zOnFace = (f: Face, x: number, y: number) => (f.d - f.n[0] * x - f.n[1] * y) / f.n[2];
const inFace = (f: Face, x: number, y: number, tol: number) => f.pts.every((p, i) => {
  const q = f.pts[(i + 1) % f.pts.length], ex = q[0] - p[0], ey = q[1] - p[1], L = Math.hypot(ex, ey);
  return L === 0 || (f.ccw * (ex * (y - p[1]) - ey * (x - p[0]))) / L >= -tol;
});
/** height of a roof (its faces) above a plan point, −∞ outside */
const roofZ = (faces: Face[], x: number, y: number, tol: number) => faces.reduce((z, f) => (inFace(f, x, y, tol) ? Math.max(z, zOnFace(f, x, y)) : z), -Infinity);

/**
 * Parts of segment a–b that are on the upper envelope: removed where another roof is above it.
 * Within each interval between plan crossings of face edges the difference is linear, so the cut
 * is at its exact root (shared with the crease line). Coplanar overlaps (difference ≈ 0) are
 * kept only for the earlier roof (`tieLoses`).
 */
function visibleParts(a: Vec3, b: Vec3, roofs: { faces: Face[]; tieLoses: boolean }[], tol: number): [number, number][] {
  const dx = b[0] - a[0], dy = b[1] - a[1], Lp = Math.hypot(dx, dy), L = Math.hypot(dx, dy, b[2] - a[2]);
  if (Lp <= tol) return [[0, 1]];
  const ss = new Set<number>([0, 1]);
  for (const r of roofs) for (const f of r.faces) f.pts.forEach((p, i) => {
    const q = f.pts[(i + 1) % f.pts.length], ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) return;
    const s = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den, u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / den;
    if (s > 0 && s < 1 && u >= -1e-9 && u <= 1 + 1e-9) ss.add(s);
  });
  const S = [...ss].sort((x, y) => x - y);
  const removed: [number, number][] = [];
  const P = (s: number) => [a[0] + s * dx, a[1] + s * dy, a[2] + s * (b[2] - a[2])];
  for (let k = 1; k < S.length; k++) {
    const s0 = S[k - 1], s1 = S[k];
    if ((s1 - s0) * L <= tol * 1e-3) continue;
    const q1 = s0 + (s1 - s0) / 3, q2 = s0 + (2 * (s1 - s0)) / 3;
    for (const r of roofs) {
      const [x1, y1, z1] = P(q1), [x2, y2, z2] = P(q2);
      const g1 = roofZ(r.faces, x1, y1, tol) - z1, g2 = roofZ(r.faces, x2, y2, tol) - z2;
      if (!Number.isFinite(g1) || !Number.isFinite(g2)) continue;
      const slope = (g2 - g1) / (q2 - q1), g = (s: number) => g1 + slope * (s - q1);
      if (Math.abs(g(s0)) <= tol && Math.abs(g(s1)) <= tol) { if (r.tieLoses) removed.push([s0, s1]); continue; }
      const ga = g(s0), gb = g(s1);
      if (ga <= 0 && gb <= 0) continue;
      if (ga >= 0 && gb >= 0) { removed.push([s0, s1]); continue; }
      const root = s0 - ga / slope;
      removed.push(ga > 0 ? [s0, root] : [root, s1]);
    }
  }
  removed.sort((x, y) => x[0] - y[0]);
  const kept: [number, number][] = [];
  let cur = 0;
  for (const [r0, r1] of removed) { if (r0 > cur) kept.push([cur, r0]); cur = Math.max(cur, r1); }
  if (cur < 1) kept.push([cur, 1]);
  return kept.filter(([s0, s1]) => (s1 - s0) * L > tol);
}

function combinedLayout(o: RafterRoofOptions): RafterLayout {
  const rects = [o.footprint, ...o.wings!];
  const longAxis = (f: RafterRoofOptions['footprint']) => (f.x1 - f.x0 >= f.y1 - f.y0 ? 'x' : 'y');
  const parts = rects.map((f, i) => {
    const po: RafterRoofOptions = { ...o, footprint: f, wings: undefined, ridgeAxis: i === 0 ? o.ridgeAxis : longAxis(f) };
    const lay = partLayout(po);
    const g = roofGeometry({ shape: o.shape, footprint: f, eaveZ: o.eaveZ, pitchDeg: o.pitchDeg, overhang: o.overhang, ridgeAxis: po.ridgeAxis });
    return { lay, faces: g.planes.map(faceOf).filter((x): x is Face => !!x) };
  });
  const span = Math.max(...rects.flatMap(f => [f.x1 - f.x0, f.y1 - f.y0]));
  const tol = 1e-6 * span;
  const at3 = (a: Vec3, b: Vec3, s: number): Vec3 => [a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1]), a[2] + s * (b[2] - a[2])];
  const lines: RafterLine[] = [];
  parts.forEach((pt, i) => {
    const others = parts.map((q, j) => ({ faces: q.faces, tieLoses: j < i })).filter((_, j) => j !== i);
    for (const l of pt.lay.lines) for (const [s0, s1] of visibleParts(l.a, l.b, others, tol)) {
      const whole = s0 <= 1e-9 && s1 >= 1 - 1e-9;
      lines.push({ role: l.role === 'rafter' && !whole ? 'jack' : l.role, a: at3(l.a, l.b, s0), b: at3(l.a, l.b, s1), part: i });
    }
  });
  // creases between faces of different parts: z_A = z_B inside both faces, on the envelope
  const allRoofs = parts.map(q => ({ faces: q.faces, tieLoses: false }));
  const env = (x: number, y: number) => Math.max(...parts.map(q => roofZ(q.faces, x, y, tol)));
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) for (const A of parts[i].faces) for (const B of parts[j].faces) {
    const al = A.n[0] / A.n[2] - B.n[0] / B.n[2], be = A.n[1] / A.n[2] - B.n[1] / B.n[2], ga = A.d / A.n[2] - B.d / B.n[2];
    const nn = Math.hypot(al, be);
    if (nn < 1e-9) continue; // parallel / coplanar faces
    const p0: [number, number] = Math.abs(al) > Math.abs(be) ? [ga / al, 0] : [0, ga / be];
    const dir: [number, number] = [-be / nn, al / nn];
    // clip the plan line by both convex faces
    let t0 = -Infinity, t1 = Infinity;
    for (const f of [A, B]) f.pts.forEach((p, k) => {
      const q = f.pts[(k + 1) % f.pts.length], ex = q[0] - p[0], ey = q[1] - p[1];
      // inside: ccw·(e × (x − p)) ≥ 0, x = p0 + t·dir
      const c0 = f.ccw * (ex * (p0[1] - p[1]) - ey * (p0[0] - p[0])), c1 = f.ccw * (ex * dir[1] - ey * dir[0]);
      if (Math.abs(c1) < 1e-12) { if (c0 < -tol * Math.hypot(ex, ey)) { t0 = Infinity; } return; }
      const t = -c0 / c1;
      if (c1 > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    });
    if (!(t1 - t0 > tol)) continue;
    const xa = p0[0] + t0 * dir[0], ya = p0[1] + t0 * dir[1], xb = p0[0] + t1 * dir[0], yb = p0[1] + t1 * dir[1];
    const pa: Vec3 = [xa, ya, zOnFace(A, xa, ya)], pb: Vec3 = [xb, yb, zOnFace(A, xb, yb)];
    for (const [s0, s1] of visibleParts(pa, pb, allRoofs, tol)) {
      const a = at3(pa, pb, s0), b = at3(pa, pb, s1);
      if (lines.some(l => paramOn(a, l.a, l.b, tol * 10) !== null && paramOn(b, l.a, l.b, tol * 10) !== null)) continue;
      const m = at3(a, b, 0.5), dlt = Math.max(1, 1e-3 * span), nx = al / nn, ny = be / nn;
      const zp = env(m[0] + dlt * nx, m[1] + dlt * ny), zm = env(m[0] - dlt * nx, m[1] - dlt * ny), e = 1e-6 * dlt;
      const role: RafterRole | null = zp > m[2] + e && zm > m[2] + e ? 'valley' : zp < m[2] - e && zm < m[2] - e ? 'hip' : null;
      if (role) lines.push({ role, a, b, part: j });
    }
  }
  const main = parts[0].lay;
  const ridges = lines.filter(l => l.role === 'ridge');
  return {
    lines,
    rise: Math.max(...parts.map(q => q.lay.rise)),
    rafterSpacing: main.rafterSpacing,
    purlinRows: main.purlinRows,
    postLines: ridges.length ? ridges.map(l => ({ a: l.a, b: l.b })) : main.postLines,
    warnings: parts.flatMap(q => q.lay.warnings),
  };
}

// ---------------------------------------------------------------- 3D helpers
type V = Vec3;
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const at = (a: V, d: V, s: number): V => [a[0] + s * d[0], a[1] + s * d[1], a[2] + s * d[2]];

/** parameter (0..1) of q on segment ab within tol, else null */
function paramOn(q: V, a: V, b: V, tol: number): number | null {
  const d = sub(b, a), L2 = dot(d, d);
  if (L2 === 0) return null;
  const s = dot(sub(q, a), d) / L2, L = Math.sqrt(L2);
  if (s * L < -tol || (s - 1) * L > tol) return null;
  const e = sub(at(a, d, s), q);
  return Math.hypot(e[0], e[1], e[2]) <= tol ? Math.min(1, Math.max(0, s)) : null;
}

/** crossing point of two non-parallel segments (within tol), else null */
function crossing(a1: V, b1: V, a2: V, b2: V, tol: number): V | null {
  const d1 = sub(b1, a1), d2 = sub(b2, a2), r = sub(a1, a2);
  const A = dot(d1, d1), B = dot(d1, d2), C = dot(d2, d2), D = dot(d1, r), E = dot(d2, r);
  const den = A * C - B * B;
  const n = cross(d1, d2);
  if (den <= 1e-12 * A * C || Math.hypot(n[0], n[1], n[2]) <= 1e-9 * Math.sqrt(A * C)) return null;
  const s = (B * E - C * D) / den, u = (A * E - B * D) / den;
  const L1 = Math.sqrt(A), L2 = Math.sqrt(C);
  if (s * L1 < -tol || (s - 1) * L1 > tol || u * L2 < -tol || (u - 1) * L2 > tol) return null;
  const p = at(a1, d1, s), q = at(a2, d2, u);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= tol ? p : null;
}

// ---------------------------------------------------------------- generator
export interface RafterRoofSections {
  rafter: string; ridge: string; hip: string; purlin: string; post: string; brace: string | null;
  /** ขื่อ (default: the rafter section) and ค้ำยันจันทัน (default: the post section); valleys use the hip section */
  tie?: string; strut?: string;
}
export interface RafterRoofFramingOptions extends RafterRoofOptions {
  sections: RafterRoofSections;
  materialId: string;
  /** ดั้ง: posts from the ridge / high support line down to existing beams or nodes at eaveZ */
  posts: boolean;
  /** X-bracing in the roof planes of the two end bays (gable / shed) */
  bracing: boolean;
  /** ขื่อ: a horizontal tie at eave level between the feet of every opposite pair of common rafters */
  ties?: boolean;
  /** ค้ำยันจันทัน: from the middle of each tied rafter down to the middle of its tie (needs ties) */
  struts?: boolean;
}
export interface RafterRoofReport {
  shape: RafterRoofShape;
  rise: number;
  rafterSpacing: number;
  purlinRows: number;
  counts: Record<RafterRole, number>;
  splitBeams: string[];
  reusedBeams: number;
  warnings: string[];
}

/**
 * Create the rafter framing. Every framing line is cut at every point where another framing
 * line ends on it or crosses it (rafter × purlin, jack / purlin ends on a hip, rafter tops on
 * the ridge), at existing nodes on it and where it crosses an existing beam (the eave beams):
 * so all pieces share nodes. Braces cross the purlins without a node (tension rods). All or nothing.
 */
export function generateRafterRoof(p: Project, o: RafterRoofFramingOptions): { project: Project; report: RafterRoofReport } {
  if (!p.materials.some(m => m.id === o.materialId)) throw new Error('ไม่พบวัสดุ');
  const sectionOf = (r: RafterRole): string => {
    switch (r) {
      case 'jack': return o.sections.rafter;
      case 'valley': return o.sections.hip;
      case 'tie': return o.sections.tie || o.sections.rafter;
      case 'strut': return o.sections.strut || o.sections.post;
      case 'brace': return o.sections.brace ?? o.sections.rafter;
      default: return o.sections[r];
    }
  };
  if (o.bracing && !o.sections.brace) throw new Error('เลือกหน้าตัดของค้ำยัน');
  if (o.struts && !o.ties) throw new Error('ค้ำยันจันทันต้องมีขื่อรองรับ — เลือกขื่อด้วย');
  const lay = rafterRoofLayout(o);
  const tol = p.settings.mergeTolerance;
  const lines = [...lay.lines];
  const warnings = [...lay.warnings];
  const nodes0 = indexById(p.nodes);
  const near = (a: number, b: number) => Math.abs(a - b) <= tol;
  // existing beams at the eave level (supports for rafters and posts)
  const beams0 = p.members.filter((m): m is Beam => m.type === 'beam').map(m => ({ a: nodes0.get(m.startNode)!, b: nodes0.get(m.endNode)! }))
    .filter(x => x.a && x.b).map(x => ({ a: [x.a.x, x.a.y, x.a.z] as V, b: [x.b.x, x.b.y, x.b.z] as V }));
  // 1. posts (ดั้ง) under the ridge / high support: where an eave-level beam crosses its plan line, or an eave-level node lies under it
  if (o.posts) {
    const seen: V[] = [];
    for (const pl of lay.postLines) {
      const zTop = pl.a[2];
      if (zTop - o.eaveZ <= tol) continue;
      const A: V = [pl.a[0], pl.a[1], o.eaveZ], B: V = [pl.b[0], pl.b[1], o.eaveZ];
      const bases: V[] = [];
      const isPoint = Math.hypot(A[0] - B[0], A[1] - B[1]) <= tol;
      for (const n of p.nodes) if (near(n.z, o.eaveZ) && (isPoint ? Math.hypot(n.x - A[0], n.y - A[1]) <= tol : paramOn([n.x, n.y, n.z], A, B, tol) !== null)) bases.push([n.x, n.y, n.z]);
      for (const bm of beams0) {
        if (!near(bm.a[2], o.eaveZ) || !near(bm.b[2], o.eaveZ)) continue;
        if (isPoint) { if (paramOn(A, bm.a, bm.b, tol) !== null) bases.push(A); }
        else { const x = crossing(A, B, bm.a, bm.b, tol); if (x) bases.push(x); }
      }
      for (const q of bases) {
        if (seen.some(s => Math.hypot(s[0] - q[0], s[1] - q[1]) <= tol)) continue;
        seen.push(q);
        lines.push({ role: 'post', a: q, b: [q[0], q[1], zTop] });
      }
    }
    if (!seen.length) warnings.push('ไม่มีคานหรือจุดต่อที่ระดับชายคาใต้อกไก่ — ไม่ได้สร้างดั้ง');
  }
  // 2. common rafters: support point (at eaveZ) and top (on a ridge / high support line)
  const ridgeLines = lines.filter(l => l.role === 'ridge');
  const commons = lines.filter(l => l.role === 'rafter').flatMap(r => {
    const lo = r.a[2] < r.b[2] ? r.a : r.b, hi = r.a[2] < r.b[2] ? r.b : r.a;
    if (!(lo[2] <= o.eaveZ + tol && hi[2] > o.eaveZ + tol)) return [];
    const sup = at(lo, sub(hi, lo), (o.eaveZ - lo[2]) / (hi[2] - lo[2]));
    let top: V | null = ridgeLines.some(g => paramOn(hi, g.a, g.b, tol) !== null) ? hi : null;
    if (!top) for (const g of ridgeLines) { const x = crossing(lo, hi, g.a, g.b, tol); if (x) { top = x; break; } }
    if (!top) return [];
    const dx = top[0] - sup[0], dy = top[1] - sup[1], dl = Math.hypot(dx, dy);
    return [{ r, sup, top, dir: [dx / dl, dy / dl] as [number, number] }];
  });
  // 3. X-bracing (Robot order: rafters → purlins → bracing): first and last bay of every roof face,
  //    eave support of one common rafter → top of the next. Faces = same part, same uphill direction.
  if (o.bracing) {
    const groups = new Map<string, typeof commons>();
    for (const c of commons) { const k = `${c.r.part ?? 0}|${c.dir[0].toFixed(3)}|${c.dir[1].toFixed(3)}`; groups.set(k, [...(groups.get(k) ?? []), c]); }
    let braced = 0;
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      // position along the eave: support point on the direction perpendicular to uphill
      const along = (c: (typeof commons)[number]) => -c.dir[1] * c.sup[0] + c.dir[0] * c.sup[1];
      g.sort((x, y) => along(x) - along(y));
      const bays = g.length > 2 ? [[g[0], g[1]], [g.at(-2)!, g.at(-1)!]] : [[g[0], g[1]]];
      for (const [c1, c2] of bays) { lines.push({ role: 'brace', a: c1.sup, b: c2.top }, { role: 'brace', a: c2.sup, b: c1.top }); braced++; }
    }
    if (!braced) warnings.push('ไม่มีช่องจันทันเต็มความยาวสองตัวติดกัน — ไม่ได้สร้างค้ำยันทแยง');
  }
  // 4. ties (ขื่อ) between the supports of opposite common rafters meeting at the same top, struts to the tie middle
  if (o.ties) {
    let tied = 0;
    const used = new Set<RafterLine>();
    for (const c of commons) {
      if (used.has(c.r)) continue;
      const m = commons.find(d => d !== c && !used.has(d.r) && Math.hypot(...sub(d.top, c.top)) <= tol && c.dir[0] * d.dir[0] + c.dir[1] * d.dir[1] < -0.999);
      if (!m) continue;
      used.add(c.r); used.add(m.r);
      lines.push({ role: 'tie', a: c.sup, b: m.sup });
      tied++;
      if (o.struts) {
        const mid: V = [(c.sup[0] + m.sup[0]) / 2, (c.sup[1] + m.sup[1]) / 2, o.eaveZ];
        for (const k of [c, m]) {
          // the purlin crossing nearest the middle of the rafter's span (a node), else the middle itself
          const half = at(k.sup, sub(k.top, k.sup), 0.5);
          let best = half, bd = Infinity;
          for (const pl of lines) if (pl.role === 'purlin') { const x = crossing(k.sup, k.top, pl.a, pl.b, tol); if (x) { const dd = Math.hypot(...sub(x, half)); if (dd < bd) { bd = dd; best = x; } } }
          if (Math.hypot(...sub(best, k.sup)) > tol && Math.hypot(...sub(best, k.top)) > tol) lines.push({ role: 'strut', a: mid, b: best });
        }
      }
    }
    if (!tied) warnings.push('ไม่มีจันทันคู่ตรงข้ามที่ชนอกไก่จุดเดียวกัน — ไม่ได้สร้างขื่อ');
  }
  // 3. cut points of every line
  const cutsOf = (l: RafterLine): V[] => {
    const pts: V[] = [l.a, l.b];
    if (l.role === 'brace') return pts;
    for (const m of lines) {
      if (m === l) continue;
      for (const e of [m.a, m.b]) if (paramOn(e, l.a, l.b, tol) !== null) pts.push(e);
      if (m.role !== 'brace' && m.role !== 'post' && m.role !== 'strut') { const x = crossing(l.a, l.b, m.a, m.b, tol); if (x) pts.push(x); }
    }
    for (const n of p.nodes) { const q: V = [n.x, n.y, n.z]; if (paramOn(q, l.a, l.b, tol) !== null) pts.push(q); }
    if (l.role !== 'post') for (const bm of beams0) { const x = crossing(l.a, l.b, bm.a, bm.b, tol); if (x) pts.push(x); }
    const d = sub(l.b, l.a), L2 = dot(d, d);
    const sorted = pts.map(q => ({ q, s: dot(sub(q, l.a), d) / L2 })).sort((x, y) => x.s - y.s);
    const out: V[] = [];
    for (const { q } of sorted) if (!out.length || Math.hypot(...sub(q, out.at(-1)!)) > tol) out.push(q);
    return out;
  };
  // only the roles this roof actually has need a section (a gable has no hips; no posts when ดั้ง is off) — PR #12 review
  for (const role of new Set(lines.map(l => l.role))) {
    const id = sectionOf(role);
    if (!id || !p.sections.some(x => x.id === id)) throw new Error(`ไม่พบหน้าตัดของ${RAFTER_ROLE_LABEL[role] ?? role}`);
  }
  // 4. create: ridge / hips / rafters first, then posts, purlins, braces (Robot order: rafters → purlins → bracing)
  let q: Project = p;
  const rel = q.future.endReleases.find(r => r.id === PIN_RELEASE_ID);
  if (rel && JSON.stringify([rel.start, rel.end]) !== JSON.stringify([PIN_RELEASE.start, PIN_RELEASE.end])) throw new Error(`มี end release ${PIN_RELEASE_ID} ที่นิยามต่างกันอยู่แล้ว`);
  if (!rel) q = { ...q, future: { ...q.future, endReleases: [...q.future.endReleases, PIN_RELEASE] } };
  const counts = Object.fromEntries(RAFTER_ROLES.map(r => [r, 0])) as Record<RafterRole, number>;
  const splitBeams: string[] = [];
  let reused = 0;
  const node = (pt: V) => {
    const s = splitBeamsAt(q, pt, tol);
    q = s.project; splitBeams.push(...s.split);
    const r = ensureNode(q, { x: pt[0], y: pt[1], z: pt[2] });
    q = r.project;
    return r.id;
  };
  /** existing nodes strictly inside na–nb → chain (so a purlin along an eave beam reuses its pieces) */
  const chain = (na: string, nb: string): string[] => {
    const N = indexById(q.nodes), A = N.get(na)!, Bn = N.get(nb)!;
    const a: V = [A.x, A.y, A.z], b: V = [Bn.x, Bn.y, Bn.z], d = sub(b, a), L = Math.hypot(d[0], d[1], d[2]);
    const mid = q.nodes.filter(n => n.id !== na && n.id !== nb).map(n => ({ n, s: paramOn([n.x, n.y, n.z], a, b, tol) }))
      .filter(x => x.s !== null && x.s * L > tol && (1 - x.s) * L > tol).sort((x, y) => x.s! - y.s!).map(x => x.n.id);
    return [na, ...mid, nb];
  };
  const order: RafterRole[] = ['ridge', 'hip', 'valley', 'rafter', 'jack', 'tie', 'post', 'strut', 'purlin', 'brace'];
  const cutLists = lines.map(l => ({ l, pts: cutsOf(l) }));
  for (const role of order) for (const { l, pts } of cutLists.filter(c => c.l.role === role)) {
    // roof normal for purlin orientation: the plane of the crossing rafters (normal ⟂ purlin, pointing up)
    let rot = 0;
    if (role === 'purlin') {
      const ins = insideDir(l, l.part ? { ...o, footprint: o.wings![l.part - 1] } : o);
      // normal of a plane rising toward `ins` at the pitch: (−ins·tanθ, 1) normalised
      const tn = Math.tan((o.pitchDeg * Math.PI) / 180);
      const nrm: V = [-ins[0] * tn, -ins[1] * tn, 1];
      const nl = Math.hypot(...nrm);
      const ax = memberLocalAxes(l.a, l.b, 0);
      rot = Math.atan2(-dot(nrm, ax.y) / nl, dot(nrm, ax.z) / nl);
    }
    const ids = pts.map(node);
    for (let i = 1; i < ids.length; i++) {
      const seg = role === 'purlin' || role === 'ridge' || role === 'tie' ? chain(ids[i - 1], ids[i]) : [ids[i - 1], ids[i]];
      for (let j = 1; j < seg.length; j++) {
        const s0 = seg[j - 1], s1 = seg[j];
        if (s0 === s1) continue;
        const dup = q.members.find(x => (x.startNode === s0 && x.endNode === s1) || (x.startNode === s1 && x.endNode === s0));
        if (dup) { if (role === 'purlin' || role === 'ridge' || role === 'tie') { reused++; continue; } throw new Error(`มีชิ้นส่วน ${dup.id} อยู่ที่ตำแหน่ง${RAFTER_ROLE_LABEL[role]}แล้ว`); }
        const d = { sectionId: sectionOf(role), materialId: o.materialId, rotation: rot };
        const r = role === 'post' ? createColumnBetween(q, s0, s1, d) : createBeamBetween(q, s0, s1, d);
        const pinned = role === 'purlin' || role === 'brace' || role === 'post' || role === 'tie' || role === 'strut';
        q = { ...r.project, members: r.project.members.map(x => (x.id === r.id ? { ...x, ...(x.type === 'beam' ? CENTROID : {}), releaseId: pinned ? PIN_RELEASE_ID : null, metadata: { ...x.metadata, roofFraming: true, framingRole: role, roof: o.shape } } : x)) };
        counts[role]++;
      }
    }
  }
  return { project: q, report: { shape: o.shape, rise: lay.rise, rafterSpacing: lay.rafterSpacing, purlinRows: lay.purlinRows, counts, splitBeams: [...new Set(splitBeams)], reusedBeams: reused, warnings } };
}

/** plan direction (unit, z = 0) from a purlin toward the higher part of its roof plane */
function insideDir(l: RafterLine, o: RafterRoofOptions): V {
  const { x0, x1, y0, y1 } = o.footprint;
  const mx = (l.a[0] + l.b[0]) / 2, my = (l.a[1] + l.b[1]) / 2;
  const alongX = Math.abs(l.b[0] - l.a[0]) > Math.abs(l.b[1] - l.a[1]);
  if (o.shape === 'shed') {
    const axisX = o.ridgeAxis === 'x';
    const s = o.flip ? -1 : 1;
    return axisX ? [0, s, 0] : [s, 0, 0];
  }
  // gable / hip: uphill = toward the middle of the footprint across the purlin
  return alongX ? [0, my < (y0 + y1) / 2 ? 1 : -1, 0] : [mx < (x0 + x1) / 2 ? 1 : -1, 0, 0];
}

// ---------------------------------------------------------------- sample sections
/**
 * Common Thai sizes for rafter roofs: rows of the SAMPLE steel table (steelTable.ts — not yet
 * checked against มอก. 107 / 1228) plus a 12 mm round bar for bracing.
 */
export const SAMPLE_RAFTER_SECTIONS = [
  { key: 'rafter', name: 'RHS-100×50×2.3', shape: 'RHS', dims: { h: 100, b: 50, t: 2.3 } },
  { key: 'ridge', name: 'RHS-100×50×3.2', shape: 'RHS', dims: { h: 100, b: 50, t: 3.2 } },
  { key: 'purlin', name: 'C-100×50×20×2.3', shape: 'lippedChannel', dims: { h: 100, b: 50, c: 20, t: 2.3 } },
  { key: 'post', name: 'SHS-75×75×3.2', shape: 'SHS', dims: { b: 75, t: 3.2 } },
  { key: 'brace', name: 'RB12 round bar (sample)', shape: 'circle', dims: { d: 12 } },
] as const;
export type SampleRafterKey = (typeof SAMPLE_RAFTER_SECTIONS)[number]['key'];

/** Add the sample sections that are missing (matched by name); returns their ids by key. */
export function ensureSampleRafterSections(p: Project, steelMaterialId: string): { project: Project; ids: Record<SampleRafterKey, string> } {
  const mat = p.materials.find(m => m.id === steelMaterialId);
  if (!mat || mat.kind !== 'steel') throw new Error('ต้องเลือกวัสดุเหล็กโครงสร้าง (เพิ่มได้ที่ Assign › Material)');
  let q = p;
  const ids = {} as Record<SampleRafterKey, string>;
  for (const s of SAMPLE_RAFTER_SECTIONS) {
    const have = q.sections.find(x => x.name === s.name);
    if (have) { ids[s.key] = have.id; continue; }
    q = addSection(q, { name: s.name, shape: s.shape, dims: { ...s.dims }, materialId: steelMaterialId });
    ids[s.key] = q.sections.at(-1)!.id;
  }
  return { project: q, ids };
}
