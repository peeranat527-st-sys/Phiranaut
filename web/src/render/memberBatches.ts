/**
 * Draw-call batching for members (Package 01.2, m02) — pure, no three.js.
 *
 * Members in the normal state are drawn with ONE InstancedMesh per geometry kind
 * (box / cylinder), so a model needs a fixed number of draw calls instead of one per
 * member. Selected and hovered members are few and are drawn individually on top
 * (they need their own colour and edges).
 */
export interface BatchItem { id: string; round: boolean; state: 'normal' | 'selected' | 'hovered' | string }
export interface MemberBatch { kind: 'box' | 'cylinder'; instanced: boolean; ids: string[] }

export function buildMemberBatches(items: readonly BatchItem[]): MemberBatch[] {
  const box: string[] = [], cyl: string[] = [], single: BatchItem[] = [];
  for (const it of items) {
    if (it.state !== 'normal') single.push(it);
    else (it.round ? cyl : box).push(it.id);
  }
  const out: MemberBatch[] = [];
  if (box.length) out.push({ kind: 'box', instanced: true, ids: box });
  if (cyl.length) out.push({ kind: 'cylinder', instanced: true, ids: cyl });
  const sb = single.filter(s => !s.round).map(s => s.id), sc = single.filter(s => s.round).map(s => s.id);
  if (sb.length) out.push({ kind: 'box', instanced: false, ids: sb });
  if (sc.length) out.push({ kind: 'cylinder', instanced: false, ids: sc });
  return out;
}
