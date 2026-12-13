/**
 * Founder D-20 (Master 02 final closeout): engineering status notices shown for every project.
 *
 * Phase 1 has no solver, no design engine and no engineer sign-off record, so EVERY project is
 * "NOT FOR CONSTRUCTION" and "NOT STRUCTURALLY VERIFIED". "DEMONSTRATION MODEL" is added only for the
 * built-in demonstration model (detected by DEMO_NOTICE in the description, as before), never for a
 * project the user created. Statuses that need data the schema does not have yet (draft / preliminary /
 * outdated / engineer verified) are not shown — see docs/handoff/MODEL_READINESS_LEVELS.md.
 */
import { DEMO_NOTICE } from '../demo/demoModel';
import type { Project } from './schema';

export const NOTICE_DEMO = 'DEMONSTRATION MODEL';
export const NOTICE_NOT_FOR_CONSTRUCTION = 'NOT FOR CONSTRUCTION';
export const NOTICE_NOT_VERIFIED = 'NOT STRUCTURALLY VERIFIED';

export function isDemoProject(p: Pick<Project, 'meta'>): boolean {
  return p.meta.description.includes(DEMO_NOTICE);
}

export interface ProjectNotices {
  demo: boolean;
  /** always present in Phase 1, in this order */
  status: string[];
}

export function projectNotices(p: Pick<Project, 'meta'>): ProjectNotices {
  return { demo: isDemoProject(p), status: [NOTICE_NOT_FOR_CONSTRUCTION, NOTICE_NOT_VERIFIED] };
}
