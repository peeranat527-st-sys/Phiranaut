/** Column and beam modelling. Connections exist ONLY through shared node ids. */
import { memberLocalAxes, VERTICAL_COS, type LocalAxes, type Vec3 } from '../coords/transform';
import { computeSectionProps } from '../library/sections';
import { assertMemberIntegrity, reconcileMembers } from './integrity';
import { physicalEndsFinite, physicalLength } from './physical';
import { ensureNode, ensureNodeAtGrid, gridRefAt, nodeHasData } from './nodes';
import { idAllocator, indexById, nextIds, NodeIndex } from './project';
import { sortedStories, storyAt } from './story';
import { gridAppliesTo, gridsOnStory } from './grid';
import type { Beam, Column, Member, ModelNode, Project } from './schema';

export interface MemberDefaults {
  sectionId: string;
  materialId: string;
  rotation?: number;
}

function nodeOf(p: Project, id: string): ModelNode {
  const n = p.nodes.find(q => q.id === id);
  if (!n) throw new Error(`ไม่พบจุดต่อ ${id}`);
  return n;
}

export const pos = (n: ModelNode): Vec3 => [n.x, n.y, n.z];

/** Fields every NEW beam gets (schema v4). Top of beam on the node line = cardinal point 8. */
export const BEAM_V4_DEFAULTS = { usageOverride: null, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 8 } as const satisfies Pick<Beam, 'usageOverride' | 'levelOffsets' | 'cardinalPoint'>;

/** finite → value, otherwise NaN ("not available"); never ±Infinity (Package 01.2, M03) */
const fin = (v: number) => (Number.isFinite(v) ? v : NaN);

export function memberLength(p: Project, m: Pick<Member, 'startNode' | 'endNode'>, nodes = indexById(p.nodes)): number {
  const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
  if (!a || !b) return NaN;
  return fin(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
}

/**
 * Length of the PHYSICAL member (schema v4): for a beam the ends are moved by its level offsets,
 * so a beam with different start/end offsets is physically sloped. The cardinal point is a
 * parallel shift and does not change the length. Columns: same as memberLength.
 */
export function memberPhysicalLength(p: Project, m: Member, nodes = indexById(p.nodes)): number {
  if (m.type !== 'beam') return memberLength(p, m, nodes);
  const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
  if (!a || !b) return NaN;
  return fin(physicalLength(m, a, b));
}

/** Clear length of the physical member between rigid end offsets (NaN when not available). */
export function memberClearLength(p: Project, m: Member, nodes = indexById(p.nodes)): number {
  return fin(memberPhysicalLength(p, m, nodes) - m.offsets.start - m.offsets.end);
}

/**
 * Can this member's quantity be computed? (Package 01.5 review M01)
 *  - 'invalid': missing node/section, invalid section size, end offsets that are negative or not
 *    numbers, physical line collapsed / out of range, or clear length ≤ 0 — the same conditions
 *    validation reports as errors, so no number is ever shown for geometry validation rejects;
 *  - 'pending': section properties not implemented yet (steel shapes);
 *  - 'ok'.
 */
export type QuantityStatus = 'ok' | 'pending' | 'invalid';
export function memberQuantityStatus(p: Project, m: Member, nodes = indexById(p.nodes)): QuantityStatus {
  const s = p.sections.find(q => q.id === m.sectionId);
  const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
  if (!s || !a || !b) return 'invalid';
  const { start, end } = m.offsets;
  if (![start, end].every(v => typeof v === 'number' && Number.isFinite(v) && v >= 0)) return 'invalid';
  const L = memberLength(p, m, nodes), Lp = memberPhysicalLength(p, m, nodes);
  const tol = p.settings.mergeTolerance;
  if (!(L > tol) || !(Lp > tol) || !Number.isFinite(Lp) || !physicalEndsFinite(m, a, b) || !(Lp - start - end > 0)) return 'invalid';
  const r = computeSectionProps(s);
  return r.status === 'ok' ? 'ok' : r.status === 'pending' ? 'pending' : 'invalid';
}

/**
 * Gross concrete/steel volume of the physical member (clear length × area), mm³.
 * NaN unless memberQuantityStatus is 'ok' or when the result is out of numeric range.
 */
export function memberVolume(p: Project, m: Member, nodes = indexById(p.nodes)): number {
  if (memberQuantityStatus(p, m, nodes) !== 'ok') return NaN;
  const r = computeSectionProps(p.sections.find(q => q.id === m.sectionId)!);
  return r.status === 'ok' ? fin(r.props.A * memberClearLength(p, m, nodes)) : NaN;
}

export function memberAxes(p: Project, m: Member, nodes = indexById(p.nodes)): LocalAxes | null {
  const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
  if (!a || !b || memberLength(p, m, nodes) === 0) return null;
  return memberLocalAxes(pos(a), pos(b), m.rotation);
}

export function isVerticalBetween(a: ModelNode, b: ModelNode): boolean {
  const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  return L > 0 && Math.abs(b.z - a.z) / L >= VERTICAL_COS;
}

function checkRefs(p: Project, d: MemberDefaults) {
  if (!p.sections.some(s => s.id === d.sectionId)) throw new Error(`ไม่พบหน้าตัด ${d.sectionId}`);
  if (!p.materials.some(m => m.id === d.materialId)) throw new Error(`ไม่พบวัสดุ ${d.materialId}`);
}

function checkNotDuplicate(p: Project, a: string, b: string) {
  const dup = p.members.find(m => (m.startNode === a && m.endNode === b) || (m.startNode === b && m.endNode === a));
  if (dup) throw new Error(`มีชิ้นส่วน ${dup.id} ระหว่างจุดต่อนี้อยู่แล้ว`);
}

/** Column between two existing nodes (start = lower). */
export function createColumnBetween(p: Project, n1: string, n2: string, d: MemberDefaults): { project: Project; id: string } {
  checkRefs(p, d);
  let a = nodeOf(p, n1), b = nodeOf(p, n2);
  if (a.id === b.id || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= p.settings.mergeTolerance) throw new Error('จุดเริ่มและจุดปลายของเสาต้องไม่อยู่ตำแหน่งเดียวกัน');
  if (a.z > b.z) [a, b] = [b, a];
  checkNotDuplicate(p, a.id, b.id);
  const [id] = nextIds('C', p.members.map(m => m.id), 1);
  const col: Column = {
    id, type: 'column', startNode: a.id, endNode: b.id, sectionId: d.sectionId, materialId: d.materialId,
    rotation: d.rotation ?? 0, offsets: { start: 0, end: 0 }, releaseId: null, metadata: {},
    baseStoryId: a.storyId ?? storyAt(p, a.z)?.id ?? null, topStoryId: b.storyId ?? storyAt(p, b.z)?.id ?? null,
  };
  return { project: { ...p, members: [...p.members, col] }, id };
}

/** Beam between two existing nodes. */
export function createBeamBetween(p: Project, n1: string, n2: string, d: MemberDefaults): { project: Project; id: string } {
  checkRefs(p, d);
  const a = nodeOf(p, n1), b = nodeOf(p, n2);
  if (a.id === b.id || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= p.settings.mergeTolerance) throw new Error('จุดเริ่มและจุดปลายของคานต้องไม่อยู่ตำแหน่งเดียวกัน');
  checkNotDuplicate(p, a.id, b.id);
  const [id] = nextIds('B', p.members.map(m => m.id), 1);
  const beam: Beam = {
    id, type: 'beam', startNode: a.id, endNode: b.id, sectionId: d.sectionId, materialId: d.materialId,
    rotation: d.rotation ?? 0, offsets: { start: 0, end: 0 }, releaseId: null, metadata: {},
    storyId: a.storyId && a.storyId === b.storyId ? a.storyId : storyAt(p, (a.z + b.z) / 2)?.id ?? null,
    ...BEAM_V4_DEFAULTS,
  };
  return { project: { ...p, members: [...p.members, beam] }, id };
}

export function createColumnByCoords(p: Project, base: Vec3, top: Vec3, d: MemberDefaults) {
  const r1 = ensureNode(p, { x: base[0], y: base[1], z: base[2] });
  const r2 = ensureNode(r1.project, { x: top[0], y: top[1], z: top[2] });
  return createColumnBetween(r2.project, r1.id, r2.id, d);
}

export function createBeamByCoords(p: Project, a: Vec3, b: Vec3, d: MemberDefaults) {
  const r1 = ensureNode(p, { x: a[0], y: a[1], z: a[2] });
  const r2 = ensureNode(r1.project, { x: b[0], y: b[1], z: b[2] });
  return createBeamBetween(r2.project, r1.id, r2.id, d);
}

/** Column at a grid intersection from base story to top story. */
export function createColumnAtGrid(p: Project, gx: string, gy: string, baseStoryId: string, topStoryId: string, d: MemberDefaults) {
  const sb = p.stories.find(s => s.id === baseStoryId), st = p.stories.find(s => s.id === topStoryId);
  if (!sb || !st) throw new Error('ไม่พบระดับชั้น');
  if (st.elevation <= sb.elevation) throw new Error('ชั้นบนต้องสูงกว่าชั้นล่าง');
  const r1 = ensureNodeAtGrid(p, gx, gy, baseStoryId);
  const r2 = ensureNodeAtGrid(r1.project, gx, gy, topStoryId);
  return createColumnBetween(r2.project, r1.id, r2.id, d);
}

/** Beam between two grid intersections on one story. */
export function createBeamAtGrid(p: Project, a: { gx: string; gy: string }, b: { gx: string; gy: string }, storyId: string, d: MemberDefaults) {
  const r1 = ensureNodeAtGrid(p, a.gx, a.gy, storyId);
  const r2 = ensureNodeAtGrid(r1.project, b.gx, b.gy, storyId);
  return createBeamBetween(r2.project, r1.id, r2.id, d);
}

/**
 * Batch builder used by the generators: same rules as ensureNodeAtGrid +
 * createColumnBetween / createBeamBetween (snap to existing node within tolerance,
 * skip an existing member between the same nodes), but with a spatial index, a pair
 * set and an id allocator so a whole model is built in O(n) (Package 01.2, m01).
 */
function batch(p: Project) {
  const nodes = [...p.nodes], members = [...p.members];
  const index = new NodeIndex(p.settings.mergeTolerance, nodes);
  const byId = new Map(nodes.map(n => [n.id, n]));
  const pairs = new Set(members.map(m => [m.startNode, m.endNode].sort().join('|')));
  const nid = idAllocator('N', nodes.map(n => n.id));
  const cid = idAllocator('C', members.map(m => m.id)), bid = idAllocator('B', members.map(m => m.id));
  const nodeAtGrid = (gx: { id: string; coord: number }, gy: { id: string; coord: number }, st: { id: string; elevation: number }): ModelNode => {
    const hit = index.find(gx.coord, gy.coord, st.elevation);
    if (hit) return byId.get(hit)!;
    const n: ModelNode = { id: nid(), x: gx.coord, y: gy.coord, z: st.elevation, storyId: st.id, grid: { x: gx.id, y: gy.id }, restraintId: null, metadata: {} };
    nodes.push(n); byId.set(n.id, n); index.add(n);
    return n;
  };
  const addPair = (a: ModelNode, b: ModelNode, what: string): boolean => {
    if (a.id === b.id || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= p.settings.mergeTolerance) throw new Error(`จุดเริ่มและจุดปลายของ${what}ต้องไม่อยู่ตำแหน่งเดียวกัน`);
    const k = [a.id, b.id].sort().join('|');
    if (pairs.has(k)) return false; // already exists → skipped (same as before)
    pairs.add(k);
    return true;
  };
  return { nodes, members, nodeAtGrid, addPair, cid, bid, done: (): Project => ({ ...p, nodes, members }) };
}

/** Columns at every grid intersection between consecutive stories (skips existing). */
export function generateColumns(p: Project, d: MemberDefaults): Project {
  checkRefs(p, d);
  const st = sortedStories(p);
  const B = batch(p);
  for (let k = 0; k + 1 < st.length; k++) for (const gx of p.grids.x) for (const gy of p.grids.y) {
    if (st[k + 1].elevation <= st[k].elevation) throw new Error('ชั้นบนต้องสูงกว่าชั้นล่าง');
    // v9: a column needs both grid lines on the story below AND the story above
    if (![st[k].id, st[k + 1].id].every(s => gridAppliesTo(p, gx, s) && gridAppliesTo(p, gy, s))) continue;
    let a = B.nodeAtGrid(gx, gy, st[k]), b = B.nodeAtGrid(gx, gy, st[k + 1]);
    if (a.z > b.z) [a, b] = [b, a];
    if (!B.addPair(a, b, 'เสา')) continue;
    B.members.push({
      id: B.cid(), type: 'column', startNode: a.id, endNode: b.id, sectionId: d.sectionId, materialId: d.materialId,
      rotation: d.rotation ?? 0, offsets: { start: 0, end: 0 }, releaseId: null, metadata: {},
      baseStoryId: a.storyId ?? storyAt(p, a.z)?.id ?? null, topStoryId: b.storyId ?? storyAt(p, b.z)?.id ?? null,
    });
  }
  return B.done();
}

/** Beams along every grid line between adjacent intersections on a story. */
export function generateBeams(p: Project, storyId: string, d: MemberDefaults): Project {
  checkRefs(p, d);
  const story = p.stories.find(s => s.id === storyId);
  if (!story) throw new Error('ไม่พบระดับชั้น');
  const xs = gridsOnStory(p, 'x', storyId), ys = gridsOnStory(p, 'y', storyId); // v9: only lines that apply to the story
  const B = batch(p);
  const add = (g1: [typeof xs[0], typeof ys[0]], g2: [typeof xs[0], typeof ys[0]]) => {
    const a = B.nodeAtGrid(g1[0], g1[1], story), b = B.nodeAtGrid(g2[0], g2[1], story);
    if (!B.addPair(a, b, 'คาน')) return;
    B.members.push({
      id: B.bid(), type: 'beam', startNode: a.id, endNode: b.id, sectionId: d.sectionId, materialId: d.materialId,
      rotation: d.rotation ?? 0, offsets: { start: 0, end: 0 }, releaseId: null, metadata: {},
      storyId: a.storyId && a.storyId === b.storyId ? a.storyId : storyAt(p, (a.z + b.z) / 2)?.id ?? null,
      ...BEAM_V4_DEFAULTS,
    });
  };
  for (const gy of ys) for (let i = 0; i + 1 < xs.length; i++) add([xs[i], gy], [xs[i + 1], gy]);
  for (const gx of xs) for (let j = 0; j + 1 < ys.length; j++) add([gx, ys[j]], [gx, ys[j + 1]]);
  return B.done();
}

export type MemberPatch = Partial<Pick<Member, 'sectionId' | 'materialId' | 'rotation' | 'offsets'>>;
/** Beam-only fields (schema v4). Applied to the beams in the selection; columns are left unchanged. */
export type BeamPatch = Partial<Pick<Beam, 'usageOverride' | 'cardinalPoint'>> & { levelOffsets?: Partial<Beam['levelOffsets']> };

export function updateBeams(p: Project, ids: readonly string[], patch: BeamPatch): Project {
  if (patch.cardinalPoint !== undefined && !(Number.isInteger(patch.cardinalPoint) && patch.cardinalPoint >= 1 && patch.cardinalPoint <= 11)) throw new Error('Cardinal point ต้องเป็นจำนวนเต็ม 1–11');
  if (patch.usageOverride !== undefined && patch.usageOverride !== null && !['girder', 'secondary', 'cantilever'].includes(patch.usageOverride)) throw new Error('Structural usage ไม่ถูกต้อง');
  const S = new Set(ids);
  const nodes = indexById(p.nodes);
  let n = 0;
  const members = p.members.map(m => {
    if (!S.has(m.id) || m.type !== 'beam') return m;
    n++;
    const next: Beam = { ...m, ...patch, levelOffsets: { ...m.levelOffsets, ...patch.levelOffsets } };
    if (patch.levelOffsets) {
      const { start, end } = next.levelOffsets;
      if (![start, end].every(v => typeof v === 'number' && Number.isFinite(v))) throw new Error('Level offset ต้องเป็นตัวเลข');
      const L = memberPhysicalLength(p, next, nodes);
      if (!(L > p.settings.mergeTolerance)) throw new Error(`${m.id}: level offset ทำให้คานยาวเป็นศูนย์`);
      if (memberClearLength(p, next, nodes) <= 0) throw new Error(`${m.id}: offset รวมยาวกว่าชิ้นส่วน`);
    }
    return next;
  });
  if (!n) throw new Error('ไม่ได้เลือกคาน');
  return { ...p, members };
}

export function updateMembers(p: Project, ids: readonly string[], patch: MemberPatch): Project {
  if (patch.sectionId && !p.sections.some(s => s.id === patch.sectionId)) throw new Error(`ไม่พบหน้าตัด ${patch.sectionId}`);
  if (patch.materialId && !p.materials.some(m => m.id === patch.materialId)) throw new Error(`ไม่พบวัสดุ ${patch.materialId}`);
  if (patch.rotation !== undefined && !Number.isFinite(patch.rotation)) throw new Error('มุมหมุนต้องเป็นตัวเลข');
  const S = new Set(ids);
  const nodes = indexById(p.nodes);
  return {
    ...p,
    members: p.members.map(m => {
      if (!S.has(m.id)) return m;
      const next = { ...m, ...patch, ...(patch.offsets ? { offsets: { ...m.offsets, ...patch.offsets } } : {}) } as Member;
      if (patch.offsets) {
        const { start, end } = next.offsets;
        if (![start, end].every(v => typeof v === 'number' && Number.isFinite(v))) throw new Error('ระยะ offset ต้องเป็นตัวเลข');
        if (start < 0 || end < 0) throw new Error('ระยะ offset ต้องไม่ติดลบ');
        if (memberClearLength(p, next, nodes) <= 0) throw new Error(`${m.id}: offset รวมยาวกว่าชิ้นส่วน`);
      }
      return next;
    }),
  };
}

export function deleteMembers(p: Project, ids: readonly string[], deleteOrphanNodes = false): Project {
  const S = new Set(ids);
  const members = p.members.filter(m => !S.has(m.id));
  if (!deleteOrphanNodes) return { ...p, members };
  const used = new Set(members.flatMap(m => [m.startNode, m.endNode]));
  const touched = new Set(p.members.filter(m => S.has(m.id)).flatMap(m => [m.startNode, m.endNode]));
  return { ...p, members, nodes: p.nodes.filter(n => used.has(n.id) || !touched.has(n.id)) };
}

export interface CopyReport {
  /** copy only: source members not copied because a member already exists between the target nodes */
  skippedDuplicates: string[];
  /** move only: nodes translated with the members (id, restraint and metadata kept) */
  movedNodes: string[];
  /** nodes created at target positions */
  createdNodes: string[];
  /** move only: original nodes no longer used but kept because they carry restraint/metadata */
  keptNodes: string[];
  /** move only: original nodes without engineering data that became unused and were removed */
  removedNodes: string[];
}

const storyRefs = (m: Member, a: ModelNode, b: ModelNode): Member =>
  m.type === 'column'
    ? { ...m, baseStoryId: a.storyId, topStoryId: b.storyId }
    : { ...m, storyId: a.storyId && a.storyId === b.storyId ? a.storyId : null };

/**
 * Copy (or move) members by a displacement vector (mm). Package 01.2 (C01, C02):
 *
 * Move
 *  - a node used ONLY by moved members is translated (same id, restraint, metadata);
 *  - if its target lies on another (non-moving) node, the member snaps to that node and
 *    the original node is removed only when it carries no engineering data — otherwise
 *    it is kept and reported (`keptNodes`);
 *  - a node shared with members that stay gets a node at the target (snapped or new);
 *  - a move that would create a duplicate member is refused.
 * Copy
 *  - target nodes are snapped or created; copies that would duplicate an existing
 *    member are skipped and reported (`skippedDuplicates`).
 * Every result is reconciled (story refs, column orientation, local axes) and passed
 * through assertMemberIntegrity before it is returned.
 */
export function copyMembers(p: Project, ids: readonly string[], dv: Vec3, move = false): { project: Project; ids: string[]; report: CopyReport } {
  if (!dv.every(Number.isFinite)) throw new Error('ระยะเลื่อนต้องเป็นตัวเลข');
  if (Math.hypot(dv[0], dv[1], dv[2]) <= p.settings.mergeTolerance) throw new Error('ระยะเลื่อนต้องมากกว่าระยะรวมจุดต่อ');
  const want = new Set(ids);
  const src = p.members.filter(m => want.has(m.id));
  if (!src.length) throw new Error('ไม่ได้เลือกชิ้นส่วน');
  const report: CopyReport = { skippedDuplicates: [], movedNodes: [], createdNodes: [], keptNodes: [], removedNodes: [] };
  const byId = indexById(p.nodes);
  const tol = p.settings.mergeTolerance;
  const target = (n: ModelNode) => ({ x: n.x + dv[0], y: n.y + dv[1], z: n.z + dv[2] });
  for (const n of byId.values()) {
    const t = target(n);
    if (![t.x, t.y, t.z].every(Number.isFinite)) throw new Error('ตำแหน่งปลายทางเกินช่วงตัวเลข');
  }
  const pairKey = (a: string, b: string) => [a, b].sort().join('|');

  if (move) {
    const endpoints = new Set(src.flatMap(m => [m.startNode, m.endNode]));
    const exclusive = new Set([...endpoints].filter(id => p.members.every(m => want.has(m.id) || (m.startNode !== id && m.endNode !== id))));
    // nodes that stay where they are (candidates for snapping)
    const staying = new NodeIndex(tol, p.nodes.filter(n => !exclusive.has(n.id)));
    const map = new Map<string, string>(); // old endpoint → new endpoint
    let nodes = p.nodes.map(n => n);
    const nid = idAllocator('N', p.nodes.map(n => n.id));
    const orphanCandidates: string[] = [];
    for (const id of endpoints) {
      const n = byId.get(id)!, t = target(n);
      const hit = staying.find(t.x, t.y, t.z);
      if (hit) { map.set(id, hit); if (exclusive.has(id)) orphanCandidates.push(id); continue; }
      if (exclusive.has(id)) {
        const moved: ModelNode = { ...n, ...t, grid: { ...n.grid, ...gridRefAt(p, t.x, t.y, t.z) }, storyId: storyAt(p, t.z)?.id ?? null };
        nodes = nodes.map(q => (q.id === id ? moved : q));
        map.set(id, id);
        report.movedNodes.push(id);
      } else {
        const created: ModelNode = { id: nid(), ...t, grid: gridRefAt(p, t.x, t.y, t.z), storyId: storyAt(p, t.z)?.id ?? null, restraintId: null, metadata: {} };
        nodes = [...nodes, created];
        staying.add(created);
        map.set(id, created.id);
        report.createdNodes.push(created.id);
      }
    }
    const nodeIdx = indexById(nodes);
    const stay = p.members.filter(m => !want.has(m.id));
    const taken = new Set(stay.map(m => pairKey(m.startNode, m.endNode)));
    const members = p.members.map(m => {
      if (!want.has(m.id)) return m;
      const a = map.get(m.startNode)!, b = map.get(m.endNode)!;
      const k = pairKey(a, b);
      if (taken.has(k)) throw new Error(`${m.id}: ตำแหน่งใหม่ซ้ำกับชิ้นส่วนที่มีอยู่แล้ว (duplicate) — ไม่ย้าย`);
      taken.add(k);
      return storyRefs({ ...m, startNode: a, endNode: b }, nodeIdx.get(a)!, nodeIdx.get(b)!);
    });
    // original nodes that are no longer used
    const used = new Set(members.flatMap(m => [m.startNode, m.endNode]));
    const drop = new Set<string>();
    for (const id of orphanCandidates) {
      if (used.has(id)) continue;
      const n = byId.get(id)!;
      if (nodeHasData(n)) report.keptNodes.push(id); else { drop.add(id); report.removedNodes.push(id); }
    }
    let q: Project = { ...p, nodes: drop.size ? nodes.filter(n => !drop.has(n.id)) : nodes, members };
    q = reconcileMembers(p, q, new Set([...map.values(), ...endpoints]));
    assertMemberIntegrity(q, src.map(m => m.id));
    return { project: q, ids: src.map(m => m.id), report };
  }

  // ---- copy
  const index = new NodeIndex(tol, p.nodes);
  const nodes = [...p.nodes], members = [...p.members];
  const nid = idAllocator('N', p.nodes.map(n => n.id));
  const cid = idAllocator('C', p.members.map(m => m.id)), bid = idAllocator('B', p.members.map(m => m.id));
  const pairs = new Set(p.members.map(m => pairKey(m.startNode, m.endNode)));
  const nodeIdx = new Map(nodes.map(n => [n.id, n]));
  const at = (n: ModelNode): ModelNode => {
    const t = target(n);
    const hit = index.find(t.x, t.y, t.z);
    if (hit) return nodeIdx.get(hit)!;
    const created: ModelNode = { id: nid(), ...t, grid: gridRefAt(p, t.x, t.y, t.z), storyId: storyAt(p, t.z)?.id ?? null, restraintId: null, metadata: {} };
    nodes.push(created); nodeIdx.set(created.id, created); index.add(created);
    report.createdNodes.push(created.id);
    return created;
  };
  const out: string[] = [];
  for (const m of src) {
    const a = at(byId.get(m.startNode)!), b = at(byId.get(m.endNode)!);
    const k = pairKey(a.id, b.id);
    if (pairs.has(k)) { report.skippedDuplicates.push(m.id); continue; }
    pairs.add(k);
    const { legacy: _legacy, ...meta } = m.metadata as Record<string, unknown>;
    const copy = storyRefs({ ...m, id: m.type === 'column' ? cid() : bid(), startNode: a.id, endNode: b.id, metadata: { ...meta, copiedFrom: m.id } }, a, b);
    members.push(copy);
    out.push(copy.id);
  }
  let q: Project = { ...p, nodes, members };
  q = reconcileMembers(q, q, report.createdNodes);
  if (out.length) assertMemberIntegrity(q, out);
  return { project: q, ids: out, report };
}
