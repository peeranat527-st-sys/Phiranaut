/**
 * Parametric section library.
 *
 * Package 01 computed properties only for solid rectangle (incl. square) and solid circle.
 * Package 01.8a (ADR-027): steel shapes are computed from their dimensions:
 *  - open shapes (H, I, channel, angle, lipped channel) as a set of rectangles (flanges, web,
 *    legs, lips) — fillets/root radii and tapered flanges are NOT included;
 *  - hollow shapes (RHS, SHS) with SHARP corners (corner radii not included), CHS exact;
 *  - torsion J: open shapes Σ a·c³/3 over the plates (thin-walled approximation), closed shapes
 *    Bredt 4·Am²·t/pm (mid-line), CHS exact polar.
 * Values are therefore slightly different from manufacturers' tables (which include radii).
 * Iy/Iz of an angle are about its GEOMETRIC axes through the centroid (not principal axes).
 *
 * Local axes (see core/coords/transform.ts): width b along local y, depth h along local z.
 *   Iy = b·h³/12  (bending about local y — strong axis when h > b)
 *   Iz = h·b³/12
 */
import { nextIds } from '../model/project';
import { verificationTimestampProblem } from '../model/timestamp';
import { fromCanonical, type UnitOf } from '../units/units';
import type { Project, Section, SectionShape, SectionVerification } from '../model/schema';
import { hasStandardReference } from './materials';

export interface SectionProperties {
  A: number; // mm²
  cy: number; // centroid from local -y edge, mm
  cz: number; // centroid from local -z edge, mm
  Iy: number; // mm⁴
  Iz: number; // mm⁴
  Sy: number; // elastic section modulus about y, mm³
  Sz: number; // mm³
  J: number; // torsion constant, mm⁴
  /** how J was obtained */
  jMethod: string;
}

export type SectionPropsResult =
  | { status: 'ok'; props: SectionProperties }
  | { status: 'invalid'; errors: string[] }
  | { status: 'pending'; message: string };

export const SHAPE_INFO: Record<SectionShape, { label: string; dims: string[]; supported: boolean }> = {
  rect: { label: 'สี่เหลี่ยมผืนผ้า / จัตุรัส (ตัน)', dims: ['b', 'h'], supported: true },
  circle: { label: 'วงกลม (ตัน)', dims: ['d'], supported: true },
  H: { label: 'H-Section (เหล็กรีดร้อน)', dims: ['h', 'b', 'tw', 'tf'], supported: true },
  I: { label: 'I-Section (เหล็กรีดร้อน, ปีกขนาน)', dims: ['h', 'b', 'tw', 'tf'], supported: true },
  channel: { label: 'Channel รางน้ำ (เหล็กรีดร้อน)', dims: ['h', 'b', 'tw', 'tf'], supported: true },
  angle: { label: 'Angle ฉาก', dims: ['h', 'b', 't'], supported: true },
  lippedChannel: { label: 'Lipped Channel ตัวซี (เหล็กรีดเย็น)', dims: ['h', 'b', 'c', 't'], supported: true },
  RHS: { label: 'Rectangular Hollow กล่องสี่เหลี่ยม', dims: ['h', 'b', 't'], supported: true },
  SHS: { label: 'Square Hollow กล่องจัตุรัส', dims: ['b', 't'], supported: true },
  CHS: { label: 'Circular Hollow ท่อกลม', dims: ['d', 't'], supported: true },
};

/** Steel shapes (drawn as their outer envelope; quantities as weight when the member is steel). */
export const STEEL_SHAPES: ReadonlySet<SectionShape> = new Set(['H', 'I', 'channel', 'angle', 'lippedChannel', 'RHS', 'SHS', 'CHS']);

/** Plate [y0, z0, width along y, height along z] measured from the −y / −z edges of the envelope. */
type Plate = [number, number, number, number];
/** Area, centroid and centroidal second moments of a set of non-overlapping plates. */
function plates(ps: readonly Plate[], w: number, d: number): Omit<SectionProperties, 'J' | 'jMethod'> & { Jopen: number } {
  let A = 0, Sy = 0, Sz = 0;
  for (const [y0, z0, bw, bh] of ps) { const a = bw * bh; A += a; Sy += a * (y0 + bw / 2); Sz += a * (z0 + bh / 2); }
  const cy = Sy / A, cz = Sz / A;
  let Iy = 0, Iz = 0, Jopen = 0;
  for (const [y0, z0, bw, bh] of ps) {
    const a = bw * bh, dy = y0 + bw / 2 - cy, dz = z0 + bh / 2 - cz;
    Iy += (bw * bh ** 3) / 12 + a * dz * dz; // about local y (bending in z)
    Iz += (bh * bw ** 3) / 12 + a * dy * dy;
    Jopen += (Math.max(bw, bh) * Math.min(bw, bh) ** 3) / 3;
  }
  return { A, cy, cz, Iy, Iz, Sy: Iy / Math.max(cz, d - cz), Sz: Iz / Math.max(cy, w - cy), Jopen };
}

/**
 * Torsion constant of a solid rectangle (long side a, short side c):
 *   J = a·c³·[1/3 − 0.21·(c/a)·(1 − (c/a)⁴/12)]
 * Roark's Formulas for Stress and Strain, Table 10.7 case 4 (approximation,
 * error < ~0.5 % over the full aspect-ratio range).
 */
export function rectTorsionJ(b: number, h: number): number {
  const a = Math.max(b, h), c = Math.min(b, h), r = c / a;
  return a * c ** 3 * (1 / 3 - 0.21 * r * (1 - r ** 4 / 12));
}

/**
 * Section properties. Package 01.2 (M03): every returned property is checked to be
 * finite and positive; dimensions so large that a property overflows are reported
 * as invalid instead of returning Infinity.
 */
export function computeSectionProps(s: Pick<Section, 'shape' | 'dims'>): SectionPropsResult {
  const r = computeRaw(s);
  if (r.status !== 'ok') return r;
  const bad = (Object.entries(r.props) as [string, unknown][]).filter(([k, v]) => k !== 'jMethod' && !(typeof v === 'number' && Number.isFinite(v) && v > 0)).map(([k]) => k);
  return bad.length ? { status: 'invalid', errors: [`ค่าคุณสมบัติ ${bad.join(', ')} เกินช่วงตัวเลข — ขนาดหน้าตัดไม่สมเหตุสมผล`] } : r;
}

function computeRaw(s: Pick<Section, 'shape' | 'dims'>): SectionPropsResult {
  const d = s.dims;
  const info = SHAPE_INFO[s.shape];
  if (!info) return { status: 'invalid', errors: [`ไม่รู้จักรูปหน้าตัด ${s.shape}`] };
  const errors = info.dims.filter(k => !(Number.isFinite(d[k]) && d[k] > 0)).map(k => `${k} ต้องมากกว่า 0`);
  if (errors.length) return { status: 'invalid', errors };
  if (s.shape === 'rect') {
    const { b, h } = d;
    const Iy = (b * h ** 3) / 12, Iz = (h * b ** 3) / 12;
    return { status: 'ok', props: { A: b * h, cy: b / 2, cz: h / 2, Iy, Iz, Sy: Iy / (h / 2), Sz: Iz / (b / 2), J: rectTorsionJ(b, h), jMethod: "Roark approx. (rectangle)" } };
  }
  if (s.shape === 'circle') {
    const D = d.d, I = (Math.PI * D ** 4) / 64;
    return { status: 'ok', props: { A: (Math.PI * D ** 2) / 4, cy: D / 2, cz: D / 2, Iy: I, Iz: I, Sy: I / (D / 2), Sz: I / (D / 2), J: (Math.PI * D ** 4) / 32, jMethod: 'exact (polar, circle)' } };
  }
  return steelProps(s.shape, d);
}

/** Package 01.8a: steel shapes from their dimensions (see the file header for what is included). */
function steelProps(shape: SectionShape, d: Record<string, number>): SectionPropsResult {
  const bad = (msg: string): SectionPropsResult => ({ status: 'invalid', errors: [msg] });
  const open = (ps: Plate[], w: number, h: number): SectionPropsResult => {
    const { Jopen, ...r } = plates(ps, w, h);
    return { status: 'ok', props: { ...r, J: Jopen, jMethod: 'thin-walled open Σ a·c³/3 (no fillets)' } };
  };
  switch (shape) {
    case 'H': case 'I': case 'channel': {
      const { h, b, tw, tf } = d;
      if (!(tw < b)) return bad('tw ต้องน้อยกว่า b');
      if (!(2 * tf < h)) return bad('2·tf ต้องน้อยกว่า h');
      const hw = h - 2 * tf, yw = shape === 'channel' ? 0 : (b - tw) / 2; // channel: web at the −y edge
      return open([[0, 0, b, tf], [0, h - tf, b, tf], [yw, tf, tw, hw]], b, h);
    }
    case 'angle': {
      const { h, b, t } = d; // vertical leg (h) at −y, horizontal leg (b) at −z
      if (!(t < Math.min(b, h))) return bad('t ต้องน้อยกว่า b และ h');
      return open([[0, 0, t, h], [t, 0, b - t, t]], b, h);
    }
    case 'lippedChannel': {
      const { h, b, c, t } = d; // web at −y, flanges top/bottom, lips at +y turned inwards
      if (!(2 * t < h)) return bad('2·t ต้องน้อยกว่า h');
      if (!(2 * t < b)) return bad('2·t ต้องน้อยกว่า b');
      if (!(c > t && 2 * c < h)) return bad('c ต้องมากกว่า t และน้อยกว่า h/2');
      return open([[0, 0, t, h], [t, 0, b - t, t], [t, h - t, b - t, t], [b - t, t, t, c - t], [b - t, h - c, t, c - t]], b, h);
    }
    case 'RHS': case 'SHS': {
      const b = d.b, h = shape === 'SHS' ? d.b : d.h, t = d.t;
      if (!(2 * t < Math.min(b, h))) return bad('2·t ต้องน้อยกว่าขนาดด้านที่เล็กกว่า');
      const bi = b - 2 * t, hi = h - 2 * t;
      const Iy = (b * h ** 3 - bi * hi ** 3) / 12, Iz = (h * b ** 3 - hi * bi ** 3) / 12;
      const J = (2 * t * (b - t) ** 2 * (h - t) ** 2) / (b + h - 2 * t);
      return { status: 'ok', props: { A: b * h - bi * hi, cy: b / 2, cz: h / 2, Iy, Iz, Sy: Iy / (h / 2), Sz: Iz / (b / 2), J, jMethod: 'Bredt thin-walled closed (sharp corners)' } };
    }
    case 'CHS': {
      const D = d.d, t = d.t;
      if (!(2 * t < D)) return bad('2·t ต้องน้อยกว่า d');
      const di = D - 2 * t, I = (Math.PI * (D ** 4 - di ** 4)) / 64;
      return { status: 'ok', props: { A: (Math.PI * (D ** 2 - di ** 2)) / 4, cy: D / 2, cz: D / 2, Iy: I, Iz: I, Sy: I / (D / 2), Sz: I / (D / 2), J: 2 * I, jMethod: 'exact (polar, circular tube)' } };
    }
    default:
      return { status: 'invalid', errors: [`ไม่รู้จักรูปหน้าตัด ${shape}`] };
  }
}

/** Outer bounding size for drawing, mm: [width along local y, depth along local z]. */
export function sectionEnvelope(s: Pick<Section, 'shape' | 'dims'>): [number, number] {
  const d = s.dims;
  switch (s.shape) {
    case 'circle': case 'CHS': return [d.d, d.d];
    case 'SHS': return [d.b, d.b];
    default: return [d.b, d.h];
  }
}

/**
 * Short size text, e.g. "250 × 500 mm". Package 01.5: shown in the project's section-size unit
 * (settings.units.sectionLength, e.g. "25 × 50 cm") — until 01.4 it was always mm.
 * Dimensions are stored in mm; this only changes the display.
 */
export function describeSection(s: Pick<Section, 'shape' | 'dims'>, u: { unit: string; digits: number } = { unit: 'mm', digits: 0 }): string {
  const d = s.dims;
  const f = (mm: number | undefined) => {
    if (typeof mm !== 'number' || !Number.isFinite(mm)) return '?';
    let v: number;
    try { v = fromCanonical('length', mm, u.unit as UnitOf<'length'>); } catch { return String(mm); }
    return String(Number(v.toFixed(Math.max(u.digits, 0))) || Number(v.toPrecision(3)));
  };
  if (s.shape === 'rect') return `${f(d.b)} × ${f(d.h)} ${u.unit}`;
  if (s.shape === 'circle') return `Ø${f(d.d)} ${u.unit}`;
  if (s.shape === 'CHS') return `Ø${f(d.d)}×${f(d.t)} ${u.unit}`;
  return `${s.shape} ${SHAPE_INFO[s.shape].dims.map(k => f(d[k])).join('×')} ${u.unit}`;
}

// ---------------------------------------------------------------- provenance (schema v8, review M-06)
/** Input of addSection: provenance defaults to user-entered (source '', sample false); never verified on creation. */
export type NewSection = Omit<Section, 'id' | 'source' | 'sample' | 'verification'> & { id?: string; source?: string; sample?: boolean };
/** The section data a verification is about: shape, every dimension and the material. */
export function sectionSnapshot(s: Pick<Section, 'shape' | 'dims' | 'materialId'>): SectionVerification['snapshot'] {
  return { shape: s.shape, dims: Object.fromEntries(Object.keys(s.dims).sort().map(k => [k, s.dims[k]])), materialId: s.materialId };
}
function sameSnapshot(a: SectionVerification['snapshot'], b: SectionVerification['snapshot']): boolean {
  const ka = Object.keys(a.dims), kb = Object.keys(b.dims);
  return a.shape === b.shape && a.materialId === b.materialId && ka.length === kb.length && ka.every(k => Object.prototype.hasOwnProperty.call(b.dims, k) && a.dims[k] === b.dims[k]);
}
/** Why `s` does not count as verified, or null when it does (same rules as materials). */
export function sectionVerificationProblem(s: Section): string | null {
  const v = s.verification;
  if (!v) return 'ไม่มีบันทึกการตรวจสอบ';
  if (s.sample) return 'หน้าตัดยังระบุเป็น Sample';
  if (!hasStandardReference(v.standard)) return 'ไม่ได้ระบุเอกสารมาตรฐาน';
  if (!v.clause.trim()) return 'ไม่ได้ระบุข้อ/ตารางของมาตรฐาน';
  if (!v.verifiedBy.trim()) return 'ไม่ได้ระบุผู้ตรวจสอบ';
  const when = verificationTimestampProblem(v.verifiedAt); // review M02-C01: strict contract, never Date.parse
  if (when) return when;
  if (!sameSnapshot(sectionSnapshot(s), v.snapshot)) return 'รูปหน้าตัด ขนาด หรือวัสดุปัจจุบันไม่ตรงกับที่ตรวจสอบไว้';
  return null;
}
export type SectionProvenance = 'verified' | 'sample' | 'unverified' | 'stale';
/**
 * verified   — a valid verification record matching the current data;
 * sample     — sample data (not checked against a standard);
 * stale      — a verification record exists but no longer matches (or is incomplete);
 * unverified — entered by the user / provenance unknown, no verification.
 */
export function sectionProvenance(s: Section): SectionProvenance {
  if (s.verification) return sectionVerificationProblem(s) === null ? 'verified' : 'stale';
  return s.sample ? 'sample' : 'unverified';
}
export const SECTION_PROVENANCE_LABEL: Record<SectionProvenance, string> = { verified: 'Verified', sample: 'Sample', unverified: 'Unverified', stale: 'Verification out of date' };

/** Record a check against a standard: snapshot of the current data; the section stops being sample. */
export function verifySection(p: Project, id: string, v: { standard: string; clause: string; verifiedBy: string; note?: string }, now = new Date()): Project {
  const cur = p.sections.find(s => s.id === id);
  if (!cur) throw new Error(`ไม่พบหน้าตัด ${id}`);
  if (!hasStandardReference(v.standard)) throw new Error('ต้องระบุเอกสารมาตรฐาน (ไม่ใช่ข้อความ Sample)');
  if (!v.clause.trim() || !v.verifiedBy.trim()) throw new Error('ต้องระบุข้อ/ตาราง และผู้ตรวจสอบ');
  const verification: SectionVerification = { standard: v.standard.trim(), clause: v.clause.trim(), verifiedBy: v.verifiedBy.trim(), verifiedAt: now.toISOString(), snapshot: sectionSnapshot(cur), note: v.note ?? '' };
  return { ...p, sections: p.sections.map(s => (s.id === id ? { ...s, sample: false, verification } : s)) };
}

export function addSection(p: Project, input: NewSection): Project {
  if ('verification' in input && (input as { verification?: unknown }).verification) throw new Error('บันทึกการตรวจสอบหน้าตัดสร้างได้ผ่าน verifySection เท่านั้น');
  const s = { ...input, source: input.source ?? '', sample: input.sample ?? false, verification: null };
  const id = s.id ?? nextIds('SEC', p.sections.map(q => q.id), 1)[0];
  if (p.sections.some(q => q.id === id)) throw new Error(`รหัสหน้าตัด ${id} ซ้ำ`);
  if (p.sections.some(q => q.name === s.name)) throw new Error(`ชื่อหน้าตัด "${s.name}" ซ้ำ`);
  if (!p.materials.some(m => m.id === s.materialId)) throw new Error(`ไม่พบวัสดุ ${s.materialId}`);
  const r = computeSectionProps(s);
  if (r.status === 'invalid') throw new Error('ขนาดหน้าตัดไม่ถูกต้อง: ' + r.errors.join(', '));
  return { ...p, sections: [...p.sections, { ...s, id } as Section] };
}

/**
 * Edit a section. Changing the shape, any dimension or the material revokes an existing verification
 * (review M-06, Founder condition 5): the record no longer describes the section. The sample flag is
 * kept (edited sample data is still not verified). Verification is set only through verifySection.
 */
export function updateSection(p: Project, id: string, patch: Partial<Omit<Section, 'id' | 'verification'>>): Project {
  const cur = p.sections.find(s => s.id === id);
  if (!cur) throw new Error(`ไม่พบหน้าตัด ${id}`);
  if ('verification' in patch) throw new Error('บันทึกการตรวจสอบหน้าตัดสร้างได้ผ่าน verifySection เท่านั้น');
  const next: Section = { ...cur, ...patch, dims: { ...cur.dims, ...(patch.dims ?? {}) }, id };
  if (cur.verification && !sameSnapshot(sectionSnapshot(cur), sectionSnapshot(next))) next.verification = null;
  if (p.sections.some(q => q.id !== id && q.name === next.name)) throw new Error(`ชื่อหน้าตัด "${next.name}" ซ้ำ`);
  if (!p.materials.some(m => m.id === next.materialId)) throw new Error(`ไม่พบวัสดุ ${next.materialId}`);
  const r = computeSectionProps(next);
  if (r.status === 'invalid') throw new Error('ขนาดหน้าตัดไม่ถูกต้อง: ' + r.errors.join(', '));
  return { ...p, sections: p.sections.map(s => (s.id === id ? next : s)) };
}

export function copySection(p: Project, id: string): Project {
  const cur = p.sections.find(s => s.id === id);
  if (!cur) throw new Error(`ไม่พบหน้าตัด ${id}`);
  const [nid] = nextIds('SEC', p.sections.map(q => q.id), 1);
  let name = cur.name + ' (สำเนา)';
  for (let k = 2; p.sections.some(s => s.name === name); k++) name = `${cur.name} (สำเนา ${k})`;
  return { ...p, sections: [...p.sections, { ...cur, dims: { ...cur.dims }, id: nid, name }] };
}

export function deleteSection(p: Project, id: string): Project {
  const used = p.members.filter(m => m.sectionId === id).length;
  if (used) throw new Error(`หน้าตัดนี้ถูกใช้อยู่ใน ${used} ชิ้นส่วน`);
  return { ...p, sections: p.sections.filter(s => s.id !== id) };
}
