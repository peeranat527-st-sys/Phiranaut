/** Title bar, main menu, ribbon, status bar, command & notification panel. */
import { useEffect, useRef, useState } from 'react';
import { NOTICE_DEMO, projectNotices } from '../core/model/disclaimer';
import { createBeamByCoords, createColumnByCoords } from '../core/model/members';
import { ensureNode } from '../core/model/nodes';
import { findGridByLabel } from '../core/model/grid';
import { matchPreset, UNIT_PRESETS } from '../core/units/units';
import { countBySeverity } from '../core/validation/validate';
import { useApp } from '../store/store';
import { ACTIONS, MENUS, RIBBON, runAction } from './actions';
import { du, fmt, fromInput } from './format';

export function TitleBar() {
  const name = useApp(s => s.project.meta.name);
  const dirty = useApp(s => s.dirty);
  const viewDirty = useApp(s => s.viewDirty);
  const file = useApp(s => s.fileName);
  const origin = useApp(s => s.origin);
  const notices = projectNotices(origin); // Founder D-20: every project; demo flag only for the built-in demonstration model (review m02: session origin, not text)
  return (
    <div className="titlebar">
      <span className="brand">CIVILVERSE <b>PRO</b></span>
      <span className="module">Module 02 · Structural Modeling</span>
      <span className="pname">{name}{dirty ? ' •' : ''}{!dirty && viewDirty ? ' ◦' : ''}<small>{file ? ` — ${file}` : ' — ยังไม่ได้บันทึกเป็นไฟล์'}</small></span>
      <span className="notices">
        {notices.demo && <span className="demo-flag" data-testid="notice-demo">{NOTICE_DEMO}</span>}
        <span className="status-flag" data-testid="notice-status" aria-label={notices.status.join(" · ")} title="ยังไม่มีการวิเคราะห์ ออกแบบ หรือการรับรองโดยวิศวกรสำหรับ revision นี้">{notices.status.join(' · ')}</span>
      </span>
    </div>
  );
}

export function MenuBar() {
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);
  return (
    <div className="menubar" ref={ref} role="menubar">
      {MENUS.map((m, i) => (
        <div key={m.label} className="menu">
          <button className={open === i ? 'on' : ''} onClick={() => setOpen(open === i ? null : i)} onMouseEnter={() => open !== null && setOpen(i)}>{m.label}</button>
          {open === i && (
            <div className="dropdown" role="menu">
              {m.items.map((id, k) => id === '-' ? <hr key={k} /> : (
                <button key={id} role="menuitem" disabled={ACTIONS[id].comingSoon} onClick={() => { setOpen(null); runAction(id); }}>
                  <span className="ic">{ACTIONS[id].icon}</span>
                  <span>{ACTIONS[id].label}</span>
                  {ACTIONS[id].comingSoon ? <em className="soon">Coming Soon</em> : <kbd>{ACTIONS[id].shortcut ?? ''}</kbd>}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function Ribbon() {
  const tool = useApp(s => s.tool);
  useApp(s => s.project.view.projection);
  const p = useApp(s => s.project);
  const defaults = useApp(s => s.defaults);
  const setDefaults = useApp(s => s.setDefaults);
  const setView = useApp(s => s.setView);
  const rc = p.sections;
  return (
    <div className="ribbon">
      {RIBBON.map(g => (
        <div key={g.group} className="rgroup">
          <div className="ritems">
            {g.items.map(id => {
              const a = ACTIONS[id];
              const on = a.isActive?.() ?? false;
              return (
                <button key={id} className={'rbtn' + (on ? ' on' : '')} disabled={a.comingSoon} title={a.comingSoon ? `${a.label} — Coming Soon` : `${a.label}${a.shortcut ? ` (${a.shortcut})` : ''}`} onClick={() => runAction(id)} data-tool={tool}>
                  <span className="ic">{a.icon}</span>
                  <span className="lb">{a.label.replace(' Project', '').replace(' View', '')}</span>
                  {a.comingSoon && <span className="soon-dot">soon</span>}
                </button>
              );
            })}
          </div>
          <div className="rlabel">{g.group}</div>
        </div>
      ))}
      <div className="rgroup">
        <div className="ritems col">
          <label>Column <select value={defaults.columnSection ?? ''} onChange={e => setDefaults({ columnSection: e.target.value })}>{rc.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label>Beam <select value={defaults.beamSection ?? ''} onChange={e => setDefaults({ beamSection: e.target.value })}>{rc.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        </div>
        <div className="rlabel">DRAW SECTION</div>
      </div>
      <div className="rgroup">
        <div className="ritems col">
          <label>Display <select value={p.view.displayMode} onChange={e => setView({ displayMode: e.target.value as never })}><option value="solid">Solid</option><option value="wireframe">Wireframe</option><option value="analytical">Analytical Centerline</option></select></label>
          <label>Camera <select value={p.view.projection} onChange={e => setView({ projection: e.target.value as never })}><option value="perspective">Perspective</option><option value="orthographic">Orthographic</option></select></label>
        </div>
        <div className="rlabel">DISPLAY</div>
      </div>
    </div>
  );
}

export function StatusBar() {
  const cursor = useApp(s => s.cursor);
  const tool = useApp(s => s.tool);
  const p = useApp(s => s.project);
  const issues = useApp(s => s.issues);
  const dirty = useApp(s => s.dirty);
  const viewDirty = useApp(s => s.viewDirty);
  const c = countBySeverity(issues);
  const u = p.settings.units;
  const preset = matchPreset(u);
  const active = p.stories.find(s => s.id === p.view.activeStoryId);
  const TOOL: Record<string, string> = { select: 'Select', node: 'Node', column: 'Column', beam: 'Beam' };
  return (
    <div className="statusbar">
      <span>Tool: <b>{TOOL[tool]}</b></span>
      <span>Active Story: <b>{active ? `${active.name} (${fmt('structureLength', active.elevation)})` : '—'}</b></span>
      <span className="num">{cursor ? `X ${fmt('structureLength', cursor.x)}  Y ${fmt('structureLength', cursor.y)}  Z ${fmt('structureLength', cursor.z)}` : 'X — Y — Z —'}</span>
      <span>Nodes {p.nodes.length} · Columns {p.members.filter(m => m.type === 'column').length} · Beams {p.members.filter(m => m.type === 'beam').length}</span>
      <button className="linkish" data-testid="status-validation" onClick={() => runAction('validate')}><span className="sev error">● {c.error}</span> <span className="sev warning">● {c.warning}</span> <span className="sev info">● {c.info}</span></button>
      {/* like the Units… button of desktop structural programs: always one click away */}
      <button className="linkish" data-testid="status-units" title="Units & Tolerance" onClick={() => runAction('units')}>
        Units: {preset ? UNIT_PRESETS[preset].label : `Custom (${u.structureLength.unit}, ${u.force.unit}, ${u.stress.unit})`} ▾
      </button>
      <span data-testid="save-state">{dirty ? 'มีการแก้ไขยังไม่บันทึก' : viewDirty ? 'บันทึกแล้ว (มุมมองเปลี่ยน ยังไม่บันทึก)' : 'บันทึกแล้ว'}</span>
    </div>
  );
}

/** Coordinate / command input:  node x y z | column x y | column A 1 | beam x1 y1 x2 y2 | beam N-001 N-002 */
function runCommand(text: string) {
  const st = useApp.getState();
  const p = st.project;
  const [cmd, ...args] = text.trim().split(/\s+/);
  const L = du('structureLength');
  const len = (s: string) => { const v = fromInput('structureLength', s, L); if (v === null) throw new Error(`"${s}" ไม่ใช่ตัวเลข`); return v; };
  const active = p.stories.find(s => s.id === p.view.activeStoryId);
  const zA = active?.elevation ?? 0;
  const grid = (gx: string, gy: string) => { const a = findGridByLabel(p, 'x', gx), b = findGridByLabel(p, 'y', gy); if (!a || !b) throw new Error(`ไม่พบกริด ${gx}/${gy}`); return [a.coord, b.coord] as const; };
  try {
    switch ((cmd || '').toLowerCase()) {
      case 'node': case 'n': {
        const [x, y, z] = [len(args[0]), len(args[1]), args[2] !== undefined ? len(args[2]) : zA];
        st.apply('สร้างจุดต่อ (คำสั่ง)', q => { const r = ensureNode(q, { x, y, z }); if (!r.created) throw new Error(`มีจุดต่อ ${r.id} อยู่แล้ว`); st.message('success', `สร้างจุดต่อ ${r.id}`); return r.project; });
        break;
      }
      case 'column': case 'c': {
        const sorted = [...p.stories].sort((a, b) => a.elevation - b.elevation);
        const i = sorted.findIndex(s => s.id === active?.id);
        if (i <= 0) throw new Error('ต้องมี Active Story ที่ไม่ใช่ชั้นล่างสุด');
        const [x, y] = /^[a-z]/i.test(args[0]) ? grid(args[0], args[1]) : [len(args[0]), len(args[1])];
        const s = p.sections.find(q => q.id === st.defaults.columnSection);
        if (!s) throw new Error('ยังไม่ได้เลือกหน้าตัดเสา');
        st.apply('สร้างเสา (คำสั่ง)', q => { const r = createColumnByCoords(q, [x, y, sorted[i - 1].elevation], [x, y, zA], { sectionId: s.id, materialId: s.materialId }); st.message('success', `สร้างเสา ${r.id}`); return r.project; });
        break;
      }
      case 'beam': case 'b': {
        const s = p.sections.find(q => q.id === st.defaults.beamSection);
        if (!s) throw new Error('ยังไม่ได้เลือกหน้าตัดคาน');
        let a: [number, number, number], b: [number, number, number];
        if (args.length === 2 && args.every(t => p.nodes.some(n => n.id === t.toUpperCase()))) {
          const na = p.nodes.find(n => n.id === args[0].toUpperCase())!, nb = p.nodes.find(n => n.id === args[1].toUpperCase())!;
          a = [na.x, na.y, na.z]; b = [nb.x, nb.y, nb.z];
        } else if (args.length === 4 && /^[a-z]/i.test(args[0])) {
          const g1 = grid(args[0], args[1]), g2 = grid(args[2], args[3]);
          a = [g1[0], g1[1], zA]; b = [g2[0], g2[1], zA];
        } else if (args.length === 4) {
          a = [len(args[0]), len(args[1]), zA]; b = [len(args[2]), len(args[3]), zA];
        } else throw new Error('รูปแบบ: beam N-001 N-002 | beam A 1 B 1 | beam x1 y1 x2 y2');
        st.apply('สร้างคาน (คำสั่ง)', q => { const r = createBeamByCoords(q, a, b, { sectionId: s.id, materialId: s.materialId }); st.message('success', `สร้างคาน ${r.id}`); return r.project; });
        break;
      }
      case 'select': case 's': {
        const ids = args.map(a => a.toUpperCase());
        const refs = ids.map(id => p.members.some(m => m.id === id) ? { kind: 'member' as const, id } : p.nodes.some(n => n.id === id) ? { kind: 'node' as const, id } : null).filter(Boolean) as { kind: 'member' | 'node'; id: string }[];
        st.select(refs);
        st.message('info', `เลือก ${refs.length} รายการ`);
        break;
      }
      case 'help': case '?':
        st.message('info', `คำสั่ง (หน่วยความยาว ${L}, Z = Active Story): node x y [z] · column x y | column A 1 · beam x1 y1 x2 y2 | beam A 1 B 1 | beam N-001 N-002 · select C-001 B-002 · undo · redo`);
        break;
      case 'undo': st.undo(); break;
      case 'redo': st.redo(); break;
      default: st.message('warning', `ไม่รู้จักคำสั่ง "${cmd}" — พิมพ์ help`);
    }
  } catch (e) {
    st.message('error', (e as Error).message);
  }
}

export function CommandPanel() {
  const log = useApp(s => s.log);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [log.length]);
  return (
    <div className="cmdpanel">
      <div className="log">
        {log.map((l, i) => <div key={i} className={'msg ' + l.level}><time>{new Date(l.t).toLocaleTimeString()}</time> {l.text}</div>)}
        <div ref={end} />
      </div>
      <form onSubmit={e => { e.preventDefault(); if (text.trim()) { useApp.getState().message('info', '> ' + text); runCommand(text); setText(''); } }}>
        <span>Command ›</span>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="เช่น  node 2 3   ·   column B 2   ·   beam A 1 B 1   ·   help" aria-label="Command input" />
      </form>
    </div>
  );
}
