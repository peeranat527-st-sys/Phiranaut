/**
 * Application store (Zustand). The `project` object is the single source of truth
 * for engineering data; every edit goes through `apply()` so that the model,
 * geometry, panels, explorer, validation and undo history update together.
 */
import { create } from 'zustand';
import { buildDemoProject } from '../core/demo/demoModel';
import type { ProjectOrigin } from '../core/model/disclaimer';
import { assertMemberIntegrity, geometryChangedMembers, IntegrityError } from '../core/model/integrity';
import { createProject, type NewProjectInput } from '../core/model/project';
import type { Project, ViewSettings } from '../core/model/schema';
import { validateProject, type ValidationIssue } from '../core/validation/validate';
import { pushHistory, redo, undo, type HistoryState } from './history';

export type Tool = 'select' | 'node' | 'column' | 'beam' | 'grid';
export type SelKind = 'node' | 'member' | 'grid' | 'story' | 'material' | 'section' | 'project' | 'footing' | 'pile' | 'slab';
export interface SelRef { kind: SelKind; id: string }
export type LogLevel = 'info' | 'success' | 'warning' | 'error';
export interface LogEntry { t: number; level: LogLevel; text: string }
export type CameraView = 'iso' | 'top' | 'front' | 'side' | 'fit';

/** Package 01.9c: 2D view beside the 3D view (UI state only, not saved). Plan = the active story. */
export type View2DState = { kind: 'plan' } | { kind: 'elevation'; axis: 'x' | 'y'; gridId: string } | null;

export interface AppState {
  project: Project;
  history: HistoryState;
  /**
   * Identity of the open document. A new id is made by every load / new project,
   * so file operations started for one project can tell that another project is
   * open now and must not touch it (Package 01.2, C04).
   */
  sessionId: string;
  /** engineering content changed since the last save / open */
  dirty: boolean;
  /**
   * View settings (camera-independent display options stored in the file) changed
   * since the last save. Counted separately from `dirty` (Founder decision M06):
   * a view change alone does not mark the model as modified, Save stores the view
   * and clears this flag, undo/redo never change the view.
   */
  viewDirty: boolean;
  /** content identity of the last saved/loaded state (null = never saved) */
  savedContent: unknown[] | null;
  fileName: string | null;
  /** how this session's project got here (review M02-FINAL-m02) — session state, not saved in the file */
  origin: ProjectOrigin;
  selection: SelRef[];
  hover: SelRef | null;
  tool: Tool;
  pendingNode: string | null; // first click of a beam / two-node column
  /** Package 01.10: first point of the Draw Grid tool (engineering mm), null = waiting for the first click */
  gridDraft: { x: number; y: number; z: number } | null;
  /** Package 01.10: story range given to lines drawn with the mouse — every story, or the active story only */
  gridDrawRange: 'all' | 'active';
  defaults: { columnSection: string | null; beamSection: string | null };
  cursor: { x: number; y: number; z: number } | null; // engineering mm
  issues: ValidationIssue[];
  log: LogEntry[];
  cameraRequest: { view: CameraView; n: number };
  dialog: string | null;
  view2d: View2DState;

  apply: (label: string, fn: (p: Project) => Project) => boolean;
  setView: (patch: Partial<ViewSettings>) => void;
  setView2d: (v: View2DState) => void;
  undo: () => void;
  redo: () => void;
  /** origin defaults to 'opened': only an explicit 'builtin-demo' shows DEMONSTRATION MODEL */
  load: (p: Project, fileName: string | null, label: string, origin?: ProjectOrigin) => void;
  newProject: (input: NewProjectInput) => void;
  /**
   * Record a completed save. `snapshot` is the project object that was serialised,
   * `stamped` the same with the new save stamp. Returns true when nothing changed
   * meanwhile (project is now clean); false when edits made during the save were kept.
   */
  markSaved: (snapshot: Project, stamped: Project, fileName: string | null, sessionId?: string) => boolean;
  select: (refs: SelRef[], additive?: boolean) => void;
  setHover: (r: SelRef | null) => void;
  setTool: (t: Tool) => void;
  setPending: (id: string | null) => void;
  setGridDraft: (d: AppState['gridDraft']) => void;
  setGridDrawRange: (r: AppState['gridDrawRange']) => void;
  setDefaults: (d: Partial<AppState['defaults']>) => void;
  setCursor: (c: AppState['cursor']) => void;
  message: (level: LogLevel, text: string) => void;
  requestCamera: (v: CameraView) => void;
  openDialog: (d: string | null) => void;
}

/**
 * Identity key of the engineering content (everything except view settings and the
 * save stamp). Used to tell whether undo/redo returned to the saved state. Arrays and
 * objects are compared by reference thanks to immutable updates.
 */
type ContentKey = unknown[];
function contentKey(p: Project): ContentKey {
  const { modifiedAt: _m, projectVersion: _v, ...meta } = p.meta;
  // PR #10 review: footings and piles (01.6) and slabs (01.7) are content too
  return [p.settings, p.grids, p.stories, p.nodes, p.materials, p.sections, p.members, p.footings, p.piles, p.slabs, p.future, JSON.stringify(meta)];
}
const sameContent = (a: ContentKey | null, b: ContentKey) => !!a && a.length === b.length && a.every((v, i) => v === b[i]);

/** Selection / hover / pending node / active story / issues that are consistent with `p`. */
function consistent(s: AppState, p: Project): Partial<AppState> {
  const alive = new Set([
    ...p.nodes.map(n => 'node:' + n.id), ...p.members.map(m => 'member:' + m.id), ...p.materials.map(m => 'material:' + m.id),
    ...p.sections.map(q => 'section:' + q.id), ...p.stories.map(q => 'story:' + q.id), ...[...p.grids.x, ...p.grids.y].map(g => 'grid:' + g.id), 'project:meta',
    ...p.footings.map(f => 'footing:' + f.id), ...p.piles.map(q => 'pile:' + q.id), ...p.slabs.map(s => 'slab:' + s.id),
  ]);
  const ok = (r: SelRef | null) => !!r && alive.has(`${r.kind}:${r.id}`);
  const active = p.view.activeStoryId;
  const project = active && !p.stories.some(q => q.id === active) ? { ...p, view: { ...p.view, activeStoryId: null } } : p;
  return {
    project,
    issues: validateProject(project),
    selection: s.selection.filter(ok),
    hover: ok(s.hover) ? s.hover : null,
    pendingNode: s.pendingNode && p.nodes.some(n => n.id === s.pendingNode) ? s.pendingNode : null,
  };
}

/**
 * Undo / redo. History snapshots hold engineering content only in effect:
 * the current view settings and the latest save stamp (projectVersion,
 * modifiedAt) are carried over, so undo never reverts the camera/display or
 * rolls back the file version.
 */
function step(get: () => AppState, set: (s: Partial<AppState>) => void, dir: 'undo' | 'redo') {
  const s = get();
  const r = (dir === 'undo' ? undo : redo)(s.history, s.project);
  if (!r) return s.message('info', dir === 'undo' ? 'ไม่มีขั้นตอนให้ย้อนกลับ' : 'ไม่มีขั้นตอนให้ทำซ้ำ');
  const cur = s.project;
  const sameStamp = r.project.meta.projectVersion === cur.meta.projectVersion && r.project.meta.modifiedAt === cur.meta.modifiedAt;
  const target: Project = sameStamp && r.project.view === cur.view ? r.project : {
    ...r.project,
    view: cur.view,
    meta: sameStamp ? r.project.meta : { ...r.project.meta, projectVersion: cur.meta.projectVersion, modifiedAt: cur.meta.modifiedAt },
  };
  const c = consistent(s, target);
  set({ ...c, history: r.history, dirty: !sameContent(s.savedContent, contentKey(c.project!)) });
  s.message('info', `${dir === 'undo' ? 'ย้อนกลับ' : 'ทำซ้ำ'}: ${r.label}`);
}

function pickDefaults(p: Project) {
  const rc = p.sections.filter(s => s.shape === 'rect' || s.shape === 'circle');
  const col = rc.find(s => /^C|col/i.test(s.name)) ?? rc[0];
  const beam = rc.find(s => /^B|beam/i.test(s.name)) ?? rc[0];
  return { columnSection: col?.id ?? null, beamSection: beam?.id ?? null };
}

let sessionCounter = 0;
function newSessionId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  return `S${++sessionCounter}-` + (c?.randomUUID ? c.randomUUID() : Math.random().toString(36).slice(2));
}

const initial = buildDemoProject();

export const useApp = create<AppState>((set, get) => ({
  project: initial,
  history: { past: [], future: [] },
  sessionId: newSessionId(),
  dirty: false,
  viewDirty: false,
  savedContent: contentKey(initial),
  fileName: null,
  origin: 'builtin-demo',
  selection: [],
  view2d: null,
  hover: null,
  tool: 'select',
  pendingNode: null,
  gridDraft: null,
  gridDrawRange: 'all',
  defaults: pickDefaults(initial),
  cursor: null,
  issues: validateProject(initial),
  log: [{ t: Date.now(), level: 'warning', text: 'เปิดโมเดลตัวอย่าง: DEMONSTRATION MODEL — NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED' }],
  cameraRequest: { view: 'fit', n: 0 },
  dialog: null,

  apply: (label, fn) => {
    const before = get().project;
    let after: Project;
    try {
      after = fn(before);
    } catch (e) {
      get().message('error', `${label}: ${(e as Error).message}`);
      return false;
    }
    if (after === before) return true;
    // Package 01.2 (C01): no geometry change is committed unless every member it
    // touches passes the member integrity validator
    try {
      const touched = geometryChangedMembers(before, after);
      if (touched.length) assertMemberIntegrity(after, touched);
    } catch (e) {
      const msg = e instanceof IntegrityError ? e.problems : [(e as Error).message];
      get().message('error', `${label}: ไม่บันทึกการแก้ไข — ตรวจความถูกต้องของชิ้นส่วนไม่ผ่าน`);
      msg.slice(0, 10).forEach(t => get().message('error', '  ' + t));
      return false;
    }
    set({
      ...consistent(get(), after),
      history: pushHistory(get().history, before, label),
      dirty: true,
    });
    return true;
  },

  // view settings are part of the file but are not undoable edits; they have their own flag (M06)
  setView2d: v => set({ view2d: v }),
  setView: patch => set(s => ({ project: { ...s.project, view: { ...s.project.view, ...patch } }, viewDirty: true })),

  undo: () => step(get, set, 'undo'),
  redo: () => step(get, set, 'redo'),

  load: (p, fileName, label, origin = 'opened') => {
    set({ project: p, fileName, origin, sessionId: newSessionId(), history: { past: [], future: [] }, dirty: false, viewDirty: false, savedContent: contentKey(p), selection: [], hover: null, pendingNode: null, gridDraft: null, issues: validateProject(p), defaults: pickDefaults(p) });
    get().message('success', label);
    get().requestCamera('fit');
  },
  newProject: input => {
    const p = createProject(input);
    get().load(p, null, `สร้างโปรเจคใหม่ "${p.meta.name}"`, 'new');
    set({ dirty: true, savedContent: null });
  },
  markSaved: (snapshot, stamped, fileName, sessionId) => {
    const s = get();
    if (sessionId !== undefined && sessionId !== s.sessionId) {
      // the save belonged to a project that is no longer open: never touch this one (C04)
      s.message('warning', `บันทึกไฟล์ ${fileName ?? ''} ของโปรเจคก่อนหน้าเสร็จแล้ว — โปรเจคที่เปิดอยู่ตอนนี้ไม่ถูกเปลี่ยน`);
      return false;
    }
    const cur = s.project;
    if (cur === snapshot) {
      set({ project: stamped, fileName, dirty: false, viewDirty: false, savedContent: contentKey(stamped) });
      return true;
    }
    // edits were made while the file was being written: keep them, take the saved meta, stay dirty
    const next = { ...cur, meta: { ...cur.meta, modifiedAt: stamped.meta.modifiedAt, projectVersion: stamped.meta.projectVersion } };
    const dirty = !sameContent(contentKey(stamped), contentKey(next));
    set({ project: next, fileName, dirty, viewDirty: cur.view !== snapshot.view, savedContent: contentKey(stamped) });
    return !dirty && cur.view === snapshot.view;
  },

  select: (refs, additive) => {
    if (!additive) return set({ selection: refs });
    const cur = get().selection;
    const out = [...cur];
    for (const r of refs) {
      const i = out.findIndex(q => q.kind === r.kind && q.id === r.id);
      if (i >= 0) out.splice(i, 1); else out.push(r);
    }
    set({ selection: out });
  },
  setHover: r => { const h = get().hover; if (h?.id !== r?.id || h?.kind !== r?.kind) set({ hover: r }); },
  setTool: t => set({ tool: t, pendingNode: null, gridDraft: null }),
  setPending: id => set({ pendingNode: id }),
  setGridDraft: d => set({ gridDraft: d }),
  setGridDrawRange: r => set({ gridDrawRange: r }),
  setDefaults: d => set(s => ({ defaults: { ...s.defaults, ...d } })),
  setCursor: c => set({ cursor: c }),
  message: (level, text) => set(s => ({ log: [...s.log.slice(-199), { t: Date.now(), level, text }] })),
  requestCamera: v => set(s => ({ cameraRequest: { view: v, n: s.cameraRequest.n + 1 } })),
  openDialog: d => set({ dialog: d }),
}));
