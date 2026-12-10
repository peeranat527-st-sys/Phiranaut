/** Grid system: pure functions on Project (immutable updates). */
import { reconcileMembers } from './integrity';
import { nextIds } from './project';
import type { GridLine, Project } from './schema';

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
  return sorted.map((c, i) => ({ id: ids[i], label: labels?.[i] ?? defaultGridLabel(axis, i), coord: c }));
}

export function setGrid(p: Project, axis: GridAxis, coords: readonly number[], labels?: readonly string[]): Project {
  const refs = p.nodes.filter(n => n.grid[axis] !== null).length;
  if (refs) throw new Error(`มีจุดต่อ ${refs} จุดอ้างอิงกริดแกน ${axis.toUpperCase()} อยู่ — แก้ไขทีละเส้นแทน`);
  return { ...p, grids: { ...p.grids, [axis]: buildGridLines(p, axis, coords, labels) } };
}

export function sortedGrid(p: Project, axis: GridAxis): GridLine[] {
  return [...p.grids[axis]].sort((a, b) => a.coord - b.coord);
}

export function addGridLine(p: Project, axis: GridAxis, coord: number, label?: string): Project {
  const lines = p.grids[axis];
  if (lines.some(g => Math.abs(g.coord - coord) < p.settings.mergeTolerance)) throw new Error('มีเส้นกริดที่ตำแหน่งนี้อยู่แล้ว');
  const lab = (label ?? '').trim() || nextFreeLabel(p, axis);
  if (lines.some(g => g.label === lab)) throw new Error(`ชื่อกริด "${lab}" ซ้ำ`);
  const [id] = nextIds(axis === 'x' ? 'GX' : 'GY', [...p.grids.x, ...p.grids.y].map(g => g.id), 1, 2);
  return { ...p, grids: { ...p.grids, [axis]: [...lines, { id, label: lab, coord }] } };
}

function nextFreeLabel(p: Project, axis: GridAxis): string {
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

/** All grid intersections (x line × y line). */
export function gridIntersections(p: Project): { gx: GridLine; gy: GridLine; x: number; y: number }[] {
  const out = [];
  for (const gx of sortedGrid(p, 'x')) for (const gy of sortedGrid(p, 'y')) out.push({ gx, gy, x: gx.coord, y: gy.coord });
  return out;
}

/** Nearest intersection to (x,y) within `radius` mm. */
export function snapToGrid(p: Project, x: number, y: number, radius: number) {
  let best: ReturnType<typeof gridIntersections>[number] | null = null, bd = radius;
  for (const it of gridIntersections(p)) {
    const d = Math.hypot(it.x - x, it.y - y);
    if (d <= bd) { bd = d; best = it; }
  }
  return best;
}

export function findGridByLabel(p: Project, axis: GridAxis, label: string): GridLine | undefined {
  return p.grids[axis].find(g => g.label.toUpperCase() === label.toUpperCase());
}
