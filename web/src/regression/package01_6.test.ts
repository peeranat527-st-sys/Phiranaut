/**
 * Package 01.6 — foundations (schema v5): pile caps, spread footings, driven square and bored piles,
 * design vs as-built pile positions and the eccentricity of the pile group (geometry only).
 *
 * Hand checks
 *  - 4-pile cap, driven square 220 mm, spacing 3 × 220 = 660, edge 1 × 220 → cap 1100 × 1100;
 *    H 600 → 0.726 m³; piles 0.22² × 12 = 0.5808 m³ each; head = 0 − 600 + 75 = −525 mm
 *  - bored Ø600 × 20 m → π·0.3²·20 = 5.6549 m³
 *  - as-built offsets (+60, −40) and (+120, 0) on two of four piles → centroid shift
 *    ex = 180/4 = 45 mm, ey = −40/4 = −10 mm, e = √(45² + 10²) = 46.10 mm
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { sampleMaterials } from '../core/library/materials';
import { addSection } from '../core/library/sections';
import {
  capSizeFor, clearPilesAsBuilt, columnBaseNodes, createFootings, deleteFootings, footingEccentricity, footingVolume, foundationQuantities,
  FOUNDATION_RULES, parseAsBuiltList, pileDeviation, pileLayout, pilePlan, pileVolume, setPilesAsBuilt, toFootingLocal, updateFooting,
} from '../core/model/foundations';
import { setGrid } from '../core/model/grid';
import { generateColumns } from '../core/model/members';
import { createProject } from '../core/model/project';
import type { Project } from '../core/model/schema';
import { parseProjectWithReport, serializeProject } from '../core/model/serialize';
import { setStories } from '../core/model/story';
import { projectQuantities } from '../core/model/quantities';
import { validateProject } from '../core/validation/validate';

const D = { sectionId: 'SEC-C', materialId: 'MAT-C24' };
function frame(): Project {
  let p = createProject({ name: 'f' });
  p = { ...p, materials: sampleMaterials() };
  p = setGrid(p, 'x', [0, 6000]);
  p = setGrid(p, 'y', [0]);
  p = setStories(p, [{ name: 'Base', elevation: 0 }, { name: 'L1', elevation: 3000 }]);
  p = addSection(p, { id: 'SEC-C', name: 'C', shape: 'rect', dims: { b: 300, h: 300 }, materialId: 'MAT-C24' });
  return generateColumns(p, D);
}
const cap4 = (p: Project, nodes = columnBaseNodes(p)) => createFootings(p, nodes, { kind: 'pileCap', H: 600, materialId: 'MAT-C24', piles: { type: 'drivenSquare', size: 220, length: 12000, count: 4 } });
const codes = (p: Project) => validateProject(p).map(i => `${i.severity}:${i.code}`);

describe('pile layouts and cap size', () => {
  it('1–6 piles: centroid at the cap centre, minimum spacing = s', () => {
    for (let n = 1; n <= 6; n++) {
      const l = pileLayout(n, 660);
      expect(l).toHaveLength(n);
      expect(l.reduce((a, q) => a + q[0], 0) / n).toBeCloseTo(0, 9);
      expect(l.reduce((a, q) => a + q[1], 0) / n).toBeCloseTo(0, 9);
      let min = Infinity;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) min = Math.min(min, Math.hypot(l[i][0] - l[j][0], l[i][1] - l[j][1]));
      if (n > 1) expect(min).toBeCloseTo(660, 6);
    }
    expect(() => pileLayout(7, 660)).toThrow();
  });
  it('4 piles, s = 660, edge 220 → 1100 × 1100', () => {
    expect(capSizeFor(pileLayout(4, 660), 220)).toEqual({ B: 1100, L: 1100 });
  });
});

describe('createFootings', () => {
  it('pile caps under every column base, hand-check sizes, volumes and head level', () => {
    const r = cap4(frame());
    expect(r.footingIds).toHaveLength(2);
    expect(r.pileIds).toHaveLength(8);
    const f = r.project.footings[0];
    expect(f.size).toEqual({ B: 1100, L: 1100, H: 600 });
    expect(footingVolume(f) / 1e9).toBeCloseTo(0.726, 12);
    const q = r.project.piles[0];
    expect(pileVolume(q) / 1e9).toBeCloseTo(0.5808, 12);
    expect(q.headZ).toBe(-525);
    expect(codes(r.project).filter(c => /PILE|FOOTING/.test(c))).toEqual([]);
    const fq = foundationQuantities(r.project);
    expect(fq.footingVolume / 1e9).toBeCloseTo(1.452, 12);
    expect(fq.pileLength).toBe(96000);
  });
  it('a node with a footing is skipped; spread footing has no piles; bored pile volume', () => {
    const p = cap4(frame()).project;
    expect(cap4(p).skipped).toHaveLength(2);
    const s = createFootings(frame(), columnBaseNodes(frame()), { kind: 'spread', B: 1500, L: 1500, H: 400, materialId: 'MAT-C24' });
    expect(s.project.piles).toHaveLength(0);
    expect(() => createFootings(frame(), columnBaseNodes(frame()), { kind: 'spread', H: 400, materialId: 'MAT-C24' })).toThrow(/B × L/);
    const b = createFootings(frame(), [columnBaseNodes(frame())[0]], { kind: 'pileCap', H: 1200, materialId: 'MAT-C24', piles: { type: 'bored', size: 600, length: 20000, count: 1 } });
    expect(pileVolume(b.project.piles[0]) / 1e9).toBeCloseTo(Math.PI * 0.09 * 20, 9);
  });
});

describe('as-built pile positions', () => {
  it('offset and xy input; the pile moves to the surveyed position; design is kept', () => {
    let p = cap4(frame()).project;
    const [a, b] = p.piles;
    p = setPilesAsBuilt(p, [{ pileId: a.id, mode: 'offset', x: 60, y: -40 }, { pileId: b.id, mode: 'xy', x: b.design.x + 120, y: b.design.y }]);
    const na = p.piles.find(q => q.id === a.id)!;
    expect(na.design).toEqual(a.design);
    expect(pilePlan(na)).toMatchObject({ x: a.design.x + 60, y: a.design.y - 40 });
    expect(pileDeviation(na)!.d).toBeCloseTo(Math.hypot(60, 40), 12);
    const e = footingEccentricity(p, a.footingId!)!;
    expect(e.design!.e).toBeCloseTo(0, 9);
    expect(e.asBuilt!.ex).toBeCloseTo(45, 9);
    expect(e.asBuilt!.ey).toBeCloseTo(-10, 9);
    expect(e.asBuilt!.e).toBeCloseTo(46.0977, 3);
    expect(e.surveyed).toBe(2);
    // back to design
    const c = clearPilesAsBuilt(p, [a.id]);
    expect(c.piles.find(q => q.id === a.id)!.asBuilt).toBeNull();
  });
  it('validation: deviation over the SAMPLE tolerance, as-built outside the cap, group eccentricity', () => {
    let p = cap4(frame()).project;
    const [a, b, c, d] = p.piles;
    p = setPilesAsBuilt(p, [{ pileId: a.id, mode: 'offset', x: 120, y: 0 }]);
    expect(codes(p)).toContain('warning:PILE_AS_BUILT_DEVIATION');
    expect(codes(p)).not.toContain('warning:FOOTING_ECCENTRICITY'); // 30 mm < 75
    p = setPilesAsBuilt(p, [b, c, d].map(q => ({ pileId: q.id, mode: 'offset' as const, x: 120, y: 0 })));
    expect(codes(p)).toContain('warning:FOOTING_ECCENTRICITY'); // 120 mm
    p = setPilesAsBuilt(p, [{ pileId: a.id, mode: 'offset', x: -900, y: 0 }]);
    expect(codes(p)).toContain('warning:PILE_AS_BUILT_OUTSIDE_FOOTING');
    expect(FOUNDATION_RULES.sample).toBe(true);
  });
  it('pasted survey list: offsets, errors, comments, unit conversion', () => {
    const r = parseAsBuiltList('# survey 2026-12-11\nP-001, 60, -40\nP-002\t0.12\t0\n\nP-003 x 1\nP-004 1', 'offset', v => v * 1000);
    expect(r.inputs.map(i => [i.pileId, i.x, i.y])).toEqual([['P-001', 60000, -40000], ['P-002', 120, 0]]);
    expect(r.errors).toHaveLength(2);
    expect(() => setPilesAsBuilt(frame(), [{ pileId: 'NOPE', mode: 'xy', x: 0, y: 0 }])).toThrow(/ไม่พบเสาเข็ม/);
  });
});

describe('footing edits keep the pile group together; validation of geometry', () => {
  it('moving / rotating a cap moves design positions only; changing H keeps the head embedment', () => {
    let p = cap4(frame()).project;
    const f = p.footings[0];
    p = setPilesAsBuilt(p, [{ pileId: p.piles[0].id, mode: 'offset', x: 10, y: 0 }]);
    const before = p.piles.filter(q => q.footingId === f.id).map(q => toFootingLocal(f, q.design.x, q.design.y));
    const q = updateFooting(p, f.id, { center: { x: f.center.x + 500, y: f.center.y }, rotation: Math.PI / 6, size: { H: 800 } });
    const nf = q.footings[0];
    const after = q.piles.filter(x => x.footingId === f.id).map(x => toFootingLocal(nf, x.design.x, x.design.y));
    after.forEach((v, i) => { expect(v[0]).toBeCloseTo(before[i][0], 9); expect(v[1]).toBeCloseTo(before[i][1], 9); });
    expect(q.piles[0].asBuilt).toEqual(p.piles[0].asBuilt); // survey is a fact
    expect(q.piles[0].headZ).toBe(-725); // underside −800 + 75
  });
  it('errors and warnings', () => {
    const base = cap4(frame()).project;
    const pile = base.piles[0], f = base.footings[0];
    const bad = (patch: Partial<typeof pile>) => ({ ...base, piles: base.piles.map(q => (q.id === pile.id ? { ...q, ...patch } : q)) });
    expect(codes(bad({ headZ: 100 }))).toContain('error:PILE_HEAD_LEVEL');
    expect(codes(bad({ headZ: -700 }))).toContain('error:PILE_HEAD_LEVEL');
    expect(codes(bad({ design: { x: f.center.x + 800, y: f.center.y } }))).toContain('error:PILE_OUTSIDE_FOOTING');
    expect(codes(bad({ design: { x: f.center.x + 500, y: f.center.y + 330 } }))).toContain('warning:PILE_EDGE_DISTANCE');
    const other = base.piles[1];
    expect(codes(bad({ design: { ...other.design } }))).toContain('error:PILE_OVERLAP');
    expect(codes(bad({ design: { x: other.design.x - 400, y: other.design.y } }))).toContain('warning:PILE_SPACING');
    expect(codes(bad({ footingId: 'F-404' }))).toContain('error:PILE_FOOTING_MISSING');
    const spread = { ...base, footings: base.footings.map(x => (x.id === f.id ? { ...x, kind: 'spread' as const } : x)) };
    expect(codes(spread)).toContain('error:PILE_IN_SPREAD_FOOTING');
    const empty = deleteFootings(base, []);
    expect(codes({ ...empty, piles: empty.piles.filter(q => q.footingId !== f.id) })).toContain('warning:PILECAP_WITHOUT_PILES');
    expect(codes({ ...base, footings: base.footings.map(x => (x.id === f.id ? { ...x, topZ: -200 } : x)) })).toContain('warning:FOOTING_TOP_MISMATCH');
    expect(codes({ ...base, piles: [...base.piles, { ...pile }] })).toContain('error:DUPLICATE_ID');
  });
  it('deleting a footing deletes its piles', () => {
    const p = cap4(frame()).project;
    const q = deleteFootings(p, [p.footings[0].id]);
    expect(q.footings).toHaveLength(1);
    expect(q.piles).toHaveLength(4);
  });
});

describe('schema v5 and the demo', () => {
  it('v4 files get empty foundation lists; v5 round trip is lossless', () => {
    const v4 = JSON.parse(serializeProject(buildDemoProject()));
    v4.schemaVersion = 4;
    delete v4.footings; delete v4.piles;
    const r = parseProjectWithReport(JSON.stringify(v4));
    expect(r.migratedFrom).toBe(4);
    expect(r.project.footings).toEqual([]);
    expect(r.project.piles).toEqual([]);
    const p = buildDemoProject();
    expect(parseProjectWithReport(serializeProject(p)).project).toEqual(p);
  });
  it('demo: 12 caps, 48 piles, hand-check volumes, as-built demo eccentricity 46.1 mm', () => {
    const p = buildDemoProject();
    expect(p.footings).toHaveLength(12);
    expect(p.piles).toHaveLength(48);
    const q = projectQuantities(p);
    expect(q.footingVolume! / 1e9).toBeCloseTo(8.712, 9);
    expect(q.pileVolume! / 1e9).toBeCloseTo(27.8784, 9);
    expect(footingEccentricity(p, p.footings[0].id)!.asBuilt!.e).toBeCloseTo(46.0977, 3);
    expect(validateProject(p).filter(i => i.severity === 'error')).toEqual([]);
  });
});
