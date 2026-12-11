/**
 * Model quantities (Package 01.2, M01).
 *
 * Gross volume = Σ (section area × clear length) of members with valid, supported
 * sections. It is a MODEL quantity, not a checked BOQ:
 *  - status 'blocked'     — the model has validation errors (duplicates, zero length,
 *                           bad refs …): no total is given, because it would count
 *                           wrong or duplicated members;
 *  - status 'provisional' — no validation errors; the total is computed from the
 *                           model as drawn and is NOT verified (materials may be sample
 *                           data, steel sections are pending and excluded).
 * The same rule is used by the engine summary (engine/civilverse_engine/validate.py).
 */
import { indexById } from './project';
import { foundationQuantities } from './foundations';
import { memberVolume } from './members';
import { slabQuantities } from './slabs';
import type { Project } from './schema';
import { validateProject, type ValidationIssue } from '../validation/validate';

export interface ProjectQuantities {
  status: 'blocked' | 'provisional';
  /** mm³; null when blocked — columns and beams */
  grossVolume: number | null;
  /** mm³; null when blocked — Package 01.6 foundations (footings B×L×H, piles area × length) */
  footingVolume: number | null;
  pileVolume: number | null;
  /** mm³ / mm²; null when blocked — Package 01.7 slabs: cast concrete (precast: topping only) and precast plank area */
  slabVolume: number | null;
  precastArea: number | null;
  /** members not included (pending/invalid section, non-positive clear length …) */
  excludedMembers: string[];
  errorCount: number;
  note: string;
}

export function projectQuantities(p: Project, issues: readonly ValidationIssue[] = validateProject(p)): ProjectQuantities {
  const errorCount = issues.filter(i => i.severity === 'error').length;
  const nodes = indexById(p.nodes);
  const excluded: string[] = [];
  let vol = 0;
  for (const m of p.members) {
    const v = memberVolume(p, m, nodes);
    if (Number.isFinite(v)) vol += v; else excluded.push(m.id);
  }
  const fq = foundationQuantities(p);
  const sq = slabQuantities(p);
  if (errorCount || !Number.isFinite(vol) || !Number.isFinite(fq.footingVolume + fq.pileVolume) || !Number.isFinite(sq.castVolume + sq.precastArea)) {
    return { status: 'blocked', grossVolume: null, footingVolume: null, pileVolume: null, slabVolume: null, precastArea: null, excludedMembers: excluded, errorCount, note: `โมเดลมีข้อผิดพลาด ${errorCount} รายการ — ยังแสดงปริมาณไม่ได้ ต้องแก้ Validation Error ก่อน` };
  }
  return { status: 'provisional', grossVolume: vol, footingVolume: fq.footingVolume, pileVolume: fq.pileVolume, slabVolume: sq.castVolume, precastArea: sq.precastArea, excludedMembers: excluded, errorCount: 0, note: 'ปริมาณจากโมเดล (ยังไม่ได้ตรวจสอบ ไม่ใช่ BOQ)' + (excluded.length ? ` ไม่รวม ${excluded.length} ชิ้นที่หน้าตัดยัง Pending/ไม่ถูกต้อง` : '') };
}
