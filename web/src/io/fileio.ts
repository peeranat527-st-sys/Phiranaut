/** Browser file I/O: save/open project files, import/export, autosave. */
import { importLegacyModel, isLegacyModel } from '../core/model/legacyImport';
import { parseProject, ProjectFileError, serializeProject, stampSaved } from '../core/model/serialize';
import type { Project } from '../core/model/schema';
import { useApp } from '../store/store';

export const FILE_EXT = '.cvp.json';
const AUTOSAVE_KEY = 'civilverse.autosave.v1';

type Handle = { name: string; createWritable: () => Promise<{ write: (d: string) => Promise<void>; close: () => Promise<void> }> };
let currentHandle: Handle | null = null;

type PickerWindow = Window & {
  showSaveFilePicker?: (o: unknown) => Promise<Handle>;
  showOpenFilePicker?: (o: unknown) => Promise<{ getFile: () => Promise<File> }[]>;
};
const w = window as PickerWindow;
const types = [{ description: 'CIVILVERSE Project', accept: { 'application/json': ['.json'] } }];

function safeName(p: Project) {
  return (p.meta.name || 'project').replace(/[\\/:*?"<>|]+/g, '_').trim() + FILE_EXT;
}

function download(text: string, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function saveProject(saveAs = false): Promise<void> {
  const st = useApp.getState();
  const p = stampSaved(st.project);
  const text = serializeProject(p);
  try {
    if (w.showSaveFilePicker) {
      if (saveAs || !currentHandle) currentHandle = await w.showSaveFilePicker({ suggestedName: safeName(p), types });
      const wr = await currentHandle.createWritable();
      await wr.write(text);
      await wr.close();
      st.markSaved(p, currentHandle.name);
    } else {
      download(text, safeName(p));
      st.markSaved(p, safeName(p));
    }
    st.message('success', `บันทึกโปรเจคแล้ว (version ${p.meta.projectVersion})`);
    clearAutosave();
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
    st.message('error', 'บันทึกไม่สำเร็จ: ' + (e as Error).message);
  }
}

/** Export always downloads a copy and does not change the current file. */
export function exportProject() {
  const p = useApp.getState().project;
  download(serializeProject(p), safeName(p));
  useApp.getState().message('info', 'ส่งออกไฟล์ JSON แล้ว');
}

async function pickFile(): Promise<File | null> {
  if (w.showOpenFilePicker) {
    try {
      const [h] = await w.showOpenFilePicker({ types, multiple: false });
      return await h.getFile();
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      throw e;
    }
  }
  return new Promise(resolve => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = () => resolve(inp.files?.[0] ?? null);
    inp.click();
  });
}

export function confirmDiscard(): boolean {
  return !useApp.getState().dirty || window.confirm('มีการแก้ไขที่ยังไม่ได้บันทึก ต้องการทิ้งการแก้ไขหรือไม่?');
}

export function loadFromText(text: string, fileName: string | null) {
  const st = useApp.getState();
  try {
    const p = parseProject(text);
    st.load(p, fileName, `เปิดโปรเจค "${p.meta.name}"`);
  } catch (e) {
    if (e instanceof ProjectFileError) {
      st.message('error', e.message);
      e.issues.slice(0, 10).forEach(i => st.message('error', '  ' + i));
    } else st.message('error', 'เปิดไฟล์ไม่สำเร็จ: ' + (e as Error).message);
  }
}

export async function openProject() {
  if (!confirmDiscard()) return;
  const f = await pickFile();
  if (!f) return;
  currentHandle = null;
  loadFromText(await f.text(), f.name);
}

/** Import: a CIVILVERSE file (as a copy) or a legacy "3D Frame" model JSON. */
export async function importProject() {
  if (!confirmDiscard()) return;
  const f = await pickFile();
  if (!f) return;
  const st = useApp.getState();
  const text = await f.text();
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return st.message('error', 'ไฟล์ไม่ใช่ JSON'); }
  if (isLegacyModel(raw)) {
    try {
      const { project, report } = importLegacyModel(raw, f.name.replace(/\.json$/i, ''));
      currentHandle = null;
      st.load(project, null, `นำเข้าโมเดล 3D Frame เดิม: จุดต่อ ${report.nodes}, เสา ${report.columns}, คาน ${report.beams}, หน้าตัด ${report.sections}`);
      useApp.setState({ dirty: true });
      report.skipped.forEach(s => st.message('warning', 'ข้าม: ' + s));
    } catch (e) {
      st.message('error', 'นำเข้าไม่สำเร็จ: ' + (e as Error).message);
    }
    return;
  }
  currentHandle = null;
  loadFromText(text, null);
  useApp.setState({ dirty: true });
}

export function forgetFileHandle() { currentHandle = null; }

// ---------- autosave ----------
export function writeAutosave() {
  const st = useApp.getState();
  if (!st.dirty) return;
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ at: new Date().toISOString(), fileName: st.fileName, text: serializeProject(st.project) }));
  } catch { /* quota or privacy mode */ }
}
export function readAutosave(): { at: string; fileName: string | null; text: string } | null {
  try { const r = localStorage.getItem(AUTOSAVE_KEY); return r ? JSON.parse(r) : null; } catch { return null; }
}
export function clearAutosave() { try { localStorage.removeItem(AUTOSAVE_KEY); } catch { /* ignore */ } }
