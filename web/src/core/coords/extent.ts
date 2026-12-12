/**
 * Minimum / maximum of many numbers without spreading them into function arguments
 * (independent review M-03: Math.min(...array) throws RangeError for large arrays).
 * Non-finite values are skipped so a bounding box is never NaN / ±Infinity.
 */
export function finiteRange(values: Iterable<number>): [number, number] | null {
  let lo = Infinity, hi = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return lo <= hi ? [lo, hi] : null;
}

/** Bounding box of 2D points [x, y]; null when there is no finite point. */
export function bbox2(points: Iterable<readonly [number, number] | readonly number[]>): { min: [number, number]; max: [number, number] } | null {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of points) {
    const x = q[0], y = q[1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return x0 <= x1 ? { min: [x0, y0], max: [x1, y1] } : null;
}
