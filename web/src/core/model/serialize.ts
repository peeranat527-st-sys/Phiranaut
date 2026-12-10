import { ProjectFileSchema, SCHEMA_ID, SCHEMA_VERSION, type Project } from './schema';

export class ProjectFileError extends Error {
  constructor(message: string, readonly issues: string[] = []) {
    super(message);
    this.name = 'ProjectFileError';
  }
}

/** Serialise to a stable, human-readable JSON string. Unknown fields kept from the source file are included. */
export function serializeProject(p: Project): string {
  return JSON.stringify(p, null, 2);
}

export interface ParseResult {
  project: Project;
  /** Paths of fields that are not part of schema v1, e.g. "nodes[0].vendorTag". They are preserved. */
  unknownFields: string[];
}

/**
 * Parse + validate a project file. Unknown future schema versions are refused
 * instead of being silently down-converted.
 *
 * Fields not defined by the schema are NOT dropped (Package 01.1, R14): they are
 * copied back onto the parsed objects, kept through edits made with object spread
 * and written again on save. Their paths are returned so the UI can tell the user.
 */
export function parseProjectWithReport(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new ProjectFileError('ไฟล์ไม่ใช่ JSON ที่ถูกต้อง: ' + (e as Error).message);
  }
  const head = raw as { schema?: unknown; schemaVersion?: unknown };
  if (!head || typeof head !== 'object' || Array.isArray(head) || head.schema !== SCHEMA_ID) {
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
  const unknownFields: string[] = [];
  restoreUnknown(migrated, r.data, '', unknownFields);
  return { project: r.data as Project, unknownFields };
}

export function parseProject(text: string): Project {
  return parseProjectWithReport(text).project;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Walk the raw JSON and the parsed (stripped) value side by side; any key present
 * in raw but absent in parsed is copied onto the parsed object and recorded.
 * Records (metadata, dims, factors) keep all keys during parsing, so they never differ.
 */
function restoreUnknown(raw: unknown, parsed: unknown, path: string, out: string[]) {
  if (Array.isArray(raw) && Array.isArray(parsed)) {
    for (let i = 0; i < Math.min(raw.length, parsed.length); i++) restoreUnknown(raw[i], parsed[i], `${path}[${i}]`, out);
    return;
  }
  if (!isObj(raw) || !isObj(parsed)) return;
  for (const k of Object.keys(raw)) {
    const sub = path ? `${path}.${k}` : k;
    if (!(k in parsed)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') { out.push(sub + ' (ignored)'); continue; }
      parsed[k] = structuredClone(raw[k]);
      out.push(sub);
    } else restoreUnknown(raw[k], parsed[k], sub, out);
  }
}

/** Migration chain placeholder: v1 is the first version. */
function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  return raw;
}

/** Mark a project as saved: bump version + modified date. */
export function stampSaved(p: Project, now = new Date()): Project {
  return { ...p, meta: { ...p.meta, modifiedAt: now.toISOString(), projectVersion: p.meta.projectVersion + 1 } };
}
