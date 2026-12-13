import { migrateDisplayUnitsV2 } from '../units/units';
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
  /** Paths of fields that are not part of the schema, e.g. "nodes[0].vendorTag". They are preserved. */
  unknownFields: string[];
  /** schemaVersion of the file when it was migrated on load, otherwise null */
  migratedFrom: number | null;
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
  if (!Number.isInteger(head.schemaVersion) || head.schemaVersion < 1) throw new ProjectFileError(`schemaVersion ${head.schemaVersion} ไม่ถูกต้อง`);
  const from = head.schemaVersion;
  // review M06: one policy on both sides (engine/schema.py strip_reserved): the key "__proto__"
  // is removed everywhere before validation and reported as "<path> (ignored)". Every other key
  // that is not in the schema — including "constructor" and "prototype" — is kept.
  const ignored: string[] = [];
  stripReserved(raw, '', ignored);
  const migrated = migrate(raw as Record<string, unknown>);
  const r = ProjectFileSchema.safeParse(migrated);
  if (!r.success) {
    const issues = r.error.issues.slice(0, 50).map(i => `${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new ProjectFileError(`ไฟล์โปรเจคไม่ผ่านการตรวจสอบ schema (${r.error.issues.length} รายการ)`, issues);
  }
  const unknownFields: string[] = [...ignored];
  restoreUnknown(migrated, r.data, '', unknownFields);
  return { project: r.data as Project, unknownFields, migratedFrom: from === SCHEMA_VERSION ? null : from };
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
    // own keys only: `k in parsed` also finds Object.prototype members such as "constructor"
    if (!Object.prototype.hasOwnProperty.call(parsed, k)) {
      Object.defineProperty(parsed, k, { value: structuredClone(raw[k]), enumerable: true, writable: true, configurable: true });
      out.push(sub);
    } else restoreUnknown(raw[k], parsed[k], sub, out);
  }
}

/** Remove every "__proto__" key (JSON.parse makes it an own property) and record its path. */
function stripReserved(v: unknown, path: string, out: string[]) {
  if (Array.isArray(v)) { v.forEach((x, i) => stripReserved(x, `${path}[${i}]`, out)); return; }
  if (!isObj(v)) return;
  for (const k of Object.keys(v)) {
    const sub = path ? `${path}.${k}` : k;
    if (k === '__proto__') { delete v[k]; out.push(sub + ' (ignored)'); continue; }
    stripReserved(v[k], sub, out);
  }
}

/**
 * Migration chain. Each step only ADDS what the next version requires; no
 * existing value is changed or removed (unknown fields are kept).
 *  v1 → v2: members get `metadata: {}`, materials get `verification: null`.
 *           A v1 material with sample=false keeps its flag; validation then
 *           reports UNVERIFIED_MATERIAL until a verification record is added.
 *  v2 → v3: settings.units changes shape from one unit per dimension to
 *           { unit, digits } per quantity kind (migrateDisplayUnitsV2). This is the
 *           only step that rewrites a value; the units chosen in v2 are kept.
 *  v3 → v4: beams get `usageOverride: null`, `levelOffsets: {start: 0, end: 0}` and
 *           `cardinalPoint: 10` (centroid) so every existing beam keeps its geometry.
 *           New beams are created with cardinal point 8 (top centre).
 *  v4 → v5: adds `footings: []` and `piles: []` (Package 01.6). Nothing else changes.
 *  v5 → v6: adds `slabs: []` and view.show.slabs = true (Package 01.7). Nothing else changes.
 *  v6 → v7: nothing changes (Package 01.8a adds the section shape `lippedChannel`).
 *  v7 → v8: sections get `source: ''`, `sample: false`, `verification: null` where missing
 *           (review M-06): provenance unknown = unverified; nothing is marked verified.
 *  v8 → v9: grid lines get `storyRange: null` where missing (Package 01.10): every line keeps
 *           applying to every story.
 */
export function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  let doc = structuredClone(raw);
  if (doc.schemaVersion === 1) {
    const list = (k: string) => (Array.isArray(doc[k]) ? (doc[k] as unknown[]) : null);
    doc = {
      ...doc,
      schemaVersion: 2,
      members: list('members')?.map(m => (isObj(m) && !('metadata' in m) ? { ...m, metadata: {} } : m)) ?? doc.members,
      materials: list('materials')?.map(m => (isObj(m) && !('verification' in m) ? { ...m, verification: null } : m)) ?? doc.materials,
    };
  }
  if (doc.schemaVersion === 2) {
    const settings = isObj(doc.settings) ? { ...doc.settings, units: migrateDisplayUnitsV2(doc.settings.units) } : doc.settings;
    doc = { ...doc, schemaVersion: 3, settings };
  }
  if (doc.schemaVersion === 3) {
    const members = Array.isArray(doc.members)
      ? (doc.members as unknown[]).map(m => (isObj(m) && m.type === 'beam' ? { usageOverride: null, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 10, ...m } : m))
      : doc.members;
    doc = { ...doc, schemaVersion: 4, members };
  }
  if (doc.schemaVersion === 4) {
    doc = { footings: [], piles: [], ...doc, schemaVersion: 5 };
  }
  if (doc.schemaVersion === 5) {
    const view = isObj(doc.view) && isObj(doc.view.show) ? { ...doc.view, show: { slabs: true, ...doc.view.show } } : doc.view;
    doc = { slabs: [], ...doc, view, schemaVersion: 6 };
  }
  if (doc.schemaVersion === 6) doc = { ...doc, schemaVersion: 7 };
  if (doc.schemaVersion === 7) {
    const sections = Array.isArray(doc.sections)
      ? (doc.sections as unknown[]).map(s => (isObj(s) ? { source: '', sample: false, verification: null, ...s } : s))
      : doc.sections;
    doc = { ...doc, schemaVersion: 8, sections };
  }
  if (doc.schemaVersion === 8) {
    const lines = (v: unknown) => (Array.isArray(v) ? v.map(g => (isObj(g) ? { storyRange: null, ...g } : g)) : v);
    const grids = isObj(doc.grids) ? { ...doc.grids, x: lines(doc.grids.x), y: lines(doc.grids.y) } : doc.grids;
    doc = { ...doc, schemaVersion: 9, grids };
  }
  return doc;
}

/** Mark a project as saved: bump version + modified date. */
export function stampSaved(p: Project, now = new Date()): Project {
  return { ...p, meta: { ...p.meta, modifiedAt: now.toISOString(), projectVersion: p.meta.projectVersion + 1 } };
}
