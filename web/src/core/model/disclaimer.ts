/**
 * Founder D-20 (Master 02 final closeout): engineering status notices shown for every project.
 *
 * Phase 1 has no solver, no design engine and no engineer sign-off record, so EVERY project is
 * "NOT FOR CONSTRUCTION" and "NOT STRUCTURALLY VERIFIED" — whatever its origin.
 *
 * "DEMONSTRATION MODEL" is shown only while the session holds the built-in demonstration model
 * (review M02-FINAL-m02). The identity is the session ORIGIN recorded by the code path that put the
 * project on screen — never the description, the name or the file name (text the user can type).
 * Schema v8 has no field for it, so a project file never claims to be the demo: after Save → Open it is
 * an opened file. A persisted identity needs schema v9 (ADR-036, Founder decision D-26).
 */
export const NOTICE_DEMO = 'DEMONSTRATION MODEL';
export const NOTICE_NOT_FOR_CONSTRUCTION = 'NOT FOR CONSTRUCTION';
export const NOTICE_NOT_VERIFIED = 'NOT STRUCTURALLY VERIFIED';

/**
 * How the project in this session got there (session state, never written into the project file):
 *  - builtin-demo: the app's built-in demonstration model (start-up, Help/File "demo" action), including
 *    Save / Save As of it in the same session and an autosave of it restored by this browser
 *  - new: File > New Project
 *  - opened: a project file opened (or an autosave of one restored)
 *  - imported: Import (a CIVILVERSE file as an unsaved copy, or a legacy 3D Frame model)
 */
export type ProjectOrigin = 'builtin-demo' | 'new' | 'opened' | 'imported';
export const PROJECT_ORIGINS: readonly ProjectOrigin[] = ['builtin-demo', 'new', 'opened', 'imported'];

export interface ProjectNotices {
  demo: boolean;
  /** always present in Phase 1, in this order */
  status: string[];
}

export function projectNotices(origin: ProjectOrigin): ProjectNotices {
  return { demo: origin === 'builtin-demo', status: [NOTICE_NOT_FOR_CONSTRUCTION, NOTICE_NOT_VERIFIED] };
}
