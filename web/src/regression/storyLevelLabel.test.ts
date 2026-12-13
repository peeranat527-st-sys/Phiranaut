/**
 * Founder decision D-14 (Master Prompt 02): story level labels in metres with an explicit unit.
 * Expected strings are written by hand from the examples in the decision.
 */
import { describe, expect, it } from 'vitest';
import { formatStoryLevel } from '../core/model/story';
import { buildDemoProject } from '../core/demo/demoModel';
import { UNIT_PRESETS } from '../core/units/units';

describe('D-14 story level labels', () => {
  it('Founder examples', () => {
    expect(formatStoryLevel(-1500)).toBe('-1.50 m'); // Foundation Level
    expect(formatStoryLevel(0)).toBe('±0.00 m'); // Ground Floor
    expect(formatStoryLevel(3200)).toBe('+3.20 m'); // Floor 2
    expect(formatStoryLevel(6400)).toBe('+6.40 m'); // Roof
  });
  it('sign follows the rounded value: no "-0.00 m" and no "+0.00 m"', () => {
    expect(formatStoryLevel(-0)).toBe('±0.00 m');
    expect(formatStoryLevel(-4)).toBe('±0.00 m');
    expect(formatStoryLevel(4)).toBe('±0.00 m');
    expect(formatStoryLevel(-12345)).toBe('-12.35 m');
  });
  // review observation 8.2: rounding policy = half away from zero at 0.01 m (10 mm), from the stored mm value
  it('half values round away from zero, the same way for every value', () => {
    expect(formatStoryLevel(5)).toBe('+0.01 m');
    expect(formatStoryLevel(-5)).toBe('-0.01 m');
    expect(formatStoryLevel(15)).toBe('+0.02 m');
    expect(formatStoryLevel(25)).toBe('+0.03 m');
    expect(formatStoryLevel(1005)).toBe('+1.01 m');
    expect(formatStoryLevel(-1005)).toBe('-1.01 m');
    expect(formatStoryLevel(4.999)).toBe('±0.00 m');
    expect(formatStoryLevel(-4.999)).toBe('±0.00 m');
    expect(formatStoryLevel(3204.9)).toBe('+3.20 m');
    expect(formatStoryLevel(3205)).toBe('+3.21 m');
  });
  it('every whole-mm level from -100 m to +100 m matches integer rounding done by hand', () => {
    const bad: string[] = [];
    for (let mm = -100000; mm <= 100000; mm++) {
      const a = Math.abs(mm), cm = (a - (a % 10)) / 10 + (a % 10 >= 5 ? 1 : 0); // integer arithmetic only
      const text = cm === 0 ? '±0.00 m' : `${mm > 0 ? '+' : '-'}${Math.floor(cm / 100)}.${String(cm % 100).padStart(2, '0')} m`;
      if (formatStoryLevel(mm) !== text) bad.push(`${mm}: ${formatStoryLevel(mm)} ≠ ${text}`);
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it('the label never changes the stored value', () => {
    const p = buildDemoProject(new Date(0));
    const before = JSON.stringify(p);
    for (const s of p.stories) formatStoryLevel(s.elevation + 5);
    expect(JSON.stringify(p)).toBe(before);
  });
  it('unrepresentable values never crash the label', () => {
    expect(formatStoryLevel(Number.NaN)).toBe('—');
    expect(formatStoryLevel(Number.POSITIVE_INFINITY)).toBe('—');
  });
  it('display units change neither the label nor the stored elevation', () => {
    const p = buildDemoProject(new Date(0));
    const before = p.stories.map(s => [s.elevation, formatStoryLevel(s.elevation)]);
    expect(before.map(b => b[1])).toEqual(['±0.00 m', '+3.00 m', '+6.00 m', '+9.00 m']);
    for (const preset of Object.values(UNIT_PRESETS)) {
      const q = { ...p, settings: { ...p.settings, units: preset.units } };
      expect(q.stories.map(s => [s.elevation, formatStoryLevel(s.elevation)])).toEqual(before);
    }
  });
});
