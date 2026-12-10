/** Node database operations. */
import { reconcileMembers } from './integrity';
import { nextIds } from './project';
import { storyAt } from './story';
import type { Member, ModelNode, Project } from './schema';

export interface NodeInput {
  x: number;
  y: number;
  z: number;
  storyId?: string | null;
  grid?: { x: string | null; y: string | null };
}

/** Existing node within merge tolerance of (x,y,z), if any. */
export function findNodeAt(p: Project, x: number, y: number, z: number, tol = p.settings.mergeTolerance): ModelNode | null {
  let best: ModelNode | null = null, bd = tol;
  for (const n of p.nodes) {
    const d = Math.hypot(n.x - x, n.y - y, n.z - z);
    if (d <= bd) { bd = d; best = n; }
  }
  return best;
}

/** Grid lines passing within tolerance of (x, y). */
function gridRefAt(p: Project, x: number, y: number) {
  const t = p.settings.mergeTolerance;
  return {
    x: p.grids.x.find(g => Math.abs(g.coord - x) < t)?.id ?? null,
    y: p.grids.y.find(g => Math.abs(g.coord - y) < t)?.id ?? null,
  };
}

/**
 * Create a node, or return the existing node at that position (snap to existing).
 * Returns the updated project and the node id.
 */
export function ensureNode(p: Project, input: NodeInput): { project: Project; id: string; created: boolean } {
  for (const v of [input.x, input.y, input.z]) if (!Number.isFinite(v)) throw new Error('พิกัดจุดต่อต้องเป็นตัวเลข');
  const hit = findNodeAt(p, input.x, input.y, input.z);
  if (hit) return { project: p, id: hit.id, created: false };
  const [id] = nextIds('N', p.nodes.map(n => n.id), 1);
  const node: ModelNode = {
    id,
    x: input.x,
    y: input.y,
    z: input.z,
    storyId: input.storyId !== undefined ? input.storyId : storyAt(p, input.z)?.id ?? null,
    grid: input.grid ?? gridRefAt(p, input.x, input.y),
    restraintId: null,
    metadata: {},
  };
  return { project: { ...p, nodes: [...p.nodes, node] }, id, created: true };
}

export function addNode(p: Project, input: NodeInput): Project {
  return ensureNode(p, input).project;
}

/** Node at a grid intersection on a story. */
export function ensureNodeAtGrid(p: Project, gridXId: string, gridYId: string, storyId: string) {
  const gx = p.grids.x.find(g => g.id === gridXId), gy = p.grids.y.find(g => g.id === gridYId), st = p.stories.find(s => s.id === storyId);
  if (!gx || !gy) throw new Error('ไม่พบเส้นกริด');
  if (!st) throw new Error('ไม่พบระดับชั้น');
  return ensureNode(p, { x: gx.coord, y: gy.coord, z: st.elevation, storyId, grid: { x: gx.id, y: gy.id } });
}

export function connectedMembers(p: Project, nodeId: string): string[] {
  return p.members.filter(m => m.startNode === nodeId || m.endNode === nodeId).map(m => m.id);
}

/**
 * Move/edit a node. Moving onto another node is refused (use merge).
 * Connected members are reconciled (column orientation, story refs, offsets,
 * local-axis continuity) — see integrity.ts. Throws if a member would become
 * shorter than its end offsets.
 */
export function updateNode(p: Project, nodeId: string, patch: Partial<Pick<ModelNode, 'x' | 'y' | 'z' | 'storyId'>>): Project {
  const n = p.nodes.find(q => q.id === nodeId);
  if (!n) throw new Error(`ไม่พบจุดต่อ ${nodeId}`);
  const next = { ...n, ...patch };
  for (const v of [next.x, next.y, next.z]) if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('พิกัดจุดต่อต้องเป็นตัวเลข');
  if (patch.storyId && !p.stories.some(s => s.id === patch.storyId)) throw new Error(`ไม่พบชั้น ${patch.storyId}`);
  const other = p.nodes.find(q => q.id !== nodeId && Math.hypot(q.x - next.x, q.y - next.y, q.z - next.z) <= p.settings.mergeTolerance);
  if (other) throw new Error(`ตำแหน่งใหม่ซ้อนกับจุดต่อ ${other.id} — ใช้คำสั่งรวมจุดต่อแทน`);
  const moved = next.x !== n.x || next.y !== n.y || next.z !== n.z;
  if (moved) {
    next.grid = gridRefAt(p, next.x, next.y);
    if (patch.storyId === undefined) next.storyId = storyAt(p, next.z)?.id ?? null;
  }
  const after = { ...p, nodes: p.nodes.map(q => (q.id === nodeId ? next : q)) };
  return reconcileMembers(p, after, [nodeId]);
}

/** Delete nodes. With connected members, `cascade` must be true (members are deleted too). */
export function deleteNodes(p: Project, ids: readonly string[], cascade = false): Project {
  const S = new Set(ids);
  const ms = p.members.filter(m => S.has(m.startNode) || S.has(m.endNode));
  if (ms.length && !cascade) throw new Error(`จุดต่อที่เลือกมีชิ้นส่วนเชื่อมอยู่ ${ms.length} ชิ้น`);
  const M = new Set(ms.map(m => m.id));
  return { ...p, nodes: p.nodes.filter(n => !S.has(n.id)), members: p.members.filter(m => !M.has(m.id)) };
}

export interface MergeReport {
  merged: { kept: string; removed: string[] }[];
  removedMembers: string[]; // became zero-length or duplicate
  /** removed members that were a different type than the kept member between the same nodes */
  typeConflicts: { kept: string; removed: string }[];
}

/**
 * Merge nodes closer than `tol`. The node with the lowest id in each cluster is kept
 * (its position is not changed). A node joins the nearest kept node within `tol`,
 * so no two remaining nodes are within `tol` of each other.
 *
 * - members are re-pointed; members that become zero-length are removed;
 * - two members between the same pair of nodes are duplicates regardless of type
 *   (same rule as validation DUPLICATE_MEMBER); the one listed first is kept and
 *   type conflicts are reported;
 * - restraint and metadata of removed nodes are carried over to the kept node
 *   (the kept node's own values win);
 * - re-pointed members are reconciled (orientation, story refs, axes).
 */
export function mergeDuplicateNodes(p: Project, tol = p.settings.mergeTolerance): { project: Project; report: MergeReport } {
  const nodes = [...p.nodes].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  const parent = new Map<string, string>();
  const cell = Math.max(tol, 1e-9), key = (i: number, j: number, k: number) => `${i},${j},${k}`;
  const buckets = new Map<string, ModelNode[]>(); // kept nodes only
  for (const n of nodes) {
    const ci = Math.floor(n.x / cell), cj = Math.floor(n.y / cell), ck = Math.floor(n.z / cell);
    let rep: ModelNode | null = null, best = tol;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const q of buckets.get(key(ci + a, cj + b, ck + c)) ?? []) {
        const d = Math.hypot(q.x - n.x, q.y - n.y, q.z - n.z);
        if (d <= best) { best = d; rep = q; }
      }
    }
    if (rep) parent.set(n.id, rep.id);
    else { const k = key(ci, cj, ck); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k)!.push(n); }
  }
  if (!parent.size) return { project: p, report: { merged: [], removedMembers: [], typeConflicts: [] } };
  const groups = new Map<string, string[]>();
  for (const [r, k] of parent) { if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(r); }
  const to = (id: string) => parent.get(id) ?? id;
  const removedMembers: string[] = [];
  const typeConflicts: MergeReport['typeConflicts'] = [];
  const seen = new Map<string, Member>();
  const members: Member[] = [];
  for (const m of p.members) {
    const a = to(m.startNode), b = to(m.endNode);
    const sig = [a, b].sort().join('|');
    const prev = seen.get(sig);
    if (a === b || prev) {
      removedMembers.push(m.id);
      if (prev && prev.type !== m.type) typeConflicts.push({ kept: prev.id, removed: m.id });
      continue;
    }
    const next = a === m.startNode && b === m.endNode ? m : { ...m, startNode: a, endNode: b };
    seen.set(sig, next);
    members.push(next);
  }
  const byId = new Map(p.nodes.map(n => [n.id, n]));
  const keptNodes = p.nodes.filter(n => !parent.has(n.id)).map(n => {
    const removed = groups.get(n.id);
    if (!removed) return n;
    let restraintId = n.restraintId, metadata = n.metadata;
    for (const rid of removed) {
      const r = byId.get(rid)!;
      if (!restraintId && r.restraintId) restraintId = r.restraintId;
      if (Object.keys(r.metadata).length) metadata = { ...r.metadata, ...metadata };
    }
    return restraintId === n.restraintId && metadata === n.metadata ? n : { ...n, restraintId, metadata };
  });
  const merged = { ...p, nodes: keptNodes, members };
  return {
    project: reconcileMembers(p, merged, groups.keys()),
    report: { merged: [...groups].map(([kept, removed]) => ({ kept, removed })), removedMembers, typeConflicts },
  };
}
