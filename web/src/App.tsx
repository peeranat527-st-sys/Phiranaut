import { lazy, Suspense, useEffect } from 'react';
import { clearAutosave, loadFromText, readAutosave, writeAutosave } from './io/fileio';
import { useApp } from './store/store';
import { runAction } from './ui/actions';
import { CommandPanel, MenuBar, Ribbon, StatusBar, TitleBar } from './ui/Chrome';
import Dialogs from './ui/Dialogs';
import Explorer from './ui/Explorer';
import Properties from './ui/Properties';
import View2DPanel from './ui/View2DPanel';

const Viewport = lazy(() => import('./render/Viewport'));

const AUTOSAVE_MS = 30_000;

export default function App() {
  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // review F2-O02: the target can be window/document (not an Element) — never assume closest() exists
      const t = e.target;
      if (t instanceof Element && t.closest('input, textarea, select')) return;
      const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
      const map: Record<string, string> = ctrl
        ? { z: e.shiftKey ? 'redo' : 'undo', y: 'redo', s: e.shiftKey ? 'saveAs' : 'save', o: 'open', n: 'new' }
        : { delete: 'delete', f: 'fit', g: 'drawGrid' };
      if (!ctrl && k === 'escape') {
        const s = useApp.getState();
        // Package 01.10 (AutoCAD-like): the first Esc drops the first point of Draw Grid, the next one leaves the tool
        if (s.tool === 'grid' && s.gridDraft && s.dialog === null) { s.setGridDraft(null); s.message('info', 'ยกเลิกจุดแรก — คลิกจุดแรกใหม่ หรือกด Esc อีกครั้งเพื่อออกจาก Draw Grid'); return; }
        s.setTool('select'); s.openDialog(null); return;
      }
      // engineering foundation audit F-01: an open dialog owns the keyboard; model shortcuts
      // (Delete, Undo/Redo, Fit, Save, ...) must not act on the model hidden behind it
      if (useApp.getState().dialog !== null) return;
      const id = map[k];
      if (id) { e.preventDefault(); runAction(id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // unsaved-changes warning + periodic autosave (browser storage)
  useEffect(() => {
    // review m05: view-only changes (camera, filters) are autosaved too, but only model edits warn on close
    const before = (e: BeforeUnloadEvent) => { const s = useApp.getState(); if (s.dirty || s.viewDirty) writeAutosave(); if (s.dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', before);
    const t = setInterval(() => { const s = useApp.getState(); if (s.dirty || s.viewDirty) writeAutosave(); }, AUTOSAVE_MS);
    const perf = import.meta.env.DEV ? Number(new URLSearchParams(window.location.search).get('perf')) : 0;
    if (perf > 0) {
      // DEV only: performance test model (Package 01.2, m02); autosave is not offered
      void import('./dev/perfModel').then(m => useApp.getState().load(m.buildPerfModel(perf), null, `DEV perf model ${perf}`));
      return () => { window.removeEventListener('beforeunload', before); clearInterval(t); };
    }
    const saved = readAutosave();
    if (saved && window.confirm(`พบงานที่บันทึกอัตโนมัติเมื่อ ${new Date(saved.at).toLocaleString()} ต้องการกู้คืนหรือไม่?`)) {
      // keep the autosave if it cannot be restored, so it is not lost
      if (!loadFromText(saved.text, saved.fileName, { dirty: true, origin: saved.origin })) useApp.getState().message('warning', 'กู้คืนงานที่บันทึกอัตโนมัติไม่สำเร็จ ข้อมูลยังเก็บไว้ในเบราว์เซอร์');
    } else if (saved) clearAutosave();
    return () => { window.removeEventListener('beforeunload', before); clearInterval(t); };
  }, []);

  return (
    <div className="app">
      <TitleBar />
      <MenuBar />
      <Ribbon />
      <div className="main">
        <Explorer />
        <div className="center">
          <Views />
          <CommandPanel />
        </div>
        <Properties />
      </div>
      <StatusBar />
      <Dialogs />
    </div>
  );
}

function ViewportOverlay() {
  const tool = useApp(s => s.tool);
  const pending = useApp(s => s.pendingNode);
  const active = useApp(s => s.project.stories.find(q => q.id === s.project.view.activeStoryId));
  const hint: Record<string, string> = {
    select: 'คลิกเพื่อเลือก · Shift/Ctrl+คลิก เลือกหลายชิ้น · ลากเพื่อหมุน · คลิกขวาลากเพื่อเลื่อน · ล้อเมาส์ซูม',
    node: `คลิกบนระดับ ${active?.name ?? '—'} เพื่อสร้างจุดต่อ (snap จุดตัดกริด / จุดต่อเดิม)`,
    column: `คลิกจุดตัดกริดหรือจุดต่อ เพื่อสร้างเสาจากชั้นล่างถึง ${active?.name ?? '—'}`,
    beam: pending ? `คลิกจุดปลายคาน (ต่อจาก ${pending}) · Esc เพื่อจบ` : `คลิกจุดเริ่มคานบนระดับ ${active?.name ?? '—'}`,
  };
  return <div className="vp-hint">{hint[tool]}</div>;
}

/** 3D view, plus the 2D plan / elevation beside it when open (Package 01.9c). */
function Views() {
  const split = useApp(s => s.view2d !== null);
  return (
    <div className={'views' + (split ? ' split' : '')}>
      {split && <View2DPanel />}
      <div className="viewport">
        <Suspense fallback={<div className="loading">กำลังโหลด 3D Viewport…</div>}><Viewport /></Suspense>
        <ViewportOverlay />
      </div>
    </div>
  );
}
