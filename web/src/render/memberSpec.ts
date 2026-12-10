/**
 * What the 3D view may draw for a member — pure function, no three.js (unit-testable).
 *
 * Package 01.1 (R15): the viewport never invents a section size. A member is drawn
 *  - 'solid'   : supported section (rect/circle) with valid dimensions and positive clear length;
 *  - 'outline' : steel section whose properties are Pending but whose outer dimensions are valid
 *                (drawn as a wire envelope of the real outer size, never as a solid);
 *  - 'invalid' : missing nodes / section, zero length, invalid dimensions, bad offsets —
 *                drawn only as a red dashed centre line so the error is visible.
 */
import { memberLocalAxes, type LocalAxes, type Vec3 } from '../core/coords/transform';
import { computeSectionProps, sectionEnvelope } from '../core/library/sections';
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
  const phys = L - o1 - o2;
  if (![o1, o2].every(v => Number.isFinite(v) && v >= 0) || !(phys > 0)) return { kind: 'invalid', reason: 'end offset ไม่ถูกต้อง', start, end, L };
  if (!sec) return { kind: 'invalid', reason: 'ไม่พบหน้าตัด', start, end, L };
  const r = computeSectionProps(sec);
  if (r.status === 'invalid') return { kind: 'invalid', reason: 'ขนาดหน้าตัดไม่ถูกต้อง', start, end, L };
  const [width, depth] = sectionEnvelope(sec);
  if (!(Number.isFinite(width) && width > 0 && Number.isFinite(depth) && depth > 0)) return { kind: 'invalid', reason: 'ขนาดหน้าตัดไม่ถูกต้อง', start, end, L };
  if (!Number.isFinite(m.rotation)) return { kind: 'invalid', reason: 'มุมหมุนไม่ถูกต้อง', start, end, L };
  const t = (o1 + phys / 2) / L;
  const mid: Vec3 = [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t, start[2] + (end[2] - start[2]) * t];
  return {
    kind: r.status === 'ok' ? 'solid' : 'outline',
    start, end, L, phys, mid, width, depth,
    axes: memberLocalAxes(start, end, m.rotation),
    round: sec.shape === 'circle' || sec.shape === 'CHS',
  };
}
