/** Grid system: pure functions on Project (immutable updates). */
import { reconcileMembers } from './integrity';
import { nextIds } from './project';
import type { GridLine, GridStoryRange, Project, Story } from './schema';

export type GridAxis = 'x' | 'y';

/** Default labels: X lines A, B, C … (skip I, O); Y lines 1, 2, 3 … */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export function defaultGridLabel(axis: GridAxis, index: number): string {
  if (axis === 'y') return String(index + 1);
  let s = '', n = index;
  do { s = LETTERS[n % LETTERS.length] + s; n = Math.floor(n / LETTERS.length) - 1; } while (n >= 0);
  return s;
}

/** Coordinates from spacing list (mm), starting at `origin`. */
export function coordsFromSpacings(spacings: readonly number[], origin = 0): number[] {
  const out = [origin];
  for (const s of spacings) {
    if (!(s > 0)) throw new Error('ระยะห่างกริดต้องมากกว่า 0');
    out.push(out[out.length - 1] + s);
  }
  return out;
}

export function uniformCoords(count: number, spacing: number, origin = 0): number[] {
  if (count < 1) throw new Error('จำนวนเส้นกริดต้องอย่างน้อย 1');
  return coordsFromSpacings(Array(count - 1).fill(spacing), origin);
}

/** Replace all lines of one axis from coordinates (+ optional labels). Only for empty / unreferenced grids. */
export function buildGridLines(p: Project, axis: GridAxis, coords: readonly number[], labels?: readonly string[]): GridLine[] {
  const sorted = [...coords].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] < p.settings.mergeTolerance) throw new Error('มีเส้นกริดซ้ำตำแหน่งกัน');
  const taken = [...p.grids.x, ...p.grids.y].map(g => g.id);
  const ids = nextIds(axis === 'x' ? 'GX' : 'GY', taken, sorted.length, 2);
  return sorted.map((c, i) => ({ id: ids[i], label: labels?.[i] ?? defaultGridLabel(axis, i), coord: c, storyRange: null }));
}

export function setGrid(p: Project, axis: GridAxis, coords: readonly number[], labels?: readonly string[]): Project {
  const refs = p.nodes.filter(n => n.grid[axis] !== null).length;
  if (refs) throw new Error(`มีจุดต่อ ${refs} จุดอ้างอิงกริดแกน ${axis.toUpperCase()} อยู่ — แก้ไขทีละเส้นแทน`);
  return { ...p, grids: { ...p.grids, [axis]: buildGridLines(p, axis, coords, labels) } };
}

export function sortedGrid(p: Project, axis: GridAxis): GridLine[] {
  return [...p.grids[axis]].sort((a, b) => a.coord - b.coord);
}

export function addGridLine(p: Project, axis: GridAxis, coord: number, label?: string, storyRange: GridStoryRange | null = null): Project {
  if (!Number.isFinite(coord)) throw new Error('พิกัดกริดต้องเป็นตัวเลข');
  checkStoryRange(p, storyRange);
  const lines = p.grids[axis];
  if (lines.some(g => Math.abs(g.coord - coord) < p.settings.mergeTolerance)) throw new Error('มีเส้นกริดที่ตำแหน่งนี้อยู่แล้ว');
  const lab = (label ?? '').trim() || nextFreeLabel(p, axis);
  if (lines.some(g => g.label === lab)) throw new Error(`ชื่อกริด "${lab}" ซ้ำ`);
  const [id] = nextIds(axis === 'x' ? 'GX' : 'GY', [...p.grids.x, ...p.grids.y].map(g => g.id), 1, 2);
  return { ...p, grids: { ...p.grids, [axis]: [...lines, { id, label: lab, coord, storyRange }] } };
}

/** Last line added by addGridLine (the new line's id). */
export function lastGridLine(p: Project, axis: GridAxis): GridLine {
  return p.grids[axis][p.grids[axis].length - 1];
}

export function nextFreeLabel(p: Project, axis: GridAxis): string {
  const used = new Set(p.grids[axis].map(g => g.label));
  for (let i = 0; ; i++) { const l = defaultGridLabel(axis, i); if (!used.has(l)) return l; }
}

export interface GridImpact {
  nodeIds: string[];
  memberIds: string[];
}

/** Nodes (and their members) that reference a grid line. */
export function gridImpact(p: Project, gridId: string): GridImpact {
  const nodeIds = p.nodes.filter(n => n.grid.x === gridId || n.grid.y === gridId).map(n => n.id);
  const ns = new Set(nodeIds);
  const memberIds = p.members.filter(m => ns.has(m.startNode) || ns.has(m.endNode)).map(m => m.id);
  return { nodeIds, memberIds };
}

export type GridEditMode = 'move-objects' | 'detach-objects';

/**
 * Edit a grid line's coordinate and/or label.
 * If referencing nodes exist the caller MUST choose a mode after showing gridImpact():
 *   move-objects   — referencing nodes move with the line
 *   detach-objects — nodes stay where they are and lose the grid reference
 */
export function updateGridLine(
  p: Project,
  gridId: string,
  patch: { coord?: number; label?: string },
  mode?: GridEditMode,
): Project {
  const axis: GridAxis | null = p.grids.x.some(g => g.id === gridId) ? 'x' : p.grids.y.some(g => g.id === gridId) ? 'y' : null;
  if (!axis) throw new Error(`ไม่พบกริด ${gridId}`);
  const line = p.grids[axis].find(g => g.id === gridId)!;
  const label = patch.label !== undefined ? patch.label.trim() : line.label;
  if (!label) throw new Error('ชื่อกริดต้องไม่ว่าง');
  if (p.grids[axis].some(g => g.id !== gridId && g.label === label)) throw new Error(`ชื่อกริด "${label}" ซ้ำ`);
  const coord = patch.coord ?? line.coord;
  if (p.grids[axis].some(g => g.id !== gridId && Math.abs(g.coord - coord) < p.settings.mergeTolerance)) throw new Error('มีเส้นกริดอื่นที่ตำแหน่งนี้อยู่แล้ว');
  if (typeof coord !== 'number' || !Number.isFinite(coord)) throw new Error('พิกัดกริดต้องเป็นตัวเลข');
  let nodes = p.nodes;
  let moved: string[] = [];
  if (coord !== line.coord) {
    const impact = gridImpact(p, gridId);
    if (impact.nodeIds.length) {
      if (!mode) throw new Error(`กริด ${line.label} มีจุดต่ออ้างอิง ${impact.nodeIds.length} จุด — ต้องเลือกว่าจะย้ายองค์อาคารตามหรือไม่`);
      if (mode === 'move-objects') moved = impact.nodeIds;
      nodes = p.nodes.map(n => {
        if (n.grid[axis] !== gridId) return n;
        return mode === 'move-objects' ? { ...n, [axis]: coord } : { ...n, grid: { ...n.grid, [axis]: null } };
      });
      if (moved.length) {
        const ms = new Set(moved), tol = p.settings.mergeTolerance;
        for (const n of nodes) if (ms.has(n.id)) {
          const o = nodes.find(q => !ms.has(q.id) && Math.hypot(q.x - n.x, q.y - n.y, q.z - n.z) <= tol);
          if (o) throw new Error(`การย้ายกริดทำให้จุดต่อ ${n.id} ซ้อนกับ ${o.id}`);
        }
      }
    }
  }
  const lines = p.grids[axis].map(g => (g.id === gridId ? { ...g, coord, label } : g));
  const after = { ...p, nodes, grids: { ...p.grids, [axis]: lines } };
  return moved.length ? reconcileMembers(p, after, moved) : after;
}

/** Delete a grid line. Referencing nodes keep their position; grid ref is removed when `detach` is true. */
export function deleteGridLine(p: Project, gridId: string, detach = false): Project {
  const impact = gridImpact(p, gridId);
  if (impact.nodeIds.length && !detach) throw new Error(`กริดนี้มีจุดต่ออ้างอิง ${impact.nodeIds.length} จุด`);
  const nodes = impact.nodeIds.length
    ? p.nodes.map(n => (n.grid.x === gridId || n.grid.y === gridId ? { ...n, grid: { ...n.grid, x: n.grid.x === gridId ? null : n.grid.x, y: n.grid.y === gridId ? null : n.grid.y } } : n))
    : p.nodes;
  return { ...p, nodes, grids: { ...p.grids, x: p.grids.x.filter(g => g.id !== gridId), y: p.grids.y.filter(g => g.id !== gridId) } };
}

/** All grid intersections (x line × y line); with `storyId`, only lines that apply to that story (v9). */
export function gridIntersections(p: Project, storyId: string | null = null): { gx: GridLine; gy: GridLine; x: number; y: number }[] {
  const out = [];
  for (const gx of gridsOnStory(p, 'x', storyId)) for (const gy of gridsOnStory(p, 'y', storyId)) out.push({ gx, gy, x: gx.coord, y: gy.coord });
  return out;
}

/** Nearest intersection to (x,y) within `radius` mm (only lines that apply to `storyId`, when given). */
export function snapToGrid(p: Project, x: number, y: number, radius: number, storyId: string | null = null) {
  let best: ReturnType<typeof gridIntersections>[number] | null = null, bd = radius;
  for (const it of gridIntersections(p, storyId)) {
    const d = Math.hypot(it.x - x, it.y - y);
    if (d <= bd) { bd = d; best = it; }
  }
  return best;
}

export function findGridByLabel(p: Project, axis: GridAxis, label: string): GridLine | undefined {
  return p.grids[axis].find(g => g.label.toUpperCase() === label.toUpperCase());
}

// ---------------------------------------------------------------- v9: story range of a grid line (Package 01.10)

function storyById(p: Project, id: string): Story | undefined { return p.stories.find(s => s.id === id); }

function checkStoryRange(p: Project, r: GridStoryRange | null) {
  if (!r) return;
  if (!storyById(p, r.from)) throw new Error(`ไม่พบชั้น ${r.from}`);
  if (!storyById(p, r.to)) throw new Error(`ไม่พบชั้น ${r.to}`);
}

/** Elevation limits [low, high] (mm) of a line's story range; null = every story (or a range with a missing story). */
export function gridRangeLimits(p: Project, g: GridLine): [number, number] | null {
  if (!g.storyRange) return null;
  const a = storyById(p, g.storyRange.from), b = storyById(p, g.storyRange.to);
  if (!a || !b) return null; // INVALID_GRID_STORY_RANGE (validation): treated as every story, never hides a line silently
  return a.elevation <= b.elevation ? [a.elevation, b.elevation] : [b.elevation, a.elevation];
}

/** Does the grid line apply at elevation z (mm)? Range ends are inclusive (merge tolerance). */
export function gridAppliesAtZ(p: Project, g: GridLine, z: number): boolean {
  const lim = gridRangeLimits(p, g);
  if (!lim) return true;
  const t = p.settings.mergeTolerance;
  return z >= lim[0] - t && z <= lim[1] + t;
}

/** Does the grid line apply to the story? A null story (node off the story levels) sees every line. */
export function gridAppliesTo(p: Project, g: GridLine, storyId: string | null): boolean {
  if (!storyId || !g.storyRange) return true;
  const s = storyById(p, storyId);
  return s ? gridAppliesAtZ(p, g, s.elevation) : true;
}

/** Lines of one axis (sorted by coordinate) that apply to the story; storyId null = every line. */
export function gridsOnStory(p: Project, axis: GridAxis, storyId: string | null): GridLine[] {
  return sortedGrid(p, axis).filter(g => gridAppliesTo(p, g, storyId));
}

/** Set (or clear with null) the story range of a grid line. */
export function setGridStoryRange(p: Project, gridId: string, range: GridStoryRange | null): Project {
  const axis: GridAxis | null = p.grids.x.some(g => g.id === gridId) ? 'x' : p.grids.y.some(g => g.id === gridId) ? 'y' : null;
  if (!axis) throw new Error(`ไม่พบกริด ${gridId}`);
  checkStoryRange(p, range);
  return { ...p, grids: { ...p.grids, [axis]: p.grids[axis].map(g => (g.id === gridId ? { ...g, storyRange: range ? { ...range } : null } : g)) } };
}

/** "ทุกชั้น" or "GROUND-FLOOR – SECOND-FLOOR" (low story first). */
export function storyRangeText(p: Project, g: GridLine): string {
  if (!g.storyRange) return 'ทุกชั้น';
  const a = storyById(p, g.storyRange.from), b = storyById(p, g.storyRange.to);
  if (!a || !b) return `ช่วงชั้นไม่ถูกต้อง (${g.storyRange.from}–${g.storyRange.to})`;
  const [lo, hi] = a.elevation <= b.elevation ? [a, b] : [b, a];
  return lo.id === hi.id ? lo.name : `${lo.name} – ${hi.name}`;
}

/** Throw when a grid line does not apply to the story (command line / dialogs). */
export function requireGridOnStory(p: Project, g: GridLine, storyId: string | null) {
  if (!gridAppliesTo(p, g, storyId)) {
    const s = storyId ? storyById(p, storyId) : undefined;
    throw new Error(`กริด ${g.label} ใช้เฉพาะชั้น ${storyRangeText(p, g)} — ไม่มีผลที่ชั้น ${s?.name ?? storyId}`);
  }
}

/**
 * Story deleted: a range end that pointed at it moves to the next story still inside the range
 * (by elevation); a range that keeps no story becomes null (every story). Returns the labels of the
 * lines whose range changed, so the caller can tell the user.
 */
export function gridRangesAfterStoryDelete(p: Project, storyId: string): { project: Project; changed: string[] } {
  const gone = storyById(p, storyId);
  const rest = p.stories.filter(s => s.id !== storyId);
  const changed: string[] = [];
  const fix = (g: GridLine): GridLine => {
    const r = g.storyRange;
    if (!r || (r.from !== storyId && r.to !== storyId)) return g;
    changed.push(g.label);
    const a = storyById(p, r.from), b = storyById(p, r.to);
    if (!gone || !a || !b) return { ...g, storyRange: null };
    const [lo, hi] = a.elevation <= b.elevation ? [a.elevation, b.elevation] : [b.elevation, a.elevation];
    const inside = rest.filter(s => s.elevation >= lo && s.elevation <= hi).sort((x, y) => x.elevation - y.elevation);
    if (!inside.length) return { ...g, storyRange: null };
    return { ...g, storyRange: { from: inside[0].id, to: inside[inside.length - 1].id } };
  };
  const project = { ...p, grids: { ...p.grids, x: p.grids.x.map(fix), y: p.grids.y.map(fix) } };
  return { project, changed };
}

// ---------------------------------------------------------------- v9: AutoCAD-style drawing (Package 01.10)

/** Snap increment (mm) of the Draw Grid tool when no object snap is near. */
export const GRID_DRAW_STEP = 50;

/**
 * Snap a work-plane point for grid drawing: grid intersection (lines on the story) → a single grid
 * line (keeps the other coordinate on the step) → the GRID_DRAW_STEP increment.
 */
export function snapGridDrawPoint(p: Project, x: number, y: number, storyId: string | null, radius: number) {
  const it = snapToGrid(p, x, y, radius, storyId);
  if (it) return { x: it.x, y: it.y, snap: `${it.gx.label}/${it.gy.label}` };
  const step = (v: number) => Math.round(v / GRID_DRAW_STEP) * GRID_DRAW_STEP;
  let bx: GridLine | null = null, by: GridLine | null = null;
  for (const g of gridsOnStory(p, 'x', storyId)) if (Math.abs(g.coord - x) <= radius && (!bx || Math.abs(g.coord - x) < Math.abs(bx.coord - x))) bx = g;
  for (const g of gridsOnStory(p, 'y', storyId)) if (Math.abs(g.coord - y) <= radius && (!by || Math.abs(g.coord - y) < Math.abs(by.coord - y))) by = g;
  return { x: bx ? bx.coord : step(x), y: by ? by.coord : step(y), snap: bx ? `กริด ${bx.label}` : by ? `กริด ${by.label}` : '' };
}

/** Ortho rule of the two-click tool: mostly horizontal → a Y line through p1, else an X line through p1. */
export function gridLineFromPoints(p1: { x: number; y: number }, p2: { x: number; y: number }): { axis: GridAxis; coord: number } {
  return Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y) ? { axis: 'y', coord: p1.y } : { axis: 'x', coord: p1.x };
}

/** Nearest parallel line on the story and the signed distance (coord − line), for the dimension readout. */
export function nearestParallel(p: Project, axis: GridAxis, coord: number, storyId: string | null): { line: GridLine; distance: number } | null {
  let best: { line: GridLine; distance: number } | null = null;
  for (const g of gridsOnStory(p, axis, storyId)) {
    const d = coord - g.coord;
    if (!best || Math.abs(d) < Math.abs(best.distance)) best = { line: g, distance: d };
  }
  return best;
}

/** AutoCAD OFFSET: a new line parallel to `gridId` at coord + distance, same story range. */
export function offsetGridLine(p: Project, gridId: string, distance: number, label?: string): Project {
  if (!Number.isFinite(distance) || distance === 0) throw new Error('ระยะ offset ต้องเป็นตัวเลขที่ไม่ใช่ 0');
  const axis: GridAxis | null = p.grids.x.some(g => g.id === gridId) ? 'x' : p.grids.y.some(g => g.id === gridId) ? 'y' : null;
  if (!axis) throw new Error(`ไม่พบกริด ${gridId}`);
  const src = p.grids[axis].find(g => g.id === gridId)!;
  return addGridLine(p, axis, src.coord + distance, label, src.storyRange);
}
