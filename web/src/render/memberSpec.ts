/**
 * What the 3D view may draw for a member — pure function, no three.js (unit-testable).
 *
 * Package 01.1 (R15): the viewport never invents a section size. A member is drawn
 *  - 'solid'   : supported section (rect/circle) with valid dimensions and positive clear length;
 *  - 'outline' : steel section with valid outer dimensions (drawn as a wire envelope of the real
 *                outer size, never as a solid block; the profile itself is not drawn yet);
 *  - 'invalid' : missing nodes / section, zero length, invalid dimensions, bad offsets —
 *                drawn only as a red dashed centre line so the error is visible.
 *
 * Package 01.5 (schema v4): `start`/`end`/`L` are the ANALYTICAL line (node → node, used for the
 * analytical view and error lines); `mid`/`axes`/`phys` describe the PHYSICAL member after the
 * beam's level offsets and cardinal point (see core/model/physical.ts).
 */
import { type LocalAxes, type Vec3 } from '../core/coords/transform';
import { physicalLine } from '../core/model/physical';
import { computeSectionProps, sectionEnvelope, STEEL_SHAPES } from '../core/library/sections';
import type { Member, ModelNode, Section } from '../core/model/schema';

interface Common { start: Vec3; end: Vec3; L: number }
export type MemberRenderSpec =
  | (Common & { kind: 'solid' | 'outline'; axes: LocalAxes; width: number; depth: number; phys: number; mid: Vec3; round: boolean })
  | (Partial<Common> & { kind: 'invalid'; reason: string });

export function memberRenderSpec(m: Member, a: ModelNode | undefined, b: ModelNode | undefined, sec: Section | undefined): MemberRenderSpec {
  if (!a || !b) return { kind: 'invalid', reason: 'ไม่พบจุดต่อ' };
  const start: Vec3 = [a.x, a.y, a.z], end: Vec3 = [b.x, b.y, b.z];
  const L = Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]);
  if (!(L > 0)) return { kind: 'invalid', reason: 'ความยาวเป็นศูนย์', start, end, L };
  const { start: o1, end: o2 } = m.offsets;
  if (![o1, o2].every(v => Number.isFinite(v) && v >= 0)) return { kind: 'invalid', reason: 'end offset ไม่ถูกต้อง', start, end, L };
  if (!sec) return { kind: 'invalid', reason: 'ไม่พบหน้าตัด', start, end, L };
  const r = computeSectionProps(sec);
  if (r.status === 'invalid') return { kind: 'invalid', reason: 'ขนาดหน้าตัดไม่ถูกต้อง', start, end, L };
  const [width, depth] = sectionEnvelope(sec);
  if (!(Number.isFinite(width) && width > 0 && Number.isFinite(depth) && depth > 0)) return { kind: 'invalid', reason: 'ขนาดหน้าตัดไม่ถูกต้อง', start, end, L };
  if (!Number.isFinite(m.rotation)) return { kind: 'invalid', reason: 'มุมหมุนไม่ถูกต้อง', start, end, L };
  const centroid: [number, number] | undefined = r.status === 'ok' ? [r.props.cy, r.props.cz] : undefined;
  const pl = physicalLine(m, start, end, width, depth, centroid);
  if (!pl) return { kind: 'invalid', reason: 'level offset ไม่ถูกต้อง', start, end, L };
  // re-review m02: length, axes and mid-point from the exact difference vector (pl.dir), the same
  // numbers the quantities use, never from end coordinates that were rounded far from the origin
  const ps = pl.start, dv = pl.dir, Lp = pl.length;
  const phys = Lp - o1 - o2;
  if (!(phys > 0)) return { kind: 'invalid', reason: 'end offset ไม่ถูกต้อง', start, end, L };
  const t = (o1 + phys / 2) / Lp;
  // Package 01.8a: the drawn box is centred on the ENVELOPE, which is off the centroid line for
  // channel / angle / lipped channel by (width/2 − cy, depth/2 − cz) in local (y, z)
  const oy = centroid ? width / 2 - centroid[0] : 0, oz = centroid ? depth / 2 - centroid[1] : 0, ax = pl.axes;
  const mid: Vec3 = [0, 1, 2].map(i => ps[i] + dv[i] * t + ax.y[i] * oy + ax.z[i] * oz) as unknown as Vec3;
  return {
    // steel shapes are drawn as their outer envelope (wire), never as a solid block
    kind: r.status === 'ok' && !STEEL_SHAPES.has(sec.shape) ? 'solid' : 'outline',
    start, end, L, phys, mid, width, depth,
    axes: pl.axes,
    round: sec.shape === 'circle' || sec.shape === 'CHS',
  };
}
