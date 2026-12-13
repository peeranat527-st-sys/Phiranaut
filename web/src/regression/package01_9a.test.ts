/**
 * Package 01.9a — steel roof framing (trusses, purlins, bracing). No schema change.
 * Hand checks:
 *  - every pin-jointed plane truss here (no heel, no overhang) is statically determinate:
 *    members m = 2·joints − 3
 *  - span 8 m, 30°: rise 4000·tan30 = 2309.4 mm; Pratt 4 panels → 13 members, 8 joints
 *  - auto panels: purlin spacing along the slope ≤ s: n ≥ L / (s·cosθ) (Warren: 2L / (s·cosθ))
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { memberAxes } from '../core/model/members';
import type { Project } from '../core/model/schema';
import { parseProject, serializeProject } from '../core/model/serialize';
import { ensureSampleRoofSections, generateRoofFraming, PIN_RELEASE_ID, splitBeamsAt, trussLayout, TRUSS_TYPES, type TrussLayoutOptions } from '../core/model/trusses';
import { validateProject } from '../core/validation/validate';

const T30 = Math.tan(Math.PI / 6), C30 = Math.cos(Math.PI / 6);
const lay = (o: Partial<TrussLayoutOptions>) => trussLayout({ type: 'pratt', profile: 'duo', span: 8000, pitchDeg: 30, heel: 0, panels: 4, maxPurlinSpacing: 1500, overhang: 0, ...o });
const joints = (l: ReturnType<typeof trussLayout>) => new Set(l.members.flatMap(m => [m.a, m.b].map(q => `${q[0].toFixed(3)}|${q[1].toFixed(3)}`))).size;
const count = (l: ReturnType<typeof trussLayout>, role: string) => l.members.filter(m => m.role === role).length;

describe('truss layouts — hand checks', () => {
  it('Pratt 8 m, 30°, 4 panels: 4 top + 4 bottom + 3 verticals + 2 diagonals = 13 members, 8 joints, rise 2309.4 mm', () => {
    const l = lay({});
    expect([count(l, 'top'), count(l, 'bottom'), count(l, 'vertical'), count(l, 'diagonal')]).toEqual([4, 4, 3, 2]);
    expect(joints(l)).toBe(8);
    expect(l.rise).toBeCloseTo(4000 * T30, 6);
    expect(l.rise).toBeCloseTo(2309.401, 3);
    expect(l.purlinPoints.map(q => q[0])).toEqual([0, 2000, 4000, 6000, 8000]);
  });

  it('Pratt diagonals slope down toward the middle, Howe diagonals up toward it', () => {
    const top = (m: { a: number[]; b: number[] }) => (m.a[1] > m.b[1] ? m.a : m.b), bot = (m: { a: number[]; b: number[] }) => (m.a[1] > m.b[1] ? m.b : m.a);
    for (const m of lay({ panels: 8 }).members.filter(x => x.role === 'diagonal')) expect(Math.abs(top(m)[0] - 4000)).toBeGreaterThan(Math.abs(bot(m)[0] - 4000));
    for (const m of lay({ type: 'howe', panels: 8 }).members.filter(x => x.role === 'diagonal')) expect(Math.abs(top(m)[0] - 4000)).toBeLessThan(Math.abs(bot(m)[0] - 4000));
  });

  for (const type of TRUSS_TYPES) {
    it(`${type}: statically determinate (m = 2j − 3), duo pitched, no heel`, () => {
      const l = lay({ type, panels: type === 'warren' ? 8 : type === 'fink' || type === 'kingpost' ? 0 : 6 });
      expect(l.members.length).toBe(2 * joints(l) - 3);
    });
  }
  it('mono-pitch Pratt / Howe / Warren and parallel-chord trusses are determinate too', () => {
    for (const type of ['pratt', 'howe'] as const) {
      const m = lay({ type, profile: 'mono', panels: 5, heel: 300 });
      expect(m.members.length).toBe(2 * joints(m) - 3);
      expect(m.rise).toBeCloseTo(300 + 8000 * T30, 6);
    }
    const w = lay({ type: 'warren', profile: 'mono', panels: 6, heel: 300 });
    expect(w.members.length).toBe(2 * joints(w) - 3);
    const flat = lay({ pitchDeg: 0, heel: 800, panels: 8 });
    expect(flat.members.length).toBe(2 * joints(flat) - 3);
    expect(new Set(flat.purlinPoints.map(q => q[1]))).toEqual(new Set([800]));
  });

  it('King post and Fink: fixed node layout', () => {
    const k = lay({ type: 'kingpost', panels: 0 });
    expect([count(k, 'top'), count(k, 'bottom'), count(k, 'vertical'), count(k, 'diagonal')]).toEqual([4, 2, 1, 2]);
    const f = lay({ type: 'fink', panels: 0 });
    expect([count(f, 'top'), count(f, 'bottom'), count(f, 'diagonal')]).toEqual([4, 3, 4]);
    expect(f.members.some(m => m.a[0] === 8000 / 3 || m.b[0] === 8000 / 3)).toBe(true);
    // 8 m / 4 / cos30 = 2309 mm between purlins > 1500 → warning, not a silent result
    expect(f.warnings.length).toBe(1);
  });

  it('automatic panels keep the purlin spacing along the slope ≤ the limit', () => {
    const p = lay({ panels: 0, maxPurlinSpacing: 1200 });
    expect(p.panels).toBe(8); // 8000 / (1200·cos30) = 7.70 → 8 (even)
    expect(8000 / p.panels / C30).toBeLessThanOrEqual(1200);
    expect(lay({ type: 'warren', panels: 0, maxPurlinSpacing: 1200 }).panels).toBe(16); // 15.4 → multiple of 4
  });

  it('heel and overhang', () => {
    const h = lay({ heel: 300 });
    expect(count(h, 'vertical')).toBe(5); // 3 inner + 2 end verticals
    expect(h.members.length).toBe(2 * joints(h) - 3);
    const o = lay({ overhang: 600 });
    expect(o.purlinPoints[0]).toEqual([-600, -600 * T30]);
    expect(o.purlinPoints.at(-1)![0]).toBe(8600);
  });

  it('rejects bad input', () => {
    expect(() => lay({ type: 'fink', profile: 'mono' })).toThrow(/จั่ว/);
    expect(() => lay({ pitchDeg: 0 })).toThrow(/heel/);
    expect(() => lay({ type: 'warren', panels: 6 })).toThrow(/พหุคูณของ 4/);
    expect(() => lay({ pitchDeg: 70 })).toThrow(/ความชัน/);
  });
});

describe('roof framing on the demo model', () => {
  const setup = () => {
    let p: Project = buildDemoProject(new Date('2026-12-11T00:00:00.000Z'));
    const steel = p.materials.find(m => m.kind === 'steel')!.id;
    const s = ensureSampleRoofSections(p, steel);
    p = s.project;
    const roof = p.stories.find(x => x.name === 'Roof')!;
    const xs = p.grids.x.map(g => g.coord), ys = p.grids.y.map(g => g.coord);
    const fp = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    return { p, steel, ids: s.ids, roof, fp };
  };

  it('Pratt trusses at ≤ 3 m along X over the 12 × 10 m roof: connected, no errors, no overlaps, round-trip', () => {
    const { p, steel, ids, roof, fp } = setup();
    const r = generateRoofFraming(p, {
      footprint: fp, eaveZ: roof.elevation, ridgeAxis: 'x', maxTrussSpacing: 3000, materialId: steel, bracing: true,
      layout: { type: 'pratt', profile: 'duo', pitchDeg: 25, heel: 0, panels: 0, maxPurlinSpacing: 1200, overhang: 0 },
      sections: { top: ids.chord, bottom: ids.chord, web: ids.web, purlin: ids.purlin, brace: ids.brace },
    });
    const q = r.project, rep = r.report;
    expect(rep.trusses).toBe(5); // 12 m / 3 m = 4 bays
    expect(rep.trussSpacing).toBe(3000);
    expect(rep.panels).toBe(10); // 10000 / (1200·cos25) = 9.19 → 10
    expect(rep.splitBeams.length).toBeGreaterThan(0);
    // the two end trusses sit on the RC beams of grid lines A and D: those beams are their bottom chords
    expect(rep.counts.bottom).toBe(3 * 10);
    const issues = validateProject(q);
    expect(issues.filter(i => i.severity === 'error')).toEqual([]);
    expect(issues.map(i => i.code)).not.toContain('DISCONNECTED_GROUPS');
    expect(issues.map(i => i.code)).not.toContain('VERTICAL_BEAM');
    // the beam line under the end truss at x = 0: 10 pieces, total 10 m, no overlap
    const N = new Map(q.nodes.map(n => [n.id, n]));
    const onLine = q.members.filter(m => { const a = N.get(m.startNode)!, b = N.get(m.endNode)!; return a.x === 0 && b.x === 0 && a.z === roof.elevation && b.z === roof.elevation; });
    expect(onLine).toHaveLength(10);
    expect(onLine.reduce((s, m) => s + Math.abs(N.get(m.endNode)!.y - N.get(m.startNode)!.y), 0)).toBe(10000);
    // webs, purlins and braces are pinned; chords continuous
    const fr = q.members.filter(m => m.metadata.roofFraming);
    expect(fr.filter(m => ['diagonal', 'vertical', 'purlin', 'brace'].includes(m.metadata.trussRole as string)).every(m => m.releaseId === PIN_RELEASE_ID)).toBe(true);
    expect(fr.filter(m => ['top', 'bottom'].includes(m.metadata.trussRole as string)).every(m => m.releaseId === null)).toBe(true);
    expect(q.future.endReleases.map(x => x.id)).toEqual([PIN_RELEASE_ID]);
    // a purlin on the south slope has its local z normal to the roof (25°)
    const pur = fr.find(m => m.metadata.trussRole === 'purlin' && N.get(m.startNode)!.y === 3000)!;
    const z = memberAxes(q, pur)!.z;
    expect(z[1] * -Math.sin(25 * Math.PI / 180) + z[2] * Math.cos(25 * Math.PI / 180)).toBeCloseTo(1, 9);
    expect(rep.counts.brace).toBe(8); // 2 end bays × 2 slopes × X
    expect(parseProject(serializeProject(q)).future.endReleases).toEqual(q.future.endReleases);
  });

  it('splitBeamsAt keeps the beam properties and the total length', () => {
    const { p } = setup();
    const b = p.members.find(m => m.type === 'beam')!;
    const N = new Map(p.nodes.map(n => [n.id, n]));
    const A = N.get(b.startNode)!, B = N.get(b.endNode)!;
    const r = splitBeamsAt(p, [(A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2]);
    expect(r.split).toHaveLength(1);
    const parts = r.project.members.filter(m => m.id === b.id || m.id === r.split[0]);
    expect(parts.map(m => m.sectionId)).toEqual([b.sectionId, b.sectionId]);
    expect(parts[1].metadata.splitFrom).toBe(b.id);
    expect(validateProject(r.project).filter(i => i.severity === 'error')).toEqual([]);
  });

  it('release references are validated; a truss vertical is not a VERTICAL_BEAM', () => {
    const { p } = setup();
    const b = p.members.find(m => m.type === 'beam')!;
    const bad = { ...p, members: p.members.map(m => (m.id === b.id ? { ...m, releaseId: 'R-404' } : m)) };
    expect(validateProject(bad).map(i => i.code)).toContain('INVALID_RELEASE_REF');
  });
});
