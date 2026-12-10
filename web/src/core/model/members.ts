/** Column and beam modelling. Connections exist ONLY through shared node ids. */
import { memberLocalAxes, VERTICAL_COS, type LocalAxes, type Vec3 } from '../coords/transform';
import { computeSectionProps } from '../library/sections';
import { ensureNode, ensureNodeAtGrid } from './nodes';
import { indexById, nextIds } from './project';
import { sortedStories, storyAt } from './story';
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

export function memberLength(p: Project, m: Pick<Member, 'startNode' | 'endNode'>, nodes = indexById(p.nodes)): number {
  const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
  if (!a || !b) return NaN;
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

/** Clear length between rigid end offsets. */
export function memberClearLength(p: Project, m: Member, nodes = indexById(p.nodes)): number {
  return memberLength(p, m, nodes) - m.offsets.start - m.offsets.end;
}

/** Gross concrete/steel volume of the physical member (clear length × area), mm³. NaN when section props are pending. */
export function memberVolume(p: Project, m: Member, nodes = indexById(p.nodes)): number {
  const s = p.sections.find(q => q.id === m.sectionId);
  if (!s) return NaN;
  const r = computeSectionProps(s);
  return r.status === 'ok' ? r.props.A * memberClearLength(p, m, nodes) : NaN;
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
    rotation: d.rotation ?? 0, offsets: { start: 0, end: 0 }, releaseId: null,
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
    rotation: d.rotation ?? 0, offsets: { start: 0, end: 0 }, releaseId: null,
    storyId: a.storyId && a.storyId === b.storyId ? a.storyId : storyAt(p, (a.z + b.z) / 2)?.id ?? null,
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

/** Columns at every grid intersection between consecutive stories (skips existing). */
export function generateColumns(p: Project, d: MemberDefaults): Project {
  const st = sortedStories(p);
  let q = p;
  for (let k = 0; k + 1 < st.length; k++) for (const gx of p.grids.x) for (const gy of p.grids.y) {
    try { q = createColumnAtGrid(q, gx.id, gy.id, st[k].id, st[k + 1].id, d).project; } catch (e) { if (!String((e as Error).message).includes('อยู่แล้ว')) throw e; }
  }
  return q;
}

/** Beams along every grid line between adjacent intersections on a story. */
export function generateBeams(p: Project, storyId: string, d: MemberDefaults): Project {
  const xs = [...p.grids.x].sort((a, b) => a.coord - b.coord), ys = [...p.grids.y].sort((a, b) => a.coord - b.coord);
  let q = p;
  const tryAdd = (a: { gx: string; gy: string }, b: { gx: string; gy: string }) => {
    try { q = createBeamAtGrid(q, a, b, storyId, d).project; } catch (e) { if (!String((e as Error).message).includes('อยู่แล้ว')) throw e; }
  };
  for (const gy of ys) for (let i = 0; i + 1 < xs.length; i++) tryAdd({ gx: xs[i].id, gy: gy.id }, { gx: xs[i + 1].id, gy: gy.id });
  for (const gx of xs) for (let j = 0; j + 1 < ys.length; j++) tryAdd({ gx: gx.id, gy: ys[j].id }, { gx: gx.id, gy: ys[j + 1].id });
  return q;
}

export type MemberPatch = Partial<Pick<Member, 'sectionId' | 'materialId' | 'rotation' | 'offsets'>>;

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
      const next = { ...m, ...patch } as Member;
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

/**
 * Copy (or move) members by a displacement vector (mm). New end nodes are
 * created or snapped to existing nodes at the target position.
 * Move = copy + delete originals (original nodes are kept if still used).
 */
export function copyMembers(p: Project, ids: readonly string[], dv: Vec3, move = false): { project: Project; ids: string[] } {
  if (!dv.every(Number.isFinite)) throw new Error('ระยะเลื่อนต้องเป็นตัวเลข');
  if (Math.hypot(dv[0], dv[1], dv[2]) <= p.settings.mergeTolerance) throw new Error('ระยะเลื่อนต้องมากกว่าระยะรวมจุดต่อ');
  let q = p;
  const out: string[] = [];
  const src = p.members.filter(m => ids.includes(m.id));
  for (const m of src) {
    const a = nodeOf(p, m.startNode), b = nodeOf(p, m.endNode);
    const r1 = ensureNode(q, { x: a.x + dv[0], y: a.y + dv[1], z: a.z + dv[2] });
    const r2 = ensureNode(r1.project, { x: b.x + dv[0], y: b.y + dv[1], z: b.z + dv[2] });
    q = r2.project;
    const exists = q.members.some(o => !(move && ids.includes(o.id)) && ((o.startNode === r1.id && o.endNode === r2.id) || (o.startNode === r2.id && o.endNode === r1.id)));
    if (exists) continue;
    const na = nodeOf(q, r1.id), nb = nodeOf(q, r2.id);
    if (move) {
      // keep the member id; re-point to the displaced nodes
      const moved: Member = m.type === 'column'
        ? { ...m, startNode: r1.id, endNode: r2.id, baseStoryId: na.storyId, topStoryId: nb.storyId }
        : { ...m, startNode: r1.id, endNode: r2.id, storyId: na.storyId && na.storyId === nb.storyId ? na.storyId : null };
      q = { ...q, members: q.members.map(o => (o.id === m.id ? moved : o)) };
      out.push(m.id);
      continue;
    }
    const [nid] = nextIds(m.type === 'column' ? 'C' : 'B', q.members.map(o => o.id), 1);
    const copy: Member = m.type === 'column'
      ? { ...m, id: nid, startNode: r1.id, endNode: r2.id, baseStoryId: na.storyId, topStoryId: nb.storyId }
      : { ...m, id: nid, startNode: r1.id, endNode: r2.id, storyId: na.storyId && na.storyId === nb.storyId ? na.storyId : null };
    q = { ...q, members: [...q.members, copy] };
    out.push(nid);
  }
  if (move) {
    // drop original nodes that no member uses any more
    const used = new Set(q.members.flatMap(m => [m.startNode, m.endNode]));
    const old = new Set(src.flatMap(m => [m.startNode, m.endNode]));
    q = { ...q, nodes: q.nodes.filter(n => used.has(n.id) || !old.has(n.id)) };
  }
  return { project: q, ids: out };
}
