/**
 * Material library.
 *
 * IMPORTANT: the values in SAMPLE_MATERIALS are SAMPLE DATA for software testing.
 * They are NOT claimed to comply with any Thai or international standard.
 * The concrete modulus uses the textbook expression E = 4700·√fc′ (MPa) only to
 * produce a plausible test value; verify against the governing code before use.
 */
import { nextIds } from '../model/project';
import { verificationTimestampProblem } from '../model/timestamp';
import { MaterialSchema, type ConcreteMaterial, type Material, type Project, type RebarMaterial, type SteelMaterial, type Verification } from '../model/schema';

export const SAMPLE_SOURCE = 'SAMPLE DATA — for software testing only, not verified against a design standard';

export function sampleConcrete(id: string, name: string, fc: number): ConcreteMaterial {
  return { id, kind: 'concrete', name, fc, E: Math.round(4700 * Math.sqrt(fc)), poisson: 0.2, density: 2400, thermal: 1.0e-5, source: SAMPLE_SOURCE, sample: true, verification: null };
}
export function sampleRebar(id: string, grade: string, fy: number, fu: number): RebarMaterial {
  return { id, kind: 'rebar', name: `Sample ${grade}`, grade, fy, fu, E: 200000, density: 7850, source: SAMPLE_SOURCE, sample: true, verification: null };
}
export function sampleSteel(id: string, grade: string, fy: number, fu: number): SteelMaterial {
  return { id, kind: 'steel', name: `Sample ${grade}`, grade, fy, fu, E: 200000, poisson: 0.3, density: 7850, source: SAMPLE_SOURCE, sample: true, verification: null };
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

export function addMaterial(p: Project, m: Omit<Material, 'id' | 'verification'> & { id?: string; verification?: Verification | null }): Project {
  const id = m.id ?? nextIds('MAT', p.materials.map(q => q.id), 1)[0];
  if (p.materials.some(q => q.id === id)) throw new Error(`รหัสวัสดุ ${id} ซ้ำ`);
  const mat = { ...m, id, verification: m.verification ?? null } as Material;
  if (!mat.sample && verificationProblem(mat)) throw new Error('วัสดุที่ไม่ใช่ Sample Data ต้องมีบันทึกการตรวจสอบมาตรฐานที่ตรงกับค่าปัจจุบัน — ' + verificationProblem(mat));
  const errs = MaterialSchema.safeParse(mat);
  if (!errs.success) throw new Error('ข้อมูลวัสดุไม่ถูกต้อง: ' + errs.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join(', '));
  return { ...p, materials: [...p.materials, mat] };
}

/** A source text that names a document (not empty and not the sample marker). */
export function hasStandardReference(source: string): boolean {
  const s = (source ?? '').trim();
  return s.length >= 3 && s !== SAMPLE_SOURCE && !/^sample/i.test(s);
}

/**
 * Engineering value fields per kind — the snapshot stored in a verification record.
 * Editing any of them invalidates a previous verification.
 */
export const VERIFIED_KEYS: Record<Material['kind'], readonly string[]> = {
  concrete: ['fc', 'E', 'poisson', 'density', 'thermal'],
  rebar: ['grade', 'fy', 'fu', 'E', 'density'],
  steel: ['grade', 'fy', 'fu', 'E', 'poisson', 'density'],
};

export function materialValues(m: Material): Record<string, number | string> {
  const r = m as unknown as Record<string, number | string>;
  return Object.fromEntries(VERIFIED_KEYS[m.kind].map(k => [k, r[k]]));
}

/**
 * Why `m` does not count as verified, or null when it does:
 * a record must exist, name a standard (not sample text), a clause and a person,
 * and its value snapshot must equal the current values exactly.
 */
export function verificationProblem(m: Material): string | null {
  const v = m.verification;
  if (!v) return 'ไม่มีบันทึกการตรวจสอบ';
  if (!hasStandardReference(v.standard)) return 'ไม่ได้ระบุเอกสารมาตรฐาน';
  if (!v.clause.trim()) return 'ไม่ได้ระบุข้อ/ตารางของมาตรฐาน';
  if (!v.verifiedBy.trim()) return 'ไม่ได้ระบุผู้ตรวจสอบ';
  const when = verificationTimestampProblem(v.verifiedAt); // review M02-C01: strict contract, never Date.parse
  if (when) return when;
  const cur = materialValues(m);
  const keys = new Set([...Object.keys(cur), ...Object.keys(v.values)]);
  for (const k of keys) if (cur[k] !== v.values[k]) return `ค่า ${k} ปัจจุบัน (${cur[k]}) ไม่ตรงกับค่าที่ตรวจสอบไว้ (${v.values[k]})`;
  return null;
}

export interface VerificationInput {
  standard: string;
  clause: string;
  verifiedBy: string;
  note?: string;
}

export interface MaterialEditOptions {
  /**
   * Record that the user checked the (resulting) values against a standard.
   * Required to set `sample: false`. A source text alone is never accepted (M04).
   */
  verification?: VerificationInput;
  now?: Date;
}

/**
 * Update a material.
 * - `sample: false` requires `opts.verification` (standard, clause, verifier). The record
 *   stores the time and a snapshot of the verified values, so it can be traced and checked.
 * - Editing engineering values without a new verification turns the material back into
 *   sample data; the old record is kept for traceability but no longer matches.
 * - Editing only name/source never changes the flag.
 */
export function updateMaterial(p: Project, id: string, patch: Partial<Material>, opts: MaterialEditOptions = {}): Project {
  const cur = p.materials.find(m => m.id === id);
  if (!cur) throw new Error(`ไม่พบวัสดุ ${id}`);
  if ('verification' in patch) throw new Error('บันทึกการตรวจสอบสร้างได้ผ่านการยืนยันมาตรฐานเท่านั้น');
  if ((opts as { confirmStandard?: unknown }).confirmStandard && !opts.verification) throw new Error('ต้องมีบันทึกการตรวจสอบ (มาตรฐาน, ข้อ, ผู้ตรวจ) — ข้อความ Source อย่างเดียวไม่เพียงพอ');
  const next = { ...cur, ...patch, id, kind: cur.kind } as Material;
  const curVals = materialValues(cur), nextVals = materialValues(next);
  const valuesChanged = Object.keys(curVals).some(k => curVals[k] !== nextVals[k]);
  if (opts.verification) {
    const v = opts.verification;
    next.verification = {
      standard: v.standard.trim(), clause: v.clause.trim(), verifiedBy: v.verifiedBy.trim(),
      verifiedAt: (opts.now ?? new Date()).toISOString(), values: nextVals, note: v.note ?? '',
    };
    if (patch.sample === undefined) next.sample = false;
    const why = verificationProblem(next);
    if (why) throw new Error('บันทึกการตรวจสอบไม่สมบูรณ์: ' + why);
  } else {
    if (patch.sample === false && cur.sample) throw new Error('ยกเลิกสถานะ Sample Data ได้เมื่อบันทึกการตรวจสอบมาตรฐาน (มาตรฐาน, ข้อ, ผู้ตรวจ) เท่านั้น');
    if (!next.sample && valuesChanged) next.sample = true;
  }
  const r = MaterialSchema.safeParse(next);
  if (!r.success) throw new Error('ข้อมูลวัสดุไม่ถูกต้อง: ' + r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join(', '));
  return { ...p, materials: p.materials.map(m => (m.id === id ? next : m)) };
}

export function copyMaterial(p: Project, id: string): Project {
  const cur = p.materials.find(m => m.id === id);
  if (!cur) throw new Error(`ไม่พบวัสดุ ${id}`);
  const [nid] = nextIds('MAT', p.materials.map(q => q.id), 1);
  // a copy is a new material: it is sample data until it is verified itself
  return { ...p, materials: [...p.materials, { ...cur, id: nid, name: cur.name + ' (สำเนา)', sample: true, verification: null }] };
}

export function materialUsage(p: Project, id: string) {
  return {
    sections: p.sections.filter(s => s.materialId === id).map(s => s.id),
    members: p.members.filter(m => m.materialId === id).map(m => m.id),
    // PR #10 review: foundations (01.6) and slabs (01.7) also reference materials
    footings: p.footings.filter(f => f.materialId === id).map(f => f.id),
    piles: p.piles.filter(q => q.materialId === id).map(q => q.id),
    slabs: p.slabs.filter(s => s.materialId === id).map(s => s.id),
  };
}
export const materialUseCount = (u: ReturnType<typeof materialUsage>) => u.sections.length + u.members.length + u.footings.length + u.piles.length + u.slabs.length;

export function deleteMaterial(p: Project, id: string): Project {
  const u = materialUsage(p, id);
  if (materialUseCount(u)) throw new Error(`วัสดุนี้ถูกใช้อยู่ใน ${u.sections.length} หน้าตัด, ${u.members.length} ชิ้นส่วน, ${u.footings.length} ฐานราก, ${u.piles.length} เสาเข็ม และ ${u.slabs.length} พื้น`);
  return { ...p, materials: p.materials.filter(m => m.id !== id) };
}
