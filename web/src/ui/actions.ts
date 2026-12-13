/**
 * Central action registry shared by the main menu, ribbon and keyboard shortcuts.
 * Actions that are not implemented yet are flagged `comingSoon` and are rendered
 * disabled — they never pretend to work.
 */
import { deleteFootings } from '../core/model/foundations';
import { deleteSlabs } from '../core/model/slabs';
import { buildDemoProject } from '../core/demo/demoModel';
import { deleteMembers } from '../core/model/members';
import { selectSimilar, type SimilarScope } from '../core/model/modeling';
import { deleteNodes } from '../core/model/nodes';
import { clearAutosave, confirmDiscard, exportProject, forgetFileHandle, importProject, openProject, saveProject } from '../io/fileio';
import { useApp } from '../store/store';

export interface Action {
  id: string;
  label: string;
  icon?: string;
  shortcut?: string;
  comingSoon?: boolean;
  run?: () => void;
  isActive?: () => boolean;
}

const S = () => useApp.getState();

export function deleteSelection() {
  const st = S();
  const mids = st.selection.filter(r => r.kind === 'member').map(r => r.id);
  const nids = st.selection.filter(r => r.kind === 'node').map(r => r.id);
  // Package 01.6: footings (with their piles) and single piles · 01.7: slabs (with their openings)
  const fids = st.selection.filter(r => r.kind === 'footing').map(r => r.id);
  const pids = st.selection.filter(r => r.kind === 'pile').map(r => r.id);
  const sids = st.selection.filter(r => r.kind === 'slab').map(r => r.id);
  if (!mids.length && !nids.length && !fids.length && !pids.length && !sids.length) return st.message('info', 'เลือกจุดต่อ ชิ้นส่วน ฐานราก เสาเข็ม หรือพื้นก่อนลบ');
  const p = st.project;
  const affected = p.members.filter(m => !mids.includes(m.id) && (nids.includes(m.startNode) || nids.includes(m.endNode)));
  if (affected.length && !window.confirm(`จุดต่อที่เลือกมีชิ้นส่วนเชื่อมอยู่อีก ${affected.length} ชิ้น (${affected.slice(0, 8).map(m => m.id).join(', ')}${affected.length > 8 ? ' …' : ''})\nลบชิ้นส่วนเหล่านั้นด้วยหรือไม่?`)) return;
  // PR #10 review: one transaction for every selected kind (a slab selected with a beam is deleted too)
  const ok = st.apply(`ลบ ${st.selection.length} รายการ`, q => {
    let r = mids.length || nids.length ? deleteNodes(deleteMembers(q, mids), nids, true) : q;
    if (fids.length) r = deleteFootings(r, fids);
    if (pids.length) r = { ...r, piles: r.piles.filter(x => !pids.includes(x.id)) };
    if (sids.length) r = deleteSlabs(r, sids);
    return r;
  });
  if (ok) {
    const parts = [
      mids.length || nids.length ? `ชิ้นส่วน ${mids.length + affected.length} ชิ้น, จุดต่อ ${nids.length} จุด` : '',
      fids.length ? `ฐานราก ${fids.length} ตัว (รวมเสาเข็มของฐานราก)` : '', pids.length ? `เสาเข็ม ${pids.length} ต้น` : '', sids.length ? `พื้น ${sids.length} แผ่น (รวมช่องเปิด)` : '',
    ].filter(Boolean);
    st.message('success', `ลบ${parts.join(', ')}`);
    st.select([]);
  }
}

/** Revit "Select All Instances": every member with the same type + section as the selection. */
export function selectSimilarFromSelection(scope: SimilarScope) {
  const st = S();
  const mids = st.selection.filter(r => r.kind === 'member').map(r => r.id);
  if (!mids.length) return st.message('info', 'เลือกเสาหรือคานก่อน แล้วจึงเลือกชิ้นที่เหมือนกัน');
  const ids = selectSimilar(st.project, mids, scope);
  st.select(ids.map(id => ({ kind: 'member', id })));
  st.message('info', `เลือก ${ids.length} ชิ้นที่ชนิดและหน้าตัดเดียวกัน${scope === 'story' ? ' บนชั้นเดียวกัน' : ' ทั้งโครงการ'}`);
}

export const ACTIONS: Record<string, Action> = {
  new: { id: 'new', label: 'New Project', icon: '🗋', shortcut: 'Ctrl+N', run: () => { if (confirmDiscard()) S().openDialog('new'); } },
  open: { id: 'open', label: 'Open Project', icon: '📂', shortcut: 'Ctrl+O', run: () => void openProject() },
  save: { id: 'save', label: 'Save', icon: '💾', shortcut: 'Ctrl+S', run: () => void saveProject(false) },
  saveAs: { id: 'saveAs', label: 'Save As', icon: '💾', shortcut: 'Ctrl+Shift+S', run: () => void saveProject(true) },
  import: { id: 'import', label: 'Import Project / 3D Frame JSON', icon: '⇪', run: () => void importProject() },
  export: { id: 'export', label: 'Export Project (JSON)', icon: '⇩', run: () => exportProject() },
  demo: {
    id: 'demo', label: 'Open Demonstration Model', icon: '▦',
    run: () => { if (confirmDiscard()) { forgetFileHandle(); clearAutosave(); S().load(buildDemoProject(), null, 'เปิดโมเดลตัวอย่าง: DEMONSTRATION MODEL — NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED', 'builtin-demo'); } },
  },
  projectInfo: { id: 'projectInfo', label: 'Project Information', icon: 'ℹ', run: () => S().select([{ kind: 'project', id: 'meta' }]) },
  units: { id: 'units', label: 'Units & Tolerance', icon: '⚖', run: () => S().openDialog('units') },

  undo: { id: 'undo', label: 'Undo', icon: '↶', shortcut: 'Ctrl+Z', run: () => S().undo() },
  redo: { id: 'redo', label: 'Redo', icon: '↷', shortcut: 'Ctrl+Y', run: () => S().redo() },
  select: { id: 'select', label: 'Select', icon: '⬚', shortcut: 'Esc', run: () => S().setTool('select'), isActive: () => S().tool === 'select' },
  move: { id: 'move', label: 'Move', icon: '✥', run: () => S().openDialog('move') },
  copy: { id: 'copy', label: 'Copy', icon: '⧉', run: () => S().openDialog('copy') },
  delete: { id: 'delete', label: 'Delete', icon: '✕', shortcut: 'Del', run: deleteSelection },
  // Package 01.4 (studied from Revit: Paste Aligned to Selected Levels / Select All Instances / Schedules)
  copyStories: { id: 'copyStories', label: 'Copy to Stories', icon: '⇈', run: () => S().openDialog('copyStories') },
  selectSimilar: { id: 'selectSimilar', label: 'Select All Instances', icon: '⧈', run: () => selectSimilarFromSelection('project') },
  schedule: { id: 'schedule', label: 'Member Schedule', icon: '▤', run: () => S().openDialog('schedule') },
  merge: {
    id: 'merge', label: 'Merge Duplicate Nodes', icon: '⊕',
    // Package 01.2 (C03): always through the merge preview (conflicts are chosen there)
    run: () => S().openDialog('merge'),
  },

  grid: { id: 'grid', label: 'Grid', icon: '#', run: () => S().openDialog('grid') },
  story: { id: 'story', label: 'Story', icon: '☰', run: () => S().openDialog('story') },
  node: { id: 'node', label: 'Node', icon: '•', run: () => S().setTool('node'), isActive: () => S().tool === 'node' },
  // Package 01.10: AutoCAD-like grid drawing (two clicks, ortho) on the active story
  drawGrid: {
    id: 'drawGrid', label: 'Draw Grid', icon: '╋', shortcut: 'G',
    run: () => { S().setTool('grid'); S().message('info', 'Draw Grid: คลิกจุดแรก แล้วคลิกจุดที่สองเพื่อกำหนดแนว (ล็อกแนวฉาก) · Esc ยกเลิก · พิมพ์ grid x 2.5 / offset B 1.5 ได้'); },
    isActive: () => S().tool === 'grid',
  },
  nodeDialog: { id: 'nodeDialog', label: 'Node by Coordinates', icon: '⌖', run: () => S().openDialog('node') },
  column: { id: 'column', label: 'Column', icon: '▮', run: () => S().setTool('column'), isActive: () => S().tool === 'column' },
  beam: { id: 'beam', label: 'Beam', icon: '▬', run: () => S().setTool('beam'), isActive: () => S().tool === 'beam' },
  memberDialog: { id: 'memberDialog', label: 'Column / Beam by Coordinates', icon: '⌗', run: () => S().openDialog('member') },
  // Package 01.7
  slab: { id: 'slab', label: 'Slab', icon: '▭', run: () => S().openDialog('slab') },
  wall: { id: 'wall', label: 'Wall', icon: '▯', comingSoon: true },
  // Package 01.6
  roofTruss: { id: 'roofTruss', label: 'Roof Truss', icon: '△', run: () => S().openDialog('roofTruss') },
  rafterRoof: { id: 'rafterRoof', label: 'Steel Roof', icon: '⋀', run: () => S().openDialog('rafterRoof') },
  foundation: { id: 'foundation', label: 'Foundation', icon: '▃', run: () => S().openDialog('foundation') },
  asBuilt: { id: 'asBuilt', label: 'Pile As-built', icon: '⌖', run: () => S().openDialog('asBuilt') },
  material: { id: 'material', label: 'Material', icon: '◈', run: () => S().openDialog('material') },
  section: { id: 'section', label: 'Section', icon: '◫', run: () => S().openDialog('section') },

  view3d: { id: 'view3d', label: '3D View', icon: '⬡', run: () => { S().setView({ projection: 'perspective' }); S().requestCamera('iso'); } },
  viewTop: { id: 'viewTop', label: 'Top View', icon: '⊤', run: () => S().requestCamera('top') },
  viewFront: { id: 'viewFront', label: 'Front View', icon: '⊏', run: () => S().requestCamera('front') },
  viewSide: { id: 'viewSide', label: 'Side View', icon: '⊐', run: () => S().requestCamera('side') },
  plan2d: { id: 'plan2d', label: 'Plan View (2D)', icon: '▦', run: () => S().setView2d(S().view2d?.kind === 'plan' ? null : { kind: 'plan' }), isActive: () => S().view2d?.kind === 'plan' },
  elev2d: {
    id: 'elev2d', label: 'Elevation View (2D)', icon: '▥', isActive: () => S().view2d?.kind === 'elevation',
    run: () => {
      if (S().view2d?.kind === 'elevation') return S().setView2d(null);
      const g = S().project.grids.x[0] ?? S().project.grids.y[0];
      if (!g) return S().message('info', 'ยังไม่มีเส้นกริด');
      S().setView2d({ kind: 'elevation', axis: S().project.grids.x[0] ? 'x' : 'y', gridId: g.id });
    },
  },
  viewIso: { id: 'viewIso', label: 'Isometric View', icon: '◇', run: () => { S().setView({ projection: 'orthographic' }); S().requestCamera('iso'); } },
  fit: { id: 'fit', label: 'Fit to View', icon: '⤢', shortcut: 'F', run: () => S().requestCamera('fit') },
  validate: { id: 'validate', label: 'Validation Results', icon: '✔', run: () => S().openDialog('validation') },

  about: { id: 'about', label: 'About CIVILVERSE PRO', icon: '?', run: () => S().openDialog('about') },
  // future modules — disabled
  loads: { id: 'loads', label: 'Loads & Boundary Conditions', comingSoon: true },
  analyze: { id: 'analyze', label: 'Run Analysis', comingSoon: true },
  design: { id: 'design', label: 'RC Design', comingSoon: true },
  drawing: { id: 'drawing', label: 'Construction Drawings', comingSoon: true },
  quantity: { id: 'quantity', label: 'Quantity Takeoff', comingSoon: true },
  boq: { id: 'boq', label: 'Cost Estimation & BOQ', comingSoon: true },
  options: { id: 'options', label: 'Options', comingSoon: true },
  docs: { id: 'docs', label: 'User Guide (MODELING_GUIDE.md)', comingSoon: true },
};

export const MENUS: { label: string; items: (string | '-')[] }[] = [
  { label: 'File', items: ['new', 'open', 'save', 'saveAs', '-', 'import', 'export', '-', 'demo', '-', 'projectInfo', 'units'] },
  { label: 'Edit', items: ['undo', 'redo', '-', 'select', 'selectSimilar', '-', 'move', 'copy', 'copyStories', 'delete', '-', 'merge'] },
  { label: 'View', items: ['view3d', 'viewTop', 'viewFront', 'viewSide', 'viewIso', '-', 'fit', '-', 'plan2d', 'elev2d', '-', 'schedule'] },
  { label: 'Model', items: ['grid', 'drawGrid', 'story', 'node', 'nodeDialog', '-', 'column', 'beam', 'memberDialog', '-', 'slab', 'roofTruss', 'rafterRoof', 'wall', 'foundation', 'asBuilt'] },
  { label: 'Assign', items: ['material', 'section', '-', 'loads'] },
  { label: 'Analyze', items: ['validate', '-', 'analyze'] },
  { label: 'Design', items: ['design'] },
  { label: 'Drawing', items: ['drawing'] },
  { label: 'Quantity', items: ['quantity', 'boq'] },
  { label: 'Tools', items: ['units', 'merge', '-', 'options'] },
  { label: 'Help', items: ['docs', 'about'] },
];

export const RIBBON: { group: string; items: string[] }[] = [
  { group: 'PROJECT', items: ['new', 'open', 'save', 'saveAs'] },
  { group: 'GEOMETRY', items: ['grid', 'drawGrid', 'story', 'node'] },
  { group: 'STRUCTURAL', items: ['column', 'beam', 'slab', 'roofTruss', 'rafterRoof', 'wall', 'foundation', 'asBuilt'] },
  { group: 'LIBRARY', items: ['material', 'section'] },
  { group: 'MODIFY', items: ['select', 'selectSimilar', 'move', 'copy', 'copyStories', 'delete', 'undo', 'redo'] },
  { group: 'VIEW', items: ['view3d', 'viewTop', 'viewFront', 'viewSide', 'viewIso', 'fit', 'plan2d', 'elev2d', 'schedule'] },
];

export function runAction(id: string) {
  const a = ACTIONS[id];
  if (!a || a.comingSoon || !a.run) {
    S().message('info', `${a?.label ?? id}: Coming Soon — ยังไม่ได้พัฒนาใน Package 01`);
    return;
  }
  a.run();
}
