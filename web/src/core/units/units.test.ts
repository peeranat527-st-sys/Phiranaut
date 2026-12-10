import { describe, expect, it } from 'vitest';
import {
  convert, defaultDigits, fromCanonical, isUnit, kindDim, matchPreset, migrateDisplayUnitsV2, parseQuantity, QUANTITY_KIND_LIST,
  STANDARD_GRAVITY, toCanonical, UNIT_PRESETS, UNIT_TABLE, unitsOf, type Dimension,
} from './units';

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
    for (const dim of Object.keys(UNIT_TABLE) as Dimension[]) {
      for (const u of unitsOf(dim)) expect(fromCanonical(dim, toCanonical(dim, 123.456, u as never), u as never)).toBeCloseTo(123.456, 9);
    }
  });

  it('schema v3 units: line load, area load, inertia (hand checks)', () => {
    expect(convert('forcePerLength', 1, 'kN/m', 'N/mm')).toBe(1);
    expect(convert('forcePerLength', 1, 'tf/m', 'kN/m')).toBeCloseTo(9.80665, 12);
    expect(convert('forcePerLength', 1000, 'kgf/m', 'tf/m')).toBeCloseTo(1, 12);
    expect(convert('forcePerLength', 1000, 'N/m', 'kN/m')).toBeCloseTo(1, 12);
    expect(convert('stress', 2.4, 'kN/m²', 'kPa')).toBeCloseTo(2.4, 12);
    expect(convert('stress', 1000, 'kgf/m²', 'tf/m²')).toBeCloseTo(1, 12);
    expect(convert('stress', 1, 'tf/m²', 'kN/m²')).toBeCloseTo(9.80665, 12);
    expect(toCanonical('inertia', 1, 'cm⁴')).toBe(1e4);
    // 300 × 600 rect: I = b h³ / 12 = 5.4e9 mm⁴ = 540000 cm⁴ = 0.0054 m⁴
    expect(fromCanonical('inertia', (300 * 600 ** 3) / 12, 'cm⁴')).toBeCloseTo(540000, 6);
    expect(fromCanonical('inertia', (300 * 600 ** 3) / 12, 'm⁴')).toBeCloseTo(0.0054, 15);
  });
});

describe('display units by quantity kind (schema v3)', () => {
  it('every preset uses a valid unit and digits for every kind', () => {
    for (const p of Object.values(UNIT_PRESETS)) {
      for (const k of QUANTITY_KIND_LIST) {
        expect(isUnit(kindDim(k), p.units[k].unit), `${p.label} ${k}`).toBe(true);
        expect(p.units[k].digits).toBe(defaultDigits(k, p.units[k].unit));
      }
    }
  });

  it('structure and section lengths are separate (ETABS-style)', () => {
    const u = UNIT_PRESETS['SI-kN-m'].units;
    expect(u.structureLength.unit).toBe('m');
    expect(u.sectionLength.unit).toBe('mm');
    expect(UNIT_PRESETS['MKS-tf-m'].units.sectionLength.unit).toBe('cm');
  });

  it('displacement gets 2 more decimals than a plain length', () => {
    expect(defaultDigits('sectionLength', 'mm')).toBe(1);
    expect(defaultDigits('displacement', 'mm')).toBe(3);
    expect(defaultDigits('stress', 'no-such-unit')).toBe(3);
  });

  it('matchPreset recognises presets and custom sets', () => {
    expect(matchPreset(UNIT_PRESETS['MKS-tf-m'].units)).toBe('MKS-tf-m');
    const custom = structuredClone(UNIT_PRESETS['SI-kN-m'].units);
    custom.sectionLength = { unit: 'cm', digits: 2 };
    expect(matchPreset(custom)).toBeNull();
    custom.sectionLength = { unit: 'mm', digits: 4 };
    expect(matchPreset(custom)).toBeNull();
  });

  it('v2 → v3 migration keeps the chosen units and derives the new kinds', () => {
    const v2 = { length: 'm', force: 'tf', stress: 'ksc', mass: 'kg', angle: 'deg', moment: 'tf·m', area: 'cm²', volume: 'm³', density: 'kg/m³', vendor: 'x' };
    const v3 = migrateDisplayUnitsV2(v2) as Record<string, { unit: string; digits: number }>;
    expect(v3.structureLength).toEqual({ unit: 'm', digits: 3 });
    expect(v3.sectionLength).toEqual({ unit: 'mm', digits: 1 });
    expect(v3.sectionArea.unit).toBe('cm²');
    expect(v3.sectionInertia.unit).toBe('cm⁴');
    expect(v3.lineLoad.unit).toBe('tf/m');
    expect(v3.areaLoad.unit).toBe('tf/m²');
    expect(v3.stress).toEqual({ unit: 'ksc', digits: 1 });
    expect(v3.vendor).toBe('x'); // unknown key kept
    expect('length' in v3).toBe(false);
    // an invalid v2 unit is copied, not replaced, so the file is still rejected
    expect((migrateDisplayUnitsV2({ ...v2, force: 'toString' }) as Record<string, { unit: string }>).force.unit).toBe('toString');
    expect((migrateDisplayUnitsV2({ ...v2, force: 'toString' }) as Record<string, { unit: string }>).lineLoad.unit).toBe('kN/m');
    expect(migrateDisplayUnitsV2(null)).toBeNull();
  });

  it('parses user text', () => {
    expect(parseQuantity('length', '3.5', 'm')).toBe(3500);
    expect(parseQuantity('length', 'abc', 'm')).toBeNull();
  });
});
