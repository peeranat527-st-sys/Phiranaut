/**
 * Package 01.9c — 2D Plan / Elevation panel shown beside the 3D view (ETABS tiled views,
 * Revit plan per level). Geometry from render/views2d.ts; clicking a member selects it
 * (Shift/Ctrl = add), the same selection as the 3D view and the Properties panel.
 */
import { useMemo } from 'react';
import { sortedGrid } from '../core/model/grid';
import { sortedStories } from '../core/model/story';
import { useApp } from '../store/store';
import { elevationView, planView, type P2, type View2D } from '../render/views2d';
import { fmt } from './format';

export default function View2DPanel() {
  const v2 = useApp(s => s.view2d);
  const p = useApp(s => s.project);
  const sel = useApp(s => s.selection);
  const setView2d = useApp(s => s.setView2d);
  const setView = useApp(s => s.setView);
  const select = useApp(s => s.select);
  const active = p.view.activeStoryId;
  const result = useMemo((): { view: View2D; title: string } | { error: string } | null => {
    if (!v2) return null;
    try {
      if (v2.kind === 'plan') {
        const st = p.stories.find(s => s.id === active);
        return st ? { view: planView(p, st.id), title: `Plan View — ${st.name} (${fmt('structureLength', st.elevation)})` } : { error: 'ยังไม่ได้เลือก Active Story' };
      }
      const g = p.grids[v2.axis].find(q => q.id === v2.gridId);
      return g ? { view: elevationView(p, v2.axis, g.id), title: `Elevation — Grid ${g.label}` } : { error: 'ไม่พบเส้นกริดนี้แล้ว เลือกเส้นกริดใหม่' };
    } catch (e) { return { error: (e as Error).message }; }
  }, [v2, p, active]);
  if (!v2 || !result) return null;
  const selected = new Set(sel.filter(r => r.kind === 'member' || r.kind === 'slab' || r.kind === 'footing').map(r => r.id));
  const grids = [...sortedGrid(p, 'x').map(g => ({ axis: 'x' as const, g })), ...sortedGrid(p, 'y').map(g => ({ axis: 'y' as const, g }))];
  const elevKey = v2.kind === 'elevation' ? `${v2.axis}|${v2.gridId}` : '';

  return (
    <div className="view2d" data-testid="view2d">
      <div className="view2d-head">
        <button className={'mini' + (v2.kind === 'plan' ? ' on' : '')} onClick={() => setView2d({ kind: 'plan' })}>Plan</button>
        <button className={'mini' + (v2.kind === 'elevation' ? ' on' : '')} disabled={!grids.length} onClick={() => grids.length && setView2d({ kind: 'elevation', axis: grids[0].axis, gridId: grids[0].g.id })}>Elevation</button>
        {v2.kind === 'plan'
          ? <select aria-label="plan story" value={active ?? ''} onChange={e => setView({ activeStoryId: e.target.value })}>{sortedStories(p).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          : <select aria-label="elevation grid" value={elevKey} onChange={e => { const [axis, gridId] = e.target.value.split('|') as ['x' | 'y', string]; setView2d({ kind: 'elevation', axis, gridId }); }}>
              {grids.map(({ axis, g }) => <option key={g.id} value={`${axis}|${g.id}`}>Grid {g.label}</option>)}
            </select>}
        <b className="view2d-title">{'title' in result ? result.title : ''}</b>
        <button className="mini" aria-label="close 2D view" onClick={() => setView2d(null)}>✕</button>
      </div>
      {'error' in result ? <p className="note warn">{result.error}</p> : <Drawing view={result.view} selected={selected} onPick={(id, add, kind = 'member') => select([{ kind, id }], add)} />}
    </div>
  );
}

function Drawing({ view, selected, onPick }: { view: View2D; selected: Set<string>; onPick: (id: string, additive: boolean, kind?: 'member' | 'slab' | 'footing') => void }) {
  const { min, max } = view.box;
  const span = Math.max(max[0] - min[0], max[1] - min[1], 1);
  const pad = span * 0.08, font = span / 32, bubble = font * 0.95;
  // engineering (right, up) → SVG (right, down)
  const P = (q: P2) => `${q[0]},${-q[1]}`;
  const vb = `${min[0] - pad} ${-max[1] - pad} ${max[0] - min[0] + 2 * pad} ${max[1] - min[1] + 2 * pad}`;
  return (
    <svg className="view2d-svg" viewBox={vb} preserveAspectRatio="xMidYMid meet" data-testid="view2d-svg">
      {view.levels.map(l => (
        <g key={l.id} className="v2-level">
          <line x1={l.a[0]} y1={-l.a[1]} x2={l.b[0]} y2={-l.b[1]} />
          <text x={l.b[0]} y={-l.b[1] - font * 0.3} fontSize={font} textAnchor="end">{l.label}</text>
        </g>
      ))}
      {view.datums.map(d => (
        <g key={d.id} className="v2-grid">
          <line x1={d.a[0]} y1={-d.a[1]} x2={d.b[0]} y2={-d.b[1]} />
          <circle cx={d.b[0]} cy={-d.b[1]} r={bubble} />
          <text x={d.b[0]} y={-d.b[1]} fontSize={font} textAnchor="middle" dominantBaseline="central">{d.label}</text>
        </g>
      ))}
      {view.areas.map(a => (
        <g key={a.id} className={`v2-slab ${a.kind}${selected.has(a.id) ? ' sel' : ''}`} data-slab={a.pick === 'slab' ? a.id : undefined} data-footing={a.pick === 'footing' ? a.id : undefined} onClick={e => onPick(a.id, e.shiftKey || e.ctrlKey || e.metaKey, a.pick)}>
          <title>{a.id} ({a.kind})</title>
          <path fillRule="evenodd" d={[a.outline, ...a.holes].map(r => 'M' + r.map(P).join(' L') + ' Z').join(' ')} />
        </g>
      ))}
      {view.shapes.map(s => {
        const cls = `v2-member ${s.type} ${s.where}${selected.has(s.id) ? ' sel' : ''}${s.invalid ? ' invalid' : ''}`;
        const pick = (e: React.MouseEvent) => onPick(s.id, e.shiftKey || e.ctrlKey || e.metaKey);
        return (
          <g key={s.id} className={cls} onClick={pick} data-member={s.id}>
            <title>{s.id}{s.invalid ? ` — ${s.invalid}` : ''}</title>
            {s.outline.length > 2 && <polygon points={s.outline.map(P).join(' ')} />}
            <line className="hit" x1={s.line[0][0]} y1={-s.line[0][1]} x2={s.line[1][0]} y2={-s.line[1][1]} />
            <line className="axis" x1={s.line[0][0]} y1={-s.line[0][1]} x2={s.line[1][0]} y2={-s.line[1][1]} />
          </g>
        );
      })}
    </svg>
  );
}
