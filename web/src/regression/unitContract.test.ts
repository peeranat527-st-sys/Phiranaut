/**
 * Engineering foundation audit (Part 3): TS ↔ Python UNIT contract.
 * The factor tables, every conversion to and from canonical, round trips, the mass → weight helpers
 * and the rejected inputs are written to samples/unit-contract.json; engine/tests/test_unit_contract.py
 * must reproduce every number exactly (same IEEE-754 operations in the same order).
 * Regenerate ONLY on purpose:  $env:UPDATE_SAMPLES='1'; npx vitest run unitContract   (then review `git diff samples/`)
 * A normal run never writes the file: a missing or different fixture FAILS (review F2-O04).
 * HAND is an independent check: values worked out by hand from unit definitions, not produced by units.ts.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CANONICAL, convert, fromCanonical, STANDARD_GRAVITY, toCanonical, UNIT_TABLE, unitsOf, unitWeightFromDensity, weightFromMass, type Dimension,
} from '../core/units/units';

const file = resolve(dirname(fileURLToPath(import.meta.url)), '../../../samples/unit-contract.json');
const VALUES = [1, 123.456, -0.001, 2400, 1e-300, 1e300];
/** ordinary engineering magnitudes: every conversion of these MUST succeed and round-trip (never skipped) */
const NORMAL = [1, 123.456, -0.001, 2400];

/** Hand-calculated: 1 [unit] = expected [canonical]. g = 9.80665 m/s² (kgf, tf by definition). */
const HAND: [Dimension, string, number][] = [
  ['force', 'kgf', 9.80665], ['force', 'tf', 9806.65], ['force', 'kN', 1000],
  ['moment', 'kN·m', 1e6], ['moment', 'tf·m', 9.80665e6], ['moment', 'kgf·m', 9806.65],
  ['stress', 'ksc', 0.0980665], ['stress', 'tf/m²', 0.00980665], ['stress', 'kN/m²', 0.001], ['stress', 'kgf/m²', 9.80665e-6],
  ['forcePerLength', 'kN/m', 1], ['forcePerLength', 'tf/m', 9.80665], ['forcePerLength', 'kgf/m', 0.00980665],
  ['unitWeight', 'kN/m³', 1e-6], ['unitWeight', 'kgf/m³', 9.80665e-9], ['unitWeight', 'tf/m³', 9.80665e-6],
  ['subgradeModulus', 'kgf/cm³', 0.00980665], ['subgradeModulus', 'kN/m³', 1e-6],
  ['translationalStiffness', 'kN/m', 1], ['translationalStiffness', 'kgf/cm', 0.980665], ['translationalStiffness', 'tf/m', 9.80665],
  ['rotationalStiffness', 'kN·m/rad', 1e6], ['rotationalStiffness', 'kgf·m/rad', 9806.65], ['rotationalStiffness', 'tf·m/rad', 9.80665e6],
  ['massPerLength', 'kg/m', 0.001], ['massPerLength', 'tonne/m', 1], ['massPerArea', 'kg/m²', 1e-6], ['massPerArea', 'tonne/m²', 0.001],
  ['massMomentOfInertia', 'kg·m²', 1e6], ['massMomentOfInertia', 'tonne·m²', 1e9],
  ['temperatureChange', 'K', 1], ['thermalExpansion', '1/K', 1], ['angle', 'deg', Math.PI / 180],
  ['length', 'm', 1000], ['area', 'm²', 1e6], ['volume', 'm³', 1e9], ['mass', 'tonne', 1000], ['density', 'tonne/m³', 1000],
];
type Out = number | 'error';
const tryNum = (f: () => number): Out => { try { return f(); } catch { return 'error'; } };

function build() {
  const dims = Object.keys(UNIT_TABLE) as Dimension[];
  const conversions: { dim: string; unit: string; value: number; toCanonical: Out; fromCanonical: Out; roundTrip: Out }[] = [];
  for (const dim of dims) for (const unit of unitsOf(dim)) for (const value of VALUES) {
    const t = tryNum(() => toCanonical(dim, value, unit as never));
    conversions.push({ dim, unit, value, toCanonical: t, fromCanonical: tryNum(() => fromCanonical(dim, value, unit as never)), roundTrip: t === 'error' ? 'error' : tryNum(() => fromCanonical(dim, t, unit as never)) });
  }
  const g = STANDARD_GRAVITY;
  const physics = [
    { name: 'weight of 1000 kg at standard gravity (N)', f: 'weightFromMass', args: [1000, g], result: tryNum(() => weightFromMass(1000, g)) },
    { name: 'weight of 1000 kg at g = 9.81 (analysis gravity differs from the unit constant)', f: 'weightFromMass', args: [1000, 9.81], result: tryNum(() => weightFromMass(1000, 9.81)) },
    { name: 'unit weight of concrete 2400 kg/m³ at standard gravity (N/mm³)', f: 'unitWeightFromDensity', args: [2400, g], result: tryNum(() => unitWeightFromDensity(2400, g)) },
    { name: 'unit weight of steel 7850 kg/m³ at standard gravity (N/mm³)', f: 'unitWeightFromDensity', args: [7850, g], result: tryNum(() => unitWeightFromDensity(7850, g)) },
    { name: 'gravity 0 rejected', f: 'weightFromMass', args: [1000, 0], result: tryNum(() => weightFromMass(1000, 0)) },
    { name: 'negative gravity rejected', f: 'unitWeightFromDensity', args: [2400, -9.8], result: tryNum(() => unitWeightFromDensity(2400, -9.8)) },
    // review F2-O03: physical magnitudes — direction belongs to the load, never to mass or density
    { name: 'negative mass rejected', f: 'weightFromMass', args: [-1, 9.81], result: tryNum(() => weightFromMass(-1, 9.81)) },
    { name: 'zero mass weighs 0 N', f: 'weightFromMass', args: [0, 9.81], result: tryNum(() => weightFromMass(0, 9.81)) },
    { name: 'negative zero mass weighs +0 N', f: 'weightFromMass', args: [-0, 9.81], result: tryNum(() => weightFromMass(-0, 9.81)) },
    { name: 'negative density rejected', f: 'unitWeightFromDensity', args: [-2400, 9.81], result: tryNum(() => unitWeightFromDensity(-2400, 9.81)) },
    { name: 'zero density rejected (schema requires density > 0)', f: 'unitWeightFromDensity', args: [0, 9.81], result: tryNum(() => unitWeightFromDensity(0, 9.81)) },
    { name: 'mass overflow rejected', f: 'weightFromMass', args: [1e308, 9.81], result: tryNum(() => weightFromMass(1e308, 9.81)) },
  ];
  const rejected = [
    { name: 'kg is not a force unit', dim: 'force', unit: 'kg', value: 1 },
    { name: 'kgf is not a mass unit', dim: 'mass', unit: 'kgf', value: 1 },
    { name: 'tonne is not a force unit', dim: 'force', unit: 'tonne', value: 1 },
    { name: 'tf is not a mass unit', dim: 'mass', unit: 'tf', value: 1 },
    { name: 'kg/m³ (mass density) is not a unit weight', dim: 'unitWeight', unit: 'kg/m³', value: 1 },
    { name: 'kN/m³ (unit weight) is not a mass density', dim: 'density', unit: 'kN/m³', value: 1 },
    { name: 'prototype name is not a unit', dim: 'length', unit: 'toString', value: 1 },
  ].map(c => ({ ...c, result: tryNum(() => toCanonical(c.dim as Dimension, c.value, c.unit as never)) }));
  return { generatedBy: 'web/src/regression/unitContract.test.ts', standardGravity: g, canonical: CANONICAL, table: UNIT_TABLE, conversions, physics, rejected };
}

describe('TS ↔ Python unit contract file', () => {
  const data = build();
  it('hand checks: mass is not force, unit weight is density × g', () => {
    expect(convert('force', 1, 'kgf', 'N')).toBe(9.80665);
    expect(convert('unitWeight', 24, 'kN/m³', 'N/mm³')).toBeCloseTo(2.4e-5, 18);
    expect(unitWeightFromDensity(2400, STANDARD_GRAVITY)).toBeCloseTo(convert('unitWeight', 2400, 'kgf/m³', 'N/mm³'), 18); // 2400 kg/m³ weighs 2400 kgf/m³
    expect(weightFromMass(1000, STANDARD_GRAVITY)).toBeCloseTo(toCanonical('force', 1, 'tf'), 9); // 1 tonne weighs 1 tf
    expect(convert('translationalStiffness', 1, 'kN/m', 'N/mm')).toBe(1);
    expect(convert('subgradeModulus', 1, 'kgf/cm³', 'kN/m³')).toBeCloseTo(9806.65, 9);
    expect(convert('rotationalStiffness', 1, 'tf·m/rad', 'kN·m/rad')).toBeCloseTo(9.80665, 12);
    expect(convert('massPerLength', 7.85, 'kg/m', 'kg/mm')).toBeCloseTo(0.00785, 15);
    for (const r of data.rejected) expect(r.result, r.name).toBe('error');
  });
  it('every ordinary value converts and round-trips (errors are failures, not skips)', () => {
    const normal = data.conversions.filter(c => NORMAL.includes(c.value));
    expect(normal.length).toBe(NORMAL.length * data.conversions.length / VALUES.length);
    for (const c of normal) {
      const at = `${c.dim} ${c.unit} ${c.value}`;
      expect(c.toCanonical, at).not.toBe('error');
      expect(c.fromCanonical, at).not.toBe('error');
      expect(c.roundTrip, at).not.toBe('error');
      expect(Math.abs((c.roundTrip as number) - c.value), at).toBeLessThanOrEqual(Math.abs(c.value) * 1e-12);
    }
  });
  it('matches independent hand-calculated factors', () => {
    for (const [dim, unit, expected] of HAND) {
      const got = toCanonical(dim, 1, unit as never);
      expect(Math.abs(got - expected), `1 ${unit} = ${expected} ${CANONICAL[dim]}`).toBeLessThanOrEqual(Math.abs(expected) * 1e-12);
    }
  });
  it('physical magnitudes: no negative mass/density, explicit zero policy', () => {
    const r = Object.fromEntries(data.physics.map(p => [p.name, p.result]));
    expect(r['negative mass rejected']).toBe('error');
    expect(r['negative density rejected']).toBe('error');
    expect(r['zero density rejected (schema requires density > 0)']).toBe('error');
    expect(r['mass overflow rejected']).toBe('error');
    expect(r['zero mass weighs 0 N']).toBe(0);
    expect(Object.is(r['negative zero mass weighs +0 N'], 0)).toBe(true);
    // generic conversion still keeps signs: forces, moments and coordinates can be negative
    expect(convert('force', -1, 'kgf', 'N')).toBe(-9.80665);
  });
  it('samples/unit-contract.json is up to date (a normal run never writes it)', () => {
    const text = JSON.stringify({ ...data, hand: HAND }, null, 1) + '\n';
    if (process.env.UPDATE_SAMPLES === '1') writeFileSync(file, text, 'utf8');
    expect(existsSync(file), `missing ${file} — regenerate on purpose with UPDATE_SAMPLES='1'`).toBe(true);
    expect(readFileSync(file, 'utf8')).toBe(text);
  });
});
