import { describe, expect, it } from 'vitest';
import { convert, fromCanonical, isUnit, parseQuantity, STANDARD_GRAVITY, toCanonical, unitsOf } from './units';

describe('unit conversion', () => {
  it('length', () => {
    expect(toCanonical('length', 3, 'm')).toBe(3000);
    expect(toCanonical('length', 25, 'cm')).toBe(250);
    expect(convert('length', 4500, 'mm', 'm')).toBeCloseTo(4.5, 12);
  });

  it('force: kgf and tf use standard gravity', () => {
    expect(toCanonical('force', 1, 'kgf')).toBeCloseTo(9.80665, 12);
    expect(toCanonical('force', 1, 'tf')).toBeCloseTo(9806.65, 9);
    expect(convert('force', 1, 'tf', 'kN')).toBeCloseTo(9.80665, 12);
    expect(convert('force', 1000, 'kgf', 'tf')).toBeCloseTo(1, 12);
  });

  it('mass and force are different dimensions (kg ≠ kgf, tonne ≠ tf)', () => {
    expect(isUnit('mass', 'kg')).toBe(true);
    expect(isUnit('mass', 'kgf')).toBe(false);
    expect(isUnit('force', 'kg')).toBe(false);
    expect(isUnit('mass', 'tf')).toBe(false);
    expect(isUnit('force', 'tonne')).toBe(false);
    expect(unitsOf('mass')).toEqual(['kg', 'tonne']);
    expect(toCanonical('mass', 1, 'tonne')).toBe(1000);
    // @ts-expect-error kgf is not a mass unit
    expect(() => toCanonical('mass', 1, 'kgf')).toThrow();
    // @ts-expect-error tonne is not a force unit
    expect(() => toCanonical('force', 1, 'tonne')).toThrow();
  });

  it('stress: ksc = kgf/cm²', () => {
    expect(toCanonical('stress', 1, 'ksc')).toBeCloseTo(0.0980665, 12);
    expect(convert('stress', 240, 'ksc', 'MPa')).toBeCloseTo(23.536, 3);
    expect(convert('stress', 1, 'MPa', 'Pa')).toBeCloseTo(1e6, 6);
  });

  it('moment, area, volume, angle, density', () => {
    expect(toCanonical('moment', 1, 'kN·m')).toBe(1e6);
    expect(convert('moment', 1, 'tf·m', 'kN·m')).toBeCloseTo(STANDARD_GRAVITY, 12);
    expect(convert('moment', 1, 'kgf·m', 'N·m')).toBeCloseTo(STANDARD_GRAVITY, 12);
    expect(toCanonical('area', 1, 'cm²')).toBe(100);
    expect(toCanonical('area', 1, 'm²')).toBe(1e6);
    expect(toCanonical('volume', 1, 'm³')).toBe(1e9);
    expect(toCanonical('angle', 180, 'deg')).toBeCloseTo(Math.PI, 15);
    expect(toCanonical('density', 2.4, 'tonne/m³')).toBeCloseTo(2400, 9);
  });

  it('round trip for every unit', () => {
    for (const dim of ['length', 'force', 'stress', 'mass', 'angle', 'moment', 'area', 'volume', 'density'] as const) {
      for (const u of unitsOf(dim)) expect(fromCanonical(dim, toCanonical(dim, 123.456, u as never), u as never)).toBeCloseTo(123.456, 9);
    }
  });

  it('parses user text', () => {
    expect(parseQuantity('length', '3.5', 'm')).toBe(3500);
    expect(parseQuantity('length', 'abc', 'm')).toBeNull();
  });
});
