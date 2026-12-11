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
  const dz = (b.z - a.z) + (m.type === 'beam' ? m.levelOffsets.end - m.levelOffsets.start : 0);
  return Math.hypot(b.x - a.x, b.y - a.y, dz);
}

export interface PhysicalLine {
  /** physical end points (mm) after level offsets and cardinal shift */
  start: Vec3;
  end: Vec3;
  /** local axes of the physical member */
  axes: LocalAxes;
  /** centroid shift applied by the cardinal point, in local (y, z), mm */
  shift: [number, number];
}

/**
 * Where the section centroid sits relative to the node line, in local (y, z).
 * Cardinal points 1–9 are points of the section's bounding box (as in ETABS/SAP2000):
 * columns = left(−y) / centre / right(+y), rows = bottom(−z) / middle / top(+z).
 * 10 (centroid) and 11 (shear centre) give no shift. That is exact for the doubly symmetric shapes
 * (rect, circle, H, I, RHS, SHS, CHS), where both coincide with the box centre. For channel and
 * angle they do not, and their section properties are still Pending, so the position is NOT
 * computed: cardinalPointPending() is true and validation warns CARDINAL_POINT_PENDING (review M02).
 */
export function cardinalShift(cardinalPoint: number, width: number, depth: number): [number, number] {
  if (!Number.isInteger(cardinalPoint) || cardinalPoint < 1 || cardinalPoint > 9) return [0, 0];
  const col = (cardinalPoint - 1) % 3, row = Math.floor((cardinalPoint - 1) / 3);
  const py = (col - 1) * (width / 2), pz = (row - 1) * (depth / 2);
  // the cardinal point lies ON the line, so the centroid is the line minus the point
  return [py === 0 ? 0 : -py, pz === 0 ? 0 : -pz];
}

/** Shapes whose centroid / shear centre is not the bounding-box centre (properties Pending). */
const ASYMMETRIC_SHAPES = new Set(['channel', 'angle']);
/** True when cardinal point 10/11 is requested for a shape whose centroid/shear centre is not computed yet. */
export function cardinalPointPending(cardinalPoint: number, shape: string | undefined): boolean {
  return (cardinalPoint === 10 || cardinalPoint === 11) && !!shape && ASYMMETRIC_SHAPES.has(shape);
}

/**
 * Physical line of a member whose nodes are at `a`, `b` and whose section envelope is width × depth.
 * Returns null when the physical end points coincide (e.g. level offsets that make the beam vertical
 * collapse) — callers treat that as invalid geometry.
 */
export function physicalLine(m: Member, a: Vec3, b: Vec3, width: number, depth: number): PhysicalLine | null {
  let s: Vec3 = a, e: Vec3 = b;
  if (m.type === 'beam') {
    s = [a[0], a[1], a[2] + m.levelOffsets.start];
    e = [b[0], b[1], b[2] + m.levelOffsets.end];
  }
  if (!(Math.hypot(e[0] - s[0], e[1] - s[1], e[2] - s[2]) > 0) || ![...s, ...e].every(Number.isFinite)) return null;
  const axes = memberLocalAxes(s, e, m.rotation);
  const shift: [number, number] = m.type === 'beam' ? cardinalShift(m.cardinalPoint, width, depth) : [0, 0];
  const d: Vec3 = [
    axes.y[0] * shift[0] + axes.z[0] * shift[1],
    axes.y[1] * shift[0] + axes.z[1] * shift[1],
    axes.y[2] * shift[0] + axes.z[2] * shift[1],
  ];
  return {
    start: [s[0] + d[0], s[1] + d[1], s[2] + d[2]],
    end: [e[0] + d[0], e[1] + d[1], e[2] + d[2]],
    axes,
    shift,
  };
}
