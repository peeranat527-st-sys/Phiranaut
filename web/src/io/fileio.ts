/**
 * Browser file I/O: save/open project files, import/export, autosave.
 *
 * Package 01.1 (R01, R13):
 *  - a save records the exact project object it wrote; edits made while the
 *    write is in progress are kept and the project stays "unsaved" (store.markSaved);
 *  - only one save runs at a time;
 *  - failed opens/imports never change the current project or its dirty flag;
 *  - files larger than MAX_FILE_BYTES are refused before reading;
 *  - autosave failures (quota, privacy mode) are reported once per failure streak;
 *  - `window` is read lazily so this module also loads in tests / non-browser code.
 */
import { importLegacyModel, isLegacyModel } from '../core/model/legacyImport';
import { parseProjectWithReport, ProjectFileError, serializeProject, stampSaved } from '../core/model/serialize';
import type { Project } from '../core/model/schema';
import { PROJECT_ORIGINS, type ProjectOrigin } from '../core/model/disclaimer';
import { useApp } from '../store/store';

export const FILE_EXT = '.cvp.json';
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
const AUTOSAVE_KEY = 'civilverse.autosave.v1';

type Writable = { write: (d: string) => Promise<void>; close: () => Promise<void>; abort?: () => Promise<void> };
type Handle = { name: string; createWritable?: () => Promise<Writable>; getFile?: () => Promise<File> };
/**
 * File handle of the open document, bound to the store session it belongs to
 * (Package 01.2, C04). A handle is used only while the same session is open, so a
 * save of project B can never write into project A's file.
 */
let currentHandle: { sessionId: string; handle: Handle } | null = null;
const handleFor = (sessionId: string): Handle | null => (currentHandle?.sessionId === sessionId ? currentHandle.handle : null);
/** Sessions with a save in progress (one save per project at a time). */
const savingSessions = new Set<string>();

type PickerWindow = {
  showSaveFilePicker?: (o: unknown) => Promise<Handle>;
  showOpenFilePicker?: (o: unknown) => Promise<Handle[]>;
};
const picker = (): PickerWindow => ((globalThis as { window?: PickerWindow }).window ?? {});
const types = [{ description: 'CIVILVERSE Project', accept: { 'application/json': ['.json'] } }];

function safeName(p: Project) {
  return (p.meta.name || 'project').replace(/[\\/:*?"<>|]+/g, '_').trim() + FILE_EXT;
}

export function download(text: string, name: string, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function checkFileSize(bytes: number): string | null {
  return bytes > MAX_FILE_BYTES ? `ไฟล์ใหญ่เกินไป (${(bytes / 1048576).toFixed(1)} MB, สูงสุด ${MAX_FILE_BYTES / 1048576} MB)` : null;
}

/**
 * Save the open project. Everything the save needs (session, snapshot, file handle)
 * is captured when it starts; when it finishes, the result is applied only if the same
 * session is still open (store.markSaved checks the session id).
 */
export async function saveProject(saveAs = false): Promise<void> {
  const st = useApp.getState();
  const sessionId = st.sessionId;
  if (savingSessions.has(sessionId)) { st.message('warning', 'กำลังบันทึกอยู่ — รอให้เสร็จก่อน'); return; }
  savingSessions.add(sessionId);
  const snapshot = st.project; // the exact object that will be written
  const stamped = stampSaved(snapshot);
  const text = serializeProject(stamped);
  const w = picker();
  try {
    let name: string;
    if (w.showSaveFilePicker) {
      let handle = saveAs ? null : handleFor(sessionId);
      const picked = !handle?.createWritable;
      if (picked) handle = await w.showSaveFilePicker({ suggestedName: safeName(stamped), types });
      const wr = await handle!.createWritable!();
      try {
        await wr.write(text);
        await wr.close();
      } catch (e) {
        await wr.abort?.().catch(() => {});
        throw e; // review M05: a failed Save As keeps the previous file as the Save target
      }
      // bind a newly picked file only after it was written and closed, and only if the project
      // is still the one being saved (review M05)
      if (picked && useApp.getState().sessionId === sessionId) currentHandle = { sessionId, handle: handle! };
      name = handle!.name;
    } else {
      name = safeName(stamped);
      download(text, name);
    }
    const now = useApp.getState();
    if (now.sessionId !== sessionId) {
      now.markSaved(snapshot, stamped, name, sessionId); // reports, changes nothing
      return;
    }
    const clean = now.markSaved(snapshot, stamped, name, sessionId);
    const how = w.showSaveFilePicker ? 'บันทึกโปรเจคแล้ว' : 'ดาวน์โหลดไฟล์โปรเจคแล้ว (เบราว์เซอร์นี้ไม่รองรับการเขียนไฟล์โดยตรง)';
    now.message('success', `${how}: ${name} (version ${stamped.meta.projectVersion})`);
    if (clean) clearAutosave();
    else now.message('warning', 'มีการแก้ไขระหว่างบันทึก — การแก้ไขนั้นยังไม่ได้บันทึกลงไฟล์');
  } catch (e) {
    if ((e as Error).name !== 'AbortError') useApp.getState().message('error', 'บันทึกไม่สำเร็จ: ' + (e as Error).message);
  } finally {
    savingSessions.delete(sessionId);
  }
}

/** Export always downloads a copy and does not change the current file. */
export function exportProject() {
  const p = useApp.getState().project;
  download(serializeProject(p), safeName(p));
  useApp.getState().message('info', 'ส่งออกไฟล์ JSON แล้ว');
}

async function pickFile(): Promise<{ file: File; handle: Handle | null } | null> {
  const w = picker();
  if (w.showOpenFilePicker) {
    try {
      const [h] = await w.showOpenFilePicker({ types, multiple: false });
      return { file: await h.getFile!(), handle: h };
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      throw e;
    }
  }
  return new Promise(resolve => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = () => resolve(inp.files?.[0] ? { file: inp.files[0], handle: null } : null);
    inp.addEventListener('cancel', () => resolve(null));
    inp.click();
  });
}

async function readPicked(): Promise<{ text: string; name: string; handle: Handle | null } | null> {
  const st = useApp.getState();
  try {
    const r = await pickFile();
    if (!r) return null;
    const big = checkFileSize(r.file.size);
    if (big) { st.message('error', big); return null; }
    return { text: await r.file.text(), name: r.file.name, handle: r.handle };
  } catch (e) {
    st.message('error', 'อ่านไฟล์ไม่สำเร็จ: ' + (e as Error).message);
    return null;
  }
}

export function confirmDiscard(): boolean {
  return !useApp.getState().dirty || window.confirm('มีการแก้ไขที่ยังไม่ได้บันทึก ต้องการทิ้งการแก้ไขหรือไม่?');
}

/** Parse + load. Returns false (and leaves the current project untouched) on any error. */
export function loadFromText(text: string, fileName: string | null, opts: { dirty?: boolean; origin?: ProjectOrigin } = {}): boolean {
  const st = useApp.getState();
  try {
    const { project, unknownFields, migratedFrom } = parseProjectWithReport(text);
    st.load(project, fileName, `เปิดโปรเจค "${project.meta.name}"`, opts.origin ?? 'opened');
    if (opts.dirty) useApp.setState({ dirty: true, savedContent: null });
    if (migratedFrom !== null) st.message('info', `แปลงไฟล์จาก schema v${migratedFrom} เป็น v${project.schemaVersion} แล้ว — บันทึกครั้งถัดไปจะเป็นรูปแบบใหม่`);
    if (unknownFields.length) {
      st.message('warning', `ไฟล์มีข้อมูลที่ schema v${project.schemaVersion} ไม่รู้จัก ${unknownFields.length} รายการ — เก็บไว้และจะบันทึกกลับตามเดิม`);
      unknownFields.slice(0, 10).forEach(f => st.message('warning', '  ' + f));
    }
    return true;
  } catch (e) {
    if (e instanceof ProjectFileError) {
      st.message('error', e.message);
      e.issues.slice(0, 10).forEach(i => st.message('error', '  ' + i));
    } else st.message('error', 'เปิดไฟล์ไม่สำเร็จ: ' + (e as Error).message);
    return false;
  }
}

export async function openProject() {
  if (!confirmDiscard()) return;
  const before = useApp.getState();
  const f = await readPicked();
  if (!f) return;
  // the open project changed while the file picker was open: ask again instead of
  // discarding work that was not covered by the first confirmation (C04)
  const now = useApp.getState();
  if ((now.sessionId !== before.sessionId || now.project !== before.project) && !confirmDiscard()) return;
  if (loadFromText(f.text, f.name)) {
    const sid = useApp.getState().sessionId;
    currentHandle = f.handle?.createWritable ? { sessionId: sid, handle: f.handle } : null; // Save writes back to the opened file
  }
}

/** Import from text: a CIVILVERSE file (as an unsaved copy) or a legacy "3D Frame" model JSON. */
export function importFromText(text: string, fileName: string): boolean {
  const st = useApp.getState();
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { st.message('error', 'ไฟล์ไม่ใช่ JSON'); return false; }
  if (isLegacyModel(raw)) {
    try {
      const { project, report } = importLegacyModel(raw, fileName.replace(/\.json$/i, ''));
      st.load(project, null, `นำเข้าโมเดล 3D Frame เดิม: จุดต่อ ${report.nodes}, เสา ${report.columns}, คาน ${report.beams}, หน้าตัด ${report.sections}, วัสดุ ${report.materials}`, 'imported');
      useApp.setState({ dirty: true, savedContent: null });
      st.message('info', report.axisMapping);
      report.notes.forEach(s => st.message('info', s));
      report.skipped.forEach(s => st.message('warning', 'ข้าม: ' + s));
      currentHandle = null;
      return true;
    } catch (e) {
      st.message('error', 'นำเข้าไม่สำเร็จ: ' + (e as Error).message);
      return false;
    }
  }
  const ok = loadFromText(text, null, { dirty: true, origin: 'imported' });
  if (ok) currentHandle = null;
  return ok;
}

export async function importProject() {
  if (!confirmDiscard()) return;
  const f = await readPicked();
  if (f) importFromText(f.text, f.name);
}

export function forgetFileHandle() { currentHandle = null; }

// ---------- autosave ----------
let autosaveFailing = false;

/** Store the current project in browser storage. Returns false if it could not be stored. */
export function writeAutosave(): boolean {
  const st = useApp.getState();
  if (!st.dirty && !st.viewDirty) return true;
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ at: new Date().toISOString(), fileName: st.fileName, origin: st.origin, text: serializeProject(st.project) }));
    if (autosaveFailing) st.message('info', 'Auto Save กลับมาทำงานแล้ว');
    autosaveFailing = false;
    return true;
  } catch (e) {
    if (!autosaveFailing) st.message('warning', `Auto Save ไม่สำเร็จ (${(e as Error).message || (e as Error).name}) — กรุณาบันทึกไฟล์ด้วย Save`);
    autosaveFailing = true;
    return false;
  }
}
export function readAutosave(): { at: string; fileName: string | null; origin: ProjectOrigin; text: string } | null {
  try {
    const r = localStorage.getItem(AUTOSAVE_KEY);
    if (!r) return null;
    const v = JSON.parse(r) as { at?: unknown; fileName?: unknown; origin?: unknown; text?: unknown };
    if (typeof v?.text !== 'string' || typeof v.at !== 'string') return null;
    // an autosave written before review m02 has no origin: restore it as an opened project (never as the demo)
    const origin = PROJECT_ORIGINS.find(o => o === v.origin) ?? 'opened';
    return { at: v.at, fileName: typeof v.fileName === 'string' ? v.fileName : null, origin, text: v.text };
  } catch { return null; }
}
export function clearAutosave() { try { localStorage.removeItem(AUTOSAVE_KEY); } catch { /* ignore */ } }
