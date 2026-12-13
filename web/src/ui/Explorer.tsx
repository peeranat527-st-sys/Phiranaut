/** Project Explorer tree. Clicking an item selects it (and frames nothing — selection only). */
import { useState, type ReactNode } from 'react';
import { sortedGrid, storyRangeText } from '../core/model/grid';
import { sortedStories } from '../core/model/story';
import { countBySeverity } from '../core/validation/validate';
import { useApp, type SelRef } from '../store/store';
import { fmt, secSize } from './format';

function Branch({ label, count, children, open: init = false }: { label: string; count?: number; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(init);
  return (
    <li>
      <button className="twisty" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? '▾' : '▸'} {label}{count !== undefined && <span className="cnt">{count}</span>}</button>
      {open && <ul>{children}</ul>}
    </li>
  );
}

const LIMIT = 300;

export default function Explorer() {
  const p = useApp(s => s.project);
  const sel = useApp(s => s.selection);
  const select = useApp(s => s.select);
  const setView = useApp(s => s.setView);
  const issues = useApp(s => s.issues);
  const openDialog = useApp(s => s.openDialog);
  const isSel = (r: SelRef) => sel.some(q => q.kind === r.kind && q.id === r.id);
  const Item = ({ r, children }: { r: SelRef; children: ReactNode }) => (
    <li><button className={'leaf' + (isSel(r) ? ' sel' : '')} onClick={e => select([r], e.shiftKey || e.ctrlKey)}>{children}</button></li>
  );
  const cols = p.members.filter(m => m.type === 'column'), beams = p.members.filter(m => m.type === 'beam');
  const c = countBySeverity(issues);
  return (
    <div className="explorer">
      <div className="panel-title">Project Explorer</div>
      <ul className="tree">
        <Item r={{ kind: 'project', id: 'meta' }}>📁 {p.meta.name}</Item>
        <Branch label="Grids" count={p.grids.x.length + p.grids.y.length}>
          <Branch label="X (คงที่ X)" count={p.grids.x.length} open>{sortedGrid(p, 'x').map(g => <Item key={g.id} r={{ kind: 'grid', id: g.id }}>{g.label} <small>{fmt('structureLength', g.coord)}{g.storyRange && <> · {storyRangeText(p, g)}</>}</small></Item>)}</Branch>
          <Branch label="Y (คงที่ Y)" count={p.grids.y.length} open>{sortedGrid(p, 'y').map(g => <Item key={g.id} r={{ kind: 'grid', id: g.id }}>{g.label} <small>{fmt('structureLength', g.coord)}{g.storyRange && <> · {storyRangeText(p, g)}</>}</small></Item>)}</Branch>
          <li><button className="leaf act" onClick={() => openDialog('grid')}>✎ แก้ไขกริด…</button></li>
        </Branch>
        <Branch label="Stories" count={p.stories.length} open>
          {sortedStories(p).reverse().map(s => (
            <li key={s.id} className="story-row">
              <button className={'leaf' + (isSel({ kind: 'story', id: s.id }) ? ' sel' : '')} onClick={() => select([{ kind: 'story', id: s.id }])}>
                {s.id === p.view.activeStoryId ? '▶ ' : ''}{s.name} <small>{fmt('structureLength', s.elevation)}</small>
              </button>
              <button className="mini" title="ตั้งเป็น Active Story" onClick={() => setView({ activeStoryId: s.id })}>◉</button>
            </li>
          ))}
          <li><button className="leaf act" onClick={() => openDialog('story')}>✎ จัดการระดับชั้น…</button></li>
        </Branch>
        <Branch label="Materials" count={p.materials.length}>
          {p.materials.map(m => <Item key={m.id} r={{ kind: 'material', id: m.id }}>{m.name}{m.sample && <em className="tag">sample</em>}</Item>)}
        </Branch>
        <Branch label="Sections" count={p.sections.length}>
          {p.sections.map(s => <Item key={s.id} r={{ kind: 'section', id: s.id }}>{s.name} <small>{secSize(s)}</small></Item>)}
        </Branch>
        <Branch label="Nodes" count={p.nodes.length}>
          {p.nodes.slice(0, LIMIT).map(n => <Item key={n.id} r={{ kind: 'node', id: n.id }}>{n.id}</Item>)}
          {p.nodes.length > LIMIT && <li className="more">… อีก {p.nodes.length - LIMIT} จุด (ใช้คำสั่ง select)</li>}
        </Branch>
        <Branch label="Columns" count={cols.length}>
          {cols.slice(0, LIMIT).map(m => <Item key={m.id} r={{ kind: 'member', id: m.id }}>{m.id}</Item>)}
        </Branch>
        <Branch label="Beams" count={beams.length}>
          {beams.slice(0, LIMIT).map(m => <Item key={m.id} r={{ kind: 'member', id: m.id }}>{m.id}</Item>)}
        </Branch>
        {/* Package 01.6 */}
        <Branch label="Foundations" count={p.footings.length}>
          {p.footings.slice(0, LIMIT).map(f => <Item key={f.id} r={{ kind: 'footing', id: f.id }}>{f.id} <small>({p.piles.filter(q => q.footingId === f.id).length} เข็ม)</small></Item>)}
        </Branch>
        <Branch label="Piles" count={p.piles.length}>
          {p.piles.slice(0, LIMIT).map(q => <Item key={q.id} r={{ kind: 'pile', id: q.id }}>{q.id}{q.asBuilt ? ' ⌖' : ''}</Item>)}
        </Branch>
        {/* Package 01.7 */}
        <Branch label="Slabs" count={p.slabs.length}>
          {p.slabs.slice(0, LIMIT).map(s => <Item key={s.id} r={{ kind: 'slab', id: s.id }}>{s.id} <small>{s.name}{s.openings.length ? ` · ช่องเปิด ${s.openings.length}` : ''}</small></Item>)}
          {p.slabs.length > LIMIT && <li className="more">… อีก {p.slabs.length - LIMIT} แผ่น</li>}
        </Branch>
        <li><button className="leaf" onClick={() => openDialog('validation')}>✔ Validation <span className="sev error">{c.error}</span> <span className="sev warning">{c.warning}</span> <span className="sev info">{c.info}</span></button></li>
        <Branch label="Future modules">
          {['Load Cases', 'Load Combinations', 'Boundary Conditions', 'Analysis Results', 'Design Results', 'Quantities', 'Drawings'].map(t => <li key={t} className="more">{t} — Coming Soon</li>)}
        </Branch>
      </ul>
      <VisibilityPanel />
    </div>
  );
}

function VisibilityPanel() {
  const v = useApp(s => s.project.view);
  const gridsVisible = useApp(s => s.project.grids.visible);
  const setView = useApp(s => s.setView);
  const show = v.show;
  const T: [keyof typeof show, string][] = [['grid', 'Grid'], ['nodes', 'Nodes'], ['columns', 'Columns'], ['beams', 'Beams'], ['slabs', 'Slabs'], ['stories', 'Story Levels'], ['labels', 'Member Labels'], ['globalAxes', 'Global Axes'], ['localAxes', 'Local Axes (selected)']];
  return (
    <div className="visibility">
      <div className="panel-title">Visibility</div>
      {T.map(([k, l]) => (
        <label key={k}><input type="checkbox" checked={k === 'grid' ? show.grid && gridsVisible : show[k]} onChange={e => {
          setView({ show: { ...show, [k]: e.target.checked } });
          if (k === 'grid') useApp.setState(s => ({ project: { ...s.project, grids: { ...s.project.grids, visible: e.target.checked } } }));
        }} /> {l}</label>
      ))}
      <label>Stories <select value={v.storyFilter} onChange={e => setView({ storyFilter: e.target.value as never })}><option value="all">Show All Stories</option><option value="active">Show Active Story only</option></select></label>
    </div>
  );
}
