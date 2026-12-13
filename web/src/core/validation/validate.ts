/** Model validation engine. */
import { materialProblems, verificationProblem } from '../library/materials';
import { computeSectionProps, sectionVerificationProblem, STEEL_SHAPES } from '../library/sections';
import { kindDim, MAX_DIGITS, QUANTITY_KIND_LIST, UNIT_TABLE } from '../units/units';
import { cardinalPointPending, physicalEndsFinite, physicalLength } from '../model/physical';
import { indexById } from '../model/project';
import { gridAppliesTo } from '../model/grid';
import { steelMass } from '../model/mass';
import { FOUNDATION_RULES, footingEccentricity, footingEdgeDistance, GEOM_EPS_MM, pileDeviation, pilePlan, pilesOverlap, toFootingLocal } from '../model/foundations';
import { bearingEdges, openingInside, polygonProblem, polygonsOverlap, POLYGON_PROBLEM_LABEL, slabDepth, SLAB_RULES, slabsOverlap, supportedEdges } from '../model/slabs';
import type { Pile, Project } from '../model/schema';

export type Severity = 'error' | 'warning' | 'info';
export type RefKind = 'node' | 'member' | 'material' | 'section' | 'story' | 'grid' | 'project' | 'footing' | 'pile' | 'slab';

export interface ValidationIssue {
  key: string; // stable key for React lists
  severity: Severity;
  code: string;
  message: string;
  refs: { kind: RefKind; id: string }[];
}

export function validateProject(p: Project): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  const push = (severity: Severity, code: string, message: string, refs: ValidationIssue['refs'] = []) =>
    out.push({ key: `${code}:${refs.map(r => r.id).join(',')}:${out.length}`, severity, code, message, refs });

  // ---- duplicate ids (per collection and across members/nodes) ----
  const dupCheck = (kind: RefKind, label: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) push('error', 'DUPLICATE_ID', `${label} รหัส ${id} ซ้ำ`, [{ kind, id }]);
      seen.add(id);
    }
  };
  dupCheck('node', 'จุดต่อ', p.nodes.map(n => n.id));
  dupCheck('member', 'ชิ้นส่วน', p.members.map(m => m.id));
  dupCheck('material', 'วัสดุ', p.materials.map(m => m.id));
  dupCheck('section', 'หน้าตัด', p.sections.map(s => s.id));
  dupCheck('story', 'ชั้น', p.stories.map(s => s.id));
  dupCheck('grid', 'กริด', [...p.grids.x, ...p.grids.y].map(g => g.id));
  dupCheck('footing', 'ฐานราก', p.footings.map(f => f.id));
  dupCheck('pile', 'เสาเข็ม', p.piles.map(q => q.id));
  dupCheck('slab', 'พื้น', p.slabs.map(s => s.id));

  // ---- units / settings ----
  // schema v3: one check per quantity kind (mirror of DisplayUnits.problems() in schema.py)
  for (const kind of QUANTITY_KIND_LIST) {
    const s = (p.settings.units as Record<string, { unit?: unknown; digits?: unknown } | undefined>)[kind];
    const u = s?.unit, d = s?.digits;
    if (typeof u !== 'string' || !Object.prototype.hasOwnProperty.call(UNIT_TABLE[kindDim(kind)], u)) {
      push('error', 'INCONSISTENT_UNITS', `หน่วยของ ${kind} "${String(u)}" ไม่รู้จัก`, [{ kind: 'project', id: 'settings' }]);
    } else if (typeof d !== 'number' || !Number.isInteger(d) || d < 0 || d > MAX_DIGITS) {
      push('error', 'INCONSISTENT_UNITS', `จำนวนทศนิยมของ ${kind} ต้องเป็นจำนวนเต็ม 0–${MAX_DIGITS}`, [{ kind: 'project', id: 'settings' }]);
    }
  }
  if (!(p.settings.mergeTolerance > 0)) push('error', 'INVALID_TOLERANCE', 'Merge tolerance ต้องมากกว่า 0', [{ kind: 'project', id: 'settings' }]);

  // ---- stories ----
  const st = [...p.stories].sort((a, b) => a.elevation - b.elevation);
  for (let i = 1; i < st.length; i++) {
    if (st[i].elevation - st[i - 1].elevation < p.settings.mergeTolerance) push('error', 'DUPLICATE_STORY_LEVEL', `ระดับชั้น ${st[i - 1].name} และ ${st[i].name} ซ้ำกัน`, [{ kind: 'story', id: st[i].id }]);
  }

  // ---- grid story ranges (v9, Package 01.10) ----
  for (const g of [...p.grids.x, ...p.grids.y]) {
    const r = g.storyRange;
    if (r && (!p.stories.some(s => s.id === r.from) || !p.stories.some(s => s.id === r.to))) {
      push('warning', 'INVALID_GRID_STORY_RANGE', `กริด ${g.label} อ้างถึงชั้นที่ไม่มี (${r.from}–${r.to}) — ถือว่าใช้ทุกชั้น`, [{ kind: 'grid', id: g.id }]);
    }
  }

  // ---- nodes ----
  const tol = p.settings.mergeTolerance;
  for (const n of p.nodes) {
    if (![n.x, n.y, n.z].every(Number.isFinite)) push('error', 'INVALID_COORDINATE', `จุดต่อ ${n.id} มีพิกัดไม่ถูกต้อง`, [{ kind: 'node', id: n.id }]);
    if (n.storyId && !p.stories.some(s => s.id === n.storyId)) push('warning', 'INVALID_STORY_REF', `จุดต่อ ${n.id} อ้างถึงชั้นที่ไม่มี (${n.storyId})`, [{ kind: 'node', id: n.id }]);
    const s = n.storyId ? p.stories.find(q => q.id === n.storyId) : null;
    if (s && Math.abs(s.elevation - n.z) > tol) push('warning', 'STORY_ELEVATION_MISMATCH', `จุดต่อ ${n.id} อยู่ไม่ตรงระดับชั้น ${s.name}`, [{ kind: 'node', id: n.id }]);
    for (const ax of ['x', 'y'] as const) {
      const gid = n.grid[ax];
      if (!gid) continue;
      const g = p.grids[ax].find(q => q.id === gid);
      if (!g) push('warning', 'INVALID_GRID_REF', `จุดต่อ ${n.id} อ้างถึงกริดที่ไม่มี (${gid})`, [{ kind: 'node', id: n.id }]);
      else if (Math.abs(g.coord - n[ax]) > tol) push('warning', 'GRID_POSITION_MISMATCH', `จุดต่อ ${n.id} ไม่อยู่บนกริด ${g.label}`, [{ kind: 'node', id: n.id }]);
      else if (s && !gridAppliesTo(p, g, s.id)) push('warning', 'GRID_REF_OUTSIDE_STORY_RANGE', `จุดต่อ ${n.id} อ้างกริด ${g.label} ซึ่งไม่ได้ใช้ที่ชั้น ${s.name}`, [{ kind: 'node', id: n.id }, { kind: 'grid', id: g.id }]);
    }
  }
  // duplicate positions via spatial hash
  const cell = Math.max(tol, 1e-6), buckets = new Map<string, typeof p.nodes>();
  for (const n of p.nodes) {
    if (![n.x, n.y, n.z].every(Number.isFinite)) continue;
    const ci = Math.floor(n.x / cell), cj = Math.floor(n.y / cell), ck = Math.floor(n.z / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const q of buckets.get(`${ci + a},${cj + b},${ck + c}`) ?? []) {
        if (Math.hypot(q.x - n.x, q.y - n.y, q.z - n.z) <= tol) push('error', 'DUPLICATE_NODE', `จุดต่อ ${q.id} และ ${n.id} อยู่ตำแหน่งเดียวกัน (ภายใน ${tol} มม.)`, [{ kind: 'node', id: q.id }, { kind: 'node', id: n.id }]);
      }
    }
    const k = `${ci},${cj},${ck}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(n);
  }

  // ---- materials ----
  for (const m of p.materials) {
    for (const msg of materialProblems(m)) push('error', 'INVALID_MATERIAL', `วัสดุ ${m.id}: ${msg}`, [{ kind: 'material', id: m.id }]);
    if (m.sample) push('info', 'SAMPLE_MATERIAL', `วัสดุ ${m.id} เป็นข้อมูลตัวอย่าง (Sample Data) ไม่ได้ตรวจสอบกับมาตรฐาน`, [{ kind: 'material', id: m.id }]);
    else {
      const why = verificationProblem(m);
      if (why) push('error', 'UNVERIFIED_MATERIAL', `วัสดุ ${m.id} ไม่ได้ระบุเป็น Sample แต่ไม่มีบันทึกการตรวจสอบมาตรฐานที่ใช้ได้: ${why}`, [{ kind: 'material', id: m.id }]);
    }
  }

  // ---- sections ----
  const mats = indexById(p.materials);
  for (const s of p.sections) {
    if (!mats.has(s.materialId)) push('error', 'INVALID_MATERIAL_REF', `หน้าตัด ${s.id} อ้างถึงวัสดุที่ไม่มี (${s.materialId})`, [{ kind: 'section', id: s.id }]);
    const r = computeSectionProps(s);
    if (r.status === 'invalid') push('error', 'INVALID_SECTION_DIMENSION', `หน้าตัด ${s.id}: ${r.errors.join(', ')}`, [{ kind: 'section', id: s.id }]);
    if (r.status === 'pending') push('warning', 'SECTION_PROPS_PENDING', `หน้าตัด ${s.id}: ${r.message}`, [{ kind: 'section', id: s.id }]);
    // Package 01.8a: a steel shape made of a non-steel material is almost certainly a mistake
    const mk = mats.get(s.materialId)?.kind;
    if (STEEL_SHAPES.has(s.shape) && mk && mk !== 'steel') push('warning', 'SECTION_MATERIAL_MISMATCH', `หน้าตัด ${s.id}: รูปหน้าตัดเหล็ก (${s.shape}) แต่วัสดุเป็น ${mk}`, [{ kind: 'section', id: s.id }]);
    // schema v8 (review M-06): a verification record must still describe the section exactly
    if (s.verification) {
      const why = sectionVerificationProblem(s);
      if (why) push('warning', 'SECTION_VERIFICATION_STALE', `หน้าตัด ${s.id}: บันทึกการตรวจสอบใช้ไม่ได้ — ${why}`, [{ kind: 'section', id: s.id }]);
    }
  }
  const sampleSecs = p.sections.filter(s => s.sample === true);
  if (sampleSecs.length) push('info', 'SAMPLE_SECTION', `หน้าตัด ${sampleSecs.length} รายการเป็นข้อมูลตัวอย่าง (Sample) ยังไม่ได้ตรวจสอบกับมาตรฐาน`, sampleSecs.slice(0, 200).map(s => ({ kind: 'section' as const, id: s.id })));

  // ---- members ----
  const nodes = indexById(p.nodes), secs = indexById(p.sections);
  const storyIds = new Set(p.stories.map(s => s.id));
  const degree = new Map<string, number>();
  for (const m of p.members) for (const id of [m.startNode, m.endNode]) degree.set(id, (degree.get(id) ?? 0) + 1);
  const pairSeen = new Map<string, string>();
  let steelTotal = 0; // kg, review M-01
  for (const m of p.members) {
    const ref = [{ kind: 'member' as const, id: m.id }];
    const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
    if (!a) push('error', 'MISSING_NODE_REF', `${m.id}: ไม่พบจุดเริ่ม ${m.startNode}`, ref);
    if (!b) push('error', 'MISSING_NODE_REF', `${m.id}: ไม่พบจุดปลาย ${m.endNode}`, ref);
    if (!secs.has(m.sectionId)) push('error', 'INVALID_SECTION_REF', `${m.id}: ไม่พบหน้าตัด ${m.sectionId}`, ref);
    if (!mats.has(m.materialId)) push('error', 'INVALID_MATERIAL_REF', `${m.id}: ไม่พบวัสดุ ${m.materialId}`, ref);
    // Package 01.9: end releases are referenced by roof-framing webs, purlins, braces and posts
    if (m.releaseId !== null && !p.future.endReleases.some(r => r.id === m.releaseId)) push('error', 'INVALID_RELEASE_REF', `${m.id}: ไม่พบ end release ${m.releaseId}`, ref);
    const sec = secs.get(m.sectionId);
    if (sec && sec.materialId !== m.materialId) push('info', 'MATERIAL_DIFFERS_FROM_SECTION', `${m.id}: วัสดุของชิ้นส่วนต่างจากวัสดุของหน้าตัด ${sec.name}`, ref);
    if (m.type === 'beam' && cardinalPointPending(m.cardinalPoint, sec?.shape)) push('warning', 'CARDINAL_POINT_PENDING', `${m.id}: cardinal point ${m.cardinalPoint} ของหน้าตัด ${sec!.shape} ยัง Pending (ยังไม่คำนวณ shear center ของหน้าตัดไม่สมมาตร) — วางที่ centroid แทน`, ref);
    const offOk = [m.offsets.start, m.offsets.end].every(v => Number.isFinite(v) && v >= 0);
    if (!offOk) push('error', 'INVALID_OFFSET', `${m.id}: end offset ต้องเป็นตัวเลขที่ไม่ติดลบ`, ref);
    // story references of the member must exist and agree with its nodes
    const sref = m.type === 'column' ? [m.baseStoryId, m.topStoryId] : [m.storyId];
    if (sref.some(s => s && !storyIds.has(s))) push('warning', 'INVALID_STORY_REF', `${m.id}: อ้างถึงชั้นที่ไม่มี`, ref);
    if (a && b) {
      const mismatch = m.type === 'column'
        ? (a.storyId !== null && m.baseStoryId !== a.storyId) || (b.storyId !== null && m.topStoryId !== b.storyId)
        : a.storyId !== null && a.storyId === b.storyId && m.storyId !== a.storyId;
      if (mismatch) push('warning', 'MEMBER_STORY_MISMATCH', `${m.id}: ระดับชั้นของชิ้นส่วนไม่ตรงกับระดับชั้นของจุดต่อ`, ref);
      const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      // Package 01.5 review C01: analytical line (node → node) AND physical line (after level
      // offsets) are both checked; end offsets are measured on the physical line, the same
      // length the drawing and the quantities use. Same rules in engine/validate.py.
      const Lp = physicalLength(m, a, b);
      if (!Number.isFinite(L) || !Number.isFinite(m.rotation)) push('error', 'NON_FINITE_GEOMETRY', `${m.id}: ความยาวหรือแกนท้องถิ่นคำนวณไม่ได้ (เกินช่วงตัวเลข)`, ref);
      else if (L <= tol) push('error', 'ZERO_LENGTH_MEMBER', `${m.id}: ความยาวเป็นศูนย์`, ref);
      else if (!Number.isFinite(Lp) || !physicalEndsFinite(m, a, b)) push('error', 'NON_FINITE_GEOMETRY', `${m.id}: ความยาวหรือพิกัดของชิ้นส่วนจริง (หลัง level offset) เกินช่วงตัวเลข`, ref);
      else if (Lp <= tol) push('error', 'ZERO_LENGTH_PHYSICAL', `${m.id}: level offset ทำให้ชิ้นส่วนจริงยาวเป็นศูนย์`, ref);
      else if (offOk && m.offsets.start + m.offsets.end >= Lp) push('error', 'INVALID_OFFSET', `${m.id}: end offset รวมยาวกว่าชิ้นส่วน`, ref);
      if (m.type === 'column' && Number.isFinite(L) && L > tol && a.z > b.z + tol) push('warning', 'COLUMN_REVERSED', `${m.id}: จุดเริ่มของเสาอยู่สูงกว่าจุดปลาย`, ref);
      if (Number.isFinite(L) && L > tol) {
        const vertical = Math.abs(b.z - a.z) / L >= 0.999999;
        if (m.type === 'column' && !vertical) push('warning', 'INCLINED_COLUMN', `${m.id}: เสาไม่ตั้งฉาก (เอียง)`, ref);
        // a vertical web of a truss is framing, not a mis-drawn beam (Package 01.9)
        if (m.type === 'beam' && vertical && typeof m.metadata.trussRole !== 'string') push('warning', 'VERTICAL_BEAM', `${m.id}: คานอยู่ในแนวดิ่ง`, ref);
      }
      // review M-01: steel mass = area × clear length × density must be a representable number
      // (no overflow, no underflow of a positive product to 0 / subnormal); same rule in validate.py
      const mat = mats.get(m.materialId), sp = sec ? computeSectionProps(sec) : null;
      if (mat?.kind === 'steel' && sp?.status === 'ok' && offOk && physicalEndsFinite(m, a, b)) {
        const Lc = Lp - m.offsets.start - m.offsets.end, v = sp.props.A * Lc;
        if (Number.isFinite(v) && Lc > 0) {
          const ms = steelMass(v, mat.density);
          if (Number.isNaN(ms)) push('error', 'STEEL_MASS_OUT_OF_RANGE', `${m.id}: มวลเหล็ก (ปริมาตร × ความหนาแน่น ${mat.density} kg/m³) เกินช่วงตัวเลขที่แทนค่าได้ — ตรวจความหนาแน่นของวัสดุ ${mat.id}`, ref);
          else steelTotal += ms;
        }
      }
      const sig = [m.startNode, m.endNode].sort().join('|');
      const prev = pairSeen.get(sig);
      if (prev) push('error', 'DUPLICATE_MEMBER', `${prev} และ ${m.id} ซ้อนกันระหว่างจุดต่อเดียวกัน`, [{ kind: 'member', id: prev }, ...ref]);
      else pairSeen.set(sig, m.id);
      if ((degree.get(m.startNode) ?? 0) === 1 && (degree.get(m.endNode) ?? 0) === 1) {
        push('warning', 'DISCONNECTED_MEMBER', `${m.id}: ไม่เชื่อมกับชิ้นส่วนอื่น`, ref);
      }
    }
  }
  if (!Number.isFinite(steelTotal)) push('error', 'STEEL_MASS_TOTAL_OUT_OF_RANGE', 'มวลเหล็กรวมของโมเดลเกินช่วงตัวเลขที่แทนค่าได้ — ตรวจความหนาแน่นของวัสดุเหล็ก', []);
  const unused = p.nodes.filter(n => !degree.has(n.id));
  if (unused.length) push('info', 'UNUSED_NODES', `มีจุดต่อที่ไม่มีชิ้นส่วนเชื่อม ${unused.length} จุด`, unused.slice(0, 200).map(n => ({ kind: 'node' as const, id: n.id })));

  // ---- connectivity (graph components) ----
  if (p.members.length) {
    const adj = new Map<string, string[]>();
    for (const m of p.members) {
      if (!nodes.has(m.startNode) || !nodes.has(m.endNode)) continue;
      (adj.get(m.startNode) ?? adj.set(m.startNode, []).get(m.startNode)!).push(m.endNode);
      (adj.get(m.endNode) ?? adj.set(m.endNode, []).get(m.endNode)!).push(m.startNode);
    }
    const comp = new Map<string, number>();
    let c = 0;
    for (const start of adj.keys()) {
      if (comp.has(start)) continue;
      const stack = [start];
      comp.set(start, c);
      while (stack.length) for (const nb of adj.get(stack.pop()!) ?? []) if (!comp.has(nb)) { comp.set(nb, c); stack.push(nb); }
      c++;
    }
    if (c > 1) {
      const sizes = Array(c).fill(0);
      for (const v of comp.values()) sizes[v]++;
      const main = sizes.indexOf(Math.max(...sizes));
      const stray = p.members.filter(m => comp.has(m.startNode) && comp.get(m.startNode) !== main);
      push('warning', 'DISCONNECTED_GROUPS', `โมเดลแยกเป็น ${c} กลุ่มที่ไม่เชื่อมกัน (ชิ้นส่วนนอกกลุ่มหลัก ${stray.length} ชิ้น)`, stray.slice(0, 200).map(m => ({ kind: 'member' as const, id: m.id })));
    }
  }

  // ---- foundations (schema v5, Package 01.6) — same rules in engine/validate.py ----
  validateFoundations(p, push);
  // ---- slabs (schema v6, Package 01.7) — same rules in engine/validate.py ----
  validateSlabs(p, push);

  const rank: Record<Severity, number> = { error: 0, warning: 1, info: 2 };
  return out.sort((x, y) => rank[x.severity] - rank[y.severity]);
}

export function countBySeverity(issues: readonly ValidationIssue[]) {
  return {
    error: issues.filter(i => i.severity === 'error').length,
    warning: issues.filter(i => i.severity === 'warning').length,
    info: issues.filter(i => i.severity === 'info').length,
  };
}

/**
 * Foundation checks (Package 01.6). Geometry and references only; spacing, edge distance,
 * as-built tolerance and eccentricity limits are SAMPLE practice values (FOUNDATION_RULES).
 */
function validateFoundations(p: Project, push: (s: Severity, code: string, msg: string, refs?: ValidationIssue['refs']) => void) {
  const R = FOUNDATION_RULES, tol = p.settings.mergeTolerance;
  const mats = new Set(p.materials.map(m => m.id));
  const nodes = indexById(p.nodes);
  const footings = indexById(p.footings);
  const byFooting = new Map<string, Pile[]>();
  for (const q of p.piles) if (q.footingId) (byFooting.get(q.footingId) ?? byFooting.set(q.footingId, []).get(q.footingId)!).push(q);
  const sampleNote = ' (เกณฑ์ตัวอย่าง ยังไม่ได้ตรวจกับมาตรฐาน)';
  const EPS = GEOM_EPS_MM; // a pile exactly at the limit (e.g. after rotating a cap) is not reported
  for (const f of p.footings) {
    const ref = [{ kind: 'footing' as const, id: f.id }];
    if (!mats.has(f.materialId)) push('error', 'INVALID_MATERIAL_REF', `ฐานราก ${f.id}: ไม่พบวัสดุ ${f.materialId}`, ref);
    const col = f.columnNodeId ? nodes.get(f.columnNodeId) : undefined;
    if (f.columnNodeId && !col) push('error', 'MISSING_NODE_REF', `ฐานราก ${f.id}: ไม่พบจุดต่อเสา ${f.columnNodeId}`, ref);
    // review PR #7: the column the footing carries must stand on it (checked in the footing's local axes)
    if (col && footingEdgeDistance(f, col.x, col.y) < -EPS) push('error', 'FOOTING_COLUMN_OUTSIDE', `ฐานราก ${f.id}: โคนเสา ${col.id} อยู่นอกขอบฐานราก`, ref);
    if (col && Math.abs(col.z - f.topZ) > tol) push('warning', 'FOOTING_TOP_MISMATCH', `ฐานราก ${f.id}: หลังฐานราก (${f.topZ}) ไม่ตรงกับโคนเสา (${col.z})`, ref);
    const ps = byFooting.get(f.id) ?? [];
    if (f.kind === 'pileCap' && !ps.length) push('warning', 'PILECAP_WITHOUT_PILES', `ฐานราก ${f.id}: เป็นฐานรากบนเข็มแต่ยังไม่มีเสาเข็ม`, ref);
    if (f.kind === 'pileCap') {
      const e = footingEccentricity(p, f.id);
      if (e?.asBuilt && e.asBuilt.e > R.asBuiltTolerance) push('warning', 'FOOTING_ECCENTRICITY', `ฐานราก ${f.id}: กลุ่มเข็มตามตำแหน่งจริงเยื้องศูนย์จากเสา ${e.asBuilt.e.toFixed(1)} มม. เกิน ${R.asBuiltTolerance} มม.${sampleNote} — ต้องตรวจเข็มเยื้องศูนย์`, ref);
    }
  }
  for (const q of p.piles) {
    const ref = [{ kind: 'pile' as const, id: q.id }];
    if (!mats.has(q.materialId)) push('error', 'INVALID_MATERIAL_REF', `เสาเข็ม ${q.id}: ไม่พบวัสดุ ${q.materialId}`, ref);
    const f = q.footingId ? footings.get(q.footingId) : undefined;
    if (q.footingId && !f) { push('error', 'PILE_FOOTING_MISSING', `เสาเข็ม ${q.id}: ไม่พบฐานราก ${q.footingId}`, ref); continue; }
    if (!f) continue;
    if (f.kind === 'spread') push('error', 'PILE_IN_SPREAD_FOOTING', `เสาเข็ม ${q.id}: อยู่ในฐานแผ่ ${f.id} (ฐานแผ่ไม่มีเข็ม)`, ref);
    const under = f.topZ - f.size.H;
    if (q.headZ > f.topZ + tol) push('error', 'PILE_HEAD_LEVEL', `เสาเข็ม ${q.id}: หัวเข็มสูงกว่าหลังฐานราก ${f.id}`, ref);
    else if (q.headZ < under - tol) push('error', 'PILE_HEAD_LEVEL', `เสาเข็ม ${q.id}: หัวเข็มไม่ถึงท้องฐานราก ${f.id}`, ref);
    const inside = (x: number, y: number) => { const [lx, ly] = toFootingLocal(f, x, y); return Math.min(f.size.B / 2 - Math.abs(lx), f.size.L / 2 - Math.abs(ly)); };
    const dIn = inside(q.design.x, q.design.y);
    if (dIn < 0) push('error', 'PILE_OUTSIDE_FOOTING', `เสาเข็ม ${q.id}: ตำแหน่งตามแบบอยู่นอกฐานราก ${f.id}`, ref);
    else if (dIn < R.minEdgeFactor * q.size - EPS) push('warning', 'PILE_EDGE_DISTANCE', `เสาเข็ม ${q.id}: ระยะศูนย์เข็มถึงขอบฐานราก ${dIn.toFixed(0)} มม. น้อยกว่า ${R.minEdgeFactor}×${q.size} มม.${sampleNote}`, ref);
    const dev = pileDeviation(q);
    if (dev && q.asBuilt) {
      if (inside(q.asBuilt.x, q.asBuilt.y) < 0) push('warning', 'PILE_AS_BUILT_OUTSIDE_FOOTING', `เสาเข็ม ${q.id}: ตำแหน่งจริงอยู่นอกฐานราก ${f.id} — ต้องขยายฐานรากหรือแก้แบบ`, ref);
      if (dev.d > R.asBuiltTolerance) push('warning', 'PILE_AS_BUILT_DEVIATION', `เสาเข็ม ${q.id}: ตำแหน่งจริงเยื้อง ${dev.d.toFixed(1)} มม. (dx ${dev.dx.toFixed(1)}, dy ${dev.dy.toFixed(1)}) เกิน ${R.asBuiltTolerance} มม.${sampleNote}`, ref);
    }
  }
  for (const [, ps] of byFooting) {
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = pilePlan(ps[i]), b = pilePlan(ps[j]);
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const refs = [{ kind: 'pile' as const, id: ps[i].id }, { kind: 'pile' as const, id: ps[j].id }];
      if (pilesOverlap(footings.get(ps[i].footingId!), ps[i], ps[j])) push('error', 'PILE_OVERLAP', `เสาเข็ม ${ps[i].id} และ ${ps[j].id} ซ้อนกัน (ห่าง ${d.toFixed(0)} มม.)`, refs);
      else if (d < R.minSpacingFactor * Math.max(ps[i].size, ps[j].size) - EPS) push('warning', 'PILE_SPACING', `เสาเข็ม ${ps[i].id} และ ${ps[j].id} ห่างกัน ${d.toFixed(0)} มม. น้อยกว่า ${R.minSpacingFactor}×ขนาดเข็ม${sampleNote}`, refs);
    }
  }
}

/**
 * Slab checks (Package 01.7). Geometry, references and support only; thickness limits are SAMPLE
 * values (SLAB_RULES). Mirror: _validate_slabs() in engine/civilverse_engine/validate.py.
 */
function validateSlabs(p: Project, push: (s: Severity, code: string, msg: string, refs?: ValidationIssue['refs']) => void) {
  const tol = p.settings.mergeTolerance;
  const mats = new Set(p.materials.map(m => m.id));
  const stories = indexById(p.stories);
  const lowest = [...p.stories].sort((a, b) => a.elevation - b.elevation)[0]?.id;
  const sample = ' (เกณฑ์ตัวอย่าง ยังไม่ได้ตรวจกับมาตรฐาน)';
  // opening ids are unique across the project
  const seen = new Set<string>();
  for (const s of p.slabs) for (const o of s.openings) {
    if (seen.has(o.id)) push('error', 'DUPLICATE_ID', `ช่องเปิด รหัส ${o.id} ซ้ำ (พื้น ${s.id})`, [{ kind: 'slab', id: s.id }]);
    seen.add(o.id);
  }
  const valid: typeof p.slabs = [];
  for (const s of p.slabs) {
    const ref = [{ kind: 'slab' as const, id: s.id }];
    if (!mats.has(s.materialId)) push('error', 'INVALID_MATERIAL_REF', `พื้น ${s.id}: ไม่พบวัสดุ ${s.materialId}`, ref);
    const st = stories.get(s.storyId);
    if (!st) push('error', 'SLAB_STORY_MISSING', `พื้น ${s.id}: ไม่พบชั้น ${s.storyId}`, ref);
    else if (!Number.isFinite(st.elevation + s.levelOffset - slabDepth(s))) push('error', 'NON_FINITE_GEOMETRY', `พื้น ${s.id}: ระดับพื้นเกินช่วงตัวเลข`, ref);
    const pr = polygonProblem(s.boundary, tol);
    if (pr) { push('error', 'SLAB_INVALID_BOUNDARY', `พื้น ${s.id}: รูปพื้น${POLYGON_PROBLEM_LABEL[pr]}`, ref); continue; }
    let openingsOk = true;
    for (const o of s.openings) {
      const po = polygonProblem(o.boundary, tol);
      if (po) { push('error', 'OPENING_INVALID_BOUNDARY', `พื้น ${s.id}: ช่องเปิด ${o.id} ${POLYGON_PROBLEM_LABEL[po]}`, ref); openingsOk = false; continue; }
      if (!openingInside(o.boundary, s.boundary)) { push('error', 'OPENING_OUTSIDE_SLAB', `พื้น ${s.id}: ช่องเปิด ${o.id} ไม่อยู่ภายในพื้นทั้งหมด (แตะหรือเลยขอบพื้น)`, ref); openingsOk = false; }
    }
    const good = s.openings.filter(o => polygonProblem(o.boundary, tol) === null);
    for (let i = 0; i < good.length; i++) for (let j = i + 1; j < good.length; j++) {
      if (polygonsOverlap(good[i].boundary, good[j].boundary)) { push('error', 'OPENING_OVERLAP', `พื้น ${s.id}: ช่องเปิด ${good[i].id} และ ${good[j].id} ซ้อนกัน`, ref); openingsOk = false; }
    }
    if (s.kind !== 'precast' && s.topping > 0) push('warning', 'SLAB_TOPPING_IGNORED', `พื้น ${s.id}: topping ${s.topping} มม. ใช้กับพื้นสำเร็จรูปเท่านั้น (ไม่นับ)`, ref);
    if (s.thickness < SLAB_RULES.minThickness[s.kind]) push('warning', 'SLAB_THIN', `พื้น ${s.id}: หนา ${s.thickness} มม. น้อยกว่า ${SLAB_RULES.minThickness[s.kind]} มม.${sample}`, ref);
    if (s.kind === 'precast' && s.topping < SLAB_RULES.minTopping) push('warning', 'SLAB_THIN', `พื้น ${s.id}: topping ${s.topping} มม. น้อยกว่า ${SLAB_RULES.minTopping} มม.${sample}`, ref);
    if (st && s.kind === 'onGround' && s.storyId !== lowest) push('warning', 'SLAB_ON_GROUND_ABOVE_BASE', `พื้น ${s.id}: พื้นวางบนดินอยู่บนชั้น ${st.name} ซึ่งไม่ใช่ชั้นล่างสุด`, ref);
    if (st && s.kind === 'castInPlace') {
      const n = supportedEdges(p, s.storyId, s.boundary).filter(x => !x).length;
      if (n) push('warning', 'SLAB_EDGE_UNSUPPORTED', `พื้น ${s.id}: ขอบ ${n} ด้านไม่มีคานรองรับ (พื้นยื่น/ต้องตรวจ)`, ref);
    }
    if (st && s.kind === 'precast') {
      const sup = supportedEdges(p, s.storyId, s.boundary), bear = bearingEdges(s);
      const n = bear.filter((b, i) => b && sup[i]).length;
      if (n < 2) push('warning', 'SLAB_PRECAST_BEARING', `พื้น ${s.id}: แผ่นพื้นสำเร็จรูปมีขอบวางบนคาน ${n} ด้าน (ต้องมีอย่างน้อย 2 ด้านที่ตั้งฉากกับทิศทางพาด)`, ref);
    }
    if (st && openingsOk) valid.push(s);
  }
  // slabs of the same story that share plan area and depth would be counted twice
  for (let i = 0; i < valid.length; i++) for (let j = i + 1; j < valid.length; j++) {
    const a = valid[i], b = valid[j];
    if (a.storyId !== b.storyId) continue;
    const e = stories.get(a.storyId)!.elevation, ta = e + a.levelOffset, tb = e + b.levelOffset;
    if (!(Math.min(ta, tb) - Math.max(ta - slabDepth(a), tb - slabDepth(b)) > GEOM_EPS_MM)) continue;
    if (slabsOverlap(a, b)) push('error', 'SLAB_OVERLAP', `พื้น ${a.id} และ ${b.id} ซ้อนกัน (นับปริมาณซ้ำ)`, [{ kind: 'slab', id: a.id }, { kind: 'slab', id: b.id }]);
  }
}
