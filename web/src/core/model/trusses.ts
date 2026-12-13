/**
 * Package 01.9a — steel roof framing: trusses, purlins and roof bracing (no schema change).
 *
 * Ideas taken from Autodesk Revit (truss = a LAYOUT of top chord / bottom chord / vertical
 * and diagonal webs, each role with its own framing type and end release; purlins split
 * where they cross the trusses so they attach to the analytical model) and Robot
 * Structural Analysis (building order trusses/rafters → purlins → bracing; bracing kept
 * out of cladding load distribution). Only ideas are used, no code or UI is copied.
 *
 * Everything is made of existing objects: beams (with metadata.trussRole) and one end
 * release record in future.endReleases ("pinned": moments released at both ends).
 * Sections and spacing are the user's input — no loads, no design.
 *
 * 2D truss coordinates: x across the span (0 at the left support … L), z up from the
 * support level. Top chord z_top(x); bottom chord flat at z = 0.
 */
import { memberLocalAxes, type Vec3 } from '../coords/transform';
import { createBeamBetween, memberClearLength } from './members';
import { ensureNode } from './nodes';
import { indexById } from './project';
import { addSection } from '../library/sections';
import type { Beam, Member, Project, SectionShape } from './schema';
import { STEEL_TABLE, STEEL_TABLE_SOURCE } from '../library/steelTable';
import { formatQuantity } from '../units/units'; // audit F-02: no literal unit factors outside units.ts

export const TRUSS_TYPES = ['howe', 'pratt', 'warren', 'fink', 'kingpost'] as const;
export type TrussType = (typeof TRUSS_TYPES)[number];
export const TRUSS_TYPE_LABEL: Record<TrussType, string> = {
  howe: 'Howe (ค้ำทแยงรับแรงอัด)',
  pratt: 'Pratt (ค้ำทแยงรับแรงดึง)',
  warren: 'Warren (ซิกแซก ไม่มีตัวตั้ง)',
  fink: 'Fink / W',
  kingpost: 'King post (ดั้งเดี่ยว)',
};
export type TrussProfile = 'duo' | 'mono';
export type TrussRole = 'top' | 'bottom' | 'vertical' | 'diagonal';
export type FramingRole = TrussRole | 'purlin' | 'brace';
export const MAX_TRUSS_PITCH = 60;

export interface TrussLayoutOptions {
  type: TrussType;
  /** duo = two slopes (gable), mono = one slope (shed) */
  profile: TrussProfile;
  /** mm, support to support */
  span: number;
  /** degrees; 0 = parallel-chord (flat) truss, needs heel > 0 */
  pitchDeg: number;
  /** mm: depth at the supports (0 = chords meet at the support) */
  heel: number;
  /** panels across the span; 0 = automatic from maxPurlinSpacing */
  panels: number;
  /** mm along the slope: purlins sit on the top chord nodes, so this sets the panel length */
  maxPurlinSpacing: number;
  /** mm, horizontal: top chord extended past each support (eave) */
  overhang: number;
}

type P2 = [number, number];
export interface TrussMember2D { role: TrussRole; a: P2; b: P2 }
export interface TrussLayout {
  members: TrussMember2D[];
  /** top chord nodes + eave tips, sorted by x: where the purlins go */
  purlinPoints: P2[];
  panels: number;
  /** mm: top chord at the apex (duo) / high end (mono) above the support level */
  rise: number;
  /** x of the apex (duo) or high end (mono) */
  apexX: number;
  warnings: string[];
}

const key = (q: P2) => `${q[0].toFixed(3)}|${q[1].toFixed(3)}`;

/** Pure 2D layout of one truss. */
export function trussLayout(o: TrussLayoutOptions): TrussLayout {
  const { type, profile, span: L, heel: h0, overhang: ov } = o;
  if (![L, o.pitchDeg, h0, ov, o.maxPurlinSpacing, o.panels].every(Number.isFinite)) throw new Error('ค่าโครงถักต้องเป็นตัวเลข');
  if (!(L > 0)) throw new Error('ช่วงโครงถักต้องมากกว่า 0');
  if (h0 < 0 || ov < 0) throw new Error('ความลึกที่ฐานและระยะชายคาต้องไม่ติดลบ');
  if (!(o.pitchDeg >= 0 && o.pitchDeg <= MAX_TRUSS_PITCH)) throw new Error(`ความชันต้องอยู่ระหว่าง 0–${MAX_TRUSS_PITCH}°`);
  if (o.pitchDeg === 0 && !(h0 > 0)) throw new Error('โครงถักแบนต้องกำหนดความลึกที่ฐาน (heel) มากกว่า 0');
  if ((type === 'fink' || type === 'kingpost') && (profile !== 'duo' || o.pitchDeg === 0)) throw new Error(`${TRUSS_TYPE_LABEL[type]} ใช้ได้กับหลังคาจั่ว (สองด้าน) ที่มีความชันเท่านั้น`);
  const t = Math.tan((o.pitchDeg * Math.PI) / 180), cos = Math.cos((o.pitchDeg * Math.PI) / 180);
  const zTop = (x: number) => (profile === 'duo' ? h0 + t * Math.min(x, L - x) : h0 + t * x);
  const T = (x: number): P2 => [x, zTop(x)], B = (x: number): P2 => [x, 0];
  const warnings: string[] = [];
  const raw: TrussMember2D[] = [];
  const chord = (role: TrussRole, pts: P2[]) => { for (let i = 1; i < pts.length; i++) raw.push({ role, a: pts[i - 1], b: pts[i] }); };
  let n: number;
  if (type === 'fink' || type === 'kingpost') {
    n = 4;
    const top = [0, L / 4, L / 2, (3 * L) / 4, L].map(T);
    chord('top', top);
    if (type === 'fink') {
      const b1 = B(L / 3), b2 = B((2 * L) / 3);
      chord('bottom', [B(0), b1, b2, B(L)]);
      raw.push({ role: 'diagonal', a: b1, b: top[1] }, { role: 'diagonal', a: b1, b: top[2] }, { role: 'diagonal', a: b2, b: top[2] }, { role: 'diagonal', a: b2, b: top[3] });
    } else {
      const bm = B(L / 2);
      chord('bottom', [B(0), bm, B(L)]);
      raw.push({ role: 'vertical', a: bm, b: top[2] }, { role: 'diagonal', a: bm, b: top[1] }, { role: 'diagonal', a: bm, b: top[3] });
    }
    const topSpacing = L / 4 / cos;
    if (topSpacing > o.maxPurlinSpacing + 1e-9) warnings.push(`ระยะแปตามโครงถักนี้ ${formatQuantity('length', topSpacing, 'm', 2)} เกินระยะสูงสุดที่กำหนด — ใช้ Howe/Pratt หรือลดช่วง`);
  } else {
    // panels: top-node spacing along the slope ≤ maxPurlinSpacing
    const step = type === 'warren' ? (profile === 'duo' ? 4 : 2) : profile === 'duo' ? 2 : 1;
    const perTop = type === 'warren' ? 2 : 1; // panels between top nodes
    if (o.panels > 0) {
      n = Math.round(o.panels);
      if (n % step !== 0 || n < step) throw new Error(`จำนวนช่องของ ${TRUSS_TYPE_LABEL[type]} ${profile === 'duo' ? 'สองด้าน' : 'ด้านเดียว'} ต้องเป็นพหุคูณของ ${step}`);
    } else {
      if (!(o.maxPurlinSpacing > 0)) throw new Error('ระยะแปสูงสุดต้องมากกว่า 0');
      n = Math.max(step, Math.ceil((perTop * L) / (o.maxPurlinSpacing * cos) / step - 1e-9) * step);
    }
    if (n > 200) throw new Error('จำนวนช่องมากเกินไป (สูงสุด 200)');
    const X = (i: number) => (i * L) / n;
    const half = n / 2;
    if (type === 'warren') {
      chord('top', Array.from({ length: n / 2 + 1 }, (_, k) => T(X(2 * k))));
      chord('bottom', [B(0), ...Array.from({ length: n / 2 }, (_, k) => B(X(2 * k + 1))), B(L)]);
      for (let i = 0; i < n; i++) raw.push(i % 2 === 0 ? { role: 'diagonal', a: T(X(i)), b: B(X(i + 1)) } : { role: 'diagonal', a: B(X(i)), b: T(X(i + 1)) });
    } else {
      chord('top', Array.from({ length: n + 1 }, (_, i) => T(X(i))));
      chord('bottom', Array.from({ length: n + 1 }, (_, i) => B(X(i))));
      for (let i = 1; i < n; i++) raw.push({ role: 'vertical', a: B(X(i)), b: T(X(i)) });
      for (let i = 0; i < n; i++) {
        // Pratt: diagonals slope DOWN toward the middle (apex side); Howe: UP toward it
        const towardApexIsRight = profile === 'mono' || i < half;
        const down = type === 'pratt';
        const [hi, lo] = towardApexIsRight === down ? [X(i), X(i + 1)] : [X(i + 1), X(i)];
        raw.push({ role: 'diagonal', a: T(hi), b: B(lo) });
      }
    }
  }
  // end verticals at the supports when the truss has depth there
  raw.push({ role: 'vertical', a: B(0), b: T(0) }, { role: 'vertical', a: B(L), b: T(L) });
  // eave overhang: top chord extended past each support along the slope
  const tips: P2[] = [];
  if (ov > 0) {
    const left: P2 = [-ov, zTop(0) - t * ov];
    const right: P2 = [L + ov, profile === 'duo' ? zTop(L) - t * ov : zTop(L) + t * ov];
    raw.push({ role: 'top', a: left, b: T(0) }, { role: 'top', a: T(L), b: right });
    tips.push(left, right);
  }
  // drop zero-length members and duplicates (chords win over webs: listed first)
  const seen = new Set<string>();
  const members: TrussMember2D[] = [];
  for (const m of raw) {
    if (Math.hypot(m.a[0] - m.b[0], m.a[1] - m.b[1]) < 1e-6) continue;
    const k = [key(m.a), key(m.b)].sort().join('/');
    if (seen.has(k)) continue;
    seen.add(k);
    members.push(m);
  }
  const tops = new Map<string, P2>();
  for (const m of members) if (m.role === 'top') for (const q of [m.a, m.b]) tops.set(key(q), q);
  const purlinPoints = [...tops.values()].sort((a, b) => a[0] - b[0]);
  const apexX = profile === 'duo' ? L / 2 : L;
  return { members, purlinPoints, panels: n, rise: zTop(apexX), apexX, warnings };
}

// ---------------------------------------------------------------- 3D framing
export const PIN_RELEASE_ID = 'R-PIN';
/** framing members are drawn on their analytical line: cardinal point 10 (centroid) instead of the beam default 8 (top) */
export const CENTROID = { cardinalPoint: 10 } as const;
/** DOF order ux, uy, uz, rx, ry, rz; true = released. Pinned = bending moments released, torsion kept. */
export const PIN_RELEASE = { id: PIN_RELEASE_ID, name: 'Pinned both ends (moments released)', start: [false, false, false, false, true, true], end: [false, false, false, false, true, true] };

export interface RoofFramingSections { top: string; bottom: string; web: string; purlin: string; brace: string | null }
export interface RoofFramingOptions {
  footprint: { x0: number; x1: number; y0: number; y1: number };
  /** mm: support level of the trusses (top of the beams / columns) */
  eaveZ: number;
  /** trusses are placed along this axis and span across it (= ridge direction) */
  ridgeAxis: 'x' | 'y';
  layout: Omit<TrussLayoutOptions, 'span'>;
  /** mm, centre to centre along the ridge */
  maxTrussSpacing: number;
  sections: RoofFramingSections;
  materialId: string;
  /** X-bracing in the roof planes of the two end bays */
  bracing: boolean;
}

export interface RoofFramingReport {
  trusses: number;
  trussSpacing: number;
  panels: number;
  rise: number;
  counts: Record<FramingRole, number>;
  /** existing beams that were split so the truss / chord nodes attach to them */
  splitBeams: string[];
  /** bottom-chord / purlin segments not created because an existing beam already joins the two nodes (e.g. the eave beam) */
  reusedBeams: number;
  warnings: string[];
}

// ---------------------------------------------------------------- split safety (independent review M-02, M-04)
const BEAM_KEYS = new Set(['id', 'type', 'startNode', 'endNode', 'sectionId', 'materialId', 'rotation', 'offsets', 'releaseId', 'metadata', 'storyId', 'usageOverride', 'levelOffsets', 'cardinalPoint']);
const END_PAIR_KEYS = new Set(['start', 'end']);
/** string values equal to `id` anywhere inside `v` → their paths */
function refsTo(v: unknown, id: string, path: string, out: string[]) {
  if (out.length >= 20) return;
  if (v === id) out.push(path);
  else if (Array.isArray(v)) v.forEach((x, i) => refsTo(x, id, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) refsTo(x, id, `${path}.${k}`, out);
}
const PROJECT_KEYS = new Set(['schema', 'schemaVersion', 'meta', 'settings', 'grids', 'stories', 'nodes', 'materials', 'sections', 'members', 'footings', 'piles', 'slabs', 'future', 'view']);
const FUTURE_KEYS_WITHOUT_MEMBER_REFS = new Set(['loadCases', 'loadCombinations', 'nodalLoads', 'boundaryConditions', 'endReleases', 'analysisResults', 'designResults', 'quantities']);
/**
 * Why beam `m` cannot be split safely (empty = it can):
 *  - M-02: member loads or other engineering data refer to its id — there is no approved load
 *    remapping yet (Package 02 must split loads keeping their resultant force and moment);
 *  - M-04: the member carries fields this program does not know (extensions kept by the unknown-field
 *    policy) at its top level or inside offsets / levelOffsets — which piece owns them is unknown;
 *  - an end release (handled by the caller's existing check).
 * `metadata` is member-level traceability by schema definition and is kept on both pieces.
 */
export function splitBlockers(p: Project, m: Beam): string[] {
  const out: string[] = [];
  for (const l of p.future.memberLoads) if (l.memberId === m.id) out.push(`member load ${l.id} (future.memberLoads)`);
  const unknownRefs: string[] = [];
  for (const [k, v] of Object.entries(p.future)) if (!FUTURE_KEYS_WITHOUT_MEMBER_REFS.has(k) && k !== 'memberLoads') refsTo(v, m.id, `future.${k}`, unknownRefs);
  for (const [k, v] of Object.entries(p)) if (!PROJECT_KEYS.has(k)) refsTo(v, m.id, k, unknownRefs);
  for (const x of p.members) if (x.id !== m.id) for (const [k, v] of Object.entries(x)) if (!BEAM_KEYS.has(k) && k !== 'baseStoryId' && k !== 'topStoryId') refsTo(v, m.id, `members[${x.id}].${k}`, unknownRefs);
  out.push(...unknownRefs.map(r => `engineering reference ${r}`));
  const rec = m as unknown as Record<string, unknown>;
  for (const k of Object.keys(rec)) if (!BEAM_KEYS.has(k)) out.push(`extension field ${k}`);
  for (const k of ['offsets', 'levelOffsets'] as const) for (const f of Object.keys((rec[k] ?? {}) as object)) if (!END_PAIR_KEYS.has(f)) out.push(`extension field ${k}.${f}`);
  return out;
}

/**
 * Split every beam that passes through `pt` (strictly inside, within tolerance). Returns the new beam ids.
 * Throws when a resulting piece would have no clear length (the point lies inside an end offset).
 */
export function splitBeamsAt(p: Project, pt: Vec3, tol = p.settings.mergeTolerance): { project: Project; split: string[] } {
  const nodes = indexById(p.nodes);
  const hits = p.members.filter((m): m is Beam => {
    if (m.type !== 'beam') return false;
    const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
    if (!a || !b) return false;
    const d = [b.x - a.x, b.y - a.y, b.z - a.z], L = Math.hypot(d[0], d[1], d[2]);
    if (L <= tol) return false;
    const s = ((pt[0] - a.x) * d[0] + (pt[1] - a.y) * d[1] + (pt[2] - a.z) * d[2]) / L;
    if (s <= tol || s >= L - tol) return false;
    const e = Math.hypot(a.x + (s / L) * d[0] - pt[0], a.y + (s / L) * d[1] - pt[1], a.z + (s / L) * d[2] - pt[2]);
    return e <= tol;
  });
  if (!hits.length) return { project: p, split: [] };
  for (const m of hits) if (m.releaseId) throw new Error(`คาน ${m.id} มี end release อยู่ จึงแบ่งอัตโนมัติไม่ได้ — ลบ release ก่อน`);
  // review M-02 / M-04: refuse before anything changes (the generators are all or nothing)
  for (const m of hits) {
    const why = splitBlockers(p, m);
    if (why.length) throw new Error(`คาน ${m.id} แบ่งอัตโนมัติไม่ได้ เพราะมีข้อมูลที่ยังจัดสรรให้ท่อนใหม่อย่างปลอดภัยไม่ได้: ${why.join(', ')} — ยังไม่มีระบบ remap (Package 02)`);
  }
  const r = ensureNode(p, { x: pt[0], y: pt[1], z: pt[2] });
  let q = r.project;
  const split: string[] = [];
  for (const m of hits) {
    const a = nodes.get(m.startNode)!, b = nodes.get(m.endNode)!;
    const f = Math.hypot(pt[0] - a.x, pt[1] - a.y, pt[2] - a.z) / Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const midOff = m.levelOffsets.start + f * (m.levelOffsets.end - m.levelOffsets.start);
    const ids = q.members.map(x => x.id);
    let k = 1, id = '';
    do { id = `${m.id}-${k++}`; } while (ids.includes(id));
    const first: Member = { ...m, endNode: r.id, offsets: { start: m.offsets.start, end: 0 }, levelOffsets: { start: m.levelOffsets.start, end: midOff } };
    const second: Member = { ...m, id, startNode: r.id, offsets: { start: 0, end: m.offsets.end }, levelOffsets: { start: midOff, end: m.levelOffsets.end }, metadata: { ...m.metadata, splitFrom: m.id } };
    q = { ...q, members: q.members.flatMap(x => (x.id === m.id ? [first, second] : [x])) };
    // the existing end offsets stay on the outer pieces: refuse (all or nothing) when the split point
    // falls inside an offset, which would leave a piece with no clear length (PR #12 review)
    if ([first, second].some(x => !(memberClearLength(q, x) > tol)))
      throw new Error(`จุดรองรับใหม่อยู่ในช่วง end offset ของคาน ${m.id} จึงแบ่งคานไม่ได้ — ลด end offset ของคานนี้ หรือเปลี่ยนระยะโครงหลังคา`);
    split.push(id);
  }
  return { project: q, split };
}

/**
 * Trusses across the footprint at equal spacing ≤ maxTrussSpacing, purlins on every top-chord
 * node running along the ridge (one member per bay, so each attaches to every truss), and
 * optional X-bracing in the end bays. Existing beams under a truss node are split; where an
 * existing beam already joins two bottom-chord nodes it is used as the chord. All or nothing.
 */
export function generateRoofFraming(p: Project, o: RoofFramingOptions): { project: Project; report: RoofFramingReport } {
  const { x0, x1, y0, y1 } = o.footprint;
  if (!(x1 > x0) || !(y1 > y0)) throw new Error('ขอบเขตหลังคาต้องมีความกว้างทั้งแกน X และ Y');
  if (!(o.maxTrussSpacing > 0)) throw new Error('ระยะห่างโครงถักต้องมากกว่า 0');
  if (!p.materials.some(m => m.id === o.materialId)) throw new Error('ไม่พบวัสดุ');
  for (const [k, id] of Object.entries(o.sections)) if (id !== null && !p.sections.some(s => s.id === id)) throw new Error(`ไม่พบหน้าตัดของ ${k}`);
  if (o.bracing && !o.sections.brace) throw new Error('เลือกหน้าตัดของค้ำยันหลังคา');
  const [u0, u1, v0, v1] = o.ridgeAxis === 'x' ? [x0, x1, y0, y1] : [y0, y1, x0, x1];
  const P = (u: number, v: number, z: number): Vec3 => (o.ridgeAxis === 'x' ? [u, v, z] : [v, u, z]);
  const lay = trussLayout({ ...o.layout, span: v1 - v0 });
  const m = Math.max(1, Math.ceil((u1 - u0) / o.maxTrussSpacing - 1e-9));
  const us = Array.from({ length: m + 1 }, (_, k) => u0 + (k * (u1 - u0)) / m);
  const tol = p.settings.mergeTolerance;
  let q: Project = p;
  // the pinned release record (reused when it already exists with the same definition)
  const rel = q.future.endReleases.find(r => r.id === PIN_RELEASE_ID);
  if (rel && JSON.stringify([rel.start, rel.end]) !== JSON.stringify([PIN_RELEASE.start, PIN_RELEASE.end])) throw new Error(`มี end release ${PIN_RELEASE_ID} ที่นิยามต่างกันอยู่แล้ว`);
  if (!rel) q = { ...q, future: { ...q.future, endReleases: [...q.future.endReleases, PIN_RELEASE] } };
  const counts: Record<FramingRole, number> = { top: 0, bottom: 0, vertical: 0, diagonal: 0, purlin: 0, brace: 0 };
  const splitBeams: string[] = [];
  let reused = 0;
  const node = (pt: Vec3) => {
    const s = splitBeamsAt(q, pt, tol);
    q = s.project; splitBeams.push(...s.split);
    const r = ensureNode(q, { x: pt[0], y: pt[1], z: pt[2] });
    q = r.project;
    return r.id;
  };
  const sectionOf: Record<FramingRole, string> = { top: o.sections.top, bottom: o.sections.bottom, vertical: o.sections.web, diagonal: o.sections.web, purlin: o.sections.purlin, brace: o.sections.brace ?? o.sections.web };
  /** existing nodes strictly inside segment na–nb (within tolerance), in order → chain of node ids */
  const chain = (na: string, nb: string): string[] => {
    const N = indexById(q.nodes), A = N.get(na)!, Bn = N.get(nb)!;
    const d = [Bn.x - A.x, Bn.y - A.y, Bn.z - A.z], L = Math.hypot(d[0], d[1], d[2]);
    const mid = q.nodes.map(n => ({ n, s: ((n.x - A.x) * d[0] + (n.y - A.y) * d[1] + (n.z - A.z) * d[2]) / L }))
      .filter(({ n, s }) => s > tol && s < L - tol && Math.hypot(A.x + (s / L) * d[0] - n.x, A.y + (s / L) * d[1] - n.y, A.z + (s / L) * d[2] - n.z) <= tol)
      .sort((x, y) => x.s - y.s).map(x => x.n.id);
    return [na, ...mid, nb];
  };
  const add = (a: Vec3, b: Vec3, role: FramingRole, extra: Record<string, unknown>, rotation = 0) => {
    const na = node(a), nb = node(b);
    // a bottom chord or purlin running along an existing beam line reuses that beam and stops at its nodes
    const ids = role === 'bottom' || role === 'purlin' ? chain(na, nb) : [na, nb];
    for (let i = 1; i < ids.length; i++) {
      const s0 = ids[i - 1], s1 = ids[i];
      const dup = q.members.find(x => (x.startNode === s0 && x.endNode === s1) || (x.startNode === s1 && x.endNode === s0));
      if (dup) { if (role === 'bottom' || role === 'purlin') { reused++; continue; } throw new Error(`มีชิ้นส่วน ${dup.id} อยู่ที่ตำแหน่ง ${role} แล้ว`); }
      const r = createBeamBetween(q, s0, s1, { sectionId: sectionOf[role], materialId: o.materialId, rotation });
      const pinned = role === 'vertical' || role === 'diagonal' || role === 'purlin' || role === 'brace';
      q = { ...r.project, members: r.project.members.map(x => (x.id === r.id ? { ...x, ...CENTROID, releaseId: pinned ? PIN_RELEASE_ID : null, metadata: { ...x.metadata, roofFraming: true, trussRole: role, ...extra } } : x)) };
      counts[role]++;
    }
  };
  // 1. trusses
  us.forEach((u, k) => {
    for (const mm of lay.members) add(P(u, v0 + mm.a[0], o.eaveZ + mm.a[1]), P(u, v0 + mm.b[0], o.eaveZ + mm.b[1]), mm.role, { truss: `T${k + 1}` });
  });
  // 2. purlins: one member per bay on every top-chord node, web of the section normal to the slope
  const t = Math.tan((o.layout.pitchDeg * Math.PI) / 180);
  for (const [x, z] of lay.purlinPoints) {
    const atApex = o.layout.profile === 'duo' && Math.abs(x - lay.apexX) < 1e-6;
    // roof normal in the (v, z) plane on this side of the apex
    const sgn = o.layout.profile === 'mono' || x < lay.apexX ? -1 : 1;
    const nv = (sgn * t) / Math.hypot(1, t), nz = 1 / Math.hypot(1, t);
    const nrm = P(0, nv, nz);
    for (let k = 0; k < m; k++) {
      const a = P(us[k], v0 + x, o.eaveZ + z), b = P(us[k + 1], v0 + x, o.eaveZ + z);
      let rot = 0;
      if (!atApex && t > 0) {
        const th = Math.atan(t);
        const score = (r: number) => { const ax = memberLocalAxes(a, b, r).z; return ax[0] * nrm[0] + ax[1] * nrm[1] + ax[2] * nrm[2]; };
        rot = score(th) >= score(-th) ? th : -th;
      }
      add(a, b, 'purlin', { bay: k + 1 }, rot);
    }
  }
  // 3. X-bracing in the roof plane of the end bays (members cross without a node, as tension rods)
  if (o.bracing) {
    const bays = m === 1 ? [0] : [0, m - 1];
    const ends = o.layout.profile === 'duo' ? [0, v1 - v0] : [0];
    const zOf = (x: number) => lay.purlinPoints.find(q2 => Math.abs(q2[0] - x) < 1e-6)?.[1];
    const za = zOf(lay.apexX)!;
    for (const k of bays) for (const xe of ends) {
      const ze = zOf(xe);
      if (ze === undefined) continue;
      add(P(us[k], v0 + xe, o.eaveZ + ze), P(us[k + 1], v0 + lay.apexX, o.eaveZ + za), 'brace', { bay: k + 1 });
      add(P(us[k + 1], v0 + xe, o.eaveZ + ze), P(us[k], v0 + lay.apexX, o.eaveZ + za), 'brace', { bay: k + 1 });
    }
  }
  return {
    project: q,
    report: { trusses: m + 1, trussSpacing: (u1 - u0) / m, panels: lay.panels, rise: lay.rise, counts, splitBeams: [...new Set(splitBeams)], reusedBeams: reused, warnings: lay.warnings },
  };
}

// ---------------------------------------------------------------- sample steel sections
/**
 * Common Thai roof-framing sizes, added on request: rows of the SAMPLE steel table
 * (steelTable.ts — not yet checked against มอก. 107 / 1228) plus a 12 mm round bar for bracing.
 */
export const SAMPLE_ROOF_SECTIONS = [
  { key: 'chord', name: 'RHS-100×50×3.2', shape: 'RHS', dims: { h: 100, b: 50, t: 3.2 } },
  { key: 'web', name: 'SHS-50×50×2.3', shape: 'SHS', dims: { b: 50, t: 2.3 } },
  { key: 'purlin', name: 'C-100×50×20×2.3', shape: 'lippedChannel', dims: { h: 100, b: 50, c: 20, t: 2.3 } },
  { key: 'brace', name: 'RB12 round bar (sample)', shape: 'circle', dims: { d: 12 } },
] as const;

/** schema v8 (review M-06): source text of roof sample sections that are not rows of the steel table */
export const ROOF_SAMPLE_SOURCE = 'SAMPLE — CIVILVERSE roof generator sample section, not checked against มอก.';
export interface SampleSectionDef { key: string; name: string; shape: SectionShape; dims: Readonly<Record<string, number>> }
const sameDims = (a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => Object.prototype.hasOwnProperty.call(b, k) && b[k] === v);
/**
 * Add the sample sections that are missing; returns their ids by key (independent review M-05).
 * A section is reused only when it IS this sample: same shape, every dimension, material, sample
 * flag and source — never by name alone. Otherwise a new sample section is added under a free
 * name; existing sections (and the members using them) are never changed.
 */
export function ensureSampleSections<K extends string>(p: Project, defs: readonly (SampleSectionDef & { key: K })[], steelMaterialId: string): { project: Project; ids: Record<K, string> } {
  const mat = p.materials.find(m => m.id === steelMaterialId);
  if (!mat || mat.kind !== 'steel') throw new Error('ต้องเลือกวัสดุเหล็กโครงสร้าง (เพิ่มได้ที่ Assign › Material)');
  let q = p;
  const ids = {} as Record<K, string>;
  for (const s of defs) {
    const row = STEEL_TABLE.find(r => r.name === s.name && r.shape === s.shape && sameDims(r.dims, s.dims));
    const source = row ? STEEL_TABLE_SOURCE : ROOF_SAMPLE_SOURCE;
    const have = q.sections.find(x => x.shape === s.shape && sameDims(x.dims, s.dims) && x.materialId === steelMaterialId && x.sample === true && x.source === source && !x.verification);
    if (have) { ids[s.key] = have.id; continue; }
    let name = s.name;
    for (let k = 2; q.sections.some(x => x.name === name); k++) name = `${s.name} (sample ${k})`;
    q = addSection(q, { name, shape: s.shape, dims: { ...s.dims }, materialId: steelMaterialId, source, sample: true });
    ids[s.key] = q.sections.at(-1)!.id;
  }
  return { project: q, ids };
}
export function ensureSampleRoofSections(p: Project, steelMaterialId: string): { project: Project; ids: Record<(typeof SAMPLE_ROOF_SECTIONS)[number]['key'], string> } {
  return ensureSampleSections(p, SAMPLE_ROOF_SECTIONS, steelMaterialId);
}
