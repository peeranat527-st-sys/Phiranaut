/**
 * Application store (Zustand). The `project` object is the single source of truth
 * for engineering data; every edit goes through `apply()` so that the model,
 * geometry, panels, explorer, validation and undo history update together.
 */
import { create } from 'zustand';
import { buildDemoProject } from '../core/demo/demoModel';
import { createProject, type NewProjectInput } from '../core/model/project';
import type { Project, ViewSettings } from '../core/model/schema';
import { validateProject, type ValidationIssue } from '../core/validation/validate';
import { pushHistory, redo, undo, type HistoryState } from './history';

export type Tool = 'select' | 'node' | 'column' | 'beam';
export type SelKind = 'node' | 'member' | 'grid' | 'story' | 'material' | 'section' | 'project';
export interface SelRef { kind: SelKind; id: string }
export type LogLevel = 'info' | 'success' | 'warning' | 'error';
export interface LogEntry { t: number; level: LogLevel; text: string }
export type CameraView = 'iso' | 'top' | 'front' | 'side' | 'fit';

export interface AppState {
  project: Project;
  history: HistoryState;
  dirty: boolean;
  fileName: string | null;
  selection: SelRef[];
  hover: SelRef | null;
  tool: Tool;
  pendingNode: string | null; // first click of a beam / two-node column
  defaults: { columnSection: string | null; beamSection: string | null };
  cursor: { x: number; y: number; z: number } | null; // engineering mm
  issues: ValidationIssue[];
  log: LogEntry[];
  cameraRequest: { view: CameraView; n: number };
  dialog: string | null;

  apply: (label: string, fn: (p: Project) => Project) => boolean;
  setView: (patch: Partial<ViewSettings>) => void;
  undo: () => void;
  redo: () => void;
  load: (p: Project, fileName: string | null, label: string) => void;
  newProject: (input: NewProjectInput) => void;
  markSaved: (p: Project, fileName: string | null) => void;
  select: (refs: SelRef[], additive?: boolean) => void;
  setHover: (r: SelRef | null) => void;
  setTool: (t: Tool) => void;
  setPending: (id: string | null) => void;
  setDefaults: (d: Partial<AppState['defaults']>) => void;
  setCursor: (c: AppState['cursor']) => void;
  message: (level: LogLevel, text: string) => void;
  requestCamera: (v: CameraView) => void;
  openDialog: (d: string | null) => void;
}

function pickDefaults(p: Project) {
  const rc = p.sections.filter(s => s.shape === 'rect' || s.shape === 'circle');
  const col = rc.find(s => /^C|col/i.test(s.name)) ?? rc[0];
  const beam = rc.find(s => /^B|beam/i.test(s.name)) ?? rc[0];
  return { columnSection: col?.id ?? null, beamSection: beam?.id ?? null };
}

const initial = buildDemoProject();

export const useApp = create<AppState>((set, get) => ({
  project: initial,
  history: { past: [], future: [] },
  dirty: false,
  fileName: null,
  selection: [],
  hover: null,
  tool: 'select',
  pendingNode: null,
  defaults: pickDefaults(initial),
  cursor: null,
  issues: validateProject(initial),
  log: [{ t: Date.now(), level: 'warning', text: 'เปิดโมเดลตัวอย่าง: DEMONSTRATION MODEL — NOT FOR CONSTRUCTION' }],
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
    const alive = new Set([...after.nodes.map(n => 'node:' + n.id), ...after.members.map(m => 'member:' + m.id), ...after.materials.map(m => 'material:' + m.id), ...after.sections.map(s => 'section:' + s.id), ...after.stories.map(s => 'story:' + s.id), ...[...after.grids.x, ...after.grids.y].map(g => 'grid:' + g.id), 'project:meta']);
    set({
      project: after,
      history: pushHistory(get().history, before, label),
      dirty: true,
      issues: validateProject(after),
      selection: get().selection.filter(r => alive.has(`${r.kind}:${r.id}`)),
    });
    return true;
  },

  // view settings are part of the file but are not undoable edits
  setView: patch => set(s => ({ project: { ...s.project, view: { ...s.project.view, ...patch } }, dirty: true })),

  undo: () => {
    const r = undo(get().history, get().project);
    if (!r) return get().message('info', 'ไม่มีขั้นตอนให้ย้อนกลับ');
    set({ project: r.project, history: r.history, dirty: true, issues: validateProject(r.project), pendingNode: null });
    get().message('info', `ย้อนกลับ: ${r.label}`);
  },
  redo: () => {
    const r = redo(get().history, get().project);
    if (!r) return get().message('info', 'ไม่มีขั้นตอนให้ทำซ้ำ');
    set({ project: r.project, history: r.history, dirty: true, issues: validateProject(r.project), pendingNode: null });
    get().message('info', `ทำซ้ำ: ${r.label}`);
  },

  load: (p, fileName, label) => {
    set({ project: p, fileName, history: { past: [], future: [] }, dirty: false, selection: [], pendingNode: null, issues: validateProject(p), defaults: pickDefaults(p) });
    get().message('success', label);
    get().requestCamera('fit');
  },
  newProject: input => {
    const p = createProject(input);
    get().load(p, null, `สร้างโปรเจคใหม่ "${p.meta.name}"`);
    set({ dirty: true });
  },
  markSaved: (p, fileName) => set({ project: p, fileName, dirty: false }),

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
  setTool: t => set({ tool: t, pendingNode: null }),
  setPending: id => set({ pendingNode: id }),
  setDefaults: d => set(s => ({ defaults: { ...s.defaults, ...d } })),
  setCursor: c => set({ cursor: c }),
  message: (level, text) => set(s => ({ log: [...s.log.slice(-199), { t: Date.now(), level, text }] })),
  requestCamera: v => set(s => ({ cameraRequest: { view: v, n: s.cameraRequest.n + 1 } })),
  openDialog: d => set({ dialog: d }),
}));
