/**
 * Model quantities (Package 01.2, M01).
 *
 * Gross volume = Σ (section area × clear length) of CONCRETE members with valid sections;
 * steel members (Package 01.8a) are measured as weight = area × clear length × density. It is a MODEL quantity, not a checked BOQ:
 *  - status 'blocked'     — the model has validation errors (duplicates, zero length,
 *                           bad refs …): no total is given, because it would count
 *                           wrong or duplicated members;
 *  - status 'provisional' — no validation errors; the total is computed from the
 *                           model as drawn and is NOT verified (materials may be sample
 *                           data, steel sections are pending and excluded).
 * The same rule is used by the engine summary (engine/civilverse_engine/validate.py).
 */
export { steelMass } from './mass';
import { indexById } from './project';
import { foundationQuantities } from './foundations';
import { memberVolume } from './members';
import { slabQuantities } from './slabs';
import { steelMass } from './mass';
import type { Project } from './schema';
import { validateProject, type ValidationIssue } from '../validation/validate';

export interface ProjectQuantities {
  status: 'blocked' | 'provisional';
  /** mm³; null when blocked — columns and beams of CONCRETE material (Package 01.8a) */
  grossVolume: number | null;
  /** MASS in kg (not weight / force); null when blocked — columns and beams of STEEL material: area × clear length × density (Package 01.8a, review M-01) */
  steelWeight: number | null;
  /** mm³; null when blocked — Package 01.6 foundations (footings B×L×H, piles area × length) */
  footingVolume: number | null;
  pileVolume: number | null;
  /** mm³ / mm²; null when blocked — Package 01.7 slabs: cast concrete (precast: topping only) and precast plank area */
  slabVolume: number | null;
  precastArea: number | null;
  /** members not included (invalid section, non-positive clear length, rebar/missing material …) */
  excludedMembers: string[];
  errorCount: number;
  note: string;
}

export function projectQuantities(p: Project, issues: readonly ValidationIssue[] = validateProject(p)): ProjectQuantities {
  const errorCount = issues.filter(i => i.severity === 'error').length;
  const nodes = indexById(p.nodes);
  const excluded: string[] = [];
  const mats = indexById(p.materials);
  let vol = 0, steel = 0;
  for (const m of p.members) {
    const v = memberVolume(p, m, nodes), mat = mats.get(m.materialId);
    if (!Number.isFinite(v) || !mat || mat.kind === 'rebar') { excluded.push(m.id); continue; }
    // Package 01.8a: steel members are measured by weight, concrete members by volume
    // review M-01: a mass that is not representable is a validation error (STEEL_MASS_OUT_OF_RANGE), never a silent 0
    if (mat.kind === 'steel') steel += steelMass(v, mat.density); else vol += v;
  }
  const fq = foundationQuantities(p);
  const sq = slabQuantities(p);
  if (errorCount || !Number.isFinite(vol) || !Number.isFinite(steel) || !Number.isFinite(fq.footingVolume + fq.pileVolume) || !Number.isFinite(sq.castVolume + sq.precastArea)) {
    return { status: 'blocked', grossVolume: null, steelWeight: null, footingVolume: null, pileVolume: null, slabVolume: null, precastArea: null, excludedMembers: excluded, errorCount, note: `โมเดลมีข้อผิดพลาด ${errorCount} รายการ — ยังแสดงปริมาณไม่ได้ ต้องแก้ Validation Error ก่อน` };
  }
  return { status: 'provisional', grossVolume: vol, steelWeight: steel, footingVolume: fq.footingVolume, pileVolume: fq.pileVolume, slabVolume: sq.castVolume, precastArea: sq.precastArea, excludedMembers: excluded, errorCount: 0, note: 'ปริมาณจากโมเดล (ยังไม่ได้ตรวจสอบ ไม่ใช่ BOQ)' + (excluded.length ? ` ไม่รวม ${excluded.length} ชิ้นที่หน้าตัดยัง Pending/ไม่ถูกต้อง` : '') };
}
