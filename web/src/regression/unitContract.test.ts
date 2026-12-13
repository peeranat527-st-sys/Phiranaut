/**
 * Engineering foundation audit (Part 3): TS ↔ Python UNIT contract.
 * The factor tables, every conversion to and from canonical, round trips, the mass → weight helpers
 * and the rejected inputs are written to samples/unit-contract.json; engine/tests/test_unit_contract.py
 * must reproduce every number exactly (same IEEE-754 operations in the same order).
 * Regenerate with:  $env:UPDATE_SAMPLES=1; npx vitest run unitContract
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
  it('every finite non-extreme conversion round-trips', () => {
    for (const c of data.conversions) if (c.roundTrip !== 'error' && Math.abs(c.value) < 1e200 && Math.abs(c.value) > 1e-200) expect(c.roundTrip as number, `${c.dim} ${c.unit}`).toBeCloseTo(c.value, 9);
  });
  it('samples/unit-contract.json is up to date', () => {
    const text = JSON.stringify(data, null, 1) + '\n';
    if (process.env.UPDATE_SAMPLES || !existsSync(file)) writeFileSync(file, text, 'utf8');
    expect(readFileSync(file, 'utf8')).toBe(text);
  });
});
