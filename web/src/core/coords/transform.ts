/**
 * Coordinate transformation layer between the engineering model and the renderer.
 *
 * Engineering (model): right-handed, X and Y horizontal, Z vertical (up), mm.
 * Rendering (three.js): right-handed, Y up, scene units = metres.
 *
 *   render.x =  eng.x / 1000
 *   render.y =  eng.z / 1000
 *   render.z = -eng.y / 1000
 *
 * The mapping is a proper rotation (det = +1) plus uniform scale, so handedness
 * is preserved. Engineering coordinates are never changed to suit rendering.
 */

export type Vec3 = readonly [number, number, number];

/**
 * mm per render (scene) unit. This is a DRAWING scale for the 3D scene, not a unit conversion of
 * model data: AGENTS.md rule 7 (all unit factors in units.ts/units.py) covers data that is entered,
 * displayed, saved or used in quantities; nothing scaled by RENDER_SCALE is stored or shown as a
 * number. Use it only inside the render layer (render/*), never for model data (ADR-003, re-review m06).
 */
export const RENDER_SCALE = 1000;

export function engToRender(p: Vec3): [number, number, number] {
  return [p[0] / RENDER_SCALE, p[2] / RENDER_SCALE, -p[1] / RENDER_SCALE];
}

export function renderToEng(r: Vec3): [number, number, number] {
  return [r[0] * RENDER_SCALE, -r[2] * RENDER_SCALE, r[1] * RENDER_SCALE];
}

/** Direction vectors (no scale). */
export function engDirToRender(d: Vec3): [number, number, number] {
  return [d[0], d[2], -d[1]];
}

export function renderDirToEng(d: Vec3): [number, number, number] {
  return [d[0], -d[2], d[1]];
}

// ---- small vector helpers (engineering space) ----
export const sub = (a: Vec3, b: Vec3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec3, b: Vec3): [number, number, number] => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec3, s: number): [number, number, number] => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): [number, number, number] => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export function unit(a: Vec3): [number, number, number] {
  const n = norm(a);
  if (n === 0) throw new Error('Cannot normalise a zero vector');
  return [a[0] / n, a[1] / n, a[2] / n];
}

export interface LocalAxes {
  x: [number, number, number];
  y: [number, number, number];
  z: [number, number, number];
}

/** A member is treated as vertical when its axis is within ~0.06° of global Z. */
export const VERTICAL_COS = 0.999999;

/**
 * Member local axes (engineering space).
 *
 * local x : start → end
 * non-vertical members: local y = unit(Z × x) (horizontal), local z = x × y (points "up")
 * vertical members    : local z = +X global, local y = z × x
 * then both rotated about local x by `rotation` (rad, right-hand rule).
 *
 * Section convention: width b along local y, depth h along local z,
 * so the strong-axis bending of a beam (b < h) is about local y.
 */
export function memberLocalAxes(start: Vec3, end: Vec3, rotation = 0): LocalAxes {
  const x = unit(sub(end, start));
  let y: [number, number, number];
  let z: [number, number, number];
  if (Math.abs(x[2]) >= VERTICAL_COS) {
    z = [1, 0, 0];
    y = unit(cross(z, x));
    z = cross(x, y);
  } else {
    y = unit(cross([0, 0, 1], x));
    z = cross(x, y);
  }
  if (rotation) {
    const c = Math.cos(rotation), s = Math.sin(rotation);
    const y2 = add(scale(y, c), scale(z, s));
    const z2 = add(scale(y, -s), scale(z, c));
    y = y2; z = z2;
  }
  return { x, y, z };
}
