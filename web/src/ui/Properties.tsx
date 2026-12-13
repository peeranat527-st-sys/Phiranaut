/** Properties panel: always reads the engineering model; edits go through store.apply(). */
import { useEffect, useState, type ReactNode } from 'react';
import { computeSectionProps, SHAPE_INFO, STEEL_SHAPES } from '../core/library/sections';
import { updateMaterial, verificationProblem } from '../core/library/materials';
import { sectionProvenance, sectionVerificationProblem, SECTION_PROVENANCE_LABEL, updateSection, verifySection } from '../core/library/sections';
import { gridImpact, setGridStoryRange, updateGridLine } from '../core/model/grid';
import { GridRangeEdit } from './GridRange';
import { memberAxes, memberClearLength, memberLength, memberQuantityStatus, memberVolume, updateBeams, updateMembers, type BeamPatch } from '../core/model/members';
import { beamUsage, CARDINAL_LABEL, derivedBeamUsage, USAGE_LABEL } from '../core/model/modeling';
import { cardinalPointPending } from '../core/model/physical';
import { BEAM_USAGE_OVERRIDES, CARDINAL_POINTS, type Beam } from '../core/model/schema';
import { connectedMembers, updateNode } from '../core/model/nodes';
import { indexById } from '../core/model/project';
import { clearPilesAsBuilt, FOOTING_KIND_LABEL, footingEccentricity, footingVolume, FOUNDATION_RULES, PILE_TYPE_LABEL, pileDeviation, pileVolume, setPilesAsBuilt, updateFooting, updatePiles, type FootingPatch, type PilePatch } from '../core/model/foundations';
import { OPENING_KIND_LABEL, removeOpening, signedArea, slabConcreteVolume, slabDepth, SLAB_KIND_LABEL, slabNetArea, slabTopZ, updateSlab, type SlabPatch } from '../core/model/slabs';
import { SLAB_KINDS, type Material, type Member, type Pile, type Project, type SlabKind } from '../core/model/schema';
import { UNIT_TABLE } from '../core/units/units';
import { steelMass } from '../core/model/mass';
import { storyHeight, storyImpact, updateStory } from '../core/model/story';
import { parseNumber, type QuantityKind } from '../core/units/units';
import { useApp } from '../store/store';
import { selectSimilarFromSelection } from './actions';
import { fmt, fromInput, toInput, useDu, secSize } from './format';

const Row = ({ k, children }: { k: string; children: ReactNode }) => <div className="prow"><span className="pk">{k}</span><span className="pv">{children}</span></div>;

/** Text input that commits on Enter / blur and resets when the source value changes. */
function Edit({ value, onCommit, width }: { value: string; onCommit: (v: string) => void; width?: number }) {
  const [t, setT] = useState(value);
  useEffect(() => setT(value), [value]);
  return (
    <input className="pedit" style={width ? { width } : undefined} value={t} onChange={e => setT(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setT(value); } }}
      onBlur={() => { if (t !== value) onCommit(t); }} />
  );
}

/** Quantity input: `dim` is the QUANTITY KIND, which picks the display unit (schema v3). */
function QEdit<K extends QuantityKind>({ dim, value, onCommit }: { dim: K; value: number; onCommit: (canonical: number) => void }) {
  const u = useDu(dim);
  const st = useApp.getState();
  return <><Edit value={toInput(dim, value, u)} onCommit={t => { const v = fromInput(dim, t, u); if (v === null) st.message('error', `"${t}" ไม่ใช่ตัวเลข`); else onCommit(v); }} /> <span className="unit">{u}</span></>;
}

export default function Properties() {
  const p = useApp(s => s.project);
  const sel = useApp(s => s.selection);
  const issues = useApp(s => s.issues);
  let body: ReactNode = <p className="hint">เลือกองค์อาคารในภาพ 3D หรือใน Project Explorer<br />Shift/Ctrl + คลิก เพื่อเลือกหลายชิ้น</p>;
  if (sel.length === 1) {
    const r = sel[0];
    body = r.kind === 'member' ? <MemberProps p={p} id={r.id} />
      : r.kind === 'node' ? <NodeProps p={p} id={r.id} />
      : r.kind === 'grid' ? <GridProps p={p} id={r.id} />
      : r.kind === 'story' ? <StoryProps p={p} id={r.id} />
      : r.kind === 'material' ? <MaterialProps p={p} id={r.id} />
      : r.kind === 'section' ? <SectionProps p={p} id={r.id} />
      : r.kind === 'footing' ? <FootingProps p={p} id={r.id} />
      : r.kind === 'pile' ? <PileProps p={p} id={r.id} />
      : r.kind === 'slab' ? <SlabProps p={p} id={r.id} />
      : <ProjectProps p={p} />;
  } else if (sel.length > 1) {
    const mids = sel.filter(r => r.kind === 'member').map(r => r.id);
    body = <MultiProps p={p} ids={mids} others={sel.length - mids.length} />;
  }
  const related = issues.filter(i => i.refs.some(r => sel.some(s => s.kind === r.kind && s.id === r.id)));
  return (
    <div className="properties">
      <div className="panel-title">Properties</div>
      {body}
      {related.length > 0 && (
        <div className="pissues">
          <div className="psub">Validation</div>
          {related.map(i => <div key={i.key} className={'msg ' + (i.severity === 'error' ? 'error' : i.severity === 'warning' ? 'warning' : 'info')}>{i.message}</div>)}
        </div>
      )}
    </div>
  );
}

function SectionSelect({ p, value, onChange }: { p: Project; value: string; onChange: (id: string) => void }) {
  return <select className="pedit" value={value} onChange={e => onChange(e.target.value)}>{!p.sections.some(s => s.id === value) && <option value={value}>{value} (ไม่พบ)</option>}{p.sections.map(s => <option key={s.id} value={s.id}>{s.name} — {secSize(s)}</option>)}</select>;
}
function MaterialSelect({ p, value, onChange }: { p: Project; value: string; onChange: (id: string) => void }) {
  return <select className="pedit" value={value} onChange={e => onChange(e.target.value)}>{!p.materials.some(s => s.id === value) && <option value={value}>{value} (ไม่พบ)</option>}{p.materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>;
}

function MemberProps({ p, id }: { p: Project; id: string }) {
  const m = p.members.find(q => q.id === id);
  const apply = useApp(s => s.apply);
  if (!m) return <p className="hint">ไม่พบ {id}</p>;
  const nodes = indexById(p.nodes);
  const sec = p.sections.find(s => s.id === m.sectionId);
  const mat = p.materials.find(q => q.id === m.materialId);
  const ax = memberAxes(p, m, nodes);
  const story = (sid: string | null) => p.stories.find(s => s.id === sid)?.name ?? '—';
  const vec = (v: number[]) => `(${v.map(x => (Math.abs(x) < 1e-9 ? 0 : x).toFixed(3)).join(', ')})`;
  const upd = (label: string, patch: Partial<Member>) => apply(`${label} ${m.id}`, q => updateMembers(q, [m.id], patch as never));
  const vol = memberVolume(p, m, nodes);
  const qs = memberQuantityStatus(p, m, nodes);
  return (
    <>
      <h3>{m.type === 'column' ? 'COLUMN' : 'BEAM'} {m.id}</h3>
      <Row k="Member ID">{m.id}</Row>
      <Row k="Type">{m.type === 'column' ? 'Column' : 'Beam'}{mat?.kind === 'concrete' ? ' (Reinforced Concrete)' : mat?.kind === 'steel' ? ' (Steel)' : ''}</Row>
      <Row k="Start Node">{m.startNode}</Row>
      <Row k="End Node">{m.endNode}</Row>
      {m.type === 'column' ? <><Row k="Base Story">{story(m.baseStoryId)}</Row><Row k="Top Story">{story(m.topStoryId)}</Row></> : <Row k="Story">{story(m.storyId)}</Row>}
      <Row k="Section"><SectionSelect p={p} value={m.sectionId} onChange={v => upd('เปลี่ยนหน้าตัด', { sectionId: v })} /></Row>
      <Row k="Section size">{sec ? secSize(sec) : '—'}</Row>
      <Row k="Material"><MaterialSelect p={p} value={m.materialId} onChange={v => upd('เปลี่ยนวัสดุ', { materialId: v })} /></Row>
      <Row k="Length (analytical)">{fmt('structureLength', memberLength(p, m, nodes))}</Row>
      <Row k="Clear length (physical)">{fmt('structureLength', memberClearLength(p, m, nodes))}</Row>
      <Row k="Rotation"><QEdit dim="angle" value={m.rotation} onCommit={v => upd('หมุน', { rotation: v })} /></Row>
      <Row k="Offset start"><QEdit dim="structureLength" value={m.offsets.start} onCommit={v => upd('offset', { offsets: { ...m.offsets, start: v } })} /></Row>
      <Row k="Offset end"><QEdit dim="structureLength" value={m.offsets.end} onCommit={v => upd('offset', { offsets: { ...m.offsets, end: v } })} /></Row>
      {m.type === 'beam' && <BeamRows p={p} beams={[m]} label={m.id} />}
      {(() => {
        // Package 01.8a: steel members also show their MASS in kg (area × clear length × density) — review M-01
        const mat = p.materials.find(x => x.id === m.materialId);
        if (!(mat?.kind === 'steel' && qs === 'ok' && Number.isFinite(vol))) return null;
        const kg = steelMass(vol, mat.density);
        return <Row k="Mass (steel)"><span data-testid="member-weight">{Number.isNaN(kg) ? <span className="warn">คำนวณไม่ได้ — ดู Validation</span> : <>{fmt('mass', kg)} <small>(provisional)</small></>}</span></Row>;
      })()}
      <Row k="Volume">{qs === 'invalid' ? <span className="warn" data-testid="volume-invalid">Invalid — ดู Validation</span> : qs === 'pending' || !Number.isFinite(vol) ? 'Pending (section props)' : <>{fmt('volume', vol)} <small>(provisional)</small></>}</Row>
      <Row k="End release">{m.releaseId ?? 'none'} <small>(Package 02)</small></Row>
      {ax && <><div className="psub">Local axes (analytical line, global)</div><Row k="1 (x)">{vec(ax.x)}</Row><Row k="2 (y)">{vec(ax.y)}</Row><Row k="3 (z)">{vec(ax.z)}</Row></>}
      <SimilarButtons />
    </>
  );
}

function MultiProps({ p, ids, others }: { p: Project; ids: string[]; others: number }) {
  const apply = useApp(s => s.apply);
  const ms = p.members.filter(m => ids.includes(m.id));
  const same = <K extends keyof Member>(k: K) => (ms.every(m => m[k] === ms[0]?.[k]) ? (ms[0]?.[k] as string) : '');
  return (
    <>
      <h3>เลือก {ids.length} ชิ้นส่วน{others ? ` + อื่น ๆ ${others}` : ''}</h3>
      <Row k="Columns / Beams">{ms.filter(m => m.type === 'column').length} / {ms.filter(m => m.type === 'beam').length}</Row>
      {ms.length > 0 && <>
        <Row k="Section"><select className="pedit" value={same('sectionId')} onChange={e => e.target.value && apply(`เปลี่ยนหน้าตัด ${ids.length} ชิ้น`, q => updateMembers(q, ids, { sectionId: e.target.value }))}><option value="">— หลายค่า —</option>{p.sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Row>
        <Row k="Material"><select className="pedit" value={same('materialId')} onChange={e => e.target.value && apply(`เปลี่ยนวัสดุ ${ids.length} ชิ้น`, q => updateMembers(q, ids, { materialId: e.target.value }))}><option value="">— หลายค่า —</option>{p.materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Row>
        <Row k="Rotation"><QEdit dim="angle" value={ms.every(m => m.rotation === ms[0].rotation) ? ms[0].rotation : NaN} onCommit={v => apply(`หมุน ${ids.length} ชิ้น`, q => updateMembers(q, ids, { rotation: v }))} /></Row>
        <Row k="Total length">{fmt('structureLength', ms.reduce((a, m) => a + memberLength(p, m), 0))}</Row>
        {ms.some(m => m.type === 'beam') && <BeamRows p={p} beams={ms.filter((m): m is Beam => m.type === 'beam')} label={`${ms.filter(m => m.type === 'beam').length} คาน`} />}
        <SimilarButtons />
      </>}
    </>
  );
}

/**
 * Beam-only fields (schema v4, Package 01.5): structural usage (derived or user override),
 * start/end level offsets and cardinal point. Works for one beam or a multi-selection.
 */
function BeamRows({ p, beams, label }: { p: Project; beams: Beam[]; label: string }) {
  const apply = useApp(s => s.apply);
  const ids = beams.map(b => b.id);
  const upd = (what: string, patch: BeamPatch) => apply(`${what} ${label}`, q => updateBeams(q, ids, patch));
  const one = <T,>(f: (b: Beam) => T): T | undefined => (beams.every(b => f(b) === f(beams[0])) ? f(beams[0]) : undefined);
  const ov = one(b => b.usageOverride);
  const cp = one(b => b.cardinalPoint);
  const lo = (end: 'start' | 'end') => one(b => b.levelOffsets[end]) ?? NaN;
  const single = beams.length === 1 ? beams[0] : null;
  return (
    <>
      <Row k="Structural Usage">
        {single && <span data-testid="beam-usage" title={single.usageOverride ? 'กำหนดเองโดยผู้ใช้' : 'จำแนกจากการเชื่อมต่อของโมเดล (เสา/จุดรองรับ/คานที่รับ) ไม่ใช่ผลวิเคราะห์'}>{USAGE_LABEL[beamUsage(p, single)]}{single.usageOverride ? ' · กำหนดเอง' : ''}</span>}
        <select className="pedit" data-testid="beam-usage-override" value={ov === undefined ? '*' : ov ?? ''} onChange={e => e.target.value !== '*' && upd('Structural Usage', { usageOverride: (e.target.value || null) as Beam['usageOverride'] })}>
          {ov === undefined && <option value="*">— หลายค่า —</option>}
          <option value="">อัตโนมัติ{single ? ` (${USAGE_LABEL[derivedBeamUsage(p, single)]})` : ''}</option>
          {BEAM_USAGE_OVERRIDES.map(u => <option key={u} value={u}>{USAGE_LABEL[u]}</option>)}
        </select>
      </Row>
      <Row k="Cardinal point">
        <select className="pedit" data-testid="beam-cardinal" value={cp ?? ''} onChange={e => e.target.value && upd('Cardinal point', { cardinalPoint: Number(e.target.value) as Beam['cardinalPoint'] })}>
          {cp === undefined && <option value="">— หลายค่า —</option>}
          {CARDINAL_POINTS.map(c => <option key={c} value={c}>{c} — {CARDINAL_LABEL[c]}</option>)}
        </select>
      </Row>
      {beams.some(b => cardinalPointPending(b.cardinalPoint, p.sections.find(s => s.id === b.sectionId)?.shape)) && <div className="note" data-testid="cardinal-pending">Cardinal point 11 (shear center) ของหน้าตัดไม่สมมาตร (Channel/Angle/C) ยัง Pending: ยังไม่คำนวณ shear center จึงวางที่ centroid แทน</div>}
      <Row k="Level offset start"><QEdit dim="structureLength" value={lo('start')} onCommit={v => upd('Level offset', { levelOffsets: { start: v } })} /></Row>
      <Row k="Level offset end"><QEdit dim="structureLength" value={lo('end')} onCommit={v => upd('Level offset', { levelOffsets: { end: v } })} /></Row>
    </>
  );
}

/** Revit "Select All Instances" (type + section), in the whole project or on the same story. */
function SimilarButtons() {
  return (
    <>
      <div className="psub">Select All Instances (ชนิด + หน้าตัดเดียวกัน)</div>
      <Row k=""><button className="btn" onClick={() => selectSimilarFromSelection('project')}>ทั้งโครงการ</button> <button className="btn" onClick={() => selectSimilarFromSelection('story')}>ชั้นเดียวกัน</button></Row>
    </>
  );
}

// ------------------------------------------------------------------ foundations (Package 01.6)
function FootingProps({ p, id }: { p: Project; id: string }) {
  const apply = useApp(s => s.apply);
  const select = useApp(s => s.select);
  const f = p.footings.find(q => q.id === id);
  if (!f) return null;
  const upd = (what: string, patch: FootingPatch) => apply(`${what} ${f.id}`, q => updateFooting(q, f.id, patch));
  const piles = p.piles.filter(q => q.footingId === f.id);
  const e = footingEccentricity(p, f.id);
  const ecc = (x: { ex: number; ey: number; e: number } | null) => (x ? `ex ${fmt('sectionLength', x.ex)} · ey ${fmt('sectionLength', x.ey)} · e ${fmt('sectionLength', x.e)}` : '—');
  return (
    <>
      <h3>{f.kind === 'pileCap' ? 'PILE CAP' : 'SPREAD FOOTING'} {f.id}</h3>
      <Row k="Kind">{FOOTING_KIND_LABEL[f.kind]}</Row>
      <Row k="Column base">{f.columnNodeId ?? '—'}</Row>
      <Row k="Center x"><QEdit dim="structureLength" value={f.center.x} onCommit={v => upd('ย้ายฐานราก', { center: { ...f.center, x: v } })} /></Row>
      <Row k="Center y"><QEdit dim="structureLength" value={f.center.y} onCommit={v => upd('ย้ายฐานราก', { center: { ...f.center, y: v } })} /></Row>
      <Row k="Top level"><QEdit dim="structureLength" value={f.topZ} onCommit={v => upd('ระดับฐานราก', { topZ: v })} /></Row>
      <Row k="B"><QEdit dim="sectionLength" value={f.size.B} onCommit={v => upd('ขนาดฐานราก', { size: { B: v } })} /></Row>
      <Row k="L"><QEdit dim="sectionLength" value={f.size.L} onCommit={v => upd('ขนาดฐานราก', { size: { L: v } })} /></Row>
      <Row k="H"><QEdit dim="sectionLength" value={f.size.H} onCommit={v => upd('ความหนาฐานราก', { size: { H: v } })} /></Row>
      <Row k="Rotation"><QEdit dim="angle" value={f.rotation} onCommit={v => upd('หมุนฐานราก', { rotation: v })} /></Row>
      <Row k="Material"><MaterialSelect p={p} value={f.materialId} onChange={v => upd('วัสดุฐานราก', { materialId: v })} /></Row>
      <Row k="Volume">{fmt('volume', footingVolume(f))} <small>(provisional)</small></Row>
      {f.kind === 'pileCap' && <>
        <Row k="Piles">{piles.length} ต้น{e ? ` · สำรวจแล้ว ${e.surveyed}` : ''} {piles.length > 0 && <button className="linkish" onClick={() => select(piles.map(q => ({ kind: 'pile' as const, id: q.id })))}>เลือกเข็ม</button>}</Row>
        <div className="psub">เยื้องศูนย์กลุ่มเข็มจาก{e?.reference.from === 'column' ? 'เสา' : 'ศูนย์ฐานราก'} (เรขาคณิต)</div>
        <Row k="ตามแบบ"><span data-testid="ecc-design">{ecc(e?.design ?? null)}</span></Row>
        <Row k="ตามจริง"><span data-testid="ecc-asbuilt">{e?.asBuilt ? ecc(e.asBuilt) : 'ยังไม่มีผลสำรวจ'}</span></Row>
        <p className="note">ค่าเยื้องศูนย์คิดจากศูนย์ถ่วงของกลุ่มเข็ม (เข็มเท่ากันทุกต้น) เทียบกับเสา ใช้สำหรับวิเคราะห์เข็มเยื้องศูนย์ใน Package 02 · ยังไม่ใช่ผลคำนวณแรงในเข็ม</p>
      </>}
    </>
  );
}

function SlabProps({ p, id }: { p: Project; id: string }) {
  const apply = useApp(s => s.apply);
  const s = p.slabs.find(q => q.id === id);
  if (!s) return null;
  const upd = (what: string, patch: SlabPatch) => apply(`${what} ${s.id}`, q => updateSlab(q, s.id, patch));
  const st = p.stories.find(q => q.id === s.storyId);
  const m2 = (v: number) => `${(v / UNIT_TABLE.area['m²']).toFixed(2)} m²`;
  return (
    <>
      <h3>SLAB {s.id}</h3>
      <Row k="Name"><Edit value={s.name} onCommit={v => upd('ชื่อพื้น', { name: v })} /></Row>
      <Row k="Kind"><select className="pedit" data-testid="slab-kind" value={s.kind} onChange={e => upd('ชนิดพื้น', { kind: e.target.value as SlabKind })}>{SLAB_KINDS.map(k => <option key={k} value={k}>{SLAB_KIND_LABEL[k]}</option>)}</select></Row>
      <Row k="Story">{st?.name ?? `ไม่พบชั้น ${s.storyId}`}</Row>
      <Row k="Level offset"><QEdit dim="sectionLength" value={s.levelOffset} onCommit={v => upd('ระดับพื้น', { levelOffset: v })} /></Row>
      <Row k="Top of slab">{st ? fmt('structureLength', slabTopZ(p, s)) : '—'}</Row>
      <Row k={s.kind === 'precast' ? 'Plank thickness' : 'Thickness'}><QEdit dim="sectionLength" value={s.thickness} onCommit={v => upd('ความหนาพื้น', { thickness: v })} /></Row>
      {s.kind === 'precast' && <>
        <Row k="Topping"><QEdit dim="sectionLength" value={s.topping} onCommit={v => upd('ความหนา topping', { topping: v })} /></Row>
        <Row k="Span direction"><QEdit dim="angle" value={s.spanAngle} onCommit={v => upd('ทิศทางพาด', { spanAngle: v })} /></Row>
        <Row k="Total depth">{fmt('sectionLength', slabDepth(s))}</Row>
      </>}
      <Row k="Material"><MaterialSelect p={p} value={s.materialId} onChange={v => upd('วัสดุพื้น', { materialId: v })} /></Row>
      <Row k="Boundary">{s.boundary.length} จุด</Row>
      <Row k="Net area"><span data-testid="slab-area">{m2(slabNetArea(s))}</span></Row>
      <Row k={s.kind === 'precast' ? 'Topping concrete' : 'Concrete'}><span data-testid="slab-volume">{fmt('volume', slabConcreteVolume(s))}</span> <small>(provisional)</small></Row>
      <div className="psub">ช่องเปิด ({s.openings.length})</div>
      {s.openings.map(o => (
        <Row key={o.id} k={o.id}>{OPENING_KIND_LABEL[o.kind]}{o.name ? ` · ${o.name}` : ''} · {m2(Math.abs(signedArea(o.boundary)))}
          {' '}<button className="linkish" onClick={() => apply(`ลบช่องเปิด ${o.id}`, q => removeOpening(q, s.id, o.id))}>ลบ</button></Row>
      ))}
      <Row k=""><button className="btn" data-testid="slab-add-opening" onClick={() => useApp.getState().openDialog('opening')}>เพิ่มช่องเปิด…</button></Row>
      <p className="note">ปริมาณคิดจากขอบที่วาด ยังไม่หักส่วนที่ซ้อนกับคาน/เสา · ยังไม่ใช่ BOQ · ยังไม่มีการคำนวณน้ำหนัก/เหล็กเสริม</p>
    </>
  );
}

function PileProps({ p, id }: { p: Project; id: string }) {
  const apply = useApp(s => s.apply);
  const q = p.piles.find(x => x.id === id);
  if (!q) return null;
  const upd = (what: string, patch: PilePatch) => apply(`${what} ${q.id}`, s => updatePiles(s, [q.id], patch));
  const asb = (mode: 'xy' | 'offset', x: number, y: number) => apply(`ตำแหน่งจริง ${q.id}`, s => setPilesAsBuilt(s, [{ pileId: q.id, mode, x, y }]));
  const dev = pileDeviation(q);
  const over = !!dev && dev.d > FOUNDATION_RULES.asBuiltTolerance;
  return (
    <>
      <h3>PILE {q.id}</h3>
      <Row k="Type"><select className="pedit" value={q.type} onChange={e => upd('ชนิดเข็ม', { type: e.target.value as Pile['type'] })}>{(Object.keys(PILE_TYPE_LABEL) as Pile['type'][]).map(k => <option key={k} value={k}>{PILE_TYPE_LABEL[k]}</option>)}</select></Row>
      <Row k={q.type === 'bored' ? 'Diameter' : 'Size'}><QEdit dim="sectionLength" value={q.size} onCommit={v => upd('ขนาดเข็ม', { size: v })} /></Row>
      <Row k="Length"><QEdit dim="structureLength" value={q.length} onCommit={v => upd('ความยาวเข็ม', { length: v })} /></Row>
      <Row k="Head (cut-off)"><QEdit dim="structureLength" value={q.headZ} onCommit={v => upd('ระดับหัวเข็ม', { headZ: v })} /></Row>
      <Row k="Tip">{fmt('structureLength', q.headZ - q.length)}</Row>
      <Row k="Footing">{q.footingId ?? '—'}</Row>
      <Row k="Material"><MaterialSelect p={p} value={q.materialId} onChange={v => upd('วัสดุเข็ม', { materialId: v })} /></Row>
      <Row k="Volume">{fmt('volume', pileVolume(q))} <small>(provisional)</small></Row>
      <div className="psub">ตำแหน่งตามแบบ (design)</div>
      <Row k="x"><QEdit dim="structureLength" value={q.design.x} onCommit={v => upd('ตำแหน่งตามแบบ', { design: { ...q.design, x: v } })} /></Row>
      <Row k="y"><QEdit dim="structureLength" value={q.design.y} onCommit={v => upd('ตำแหน่งตามแบบ', { design: { ...q.design, y: v } })} /></Row>
      <div className="psub">ตำแหน่งจริงหลังติดตั้ง (as-built){q.asBuilt?.surveyedAt ? ` · สำรวจ ${q.asBuilt.surveyedAt}` : ''}</div>
      <Row k="ค่าเยื้อง dx"><QEdit dim="sectionLength" value={dev?.dx ?? 0} onCommit={v => asb('offset', v, dev?.dy ?? 0)} /></Row>
      <Row k="ค่าเยื้อง dy"><QEdit dim="sectionLength" value={dev?.dy ?? 0} onCommit={v => asb('offset', dev?.dx ?? 0, v)} /></Row>
      <Row k="x จริง"><QEdit dim="structureLength" value={q.asBuilt?.x ?? NaN} onCommit={v => asb('xy', v, q.asBuilt?.y ?? q.design.y)} /></Row>
      <Row k="y จริง"><QEdit dim="structureLength" value={q.asBuilt?.y ?? NaN} onCommit={v => asb('xy', q.asBuilt?.x ?? q.design.x, v)} /></Row>
      <Row k="เยื้องรวม"><span data-testid="pile-deviation" className={over ? 'warn' : ''}>{dev ? `${fmt('sectionLength', dev.d)}${over ? ` เกิน ${FOUNDATION_RULES.asBuiltTolerance} มม. (ค่าตัวอย่าง)` : ''}` : 'ยังไม่มีผลสำรวจ (ใช้ตำแหน่งตามแบบ)'}</span></Row>
      {q.asBuilt && <Row k=""><button className="btn" onClick={() => apply(`ล้างตำแหน่งจริง ${q.id}`, s => clearPilesAsBuilt(s, [q.id]))}>กลับไปใช้ตำแหน่งตามแบบ</button></Row>}
      {q.asBuilt?.note && <Row k="Note">{q.asBuilt.note}</Row>}
    </>
  );
}

function NodeProps({ p, id }: { p: Project; id: string }) {
  const n = p.nodes.find(q => q.id === id);
  const apply = useApp(s => s.apply);
  if (!n) return <p className="hint">ไม่พบ {id}</p>;
  const gl = (ax: 'x' | 'y') => p.grids[ax].find(g => g.id === n.grid[ax])?.label ?? '—';
  const up = (patch: { x?: number; y?: number; z?: number }) => apply(`ย้ายจุดต่อ ${id}`, q => updateNode(q, id, patch));
  const cm = connectedMembers(p, id);
  return (
    <>
      <h3>NODE {n.id}</h3>
      <Row k="Node ID">{n.id}</Row>
      <Row k="X"><QEdit dim="structureLength" value={n.x} onCommit={v => up({ x: v })} /></Row>
      <Row k="Y"><QEdit dim="structureLength" value={n.y} onCommit={v => up({ y: v })} /></Row>
      <Row k="Z"><QEdit dim="structureLength" value={n.z} onCommit={v => up({ z: v })} /></Row>
      <Row k="Coordinate system">Global (right-handed, Z up)</Row>
      <Row k="Story">{p.stories.find(s => s.id === n.storyId)?.name ?? '—'}</Row>
      <Row k="Grid">{gl('x')} / {gl('y')}</Row>
      <Row k="Restraint">{n.restraintId ?? 'none'} <small>(Package 02)</small></Row>
      <Row k="Connected members">{cm.length ? cm.join(', ') : 'none'}</Row>
      {Object.keys(n.metadata).length > 0 && <Row k="Metadata"><code>{JSON.stringify(n.metadata)}</code></Row>}
    </>
  );
}

function GridProps({ p, id }: { p: Project; id: string }) {
  const apply = useApp(s => s.apply);
  const axis = p.grids.x.some(g => g.id === id) ? 'x' : 'y';
  const g = p.grids[axis].find(q => q.id === id);
  if (!g) return <p className="hint">ไม่พบกริด</p>;
  const imp = gridImpact(p, id);
  return (
    <>
      <h3>GRID {g.label}</h3>
      <Row k="Axis">{axis === 'x' ? 'X (เส้นคงที่ X)' : 'Y (เส้นคงที่ Y)'}</Row>
      <Row k="Label"><Edit value={g.label} onCommit={v => apply('เปลี่ยนชื่อกริด', q => updateGridLine(q, id, { label: v }))} /></Row>
      <Row k="Coordinate"><QEdit dim="structureLength" value={g.coord} onCommit={v => editGridCoord(id, v)} /></Row>
      {/* Package 01.10 (v9): stories this line applies to (shown, snapped and used by grid commands there only) */}
      <Row k="Stories"><GridRangeEdit p={p} value={g.storyRange} testId="grid-story-range" onChange={r => apply('ช่วงชั้นของกริด', q => setGridStoryRange(q, id, r))} /></Row>
      <Row k="Referenced by">{imp.nodeIds.length} จุดต่อ, {imp.memberIds.length} ชิ้นส่วน</Row>
    </>
  );
}

/** Grid coordinate edit with impact confirmation. */
export function editGridCoord(id: string, coord: number) {
  const st = useApp.getState();
  const imp = gridImpact(st.project, id);
  let mode: 'move-objects' | 'detach-objects' | undefined;
  if (imp.nodeIds.length) {
    const yes = window.confirm(`กริดนี้มีจุดต่ออ้างอิง ${imp.nodeIds.length} จุด และชิ้นส่วนที่ได้รับผล ${imp.memberIds.length} ชิ้น\n\nOK = ย้ายองค์อาคารตามกริด\nCancel = ไม่ย้าย (ถามต่อ)`);
    if (yes) mode = 'move-objects';
    else if (window.confirm('ให้องค์อาคารอยู่ที่เดิมและยกเลิกการอ้างอิงกริดนี้หรือไม่?\n(Cancel = ยกเลิกการแก้ไขกริด)')) mode = 'detach-objects';
    else return;
  }
  if (st.apply('แก้ระยะกริด', q => updateGridLine(q, id, { coord }, mode)) && imp.nodeIds.length) {
    st.message('warning', mode === 'move-objects' ? `ย้ายจุดต่อ ${imp.nodeIds.length} จุดตามกริด` : `ยกเลิกการอ้างอิงกริดของจุดต่อ ${imp.nodeIds.length} จุด`);
  }
}

function StoryProps({ p, id }: { p: Project; id: string }) {
  const apply = useApp(s => s.apply);
  const setView = useApp(s => s.setView);
  const s = p.stories.find(q => q.id === id);
  if (!s) return <p className="hint">ไม่พบชั้น</p>;
  const h = storyHeight(p, id);
  const imp = storyImpact(p, id);
  const editElev = (v: number) => {
    if (imp.nodeIds.length && !window.confirm(`ชั้นนี้มีจุดต่อ ${imp.nodeIds.length} จุด และชิ้นส่วน ${imp.memberIds.length} ชิ้น จะย้ายตามระดับใหม่ ยืนยัน?`)) return;
    apply('แก้ระดับชั้น', q => updateStory(q, id, { elevation: v }, true));
  };
  return (
    <>
      <h3>STORY {s.name}</h3>
      <Row k="Story ID">{s.id}</Row>
      <Row k="Name"><Edit value={s.name} onCommit={v => apply('เปลี่ยนชื่อชั้น', q => updateStory(q, id, { name: v }))} /></Row>
      <Row k="Elevation"><QEdit dim="structureLength" value={s.elevation} onCommit={editElev} /></Row>
      <Row k="Story height">{h === null ? '— (ชั้นบนสุด)' : fmt('structureLength', h)}</Row>
      <Row k="Description"><Edit value={s.description} onCommit={v => apply('คำอธิบายชั้น', q => updateStory(q, id, { description: v }))} /></Row>
      <Row k="Visible"><input type="checkbox" checked={s.visible} onChange={e => apply('แสดง/ซ่อนชั้น', q => updateStory(q, id, { visible: e.target.checked }))} /></Row>
      <Row k="Objects">{imp.nodeIds.length} จุดต่อ, {imp.memberIds.length} ชิ้นส่วน, {imp.slabIds.length} พื้น (พื้นเลื่อนตามระดับชั้นเสมอ)</Row>
      <Row k=""><button className="btn" disabled={p.view.activeStoryId === id} onClick={() => setView({ activeStoryId: id })}>Activate Story</button></Row>
    </>
  );
}

function MaterialProps({ p, id }: { p: Project; id: string }) {
  const apply = useApp(s => s.apply);
  const m = p.materials.find(q => q.id === id);
  if (!m) return <p className="hint">ไม่พบวัสดุ</p>;
  const up = (patch: Partial<Material>) => apply('แก้วัสดุ', q => updateMaterial(q, id, patch));
  const numUp = (key: 'poisson' | 'thermal', text: string, ok: (v: number) => boolean, msg: string) => {
    const v = parseNumber(text);
    if (v === null || !ok(v)) return useApp.getState().message('error', msg);
    up({ [key]: v } as never);
  };
  const S = (k: 'fc' | 'E' | 'fy' | 'fu', label: string) => <Row k={label}><QEdit dim="stress" value={(m as unknown as Record<string, number>)[k]} onCommit={v => up({ [k]: v } as never)} /></Row>;
  return (
    <>
      <h3>MATERIAL {m.id}</h3>
      {m.sample && <div className="sample-note">SAMPLE DATA — ใช้ทดสอบซอฟต์แวร์เท่านั้น ยังไม่ได้ตรวจสอบกับมาตรฐาน</div>}
      <Row k="Kind">{m.kind === 'concrete' ? 'Concrete' : m.kind === 'rebar' ? 'Reinforcing Steel' : 'Structural Steel'}</Row>
      <Row k="Name"><Edit value={m.name} onCommit={v => up({ name: v })} /></Row>
      {m.kind !== 'concrete' && <Row k="Grade"><Edit value={m.grade} onCommit={v => up({ grade: v } as never)} /></Row>}
      {m.kind === 'concrete' ? S('fc', "fc′") : <>{S('fy', 'fy')}{S('fu', 'fu')}</>}
      {S('E', 'E')}
      {m.kind !== 'rebar' && <Row k="Poisson ν"><Edit value={String(m.poisson)} onCommit={v => numUp('poisson', v, x => x >= 0 && x < 0.5, 'Poisson ν ต้องเป็นตัวเลข 0 ≤ ν < 0.5')} /></Row>}
      <Row k="Density"><QEdit dim="density" value={m.density} onCommit={v => up({ density: v })} /></Row>
      {m.kind === 'concrete' && <Row k="Thermal α (1/°C)"><Edit value={String(m.thermal)} onCommit={v => numUp('thermal', v, x => x >= 0, 'Thermal α ต้องเป็นตัวเลขที่ไม่ติดลบ')} /></Row>}
      {/* editing the source text never changes the sample flag; verification is a separate confirmed step */}
      <Row k="Source"><Edit value={m.source} onCommit={v => up({ source: v })} /></Row>
      <Row k="Verification">{verificationProblem(m) === null && !m.sample
        ? <span data-testid="mat-verified">ตรวจสอบแล้ว: {m.verification!.standard} {m.verification!.clause} โดย {m.verification!.verifiedBy} ({m.verification!.verifiedAt.slice(0, 10)})</span>
        : <span>{m.verification ? `บันทึกเดิมไม่ตรงกับค่าปัจจุบัน (${verificationProblem(m)})` : 'ยังไม่ได้ตรวจสอบ'}</span>}</Row>
      <VerifyMaterialForm key={m.id + (m.verification?.verifiedAt ?? '')} id={m.id} />
    </>
  );
}

function SectionProps({ p, id }: { p: Project; id: string }) {
  const apply = useApp(s => s.apply);
  const s = p.sections.find(q => q.id === id);
  if (!s) return <p className="hint">ไม่พบหน้าตัด</p>;
  const r = computeSectionProps(s);
  const used = p.members.filter(m => m.sectionId === id).length;
  return (
    <>
      <h3>SECTION {s.name}</h3>
      <Row k="Section ID">{s.id}</Row>
      <Row k="Name"><Edit value={s.name} onCommit={v => apply('เปลี่ยนชื่อหน้าตัด', q => updateSection(q, id, { name: v }))} /></Row>
      <Row k="Shape">{SHAPE_INFO[s.shape].label}</Row>
      {SHAPE_INFO[s.shape].dims.map(k => <Row key={k} k={k}><QEdit dim="sectionLength" value={s.dims[k]} onCommit={v => apply('แก้ขนาดหน้าตัด', q => updateSection(q, id, { dims: { [k]: v } }))} /></Row>)}
      <Row k="Material"><MaterialSelect p={p} value={s.materialId} onChange={v => apply('วัสดุหน้าตัด', q => updateSection(q, id, { materialId: v }))} /></Row>
      <Row k="Used by">{used} ชิ้นส่วน</Row>
      {/* schema v8 (review M-06): where the size comes from; verification is a separate confirmed step */}
      {s.sample && <div className="sample-note">SAMPLE DATA — ขนาดจากตารางตัวอย่าง/โมเดลตัวอย่าง ยังไม่ได้ตรวจสอบกับมาตรฐาน</div>}
      <Row k="Source"><Edit value={s.source ?? ''} onCommit={v => apply('แหล่งที่มาหน้าตัด', q => updateSection(q, id, { source: v }))} /></Row>
      <Row k="Provenance"><span data-testid="sec-provenance">{SECTION_PROVENANCE_LABEL[sectionProvenance(s)]}</span>
        {s.verification && <small> — {sectionVerificationProblem(s) ?? `${s.verification.standard} ${s.verification.clause} โดย ${s.verification.verifiedBy} (${s.verification.verifiedAt.slice(0, 10)})`}</small>}</Row>
      <VerifySectionForm key={s.id + (s.verification?.verifiedAt ?? '')} id={s.id} />
      <div className="psub">Computed properties</div>
      {r.status === 'ok' ? <>
        <Row k="A">{fmt('sectionArea', r.props.A)}</Row>
        <Row k="Centroid (y, z)">{fmt('sectionLength', r.props.cy)}, {fmt('sectionLength', r.props.cz)}</Row>
        <Row k="Iy (about local 2)">{fmt('sectionInertia', r.props.Iy)}</Row>
        <Row k="Iz (about local 3)">{fmt('sectionInertia', r.props.Iz)}</Row>
        <Row k="Sy">{fmt('sectionModulus', r.props.Sy)}</Row>
        <Row k="Sz">{fmt('sectionModulus', r.props.Sz)}</Row>
        <Row k="J">{fmt('sectionInertia', r.props.J)} <small>({r.props.jMethod})</small></Row>
        <Row k="Local axis">b ตามแกน 2 (y), h ตามแกน 3 (z)</Row>
        {STEEL_SHAPES.has(s.shape) && <p className="note">คำนวณจากขนาด ไม่รวมรัศมีมุม/fillet{s.shape === 'angle' ? ' · Iy/Iz รอบแกนเรขาคณิต (ไม่ใช่แกนหลัก)' : ''}{['channel', 'angle', 'lippedChannel'].includes(s.shape) ? ' · centroid วัดจากขอบ −y/−z (เอว/ขาตั้งอยู่ด้าน −y) · shear center ยังไม่คำนวณ' : ''}</p>}
      </> : r.status === 'pending' ? <p className="hint warn">{r.message}</p> : <p className="hint err">{r.errors.join(', ')}</p>}
    </>
  );
}

function ProjectProps({ p }: { p: Project }) {
  const apply = useApp(s => s.apply);
  const F = (k: 'name' | 'number' | 'description' | 'client' | 'location' | 'engineer', label: string) =>
    <Row k={label}><Edit value={p.meta[k]} onCommit={v => apply('แก้ข้อมูลโปรเจค', q => ({ ...q, meta: { ...q.meta, [k]: v } }))} /></Row>;
  return (
    <>
      <h3>PROJECT</h3>
      <Row k="Project ID"><small>{p.meta.projectId}</small></Row>
      {F('name', 'Project Name')}{F('number', 'Project Number')}{F('description', 'Description')}{F('client', 'Client')}{F('location', 'Location')}{F('engineer', 'Engineer')}
      <Row k="Created">{new Date(p.meta.createdAt).toLocaleString()}</Row>
      <Row k="Modified">{new Date(p.meta.modifiedAt).toLocaleString()}</Row>
      <Row k="Project version">{p.meta.projectVersion}</Row>
      <Row k="Schema">{p.schema} v{p.schemaVersion}</Row>
      <Row k="Coordinate system">Global right-handed, Z up</Row>
      <Row k="Merge tolerance">{fmt('structureLength', p.settings.mergeTolerance, 'mm')}</Row>
    </>
  );
}

/** Schema v8 (review M-06): verifying a section records the standard and a snapshot of shape, dims, material. */
function VerifySectionForm({ id }: { id: string }) {
  const apply = useApp(s => s.apply);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ standard: '', clause: '', verifiedBy: '', note: '', checked: false });
  if (!open) return <Row k=""><button className="btn" onClick={() => setOpen(true)}>บันทึกการตรวจสอบหน้าตัดกับมาตรฐาน…</button></Row>;
  const ok = f.standard.trim().length >= 3 && f.clause.trim() && f.verifiedBy.trim() && f.checked;
  const field = (k: 'standard' | 'clause' | 'verifiedBy' | 'note', label: string, ph: string) => (
    <Row k={label}><input aria-label={'section ' + label} value={f[k]} placeholder={ph} onChange={e => setF({ ...f, [k]: e.target.value })} /></Row>
  );
  return (
    <div className="verify-form" data-testid="verify-section-form">
      {field('standard', 'มาตรฐาน', 'ชื่อเอกสาร + ปี/ฉบับ')}
      {field('clause', 'ข้อ/ตาราง', 'เช่น ตาราง 2')}
      {field('verifiedBy', 'ผู้ตรวจ', 'ชื่อวิศวกร')}
      {field('note', 'หมายเหตุ', '')}
      <label className="chk"><input type="checkbox" checked={f.checked} onChange={e => setF({ ...f, checked: e.target.checked })} /> ข้าพเจ้าตรวจสอบรูปหน้าตัด ขนาดทุกค่า และวัสดุ กับเอกสารข้างต้นแล้ว</label>
      <div className="row-btns"><button className="btn" disabled={!ok} onClick={() => { if (ok && apply('บันทึกการตรวจสอบหน้าตัด', q => verifySection(q, id, f))) setOpen(false); }}>บันทึก</button><button className="btn" onClick={() => setOpen(false)}>ยกเลิก</button></div>
    </div>
  );
}

/**
 * Package 01.2 (M04): verifying a material creates a traceable record (standard, clause,
 * verifier, time, snapshot of the values). Nothing is filled in automatically.
 */
function VerifyMaterialForm({ id }: { id: string }) {
  const apply = useApp(s => s.apply);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ standard: '', clause: '', verifiedBy: '', note: '', checked: false });
  if (!open) return <Row k=""><button className="btn" onClick={() => setOpen(true)}>บันทึกการตรวจสอบกับมาตรฐาน…</button></Row>;
  const ok = f.standard.trim().length >= 3 && f.clause.trim() && f.verifiedBy.trim() && f.checked;
  const save = () => {
    if (!ok) return;
    if (apply('บันทึกการตรวจสอบวัสดุ', q => updateMaterial(q, id, { sample: false }, { verification: { standard: f.standard, clause: f.clause, verifiedBy: f.verifiedBy, note: f.note } }))) setOpen(false);
  };
  const field = (k: 'standard' | 'clause' | 'verifiedBy' | 'note', label: string, ph: string) => (
    <Row k={label}><input aria-label={label} value={f[k]} placeholder={ph} onChange={e => setF({ ...f, [k]: e.target.value })} /></Row>
  );
  return (
    <div className="verify-form" data-testid="verify-form">
      {field('standard', 'มาตรฐาน', 'ชื่อเอกสาร + ปี/ฉบับ')}
      {field('clause', 'ข้อ/ตาราง', 'เช่น ข้อ 4.2, ตาราง 3')}
      {field('verifiedBy', 'ผู้ตรวจ', 'ชื่อวิศวกร')}
      {field('note', 'หมายเหตุ', '')}
      <label className="chk"><input type="checkbox" checked={f.checked} onChange={e => setF({ ...f, checked: e.target.checked })} /> ข้าพเจ้าตรวจสอบค่าวัสดุทุกค่าที่แสดงกับเอกสารข้างต้นแล้ว</label>
      <div className="row-btns"><button className="btn" disabled={!ok} onClick={save}>บันทึก</button><button className="btn" onClick={() => setOpen(false)}>ยกเลิก</button></div>
    </div>
  );
}