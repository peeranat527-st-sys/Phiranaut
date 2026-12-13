/** Node database operations. */
import { memberLocalAxes } from '../coords/transform';
import { reconcileMembers } from './integrity';
import { nextIds } from './project';
import { storyAt } from './story';
import { gridAppliesAtZ, requireGridOnStory } from './grid';
import { computeSectionProps, sectionEnvelope } from '../library/sections';
import { ASYMMETRIC_SHAPES, physicalLine } from './physical';
import type { Member, ModelNode, Project, Section } from './schema';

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

/**
 * Grid lines passing within tolerance of (x, y). With `z` (v9), only lines whose story range
 * covers that elevation give a reference.
 */
export function gridRefAt(p: Project, x: number, y: number, z?: number) {
  const t = p.settings.mergeTolerance;
  const ok = (g: Project['grids']['x'][number]) => z === undefined || gridAppliesAtZ(p, g, z);
  return {
    x: p.grids.x.find(g => Math.abs(g.coord - x) < t && ok(g))?.id ?? null,
    y: p.grids.y.find(g => Math.abs(g.coord - y) < t && ok(g))?.id ?? null,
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
    grid: input.grid ?? gridRefAt(p, input.x, input.y, input.z),
    restraintId: null,
    metadata: {},
  };
  return { project: { ...p, nodes: [...p.nodes, node] }, id, created: true };
}

/** A node carries engineering data that must not be deleted silently. */
export function nodeHasData(n: ModelNode): boolean {
  return n.restraintId !== null || Object.keys(n.metadata).length > 0;
}

export function addNode(p: Project, input: NodeInput): Project {
  return ensureNode(p, input).project;
}

/** Node at a grid intersection on a story. */
export function ensureNodeAtGrid(p: Project, gridXId: string, gridYId: string, storyId: string) {
  const gx = p.grids.x.find(g => g.id === gridXId), gy = p.grids.y.find(g => g.id === gridYId), st = p.stories.find(s => s.id === storyId);
  if (!gx || !gy) throw new Error('ไม่พบเส้นกริด');
  if (!st) throw new Error('ไม่พบระดับชั้น');
  requireGridOnStory(p, gx, storyId); requireGridOnStory(p, gy, storyId);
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
    next.grid = { ...next.grid, ...gridRefAt(p, next.x, next.y, next.z) }; // keep unknown fields of the grid ref (M07)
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

/** Members that end up between the same two nodes and differ in engineering data. */
export interface MemberConflict {
  key: string; // resolution key: sorted node ids after merging, "N-001|N-013"
  memberIds: string[];
  differences: string[]; // 'type' | 'sectionId' | 'materialId' | 'rotation' | 'offsets' | 'releaseId' | 'metadata'
}
/** A cluster of nodes whose restraint / metadata disagree. */
export interface NodeConflict {
  kept: string;
  nodes: string[];
  differences: string[]; // 'restraintId' | 'metadata'
}
export interface MergePreview {
  tolerance: number;
  clusters: { kept: string; removed: string[] }[];
  zeroLengthMembers: string[]; // removed: both ends in one cluster
  duplicateMembers: { key: string; memberIds: string[] }[]; // all groups of >1 member on one node pair
  memberConflicts: MemberConflict[];
  nodeConflicts: NodeConflict[];
}
/** Choices for conflicts: member to keep per pair key, node whose data wins per cluster. */
export interface MergeResolution {
  members: Record<string, string>;
  nodes: Record<string, string>;
}

export class MergeConflictError extends Error {
  constructor(readonly preview: MergePreview, unresolved: string[]) {
    super(`มีข้อมูลขัดแย้งที่ยังไม่ได้เลือกวิธีแก้ ${unresolved.length} รายการ (conflict): ${unresolved.slice(0, 5).join(', ')} — ใช้ Merge Preview`);
    this.name = 'MergeConflictError';
  }
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Cluster nodes: each node joins the nearest already-kept node within tol (lowest id kept). */
function clusterNodes(p: Project, tol: number): Map<string, string> {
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
  return parent;
}

/**
 * Fields in which two members on the same node pair differ (direction-aware).
 *
 * Re-review C02: besides the stored numbers, the PLACEMENT of the physical member is compared in
 * global coordinates — centroid line (level offsets + cardinal point applied through the local axes
 * and rotation) and the orientation of the section. Two beams with the same cardinal point but
 * rotation 0 and π sit on opposite sides of the node line, so they are a conflict; a reversed twin
 * that occupies the same place is not.
 */
function memberDifferences(ref: Member, m: Member, to: (id: string) => string, pos: Map<string, ModelNode>, secs: Map<string, Section>): string[] {
  const d: string[] = [];
  if (ref.type !== m.type) d.push('type');
  if (ref.sectionId !== m.sectionId) d.push('sectionId');
  if (ref.materialId !== m.materialId) d.push('materialId');
  if (ref.releaseId !== m.releaseId) d.push('releaseId');
  const same = to(ref.startNode) === to(m.startNode);
  const [s, e] = same ? [m.offsets.start, m.offsets.end] : [m.offsets.end, m.offsets.start];
  if (s !== ref.offsets.start || e !== ref.offsets.end) d.push('offsets');
  if (!sameJson(ref.metadata, m.metadata)) d.push('metadata');
  if (ref.type === 'beam' && m.type === 'beam') {
    const [ls, le] = same ? [m.levelOffsets.start, m.levelOffsets.end] : [m.levelOffsets.end, m.levelOffsets.start];
    if (ls !== ref.levelOffsets.start || le !== ref.levelOffsets.end) d.push('levelOffsets');
    if (ref.usageOverride !== m.usageOverride) d.push('usageOverride');
  }
  const P = (q: Member) => {
    const a = pos.get(to(q.startNode)), b = pos.get(to(q.endNode)), sec = secs.get(q.sectionId);
    if (!a || !b) return null;
    const [w, h] = sec ? sectionEnvelope(sec) : [0, 0];
    const r = sec ? computeSectionProps(sec) : null;
    return physicalLine(q, [a.x, a.y, a.z], [b.x, b.y, b.z], Number.isFinite(w) ? w : 0, Number.isFinite(h) ? h : 0, r?.status === 'ok' ? [r.props.cy, r.props.cz] : undefined);
  };
  const p1 = P(ref), p2 = P(m);
  if (p1 && p2) {
    // Both members run between the same merged nodes, so they are placed alike exactly when the
    // offsets of their centroid lines from those nodes agree. Comparing the offsets (not absolute
    // coordinates) keeps the test independent of where the model sits (PR #6 review); the tolerance
    // scales only with the size of the offsets themselves (floating-point rounding).
    const [s2, e2] = same ? p2.endOffsets : [p2.endOffsets[1], p2.endOffsets[0]];
    const near = (u: readonly number[], v: readonly number[]) =>
      Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) <= 1e-6 + 1e-12 * Math.max(...u.map(Math.abs), ...v.map(Math.abs));
    const placed = near(p1.endOffsets[0], s2) && near(p1.endOffsets[1], e2);
    if (!placed) {
      d.push('placement');
      if (ref.type === 'beam' && m.type === 'beam' && cardinalInDirection(m.cardinalPoint, same) !== ref.cardinalPoint) d.push('cardinalPoint');
    }
    // section orientation: doubly symmetric shapes only need parallel local z; channel/angle/lipped channel need the
    // same signed axes (reversing a member flips local y, local z keeps its sense)
    const dot = (u: readonly number[], v: readonly number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const asym = ASYMMETRIC_SHAPES.has(secs.get(ref.sectionId)?.shape ?? '');
    const zOk = asym ? dot(p1.axes.z, p2.axes.z) >= 1 - 1e-9 : Math.abs(dot(p1.axes.z, p2.axes.z)) >= 1 - 1e-9;
    const yOk = !asym || dot(p1.axes.y, p2.axes.y) * (same ? 1 : -1) >= 1 - 1e-9;
    if (!zOk || !yOk) d.push('rotation');
  } else {
    // geometry cannot be placed (validation reports it): compare the stored rotation instead
    const axis = (q: Member) => {
      const a = pos.get(to(q.startNode)), b = pos.get(to(q.endNode));
      return a && b ? memberLocalAxes([a.x, a.y, a.z], [b.x, b.y, b.z], q.rotation).z : null;
    };
    const z1 = axis(ref), z2 = axis(m);
    if (z1 && z2 && Math.abs(z1[0] * z2[0] + z1[1] * z2[1] + z1[2] * z2[2]) < 1 - 1e-9) d.push('rotation');
  }
  return d;
}

/**
 * Cardinal point seen from the other end of the member. Reversing a member flips local x and y
 * (local z keeps pointing the same way), so left (−y) and right (+y) swap: 1↔3, 4↔6, 7↔9.
 * Centre column, centroid (10) and shear centre (11) are unchanged.
 */
export function cardinalInDirection(cp: number, sameDirection: boolean): number {
  if (sameDirection || cp < 1 || cp > 9) return cp;
  const col = (cp - 1) % 3, row = Math.floor((cp - 1) / 3);
  return row * 3 + (2 - col) + 1;
}

/**
 * What merging duplicate nodes would do, without changing anything (Package 01.2, C03).
 * Lists node clusters, members that would be removed (zero length / duplicates) and every
 * conflict in material, section, type, rotation, offsets, release, restraint or metadata.
 */
export function previewMerge(p: Project, tol = p.settings.mergeTolerance): MergePreview {
  const parent = clusterNodes(p, tol);
  const groups = new Map<string, string[]>();
  for (const [r, k] of parent) { if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(r); }
  const to = (id: string) => parent.get(id) ?? id;
  const byId = new Map(p.nodes.map(n => [n.id, n]));
  const secs = new Map(p.sections.map(q => [q.id, q]));
  const zeroLengthMembers: string[] = [];
  const pairs = new Map<string, Member[]>();
  for (const m of p.members) {
    const a = to(m.startNode), b = to(m.endNode);
    if (a === b) { if (parent.has(m.startNode) || parent.has(m.endNode)) zeroLengthMembers.push(m.id); continue; }
    const k = [a, b].sort().join('|');
    const l = pairs.get(k);
    if (l) l.push(m); else pairs.set(k, [m]);
  }
  const duplicateMembers: MergePreview['duplicateMembers'] = [];
  const memberConflicts: MemberConflict[] = [];
  for (const [key, ms] of pairs) {
    if (ms.length < 2) continue;
    duplicateMembers.push({ key, memberIds: ms.map(m => m.id) });
    const diff = new Set<string>();
    for (const m of ms.slice(1)) for (const d of memberDifferences(ms[0], m, to, byId, secs)) diff.add(d);
    if (diff.size) memberConflicts.push({ key, memberIds: ms.map(m => m.id), differences: [...diff] });
  }
  const nodeConflicts: NodeConflict[] = [];
  for (const [kept, removed] of groups) {
    const all = [kept, ...removed].map(id => byId.get(id)!);
    const diff: string[] = [];
    if (new Set(all.map(n => n.restraintId).filter(Boolean)).size > 1) diff.push('restraintId');
    const keys = new Set(all.flatMap(n => Object.keys(n.metadata)));
    for (const k of keys) {
      const vals = all.filter(n => k in n.metadata).map(n => JSON.stringify(n.metadata[k]));
      if (new Set(vals).size > 1) { diff.push('metadata'); break; }
    }
    if (diff.length) nodeConflicts.push({ kept, nodes: [kept, ...removed], differences: diff });
  }
  return { tolerance: tol, clusters: [...groups].map(([kept, removed]) => ({ kept, removed })), zeroLengthMembers, duplicateMembers, memberConflicts, nodeConflicts };
}

/**
 * Merge nodes closer than `tol`. The node with the lowest id in each cluster is kept
 * (its position is not changed). A node joins the nearest kept node within `tol`,
 * so no two remaining nodes are within `tol` of each other.
 *
 * - members are re-pointed; members that become zero-length are removed;
 * - members between the same pair of nodes are duplicates regardless of type
 *   (same rule as validation DUPLICATE_MEMBER). Identical duplicates are removed
 *   (the first listed is kept). Duplicates that DIFFER are conflicts: the caller must
 *   say which member to keep (`resolution.members[key]`), otherwise nothing is changed
 *   and MergeConflictError is thrown (Package 01.2, C03);
 * - restraint and metadata of removed nodes are carried over to the kept node; when they
 *   disagree the caller must say which node's data wins (`resolution.nodes[kept]`);
 * - re-pointed members are reconciled (orientation, story refs, axes).
 */
export function mergeDuplicateNodes(p: Project, tol = p.settings.mergeTolerance, resolution: MergeResolution = { members: {}, nodes: {} }): { project: Project; report: MergeReport; preview: MergePreview } {
  const preview = previewMerge(p, tol);
  if (!preview.clusters.length) return { project: p, report: { merged: [], removedMembers: [], typeConflicts: [] }, preview };
  const unresolved = [
    ...preview.memberConflicts.filter(c => !c.memberIds.includes(resolution.members[c.key])).map(c => `ชิ้นส่วน ${c.memberIds.join('/')} (${c.differences.join(', ')})`),
    ...preview.nodeConflicts.filter(c => !c.nodes.includes(resolution.nodes[c.kept])).map(c => `จุดต่อ ${c.nodes.join('/')} (${c.differences.join(', ')})`),
  ];
  if (unresolved.length) throw new MergeConflictError(preview, unresolved);

  const parent = clusterNodes(p, tol);
  const to = (id: string) => parent.get(id) ?? id;
  const keepFor = new Map<string, string>(); // pair key → member id to keep
  for (const g of preview.duplicateMembers) keepFor.set(g.key, resolution.members[g.key] ?? g.memberIds[0]);
  const zero = new Set(preview.zeroLengthMembers);
  const removedMembers: string[] = [];
  const typeConflicts: MergeReport['typeConflicts'] = [];
  const byMember = new Map(p.members.map(m => [m.id, m]));
  const members: Member[] = [];
  for (const m of p.members) {
    const a = to(m.startNode), b = to(m.endNode);
    if (a === b) { if (zero.has(m.id)) removedMembers.push(m.id); else members.push(m); continue; }
    const k = [a, b].sort().join('|');
    const keep = keepFor.get(k);
    if (keep && keep !== m.id) {
      removedMembers.push(m.id);
      if (byMember.get(keep)!.type !== m.type) typeConflicts.push({ kept: keep, removed: m.id });
      continue;
    }
    members.push(a === m.startNode && b === m.endNode ? m : { ...m, startNode: a, endNode: b });
  }
  const byId = new Map(p.nodes.map(n => [n.id, n]));
  const keptNodes = p.nodes.filter(n => !parent.has(n.id)).map(n => {
    const cluster = preview.clusters.find(c => c.kept === n.id);
    if (!cluster) return n;
    const winner = byId.get(resolution.nodes[n.id] ?? n.id) ?? n;
    // winner first, then the kept node, then removed nodes in id order
    const order = [winner, n, ...cluster.removed.map(id => byId.get(id)!)].filter((q, i, arr) => arr.indexOf(q) === i);
    const restraintId = order.find(q => q.restraintId)?.restraintId ?? null;
    let metadata: Record<string, unknown> = {};
    for (const q of [...order].reverse()) metadata = { ...metadata, ...q.metadata };
    return restraintId === n.restraintId && sameJson(metadata, n.metadata) ? n : { ...n, restraintId, metadata };
  });
  const merged = { ...p, nodes: keptNodes, members };
  return {
    project: reconcileMembers(p, merged, preview.clusters.map(c => c.kept)),
    report: { merged: preview.clusters, removedMembers, typeConflicts },
    preview,
  };
}
