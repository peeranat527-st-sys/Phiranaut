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
    out = { ...out, startNode: m.endNode, endNode: m.startNode, offsets: { start: m.offsets.end, end: m.offsets.start } };
    [a, b] = [b, a];
  }
  // 2. story references
  if (out.type === 'column') {
    if (out.baseStoryId !== a.storyId || out.topStoryId !== b.storyId) out = { ...out, baseStoryId: a.storyId, topStoryId: b.storyId };
  } else if (a.storyId && a.storyId === b.storyId && out.storyId !== a.storyId) {
    out = { ...out, storyId: a.storyId };
  }
  // 3. offsets vs. new length
  const L = norm(sub(pos(b), pos(a)));
  if (L <= tol) throw new Error(`${m.id}: ความยาวเป็นศูนย์หลังย้ายจุดต่อ`);
  if (out.offsets.start + out.offsets.end >= L) throw new Error(`${m.id}: end offset รวม (${out.offsets.start + out.offsets.end} มม.) ยาวกว่าชิ้นส่วนใหม่ (${L.toFixed(1)} มม.)`);
  // 4. local-axis continuity
  const oa = nb.get(old.startNode), ob = nb.get(old.endNode);
  if (oa && ob && norm(sub(pos(ob), pos(oa))) > tol) {
    const oldZ = memberLocalAxes(pos(oa), pos(ob), old.rotation).z;
    const rot = rotationPreservingZ(pos(a), pos(b), oldZ, out.rotation);
    if (rot !== out.rotation) out = { ...out, rotation: rot };
  }
  return out;
}
