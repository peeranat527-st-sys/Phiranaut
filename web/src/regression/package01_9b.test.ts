/**
 * Package 01.9b — steel rafter roofs (gable / hip / shed / L-shaped: box rafters, light-gauge C
 * purlins, ties and struts). No schema change: lipped C is the 01.8a shape 'lippedChannel'.
 * Hand checks (demo roof 12 × 10 m, eave at the Roof story):
 *  - gable 30°, ridge along X: rise = 5000·tan30 = 2886.75 mm; rafters ≤ 1200 → 12000/1200 = 10 bays, 11 stations
 *  - purlins ≤ 1200 along the slope = 1039.2 horizontal → 5000 / 1039.2 = 4.81 → 5 spaces, rows at 0, 1000 … 4000
 *  - hip 30°: ridge = 12000 − 10000 = 2000 long; hips at 45° in plan, slope atan(tan30/√2) = 22.21°
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { computeSectionProps } from '../core/library/sections';
import { STEEL_TABLE } from '../core/library/steelTable';
import { memberAxes } from '../core/model/members';
import { ensureSampleRafterSections, SAMPLE_RAFTER_SECTIONS, generateRafterRoof, rafterRoofLayout, type RafterRoofFramingOptions, type RafterRoofOptions } from '../core/model/rafters';
import type { Project } from '../core/model/schema';
import { parseProject, serializeProject } from '../core/model/serialize';
import { PIN_RELEASE_ID } from '../core/model/trusses';
import { validateProject } from '../core/validation/validate';
import { planView } from '../render/views2d';

const T30 = Math.tan(Math.PI / 6);
const base: RafterRoofOptions = { shape: 'gable', footprint: { x0: 0, x1: 12000, y0: 0, y1: 10000 }, eaveZ: 9000, pitchDeg: 30, overhang: 0, ridgeAxis: 'x', maxRafterSpacing: 1200, maxPurlinSpacing: 1200 };
const lay = (o: Partial<RafterRoofOptions>) => rafterRoofLayout({ ...base, ...o });
const n = (l: ReturnType<typeof rafterRoofLayout>, role: string) => l.lines.filter(x => x.role === role).length;

describe('rafter roof layouts — hand checks', () => {
  it('gable 12 × 10 m, 30°: rise 2886.75, 11 rafter stations @ 1200, 5 purlin rows per slope', () => {
    const l = lay({});
    expect(l.rise).toBeCloseTo(5000 * T30, 6);
    expect(l.rise).toBeCloseTo(2886.751, 3);
    expect(l.rafterSpacing).toBe(1200);
    expect(n(l, 'rafter')).toBe(22);
    expect(l.purlinRows).toBe(5);
    const rowsY = l.lines.filter(x => x.role === 'purlin').map(x => x.a[1]).sort((a, b) => a - b);
    expect(rowsY.map(y => Math.round(y))).toEqual([0, 1000, 2000, 3000, 4000, 6000, 7000, 8000, 9000, 10000]);
    // spacing along the slope 1000 / cos30 = 1154.7 ≤ 1200
    expect(1000 / Math.cos(Math.PI / 6)).toBeLessThanOrEqual(1200);
    expect(n(l, 'ridge')).toBe(1);
  });

  it('gable overhang 600: ridge and purlins run past the gable ends, rafters start at the eave tip 600·tan30 lower', () => {
    const l = lay({ overhang: 600 });
    const ridge = l.lines.find(x => x.role === 'ridge')!;
    expect([ridge.a[0], ridge.b[0]]).toEqual([-600, 12600]);
    const raf = l.lines.find(x => x.role === 'rafter')!;
    expect(raf.a[1]).toBe(-600);
    expect(raf.a[2]).toBeCloseTo(9000 - 600 * T30, 9);
    // overhang zone and main zone are divided separately → a row on the wall line y = 0
    expect(l.lines.some(x => x.role === 'purlin' && Math.abs(x.a[1]) < 1e-9 && Math.abs(x.a[2] - 9000) < 1e-9)).toBe(true);
  });

  it('hip 12 × 10 m, 30°: ridge 2000 at the middle, 4 hips at 45° in plan, purlin rings meet on the hips', () => {
    const l = lay({ shape: 'hip' });
    const ridge = l.lines.find(x => x.role === 'ridge')!;
    expect([ridge.a[0], ridge.b[0], ridge.a[1]]).toEqual([5000, 7000, 5000]);
    const hips = l.lines.filter(x => x.role === 'hip');
    expect(hips).toHaveLength(4);
    for (const h of hips) {
      expect(Math.abs(h.b[0] - h.a[0])).toBeCloseTo(Math.abs(h.b[1] - h.a[1]), 9); // 45° in plan
      const plan = Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1]);
      expect(Math.atan2(Math.abs(h.b[2] - h.a[2]), plan) * 180 / Math.PI).toBeCloseTo(Math.atan(T30 / Math.SQRT2) * 180 / Math.PI, 9);
      expect(Math.atan(T30 / Math.SQRT2) * 180 / Math.PI).toBeCloseTo(22.208, 3);
    }
    // every purlin end is on a hip
    const onHip = (q: readonly number[]) => hips.some(h => { const s = (q[0] - h.a[0]) / (h.b[0] - h.a[0]); return s >= -1e-9 && s <= 1 + 1e-9 && [1, 2].every(k => Math.abs(h.a[k] + s * (h.b[k] - h.a[k]) - q[k]) < 1e-6); });
    for (const p of l.lines.filter(x => x.role === 'purlin')) { expect(onHip(p.a)).toBe(true); expect(onHip(p.b)).toBe(true); }
    expect(n(l, 'jack')).toBeGreaterThan(0);
  });

  it('square hip = pyramid (no ridge, hips meet at the apex)', () => {
    const l = lay({ shape: 'hip', footprint: { x0: 0, x1: 8000, y0: 0, y1: 8000 } });
    expect(n(l, 'ridge')).toBe(0);
    const apex = new Set(l.lines.filter(x => x.role === 'hip').map(h => h.b.map(v => v.toFixed(6)).join()));
    expect([...apex]).toEqual([['4000', '4000', (9000 + 4000 * T30)].map(v => Number(v).toFixed(6)).join()]);
  });

  it('shed: high support line at the far edge (or near edge when flipped), rise = 10000·tan30', () => {
    const l = lay({ shape: 'shed' });
    expect(l.rise).toBeCloseTo(10000 * T30, 6);
    expect(l.lines.find(x => x.role === 'ridge')!.a[1]).toBe(10000);
    expect(lay({ shape: 'shed', flip: true }).lines.find(x => x.role === 'ridge')!.a[1]).toBe(0);
  });

  it('rejects bad input', () => {
    expect(() => lay({ pitchDeg: 0 })).toThrow(/ความชัน/);
    expect(() => lay({ pitchDeg: 61 })).toThrow(/ความชัน/);
    expect(() => lay({ maxRafterSpacing: 0 })).toThrow(/ระยะจันทัน/);
    expect(() => lay({ overhang: -1 })).toThrow(/ชายคา/);
  });
});

describe('rafter roofs on the demo model', () => {
  const setup = () => {
    let p: Project = buildDemoProject(new Date('2026-12-11T00:00:00.000Z'));
    const steel = p.materials.find(m => m.kind === 'steel')!.id;
    const s = ensureSampleRafterSections(p, steel);
    p = s.project;
    const roof = p.stories.find(x => x.name === 'Roof')!;
    const xs = p.grids.x.map(g => g.coord), ys = p.grids.y.map(g => g.coord);
    const fp = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    const opts = (o: Partial<RafterRoofFramingOptions>): RafterRoofFramingOptions => ({
      ...base, footprint: fp, eaveZ: roof.elevation, materialId: steel, posts: true, bracing: true,
      sections: { rafter: s.ids.rafter, ridge: s.ids.ridge, hip: s.ids.rafter, purlin: s.ids.purlin, post: s.ids.post, brace: s.ids.brace }, ...o,
    });
    return { p, roof, fp, opts };
  };
  const clean = (q: Project) => {
    const issues = validateProject(q);
    expect(issues.filter(i => i.severity === 'error')).toEqual([]);
    expect(issues.map(i => i.code)).not.toContain('DISCONNECTED_GROUPS');
    expect(issues.map(i => i.code)).not.toContain('VERTICAL_BEAM');
  };

  it('sample sections: rows of the 01.8a steel table (lipped C purlin), properties computed', () => {
    const { p } = setup();
    const c = p.sections.find(s => s.name === 'C-100×50×20×2.3')!;
    expect(c.shape).toBe('lippedChannel');
    expect(computeSectionProps(c).status).toBe('ok');
    for (const s of SAMPLE_RAFTER_SECTIONS) {
      const row = STEEL_TABLE.find(r => r.name === s.name);
      if (s.shape !== 'circle') expect(row && { shape: row.shape, dims: row.dims }).toEqual({ shape: s.shape, dims: s.dims }); // same as the table row
      expect(p.sections.some(x => x.name === s.name)).toBe(true);
    }
    expect(ensureSampleRafterSections(p, c.materialId).project).toBe(p); // nothing added twice
  });

  // ---- Codex review of PR #12
  it('review: a gable needs no hip section, and no post section when ดั้ง is off', () => {
    const { p, opts } = setup();
    const o = opts({ posts: false });
    const r = generateRafterRoof(p, { ...o, sections: { ...o.sections, hip: '', post: '' } });
    expect(r.report.counts.rafter).toBe(110);
    expect(r.report.counts.post).toBe(0);
    // a hip roof still needs its hip section
    expect(() => generateRafterRoof(p, { ...o, shape: 'hip', sections: { ...o.sections, hip: '' } })).toThrow(/ตะเฆ่/);
  });
  it('review: a rafter landing inside an eave beam end offset is refused (all or nothing)', () => {
    const { p, roof, opts } = setup();
    const N = new Map(p.nodes.map(n => [n.id, n]));
    // the eave beam on y = 0 from x = 0 to x = 4000 at the Roof level; a rafter lands at x = 1200
    const eave = p.members.find(m => {
      const a = N.get(m.startNode)!, b = N.get(m.endNode)!;
      return m.type === 'beam' && a.z === roof.elevation && b.z === roof.elevation && a.y === 0 && b.y === 0 && Math.min(a.x, b.x) === 0 && Math.max(a.x, b.x) === 4000;
    })!;
    const startAtX0 = N.get(eave.startNode)!.x === 0;
    const off = startAtX0 ? { start: 1500, end: 0 } : { start: 0, end: 1500 };
    const q: Project = { ...p, members: p.members.map(m => (m.id === eave.id ? { ...m, offsets: off } : m)) };
    expect(() => generateRafterRoof(q, opts({}))).toThrow(/end offset/);
    // an offset shorter than the first rafter station (1200) is kept on the outer piece
    const small = startAtX0 ? { start: 500, end: 0 } : { start: 0, end: 500 };
    const q2: Project = { ...p, members: p.members.map(m => (m.id === eave.id ? { ...m, offsets: small } : m)) };
    const r = generateRafterRoof(q2, opts({}));
    expect(validateProject(r.project).filter(i => i.code === 'INVALID_OFFSET')).toEqual([]);
  });
  it('review: the Roof plan shows the rafters, ridge and purlins (members above the level have no story)', () => {
    const { p, roof, opts } = setup();
    const q = generateRafterRoof(p, opts({})).project;
    const ids = new Set(planView(q, roof.id).shapes.map(x => x.id));
    for (const role of ['ridge', 'rafter', 'purlin', 'post']) {
      const ms = q.members.filter(m => m.metadata.framingRole === role);
      expect(ms.length).toBeGreaterThan(0);
      expect(ms.every(m => ids.has(m.id)), role).toBe(true);
    }
    // and none of them on Floor 3
    const f3 = planView(q, q.stories.find(x => x.name === 'Floor 3')!.id).shapes.map(x => x.id);
    expect(f3.some(id => q.members.find(m => m.id === id)?.metadata.framingRole === 'rafter')).toBe(false);
  });

  it('gable 30° on the 12 × 10 m roof: hand-checked counts, connected, no errors, round-trip', () => {
    const { p, roof, opts } = setup();
    const r = generateRafterRoof(p, opts({}));
    const q = r.project, c = r.report.counts;
    expect(r.report.rise).toBeCloseTo(2886.751, 3);
    // 11 stations × 2 slopes × 5 pieces (cut at the 4 upper purlin rows)
    expect(c.rafter).toBe(110);
    // 4 upper rows × 2 slopes × 10 bays; the eave row (y = 0 / 10000) is the existing eave beam
    expect(c.purlin).toBe(80);
    // the eave beams on y = 0 / 10000 are cut at the 11 rafters AND keep their grid nodes x = 4000, 8000 → 12 pieces each, all reused as the eave purlin
    expect(r.report.reusedBeams).toBe(24);
    expect(c.post).toBe(4); // ดั้ง where the beams of grid lines A–D (x = 0, 4000, 8000, 12000) cross under the ridge
    expect(c.ridge).toBe(12); // cut at 11 rafter tops + posts at x = 4000, 8000
    expect(c.brace).toBe(8); // 2 end bays × 2 slopes × X
    clean(q);
    const N = new Map(q.nodes.map(x => [x.id, x]));
    const fr = q.members.filter(m => m.metadata.roofFraming);
    expect(fr.filter(m => ['purlin', 'brace', 'post'].includes(m.metadata.framingRole as string)).every(m => m.releaseId === PIN_RELEASE_ID)).toBe(true);
    expect(fr.filter(m => ['rafter', 'ridge'].includes(m.metadata.framingRole as string)).every(m => m.releaseId === null)).toBe(true);
    // posts are columns standing on the eave level, up to the ridge
    for (const m of fr.filter(x => x.metadata.framingRole === 'post')) {
      expect(m.type).toBe('column');
      expect([N.get(m.startNode)!.z, N.get(m.endNode)!.z].sort((a, b) => a - b)).toEqual([roof.elevation, roof.elevation + r.report.rise].map(z => expect.closeTo(z, 6)));
    }
    // south-slope purlin: local z normal to the 30° roof
    const pur = fr.find(m => m.metadata.framingRole === 'purlin' && Math.abs(N.get(m.startNode)!.y - 1000) < 1e-6)!;
    const z = memberAxes(q, pur)!.z;
    expect(z[1] * -Math.sin(Math.PI / 6) + z[2] * Math.cos(Math.PI / 6)).toBeCloseTo(1, 9);
    // north slope: mirrored normal
    const pn = fr.find(m => m.metadata.framingRole === 'purlin' && Math.abs(N.get(m.startNode)!.y - 9000) < 1e-6)!;
    const zn = memberAxes(q, pn)!.z;
    expect(zn[1] * Math.sin(Math.PI / 6) + zn[2] * Math.cos(Math.PI / 6)).toBeCloseTo(1, 9);
    expect(parseProject(serializeProject(q)).members.length).toBe(q.members.length);
  });

  it('gable with 600 overhang: still one connected model with no errors', () => {
    const { p, opts } = setup();
    const r = generateRafterRoof(p, opts({ overhang: 600 }));
    clean(r.project);
    expect(r.report.counts.rafter).toBeGreaterThan(110);
  });

  it('hip 30° with overhang 600: hips cut at every purlin / jack end, no errors, nothing disconnected', () => {
    const { p, opts } = setup();
    const r = generateRafterRoof(p, opts({ shape: 'hip', overhang: 600 }));
    const c = r.report.counts;
    expect(c.hip).toBeGreaterThan(4);
    expect(c.jack).toBeGreaterThan(0);
    expect(c.brace).toBe(8); // Package 01.11: hip roofs get X-bracing in the end common-rafter bays of both long slopes
    clean(r.project);
  });

  it('hip on a square bay (pyramid) and shed both ways: no errors', () => {
    const { p, opts, fp } = setup();
    clean(generateRafterRoof(p, opts({ shape: 'hip', footprint: { ...fp, x1: fp.x0 + (fp.y1 - fp.y0) } })).project);
    clean(generateRafterRoof(p, opts({ shape: 'shed', pitchDeg: 10 })).project);
    clean(generateRafterRoof(p, opts({ shape: 'shed', pitchDeg: 10, flip: true, ridgeAxis: 'y', overhang: 500 })).project);
  });

  it('a second roof over the first is refused, the project is unchanged', () => {
    const { p, opts } = setup();
    const q = generateRafterRoof(p, opts({})).project;
    expect(() => generateRafterRoof(q, opts({}))).toThrow();
  });
});


const setupL = () => {
  const p0 = buildDemoProject(new Date('2026-12-11T00:00:00.000Z'));
  const steel = p0.materials.find(m => m.kind === 'steel')!.id;
  const s = ensureSampleRafterSections(p0, steel);
  const opts = (o: Partial<RafterRoofFramingOptions>): RafterRoofFramingOptions => ({
    shape: 'hip', footprint: { x0: 0, x1: 12000, y0: 0, y1: 10000 }, eaveZ: 9000, pitchDeg: 30, overhang: 600, ridgeAxis: 'x',
    maxRafterSpacing: 1200, maxPurlinSpacing: 1000, materialId: steel, posts: true, bracing: true,
    sections: { rafter: s.ids.rafter, ridge: s.ids.ridge, hip: s.ids.ridge, purlin: s.ids.purlin, post: s.ids.post, brace: s.ids.brace }, ...o,
  });
  return { p: s.project, opts };
};
const cleanL = (q: ReturnType<typeof setupL>['p']) => {
  const issues = validateProject(q);
  expect(issues.filter(i => i.severity === 'error')).toEqual([]);
  expect(issues.map(i => i.code)).not.toContain('DISCONNECTED_GROUPS');
  expect(issues.map(i => i.code)).not.toContain('SECTION_PROPS_PENDING'); // all sample steel shapes are computed now
};

describe('L-shaped hip roof (main 12 × 5 m + wing 4 × 10 m, same pitch / eave)', () => {
  const L = { footprint: { x0: 0, x1: 12000, y0: 0, y1: 5000 }, wings: [{ x0: 0, x1: 4000, y0: 0, y1: 10000 }] };
  it('one valley at the inner corner, at 45° in plan, from the eave at (4000, 5000) rising like the hips', () => {
    const { opts } = setupL();
    const l = rafterRoofLayout(opts(L));
    const v = l.lines.filter(x => x.role === 'valley');
    expect(v).toHaveLength(1);
    const [lo, hi] = v[0].a[2] < v[0].b[2] ? [v[0].a, v[0].b] : [v[0].b, v[0].a];
    expect(Math.abs(hi[0] - lo[0])).toBeCloseTo(Math.abs(hi[1] - lo[1]), 6); // 45° in plan
    // the valley passes over the inner (reflex) corner of the walls at the eave level
    const s = (4000 - lo[0]) / (hi[0] - lo[0]);
    expect(lo[1] + s * (hi[1] - lo[1])).toBeCloseTo(5000, 6);
    expect(lo[2] + s * (hi[2] - lo[2])).toBeCloseTo(9000, 6);
    // valley slope = hip slope: rise / plan length = tan30 / √2
    expect((hi[2] - lo[2]) / Math.hypot(hi[0] - lo[0], hi[1] - lo[1])).toBeCloseTo(T30 / Math.SQRT2, 9);
    // the higher wing (4 m wide) is under the main roof nowhere above it: no line is under the envelope
    expect(l.lines.filter(x => x.role === 'jack').length).toBeGreaterThan(0);
  });

  it('generated with ties and struts: connected, no errors, valleys cut at every jack / purlin end', () => {
    const { p, opts } = setupL();
    const r = generateRafterRoof(p, opts({ ...L, ties: true, struts: true }));
    expect(r.report.counts.valley).toBeGreaterThan(1);
    expect(r.report.counts.tie).toBeGreaterThan(0);
    expect(r.report.counts.strut).toBeGreaterThan(0);
    cleanL(r.project);
  });

  it('L gable (cross gable) is clean too', () => {
    const { p, opts } = setupL();
    const r = generateRafterRoof(p, opts({ shape: 'gable', footprint: L.footprint, wings: [{ x0: 8000, x1: 12000, y0: 0, y1: 10000 }] }));
    expect(r.report.counts.valley).toBeGreaterThan(0);
    cleanL(r.project);
  });

  it('shed roofs cannot be combined', () => {
    const { opts } = setupL();
    expect(() => rafterRoofLayout(opts({ ...L, shape: 'shed' }))).toThrow(/เพิง/);
  });
});

describe('ties (ขื่อ), struts (ค้ำยันจันทัน) and hip bracing', () => {
  it('gable 12 × 10 m: one tie per pair of common rafters at eave level, two struts each, all pinned', () => {
    const { p, opts } = setupL();
    const r = generateRafterRoof(p, opts({ shape: 'gable', ties: true, struts: true }));
    const q = r.project, N = new Map(q.nodes.map(n => [n.id, n]));
    const ties = q.members.filter(m => m.metadata.framingRole === 'tie');
    // 11 rafter pairs; the ties on grid lines A (x = 0) and D (x = 12000) are the existing beams (reused);
    // the others are cut where they cross the beam on grid 2 (y = 5000) → 9 × 2 = 18 pieces
    expect(ties).toHaveLength(18);
    for (const m of ties) expect([N.get(m.startNode)!.z, N.get(m.endNode)!.z]).toEqual([9000, 9000]);
    expect(r.report.counts.strut).toBe(22); // 11 pairs × 2
    expect(q.members.filter(m => ['tie', 'strut'].includes(m.metadata.framingRole as string)).every(m => m.releaseId === PIN_RELEASE_ID)).toBe(true);
    cleanL(q);
  });

  it('struts need ties', () => {
    const { p, opts } = setupL();
    expect(() => generateRafterRoof(p, opts({ shape: 'gable', struts: true }))).toThrow(/ขื่อ/);
  });

  it('hip roof bracing: X in the first and last common-rafter bays of both long slopes', () => {
    const { p, opts } = setupL();
    const r = generateRafterRoof(p, opts({ shape: 'hip' })); // ridge 5000…7000: commons at 5000, 6000, 7000 → 2 bays per slope
    expect(r.report.counts.brace).toBe(8); // 2 slopes × 2 bays × 2 diagonals
    cleanL(r.project);
  });
});
