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
  // kN/m² = kPa; kgf/m² = 9.80665 N / 1e6 mm² (area loads, schema v3)
  stress: { Pa: 1e-6, kPa: 1e-3, MPa: 1, ksc: G / 100, 'tf/m²': G / 1000, 'kN/m²': 1e-3, 'kgf/m²': G / 1e6 },
  mass: { kg: 1, tonne: 1000 },
  angle: { rad: 1, deg: Math.PI / 180 },
  moment: { 'N·mm': 1, 'N·m': 1000, 'kN·m': 1e6, 'kgf·m': G * 1000, 'tf·m': G * 1e6 },
  area: { 'mm²': 1, 'cm²': 100, 'm²': 1e6 },
  volume: { 'mm³': 1, 'cm³': 1000, 'm³': 1e9 },
  density: { 'kg/m³': 1, 'tonne/m³': 1000 },
  // schema v3: second moment of area (section inertia, torsion constant)
  inertia: { 'mm⁴': 1, 'cm⁴': 1e4, 'm⁴': 1e12 },
  // schema v3: line load, canonical N/mm (= kN/m)
  forcePerLength: { 'N/mm': 1, 'N/m': 1e-3, 'kN/m': 1, 'kgf/m': G / 1000, 'tf/m': G },
  // ---- engineering foundation audit (2026-12): dimensions for Package 01.10+ (no schema change:
  // none of them is a display quantity kind yet, so settings.units is unchanged)
  // unit weight = weight per volume (FORCE / volume), never mass density: N/mm³
  unitWeight: { 'N/mm³': 1, 'kN/m³': 1e-6, 'kgf/m³': G * 1e-9, 'tf/m³': G * 1e-6 },
  // modulus of subgrade reaction (force / area / length): same dimension as unitWeight but a different meaning
  subgradeModulus: { 'N/mm³': 1, 'kN/m³': 1e-6, 'kgf/cm³': G / 1000, 'tf/m³': G * 1e-6 },
  massPerLength: { 'kg/mm': 1, 'kg/m': 1e-3, 'tonne/m': 1 },
  massPerArea: { 'kg/mm²': 1, 'kg/m²': 1e-6, 'tonne/m²': 1e-3 },
  translationalStiffness: { 'N/mm': 1, 'kN/m': 1, 'kN/mm': 1000, 'kgf/cm': G / 10, 'tf/m': G },
  rotationalStiffness: { 'N·mm/rad': 1, 'kN·m/rad': 1e6, 'kgf·m/rad': G * 1000, 'tf·m/rad': G * 1e6 },
  massMomentOfInertia: { 'kg·mm²': 1, 'kg·m²': 1e6, 'tonne·m²': 1e9 },
  // temperature CHANGE only (ΔT, no offset); absolute temperatures (°C ↔ K) are not supported (Pending)
  temperatureChange: { '°C': 1, K: 1 },
  thermalExpansion: { '1/°C': 1, '1/K': 1 },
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
  inertia: 'mm⁴',
  forcePerLength: 'N/mm',
  unitWeight: 'N/mm³',
  subgradeModulus: 'N/mm³',
  massPerLength: 'kg/mm',
  massPerArea: 'kg/mm²',
  translationalStiffness: 'N/mm',
  rotationalStiffness: 'N·mm/rad',
  massMomentOfInertia: 'kg·mm²',
  temperatureChange: '°C',
  thermalExpansion: '1/°C',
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

// ---------------------------------------------------------------- mass ≠ force (audit, Part 3)
/*
 * API contract (review F2-O03): these two helpers take PHYSICAL MAGNITUDES. A mass or a density has no
 * direction — the direction of a gravity load belongs to the load (Package 02), never to these values.
 *  - mass   ≥ 0 kg   (0 is an empty quantity and weighs +0 N; −0 is returned as +0)
 *  - density > 0 kg/m³ (matches the schema rule density > 0)
 *  - gravity > 0 m/s², REQUIRED: the analysis gravity is an analysis setting, kept apart from
 *    STANDARD_GRAVITY, which only defines the units kgf and tf.
 * Overflow / underflow / NaN are rejected as in every conversion. Generic conversions (toCanonical,
 * fromCanonical, convert) still accept negative values: forces, moments and coordinates are signed.
 */
/** Weight magnitude (N) of a mass (kg): W = m · g (kg·m/s² = N, no other factor). */
export function weightFromMass(massKg: number, gravity: number): number {
  checkValue(massKg); checkGravity(gravity);
  if (massKg < 0) throw new UnitError(`mass must not be negative (got ${massKg} kg) — load direction is not part of the mass`);
  if (massKg === 0) return 0;
  return checkResult(massKg, massKg * gravity, 'force', 'N');
}
/** Unit weight magnitude (N/mm³) of a mass density (kg/m³): γ = ρ · g, kg/m³ · m/s² = N/m³ → N/mm³. */
export function unitWeightFromDensity(densityKgPerM3: number, gravity: number): number {
  checkValue(densityKgPerM3); checkGravity(gravity);
  if (!(densityKgPerM3 > 0)) throw new UnitError(`density must be greater than 0 kg/m³ (got ${densityKgPerM3})`);
  return checkResult(densityKgPerM3, (densityKgPerM3 * gravity) / UNIT_TABLE.volume['m³'], 'unitWeight', 'N/mm³');
}
function checkGravity(g: number) {
  if (typeof g !== 'number' || !Number.isFinite(g) || g <= 0) throw new UnitError(`gravity must be a finite positive number in m/s² (got ${g})`);
}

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

// ---------------------------------------------------------------- display units by quantity kind
/**
 * Schema v3: display units are chosen per QUANTITY KIND, not per dimension.
 * Two kinds can share a dimension but show different units, e.g. building
 * coordinates in m and section dimensions in mm (both are `length`).
 * Stored values stay canonical; only input and display use these settings.
 */
export const QUANTITY_KINDS = {
  structureLength: { dim: 'length', group: 'Structure', label: 'ระยะอาคาร (กริด พิกัด ระดับชั้น ความยาวชิ้นส่วน)' },
  angle: { dim: 'angle', group: 'Structure', label: 'มุม' },
  sectionLength: { dim: 'length', group: 'Section', label: 'ขนาดหน้าตัด' },
  sectionArea: { dim: 'area', group: 'Section', label: 'พื้นที่หน้าตัด' },
  sectionModulus: { dim: 'volume', group: 'Section', label: 'โมดูลัสหน้าตัด S' },
  sectionInertia: { dim: 'inertia', group: 'Section', label: 'โมเมนต์ความเฉื่อย I, J' },
  displacement: { dim: 'length', group: 'Displacement', label: 'การเคลื่อนที่' },
  force: { dim: 'force', group: 'Forces', label: 'แรง' },
  moment: { dim: 'moment', group: 'Forces', label: 'โมเมนต์' },
  lineLoad: { dim: 'forcePerLength', group: 'Forces', label: 'น้ำหนักแผ่ตามความยาว' },
  areaLoad: { dim: 'stress', group: 'Forces', label: 'น้ำหนักแผ่ต่อพื้นที่' },
  stress: { dim: 'stress', group: 'Material', label: 'หน่วยแรง / กำลังวัสดุ / E' },
  density: { dim: 'density', group: 'Material', label: 'ความหนาแน่น' },
  volume: { dim: 'volume', group: 'Quantity', label: 'ปริมาตร' },
  mass: { dim: 'mass', group: 'Quantity', label: 'มวล' },
} as const satisfies Record<string, { dim: Dimension; group: string; label: string }>;

export type QuantityKind = keyof typeof QUANTITY_KINDS;
export type DimOf<K extends QuantityKind> = (typeof QUANTITY_KINDS)[K]['dim'];
export const QUANTITY_KIND_LIST = Object.keys(QUANTITY_KINDS) as QuantityKind[];
export const kindDim = <K extends QuantityKind>(k: K): DimOf<K> => QUANTITY_KINDS[k].dim;

export const MAX_DIGITS = 10;

/** Default decimal places for a unit (used by presets and when the user picks a unit). */
const UNIT_DIGITS: { [D in Dimension]: Record<UnitOf<D>, number> } = {
  length: { mm: 1, cm: 2, m: 3 },
  force: { N: 0, kN: 3, kgf: 1, tf: 3 },
  stress: { Pa: 0, kPa: 2, MPa: 2, ksc: 1, 'tf/m²': 3, 'kN/m²': 2, 'kgf/m²': 1 },
  mass: { kg: 1, tonne: 3 },
  angle: { rad: 4, deg: 2 },
  moment: { 'N·mm': 0, 'N·m': 1, 'kN·m': 3, 'kgf·m': 1, 'tf·m': 3 },
  area: { 'mm²': 0, 'cm²': 2, 'm²': 4 },
  volume: { 'mm³': 0, 'cm³': 1, 'm³': 4 },
  density: { 'kg/m³': 0, 'tonne/m³': 3 },
  inertia: { 'mm⁴': 0, 'cm⁴': 1, 'm⁴': 6 },
  forcePerLength: { 'N/mm': 3, 'N/m': 1, 'kN/m': 3, 'kgf/m': 1, 'tf/m': 3 },
  unitWeight: { 'N/mm³': 9, 'kN/m³': 2, 'kgf/m³': 0, 'tf/m³': 3 },
  subgradeModulus: { 'N/mm³': 4, 'kN/m³': 0, 'kgf/cm³': 2, 'tf/m³': 1 },
  massPerLength: { 'kg/mm': 4, 'kg/m': 2, 'tonne/m': 4 },
  massPerArea: { 'kg/mm²': 6, 'kg/m²': 1, 'tonne/m²': 4 },
  translationalStiffness: { 'N/mm': 0, 'kN/m': 0, 'kN/mm': 3, 'kgf/cm': 0, 'tf/m': 1 },
  rotationalStiffness: { 'N·mm/rad': 0, 'kN·m/rad': 1, 'kgf·m/rad': 0, 'tf·m/rad': 2 },
  massMomentOfInertia: { 'kg·mm²': 0, 'kg·m²': 2, 'tonne·m²': 4 },
  temperatureChange: { '°C': 1, K: 1 },
  thermalExpansion: { '1/°C': 7, '1/K': 7 },
};
/** Kinds that need more decimals than the unit default (e.g. displacements of a few mm). */
const KIND_EXTRA_DIGITS: Partial<Record<QuantityKind, number>> = { displacement: 2 };

export function defaultDigits(kind: QuantityKind, unit: string): number {
  const t = UNIT_DIGITS[kindDim(kind)] as Record<string, number>;
  const base = Object.prototype.hasOwnProperty.call(t, unit) ? t[unit] : 3;
  return Math.min(MAX_DIGITS, base + (KIND_EXTRA_DIGITS[kind] ?? 0));
}

export type UnitSetting<K extends QuantityKind = QuantityKind> = { unit: UnitOf<DimOf<K>>; digits: number };
/** Display unit preferences, stored in the project file (settings.units). */
export type DisplayUnits = { [K in QuantityKind]: UnitSetting<K> };

type UnitChoice = { [K in QuantityKind]: UnitOf<DimOf<K>> };
export function displayUnitsFrom(units: UnitChoice): DisplayUnits {
  return Object.fromEntries(QUANTITY_KIND_LIST.map(k => [k, { unit: units[k], digits: defaultDigits(k, units[k]) }])) as DisplayUnits;
}

export type UnitPresetId = 'SI-kN-m' | 'SI-N-mm' | 'MKS-tf-m';
export const UNIT_PRESETS: Record<UnitPresetId, { label: string; units: DisplayUnits }> = {
  'SI-kN-m': {
    label: 'SI (kN, m, MPa)',
    units: displayUnitsFrom({
      structureLength: 'm', angle: 'deg',
      sectionLength: 'mm', sectionArea: 'cm²', sectionModulus: 'cm³', sectionInertia: 'cm⁴',
      displacement: 'mm', force: 'kN', moment: 'kN·m', lineLoad: 'kN/m', areaLoad: 'kN/m²',
      stress: 'MPa', density: 'kg/m³', volume: 'm³', mass: 'kg',
    }),
  },
  'SI-N-mm': {
    label: 'SI (N, mm, MPa)',
    units: displayUnitsFrom({
      structureLength: 'mm', angle: 'deg',
      sectionLength: 'mm', sectionArea: 'mm²', sectionModulus: 'mm³', sectionInertia: 'mm⁴',
      displacement: 'mm', force: 'N', moment: 'N·mm', lineLoad: 'N/mm', areaLoad: 'MPa',
      stress: 'MPa', density: 'kg/m³', volume: 'mm³', mass: 'kg',
    }),
  },
  'MKS-tf-m': {
    label: 'MKS ไทย (tf, m, ksc)',
    units: displayUnitsFrom({
      structureLength: 'm', angle: 'deg',
      sectionLength: 'cm', sectionArea: 'cm²', sectionModulus: 'cm³', sectionInertia: 'cm⁴',
      displacement: 'mm', force: 'tf', moment: 'tf·m', lineLoad: 'tf/m', areaLoad: 'tf/m²',
      stress: 'ksc', density: 'kg/m³', volume: 'm³', mass: 'kg',
    }),
  },
};

export const DEFAULT_DISPLAY_UNITS: DisplayUnits = UNIT_PRESETS['SI-kN-m'].units;

/** Which preset the settings match exactly (units and digits), or null for a custom set. */
export function matchPreset(u: DisplayUnits): UnitPresetId | null {
  for (const [id, p] of Object.entries(UNIT_PRESETS) as [UnitPresetId, { units: DisplayUnits }][]) {
    if (QUANTITY_KIND_LIST.every(k => u[k]?.unit === p.units[k].unit && u[k]?.digits === p.units[k].digits)) return id;
  }
  return null;
}

/**
 * Apply a preset without losing extension data (review M06): keys of `units` that are not quantity
 * kinds, and extra keys inside each kind's {unit, digits}, are kept; only unit and digits change.
 */
export function applyUnitPreset(units: DisplayUnits, preset: DisplayUnits): DisplayUnits {
  const out = { ...units } as Record<string, unknown>;
  for (const k of QUANTITY_KIND_LIST) out[k] = { ...(units[k] as object | undefined), unit: preset[k].unit, digits: preset[k].digits };
  return out as DisplayUnits;
}

/**
 * v2 → v3 migration of settings.units (mirrored in engine/civilverse_engine/units.py).
 * v2 stored one unit per dimension. Kinds that existed in v2 keep the user's unit;
 * new kinds get a unit consistent with it. Unknown keys are kept; an invalid v2
 * unit is copied unchanged so schema validation still rejects it.
 */
const V2_DIMS = ['length', 'force', 'stress', 'mass', 'angle', 'moment', 'area', 'volume', 'density'];
const own = (o: Record<string, string>, k: unknown, fallback: string) => (typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : fallback);
export function migrateDisplayUnitsV2(old: unknown): unknown {
  if (!old || typeof old !== 'object' || Array.isArray(old)) return old;
  const o = old as Record<string, unknown>;
  const pick = (kind: QuantityKind, unit: unknown) => (unit === undefined ? undefined : { unit, digits: typeof unit === 'string' ? defaultDigits(kind, unit) : 3 });
  const next: Record<string, unknown> = {
    structureLength: pick('structureLength', o.length),
    angle: pick('angle', o.angle),
    sectionLength: pick('sectionLength', 'mm'),
    sectionArea: pick('sectionArea', o.area),
    sectionModulus: pick('sectionModulus', own({ 'mm²': 'mm³', 'cm²': 'cm³', 'm²': 'cm³' }, o.area, 'cm³')),
    sectionInertia: pick('sectionInertia', own({ 'mm²': 'mm⁴', 'cm²': 'cm⁴', 'm²': 'cm⁴' }, o.area, 'cm⁴')),
    displacement: pick('displacement', 'mm'),
    force: pick('force', o.force),
    moment: pick('moment', o.moment),
    lineLoad: pick('lineLoad', own({ N: 'N/mm', kN: 'kN/m', kgf: 'kgf/m', tf: 'tf/m' }, o.force, 'kN/m')),
    areaLoad: pick('areaLoad', own({ N: 'MPa', kN: 'kN/m²', kgf: 'kgf/m²', tf: 'tf/m²' }, o.force, 'kN/m²')),
    stress: pick('stress', o.stress),
    density: pick('density', o.density),
    volume: pick('volume', o.volume),
    mass: pick('mass', o.mass),
  };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  for (const k of Object.keys(o)) if (!V2_DIMS.includes(k) && !(k in next)) next[k] = o[k];
  return next;
}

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
