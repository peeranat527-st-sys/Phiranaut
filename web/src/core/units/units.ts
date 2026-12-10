/**
 * Central unit management.
 *
 * Canonical internal units (the ONLY units stored in the engineering model):
 *   length  mm        force   N         stress  MPa (= N/mm²)
 *   mass    kg        angle   rad       moment  N·mm
 *   area    mm²       volume  mm³       density kg/m³ (mass density)
 *
 * Every conversion factor lives in this file. Other modules must call
 * toCanonical / fromCanonical and never multiply by literal factors.
 *
 * kg (mass) and kgf (force), tonne (mass) and tf (force) are separate units of
 * separate dimensions and can never be converted into each other here.
 */

/** Standard gravity (CGPM 1901), exact by definition. */
export const STANDARD_GRAVITY = 9.80665; // m/s²

const G = STANDARD_GRAVITY;

/** factor: 1 [unit] = factor × [canonical unit] */
export const UNIT_TABLE = {
  length: { mm: 1, cm: 10, m: 1000 },
  force: { N: 1, kN: 1000, kgf: G, tf: G * 1000 },
  // ksc = kgf/cm² = 9.80665 N / 100 mm²;  tf/m² = 9806.65 N / 1e6 mm² (unit of the legacy 3D Frame tool)
  stress: { Pa: 1e-6, kPa: 1e-3, MPa: 1, ksc: G / 100, 'tf/m²': G / 1000 },
  mass: { kg: 1, tonne: 1000 },
  angle: { rad: 1, deg: Math.PI / 180 },
  moment: { 'N·mm': 1, 'N·m': 1000, 'kN·m': 1e6, 'kgf·m': G * 1000, 'tf·m': G * 1e6 },
  area: { 'mm²': 1, 'cm²': 100, 'm²': 1e6 },
  volume: { 'mm³': 1, 'cm³': 1000, 'm³': 1e9 },
  density: { 'kg/m³': 1, 'tonne/m³': 1000 },
} as const;

export type Dimension = keyof typeof UNIT_TABLE;
export type UnitOf<D extends Dimension> = keyof (typeof UNIT_TABLE)[D] & string;

export const CANONICAL: { [D in Dimension]: UnitOf<D> } = {
  length: 'mm',
  force: 'N',
  stress: 'MPa',
  mass: 'kg',
  angle: 'rad',
  moment: 'N·mm',
  area: 'mm²',
  volume: 'mm³',
  density: 'kg/m³',
};

export function unitsOf<D extends Dimension>(dim: D): UnitOf<D>[] {
  return Object.keys(UNIT_TABLE[dim]) as UnitOf<D>[];
}

export function isUnit<D extends Dimension>(dim: D, unit: string): unit is UnitOf<D> {
  return Object.prototype.hasOwnProperty.call(UNIT_TABLE[dim], unit);
}

export class UnitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnitError';
  }
}

/**
 * Runtime-checked factor lookup. Only own properties of the table count, so names
 * such as "toString" or "__proto__" are rejected, and every factor must be a
 * finite positive number (checked once at module load, see assertUnitTable).
 */
function factor<D extends Dimension>(dim: D, unit: UnitOf<D>): number {
  const table = Object.prototype.hasOwnProperty.call(UNIT_TABLE, dim) ? (UNIT_TABLE[dim] as Record<string, number>) : null;
  if (!table) throw new UnitError(`Unknown dimension "${String(dim)}"`);
  if (typeof unit !== 'string' || !Object.prototype.hasOwnProperty.call(table, unit)) throw new UnitError(`Unknown ${dim} unit "${String(unit)}"`);
  return table[unit];
}

/** Throws if any factor in UNIT_TABLE is not a finite positive number. */
export function assertUnitTable(): void {
  for (const [dim, t] of Object.entries(UNIT_TABLE)) {
    for (const [u, f] of Object.entries(t)) {
      if (typeof f !== 'number' || !Number.isFinite(f) || f <= 0) throw new UnitError(`Invalid factor for ${dim}.${u}: ${f}`);
    }
  }
}
assertUnitTable();

function checkValue(value: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new UnitError(`Value must be a finite number (got ${value})`);
}

/** Smallest positive normal double; smaller non-zero magnitudes have lost precision (underflow). */
export const MIN_NORMAL = 2.2250738585072014e-308;

/**
 * Checks the RESULT of a conversion (Package 01.2, M02): it must be finite
 * (no overflow to ±Infinity) and a non-zero input must not underflow to zero or
 * to a subnormal number.
 */
function checkResult(value: number, result: number, dim: string, unit: string): number {
  if (!Number.isFinite(result)) throw new UnitError(`${dim}: ${value} ${unit} เกินช่วงตัวเลข (overflow)`);
  if (value !== 0 && Math.abs(result) < MIN_NORMAL) throw new UnitError(`${dim}: ${value} ${unit} เล็กเกินช่วงตัวเลข (underflow)`);
  return result;
}

/** value in `unit` → canonical */
export function toCanonical<D extends Dimension>(dim: D, value: number, unit: UnitOf<D>): number {
  checkValue(value);
  return checkResult(value, value * factor(dim, unit), dim, unit);
}

/** canonical value → `unit` */
export function fromCanonical<D extends Dimension>(dim: D, value: number, unit: UnitOf<D>): number {
  checkValue(value);
  return checkResult(value, value / factor(dim, unit), dim, unit);
}

export function convert<D extends Dimension>(dim: D, value: number, from: UnitOf<D>, to: UnitOf<D>): number {
  return fromCanonical(dim, toCanonical(dim, value, from), to);
}

/** Display unit preferences, stored in the project file. */
export type DisplayUnits = { [D in Dimension]: UnitOf<D> };

export const UNIT_PRESETS: Record<'SI-kN-m' | 'SI-N-mm' | 'MKS-tf-m', { label: string; units: DisplayUnits }> = {
  'SI-kN-m': {
    label: 'SI (kN, m, MPa)',
    units: { length: 'm', force: 'kN', stress: 'MPa', mass: 'kg', angle: 'deg', moment: 'kN·m', area: 'mm²', volume: 'm³', density: 'kg/m³' },
  },
  'SI-N-mm': {
    label: 'SI (N, mm, MPa)',
    units: { length: 'mm', force: 'N', stress: 'MPa', mass: 'kg', angle: 'deg', moment: 'N·mm', area: 'mm²', volume: 'mm³', density: 'kg/m³' },
  },
  'MKS-tf-m': {
    label: 'MKS ไทย (tf, m, ksc)',
    units: { length: 'm', force: 'tf', stress: 'ksc', mass: 'kg', angle: 'deg', moment: 'tf·m', area: 'cm²', volume: 'm³', density: 'kg/m³' },
  },
};

export const DEFAULT_DISPLAY_UNITS: DisplayUnits = UNIT_PRESETS['SI-kN-m'].units;

/** Format a canonical value in the given display unit. */
export function formatQuantity<D extends Dimension>(dim: D, canonical: number, unit: UnitOf<D>, digits = 3): string {
  let v: number;
  try { v = fromCanonical(dim, canonical, unit); } catch (e) { if (e instanceof UnitError) return `— ${unit}`; throw e; }
  const clean = Math.abs(v) < 10 ** -(digits + 2) ? 0 : v;
  return `${clean.toFixed(digits)} ${unit}`;
}

/**
 * Strict decimal number parser for user input.
 * Accepts: 12, -3.5, +0.25, .5, 1e3, 2.5E-4 and thousands grouping 12,000.5
 * Rejects: empty/blank text, hex (0x10), Infinity/NaN, "1,0", "1..2", trailing junk.
 * (Number('') === 0 is the trap this avoids.)
 */
const NUM_RE = /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d*)?(?:[eE][+-]?\d+)?$/;
export function parseNumber(text: string): number | null {
  const s = String(text ?? '').trim();
  if (!s || !NUM_RE.test(s) || !/\d/.test(s.replace(/[eE][+-]?\d+$/, ''))) return null;
  const v = Number(s.replace(/,/g, ''));
  return Number.isFinite(v) ? v : null;
}

/** Parse user text in a display unit → canonical. Returns null when not a valid finite number. */
export function parseQuantity<D extends Dimension>(dim: D, text: string, unit: UnitOf<D>): number | null {
  const v = parseNumber(text);
  if (v === null) return null;
  try {
    return toCanonical(dim, v, unit);
  } catch (e) {
    if (e instanceof UnitError) return null; // out of numeric range
    throw e;
  }
}
