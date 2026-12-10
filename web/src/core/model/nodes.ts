/** Node database operations. */
import { nextIds } from './project';
import { storyAt } from './story';
import type { ModelNode, Project } from './schema';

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

/** Move/edit a node. Moving onto another node is refused (use merge). */
export function updateNode(p: Project, nodeId: string, patch: Partial<Pick<ModelNode, 'x' | 'y' | 'z' | 'storyId'>>): Project {
  const n = p.nodes.find(q => q.id === nodeId);
  if (!n) throw new Error(`ไม่พบจุดต่อ ${nodeId}`);
  const next = { ...n, ...patch };
  for (const v of [next.x, next.y, next.z]) if (!Number.isFinite(v)) throw new Error('พิกัดจุดต่อต้องเป็นตัวเลข');
  const other = p.nodes.find(q => q.id !== nodeId && Math.hypot(q.x - next.x, q.y - next.y, q.z - next.z) <= p.settings.mergeTolerance);
  if (other) throw new Error(`ตำแหน่งใหม่ซ้อนกับจุดต่อ ${other.id} — ใช้คำสั่งรวมจุดต่อแทน`);
  const moved = next.x !== n.x || next.y !== n.y || next.z !== n.z;
  if (moved) {
    next.grid = gridRefAt(p, next.x, next.y);
    if (patch.storyId === undefined) next.storyId = storyAt(p, next.z)?.id ?? null;
  }
  return { ...p, nodes: p.nodes.map(q => (q.id === nodeId ? next : q)) };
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
}

/**
 * Merge nodes closer than `tol`. The node with the lowest id in each cluster is kept.
 * Members are re-pointed; members that become zero-length or exact duplicates are removed.
 */
export function mergeDuplicateNodes(p: Project, tol = p.settings.mergeTolerance): { project: Project; report: MergeReport } {
  const nodes = [...p.nodes].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  const parent = new Map<string, string>();
  // spatial hash for O(n) average
  const cell = Math.max(tol, 1e-9), key = (i: number, j: number, k: number) => `${i},${j},${k}`;
  const buckets = new Map<string, ModelNode[]>();
  for (const n of nodes) {
    const ci = Math.floor(n.x / cell), cj = Math.floor(n.y / cell), ck = Math.floor(n.z / cell);
    let rep: string | null = null;
    for (let a = -1; a <= 1 && !rep; a++) for (let b = -1; b <= 1 && !rep; b++) for (let c = -1; c <= 1 && !rep; c++) {
      for (const q of buckets.get(key(ci + a, cj + b, ck + c)) ?? []) {
        if (Math.hypot(q.x - n.x, q.y - n.y, q.z - n.z) <= tol) { rep = parent.get(q.id) ?? q.id; break; }
      }
    }
    if (rep) parent.set(n.id, rep);
    else { const k = key(ci, cj, ck); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k)!.push(n); }
  }
  if (!parent.size) return { project: p, report: { merged: [], removedMembers: [] } };
  const groups = new Map<string, string[]>();
  for (const [r, k] of parent) { if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(r); }
  const to = (id: string) => parent.get(id) ?? id;
  const removedMembers: string[] = [];
  const seen = new Set<string>();
  const members = [];
  for (const m of p.members) {
    const a = to(m.startNode), b = to(m.endNode);
    const sig = [a, b].sort().join('|') + '|' + m.type;
    if (a === b || seen.has(sig)) { removedMembers.push(m.id); continue; }
    seen.add(sig);
    members.push(a === m.startNode && b === m.endNode ? m : { ...m, startNode: a, endNode: b });
  }
  return {
    project: { ...p, nodes: p.nodes.filter(n => !parent.has(n.id)), members },
    report: { merged: [...groups].map(([kept, removed]) => ({ kept, removed })), removedMembers },
  };
}
