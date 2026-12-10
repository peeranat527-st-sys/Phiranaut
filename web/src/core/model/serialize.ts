import { ProjectFileSchema, SCHEMA_ID, SCHEMA_VERSION, type Project } from './schema';

export class ProjectFileError extends Error {
  constructor(message: string, readonly issues: string[] = []) {
    super(message);
    this.name = 'ProjectFileError';
  }
}

/** Serialise to a stable, human-readable JSON string. */
export function serializeProject(p: Project): string {
  return JSON.stringify(p, null, 2);
}

/**
 * Parse + validate a project file. Unknown future schema versions are refused
 * instead of being silently down-converted.
 */
export function parseProject(text: string): Project {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new ProjectFileError('ไฟล์ไม่ใช่ JSON ที่ถูกต้อง: ' + (e as Error).message);
  }
  const head = raw as { schema?: unknown; schemaVersion?: unknown };
  if (!head || typeof head !== 'object' || head.schema !== SCHEMA_ID) {
    throw new ProjectFileError(`ไม่ใช่ไฟล์โปรเจค CIVILVERSE (schema ต้องเป็น "${SCHEMA_ID}")`);
  }
  if (typeof head.schemaVersion !== 'number') throw new ProjectFileError('ไม่พบ schemaVersion');
  if (head.schemaVersion > SCHEMA_VERSION) {
    throw new ProjectFileError(`ไฟล์นี้สร้างจากโปรแกรมรุ่นใหม่กว่า (schema v${head.schemaVersion}) โปรแกรมนี้รองรับถึง v${SCHEMA_VERSION}`);
  }
  const migrated = migrate(raw as Record<string, unknown>);
  const r = ProjectFileSchema.safeParse(migrated);
  if (!r.success) {
    const issues = r.error.issues.slice(0, 50).map(i => `${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new ProjectFileError(`ไฟล์โปรเจคไม่ผ่านการตรวจสอบ schema (${r.error.issues.length} รายการ)`, issues);
  }
  return r.data as Project;
}

/** Migration chain placeholder: v1 is the first version. */
function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  return raw;
}

/** Mark a project as saved: bump version + modified date. */
export function stampSaved(p: Project, now = new Date()): Project {
  return { ...p, meta: { ...p.meta, modifiedAt: now.toISOString(), projectVersion: p.meta.projectVersion + 1 } };
}
