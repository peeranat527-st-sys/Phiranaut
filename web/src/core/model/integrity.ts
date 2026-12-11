/**
 * Member integrity after node geometry changes (node move, story elevation change,
 * grid move, node merge). Called by every operation that moves nodes so the rules
 * live in one place:
 *
 *  1. Columns are stored bottom → top: if a move puts the start node above the end
 *     node, the ends are swapped (end offsets swap with them).
 *  2. Story references follow the nodes: column base/top = start/end node story;
 *     a beam whose two nodes share a story gets that story.
 *  3. End offsets must leave a positive clear length, otherwise the edit is refused.
 *  4. Local-axis continuity: the member's local 3-axis (section depth h) keeps the
 *     same physical direction as before the move. Because the default axis rule
 *     switches between "vertical" and "non-vertical" members, a small node move can
 *     otherwise rotate a section by 90°. The member `rotation` is adjusted to keep
 *     the previous orientation (projected onto the plane normal to the new axis).
 *     This changes no engineering formula — only the stored rotation angle.
 */
import { dot, memberLocalAxes, norm, scale, sub, type Vec3 } from '../coords/transform';
import { physicalEndsFinite, physicalLength } from './physical';
import { indexById } from './project';
import type { Member, ModelNode, Project } from './schema';

const TWO_PI = Math.PI * 2;
const pos = (n: ModelNode): Vec3 => [n.x, n.y, n.z];

/**
 * Rotation (rad) for a member between a→b such that its local z is as close as
 * possible to `targetZ`. Returns `current` unchanged when the target is (nearly)
 * parallel to the member axis or the result equals `current` within 1e-9 rad.
 */
export function rotationPreservingZ(a: Vec3, b: Vec3, targetZ: Vec3, current: number): number {
  const ax0 = memberLocalAxes(a, b, 0);
  const t = sub(targetZ, scale(ax0.x, dot(targetZ, ax0.x)));
  const n = norm(t);
  if (n < 1e-6) return current;
  const tz = scale(t, 1 / n);
  // memberLocalAxes: z(θ) = −sinθ·y0 + cosθ·z0
  let th = Math.atan2(-dot(tz, ax0.y), dot(tz, ax0.z));
  th += Math.round((current - th) / TWO_PI) * TWO_PI; // nearest equivalent to the old value
  return Math.abs(th - current) < 1e-9 ? current : th;
}

/**
 * Re-establish member rules for members connected to `nodeIds` (all members when
 * omitted). `before` is the project before the geometry change.
 */
export function reconcileMembers(before: Project, after: Project, nodeIds?: Iterable<string>): Project {
  const touched = nodeIds ? new Set(nodeIds) : null;
  const nb = indexById(before.nodes), na = indexById(after.nodes), mb = indexById(before.members);
  let changed = false;
  const members = after.members.map(m => {
    if (touched && !touched.has(m.startNode) && !touched.has(m.endNode)) return m;
    const next = reconcileOne(m, mb.get(m.id) ?? m, nb, na, after.settings.mergeTolerance);
    if (next !== m) changed = true;
    return next;
  });
  return changed ? { ...after, members } : after;
}

function reconcileOne(m: Member, old: Member, nb: Map<string, ModelNode>, na: Map<string, ModelNode>, tol: number): Member {
  let a = na.get(m.startNode), b = na.get(m.endNode);
  if (!a || !b) return m; // dangling references are reported by validation
  let out: Member = m;
  // 1. column orientation
  if (m.type === 'column' && a.z > b.z + tol) {
    out = { ...out, startNode: m.endNode, endNode: m.startNode, offsets: { ...m.offsets, start: m.offsets.end, end: m.offsets.start } };
    [a, b] = [b, a];
  }
  // 2. story references
  if (out.type === 'column') {
    if (out.baseStoryId !== a.storyId || out.topStoryId !== b.storyId) out = { ...out, baseStoryId: a.storyId, topStoryId: b.storyId };
  } else if (a.storyId && a.storyId === b.storyId && out.storyId !== a.storyId) {
    out = { ...out, storyId: a.storyId };
  }
  // 3. offsets vs. new length — on the physical line (schema v4 level offsets, review C01)
  const L = norm(sub(pos(b), pos(a)));
  if (L <= tol) throw new Error(`${m.id}: ความยาวเป็นศูนย์หลังย้ายจุดต่อ`);
  const Lp = physicalLength(out, a, b);
  if (!(Lp > tol)) throw new Error(`${m.id}: level offset ทำให้ชิ้นส่วนจริงยาวเป็นศูนย์หลังย้ายจุดต่อ`);
  if (!Number.isFinite(Lp) || !physicalEndsFinite(out, a, b)) throw new Error(`${m.id}: พิกัดของชิ้นส่วนจริงเกินช่วงตัวเลขหลังย้ายจุดต่อ`);
  if (out.offsets.start + out.offsets.end >= Lp) throw new Error(`${m.id}: end offset รวม (${out.offsets.start + out.offsets.end} มม.) ยาวกว่าชิ้นส่วนใหม่ (${Lp.toFixed(1)} มม.)`);
  // 4. local-axis continuity
  const oa = nb.get(old.startNode), ob = nb.get(old.endNode);
  if (oa && ob && norm(sub(pos(ob), pos(oa))) > tol) {
    const oldZ = memberLocalAxes(pos(oa), pos(ob), old.rotation).z;
    const rot = rotationPreservingZ(pos(a), pos(b), oldZ, out.rotation);
    if (rot !== out.rotation) out = { ...out, rotation: rot };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Member integrity validator (Package 01.2, C01)
// ---------------------------------------------------------------------------

export class IntegrityError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.slice(0, 5).join('; ') + (problems.length > 5 ? ` (และอีก ${problems.length - 5} รายการ)` : ''));
    this.name = 'IntegrityError';
  }
}

/** Problems of member `m` that must never be committed (empty = OK). */
export function memberIntegrityProblems(p: Project, m: Member, nodes: Map<string, ModelNode>, storyIds: Set<string>, pairs: Map<string, string[]>): string[] {
  const out: string[] = [];
  const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
  if (!a || !b) return [`${m.id}: ไม่พบจุดต่อ ${!a ? m.startNode : m.endNode}`];
  const tol = p.settings.mergeTolerance;
  const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const Lp = physicalLength(m, a, b); // review C01: same rules as validate()
  if (!Number.isFinite(L)) out.push(`${m.id}: ความยาวเกินช่วงตัวเลข`);
  else if (L <= tol) out.push(`${m.id}: ความยาวเป็นศูนย์`);
  else if (!Number.isFinite(Lp) || !physicalEndsFinite(m, a, b)) out.push(`${m.id}: ความยาวหรือพิกัดของชิ้นส่วนจริง (หลัง level offset) เกินช่วงตัวเลข`);
  else if (Lp <= tol) out.push(`${m.id}: level offset ทำให้ชิ้นส่วนจริงยาวเป็นศูนย์`);
  const { start, end } = m.offsets;
  if (![start, end].every(v => typeof v === 'number' && Number.isFinite(v) && v >= 0)) out.push(`${m.id}: end offset ต้องเป็นตัวเลขที่ไม่ติดลบ`);
  else if (Number.isFinite(Lp) && start + end >= Lp) out.push(`${m.id}: end offset รวมยาวกว่าชิ้นส่วน`);
  if (Number.isFinite(L) && L > tol) {
    const ax = memberLocalAxes(pos(a), pos(b), m.rotation);
    if (![...ax.x, ...ax.y, ...ax.z].every(Number.isFinite)) out.push(`${m.id}: แกนท้องถิ่นคำนวณไม่ได้`);
  }
  const dup = pairs.get([m.startNode, m.endNode].sort().join('|')) ?? [];
  if (dup.length > 1) out.push(`${m.id}: ซ้ำกับ ${dup.filter(i => i !== m.id).join(', ')} (duplicate member)`);
  const refs = m.type === 'column' ? [m.baseStoryId, m.topStoryId] : [m.storyId];
  if (refs.some(s => s && !storyIds.has(s))) out.push(`${m.id}: อ้างถึงชั้นที่ไม่มี (story)`);
  const mismatch = m.type === 'column'
    ? (a.storyId !== null && m.baseStoryId !== a.storyId) || (b.storyId !== null && m.topStoryId !== b.storyId)
    : a.storyId !== null && a.storyId === b.storyId && m.storyId !== a.storyId;
  if (mismatch) out.push(`${m.id}: ระดับชั้นของชิ้นส่วนไม่ตรงกับจุดต่อ (story)`);
  return out;
}

/**
 * Throws IntegrityError if any of `ids` (all members when omitted) has a zero/non-finite
 * length, duplicates another member, invalid offsets, a non-finite local axis or
 * story references that do not exist / do not agree with its nodes.
 */
export function assertMemberIntegrity(p: Project, ids?: Iterable<string>): void {
  const want = ids ? new Set(ids) : null;
  const nodes = indexById(p.nodes);
  const storyIds = new Set(p.stories.map(s => s.id));
  const pairs = new Map<string, string[]>();
  for (const m of p.members) {
    const k = [m.startNode, m.endNode].sort().join('|');
    const l = pairs.get(k);
    if (l) l.push(m.id); else pairs.set(k, [m.id]);
  }
  const problems: string[] = [];
  for (const m of p.members) if (!want || want.has(m.id)) problems.push(...memberIntegrityProblems(p, m, nodes, storyIds, pairs));
  if (problems.length) throw new IntegrityError(problems);
}

/**
 * Members whose geometry differs between `before` and `after`: new members, members
 * whose nodes / offsets / rotation / story refs changed, and members attached to a node
 * that moved or changed story. Used by the store to gate every commit.
 */
export function geometryChangedMembers(before: Project, after: Project): string[] {
  if (before.members === after.members && before.nodes === after.nodes && before.stories === after.stories) return [];
  const mb = indexById(before.members), nb = indexById(before.nodes);
  const movedNodes = new Set<string>();
  if (before.nodes !== after.nodes) {
    for (const n of after.nodes) {
      const o = nb.get(n.id);
      if (o !== n && (!o || o.x !== n.x || o.y !== n.y || o.z !== n.z || o.storyId !== n.storyId)) movedNodes.add(n.id);
    }
  }
  const storiesChanged = before.stories !== after.stories;
  const out: string[] = [];
  for (const m of after.members) {
    const o = mb.get(m.id);
    if (o === m && !movedNodes.has(m.startNode) && !movedNodes.has(m.endNode) && !storiesChanged) continue;
    if (!o || o.startNode !== m.startNode || o.endNode !== m.endNode || o.offsets !== m.offsets || o.rotation !== m.rotation
      || (o as Record<string, unknown>).levelOffsets !== (m as Record<string, unknown>).levelOffsets || movedNodes.has(m.startNode) || movedNodes.has(m.endNode)
      || (o as Record<string, unknown>).storyId !== (m as Record<string, unknown>).storyId || (o as Record<string, unknown>).baseStoryId !== (m as Record<string, unknown>).baseStoryId
      || (o as Record<string, unknown>).topStoryId !== (m as Record<string, unknown>).topStoryId
      || (storiesChanged && m.type === 'column' ? [m.baseStoryId, m.topStoryId] : storiesChanged ? [(m as { storyId: string | null }).storyId] : []).some(s => s && !after.stories.some(q => q.id === s))) out.push(m.id);
  }
  return out;
}
