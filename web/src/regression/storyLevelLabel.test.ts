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
    expect(formatStoryLevel(5)).toMatch(/^\+0\.0[01] m$/); // 0.005 m: binary rounding may give 0.00 or 0.01, never a sign error
    expect(formatStoryLevel(-12345)).toBe('-12.35 m');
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
