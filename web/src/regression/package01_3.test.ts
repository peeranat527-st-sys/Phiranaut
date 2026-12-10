/**
 * Package 01.3 — display units per quantity kind (ETABS-style), schema v3.
 * Hand checks: canonical units are N, mm, MPa (unchanged).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { parseProjectWithReport, serializeProject } from '../core/model/serialize';
import { UNIT_PRESETS } from '../core/units/units';
import { validateProject } from '../core/validation/validate';
import { useApp } from '../store/store';
import { du, fmt, fromInput, toInput } from '../ui/format';

const setPreset = (id: keyof typeof UNIT_PRESETS) =>
  useApp.getState().apply('preset', q => ({ ...q, settings: { ...q.settings, units: structuredClone(UNIT_PRESETS[id].units) } }));

describe('Package 01.3: units by quantity kind', () => {
  beforeEach(() => useApp.getState().load(buildDemoProject(), null, 'reset'));

  it('BUG: section size "300" is 300 mm, not 300 m, while the building is in metres', () => {
    setPreset('SI-kN-m');
    expect(du('structureLength')).toBe('m');
    expect(du('sectionLength')).toBe('mm');
    expect(fromInput('sectionLength', '300')).toBe(300); // mm, canonical
    expect(fromInput('structureLength', '300')).toBe(300_000); // the old behaviour for section sizes
    expect(toInput('sectionLength', 300)).toBe('300'); // default shown in the Section dialog
  });

  it('MKS preset: sections in cm, building in m, loads in tf', () => {
    setPreset('MKS-tf-m');
    expect(fromInput('sectionLength', '30')).toBe(300);
    expect(fromInput('structureLength', '4.5')).toBe(4500);
    expect(fmt('lineLoad', 9.80665)).toBe('1.000 tf/m'); // 1 tf/m = 9.80665 N/mm
    expect(fmt('stress', 24)).toBe('244.7 ksc'); // 24 MPa / 0.0980665 = 244.73 ksc
  });

  it('decimal places come from the settings of each kind', () => {
    setPreset('SI-kN-m');
    expect(fmt('structureLength', 4500)).toBe('4.500 m');
    expect(fmt('sectionInertia', (300 * 600 ** 3) / 12)).toBe('540000.0 cm⁴');
    useApp.getState().apply('digits', q => ({ ...q, settings: { ...q.settings, units: { ...q.settings.units, structureLength: { unit: 'm', digits: 1 } } } }));
    expect(fmt('structureLength', 4500)).toBe('4.5 m');
    expect(fmt('displacement', 2.3456)).toBe('2.346 mm'); // displacement keeps 3 decimals in mm
  });

  it('changing display units never changes stored values', () => {
    const before = serializeProject(useApp.getState().project);
    setPreset('MKS-tf-m');
    setPreset('SI-N-mm');
    const after = useApp.getState().project;
    const strip = (t: string) => { const j = JSON.parse(t); delete j.settings; return JSON.stringify(j); };
    expect(strip(serializeProject(after))).toBe(strip(before));
  });

  it('a saved v3 file round-trips with its unit settings', () => {
    setPreset('MKS-tf-m');
    useApp.getState().apply('custom', q => ({ ...q, settings: { ...q.settings, units: { ...q.settings.units, sectionLength: { unit: 'mm', digits: 0 } } } }));
    const r = parseProjectWithReport(serializeProject(useApp.getState().project));
    expect(r.migratedFrom).toBeNull();
    expect(r.project.settings.units.sectionLength).toEqual({ unit: 'mm', digits: 0 });
    expect(r.project.settings.units.force.unit).toBe('tf');
    expect(validateProject(r.project).filter(i => i.code === 'INCONSISTENT_UNITS')).toEqual([]);
  });

  it('validation reports a bad unit setting once per kind', () => {
    const p = structuredClone(useApp.getState().project);
    (p.settings.units as Record<string, unknown>).force = { unit: 'lbf', digits: 3 };
    (p.settings.units as Record<string, unknown>).moment = { unit: 'kN·m', digits: 99 };
    expect(validateProject(p).filter(i => i.code === 'INCONSISTENT_UNITS').length).toBe(2);
  });
});
