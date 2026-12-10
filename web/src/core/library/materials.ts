/**
 * Material library.
 *
 * IMPORTANT: the values in SAMPLE_MATERIALS are SAMPLE DATA for software testing.
 * They are NOT claimed to comply with any Thai or international standard.
 * The concrete modulus uses the textbook expression E = 4700·√fc′ (MPa) only to
 * produce a plausible test value; verify against the governing code before use.
 */
import { nextIds } from '../model/project';
import { MaterialSchema, type ConcreteMaterial, type Material, type Project, type RebarMaterial, type SteelMaterial } from '../model/schema';

export const SAMPLE_SOURCE = 'SAMPLE DATA — for software testing only, not verified against a design standard';

export function sampleConcrete(id: string, name: string, fc: number): ConcreteMaterial {
  return { id, kind: 'concrete', name, fc, E: Math.round(4700 * Math.sqrt(fc)), poisson: 0.2, density: 2400, thermal: 1.0e-5, source: SAMPLE_SOURCE, sample: true };
}
export function sampleRebar(id: string, grade: string, fy: number, fu: number): RebarMaterial {
  return { id, kind: 'rebar', name: `Sample ${grade}`, grade, fy, fu, E: 200000, density: 7850, source: SAMPLE_SOURCE, sample: true };
}
export function sampleSteel(id: string, grade: string, fy: number, fu: number): SteelMaterial {
  return { id, kind: 'steel', name: `Sample ${grade}`, grade, fy, fu, E: 200000, poisson: 0.3, density: 7850, source: SAMPLE_SOURCE, sample: true };
}

export function sampleMaterials(): Material[] {
  return [
    sampleConcrete('MAT-C24', 'Sample Concrete fc′ 24 MPa', 24),
    sampleConcrete('MAT-C28', 'Sample Concrete fc′ 28 MPa', 28),
    sampleRebar('MAT-R390', 'Rebar fy 390', 390, 560),
    sampleSteel('MAT-S245', 'Steel fy 245', 245, 400),
  ];
}

/** Engineering checks beyond the schema (returns messages; empty = OK). */
export function materialProblems(m: Material): string[] {
  const out: string[] = [];
  const r = MaterialSchema.safeParse(m);
  if (!r.success) out.push(...r.error.issues.map(i => `${i.path.join('.')}: ${i.message}`));
  if (m.kind === 'concrete') {
    if (m.fc > 0 && (m.fc < 10 || m.fc > 120)) out.push(`fc′ = ${m.fc} MPa อยู่นอกช่วงปกติ 10–120 MPa`);
    if (m.density > 0 && (m.density < 1500 || m.density > 3000)) out.push('ความหนาแน่นคอนกรีตผิดปกติ (คาด 1500–3000 kg/m³)');
  } else {
    if (m.fu < m.fy) out.push('fu ต้องไม่น้อยกว่า fy');
    if (m.E > 0 && (m.E < 150000 || m.E > 220000)) out.push('E เหล็กผิดปกติ (คาด 150,000–220,000 MPa)');
  }
  return out;
}

export function addMaterial(p: Project, m: Omit<Material, 'id'> & { id?: string }): Project {
  const id = m.id ?? nextIds('MAT', p.materials.map(q => q.id), 1)[0];
  if (p.materials.some(q => q.id === id)) throw new Error(`รหัสวัสดุ ${id} ซ้ำ`);
  if (!m.sample && !hasStandardReference(m.source)) throw new Error('วัสดุที่ไม่ใช่ Sample Data ต้องมีเอกสารมาตรฐานอ้างอิง');
  const mat = { ...m, id } as Material;
  const errs = MaterialSchema.safeParse(mat);
  if (!errs.success) throw new Error('ข้อมูลวัสดุไม่ถูกต้อง: ' + errs.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join(', '));
  return { ...p, materials: [...p.materials, mat] };
}

/** A source text that names a document (not empty and not the sample marker). */
export function hasStandardReference(source: string): boolean {
  const s = (source ?? '').trim();
  return s.length >= 3 && s !== SAMPLE_SOURCE && !/^sample/i.test(s);
}

/** Engineering value fields — editing any of them invalidates a previous standard verification. */
const VALUE_KEYS = ['fc', 'E', 'poisson', 'density', 'thermal', 'fy', 'fu', 'grade'] as const;

export interface MaterialEditOptions {
  /** The user explicitly confirmed that the values were checked against the referenced standard. */
  confirmStandard?: boolean;
}

/**
 * Update a material.
 * - `sample` can only become false with `confirmStandard: true` AND a real reference in `source`.
 * - Editing engineering values of a verified (non-sample) material turns it back into
 *   sample data unless the same edit is confirmed again.
 * - Editing only name/source never changes the flag.
 */
export function updateMaterial(p: Project, id: string, patch: Partial<Material>, opts: MaterialEditOptions = {}): Project {
  const cur = p.materials.find(m => m.id === id);
  if (!cur) throw new Error(`ไม่พบวัสดุ ${id}`);
  const next = { ...cur, ...patch, id, kind: cur.kind } as Material;
  const valuesChanged = VALUE_KEYS.some(k => k in patch && (patch as Record<string, unknown>)[k] !== (cur as Record<string, unknown>)[k]);
  if (patch.sample === false && cur.sample) {
    if (!opts.confirmStandard) throw new Error('ยกเลิกสถานะ Sample Data ได้เมื่อยืนยันว่าตรวจสอบกับมาตรฐานแล้วเท่านั้น');
    if (!hasStandardReference(next.source)) throw new Error('ต้องระบุเอกสารมาตรฐานอ้างอิงใน Source ก่อนยกเลิกสถานะ Sample Data');
  }
  if (!next.sample && valuesChanged && !opts.confirmStandard) next.sample = true;
  if (!next.sample && !hasStandardReference(next.source)) throw new Error('วัสดุที่ไม่ใช่ Sample Data ต้องมีเอกสารมาตรฐานอ้างอิง');
  const r = MaterialSchema.safeParse(next);
  if (!r.success) throw new Error('ข้อมูลวัสดุไม่ถูกต้อง: ' + r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join(', '));
  return { ...p, materials: p.materials.map(m => (m.id === id ? next : m)) };
}

export function copyMaterial(p: Project, id: string): Project {
  const cur = p.materials.find(m => m.id === id);
  if (!cur) throw new Error(`ไม่พบวัสดุ ${id}`);
  const [nid] = nextIds('MAT', p.materials.map(q => q.id), 1);
  return { ...p, materials: [...p.materials, { ...cur, id: nid, name: cur.name + ' (สำเนา)' }] };
}

export function materialUsage(p: Project, id: string) {
  return {
    sections: p.sections.filter(s => s.materialId === id).map(s => s.id),
    members: p.members.filter(m => m.materialId === id).map(m => m.id),
  };
}

export function deleteMaterial(p: Project, id: string): Project {
  const u = materialUsage(p, id);
  if (u.sections.length || u.members.length) throw new Error(`วัสดุนี้ถูกใช้อยู่ใน ${u.sections.length} หน้าตัด และ ${u.members.length} ชิ้นส่วน`);
  return { ...p, materials: p.materials.filter(m => m.id !== id) };
}
