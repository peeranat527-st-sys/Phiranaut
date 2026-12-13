/**
 * Package 01.4 — modelling workflows studied from Revit Structure (not copied):
 *  - Structural Usage: Revit classifies framing as girder / joist / other from what supports it.
 *    Here it is DERIVED from topology; since schema v4 (Package 01.5) the user may store an
 *    override (Beam.usageOverride) which then wins over the derived value.
 *  - Select All Instances: select every member of the same type + section (project or story).
 *  - Paste Aligned to Selected Levels: copy members from their story to other stories.
 *  - Schedules: a member table with totals grouped by section.
 * Nothing here is an analysis or design result.
 */
import { copyMembers, memberLength, memberQuantityStatus, memberVolume, type CopyReport, type QuantityStatus } from './members';
import { indexById } from './project';
import { finiteRange } from '../coords/extent';
import { steelMass } from './mass';
import { ownerStory, sortedStories, storyAt } from './story';
import type { Beam, Member, ModelNode, Project, Story } from './schema';

// ------------------------------------------------------------------ structural usage
export type BeamUsage = 'girder' | 'secondary' | 'cantilever' | 'unsupported';

export const USAGE_LABEL: Record<BeamUsage, string> = {
  girder: 'Girder (คานหลัก)',
  secondary: 'Secondary (คานรอง)',
  cantilever: 'Cantilever (คานยื่น)',
  unsupported: 'Unsupported (ไม่มีจุดรองรับ)',
};

/** Cardinal (insertion) point names, schema v4. Left/right = local −y/+y, bottom/top = local −z/+z. */
export const CARDINAL_LABEL: Record<number, string> = {
  1: 'Bottom left', 2: 'Bottom center', 3: 'Bottom right',
  4: 'Middle left', 5: 'Middle center', 6: 'Middle right',
  7: 'Top left', 8: 'Top center (หลังคานเสมอระดับ)', 9: 'Top right',
  10: 'Centroid', 11: 'Shear center (Pending สำหรับ Channel/Angle)',
};

/** Two beams whose directions are within ~5° are treated as one continuous line. */
const COLLINEAR_COS = Math.cos((5 * Math.PI) / 180);

type EndSupport = 'primary' | 'beam' | 'none';

/** Topology context shared by every classification of one project. */
export function usageContext(p: Project) {
  const nodes = indexById(p.nodes);
  const byNode = new Map<string, Member[]>();
  for (const m of p.members) for (const id of [m.startNode, m.endNode]) {
    const l = byNode.get(id);
    if (l) l.push(m); else byNode.set(id, [m]);
  }
  const dir = (m: Member, from: string): [number, number, number] | null => {
    const a = nodes.get(from), b = nodes.get(m.startNode === from ? m.endNode : m.startNode);
    if (!a || !b) return null;
    const v: [number, number, number] = [b.x - a.x, b.y - a.y, b.z - a.z];
    const L = Math.hypot(...v);
    return L > 0 ? [v[0] / L, v[1] / L, v[2] / L] : null;
  };
  // review M04: a restraint is a primary support only when it references an existing boundary
  // condition that fixes vertical translation (dof[2] = Uz). Anything else is not a support.
  const verticalBC = new Set(p.future.boundaryConditions.filter(bc => bc.dof[2]).map(bc => bc.id));
  const primaryNode = (id: string) => {
    const n = nodes.get(id);
    return !!n && ((n.restraintId !== null && verticalBC.has(n.restraintId)) || (byNode.get(id) ?? []).some(m => m.type === 'column'));
  };
  // review M04: beams that reach a primary support through other beams. A beam is only "carried"
  // by beams that are themselves grounded, so a ring of beams with no column/restraint is
  // unsupported instead of secondary.
  // re-review M04: the path to the support must not run back through the beam being classified,
  // so the grounded set is computed WITHOUT that beam (cached per beam)
  const primaryBeams = p.members.filter(m => m.type === 'beam' && (primaryNode(m.startNode) || primaryNode(m.endNode)));
  const groundedCache = new Map<string, Set<string>>();
  const groundedWithout = (excl: string): Set<string> => {
    const hit = groundedCache.get(excl);
    if (hit) return hit;
    const g = new Set<string>();
    const queue = primaryBeams.filter(m => m.id !== excl);
    for (const m of queue) g.add(m.id);
    while (queue.length) {
      const m = queue.pop()!;
      for (const id of [m.startNode, m.endNode]) for (const o of byNode.get(id) ?? []) {
        if (o.type === 'beam' && o.id !== excl && !g.has(o.id)) { g.add(o.id); queue.push(o); }
      }
    }
    groundedCache.set(excl, g);
    return g;
  };
  /**
   * What supports `beam` at `nodeId`? A column or a vertical restraint = primary. A collinear beam only
   * continues the same line (a split girder), so it is followed to the next node first; a beam
   * crossing at a node where the line continues is carried BY this line, not a support of it.
   * A crossing beam counts as the support only where the line stops (or runs out unsupported),
   * and only when that beam is itself grounded (connected to a primary support).
   */
  const support = (beam: Member, nodeId: string): EndSupport => {
    const seen = new Set<string>([beam.id]);
    let grounded: Set<string> | null = null; // computed only when a crossing beam is met (performance)
    const isGrounded = (id: string) => (grounded ??= groundedWithout(beam.id)).has(id);
    let cur = beam, at = nodeId, fallback: EndSupport = 'none';
    for (;;) {
      const n: ModelNode | undefined = nodes.get(at);
      if (!n) return fallback;
      const others = (byNode.get(at) ?? []).filter(m => !seen.has(m.id));
      if (primaryNode(at)) return 'primary';
      const back = dir(cur, at); // from the node back along the current beam
      let next: Member | null = null, crossing = false;
      for (const o of others) {
        const d = dir(o, at);
        if (!back || !d) continue;
        // continuing straight on means pointing the opposite way to `back`
        if (-(back[0] * d[0] + back[1] * d[1] + back[2] * d[2]) >= COLLINEAR_COS) next = o; else if (isGrounded(o.id)) crossing = true;
      }
      if (crossing) fallback = 'beam';
      if (!next) return fallback;
      seen.add(next.id);
      at = next.startNode === at ? next.endNode : next.startNode;
      cur = next;
    }
  };
  return { support };
}

/** Structural usage shown to the user: the stored override when there is one, otherwise derived. */
export function beamUsage(p: Project, beam: Beam, ctx = usageContext(p)): BeamUsage {
  return beam.usageOverride ?? derivedBeamUsage(p, beam, ctx);
}

/** Usage derived from model topology only (ignores usageOverride). */
export function derivedBeamUsage(p: Project, beam: Beam, ctx = usageContext(p)): BeamUsage {
  const a = ctx.support(beam, beam.startNode), b = ctx.support(beam, beam.endNode);
  if (a === 'none' && b === 'none') return 'unsupported';
  if (a === 'none' || b === 'none') return 'cantilever';
  return a === 'primary' && b === 'primary' ? 'girder' : 'secondary';
}

// ------------------------------------------------------------------ select all instances
export type SimilarScope = 'project' | 'story';

const memberStory = (m: Member) => (m.type === 'beam' ? m.storyId : m.baseStoryId);

/** Every member with the same type and section as one of `ids` (optionally on the same story). */
export function selectSimilar(p: Project, ids: readonly string[], scope: SimilarScope = 'project'): string[] {
  const want = new Set(ids);
  const keys = new Set(p.members.filter(m => want.has(m.id)).map(m => `${m.type}|${m.sectionId}` + (scope === 'story' ? `|${memberStory(m)}` : '')));
  return p.members.filter(m => keys.has(`${m.type}|${m.sectionId}` + (scope === 'story' ? `|${memberStory(m)}` : ''))).map(m => m.id);
}

// ------------------------------------------------------------------ copy to stories
export interface CopyToStoriesReport {
  /** story the selection was measured from */
  fromStoryId: string;
  perStory: { storyId: string; created: string[]; skippedDuplicates: string[] }[];
  /** target stories that were not used, with the reason */
  refused: { storyId: string; reason: string }[];
}

/**
 * Copy members aligned to other stories (Revit "Paste Aligned to Selected Levels",
 * ETABS "Replicate → Story"). The reference story is the highest story at or below the
 * lowest node of the selection, so a selection whose nodes are not on a story level
 * (pile tips, sloped roof members — Package 01.5) can be copied too: every node moves by
 * the same story-to-story distance and keeps its height above its story.
 * A target is refused only when a node that IS on a story level would land where there is
 * no story (e.g. a column copied above the roof). Every other target is copied with
 * copyMembers (snap to existing nodes, duplicates skipped and reported).
 */
/** Source story of a selection (throws when no story is at or below its lowest node). */
export function copyReference(p: Project, ids: readonly string[], fromStoryId?: string): { from: Story; used: ModelNode[] } {
  const want = new Set(ids);
  const src = p.members.filter(m => want.has(m.id));
  if (!src.length) throw new Error('ไม่ได้เลือกชิ้นส่วน');
  const nodes = indexById(p.nodes);
  const used = [...new Set(src.flatMap(m => [m.startNode, m.endNode]))].map(id => nodes.get(id)).filter((n): n is ModelNode => !!n);
  if (!used.length) throw new Error('ไม่พบจุดต่อของชิ้นส่วนที่เลือก');
  const zmin = finiteRange(used.map(n => n.z))?.[0] ?? NaN; // review M-03: no spread of large arrays
  // review M03: the user may name the reference story; otherwise the owner story of the selection
  // (highest story at/below its lowest node, or the lowest story when it is below every story)
  const from = fromStoryId !== undefined ? p.stories.find(s => s.id === fromStoryId) ?? null : ownerStory(p, zmin);
  if (!from) throw new Error(fromStoryId !== undefined ? `ไม่พบชั้นอ้างอิง ${fromStoryId}` : 'โครงการยังไม่มีระดับชั้น จึงคัดลอกตามชั้นไม่ได้');
  return { from, used };
}

export function copyToStories(p: Project, ids: readonly string[], targetStoryIds: readonly string[], fromStoryId?: string): { project: Project; ids: string[]; report: CopyToStoriesReport } {
  const { from, used } = copyReference(p, ids, fromStoryId);
  if (!targetStoryIds.length) throw new Error('ไม่ได้เลือกชั้นปลายทาง');
  const report: CopyToStoriesReport = { fromStoryId: from.id, perStory: [], refused: [] };
  const order = sortedStories(p).map(s => s.id);
  const targets = [...new Set(targetStoryIds)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  let q = p;
  const out: string[] = [];
  for (const sid of targets) {
    const st = p.stories.find(s => s.id === sid);
    if (!st) { report.refused.push({ storyId: sid, reason: 'ไม่พบระดับชั้น' }); continue; }
    if (sid === from.id) { report.refused.push({ storyId: sid, reason: 'เป็นชั้นต้นทาง' }); continue; }
    const dz = st.elevation - from.elevation;
    const off = used.find(n => storyAt(p, n.z) && !storyAt(p, n.z + dz));
    if (off) { report.refused.push({ storyId: sid, reason: `จุดต่อ ${off.id} จะไปอยู่ที่ระดับที่ไม่มีชั้น` }); continue; }
    const r: { project: Project; ids: string[]; report: CopyReport } = copyMembers(q, ids, [0, 0, dz], false);
    q = r.project;
    out.push(...r.ids);
    report.perStory.push({ storyId: sid, created: r.ids, skippedDuplicates: r.report.skippedDuplicates });
  }
  return { project: q, ids: out, report };
}

// ------------------------------------------------------------------ schedule
export interface ScheduleRow {
  id: string;
  type: Member['type'];
  usage: BeamUsage | 'column';
  /** schema v4: true when the usage is the user's override, not derived */
  usageOverridden: boolean;
  story: string;
  sectionId: string;
  section: string;
  /** mm */
  length: number;
  /** mm³; NaN unless status is 'ok' */
  volume: number;
  /** kg for steel members (volume × density, Package 01.8a); NaN for other materials or when not 'ok' */
  weight: number;
  /** review M01: 'invalid' = geometry validation rejects (no number is shown), 'pending' = section props pending */
  status: QuantityStatus;
}

export interface ScheduleGroup {
  type: Member['type'];
  sectionId: string;
  section: string;
  count: number;
  length: number;
  /** NaN when any member of the group is not 'ok' */
  volume: number;
  /** kg; sum over the steel members of the group (0 when none) */
  weight: number;
  /** worst status in the group: invalid > pending > ok */
  status: QuantityStatus;
}

export function memberSchedule(p: Project): { rows: ScheduleRow[]; groups: ScheduleGroup[] } {
  const nodes = indexById(p.nodes);
  const ctx = usageContext(p);
  const storyName = (id: string | null) => p.stories.find(s => s.id === id)?.name ?? '—';
  const secName = (id: string) => p.sections.find(s => s.id === id)?.name ?? `${id} (ไม่พบ)`;
  const mats = indexById(p.materials);
  const rows: ScheduleRow[] = p.members.map(m => ({
    id: m.id,
    type: m.type,
    usage: m.type === 'beam' ? beamUsage(p, m, ctx) : 'column',
    usageOverridden: m.type === 'beam' && m.usageOverride !== null,
    story: m.type === 'beam' ? storyName(m.storyId) : `${storyName(m.baseStoryId)} → ${storyName(m.topStoryId)}`,
    sectionId: m.sectionId,
    section: secName(m.sectionId),
    length: memberLength(p, m, nodes),
    volume: memberVolume(p, m, nodes),
    // kg (mass); NaN when not steel or when the mass is not representable (review M-01)
    weight: (() => { const mat = mats.get(m.materialId); return mat?.kind === 'steel' ? steelMass(memberVolume(p, m, nodes), mat.density) : NaN; })(),
    status: memberQuantityStatus(p, m, nodes),
  }));
  rows.sort((a, b) => (a.type === b.type ? a.id.localeCompare(b.id, undefined, { numeric: true }) : a.type === 'column' ? -1 : 1));
  const map = new Map<string, ScheduleGroup>();
  const byId = indexById(p.members);
  for (const r of rows) {
    const k = `${r.type}|${r.sectionId}`;
    const g = map.get(k) ?? { type: r.type, sectionId: r.sectionId, section: r.section, count: 0, length: 0, volume: 0, weight: 0, status: 'ok' as QuantityStatus };
    g.count++; g.length += r.length; g.volume += r.volume; // NaN propagates
    const isSteel = mats.get(byId.get(r.id)?.materialId ?? '')?.kind === 'steel';
    if (isSteel) g.weight += r.weight;
    if (r.status === 'invalid' || (r.status === 'pending' && g.status === 'ok')) g.status = r.status;
    map.set(k, g);
  }
  return { rows, groups: [...map.values()] };
}

/** CSV text (RFC 4180 quoting). Values are already formatted by the caller. */
export function toCsv(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  const q = (v: string | number) => { const s = String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [header, ...rows].map(r => r.map(q).join(',')).join('\r\n');
}
