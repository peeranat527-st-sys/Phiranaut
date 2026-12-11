/**
 * Physical (drawn / quantity) geometry of a member — schema v4, Package 01.5.
 *
 * The ANALYTICAL line always runs node → node and is never changed here.
 * The PHYSICAL member of a beam is moved from that line by
 *   1. levelOffsets: each end moves vertically (global Z, + up) — Revit "Start/End Level Offset";
 *   2. cardinalPoint: the section is placed so that the chosen point of the section lies on the
 *      (level-offset) line — ETABS/SAP2000 "insertion point".
 * Columns have neither field and keep their node-to-node geometry.
 * In Package 02 the difference between the two lines becomes rigid links in the analysis model.
 */
import { memberLocalAxes, type LocalAxes, type Vec3 } from '../coords/transform';
import type { Member } from './schema';

/**
 * Length of the physical line, mm (same formula in engine/validate.py `_physical_length`).
 * dz = (zb − za) + (end − start) is evaluated in this order on both sides so TS and Python give
 * the same number. Columns have no level offsets: their physical length is the analytical one.
 * Returns NaN/Infinity when out of numeric range — callers report NON_FINITE_GEOMETRY.
 */
export function physicalLength(m: Member, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  const d = physicalVector(m, a, b);
  return Math.hypot(d[0], d[1], d[2]);
}

type P3 = { x: number; y: number; z: number };
/**
 * Vector from the physical start to the physical end, mm, built from coordinate DIFFERENCES so it is
 * exact even far from the origin: [xb − xa, yb − ya, (zb − za) + (end − start)]. Used for the length,
 * the local axes and the drawing alike (re-review m02).
 */
export function physicalVector(m: Member, a: P3, b: P3): Vec3 {
  return [b.x - a.x, b.y - a.y, (b.z - a.z) + (m.type === 'beam' ? m.levelOffsets.end - m.levelOffsets.start : 0)];
}

/**
 * Are the physical end coordinates themselves numbers? (re-review C01) The length can be finite
 * while z + levelOffset overflows at both ends (e.g. z = 1e308 and offset 1e308): such a member
 * cannot be placed, so validation, integrity, the drawing and the quantities all reject it.
 * Same rule as `_physical_ends_finite` in engine/validate.py.
 */
export function physicalEndsFinite(m: Member, a: P3, b: P3): boolean {
  const ls = m.type === 'beam' ? m.levelOffsets.start : 0, le = m.type === 'beam' ? m.levelOffsets.end : 0;
  return [a.x, a.y, b.x, b.y, a.z + ls, b.z + le].every(Number.isFinite);
}

export interface PhysicalLine {
  /** physical end points (mm) after level offsets and cardinal shift */
  start: Vec3;
  end: Vec3;
  /** exact start → end vector and its length (from coordinate differences) */
  dir: Vec3;
  length: number;
  /** local axes of the physical member */
  axes: LocalAxes;
  /** centroid shift applied by the cardinal point, in local (y, z), mm */
  shift: [number, number];
  /**
   * Offset of the physical centroid line from the node line at each end, global mm:
   * level offset (global Z) + cardinal shift. Independent of where the model sits, so it can be
   * compared exactly far from the origin (PR #6 review: placement tolerance).
   */
  endOffsets: [Vec3, Vec3];
}

/**
 * Where the section centroid sits relative to the node line, in local (y, z).
 * Cardinal points 1–9 are points of the section's bounding box (as in ETABS/SAP2000):
 * columns = left(−y) / centre / right(+y), rows = bottom(−z) / middle / top(+z).
 * 10 (centroid) gives no shift. Package 01.8a: the centroid (cy, cz) is measured from the −y / −z
 * edges of the box (computeSectionProps); it is the box centre for the doubly symmetric shapes and
 * is computed for channel, angle and lipped channel, so cardinal points 1–9 place the box correctly
 * for those too: shift = centroid − point. 11 (shear centre) is the centroid for the doubly symmetric
 * shapes; for channel / angle / lipped channel it is NOT computed: cardinalPointPending() is true,
 * the member is placed at its centroid and validation warns CARDINAL_POINT_PENDING.
 */
export function cardinalShift(cardinalPoint: number, width: number, depth: number, centroid: [number, number] = [width / 2, depth / 2]): [number, number] {
  if (!Number.isInteger(cardinalPoint) || cardinalPoint < 1 || cardinalPoint > 9) return [0, 0];
  const col = (cardinalPoint - 1) % 3, row = Math.floor((cardinalPoint - 1) / 3);
  // the cardinal point lies ON the line, so the centroid is the line plus (centroid − point)
  const sy = centroid[0] - col * (width / 2), sz = centroid[1] - row * (depth / 2);
  return [sy === 0 ? 0 : sy, sz === 0 ? 0 : sz];
}

/** Shapes that are not doubly symmetric: shear centre not computed, orientation matters when merging (Package 01.8a). */
export const ASYMMETRIC_SHAPES: ReadonlySet<string> = new Set(['channel', 'angle', 'lippedChannel']);
/** True when cardinal point 11 (shear centre) is requested for a shape whose shear centre is not computed. */
export function cardinalPointPending(cardinalPoint: number, shape: string | undefined): boolean {
  return cardinalPoint === 11 && !!shape && ASYMMETRIC_SHAPES.has(shape);
}

/**
 * Physical line of a member whose nodes are at `a`, `b` and whose section envelope is width × depth.
 * Returns null when the physical end points coincide (e.g. level offsets that make the beam vertical
 * collapse) — callers treat that as invalid geometry.
 */
export function physicalLine(m: Member, a: Vec3, b: Vec3, width: number, depth: number, centroid?: [number, number]): PhysicalLine | null {
  const A = { x: a[0], y: a[1], z: a[2] }, B = { x: b[0], y: b[1], z: b[2] };
  const dir = physicalVector(m, A, B);
  const length = Math.hypot(dir[0], dir[1], dir[2]);
  if (!(length > 0) || !Number.isFinite(length) || !physicalEndsFinite(m, A, B)) return null;
  const s: Vec3 = [a[0], a[1], a[2] + (m.type === 'beam' ? m.levelOffsets.start : 0)];
  const e: Vec3 = [s[0] + dir[0], s[1] + dir[1], s[2] + dir[2]];
  // axes from the exact difference vector, not from rounded end coordinates (re-review m02)
  const axes = memberLocalAxes([0, 0, 0], dir, m.rotation);
  const shift: [number, number] = m.type === 'beam' ? cardinalShift(m.cardinalPoint, width, depth, centroid) : [0, 0];
  const d: Vec3 = [
    axes.y[0] * shift[0] + axes.z[0] * shift[1],
    axes.y[1] * shift[0] + axes.z[1] * shift[1],
    axes.y[2] * shift[0] + axes.z[2] * shift[1],
  ];
  return {
    start: [s[0] + d[0], s[1] + d[1], s[2] + d[2]],
    end: [e[0] + d[0], e[1] + d[1], e[2] + d[2]],
    dir,
    length,
    axes,
    shift,
    endOffsets: [
      [d[0], d[1], d[2] + (m.type === 'beam' ? m.levelOffsets.start : 0)],
      [d[0], d[1], d[2] + (m.type === 'beam' ? m.levelOffsets.end : 0)],
    ],
  };
}
