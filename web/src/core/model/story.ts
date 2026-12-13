/** Story level system. */
import { reconcileMembers } from './integrity';
import { nextIds } from './project';
import type { Project, Story } from './schema';
import { gridRangesAfterStoryDelete } from './grid';
import { fromCanonical } from '../units/units';

/**
 * Founder decision D-14: a story level label follows the drawing convention — metres, 2 decimals, an
 * explicit sign and the unit, whatever the display units are: "±0.00 m", "+3.20 m", "-1.50 m".
 * The sign follows the ROUNDED value, so −4 mm reads "±0.00 m" (never "-0.00 m"). The stored
 * elevation (mm) is never changed. A value that cannot be represented in m reads "—".
 *
 * Rounding policy (review observation 8.2): to the nearest 0.01 m, halves AWAY FROM ZERO
 * (5 mm → +0.01 m, -5 mm → -0.01 m, 1005 mm → +1.01 m). Number.toFixed() is not used: it rounds the
 * binary value of mm/1000, so 15 mm gave 0.01 but 25 mm gave 0.03. The value is converted to cm
 * through units.ts (exact for whole mm), rounded once, and written with integer digits only.
 */
export function formatStoryLevel(elevationMm: number): string {
  let cm: number;
  try { cm = fromCanonical('length', elevationMm, 'cm'); } catch { return '—'; }
  const hundredths = Math.round(Math.abs(cm)); // Math.round on a non-negative value = half away from zero
  if (!Number.isSafeInteger(hundredths)) return '—';
  if (hundredths === 0) return '±0.00 m';
  const whole = Math.floor(hundredths / 100), frac = hundredths % 100;
  return `${cm > 0 ? '+' : '-'}${whole}.${String(frac).padStart(2, '0')} m`;
}

export function sortedStories(p: Project): Story[] {
  return [...p.stories].sort((a, b) => a.elevation - b.elevation);
}

/** Height of a story = distance to the next story above (null for the top story). */
export function storyHeight(p: Project, storyId: string): number | null {
  const s = sortedStories(p);
  const i = s.findIndex(q => q.id === storyId);
  if (i < 0 || i === s.length - 1) return null;
  return s[i + 1].elevation - s[i].elevation;
}

export function storyBelow(p: Project, storyId: string): Story | null {
  const s = sortedStories(p);
  const i = s.findIndex(q => q.id === storyId);
  return i > 0 ? s[i - 1] : null;
}

export function storyAt(p: Project, z: number): Story | null {
  return p.stories.find(s => Math.abs(s.elevation - z) < p.settings.mergeTolerance) ?? null;
}

/**
 * Story that OWNS a point or member whose lowest point is at `zmin` (Package 01.5 review M03):
 * the highest story at or below zmin (within the merge tolerance); below the lowest story
 * (pile tips, footings) it is the lowest story. Used by Copy to Stories as the reference story
 * and by the Active Story view filter for members that are not on a story level.
 * Null only when the project has no stories.
 */
export function ownerStory(p: Project, zmin: number): Story | null {
  const s = sortedStories(p);
  const tol = p.settings.mergeTolerance;
  return [...s].reverse().find(q => q.elevation <= zmin + tol) ?? s[0] ?? null;
}

function checkUnique(p: Project, name: string, elevation: number, exceptId?: string) {
  if (!name.trim()) throw new Error('ชื่อชั้นต้องไม่ว่าง');
  if (!Number.isFinite(elevation)) throw new Error('ระดับชั้นไม่ถูกต้อง');
  for (const s of p.stories) {
    if (s.id === exceptId) continue;
    if (s.name === name) throw new Error(`ชื่อชั้น "${name}" ซ้ำ`);
    if (Math.abs(s.elevation - elevation) < p.settings.mergeTolerance) throw new Error(`ระดับ ${elevation} มม. ซ้ำกับชั้น "${s.name}"`);
  }
}

export function addStory(p: Project, name: string, elevation: number, description = ''): Project {
  checkUnique(p, name, elevation);
  const [id] = nextIds('ST', p.stories.map(s => s.id), 1, 2);
  return { ...p, stories: [...p.stories, { id, name: name.trim(), elevation, visible: true, description }] };
}

export interface StoryImpact {
  nodeIds: string[];
  memberIds: string[];
  /** Package 01.7: slabs placed on the story */
  slabIds: string[];
}

export function storyImpact(p: Project, storyId: string): StoryImpact {
  const nodeIds = p.nodes.filter(n => n.storyId === storyId).map(n => n.id);
  const ns = new Set(nodeIds);
  const memberIds = p.members
    .filter(m => ns.has(m.startNode) || ns.has(m.endNode) || (m.type === 'beam' ? m.storyId === storyId : m.baseStoryId === storyId || m.topStoryId === storyId))
    .map(m => m.id);
  return { nodeIds, memberIds, slabIds: p.slabs.filter(s => s.storyId === storyId).map(s => s.id) };
}

/**
 * Edit a story. Changing elevation when nodes reference the story requires
 * `moveObjects`: true = nodes move with the level, false = refuse.
 */
export function updateStory(p: Project, storyId: string, patch: Partial<Pick<Story, 'name' | 'elevation' | 'description' | 'visible'>>, moveObjects = false): Project {
  const s = p.stories.find(q => q.id === storyId);
  if (!s) throw new Error(`ไม่พบชั้น ${storyId}`);
  const next = { ...s, ...patch, name: (patch.name ?? s.name).trim() };
  checkUnique(p, next.name, next.elevation, storyId);
  let nodes = p.nodes;
  let moved: string[] = [];
  if (next.elevation !== s.elevation) {
    const imp = storyImpact(p, storyId);
    if (imp.nodeIds.length && !moveObjects) throw new Error(`ชั้น "${s.name}" มีจุดต่อ ${imp.nodeIds.length} จุด — ต้องยืนยันการย้ายองค์อาคาร`);
    moved = imp.nodeIds;
    const ms = new Set(moved);
    const tol = p.settings.mergeTolerance;
    const clash = p.nodes.find(o => !ms.has(o.id) && Math.abs(o.z - next.elevation) <= tol && p.nodes.some(n => ms.has(n.id) && Math.hypot(n.x - o.x, n.y - o.y) <= tol));
    if (clash) throw new Error(`ระดับใหม่ทำให้จุดต่อซ้อนกับ ${clash.id}`);
    nodes = p.nodes.map(n => (ms.has(n.id) ? { ...n, z: next.elevation } : n));
  }
  const after = { ...p, nodes, stories: p.stories.map(q => (q.id === storyId ? next : q)) };
  return moved.length ? reconcileMembers(p, after, moved) : after;
}

/** Delete a story. With objects present, `cascade` deletes its nodes and connected members. */
export function deleteStory(p: Project, storyId: string, cascade = false): Project {
  const imp = storyImpact(p, storyId);
  if ((imp.nodeIds.length || imp.memberIds.length || imp.slabIds.length) && !cascade) {
    throw new Error(`ชั้นนี้มีจุดต่อ ${imp.nodeIds.length} จุด, ชิ้นส่วน ${imp.memberIds.length} ชิ้น และพื้น ${imp.slabIds.length} แผ่น`);
  }
  const ns = new Set(imp.nodeIds), ms = new Set(imp.memberIds), ss = new Set(imp.slabIds);
  // v9: grid ranges that end on this story shrink to the stories left inside the range (or become null)
  const g = gridRangesAfterStoryDelete(p, storyId).project;
  return {
    ...p,
    grids: g.grids,
    stories: p.stories.filter(s => s.id !== storyId),
    nodes: p.nodes.filter(n => !ns.has(n.id)),
    members: p.members.filter(m => !ms.has(m.id)),
    slabs: p.slabs.filter(s => !ss.has(s.id)),
    view: p.view.activeStoryId === storyId ? { ...p.view, activeStoryId: null } : p.view,
  };
}

/**
 * Duplicate a story: new level at `elevation` with copies of the source story's
 * nodes, beams and slabs (with their openings, new ids). Columns are not copied (they span between stories).
 */
export function duplicateStory(p: Project, storyId: string, name: string, elevation: number): Project {
  const src = p.stories.find(s => s.id === storyId);
  if (!src) throw new Error(`ไม่พบชั้น ${storyId}`);
  let q = addStory(p, name, elevation, src.description);
  const newStory = q.stories[q.stories.length - 1];
  const srcNodes = p.nodes.filter(n => n.storyId === storyId);
  const nIds = nextIds('N', q.nodes.map(n => n.id), srcNodes.length);
  const map = new Map<string, string>();
  const nodes = srcNodes.map((n, i) => { map.set(n.id, nIds[i]); return { ...n, id: nIds[i], z: elevation, storyId: newStory.id, restraintId: null, metadata: { ...n.metadata } }; });
  const beams = p.members.filter(m => m.type === 'beam' && map.has(m.startNode) && map.has(m.endNode));
  const bIds = nextIds('B', q.members.map(m => m.id), beams.length);
  const copies = beams.map((m, i) => ({ ...m, id: bIds[i], startNode: map.get(m.startNode)!, endNode: map.get(m.endNode)!, storyId: newStory.id }));
  const srcSlabs = p.slabs.filter(s => s.storyId === storyId);
  const sIds = nextIds('SL', q.slabs.map(s => s.id), srcSlabs.length);
  const oIds = nextIds('OP', q.slabs.flatMap(s => s.openings.map(o => o.id)), srcSlabs.reduce((a, s) => a + s.openings.length, 0));
  let k = 0;
  const slabs = srcSlabs.map((s, i) => ({ ...structuredClone(s), id: sIds[i], storyId: newStory.id, openings: s.openings.map(o => ({ ...structuredClone(o), id: oIds[k++] })) }));
  q = { ...q, nodes: [...q.nodes, ...nodes], members: [...q.members, ...copies], slabs: [...q.slabs, ...slabs] };
  return q;
}

/** Build stories from elevations (mm) with names. Project must have no stories referenced. */
export function setStories(p: Project, levels: readonly { name: string; elevation: number }[]): Project {
  if (p.nodes.some(n => n.storyId)) throw new Error('มีจุดต่ออ้างอิงระดับชั้นอยู่แล้ว');
  let q: Project = { ...p, stories: [] };
  for (const l of levels) q = addStory(q, l.name, l.elevation);
  return q;
}
