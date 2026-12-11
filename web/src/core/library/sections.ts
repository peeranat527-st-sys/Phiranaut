/**
 * Parametric section library.
 *
 * Package 01 computes properties only for solid rectangle (incl. square) and solid circle.
 * Steel shapes are stored with their dimensions but report status "pending" — no
 * property values are invented for them.
 *
 * Local axes (see core/coords/transform.ts): width b along local y, depth h along local z.
 *   Iy = b·h³/12  (bending about local y — strong axis when h > b)
 *   Iz = h·b³/12
 */
import { nextIds } from '../model/project';
import { fromCanonical, type UnitOf } from '../units/units';
import type { Project, Section, SectionShape } from '../model/schema';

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
  H: { label: 'H-Section', dims: ['h', 'b', 'tw', 'tf'], supported: false },
  I: { label: 'I-Section', dims: ['h', 'b', 'tw', 'tf'], supported: false },
  channel: { label: 'Channel', dims: ['h', 'b', 'tw', 'tf'], supported: false },
  angle: { label: 'Angle', dims: ['h', 'b', 't'], supported: false },
  RHS: { label: 'Rectangular Hollow', dims: ['h', 'b', 't'], supported: false },
  SHS: { label: 'Square Hollow', dims: ['b', 't'], supported: false },
  CHS: { label: 'Circular Hollow', dims: ['d', 't'], supported: false },
};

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
  return { status: 'pending', message: `${info.label}: ยังไม่ได้พัฒนาสูตรคุณสมบัติหน้าตัด (Pending Implementation)` };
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
  return `${s.shape} ${SHAPE_INFO[s.shape].dims.map(k => f(d[k])).join('×')} ${u.unit}`;
}

export function addSection(p: Project, s: Omit<Section, 'id'> & { id?: string }): Project {
  const id = s.id ?? nextIds('SEC', p.sections.map(q => q.id), 1)[0];
  if (p.sections.some(q => q.id === id)) throw new Error(`รหัสหน้าตัด ${id} ซ้ำ`);
  if (p.sections.some(q => q.name === s.name)) throw new Error(`ชื่อหน้าตัด "${s.name}" ซ้ำ`);
  if (!p.materials.some(m => m.id === s.materialId)) throw new Error(`ไม่พบวัสดุ ${s.materialId}`);
  const r = computeSectionProps(s);
  if (r.status === 'invalid') throw new Error('ขนาดหน้าตัดไม่ถูกต้อง: ' + r.errors.join(', '));
  return { ...p, sections: [...p.sections, { ...s, id }] };
}

export function updateSection(p: Project, id: string, patch: Partial<Omit<Section, 'id'>>): Project {
  const cur = p.sections.find(s => s.id === id);
  if (!cur) throw new Error(`ไม่พบหน้าตัด ${id}`);
  const next: Section = { ...cur, ...patch, dims: { ...cur.dims, ...(patch.dims ?? {}) }, id };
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
