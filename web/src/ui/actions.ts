/**
 * Central action registry shared by the main menu, ribbon and keyboard shortcuts.
 * Actions that are not implemented yet are flagged `comingSoon` and are rendered
 * disabled — they never pretend to work.
 */
import { buildDemoProject } from '../core/demo/demoModel';
import { deleteMembers } from '../core/model/members';
import { deleteNodes, mergeDuplicateNodes } from '../core/model/nodes';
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
  if (!mids.length && !nids.length) return st.message('info', 'เลือกจุดต่อหรือชิ้นส่วนก่อนลบ');
  const p = st.project;
  const affected = p.members.filter(m => !mids.includes(m.id) && (nids.includes(m.startNode) || nids.includes(m.endNode)));
  if (affected.length && !window.confirm(`จุดต่อที่เลือกมีชิ้นส่วนเชื่อมอยู่อีก ${affected.length} ชิ้น (${affected.slice(0, 8).map(m => m.id).join(', ')}${affected.length > 8 ? ' …' : ''})\nลบชิ้นส่วนเหล่านั้นด้วยหรือไม่?`)) return;
  if (st.apply(`ลบ ${mids.length + nids.length} รายการ`, q => deleteNodes(deleteMembers(q, mids), nids, true))) {
    st.message('success', `ลบชิ้นส่วน ${mids.length + affected.length} ชิ้น, จุดต่อ ${nids.length} จุด`);
    st.select([]);
  }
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
    run: () => { if (confirmDiscard()) { forgetFileHandle(); clearAutosave(); S().load(buildDemoProject(), null, 'เปิดโมเดลตัวอย่าง: DEMONSTRATION MODEL — NOT FOR CONSTRUCTION'); } },
  },
  projectInfo: { id: 'projectInfo', label: 'Project Information', icon: 'ℹ', run: () => S().select([{ kind: 'project', id: 'meta' }]) },
  units: { id: 'units', label: 'Units & Tolerance', icon: '⚖', run: () => S().openDialog('units') },

  undo: { id: 'undo', label: 'Undo', icon: '↶', shortcut: 'Ctrl+Z', run: () => S().undo() },
  redo: { id: 'redo', label: 'Redo', icon: '↷', shortcut: 'Ctrl+Y', run: () => S().redo() },
  select: { id: 'select', label: 'Select', icon: '⬚', shortcut: 'Esc', run: () => S().setTool('select'), isActive: () => S().tool === 'select' },
  move: { id: 'move', label: 'Move', icon: '✥', run: () => S().openDialog('move') },
  copy: { id: 'copy', label: 'Copy', icon: '⧉', run: () => S().openDialog('copy') },
  delete: { id: 'delete', label: 'Delete', icon: '✕', shortcut: 'Del', run: deleteSelection },
  merge: {
    id: 'merge', label: 'Merge Duplicate Nodes', icon: '⊕',
    run: () => {
      const st = S();
      let rep: ReturnType<typeof mergeDuplicateNodes>['report'] | null = null;
      st.apply('รวมจุดต่อซ้ำ', p => { const r = mergeDuplicateNodes(p); rep = r.report; return r.project; });
      const r = rep as ReturnType<typeof mergeDuplicateNodes>['report'] | null;
      if (!r || !r.merged.length) return st.message('info', `ไม่พบจุดต่อซ้ำ (tolerance ${st.project.settings.mergeTolerance} mm)`);
      st.message('success', `รวมจุดต่อ ${r.merged.reduce((a, g) => a + g.removed.length, 0)} จุด` + (r.removedMembers.length ? `, ลบชิ้นส่วนที่ยาวศูนย์/ซ้ำ ${r.removedMembers.join(', ')}` : ''));
      for (const c of r.typeConflicts) st.message('warning', `${c.removed} ซ้อนกับ ${c.kept} (คนละประเภท) — เก็บ ${c.kept} ไว้ ตรวจสอบว่าถูกต้อง`);
    },
  },

  grid: { id: 'grid', label: 'Grid', icon: '#', run: () => S().openDialog('grid') },
  story: { id: 'story', label: 'Story', icon: '☰', run: () => S().openDialog('story') },
  node: { id: 'node', label: 'Node', icon: '•', run: () => S().setTool('node'), isActive: () => S().tool === 'node' },
  nodeDialog: { id: 'nodeDialog', label: 'Node by Coordinates', icon: '⌖', run: () => S().openDialog('node') },
  column: { id: 'column', label: 'Column', icon: '▮', run: () => S().setTool('column'), isActive: () => S().tool === 'column' },
  beam: { id: 'beam', label: 'Beam', icon: '▬', run: () => S().setTool('beam'), isActive: () => S().tool === 'beam' },
  memberDialog: { id: 'memberDialog', label: 'Column / Beam by Coordinates', icon: '⌗', run: () => S().openDialog('member') },
  slab: { id: 'slab', label: 'Slab', icon: '▭', comingSoon: true },
  wall: { id: 'wall', label: 'Wall', icon: '▯', comingSoon: true },
  foundation: { id: 'foundation', label: 'Foundation', icon: '▃', comingSoon: true },
  material: { id: 'material', label: 'Material', icon: '◈', run: () => S().openDialog('material') },
  section: { id: 'section', label: 'Section', icon: '◫', run: () => S().openDialog('section') },

  view3d: { id: 'view3d', label: '3D View', icon: '⬡', run: () => { S().setView({ projection: 'perspective' }); S().requestCamera('iso'); } },
  viewTop: { id: 'viewTop', label: 'Top View', icon: '⊤', run: () => S().requestCamera('top') },
  viewFront: { id: 'viewFront', label: 'Front View', icon: '⊏', run: () => S().requestCamera('front') },
  viewSide: { id: 'viewSide', label: 'Side View', icon: '⊐', run: () => S().requestCamera('side') },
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
  { label: 'Edit', items: ['undo', 'redo', '-', 'select', 'move', 'copy', 'delete', '-', 'merge'] },
  { label: 'View', items: ['view3d', 'viewTop', 'viewFront', 'viewSide', 'viewIso', '-', 'fit'] },
  { label: 'Model', items: ['grid', 'story', 'node', 'nodeDialog', '-', 'column', 'beam', 'memberDialog', '-', 'slab', 'wall', 'foundation'] },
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
  { group: 'GEOMETRY', items: ['grid', 'story', 'node'] },
  { group: 'STRUCTURAL', items: ['column', 'beam', 'slab', 'wall', 'foundation'] },
  { group: 'LIBRARY', items: ['material', 'section'] },
  { group: 'MODIFY', items: ['select', 'move', 'copy', 'delete', 'undo', 'redo'] },
  { group: 'VIEW', items: ['view3d', 'viewTop', 'viewFront', 'viewSide', 'viewIso', 'fit'] },
];

export function runAction(id: string) {
  const a = ACTIONS[id];
  if (!a || a.comingSoon || !a.run) {
    S().message('info', `${a?.label ?? id}: Coming Soon — ยังไม่ได้พัฒนาใน Package 01`);
    return;
  }
  a.run();
}
