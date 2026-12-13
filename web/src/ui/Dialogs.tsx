/** Modal dialogs for project, units, grid, story, node, member, library, move/copy, validation. */
import { finiteRange } from '../core/coords/extent';
import { useState, type ReactNode } from 'react';
import { addMaterial, copyMaterial, deleteMaterial, materialUsage, materialUseCount, SAMPLE_SOURCE } from '../core/library/materials';
import { addSection, computeSectionProps, copySection, deleteSection, SHAPE_INFO, STEEL_SHAPES, sectionProvenance, SECTION_PROVENANCE_LABEL } from '../core/library/sections';
import { STEEL_TABLE, STEEL_TABLE_SOURCE } from '../core/library/steelTable';
import { addGridLine, coordsFromSpacings, deleteGridLine, gridImpact, gridsOnStory, setGrid, setGridStoryRange, sortedGrid, type GridAxis } from '../core/model/grid';
import { GridRangeEdit } from './GridRange';
import type { GridStoryRange } from '../core/model/schema';
import { copyMembers, createBeamByCoords, createColumnByCoords, generateBeams, generateColumns } from '../core/model/members';
import { projectQuantities } from '../core/model/quantities';
import { columnBaseNodes, createFootings, FOOTING_KIND_LABEL, footingVolume, foundationQuantities, FOUNDATION_RULES, asBuiltRangeErrors, parseAsBuiltList, pileDeviation, PILE_TYPE_LABEL, pileVolume, setPilesAsBuilt } from '../core/model/foundations';
import { copyReference, copyToStories, memberSchedule, selectSimilar, toCsv, USAGE_LABEL, type ScheduleRow } from '../core/model/modeling';
import { ensureNode, mergeDuplicateNodes, previewMerge, type MergeResolution } from '../core/model/nodes';
import { SECTION_SHAPES, type FootingKind, type Material, type OpeningKind, type PileType, type SectionShape, type SlabKind } from '../core/model/schema';
import { addOpening, createSlabs, createSlabsFromBays, OPENING_KIND_LABEL, parsePointList, rectPolygon, slabBays, slabConcreteVolume, SLAB_DEFAULTS, SLAB_KIND_LABEL, slabNetArea, SLAB_RULES, slabTopZ } from '../core/model/slabs';
import { ensureSampleRoofSections, generateRoofFraming, MAX_TRUSS_PITCH, trussLayout, TRUSS_TYPE_LABEL, TRUSS_TYPES, type TrussProfile, type TrussType } from '../core/model/trusses';
import { ensureSampleRafterSections, generateRafterRoof, MAX_RAFTER_PITCH, RAFTER_ROLE_LABEL, RAFTER_ROLES, RAFTER_ROOF_LABEL, RAFTER_ROOF_SHAPES, rafterRoofLayout, type RafterRole, type RafterRoofOptions, type RafterRoofReport, type RafterRoofShape } from '../core/model/rafters';
import { addStory, deleteStory, duplicateStory, sortedStories, storyHeight, storyImpact } from '../core/model/story';
import { UNIT_TABLE, applyUnitPreset, defaultDigits, kindDim, matchPreset, MAX_DIGITS, parseNumber, QUANTITY_KIND_LIST, QUANTITY_KINDS, UNIT_PRESETS, unitsOf, type QuantityKind, type UnitPresetId, type UnitSetting } from '../core/units/units';
import { download, forgetFileHandle } from '../io/fileio';
import { useApp } from '../store/store';
import { du, fmt, fromInput, toInput, secSize } from './format';
import { editGridCoord } from './Properties';

function Modal({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  const close = () => useApp.getState().openDialog(null);
  return (
    <div className="modal-back" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title} onKeyDown={e => e.key === 'Escape' && close()}>
        <div className="modal-head"><b>{title}</b><button onClick={close} aria-label="Close">✕</button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

const len = (t: string) => fromInput('structureLength', t, du('structureLength'));
const lenList = (t: string) => t.split(/[\s,;]+/).filter(Boolean).map(len);

// ------------------------------------------------------------------ new project
function NewProjectDialog() {
  const [f, setF] = useState({ name: 'New Project', number: '', description: '', client: '', location: '', engineer: '' });
  const field = (k: keyof typeof f, l: string) => <label key={k}>{l}<input value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <Modal title="New Project">
      <div className="form">
        {field('name', 'Project Name')}{field('number', 'Project Number')}{field('description', 'Description')}{field('client', 'Client Name')}{field('location', 'Project Location')}{field('engineer', 'Engineer Name')}
      </div>
      <p className="note">หน่วยเริ่มต้น SI (kN, m, MPa) · ระบบพิกัด Global right-handed, Z ขึ้น · เปลี่ยนได้ที่ Tools › Units</p>
      <div className="actions"><button className="btn pri" onClick={() => { forgetFileHandle(); useApp.getState().newProject(f); useApp.getState().openDialog('grid'); }}>Create</button></div>
    </Modal>
  );
}

// ------------------------------------------------------------------ units
/** Sample values shown in the units table so the effect of unit and decimals is visible (canonical units). */
const UNIT_EXAMPLE: Record<QuantityKind, number> = {
  structureLength: 4500, angle: Math.PI / 6, sectionLength: 300, sectionArea: 180000, sectionModulus: 18e6, sectionInertia: 5.4e9,
  displacement: 2.3456, force: 12345, moment: 45.6e6, lineLoad: 12.5, areaLoad: 2.4e-3, stress: 24, density: 2400, volume: 1.62e9, mass: 3888,
};

function UnitsDialog() {
  const p = useApp(s => s.project);
  const apply = useApp(s => s.apply);
  const u = p.settings.units;
  const preset = matchPreset(u);
  const setKind = (k: QuantityKind, patch: Partial<UnitSetting>) => apply(`หน่วยแสดงผล ${k}`, q => ({ ...q, settings: { ...q.settings, units: { ...q.settings.units, [k]: { ...q.settings.units[k], ...patch } } } }));
  const groups = [...new Set(QUANTITY_KIND_LIST.map(k => QUANTITY_KINDS[k].group))];
  return (
    <Modal title="Units & Tolerance" wide>
      <p className="note">ข้อมูลในโมเดลเก็บเป็นหน่วยภายใน N, mm, MPa เสมอ การเปลี่ยนหน่วยมีผลเฉพาะการกรอกและแสดงผล · เลือกหน่วยแยกตามชนิดของค่า เช่น ระยะอาคารเป็น m แต่ขนาดหน้าตัดเป็น mm</p>
      <div className="row">
        <b>ชุดหน่วย:</b>
        {(Object.entries(UNIT_PRESETS) as [UnitPresetId, (typeof UNIT_PRESETS)[UnitPresetId]][]).map(([k, v]) => (
          <button key={k} className={'btn' + (preset === k ? ' pri' : '')} aria-pressed={preset === k} onClick={() => apply('ใช้ชุดหน่วย ' + v.label, q => ({ ...q, settings: { ...q.settings, units: applyUnitPreset(q.settings.units, v.units) } }))}>{v.label}</button>
        ))}
        <span className="note" data-testid="unit-preset">{preset ? 'ตรงกับชุดหน่วยมาตรฐาน' : 'กำหนดเอง (Custom)'}</span>
      </div>
      <table className="tbl units-tbl"><thead><tr><th>ชนิดของค่า</th><th>หน่วย</th><th>ทศนิยม</th><th>ตัวอย่าง</th></tr></thead><tbody>
        {groups.map(g => [
          <tr key={g} className="grp"><td colSpan={4}><b>{g}</b></td></tr>,
          ...QUANTITY_KIND_LIST.filter(k => QUANTITY_KINDS[k].group === g).map(k => (
            <tr key={k} data-kind={k}>
              <td>{QUANTITY_KINDS[k].label}</td>
              <td><select aria-label={`unit ${k}`} value={u[k].unit} onChange={e => setKind(k, { unit: e.target.value as never, digits: defaultDigits(k, e.target.value) })}>{unitsOf(kindDim(k)).map(x => <option key={x}>{x}</option>)}</select></td>
              <td><input aria-label={`digits ${k}`} type="number" min={0} max={MAX_DIGITS} style={{ width: 56 }} value={u[k].digits} onChange={e => { const d = parseNumber(e.target.value); if (d !== null && Number.isInteger(d) && d >= 0 && d <= MAX_DIGITS) setKind(k, { digits: d }); }} /></td>
              <td className="num">{fmt(k, UNIT_EXAMPLE[k])}</td>
            </tr>
          )),
        ])}
      </tbody></table>
      <div className="form two">
        <label>Merge tolerance (mm)<input defaultValue={p.settings.mergeTolerance} onBlur={e => { const v = parseNumber(e.target.value); if (v === null || v <= 0 || v > 1000) { useApp.getState().message('error', 'Merge tolerance ต้องเป็นตัวเลข 0 < tol ≤ 1000 มม.'); e.target.value = String(p.settings.mergeTolerance); return; } apply('Merge tolerance', q => ({ ...q, settings: { ...q.settings, mergeTolerance: v } })); }} /></label>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ grid
function GridDialog() {
  const p = useApp(s => s.project);
  const apply = useApp(s => s.apply);
  const L = du('structureLength');
  const [mode, setMode] = useState<'spacing' | 'coords' | 'uniform'>('spacing');
  const [gx, setGx] = useState('4, 4, 4');
  const [gy, setGy] = useState('5, 5');
  const [nx, setNx] = useState('4'); const [sx, setSx] = useState('4');
  const [ny, setNy] = useState('3'); const [sy, setSy] = useState('5');
  const [add, setAdd] = useState<{ axis: GridAxis; coord: string; label: string; range: GridStoryRange | null }>({ axis: 'x', coord: '', label: '', range: null });
  const referenced = p.nodes.some(n => n.grid.x || n.grid.y);
  const build = () => {
    const toCoords = (t: string) => { const v = lenList(t); if (v.some(x => x === null)) throw new Error('ค่าระยะไม่ถูกต้อง'); return v as number[]; };
    apply('สร้างกริด', q => {
      let cx: number[], cy: number[];
      if (mode === 'spacing') { cx = coordsFromSpacings(toCoords(gx)); cy = coordsFromSpacings(toCoords(gy)); }
      else if (mode === 'coords') { cx = toCoords(gx); cy = toCoords(gy); }
      else { const s1 = len(sx)!, s2 = len(sy)!; cx = coordsFromSpacings(Array(Math.max(0, +nx - 1)).fill(s1)); cy = coordsFromSpacings(Array(Math.max(0, +ny - 1)).fill(s2)); }
      return setGrid(setGrid(q, 'x', cx), 'y', cy);
    });
  };
  const Lines = ({ axis }: { axis: GridAxis }) => (
    <table className="tbl"><thead><tr><th>Label</th><th>Coord ({L})</th><th>Spacing</th><th>ชั้น</th><th>Refs</th><th /></tr></thead><tbody>
      {sortedGrid(p, axis).map((g, i, arr) => {
        const imp = gridImpact(p, g.id);
        return (
          <tr key={g.id}>
            <td><input defaultValue={g.label} onBlur={e => e.target.value !== g.label && apply('ชื่อกริด', q => ({ ...q, grids: { ...q.grids, [axis]: q.grids[axis].map(x => x.id === g.id ? { ...x, label: e.target.value.trim() || x.label } : x) } }))} /></td>
            <td><input defaultValue={toInput('structureLength', g.coord)} key={g.coord} onBlur={e => { const v = len(e.target.value); if (v !== null && v !== g.coord) editGridCoord(g.id, v); }} /></td>
            <td className="num">{i ? fmt('structureLength', g.coord - arr[i - 1].coord) : '—'}</td>
            <td><GridRangeEdit p={p} compact value={g.storyRange} testId={`grid-range-${g.label}`} onChange={r => apply('ช่วงชั้นของกริด', q => setGridStoryRange(q, g.id, r))} /></td>
            <td className="num">{imp.nodeIds.length}</td>
            <td><button className="mini" title="ลบเส้นกริด" onClick={() => {
              if (imp.nodeIds.length && !window.confirm(`กริด ${g.label} มีจุดต่ออ้างอิง ${imp.nodeIds.length} จุด องค์อาคารจะอยู่ที่เดิมแต่ไม่อ้างอิงกริดนี้อีก ยืนยัน?`)) return;
              apply('ลบกริด', q => deleteGridLine(q, g.id, true));
            }}>✕</button></td>
          </tr>
        );
      })}
    </tbody></table>
  );
  return (
    <Modal title="Grid System" wide>
      <div className="cols">
        <div>
          <h4>สร้างกริดใหม่ทั้งชุด</h4>
          {referenced && <p className="note warn">มีจุดต่ออ้างอิงกริดอยู่ — ใช้ตารางด้านขวาเพื่อแก้ทีละเส้น</p>}
          <div className="row"><label><input type="radio" checked={mode === 'spacing'} onChange={() => setMode('spacing')} /> ระยะห่าง (Variable)</label><label><input type="radio" checked={mode === 'uniform'} onChange={() => setMode('uniform')} /> เท่ากัน (Uniform)</label><label><input type="radio" checked={mode === 'coords'} onChange={() => setMode('coords')} /> พิกัด (Custom)</label></div>
          {mode === 'uniform' ? (
            <div className="form two"><label>จำนวนเส้น X<input value={nx} onChange={e => setNx(e.target.value)} /></label><label>ระยะ X ({L})<input value={sx} onChange={e => setSx(e.target.value)} /></label><label>จำนวนเส้น Y<input value={ny} onChange={e => setNy(e.target.value)} /></label><label>ระยะ Y ({L})<input value={sy} onChange={e => setSy(e.target.value)} /></label></div>
          ) : (
            <div className="form"><label>แกน X — {mode === 'spacing' ? 'ระยะห่าง' : 'พิกัด'} ({L}) ชื่อ A, B, C…<input value={gx} onChange={e => setGx(e.target.value)} /></label><label>แกน Y — {mode === 'spacing' ? 'ระยะห่าง' : 'พิกัด'} ({L}) ชื่อ 1, 2, 3…<input value={gy} onChange={e => setGy(e.target.value)} /></label></div>
          )}
          <div className="actions"><button className="btn pri" disabled={referenced} onClick={build}>สร้างกริด</button></div>
          <h4>เพิ่มเส้นกริด</h4>
          <div className="row">
            <select value={add.axis} onChange={e => setAdd({ ...add, axis: e.target.value as GridAxis })}><option value="x">X</option><option value="y">Y</option></select>
            <input placeholder={`พิกัด (${L})`} value={add.coord} onChange={e => setAdd({ ...add, coord: e.target.value })} />
            <input placeholder="ชื่อ (อัตโนมัติ)" value={add.label} onChange={e => setAdd({ ...add, label: e.target.value })} />
            <button className="btn" onClick={() => { const v = len(add.coord); if (v === null) return useApp.getState().message('error', 'พิกัดไม่ถูกต้อง'); apply('เพิ่มกริด', q => addGridLine(q, add.axis, v, add.label, add.range)); }}>เพิ่ม</button>
          </div>
          <div className="row">ชั้นของเส้นที่เพิ่ม: <GridRangeEdit p={p} value={add.range} testId="grid-add-range" onChange={r => setAdd({ ...add, range: r })} /></div>
          <p className="hint">วาดกริดด้วยเมาส์: Model › Draw Grid (G) — คลิก 2 จุด แนวฉากอัตโนมัติ · คำสั่ง grid x 2.5 / offset B 1.5</p>
          <label className="row"><input type="checkbox" checked={p.grids.visible} onChange={e => apply('แสดงกริด', q => ({ ...q, grids: { ...q.grids, visible: e.target.checked } }))} /> แสดงกริด</label>
        </div>
        <div><h4>แกน X</h4><Lines axis="x" /><h4>แกน Y</h4><Lines axis="y" /></div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ story
function StoryDialog() {
  const p = useApp(s => s.project);
  const apply = useApp(s => s.apply);
  const setView = useApp(s => s.setView);
  const L = du('structureLength');
  const [name, setName] = useState('');
  const [elev, setElev] = useState('');
  const [mem, setMem] = useState<string>(p.sections[0]?.id ?? '');
  return (
    <Modal title="Story Levels" wide>
      <table className="tbl"><thead><tr><th>Name</th><th>Elevation ({L})</th><th>Height</th><th>Visible</th><th title="จุดต่อ / ชิ้นส่วน / พื้น">Objects</th><th /></tr></thead><tbody>
        {sortedStories(p).reverse().map(s => {
          const h = storyHeight(p, s.id), imp = storyImpact(p, s.id);
          return (
            <tr key={s.id} className={s.id === p.view.activeStoryId ? 'active' : ''}>
              <td>{s.name}</td><td className="num">{toInput('structureLength', s.elevation)}</td><td className="num">{h === null ? '—' : fmt('structureLength', h)}</td>
              <td><input type="checkbox" checked={s.visible} onChange={e => apply('แสดงชั้น', q => ({ ...q, stories: q.stories.map(x => x.id === s.id ? { ...x, visible: e.target.checked } : x) }))} /></td>
              <td className="num">{imp.nodeIds.length} / {imp.memberIds.length} / {imp.slabIds.length}</td>
              <td className="nowrap">
                <button className="mini" title="Activate" onClick={() => setView({ activeStoryId: s.id })}>◉</button>
                <button className="mini" title="Duplicate (nodes + beams)" onClick={() => {
                  const top = sortedStories(p).at(-1)!, hh = storyHeight(p, sortedStories(p).at(-2)?.id ?? '') ?? 3000;
                  const nm = window.prompt('ชื่อชั้นใหม่', s.name + ' copy'); if (!nm) return;
                  const ev = window.prompt(`ระดับชั้นใหม่ (${L})`, toInput('structureLength', top.elevation + hh)); const v = ev ? len(ev) : null; if (v === null) return;
                  apply('ทำซ้ำชั้น', q => duplicateStory(q, s.id, nm, v));
                }}>⧉</button>
                <button className="mini" title="Delete" onClick={() => {
                  if ((imp.nodeIds.length || imp.memberIds.length || imp.slabIds.length) && !window.confirm(`ชั้น ${s.name} มีจุดต่อ ${imp.nodeIds.length} จุด, ชิ้นส่วน ${imp.memberIds.length} ชิ้น และพื้น ${imp.slabIds.length} แผ่น ซึ่งจะถูกลบด้วย ยืนยัน?`)) return;
                  apply('ลบชั้น', q => deleteStory(q, s.id, true));
                }}>✕</button>
              </td>
            </tr>
          );
        })}
      </tbody></table>
      <p className="note">แก้ชื่อ/ระดับ/คำอธิบายของแต่ละชั้นได้ที่ Properties panel (คลิกชั้นใน Project Explorer)</p>
      <h4>เพิ่มชั้น</h4>
      <div className="row"><input placeholder="ชื่อ เช่น Floor 4" value={name} onChange={e => setName(e.target.value)} /><input placeholder={`ระดับ (${L})`} value={elev} onChange={e => setElev(e.target.value)} />
        <button className="btn" onClick={() => { const v = len(elev); if (v === null) return useApp.getState().message('error', 'ระดับไม่ถูกต้อง'); if (apply('เพิ่มชั้น', q => addStory(q, name, v))) { setName(''); setElev(''); } }}>เพิ่ม</button></div>
      <h4>สร้างองค์อาคารอัตโนมัติตามกริด</h4>
      <div className="row">
        <select value={mem} onChange={e => setMem(e.target.value)}>{p.sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <button className="btn" onClick={() => { const s = p.sections.find(q => q.id === mem); if (s) apply('สร้างเสาทุกจุดตัดกริด', q => generateColumns(q, { sectionId: s.id, materialId: s.materialId })); }}>เสาทุกจุดตัดกริด ทุกชั้น</button>
        <button className="btn" disabled={!p.view.activeStoryId} onClick={() => { const s = p.sections.find(q => q.id === mem); if (s && p.view.activeStoryId) apply('สร้างคานตามกริด', q => generateBeams(q, p.view.activeStoryId!, { sectionId: s.id, materialId: s.materialId })); }}>คานตามกริด (Active Story)</button>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ node / member by coordinates
function NodeDialog() {
  const apply = useApp(s => s.apply);
  const p = useApp(s => s.project);
  const L = du('structureLength');
  const z0 = p.stories.find(s => s.id === p.view.activeStoryId)?.elevation ?? 0;
  const [c, setC] = useState({ x: '0', y: '0', z: toInput('structureLength', z0) });
  const [g, setG] = useState({ gx: p.grids.x[0]?.id ?? '', gy: p.grids.y[0]?.id ?? '', st: p.view.activeStoryId ?? p.stories[0]?.id ?? '' });
  return (
    <Modal title="Create Node">
      <h4>Cartesian (Global, {L})</h4>
      <div className="row">{(['x', 'y', 'z'] as const).map(k => <label key={k}>{k.toUpperCase()}<input value={c[k]} onChange={e => setC({ ...c, [k]: e.target.value })} /></label>)}
        <button className="btn pri" onClick={() => { const [x, y, z] = [len(c.x), len(c.y), len(c.z)]; if ([x, y, z].some(v => v === null)) return useApp.getState().message('error', 'พิกัดไม่ถูกต้อง');
          apply('สร้างจุดต่อ', q => { const r = ensureNode(q, { x: x!, y: y!, z: z! }); if (!r.created) throw new Error(`มีจุดต่อ ${r.id} อยู่แล้ว (ภายใน tolerance)`); useApp.getState().message('success', `สร้างจุดต่อ ${r.id}`); return r.project; }); }}>สร้าง</button></div>
      <h4>Grid Intersection</h4>
      <div className="row">
        <select value={g.gx} onChange={e => setG({ ...g, gx: e.target.value })}>{p.grids.x.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        <select value={g.gy} onChange={e => setG({ ...g, gy: e.target.value })}>{p.grids.y.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        <select value={g.st} onChange={e => setG({ ...g, st: e.target.value })}>{sortedStories(p).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <button className="btn pri" onClick={() => {
          const gx = p.grids.x.find(x => x.id === g.gx), gy = p.grids.y.find(x => x.id === g.gy), st = p.stories.find(s => s.id === g.st);
          if (!gx || !gy || !st) return useApp.getState().message('error', 'เลือกกริดและชั้นให้ครบ');
          apply('สร้างจุดต่อที่จุดตัดกริด', q => { const r = ensureNode(q, { x: gx.coord, y: gy.coord, z: st.elevation, storyId: st.id, grid: { x: gx.id, y: gy.id } }); if (!r.created) throw new Error(`มีจุดต่อ ${r.id} อยู่แล้ว`); return r.project; });
        }}>สร้าง</button>
      </div>
      <p className="note">หรือเลือกเครื่องมือ Node แล้วคลิกในภาพ 3D (snap กับจุดตัดกริดในรัศมี 400 mm บนระดับ Active Story)</p>
    </Modal>
  );
}

function MemberDialog() {
  const apply = useApp(s => s.apply);
  const p = useApp(s => s.project);
  const d = useApp(s => s.defaults);
  const L = du('structureLength');
  const [type, setType] = useState<'column' | 'beam'>('beam');
  const [a, setA] = useState({ x: '0', y: '0', z: '3' });
  const [b, setB] = useState({ x: '4', y: '0', z: '3' });
  const [sec, setSec] = useState((type === 'column' ? d.columnSection : d.beamSection) ?? p.sections[0]?.id ?? '');
  const P = (o: typeof a, set: (v: typeof a) => void, l: string) => <div className="row"><b className="w">{l}</b>{(['x', 'y', 'z'] as const).map(k => <label key={k}>{k.toUpperCase()}<input value={o[k]} onChange={e => set({ ...o, [k]: e.target.value })} /></label>)}</div>;
  return (
    <Modal title="Create Column / Beam by Coordinates">
      <div className="row"><label><input type="radio" checked={type === 'beam'} onChange={() => setType('beam')} /> Beam</label><label><input type="radio" checked={type === 'column'} onChange={() => setType('column')} /> Column</label>
        <select value={sec} onChange={e => setSec(e.target.value)}>{p.sections.map(s => <option key={s.id} value={s.id}>{s.name} — {secSize(s)}</option>)}</select></div>
      <p className="note">หน่วย {L} · จุดต่อจะถูกสร้างใหม่หรือ snap กับจุดเดิมภายใน tolerance</p>
      {P(a, setA, 'Start')}{P(b, setB, 'End')}
      <div className="actions"><button className="btn pri" onClick={() => {
        const pa = [len(a.x), len(a.y), len(a.z)], pb = [len(b.x), len(b.y), len(b.z)];
        if ([...pa, ...pb].some(v => v === null)) return useApp.getState().message('error', 'พิกัดไม่ถูกต้อง');
        const s = p.sections.find(q => q.id === sec); if (!s) return;
        apply(type === 'column' ? 'สร้างเสา' : 'สร้างคาน', q => { const r = (type === 'column' ? createColumnByCoords : createBeamByCoords)(q, pa as never, pb as never, { sectionId: s.id, materialId: s.materialId }); useApp.getState().message('success', `สร้าง ${r.id}`); return r.project; });
      }}>สร้าง</button></div>
    </Modal>
  );
}

// ------------------------------------------------------------------ move / copy
function MoveCopyDialog({ move }: { move: boolean }) {
  const sel = useApp(s => s.selection);
  const apply = useApp(s => s.apply);
  const L = du('structureLength');
  const ids = sel.filter(r => r.kind === 'member').map(r => r.id);
  const [d, setD] = useState({ x: '0', y: '0', z: '0' });
  const [n, setN] = useState('1');
  return (
    <Modal title={move ? 'Move Members' : 'Copy Members'}>
      {!ids.length ? <p className="note warn">เลือกเสา/คานก่อน (Select tool)</p> : <p className="note">{ids.length} ชิ้นส่วน: {ids.slice(0, 10).join(', ')}{ids.length > 10 ? ' …' : ''}</p>}
      <div className="row">{(['x', 'y', 'z'] as const).map(k => <label key={k}>Δ{k.toUpperCase()} ({L})<input value={d[k]} onChange={e => setD({ ...d, [k]: e.target.value })} /></label>)}{!move && <label>จำนวนชุด<input value={n} onChange={e => setN(e.target.value)} /></label>}</div>
      <p className="note">{move ? 'การย้ายจะสร้าง/snap จุดต่อปลายที่ตำแหน่งใหม่ จุดต่อเดิมที่ไม่มีชิ้นส่วนใช้แล้วจะถูกลบ ชิ้นส่วนที่ต่ออยู่กับจุดต่อเดิมจะไม่ถูกย้ายตาม' : 'สำเนาจะต่อกับจุดต่อที่มีอยู่แล้วในตำแหน่งปลายทาง (ภายใน tolerance)'}</p>
      <div className="actions"><button className="btn pri" disabled={!ids.length} onClick={() => {
        const dv = [len(d.x), len(d.y), len(d.z)];
        if (dv.some(v => v === null)) return useApp.getState().message('error', 'ระยะไม่ถูกต้อง');
        const cnt = parseNumber(n);
        if (!move && (cnt === null || !Number.isInteger(cnt) || cnt < 1 || cnt > 50)) return useApp.getState().message('error', 'จำนวนชุดต้องเป็นจำนวนเต็ม 1–50');
        const times = move ? 1 : cnt!;
        let made: string[] = [], skipped: string[] = [], kept: string[] = [], removed: string[] = [];
        const ok = apply(move ? `ย้าย ${ids.length} ชิ้น` : `คัดลอก ${ids.length} ชิ้น × ${times}`, q => {
          let cur = q;
          for (let k = 1; k <= times; k++) {
            const r = copyMembers(cur, ids, [dv[0]! * k, dv[1]! * k, dv[2]! * k], move);
            cur = r.project; made = made.concat(r.ids);
            skipped = skipped.concat(r.report.skippedDuplicates); kept = kept.concat(r.report.keptNodes); removed = removed.concat(r.report.removedNodes);
          }
          return cur;
        });
        if (ok) {
          const msg = useApp.getState().message;
          // Package 01.2 (C01, C02): report every skipped copy and every original node kept or removed
          if (skipped.length) msg('warning', `ไม่คัดลอก ${skipped.length} ชิ้น เพราะซ้ำกับชิ้นส่วนที่มีอยู่แล้ว: ${[...new Set(skipped)].join(', ')}`);
          if (kept.length) msg('warning', `จุดต่อเดิม ${kept.join(', ')} ไม่มีชิ้นส่วนเชื่อมแล้ว แต่เก็บไว้เพราะมีจุดรองรับ/ข้อมูล`);
          if (removed.length) msg('info', `ลบจุดต่อเดิมที่ไม่มีชิ้นส่วนและไม่มีข้อมูล: ${removed.join(', ')}`);
          msg('success', `${move ? 'ย้าย' : 'สร้างสำเนา'} ${made.length} ชิ้น`); if (!move) useApp.getState().select(made.map(id => ({ kind: 'member', id }))); useApp.getState().openDialog(null); }
      }}>{move ? 'Move' : 'Copy'}</button></div>
    </Modal>
  );
}

// ------------------------------------------------------------------ copy to stories (Package 01.4)
/** Revit "Paste Aligned to Selected Levels" / ETABS "Replicate → Story": copy the selection to other stories. */
function CopyToStoriesDialog() {
  const p = useApp(s => s.project);
  const sel = useApp(s => s.selection);
  const apply = useApp(s => s.apply);
  const ids = sel.filter(r => r.kind === 'member').map(r => r.id);
  const [pick, setPick] = useState<string[]>([]);
  // re-review M03: the reference story is chosen automatically (owner story) or by the user
  const [ref, setRef] = useState<string>('');
  let auto: string | null = null, from: string | null = null, err = '';
  try { if (ids.length) { auto = copyReference(p, ids).from.id; from = ref ? copyReference(p, ids, ref).from.id : auto; } } catch (e) { err = (e as Error).message; }
  const stories = sortedStories(p).filter(s => s.id !== from);
  const toggle = (id: string) => setPick(pick.includes(id) ? pick.filter(x => x !== id) : [...pick, id]);
  const name = (id: string) => p.stories.find(s => s.id === id)?.name ?? id;
  return (
    <Modal title="Copy to Stories">
      {!ids.length ? <p className="note warn">เลือกเสา/คานก่อน (Select tool)</p>
        : <p className="note">{ids.length} ชิ้นส่วน: {ids.slice(0, 10).join(', ')}{ids.length > 10 ? ' …' : ''}{from && <> · ชั้นต้นทาง <b>{name(from)}</b></>}</p>}
      {err && <p className="note warn">{err}</p>}
      {!!ids.length && <div className="row"><label>ชั้นอ้างอิง (ต้นทาง){' '}
        <select className="pedit" data-testid="copy-ref-story" value={ref} onChange={e => { setRef(e.target.value); setPick([]); }}>
          <option value="">อัตโนมัติ{auto ? ` (${name(auto)})` : ''}</option>
          {sortedStories(p).map(s => <option key={s.id} value={s.id}>{s.name} {fmt('structureLength', s.elevation)}</option>)}
        </select></label>
        <small className="note">ระยะเลื่อน = ระดับชั้นปลายทาง − ระดับชั้นอ้างอิง ใช้เมื่อชิ้นส่วนอยู่ต่ำกว่าชั้นฐานหรือไม่อยู่บนระดับชั้น</small></div>}
      <h4>ชั้นปลายทาง</h4>
      <div className="row">
        {stories.map(s => <label key={s.id}><input type="checkbox" aria-label={'story ' + s.name} checked={pick.includes(s.id)} onChange={() => toggle(s.id)} /> {s.name} <small>{fmt('structureLength', s.elevation)}</small></label>)}
        <button className="btn" onClick={() => setPick(pick.length === stories.length ? [] : stories.map(s => s.id))}>{pick.length === stories.length ? 'ไม่เลือกเลย' : 'เลือกทุกชั้น'}</button>
      </div>
      <p className="note">ตำแหน่งในแปลนเหมือนเดิม ระดับเลื่อนตามระยะระหว่างชั้น จุดต่อจะ snap กับจุดเดิมที่ปลายทาง ชิ้นส่วนที่มีอยู่แล้วจะถูกข้ามและแจ้งให้ทราบ ชั้นที่ทำให้จุดต่อไม่อยู่บนระดับชั้น (เช่น เสาเกินชั้นบนสุด) จะไม่ถูกคัดลอก</p>
      <div className="actions"><button className="btn pri" disabled={!ids.length || !pick.length || !!err} onClick={() => {
        let rep: ReturnType<typeof copyToStories>['report'] | null = null, made: string[] = [];
        const ok = apply(`คัดลอก ${ids.length} ชิ้น ไป ${pick.length} ชั้น`, q => { const r = copyToStories(q, ids, pick, ref || undefined); rep = r.report; made = r.ids; return r.project; });
        if (!ok || !rep) return;
        const r: ReturnType<typeof copyToStories>['report'] = rep;
        const msg = useApp.getState().message;
        for (const x of r.refused) msg('warning', `ไม่คัดลอกไป ${name(x.storyId)}: ${x.reason}`);
        for (const x of r.perStory) if (x.skippedDuplicates.length) msg('warning', `${name(x.storyId)}: ข้าม ${x.skippedDuplicates.length} ชิ้น เพราะมีชิ้นส่วนอยู่แล้ว`);
        msg('success', `คัดลอกไป ${r.perStory.map(x => `${name(x.storyId)} ${x.created.length} ชิ้น`).join(', ') || '— ไม่มี'}`);
        if (made.length) useApp.getState().select(made.map(id => ({ kind: 'member', id })));
        useApp.getState().openDialog(null);
      }}>Copy</button></div>
    </Modal>
  );
}

// ------------------------------------------------------------------ member schedule (Package 01.4)
/** Revit Schedules / ETABS Tables: every member, plus totals grouped by section. Geometry only. */
function ScheduleDialog() {
  const p = useApp(s => s.project);
  const select = useApp(s => s.select);
  const [filter, setFilter] = useState<'all' | 'column' | 'beam'>('all');
  const { rows, groups } = memberSchedule(p);
  const shown = rows.filter(r => filter === 'all' || r.type === filter);
  const L = du('structureLength'), V = du('volume');
  // review M01: never show a number for geometry validation rejects; label model quantities provisional
  const q = projectQuantities(p);
  const vol = (v: number, st: ScheduleRow['status']) => (st === 'invalid' ? 'Invalid' : st === 'pending' || !Number.isFinite(v) ? 'Pending' : fmt('volume', v));
  const wt = (v: number, st: ScheduleRow['status']) => (st === 'invalid' ? 'Invalid' : st === 'pending' || !Number.isFinite(v) ? 'Pending' : fmt('mass', v));
  const usage = (u: ScheduleRow['usage'], own = false) => (u === 'column' ? 'Column' : USAGE_LABEL[u] + (own ? ' · กำหนดเอง' : ''));
  const csv = () => {
    const num = (k: 'structureLength' | 'volume', v: number) => (Number.isFinite(v) ? toInput(k, v) : '');
    const status = (st: ScheduleRow['status']) => (st === 'ok' ? (q.status === 'blocked' ? 'blocked' : 'provisional') : st);
    const text = toCsv(['ID', 'Type', 'Usage', 'Story', 'Section', `Analytical length (${L})`, `Volume (${V})`, `Steel mass (${du('mass')})`, 'Quantity status'],
      shown.map(r => [r.id, r.type, usage(r.usage, r.usageOverridden), r.story, r.section, num('structureLength', r.length), r.status === 'ok' && q.status !== 'blocked' ? num('volume', r.volume) : '', r.status === 'ok' && q.status !== 'blocked' && Number.isFinite(r.weight) ? toInput('mass', r.weight) : '', status(r.status)]))
      + '\r\n' + toCsv(['# Model quantity from CIVILVERSE PRO: provisional, not verified, not a BOQ. Overlaps at joints are not deducted.' + (q.status === 'blocked' ? ` Model has ${q.errorCount} validation error(s): volumes withheld.` : '')], []);
    download('﻿' + text, (p.meta.name || 'project').replace(/[\\/:*?"<>|]+/g, '_') + '-member-schedule.csv', 'text/csv');
  };
  return (
    <Modal title="Member Schedule" wide>
      <div className="row">
        {(['all', 'column', 'beam'] as const).map(k => <button key={k} className={'btn' + (filter === k ? ' pri' : '')} onClick={() => setFilter(k)}>{k} ({k === 'all' ? rows.length : rows.filter(r => r.type === k).length})</button>)}
        <button className="btn" onClick={csv}>Export CSV</button>
      </div>
      <h4>สรุปตามหน้าตัด</h4>
      <table className="tbl" data-testid="schedule-groups"><thead><tr><th>Type</th><th>Section</th><th>จำนวน</th><th>ความยาวรวม ({L})</th><th>ปริมาตรรวม ({V})</th><th>น้ำหนักเหล็ก ({du('mass')})</th></tr></thead><tbody>
        {groups.filter(g => filter === 'all' || g.type === filter).map(g => (
          <tr key={g.type + g.sectionId}><td>{g.type}</td><td><button className="linkish" onClick={() => { select(selectSimilar(p, p.members.filter(m => m.type === g.type && m.sectionId === g.sectionId).slice(0, 1).map(m => m.id)).map(id => ({ kind: 'member', id }))); useApp.getState().openDialog(null); }}>{g.section}</button></td>
            <td className="num">{g.count}</td><td className="num">{fmt('structureLength', g.length)}</td><td className="num">{q.status === 'blocked' ? 'Blocked' : vol(g.volume, g.status)}</td><td className="num">{g.weight > 0 || Number.isNaN(g.weight) ? (q.status === 'blocked' ? 'Blocked' : wt(g.weight, g.status)) : '—'}</td></tr>
        ))}
      </tbody></table>
      <h4>รายการชิ้นส่วน</h4>
      <div style={{ maxHeight: '40vh', overflow: 'auto' }}><table className="tbl" data-testid="schedule-rows"><thead><tr><th>ID</th><th>Usage</th><th>Story</th><th>Section</th><th>Length</th><th>Volume</th><th>Steel mass</th></tr></thead><tbody>
        {shown.map(r => (
          <tr key={r.id}><td><button className="linkish" onClick={() => { select([{ kind: 'member', id: r.id }]); useApp.getState().openDialog(null); }}>{r.id}</button></td>
            <td>{usage(r.usage, r.usageOverridden)}</td><td>{r.story}</td><td>{r.section}</td><td className="num">{fmt('structureLength', r.length)}</td><td className="num">{vol(r.volume, r.status)}</td><td className="num">{Number.isNaN(r.weight) && r.status === 'ok' ? '—' : wt(r.weight, r.status)}</td></tr>
        ))}
      </tbody></table></div>
      {(p.footings.length > 0 || p.piles.length > 0) && <FoundationSchedule blocked={q.status === 'blocked'} />}
      {p.slabs.length > 0 && <SlabSchedule blocked={q.status === 'blocked'} />}
      {q.status === 'blocked' && <p className="note" data-testid="schedule-blocked">⚠ โมเดลมี Validation Error {q.errorCount} รายการ — ยอดรวมถูกระงับจนกว่าจะแก้ (ชิ้นที่ Invalid ไม่แสดงปริมาตร)</p>}
      <p className="note">Length = ความยาว analytical (จุดต่อถึงจุดต่อ) · ปริมาตร = พื้นที่หน้าตัด × ความยาวสุทธิของชิ้นส่วนจริง (รวม level offset หัก end offset) เป็นปริมาณจากโมเดลแบบ provisional ยังไม่หักส่วนที่ซ้อนกันที่จุดต่อ ใช้ตรวจโมเดลเท่านั้น ไม่ใช่ BOQ · Usage จำแนกจากการเชื่อมต่อของโมเดล ไม่ใช่ผลวิเคราะห์</p>
    </Modal>
  );
}

// ------------------------------------------------------------------ library
function MaterialDialog() {
  const p = useApp(s => s.project);
  const apply = useApp(s => s.apply);
  const select = useApp(s => s.select);
  const [kind, setKind] = useState<Material['kind']>('concrete');
  const S = (v: string) => fromInput('stress', v, du('stress'));
  const [f, setF] = useState({ name: '', grade: '', a: '', b: '', E: '' });
  const SU = du('stress');
  const create = () => {
    const base = { name: f.name || 'New material', density: kind === 'concrete' ? 2400 : 7850, source: SAMPLE_SOURCE, sample: true };
    const a = S(f.a), b = S(f.b), E = S(f.E);
    if (a === null || E === null || (kind !== 'concrete' && b === null)) return useApp.getState().message('error', 'กรอกค่ากำลังและ E ให้ครบ');
    const m = kind === 'concrete' ? { ...base, kind, fc: a, E, poisson: 0.2, thermal: 1e-5 }
      : kind === 'rebar' ? { ...base, kind, grade: f.grade || 'custom', fy: a, fu: b!, E }
      : { ...base, kind, grade: f.grade || 'custom', fy: a, fu: b!, E, poisson: 0.3 };
    apply('เพิ่มวัสดุ', q => addMaterial(q, m as never));
  };
  return (
    <Modal title="Material Library" wide>
      <table className="tbl"><thead><tr><th>ID</th><th>Name</th><th>Kind</th><th>Strength</th><th>E</th><th>Source</th><th>Used</th><th /></tr></thead><tbody>
        {p.materials.map(m => {
          const u = materialUsage(p, m.id);
          return (
            <tr key={m.id}><td>{m.id}</td><td><button className="linkish" onClick={() => { select([{ kind: 'material', id: m.id }]); useApp.getState().openDialog(null); }}>{m.name}</button></td><td>{m.kind}</td>
              <td className="num">{m.kind === 'concrete' ? `fc′ ${fmt('stress', m.fc)}` : `fy ${fmt('stress', m.fy)}`}</td><td className="num">{fmt('stress', m.E)}</td><td>{m.sample ? <em className="tag">sample</em> : <small>{m.source}</small>}</td>
              <td className="num">{materialUseCount(u)}</td>
              <td className="nowrap"><button className="mini" title="Copy" onClick={() => apply('คัดลอกวัสดุ', q => copyMaterial(q, m.id))}>⧉</button><button className="mini" title="Delete" onClick={() => apply('ลบวัสดุ', q => deleteMaterial(q, m.id))}>✕</button></td></tr>
          );
        })}
      </tbody></table>
      <p className="note">ค่าตัวอย่างระบุ Sample Data ไม่ได้อ้างว่าเป็นไปตามมาตรฐานวิศวกรรมไทย · แก้ค่าได้ที่ Properties panel (คลิกชื่อวัสดุ)</p>
      <h4>เพิ่มวัสดุ ({SU})</h4>
      <div className="row">
        <select value={kind} onChange={e => setKind(e.target.value as never)}><option value="concrete">Concrete</option><option value="rebar">Reinforcing Steel</option><option value="steel">Structural Steel</option></select>
        <input placeholder="Name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
        {kind !== 'concrete' && <input placeholder="Grade" value={f.grade} onChange={e => setF({ ...f, grade: e.target.value })} />}
        <input placeholder={kind === 'concrete' ? "fc′" : 'fy'} value={f.a} onChange={e => setF({ ...f, a: e.target.value })} />
        {kind !== 'concrete' && <input placeholder="fu" value={f.b} onChange={e => setF({ ...f, b: e.target.value })} />}
        <input placeholder="E" value={f.E} onChange={e => setF({ ...f, E: e.target.value })} />
        <button className="btn" onClick={create}>เพิ่ม</button>
      </div>
    </Modal>
  );
}

function SectionDialog() {
  const p = useApp(s => s.project);
  const apply = useApp(s => s.apply);
  const select = useApp(s => s.select);
  const [shape, setShape] = useState<SectionShape>('rect');
  const [name, setName] = useState('');
  // section dimensions use their own kind (schema v3); the defaults are 300 × 600 mm shown in that unit
  const [dims, setDims] = useState<Record<string, string>>(() => ({ b: toInput('sectionLength', 300), h: toInput('sectionLength', 600) }));
  const [mat, setMat] = useState(p.materials.find(m => m.kind === 'concrete')?.id ?? p.materials[0]?.id ?? '');
  const L = du('sectionLength');
  const secLen = (t: string) => fromInput('sectionLength', t, L);
  return (
    <Modal title="Section Library" wide>
      <table className="tbl"><thead><tr><th>ID</th><th>Name</th><th>Shape</th><th>Size</th><th>Material</th><th>Status</th><th>Provenance</th><th>Used</th><th /></tr></thead><tbody>
        {p.sections.map(s => (
          <tr key={s.id}><td>{s.id}</td><td><button className="linkish" onClick={() => { select([{ kind: 'section', id: s.id }]); useApp.getState().openDialog(null); }}>{s.name}</button></td><td>{s.shape}</td><td>{secSize(s)}</td><td>{p.materials.find(m => m.id === s.materialId)?.name ?? s.materialId}</td>
            <td>{(() => { const r = computeSectionProps(s); return r.status === 'ok' ? 'OK' : r.status === 'pending' ? <em className="tag warn">Pending</em> : <em className="tag warn">Invalid</em>; })()}</td><td data-testid={'sec-prov-' + s.id}>{(() => { const v = sectionProvenance(s); return <em className={'tag' + (v === 'verified' ? '' : ' warn')} title={s.source}>{SECTION_PROVENANCE_LABEL[v]}</em>; })()}</td><td className="num">{p.members.filter(m => m.sectionId === s.id).length}</td>
            <td className="nowrap"><button className="mini" title="Copy" onClick={() => apply('คัดลอกหน้าตัด', q => copySection(q, s.id))}>⧉</button><button className="mini" title="Delete" onClick={() => apply('ลบหน้าตัด', q => deleteSection(q, s.id))}>✕</button></td></tr>
        ))}
      </tbody></table>
      <h4>เพิ่มหน้าตัด ({L})</h4>
      <div className="row">
        <label>เลือกจากตารางเหล็ก <select className="pedit" data-testid="sec-table" value="" onChange={e => {
          const row = STEEL_TABLE.find(r => r.name === e.target.value);
          if (!row) return;
          setShape(row.shape); setName(row.name);
          setDims(Object.fromEntries(Object.entries(row.dims).map(([k, v]) => [k, toInput('sectionLength', v)])));
          const st = p.materials.find(m => m.kind === 'steel'); if (st) setMat(st.id);
        }}><option value="">— เลือกขนาด —</option>{[...new Set(STEEL_TABLE.map(r => r.group))].map(g => <optgroup key={g} label={g}>{STEEL_TABLE.filter(r => r.group === g).map(r => <option key={r.name} value={r.name}>{r.name}</option>)}</optgroup>)}</select></label>
        <small className="tag">sample</small>
      </div>
      <div className="row">
        <select data-testid="sec-shape" value={shape} onChange={e => { const sh = e.target.value as SectionShape; setShape(sh); setDims(Object.fromEntries(SHAPE_INFO[sh].dims.map(k => [k, '']))); }}>{SECTION_SHAPES.map(s => <option key={s} value={s}>{SHAPE_INFO[s].label}{SHAPE_INFO[s].supported ? '' : ' — Pending'}</option>)}</select>
        <input placeholder="Name" data-testid="sec-name" value={name} onChange={e => setName(e.target.value)} />
        {SHAPE_INFO[shape].dims.map(k => <input key={k} placeholder={k} data-testid={'sec-dim-' + k} style={{ width: 70 }} value={dims[k] ?? ''} onChange={e => setDims({ ...dims, [k]: e.target.value })} />)}
        <select data-testid="sec-material" value={mat} onChange={e => setMat(e.target.value)}>{p.materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <button className="btn" data-testid="sec-add" onClick={() => {
          const d: Record<string, number> = {};
          for (const k of SHAPE_INFO[shape].dims) { const v = secLen(dims[k] ?? ''); if (v === null) return useApp.getState().message('error', `${k} ไม่ถูกต้อง`); d[k] = v; }
          // schema v8 (review M-06): a section is sample data when it is exactly a row of the sample steel table
          const row = STEEL_TABLE.find(r => r.shape === shape && Object.keys(r.dims).length === Object.keys(d).length && Object.entries(r.dims).every(([k, v]) => d[k] === v));
          const prov = row ? { source: STEEL_TABLE_SOURCE, sample: true } : { source: '', sample: false };
          apply('เพิ่มหน้าตัด', q => addSection(q, { name: name || `${shape} ${Object.values(d).join('x')}`, shape, dims: d, materialId: mat, ...prov }));
        }}>เพิ่ม</button>
      </div>
      {STEEL_SHAPES.has(shape) && <p className="note">หน้าตัดเหล็ก: คุณสมบัติคำนวณจากขนาด ไม่รวมรัศมีมุม/fillet (ค่าต่างจากตารางผู้ผลิตเล็กน้อย) · มุมเหล็กฉากคิดรอบแกนเรขาคณิต ไม่ใช่แกนหลัก · shear center ของหน้าตัดไม่สมมาตรยังไม่คำนวณ · ตารางขนาด: {STEEL_TABLE_SOURCE}</p>}
    </Modal>
  );
}

// ------------------------------------------------------------------ validation + about
function ValidationDialog() {
  const issues = useApp(s => s.issues);
  const select = useApp(s => s.select);
  const [f, setF] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const shown = issues.filter(i => f === 'all' || i.severity === f);
  return (
    <Modal title="Validation Results" wide>
      <div className="row">{(['all', 'error', 'warning', 'info'] as const).map(k => <button key={k} className={'btn' + (f === k ? ' pri' : '')} onClick={() => setF(k)}>{k} ({k === 'all' ? issues.length : issues.filter(i => i.severity === k).length})</button>)}</div>
      <div className="vlist">
        {shown.length === 0 && <p className="note">ไม่พบปัญหา</p>}
        {shown.map(i => (
          <button key={i.key} className={'vitem ' + i.severity} onClick={() => {
            const refs = i.refs.filter(r => r.kind === 'node' || r.kind === 'member' || r.kind === 'material' || r.kind === 'section' || r.kind === 'story' || r.kind === 'grid' || r.kind === 'footing' || r.kind === 'pile' || r.kind === 'slab') as never[];
            if (refs.length) { select(refs); useApp.getState().openDialog(null); useApp.getState().message('info', `เลือก ${refs.length} รายการจาก ${i.code}`); }
          }}>
            <b>{i.severity.toUpperCase()}</b> <code>{i.code}</code> {i.message}
          </button>
        ))}
      </div>
    </Modal>
  );
}

function AboutDialog() {
  return (
    <Modal title="About CIVILVERSE PRO">
      <p><b>CIVILVERSE PRO — Thailand Edition</b><br />Module 02 Structural Modeling · Development Package 01 (Core Foundation) · v0.1.0</p>
      <p className="note">Package 01 ครอบคลุมการสร้างโมเดลเสาและคานเท่านั้น ยังไม่มีการวิเคราะห์โครงสร้างหรือการออกแบบ เมนูที่ระบุ Coming Soon ยังไม่ได้พัฒนา</p>
      <p className="note">ผลลัพธ์และค่าตัวอย่างทั้งหมดต้องให้วิศวกรผู้รับผิดชอบตรวจสอบก่อนนำไปใช้งานจริง</p>
    </Modal>
  );
}

export default function Dialogs() {
  const d = useApp(s => s.dialog);
  switch (d) {
    case 'new': return <NewProjectDialog />;
    case 'units': return <UnitsDialog />;
    case 'grid': return <GridDialog />;
    case 'story': return <StoryDialog />;
    case 'node': return <NodeDialog />;
    case 'member': return <MemberDialog />;
    case 'move': return <MoveCopyDialog move />;
    case 'copy': return <MoveCopyDialog move={false} />;
    case 'material': return <MaterialDialog />;
    case 'section': return <SectionDialog />;
    case 'validation': return <ValidationDialog />;
    case 'about': return <AboutDialog />;
    case 'merge': return <MergePreviewDialog />;
    case 'copyStories': return <CopyToStoriesDialog />;
    case 'schedule': return <ScheduleDialog />;
    case 'foundation': return <FoundationDialog />;
    case 'asBuilt': return <AsBuiltDialog />;
    case 'slab': return <SlabDialog />;
    case 'opening': return <OpeningDialog />;
    case 'roofTruss': return <RoofTrussDialog />;
    case 'rafterRoof': return <RafterRoofDialog />;
    default: return null;
  }
}

/**
 * Package 01.2 (C03): merging duplicate nodes always goes through this preview. Every
 * node cluster, every member that would be removed and every conflict (different
 * section, material, type, rotation, offsets, release, restraint or metadata) is shown;
 * the user chooses what to keep for each conflict before anything is deleted.
 */
function MergePreviewDialog() {
  const p = useApp(s => s.project);
  const apply = useApp(s => s.apply);
  const pv = previewMerge(p);
  const [res, setRes] = useState<MergeResolution>({ members: {}, nodes: {} });
  const memberById = new Map(p.members.map(m => [m.id, m]));
  const nodeById = new Map(p.nodes.map(n => [n.id, n]));
  const open = pv.memberConflicts.filter(c => !res.members[c.key]).length + pv.nodeConflicts.filter(c => !res.nodes[c.kept]).length;
  const run = () => {
    let rep: ReturnType<typeof mergeDuplicateNodes>['report'] | null = null;
    const ok = apply('รวมจุดต่อซ้ำ', q => { const r = mergeDuplicateNodes(q, q.settings.mergeTolerance, res); rep = r.report; return r.project; });
    const r = rep as ReturnType<typeof mergeDuplicateNodes>['report'] | null;
    if (!ok || !r) return;
    const msg = useApp.getState().message;
    msg('success', `รวมจุดต่อ ${r.merged.reduce((a, g) => a + g.removed.length, 0)} จุด` + (r.removedMembers.length ? `, ลบชิ้นส่วน ${r.removedMembers.join(', ')}` : ''));
    useApp.getState().openDialog(null);
  };
  const mdesc = (id: string) => { const m = memberById.get(id); return m ? `${m.id} · ${m.type} · ${m.sectionId} · ${m.materialId} · rot ${(m.rotation * 180 / Math.PI).toFixed(1)}° · off ${m.offsets.start}/${m.offsets.end}` : id; };
  const ndesc = (id: string) => { const n = nodeById.get(id); return n ? `${n.id} · support ${n.restraintId ?? '—'} · ${JSON.stringify(n.metadata)}` : id; };
  return (
    <Modal title="Merge Duplicate Nodes — Preview" wide>
      <p className="hint">Tolerance {pv.tolerance} mm · ยังไม่มีการเปลี่ยนแปลงข้อมูลจนกว่าจะกด “รวมจุดต่อ”</p>
      {!pv.clusters.length ? <p>ไม่พบจุดต่อซ้ำ</p> : <>
        <h4>จุดต่อที่จะรวม ({pv.clusters.length} กลุ่ม)</h4>
        <ul className="plist">{pv.clusters.map(c => <li key={c.kept}>เก็บ {c.kept} ← รวม {c.removed.join(', ')}</li>)}</ul>
        {pv.zeroLengthMembers.length > 0 && <p className="warn">ชิ้นส่วนที่จะยาวเป็นศูนย์และถูกลบ: {pv.zeroLengthMembers.join(', ')}</p>}
        {pv.duplicateMembers.filter(d => !pv.memberConflicts.some(c => c.key === d.key)).map(d => <p key={d.key} className="hint">ชิ้นส่วนซ้ำที่ข้อมูลเหมือนกัน: เก็บ {d.memberIds[0]} ลบ {d.memberIds.slice(1).join(', ')}</p>)}
        {pv.memberConflicts.length > 0 && <h4>ชิ้นส่วนซ้อนกันที่ข้อมูลต่างกัน — เลือกชิ้นที่จะเก็บ</h4>}
        {pv.memberConflicts.map(c => (
          <fieldset key={c.key} className="conflict" data-testid="member-conflict">
            <legend>ต่างกันที่: {c.differences.join(', ')}</legend>
            {c.memberIds.map(id => <label key={id}><input type="radio" name={'m' + c.key} checked={res.members[c.key] === id} onChange={() => setRes({ ...res, members: { ...res.members, [c.key]: id } })} /> {mdesc(id)}</label>)}
          </fieldset>
        ))}
        {pv.nodeConflicts.length > 0 && <h4>จุดต่อที่จุดรองรับ/ข้อมูลต่างกัน — เลือกข้อมูลที่จะใช้</h4>}
        {pv.nodeConflicts.map(c => (
          <fieldset key={c.kept} className="conflict" data-testid="node-conflict">
            <legend>ต่างกันที่: {c.differences.join(', ')}</legend>
            {c.nodes.map(id => <label key={id}><input type="radio" name={'n' + c.kept} checked={res.nodes[c.kept] === id} onChange={() => setRes({ ...res, nodes: { ...res.nodes, [c.kept]: id } })} /> {ndesc(id)}</label>)}
          </fieldset>
        ))}
      </>}
      <div className="actions">
        <button className="btn" onClick={() => useApp.getState().openDialog(null)}>ยกเลิก</button>
        <button className="btn pri" disabled={!pv.clusters.length || open > 0} onClick={run}>{open > 0 ? `ยังต้องเลือกอีก ${open} รายการ` : 'รวมจุดต่อ'}</button>
      </div>
    </Modal>
  );
}
// ------------------------------------------------------------------ foundations (Package 01.6)
/** Create pile caps or spread footings under column bases (selected nodes/columns, or all). */
function FoundationDialog() {
  const p = useApp(s => s.project);
  const sel = useApp(s => s.selection);
  const apply = useApp(s => s.apply);
  const bases = columnBaseNodes(p);
  const selNodes = [...new Set([
    ...sel.filter(r => r.kind === 'node').map(r => r.id),
    ...sel.filter(r => r.kind === 'member').map(r => p.members.find(m => m.id === r.id)).filter(m => m?.type === 'column').map(m => m!.startNode),
  ])].filter(id => bases.includes(id));
  const [scope, setScope] = useState<'selected' | 'all'>(selNodes.length ? 'selected' : 'all');
  const [kind, setKind] = useState<FootingKind>('pileCap');
  // defaults in the user's display units (values are SAMPLE sizes)
  const [f, setF] = useState(() => ({ B: '', L: '', H: toInput('sectionLength', 600), pileType: 'drivenSquare' as PileType, size: toInput('sectionLength', 220), length: toInput('structureLength', 12000), count: '4', spacing: '' }));
  const L = du('structureLength'), SL = du('sectionLength');
  const concrete = p.materials.filter(m => m.kind === 'concrete');
  const [mat, setMat] = useState(concrete[0]?.id ?? '');
  const targets = scope === 'all' ? bases : selNodes;
  const already = targets.filter(id => p.footings.some(x => x.columnNodeId === id)).length;
  const num = (dim: 'structureLength' | 'sectionLength', v: string) => (v.trim() === '' ? undefined : fromInput(dim, v, du(dim)) ?? NaN);
  const run = () => {
    const piles = kind === 'pileCap' ? { type: f.pileType, size: num('sectionLength', f.size)!, length: num('structureLength', f.length)!, count: Number(f.count), spacing: num('sectionLength', f.spacing) } : undefined;
    let made: string[] = [], skipped: string[] = [];
    const ok = apply(`สร้างฐานราก ${targets.length} ตำแหน่ง`, q => {
      const r = createFootings(q, targets, { kind, B: num('sectionLength', f.B), L: num('sectionLength', f.L), H: num('sectionLength', f.H)!, materialId: mat, piles });
      made = r.footingIds; skipped = r.skipped; return r.project;
    });
    if (!ok) return;
    const msg = useApp.getState().message;
    if (skipped.length) msg('warning', `ข้าม ${skipped.length} ตำแหน่งที่มีฐานรากอยู่แล้ว`);
    msg('success', `สร้างฐานราก ${made.length} ตัว`);
    if (made.length) useApp.getState().select(made.map(id => ({ kind: 'footing' as const, id })));
    useApp.getState().openDialog(null);
  };
  const T = (k: keyof typeof f, label: string, unit: string, ph = '') => <label>{label} <input className="pedit" data-testid={'fd-' + k} value={f[k]} placeholder={ph} onChange={e => setF({ ...f, [k]: e.target.value })} style={{ width: 80 }} /> {unit}</label>;
  return (
    <Modal title="Foundation — ฐานราก">
      <div className="row">
        <label><input type="radio" checked={scope === 'selected'} disabled={!selNodes.length} onChange={() => setScope('selected')} /> โคนเสาที่เลือก ({selNodes.length})</label>
        <label><input type="radio" checked={scope === 'all'} onChange={() => setScope('all')} /> โคนเสาทั้งหมด ({bases.length})</label>
      </div>
      {already > 0 && <p className="note warn">{already} ตำแหน่งมีฐานรากอยู่แล้ว จะถูกข้าม</p>}
      <div className="row">
        <label><input type="radio" checked={kind === 'pileCap'} onChange={() => setKind('pileCap')} /> {FOOTING_KIND_LABEL.pileCap}</label>
        <label><input type="radio" checked={kind === 'spread'} onChange={() => setKind('spread')} /> {FOOTING_KIND_LABEL.spread}</label>
      </div>
      <h4>ฐานราก</h4>
      <div className="row">{T('B', 'B', SL, kind === 'pileCap' ? 'อัตโนมัติ' : '')}{T('L', 'L', SL, kind === 'pileCap' ? 'อัตโนมัติ' : '')}{T('H', 'H (หนา)', SL)}
        <label>วัสดุ <select className="pedit" value={mat} onChange={e => setMat(e.target.value)}>{concrete.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label></div>
      {kind === 'pileCap' && <>
        <h4>เสาเข็ม</h4>
        <div className="row">
          <label>ชนิด <select className="pedit" data-testid="fd-pileType" value={f.pileType} onChange={e => setF({ ...f, pileType: e.target.value as PileType })}>{(Object.keys(PILE_TYPE_LABEL) as PileType[]).map(k => <option key={k} value={k}>{PILE_TYPE_LABEL[k]}</option>)}</select></label>
          {T('size', f.pileType === 'bored' ? 'Ø' : 'ขนาด', SL)}{T('length', 'ยาว', L)}
          <label>จำนวน <select className="pedit" data-testid="fd-count" value={f.count} onChange={e => setF({ ...f, count: e.target.value })}>{[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n} ต้น</option>)}</select></label>
          {T('spacing', 'ระยะห่าง', SL, `${FOUNDATION_RULES.minSpacingFactor}×ขนาด`)}
        </div>
        <p className="note">B × L ว่างไว้ = คำนวณจากรูปแบบกลุ่มเข็ม + ระยะขอบ {FOUNDATION_RULES.capEdgeFactor}×ขนาดเข็ม · หัวเข็มฝังในฐานราก {FOUNDATION_RULES.headEmbedment} มม. · ค่าระยะห่าง/ระยะขอบเป็น<b>ค่าตัวอย่าง</b> ยังไม่ได้ตรวจกับมาตรฐาน</p>
      </>}
      <p className="note">ฐานรากวางที่โคนเสา หลังฐานรากเสมอระดับโคนเสา · คานคอดิน: ใช้คำสั่ง Beam บนชั้นฐาน · ยังไม่มีการคำนวณกำลังรับน้ำหนักเข็ม (Package 02)</p>
      <div className="actions"><button className="btn pri" data-testid="fd-create" disabled={!targets.length || !mat} onClick={run}>สร้างฐานราก</button></div>
    </Modal>
  );
}

/**
 * Surveyed (as-built) pile positions: paste a list `pile id, dx, dy` (deviation from the design
 * position) or `pile id, x, y` (surveyed coordinates). The piles move to where they really are.
 */
function AsBuiltDialog() {
  const p = useApp(s => s.project);
  const apply = useApp(s => s.apply);
  const [mode, setMode] = useState<'offset' | 'xy'>('offset');
  const [text, setText] = useState('');
  const [date, setDate] = useState('');
  const U = du('sectionLength');
  const parsed = parseAsBuiltList(text, mode, v => fromInput('sectionLength', String(v), U) ?? NaN);
  const unknown = parsed.inputs.filter(i => !p.piles.some(q => q.id === i.pileId)).map(i => i.pileId);
  const errors = [...parsed.errors, ...asBuiltRangeErrors(p, parsed.inputs)];
  const run = () => {
    const ok = apply(`บันทึกตำแหน่งเข็มจริง ${parsed.inputs.length} ต้น`, q => setPilesAsBuilt(q, parsed.inputs.map(i => ({ ...i, surveyedAt: date }))));
    if (!ok) return;
    useApp.getState().message('success', `บันทึกตำแหน่งจริงของเสาเข็ม ${parsed.inputs.length} ต้นแล้ว — เข็มย้ายไปตำแหน่งจริงในโมเดล`);
    useApp.getState().select(parsed.inputs.map(i => ({ kind: 'pile' as const, id: i.pileId })));
    useApp.getState().openDialog(null);
  };
  return (
    <Modal title="Pile As-built — ตำแหน่งเสาเข็มจริง">
      <div className="row">
        <label><input type="radio" checked={mode === 'offset'} onChange={() => setMode('offset')} /> ค่าเยื้องจากตำแหน่งตามแบบ (dx, dy)</label>
        <label><input type="radio" checked={mode === 'xy'} onChange={() => setMode('xy')} /> พิกัดที่สำรวจได้ (x, y)</label>
      </div>
      <p className="note">วางรายการจากผลสำรวจ บรรทัดละ 1 ต้น: <code>รหัสเข็ม, {mode === 'offset' ? 'dx, dy' : 'x, y'}</code> หน่วย {U} (คั่นด้วย , หรือ tab หรือเว้นวรรค) · บรรทัดที่ขึ้นต้นด้วย # ถูกข้าม</p>
      <textarea className="pedit" data-testid="asbuilt-text" rows={8} style={{ width: '100%', fontFamily: 'monospace' }} value={text} placeholder={mode === 'offset' ? 'P-001, 60, -40\nP-002, 120, 0' : 'P-001, 4060, 4960'} onChange={e => setText(e.target.value)} />
      <div className="row"><label>วันที่สำรวจ <input className="pedit" value={date} placeholder="2026-12-11" onChange={e => setDate(e.target.value)} /></label></div>
      {errors.map(e => <p key={e} className="note warn" data-testid="asbuilt-error">{e}</p>)}
      {unknown.length > 0 && <p className="note warn">ไม่พบเสาเข็ม: {unknown.join(', ')}</p>}
      <p className="note">อ่านได้ {parsed.inputs.length} ต้น · ตำแหน่งจริงใช้กับภาพ, ระยะห่าง/ระยะขอบ และค่าเยื้องศูนย์ของกลุ่มเข็ม · ตำแหน่งตามแบบยังเก็บไว้</p>
      <div className="actions"><button className="btn pri" data-testid="asbuilt-apply" disabled={!parsed.inputs.length || !!errors.length || !!unknown.length} onClick={run}>บันทึก</button></div>
    </Modal>
  );
}

/** Package 01.6: footings and piles in the schedule (volumes provisional, withheld when blocked). */
function FoundationSchedule({ blocked }: { blocked: boolean }) {
  const p = useApp(s => s.project);
  const select = useApp(s => s.select);
  const fq = foundationQuantities(p);
  const V = du('volume'), L = du('structureLength');
  const vol = (v: number) => (blocked ? 'Blocked' : fmt('volume', v));
  const csv = () => {
    const rows: (string | number)[][] = [
      ...p.footings.map(f => [f.id, f.kind, toInput('sectionLength', f.size.B), toInput('sectionLength', f.size.L), toInput('sectionLength', f.size.H), '', '', '', '', blocked ? '' : toInput('volume', footingVolume(f))]),
      ...p.piles.map(x => { const d = pileDeviation(x); return [x.id, x.type, '', '', '', toInput('sectionLength', x.size), toInput('structureLength', x.length), x.footingId ?? '', d ? toInput('sectionLength', d.d) : '', blocked ? '' : toInput('volume', pileVolume(x))]; }),
    ];
    const text = toCsv(['ID', 'Kind', `B (${du('sectionLength')})`, `L (${du('sectionLength')})`, `H (${du('sectionLength')})`, `Pile size (${du('sectionLength')})`, `Pile length (${L})`, 'Footing', `As-built deviation (${du('sectionLength')})`, `Volume (${V})`], rows)
      + '\r\n' + toCsv(['# Model quantity from CIVILVERSE PRO: provisional, not verified, not a BOQ.' + (blocked ? ' Model has validation errors: volumes withheld.' : '')], []);
    download('\ufeff' + text, (p.meta.name || 'project').replace(/[\\/:*?"<>|]+/g, '_') + '-foundation-schedule.csv', 'text/csv');
  };
  return (
    <>
      <h4>ฐานรากและเสาเข็ม <button className="btn" onClick={csv}>Export CSV</button></h4>
      <table className="tbl" data-testid="schedule-foundations"><thead><tr><th>รายการ</th><th>จำนวน</th><th>ความยาวรวม ({L})</th><th>ปริมาตรรวม ({V})</th></tr></thead><tbody>
        <tr><td><button className="linkish" onClick={() => { select(p.footings.map(f => ({ kind: 'footing' as const, id: f.id }))); useApp.getState().openDialog(null); }}>ฐานราก</button></td><td className="num">{p.footings.length}</td><td></td><td className="num">{vol(fq.footingVolume)}</td></tr>
        <tr><td><button className="linkish" onClick={() => { select(p.piles.map(x => ({ kind: 'pile' as const, id: x.id }))); useApp.getState().openDialog(null); }}>เสาเข็ม</button></td><td className="num">{p.piles.length}</td><td className="num">{fmt('structureLength', fq.pileLength)}</td><td className="num">{vol(fq.pileVolume)}</td></tr>
      </tbody></table>
    </>
  );
}

// ------------------------------------------------------------------ slabs (Package 01.7)
const m2 = (mm2: number) => `${(mm2 / UNIT_TABLE.area['m²']).toFixed(2)} m²`;

/**
 * Create slabs on a story: click grid bays on the plan (bays with beams on all four sides are
 * marked), or paste a polygon. Kinds: on ground, cast-in-place, precast planks + topping.
 */
function SlabDialog() {
  const p = useApp(s => s.project);
  const apply = useApp(s => s.apply);
  const stories = sortedStories(p);
  const [storyId, setStoryId] = useState(p.view.activeStoryId && stories.some(s => s.id === p.view.activeStoryId) ? p.view.activeStoryId : stories[0]?.id ?? '');
  const [kind, setKind] = useState<SlabKind>(storyId === stories[0]?.id ? 'onGround' : 'castInPlace');
  const [mode, setMode] = useState<'bays' | 'polygon'>('bays');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [f, setF] = useState(() => ({ thickness: toInput('sectionLength', SLAB_DEFAULTS[kind].thickness), topping: toInput('sectionLength', SLAB_DEFAULTS.precast.topping), offset: toInput('sectionLength', 0), span: 'x' as 'x' | 'y', poly: '' }));
  const concrete = p.materials.filter(m => m.kind === 'concrete');
  const [mat, setMat] = useState(concrete[0]?.id ?? '');
  const SL = du('sectionLength'), L = du('structureLength');
  const bays = storyId ? slabBays(p, storyId) : [];
  const poly = parsePointList(f.poly, v => fromInput('structureLength', String(v), L) ?? NaN);
  const numS = (v: string) => fromInput('sectionLength', v, SL) ?? NaN;
  const setK = (k: SlabKind) => { setKind(k); setF({ ...f, thickness: toInput('sectionLength', SLAB_DEFAULTS[k].thickness) }); };
  const toggle = (k: string) => { const n = new Set(picked); if (n.has(k)) n.delete(k); else n.add(k); setPicked(n); };
  const opts = () => ({ kind, thickness: numS(f.thickness), topping: kind === 'precast' ? numS(f.topping) : 0, levelOffset: numS(f.offset), spanAngle: f.span === 'x' ? 0 : Math.PI / 2, materialId: mat });
  const run = () => {
    if (!canCreate) return;
    let made: string[] = [], skipped: string[] = [];
    const ok = apply(`สร้างพื้น`, q => {
      if (mode === 'bays') { const r = createSlabsFromBays(q, storyId, [...picked], opts()); made = r.slabIds; skipped = r.skipped; return r.project; }
      const r = createSlabs(q, storyId, [poly.points], opts()); made = r.slabIds; return r.project;
    });
    if (!ok) return;
    const msg = useApp.getState().message;
    if (skipped.length) msg('warning', `ข้าม ${skipped.length} ช่องที่มีพื้นอยู่แล้ว: ${skipped.join(', ')}`);
    msg('success', `สร้างพื้น ${made.length} แผ่น`);
    if (made.length) useApp.getState().select(made.map(id => ({ kind: 'slab' as const, id })));
    useApp.getState().openDialog(null);
  };
  // plan picker (SVG, plan Y up)
  const [x0, x1] = finiteRange(bays.flatMap(b => b.polygon.map(q => q.x))) ?? [0, 1], [y0, y1] = finiteRange(bays.flatMap(b => b.polygon.map(q => q.y))) ?? [0, 1];
  const W = 420, H = bays.length ? Math.max(120, Math.min(320, (W * (y1 - y0)) / Math.max(1, x1 - x0))) : 120, pad = 8;
  const sx = (x: number) => pad + ((x - x0) / Math.max(1, x1 - x0)) * (W - 2 * pad), sy = (y: number) => H - pad - ((y - y0) / Math.max(1, y1 - y0)) * (H - 2 * pad);
  const canCreate = !!storyId && !!mat && (mode === 'bays' ? picked.size > 0 : poly.points.length >= 3 && !poly.errors.length);
  return (
    <Modal title="Slab — พื้น" wide>
      <div className="row">
        <label>ชั้น <select className="pedit" data-testid="slab-story" value={storyId} onChange={e => { setStoryId(e.target.value); setPicked(new Set()); }}>{stories.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        {(Object.keys(SLAB_KIND_LABEL) as SlabKind[]).map(k => <label key={k}><input type="radio" data-testid={'slab-kind-' + k} checked={kind === k} onChange={() => setK(k)} /> {SLAB_KIND_LABEL[k]}</label>)}
      </div>
      <div className="row">
        <label>{kind === 'precast' ? 'แผ่นพื้นหนา' : 'หนา'} <input className="pedit" data-testid="slab-thickness" style={{ width: 70 }} value={f.thickness} onChange={e => setF({ ...f, thickness: e.target.value })} /> {SL}</label>
        {kind === 'precast' && <label>Topping <input className="pedit" data-testid="slab-topping" style={{ width: 70 }} value={f.topping} onChange={e => setF({ ...f, topping: e.target.value })} /> {SL}</label>}
        {kind === 'precast' && <label>ทิศทางพาด <select className="pedit" data-testid="slab-span" value={f.span} onChange={e => setF({ ...f, span: e.target.value as 'x' | 'y' })}><option value="x">ตามแกน X</option><option value="y">ตามแกน Y</option></select></label>}
        <label>ระดับหลังพื้นจากชั้น <input className="pedit" style={{ width: 70 }} value={f.offset} onChange={e => setF({ ...f, offset: e.target.value })} /> {SL}</label>
        <label>วัสดุ <select className="pedit" value={mat} onChange={e => setMat(e.target.value)}>{concrete.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      </div>
      <div className="row">
        <label><input type="radio" checked={mode === 'bays'} onChange={() => setMode('bays')} /> คลิกเลือกช่องกริด</label>
        <label><input type="radio" data-testid="slab-mode-polygon" checked={mode === 'polygon'} onChange={() => setMode('polygon')} /> พิกัดรูปหลายเหลี่ยม</label>
      </div>
      {mode === 'bays' && (!bays.length ? <p className="note warn">ต้องมีเส้นกริดอย่างน้อย 2 เส้นในแต่ละแกน</p> : <>
        <svg width={W} height={H} className="bay-picker" data-testid="slab-bays" style={{ background: '#fff', border: '1px solid #ccd', display: 'block' }}>
          {bays.map(b => {
            const on = picked.has(b.key);
            const fill = b.occupied ? '#c8d8ec' : on ? '#7fb3e6' : b.supported ? '#e4f2e1' : '#f1f1f1';
            const pts = b.polygon.map(q => `${sx(q.x)},${sy(q.y)}`).join(' ');
            return (
              <g key={b.key} data-testid={'slab-bay-' + b.label} onClick={() => !b.occupied && toggle(b.key)} style={{ cursor: b.occupied ? 'not-allowed' : 'pointer' }}>
                <polygon points={pts} fill={fill} stroke="#889" strokeDasharray={b.supported ? undefined : '4 3'} />
                <text x={(sx(b.polygon[0].x) + sx(b.polygon[2].x)) / 2} y={(sy(b.polygon[0].y) + sy(b.polygon[2].y)) / 2} fontSize={10} textAnchor="middle" fill="#334">{b.label}{b.occupied ? ' ▣' : on ? ' ✓' : ''}</text>
              </g>
            );
          })}
        </svg>
        <div className="row">
          <button className="btn" data-testid="slab-pick-supported" onClick={() => setPicked(new Set(bays.filter(b => b.supported && !b.occupied).map(b => b.key)))}>เลือกทุกช่องที่มีคานครบ 4 ด้าน ({bays.filter(b => b.supported && !b.occupied).length})</button>
          <button className="btn" onClick={() => setPicked(new Set(bays.filter(b => !b.occupied).map(b => b.key)))}>เลือกทุกช่องที่ว่าง</button>
          <button className="btn" onClick={() => setPicked(new Set())}>ล้าง</button>
        </div>
        <p className="note">เขียว = มีคานครบ 4 ด้าน · เส้นประ = ยังมีด้านที่ไม่มีคาน · ฟ้า = มีพื้นอยู่แล้ว · เลือกแล้ว {picked.size} ช่อง</p>
      </>)}
      {mode === 'polygon' && <>
        <textarea className="pedit" data-testid="slab-poly-text" rows={6} style={{ width: '100%', fontFamily: 'monospace' }} value={f.poly} placeholder={'0, 0\n6, 0\n6, 3\n3, 3\n3, 6\n0, 6'} onChange={e => setF({ ...f, poly: e.target.value })} />
        <p className="note">จุดละบรรทัด <code>x, y</code> หน่วย {L} ตามลำดับรอบรูป (ทิศใดก็ได้) · อ่านได้ {poly.points.length} จุด</p>
        {poly.errors.map(e => <p key={e} className="note warn">{e}</p>)}
      </>}
      <p className="note">ความหนาเริ่มต้นและเกณฑ์ความหนาขั้นต่ำเป็น<b>ค่าตัวอย่าง</b> ({SLAB_RULES.source}) · ปริมาตรพื้นคิดจากขอบที่วาด (แนวกริด) ยังไม่หักส่วนที่ซ้อนกับคาน/เสา · ยังไม่มีการคำนวณน้ำหนัก/เหล็กเสริม</p>
      <div className="actions"><button className="btn pri" data-testid="slab-create" disabled={!canCreate} onClick={run}>สร้างพื้น</button></div>
    </Modal>
  );
}

/** Add an opening (stair, shaft …) to the selected slab: a rectangle by centre and size, or a polygon. */
function OpeningDialog() {
  const p = useApp(s => s.project);
  const sel = useApp(s => s.selection);
  const apply = useApp(s => s.apply);
  const slab = sel.length === 1 && sel[0].kind === 'slab' ? p.slabs.find(s => s.id === sel[0].id) : undefined;
  const L = du('structureLength');
  const c0 = slab ? { x: slab.boundary.reduce((a, q) => a + q.x, 0) / slab.boundary.length, y: slab.boundary.reduce((a, q) => a + q.y, 0) / slab.boundary.length } : { x: 0, y: 0 };
  const [kind, setKind] = useState<OpeningKind>('stair');
  const [mode, setMode] = useState<'rect' | 'polygon'>('rect');
  const [f, setF] = useState(() => ({ name: '', cx: toInput('structureLength', c0.x), cy: toInput('structureLength', c0.y), w: toInput('structureLength', 1200), l: toInput('structureLength', 2400), poly: '' }));
  const n = (v: string) => fromInput('structureLength', v, L) ?? NaN;
  const poly = parsePointList(f.poly, v => fromInput('structureLength', String(v), L) ?? NaN);
  if (!slab) return <Modal title="Opening — ช่องเปิด"><p className="note warn">เลือกพื้น 1 แผ่นก่อน</p></Modal>;
  const boundary = mode === 'rect' ? rectPolygon(n(f.cx), n(f.cy), n(f.w), n(f.l)) : poly.points;
  // PR #10 review: a polygon with unreadable lines is never created from the lines that were read
  const blocked = boundary.length < 3 || (mode === 'polygon' && poly.errors.length > 0);
  const run = () => {
    if (blocked) return;
    let id = '';
    const ok = apply(`เพิ่มช่องเปิดในพื้น ${slab.id}`, q => { const r = addOpening(q, slab.id, { kind, name: f.name, boundary }); id = r.openingId; return r.project; });
    if (!ok) return;
    useApp.getState().message('success', `เพิ่มช่องเปิด ${id} ในพื้น ${slab.id}`);
    useApp.getState().openDialog(null);
  };
  const T = (k: 'cx' | 'cy' | 'w' | 'l', label: string) => <label>{label} <input className="pedit" data-testid={'op-' + k} style={{ width: 70 }} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /> {L}</label>;
  return (
    <Modal title={`Opening — ช่องเปิดในพื้น ${slab.id}`}>
      <div className="row">
        <label>ชนิด <select className="pedit" value={kind} onChange={e => setKind(e.target.value as OpeningKind)}>{(Object.keys(OPENING_KIND_LABEL) as OpeningKind[]).map(k => <option key={k} value={k}>{OPENING_KIND_LABEL[k]}</option>)}</select></label>
        <label>ชื่อ <input className="pedit" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
      </div>
      <div className="row">
        <label><input type="radio" checked={mode === 'rect'} onChange={() => setMode('rect')} /> สี่เหลี่ยม (ศูนย์กลาง + ขนาด)</label>
        <label><input type="radio" checked={mode === 'polygon'} onChange={() => setMode('polygon')} /> พิกัดรูปหลายเหลี่ยม</label>
      </div>
      {mode === 'rect' ? <div className="row">{T('cx', 'x')}{T('cy', 'y')}{T('w', 'กว้าง (X)')}{T('l', 'ยาว (Y)')}</div> : <>
        <textarea className="pedit" data-testid="op-poly-text" rows={5} style={{ width: '100%', fontFamily: 'monospace' }} value={f.poly} onChange={e => setF({ ...f, poly: e.target.value })} />
        {poly.errors.map(e => <p key={e} className="note warn">{e}</p>)}
      </>}
      <p className="note">ช่องเปิดต้องอยู่ภายในพื้นทั้งหมด ไม่แตะขอบพื้น และไม่ซ้อนกับช่องเปิดอื่น · ช่องชิดขอบให้แก้รูปพื้นแทน</p>
      <div className="actions"><button className="btn pri" data-testid="op-create" disabled={blocked} onClick={run}>เพิ่มช่องเปิด</button></div>
    </Modal>
  );
}

function SlabSchedule({ blocked }: { blocked: boolean }) {
  const p = useApp(s => s.project);
  const select = useApp(s => s.select);
  const V = du('volume'), SL = du('sectionLength');
  const story = new Map(p.stories.map(s => [s.id, s.name]));
  const kinds = (Object.keys(SLAB_KIND_LABEL) as SlabKind[]).filter(k => p.slabs.some(s => s.kind === k));
  const csv = () => {
    const rows = p.slabs.map(s => [s.id, s.name, s.kind, story.get(s.storyId) ?? s.storyId, toInput('structureLength', slabTopZ(p, s)), toInput('sectionLength', s.thickness), s.kind === 'precast' ? toInput('sectionLength', s.topping) : '', s.openings.length,
      blocked ? '' : (slabNetArea(s) / UNIT_TABLE.area['m²']).toFixed(4), blocked ? '' : toInput('volume', slabConcreteVolume(s))]);
    const text = toCsv(['ID', 'Name', 'Kind', 'Story', `Top (${du('structureLength')})`, `Thickness (${SL})`, `Topping (${SL})`, 'Openings', 'Net area (m²)', `Cast concrete (${V})`], rows)
      + '\r\n' + toCsv(['# Model quantity from CIVILVERSE PRO: provisional, not verified, not a BOQ. Slab boundary as drawn; overlap with beams/columns not deducted. Precast: concrete = topping only.' + (blocked ? ' Model has validation errors: quantities withheld.' : '')], []);
    download('\ufeff' + text, (p.meta.name || 'project').replace(/[\\/:*?"<>|]+/g, '_') + '-slab-schedule.csv', 'text/csv');
  };
  return (
    <>
      <h4>พื้น <button className="btn" onClick={csv}>Export CSV</button></h4>
      <table className="tbl" data-testid="schedule-slabs"><thead><tr><th>ชนิด</th><th>จำนวน</th><th>พื้นที่สุทธิ</th><th>คอนกรีตหล่อในที่ ({V})</th></tr></thead><tbody>
        {kinds.map(k => {
          const ss = p.slabs.filter(s => s.kind === k);
          return <tr key={k}><td><button className="linkish" onClick={() => { select(ss.map(s => ({ kind: 'slab' as const, id: s.id }))); useApp.getState().openDialog(null); }}>{SLAB_KIND_LABEL[k]}</button></td><td className="num">{ss.length}</td>
            <td className="num">{blocked ? 'Blocked' : m2(ss.reduce((a, s) => a + slabNetArea(s), 0))}</td><td className="num">{blocked ? 'Blocked' : fmt('volume', ss.reduce((a, s) => a + slabConcreteVolume(s), 0))}</td></tr>;
        })}
      </tbody></table>
      <p className="note">พื้นสำเร็จรูป: คอนกรีตหล่อในที่ = topping เท่านั้น · พื้นที่แผ่นพื้น = พื้นที่สุทธิ · ขอบพื้นตามที่วาด ยังไม่หักส่วนที่ซ้อนกับคาน/เสา</p>
    </>
  );
}
// ------------------------------------------------------------------ steel roof framing (Package 01.9a)
/**
 * Steel roof trusses + purlins + bracing over a grid rectangle (Revit: truss layout with a
 * framing type and release per role; Robot: trusses → purlins → bracing). Geometry only.
 */
function RoofTrussDialog() {
  const p = useApp(s => s.project);
  const apply = useApp(s => s.apply);
  const L = du('structureLength');
  const msg = useApp.getState().message;
  const stories = sortedStories(p);
  const steels = p.materials.filter(m => m.kind === 'steel');
  const [storyId, setStoryId] = useState(stories.at(-1)?.id ?? '');
  const xs = gridsOnStory(p, 'x', storyId || null), ys = gridsOnStory(p, 'y', storyId || null); // v9: lines of the support story
  const [bay, setBay] = useState({ x1: xs[0]?.id ?? '', x2: xs.at(-1)?.id ?? '', y1: ys[0]?.id ?? '', y2: ys.at(-1)?.id ?? '' });
  const [axis, setAxis] = useState<'x' | 'y'>('x');
  const [type, setType] = useState<TrussType>('howe');
  const [profile, setProfile] = useState<TrussProfile>('duo');
  const [pitch, setPitch] = useState('20');
  const [heel, setHeel] = useState(toInput('structureLength', 0));
  const [overhang, setOverhang] = useState(toInput('structureLength', 600));
  const [panels, setPanels] = useState('0');
  const [trussSp, setTrussSp] = useState(toInput('structureLength', 3000));
  const [purlinSp, setPurlinSp] = useState(toInput('structureLength', 1200));
  const [mat, setMat] = useState(steels[0]?.id ?? '');
  const pick = (name: string) => p.sections.find(s => s.name === name)?.id ?? '';
  const [secs, setSecs] = useState({ top: pick('RHS-100×50×3.2'), bottom: pick('RHS-100×50×3.2'), web: pick('SHS-50×50×2.3'), purlin: pick('C-100×50×20×2.3'), brace: pick('RB12 round bar (sample)') });
  const [bracing, setBracing] = useState(true);
  const coord = (a: 'x' | 'y', id: string) => (a === 'x' ? xs : ys).find(g => g.id === id)?.coord;
  const fp = (() => {
    const gx = [coord('x', bay.x1), coord('x', bay.x2)], gy = [coord('y', bay.y1), coord('y', bay.y2)];
    if ([...gx, ...gy].some(v => v === undefined)) return null;
    return { x0: Math.min(gx[0]!, gx[1]!), x1: Math.max(gx[0]!, gx[1]!), y0: Math.min(gy[0]!, gy[1]!), y1: Math.max(gy[0]!, gy[1]!) };
  })();
  const num = (t: string) => parseNumber(t);
  const layoutOpts = () => {
    const v = { pitchDeg: num(pitch), heel: len(heel), overhang: len(overhang), panels: num(panels), maxPurlinSpacing: len(purlinSp) };
    for (const [k, x] of Object.entries(v)) if (x === null) throw new Error(`ค่า ${k} ไม่ถูกต้อง`);
    return { type, profile, pitchDeg: v.pitchDeg!, heel: v.heel!, overhang: v.overhang!, panels: v.panels!, maxPurlinSpacing: v.maxPurlinSpacing! };
  };
  let preview: { text: string; svg: ReactNode } = { text: '', svg: null };
  try {
    if (!fp) throw new Error('ต้องมีเส้นกริดทั้งแกน X และ Y');
    const span = axis === 'x' ? fp.y1 - fp.y0 : fp.x1 - fp.x0, along = axis === 'x' ? fp.x1 - fp.x0 : fp.y1 - fp.y0;
    const sp = len(trussSp);
    if (sp === null || !(sp > 0)) throw new Error('ระยะห่างโครงถักไม่ถูกต้อง');
    const l = trussLayout({ ...layoutOpts(), span });
    const nT = Math.max(1, Math.ceil(along / sp - 1e-9));
    const cnt = (r: string) => l.members.filter(m => m.role === r).length;
    preview.text = `โครงถัก ${nT + 1} ชุด @ ${fmt('structureLength', along / nT)} · ช่วง ${fmt('structureLength', span)} · ${l.panels} ช่อง · สูง ${fmt('structureLength', l.rise)} · ต่อโครงถัก: จันทัน/คอร์ดบน ${cnt('top')}, คอร์ดล่าง ${cnt('bottom')}, ตัวตั้ง ${cnt('vertical')}, ตัวทแยง ${cnt('diagonal')} · แป ${l.purlinPoints.length} แนว` + (l.warnings.length ? ' · ⚠ ' + l.warnings.join(' · ') : '');
    const xsP = l.members.flatMap(m => [m.a[0], m.b[0]]), zsP = l.members.flatMap(m => [m.a[1], m.b[1]]);
    const [minX, maxX] = finiteRange(xsP) ?? [0, 1], [minZ, maxZ] = finiteRange([...zsP, 0]) ?? [0, 1];
    const W = maxX - minX || 1, H = maxZ - minZ || 1, pad = W * 0.04;
    preview.svg = (
      <svg data-testid="truss-preview" viewBox={`${minX - pad} ${-maxZ - pad} ${W + 2 * pad} ${H + 2 * pad}`} style={{ width: '100%', height: 140, background: 'var(--panel, #f6f7f9)' }}>
        {l.members.map((m, i) => <line key={i} x1={m.a[0]} y1={-m.a[1]} x2={m.b[0]} y2={-m.b[1]} stroke={m.role === 'top' || m.role === 'bottom' ? '#2f6db5' : '#b7793f'} strokeWidth={m.role === 'top' || m.role === 'bottom' ? 3 : 2} vectorEffect="non-scaling-stroke" />)}
        {l.purlinPoints.map((q, i) => <circle key={i} cx={q[0]} cy={-q[1]} r={W / 160} fill="#e8251a" />)}
      </svg>
    );
  } catch (e) { preview = { text: '⚠ ' + (e as Error).message, svg: null }; }
  const addSamples = () => {
    if (!mat) return msg('error', 'ยังไม่มีวัสดุเหล็ก — เพิ่มที่ Assign › Material');
    let ids: Record<string, string> = {};
    if (apply('เพิ่มหน้าตัดเหล็กตัวอย่าง', q => { const r = ensureSampleRoofSections(q, mat); ids = r.ids; return r.project; })) {
      setSecs({ top: ids.chord, bottom: ids.chord, web: ids.web, purlin: ids.purlin, brace: ids.brace });
      msg('success', 'เพิ่มหน้าตัดเหล็กตัวอย่างแล้ว (ขนาดยังไม่ได้ตรวจกับตาราง มอก./JIS)');
    }
  };
  const run = () => {
    if (!fp) return msg('error', 'ต้องมีเส้นกริดทั้งแกน X และ Y');
    const z = stories.find(s => s.id === storyId)?.elevation;
    const sp = len(trussSp);
    if (z === undefined || sp === null) return msg('error', 'ข้อมูลไม่ครบ');
    let rep: ReturnType<typeof generateRoofFraming>['report'] | null = null;
    if (apply(`สร้างโครงหลังคาเหล็ก ${type}`, q => {
      const r = generateRoofFraming(q, { footprint: fp, eaveZ: z, ridgeAxis: axis, layout: layoutOpts(), maxTrussSpacing: sp, materialId: mat, bracing, sections: { ...secs, brace: bracing ? secs.brace : null } });
      rep = r.report; return r.project;
    })) {
      const r = rep as ReturnType<typeof generateRoofFraming>['report'] | null;
      if (r) msg('success', `โครงถัก ${r.trusses} ชุด @ ${fmt('structureLength', r.trussSpacing)}: คอร์ดบน ${r.counts.top} คอร์ดล่าง ${r.counts.bottom} ตัวตั้ง ${r.counts.vertical} ตัวทแยง ${r.counts.diagonal} แป ${r.counts.purlin} ค้ำยัน ${r.counts.brace}` + (r.splitBeams.length ? ` · แบ่งคานเดิม ${r.splitBeams.length} จุด` : '') + (r.reusedBeams ? ` · ใช้คานเดิมเป็นคอร์ด/แป ${r.reusedBeams} ช่วง` : ''));
    }
  };
  const gsel = (a: 'x' | 'y', k: keyof typeof bay) => <select aria-label={`truss grid ${k}`} value={bay[k]} onChange={e => setBay({ ...bay, [k]: e.target.value })}>{(a === 'x' ? xs : ys).map(g => <option key={g.id} value={g.id}>{g.label}</option>)}</select>;
  const ssel = (k: keyof typeof secs, label: string) => <label>{label} <select aria-label={`section ${k}`} value={secs[k]} onChange={e => setSecs({ ...secs, [k]: e.target.value })}><option value="">—</option>{p.sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>;
  return (
    <Modal title="Steel Roof Framing (โครงหลังคาเหล็ก: โครงถัก · แป · ค้ำยัน)" wide>
      <div className="row">
        <label>ชนิดโครงถัก <select aria-label="truss type" value={type} onChange={e => setType(e.target.value as TrussType)}>{TRUSS_TYPES.map(k => <option key={k} value={k}>{TRUSS_TYPE_LABEL[k]}</option>)}</select></label>
        <label>รูปหลังคา <select aria-label="truss profile" value={profile} onChange={e => setProfile(e.target.value as TrussProfile)}><option value="duo">จั่ว (สองด้าน)</option><option value="mono">เพิง (ด้านเดียว)</option></select></label>
        <label>ความชัน (°) <input aria-label="truss pitch" value={pitch} onChange={e => setPitch(e.target.value)} size={4} /></label>
        <label>ความลึกที่ฐาน ({L}) <input aria-label="truss heel" value={heel} onChange={e => setHeel(e.target.value)} size={5} /></label>
        <label>ชายคา ({L}) <input aria-label="truss overhang" value={overhang} onChange={e => setOverhang(e.target.value)} size={5} /></label>
      </div>
      <div className="row">
        <label>ตั้งบนชั้น <select aria-label="truss story" value={storyId} onChange={e => setStoryId(e.target.value)}>{stories.map(s => <option key={s.id} value={s.id}>{s.name} ({fmt('structureLength', s.elevation)})</option>)}</select></label>
        <span>ขอบเขต X {gsel('x', 'x1')}–{gsel('x', 'x2')} Y {gsel('y', 'y1')}–{gsel('y', 'y2')}</span>
        <label>แนวสันหลังคา <select aria-label="truss axis" value={axis} onChange={e => setAxis(e.target.value as 'x' | 'y')}><option value="x">ตามแกน X (โครงถักพาดแกน Y)</option><option value="y">ตามแกน Y (โครงถักพาดแกน X)</option></select></label>
      </div>
      <div className="row">
        <label>ระยะห่างโครงถักสูงสุด ({L}) <input aria-label="truss spacing" value={trussSp} onChange={e => setTrussSp(e.target.value)} size={5} /></label>
        <label>ระยะแปสูงสุด ตามแนวลาด ({L}) <input aria-label="purlin spacing" value={purlinSp} onChange={e => setPurlinSp(e.target.value)} size={5} /></label>
        <label>จำนวนช่อง (0 = อัตโนมัติ) <input aria-label="truss panels" value={panels} onChange={e => setPanels(e.target.value)} size={3} /></label>
      </div>
      {preview.svg}
      <p className="note" data-testid="truss-summary">{preview.text}</p>
      <div className="row">
        <label>วัสดุ <select aria-label="truss material" value={mat} onChange={e => setMat(e.target.value)}>{steels.length ? steels.map(m => <option key={m.id} value={m.id}>{m.name}</option>) : <option value="">— ไม่มีวัสดุเหล็ก —</option>}</select></label>
        <button className="btn" onClick={addSamples}>＋ หน้าตัดเหล็กตัวอย่าง</button>
      </div>
      <div className="row">{ssel('top', 'คอร์ดบน/จันทัน')}{ssel('bottom', 'คอร์ดล่าง')}{ssel('web', 'ตัวตั้ง/ตัวทแยง')}{ssel('purlin', 'แป')}</div>
      <div className="row"><label><input type="checkbox" checked={bracing} onChange={e => setBracing(e.target.checked)} /> ค้ำยันทแยง (X-bracing) ในระนาบหลังคา ช่องริมทั้งสองด้าน</label>{bracing && ssel('brace', 'หน้าตัดค้ำยัน')}</div>
      <p className="note">ตัวตั้ง ตัวทแยง แป และค้ำยัน กำหนดปลายเป็นหมุด (R-PIN: ปล่อยโมเมนต์ทั้งสองปลาย) คอร์ดต่อเนื่อง · คานเดิมที่โครงถักวางพาดจะถูกแบ่งที่จุดรองรับ และถ้าโครงถักวางบนคานเดิม คานนั้นทำหน้าที่คอร์ดล่าง · แผ่นมุงหลังคา (cladding) และน้ำหนักบรรทุกจะทำใน Package 02 · ความชันสูงสุด {MAX_TRUSS_PITCH}°</p>
      <div className="actions"><button className="btn pri" onClick={run}>สร้างโครงหลังคาเหล็ก</button></div>
    </Modal>
  );
}

// ------------------------------------------------------------------ steel rafter roofs (Package 01.9b)
const RAFTER_COLOR: Record<RafterRole, string> = { ridge: '#c0392b', hip: '#8e44ad', valley: '#16a085', rafter: '#2f6db5', jack: '#5d9bd5', tie: '#7f8c8d', post: '#333', strut: '#d35400', purlin: '#b7793f', brace: '#27ae60' };
/**
 * Gable / hip / shed roofs of box-section rafters and light-gauge C purlins (no trusses):
 * อกไก่ · ตะเฆ่สัน · จันทัน · จันทันพราง · แป · ดั้ง. Geometry only.
 */
function RafterRoofDialog() {
  const p = useApp(s => s.project);
  const apply = useApp(s => s.apply);
  const L = du('structureLength');
  const msg = useApp.getState().message;
  const stories = sortedStories(p);
  const steels = p.materials.filter(m => m.kind === 'steel');
  const [storyId, setStoryId] = useState(stories.at(-1)?.id ?? '');
  const xs = gridsOnStory(p, 'x', storyId || null), ys = gridsOnStory(p, 'y', storyId || null); // v9: lines of the support story
  const [bay, setBay] = useState({ x1: xs[0]?.id ?? '', x2: xs.at(-1)?.id ?? '', y1: ys[0]?.id ?? '', y2: ys.at(-1)?.id ?? '' });
  const [shape, setShape] = useState<RafterRoofShape>('gable');
  const [axis, setAxis] = useState<'x' | 'y'>('x');
  const [flip, setFlip] = useState(false);
  const [pitch, setPitch] = useState('30');
  const [overhang, setOverhang] = useState(toInput('structureLength', 600));
  const [rafterSp, setRafterSp] = useState(toInput('structureLength', 1200));
  const [purlinSp, setPurlinSp] = useState(toInput('structureLength', 1000));
  const [mat, setMat] = useState(steels[0]?.id ?? '');
  const pick = (name: string) => p.sections.find(s => s.name === name)?.id ?? '';
  const [secs, setSecs] = useState({ rafter: pick('RHS-100×50×2.3'), ridge: pick('RHS-100×50×3.2'), hip: pick('RHS-100×50×3.2'), purlin: pick('C-100×50×20×2.3'), post: pick('SHS-75×75×3.2'), brace: pick('RB12 round bar (sample)') });
  const [posts, setPosts] = useState(true);
  const [bracing, setBracing] = useState(true);
  const [ties, setTies] = useState(false);
  const [struts, setStruts] = useState(false);
  const [wingOn, setWingOn] = useState(false);
  const [wing, setWing] = useState({ x1: xs[0]?.id ?? '', x2: xs[1]?.id ?? '', y1: ys[0]?.id ?? '', y2: ys.at(-1)?.id ?? '' });
  const coord = (a: 'x' | 'y', id: string) => (a === 'x' ? xs : ys).find(g => g.id === id)?.coord;
  const fp = (() => {
    const gx = [coord('x', bay.x1), coord('x', bay.x2)], gy = [coord('y', bay.y1), coord('y', bay.y2)];
    if ([...gx, ...gy].some(v => v === undefined)) return null;
    return { x0: Math.min(gx[0]!, gx[1]!), x1: Math.max(gx[0]!, gx[1]!), y0: Math.min(gy[0]!, gy[1]!), y1: Math.max(gy[0]!, gy[1]!) };
  })();
  const z = stories.find(s => s.id === storyId)?.elevation;
  const opts = (): RafterRoofOptions => {
    if (!fp) throw new Error('ต้องมีเส้นกริดทั้งแกน X และ Y');
    if (z === undefined) throw new Error('เลือกชั้น');
    const v = { pitchDeg: parseNumber(pitch), overhang: len(overhang), maxRafterSpacing: len(rafterSp), maxPurlinSpacing: len(purlinSp) };
    for (const [k, x] of Object.entries(v)) if (x === null) throw new Error(`ค่า ${k} ไม่ถูกต้อง`);
    let wings: RafterRoofOptions['wings'];
    if (wingOn && shape !== 'shed') {
      const gx = [coord('x', wing.x1), coord('x', wing.x2)], gy = [coord('y', wing.y1), coord('y', wing.y2)];
      if ([...gx, ...gy].some(v => v === undefined)) throw new Error('เลือกขอบเขตปีกหลังคา');
      wings = [{ x0: Math.min(gx[0]!, gx[1]!), x1: Math.max(gx[0]!, gx[1]!), y0: Math.min(gy[0]!, gy[1]!), y1: Math.max(gy[0]!, gy[1]!) }];
    }
    return { shape, footprint: fp, wings, eaveZ: z, ridgeAxis: axis, flip, pitchDeg: v.pitchDeg!, overhang: v.overhang!, maxRafterSpacing: v.maxRafterSpacing!, maxPurlinSpacing: v.maxPurlinSpacing! };
  };
  let preview: { text: string; svg: ReactNode } = { text: '', svg: null };
  try {
    const l = rafterRoofLayout(opts());
    const cnt = (r: RafterRole) => l.lines.filter(x => x.role === r).length;
    preview.text = `${RAFTER_ROOF_LABEL[shape]} · สูง ${fmt('structureLength', l.rise)} · จันทัน @ ${fmt('structureLength', l.rafterSpacing)} · แป ${l.purlinRows} แนว/ด้าน · เส้นโครง: ` +
      (['ridge', 'hip', 'valley', 'rafter', 'jack', 'purlin'] as RafterRole[]).filter(r => cnt(r)).map(r => `${RAFTER_ROLE_LABEL[r]} ${cnt(r)}`).join(', ') + (l.warnings.length ? ' · ⚠ ' + l.warnings.join(' · ') : '');
    const px = l.lines.flatMap(x => [x.a[0], x.b[0]]), py = l.lines.flatMap(x => [x.a[1], x.b[1]]);
    const [minX, maxX] = finiteRange(px) ?? [0, 1], [minY, maxY] = finiteRange(py) ?? [0, 1];
    const W = maxX - minX || 1, H = maxY - minY || 1, pad = Math.max(W, H) * 0.04;
    preview.svg = (
      <svg data-testid="rafter-preview" viewBox={`${minX - pad} ${-maxY - pad} ${W + 2 * pad} ${H + 2 * pad}`} style={{ width: '100%', height: 200, background: 'var(--panel, #f6f7f9)' }}>
        {fp && <rect x={fp.x0} y={-fp.y1} width={fp.x1 - fp.x0} height={fp.y1 - fp.y0} fill="none" stroke="#999" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
        {l.lines.map((x, i) => <line key={i} data-role={x.role} x1={x.a[0]} y1={-x.a[1]} x2={x.b[0]} y2={-x.b[1]} stroke={RAFTER_COLOR[x.role]} strokeWidth={x.role === 'ridge' || x.role === 'hip' ? 3 : x.role === 'purlin' ? 1 : 2} vectorEffect="non-scaling-stroke" />)}
      </svg>
    );
  } catch (e) { preview = { text: '⚠ ' + (e as Error).message, svg: null }; }
  const addSamples = () => {
    if (!mat) return msg('error', 'ยังไม่มีวัสดุเหล็ก — เพิ่มที่ Assign › Material');
    let ids: Record<string, string> = {};
    if (apply('เพิ่มหน้าตัดเหล็กตัวอย่าง', q => { const r = ensureSampleRafterSections(q, mat); ids = r.ids; return r.project; })) {
      setSecs({ rafter: ids.rafter, ridge: ids.ridge, hip: ids.ridge, purlin: ids.purlin, post: ids.post, brace: ids.brace });
      msg('success', 'เพิ่มหน้าตัดเหล็กตัวอย่างแล้ว: เหล็กกล่อง RHS/SHS และเหล็กตัวซี C 100×50×20×2.3 (ขนาดยังไม่ได้ตรวจกับตาราง มอก.)');
    }
  };
  const run = () => {
    let rep: RafterRoofReport | null = null;
    if (apply(`สร้างโครงหลังคาเหล็ก${RAFTER_ROOF_LABEL[shape]}`, q => {
      const r = generateRafterRoof(q, { ...opts(), materialId: mat, posts, bracing, ties: ties && shape !== 'shed', struts: struts && ties && shape !== 'shed', sections: { ...secs, brace: bracing ? secs.brace : null } });
      rep = r.report; return r.project;
    })) {
      const r = rep as RafterRoofReport | null;
      if (r) msg('success', `โครงหลังคา${RAFTER_ROOF_LABEL[r.shape]}: ` + RAFTER_ROLES.filter(k => r.counts[k]).map(k => `${RAFTER_ROLE_LABEL[k]} ${r.counts[k]}`).join(' ') +
        (r.splitBeams.length ? ` · แบ่งคานเดิม ${r.splitBeams.length} จุด` : '') + (r.reusedBeams ? ` · ใช้คานเดิมเป็นแปชายคา ${r.reusedBeams} ช่วง` : '') + (r.warnings.length ? ' · ⚠ ' + r.warnings.join(' · ') : ''));
    }
  };
  const wsel = (a: 'x' | 'y', k: keyof typeof wing) => <select aria-label={`wing grid ${k}`} value={wing[k]} onChange={e => setWing({ ...wing, [k]: e.target.value })}>{(a === 'x' ? xs : ys).map(g => <option key={g.id} value={g.id}>{g.label}</option>)}</select>;
  const gsel = (a: 'x' | 'y', k: keyof typeof bay) => <select aria-label={`rafter grid ${k}`} value={bay[k]} onChange={e => setBay({ ...bay, [k]: e.target.value })}>{(a === 'x' ? xs : ys).map(g => <option key={g.id} value={g.id}>{g.label}</option>)}</select>;
  const ssel = (k: keyof typeof secs, label: string) => <label>{label} <select aria-label={`rafter section ${k}`} value={secs[k]} onChange={e => setSecs({ ...secs, [k]: e.target.value })}><option value="">—</option>{p.sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>;
  return (
    <Modal title="Steel Rafter Roof (โครงหลังคาเหล็กกล่อง + แปเหล็กตัวซี: จั่ว · ปั้นหยา · เพิง)" wide>
      <div className="row">
        <label>รูปหลังคา <select aria-label="rafter shape" value={shape} onChange={e => setShape(e.target.value as RafterRoofShape)}>{RAFTER_ROOF_SHAPES.map(k => <option key={k} value={k}>{RAFTER_ROOF_LABEL[k]}</option>)}</select></label>
        <label>ความชัน (°) <input aria-label="rafter pitch" value={pitch} onChange={e => setPitch(e.target.value)} size={4} /></label>
        <label>ชายคา ({L}) <input aria-label="rafter overhang" value={overhang} onChange={e => setOverhang(e.target.value)} size={5} /></label>
        {shape !== 'hip' && <label>แนวสัน/ด้านสูง <select aria-label="rafter axis" value={axis} onChange={e => setAxis(e.target.value as 'x' | 'y')}><option value="x">ตามแกน X</option><option value="y">ตามแกน Y</option></select></label>}
        {shape === 'shed' && <label><input type="checkbox" checked={flip} onChange={e => setFlip(e.target.checked)} /> สลับด้านสูง</label>}
        {shape === 'hip' && <span className="note">ปั้นหยา: อกไก่วางตามด้านยาวอัตโนมัติ</span>}
      </div>
      <div className="row">
        {shape !== 'shed' && <label><input type="checkbox" aria-label="rafter wing" checked={wingOn} onChange={e => setWingOn(e.target.checked)} /> ปีกหลังคา (รูปตัว L / T — มีตะเฆ่ราง)</label>}
        {wingOn && shape !== 'shed' && <span>ปีก X {wsel('x', 'x1')}–{wsel('x', 'x2')} Y {wsel('y', 'y1')}–{wsel('y', 'y2')}</span>}
      </div>
      <div className="row">
        <label>ตั้งบนชั้น <select aria-label="rafter story" value={storyId} onChange={e => setStoryId(e.target.value)}>{stories.map(s => <option key={s.id} value={s.id}>{s.name} ({fmt('structureLength', s.elevation)})</option>)}</select></label>
        <span>ขอบเขต X {gsel('x', 'x1')}–{gsel('x', 'x2')} Y {gsel('y', 'y1')}–{gsel('y', 'y2')}</span>
      </div>
      <div className="row">
        <label>ระยะจันทันสูงสุด ({L}) <input aria-label="rafter spacing" value={rafterSp} onChange={e => setRafterSp(e.target.value)} size={5} /></label>
        <label>ระยะแปสูงสุด ตามแนวลาด ({L}) <input aria-label="rafter purlin spacing" value={purlinSp} onChange={e => setPurlinSp(e.target.value)} size={5} /></label>
      </div>
      {preview.svg}
      <p className="note" data-testid="rafter-summary">{preview.text}</p>
      <div className="row">
        <label>วัสดุ <select aria-label="rafter material" value={mat} onChange={e => setMat(e.target.value)}>{steels.length ? steels.map(m => <option key={m.id} value={m.id}>{m.name}</option>) : <option value="">— ไม่มีวัสดุเหล็ก —</option>}</select></label>
        <button className="btn" onClick={addSamples}>＋ หน้าตัดเหล็กกล่อง/ตัวซี ตัวอย่าง</button>
      </div>
      <div className="row">{ssel('rafter', 'จันทัน')}{ssel('ridge', 'อกไก่')}{(shape === 'hip' || wingOn) && ssel('hip', 'ตะเฆ่สัน/ตะเฆ่ราง')}{ssel('purlin', 'แป')}</div>
      <div className="row">
        <label><input type="checkbox" checked={posts} onChange={e => setPosts(e.target.checked)} /> ดั้ง (เสาใต้อกไก่ ตรงคานที่ระดับชายคา)</label>{posts && ssel('post', 'หน้าตัดดั้ง')}
        <label><input type="checkbox" checked={bracing} onChange={e => setBracing(e.target.checked)} /> ค้ำยันทแยง X ช่องริม</label>{bracing && ssel('brace', 'หน้าตัดค้ำยัน')}
      </div>
      {shape !== 'shed' && <div className="row">
        <label><input type="checkbox" aria-label="rafter ties" checked={ties} onChange={e => setTies(e.target.checked)} /> ขื่อ (ผูกเชิงจันทันคู่ตรงข้ามที่ระดับชายคา)</label>
        {ties && <label><input type="checkbox" aria-label="rafter struts" checked={struts} onChange={e => setStruts(e.target.checked)} /> ค้ำยันจันทัน (กลางจันทัน → กลางขื่อ)</label>}
      </div>}
      <p className="note">แปวางบนจันทันทุกตัว (แบ่งที่จุดตัด) ปลายแป ค้ำยัน ขื่อ และดั้ง เป็นหมุด (R-PIN) จันทัน อกไก่ ตะเฆ่ ต่อเนื่อง · จันทันวางบนคานที่ระดับชายคา (คานเดิมถูกแบ่งที่จุดรองรับ) และแปแนวชายคาใช้คานเดิม · หน้าตัดเหล็กคำนวณคุณสมบัติแบบมุมคม (ไม่รวมรัศมีมุม) · น้ำหนักกระเบื้อง/แผ่นมุง ทำใน Package 02 · ความชันสูงสุด {MAX_RAFTER_PITCH}°</p>
      <div className="actions"><button className="btn pri" onClick={run}>สร้างโครงหลังคาเหล็ก</button></div>
    </Modal>
  );
}
