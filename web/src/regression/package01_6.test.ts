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

// ---------------------------------------------------------------- Codex review of PR #7
import { footingEdgeDistance, pilesOverlap } from '../core/model/foundations';

describe('PR #7 review 1: square pile overlap from the real section shape', () => {
  const two = (dx: number, dy: number, rotation = 0, types: ['drivenSquare' | 'bored', 'drivenSquare' | 'bored'] = ['drivenSquare', 'drivenSquare']) => {
    let p = cap4(frame()).project;
    const f = p.footings[0];
    p = updateFooting(p, f.id, { rotation });
    const nf = p.footings[0];
    const [a, b] = p.piles.filter(q => q.footingId === f.id);
    const c = Math.cos(rotation), s = Math.sin(rotation);
    const bx = a.design.x + dx * c - dy * s, by = a.design.y + dx * s + dy * c; // dx, dy in the cap's local axes
    p = { ...p, piles: p.piles.map(q => (q.id === a.id ? { ...q, type: types[0] } : q.id === b.id ? { ...q, type: types[1], design: { x: bx, y: by } } : q)) };
    return { p, f: nf, a: p.piles.find(q => q.id === a.id)!, b: p.piles.find(q => q.id === b.id)! };
  };
  it('220 mm squares 200/200 apart overlap 20 × 20 mm → PILE_OVERLAP, quantities blocked', () => {
    const { p, f, a, b } = two(200, 200);
    expect(pilesOverlap(f, a, b)).toBe(true);
    expect(codes(p)).toContain('error:PILE_OVERLAP');
    expect(projectQuantities(p).status).toBe('blocked');
  });
  it('touching exactly (220 apart) is not an overlap; rotated cap uses local axes', () => {
    expect(pilesOverlap(two(220, 0).f, two(220, 0).a, two(220, 0).b)).toBe(false);
    expect(pilesOverlap(two(220, 220).f, two(220, 220).a, two(220, 220).b)).toBe(false);
    const r = two(200, 200, Math.PI / 6);
    expect(pilesOverlap(r.f, r.a, r.b)).toBe(true);
    expect(codes(r.p)).toContain('error:PILE_OVERLAP');
    const t = two(220, 0, Math.PI / 6);
    expect(pilesOverlap(t.f, t.a, t.b)).toBe(false);
  });
  it('as-built positions are used (pilePlan)', () => {
    let { p, a, b } = two(660, 0);
    expect(codes(p)).not.toContain('error:PILE_OVERLAP');
    p = setPilesAsBuilt(p, [{ pileId: b.id, mode: 'xy', x: a.design.x + 200, y: a.design.y + 200 }]);
    expect(codes(p)).toContain('error:PILE_OVERLAP');
  });
  it('circles and circle-square', () => {
    const c = two(200, 200, 0, ['bored', 'bored']); // centre distance 283 > 220
    expect(pilesOverlap(c.f, c.a, c.b)).toBe(false);
    const m = two(200, 200, 0, ['drivenSquare', 'bored']); // nearest corner (110,110) to (200,200): 127 > 110
    expect(pilesOverlap(m.f, m.a, m.b)).toBe(false);
    const n = two(200, 0, 0, ['drivenSquare', 'bored']); // 90 < 110
    expect(pilesOverlap(n.f, n.a, n.b)).toBe(true);
  });
});

describe('PR #7 review 2: pasted as-built list is strict', () => {
  it('missing coordinate and ambiguous separators are errors with line numbers', () => {
    const r = parseAsBuiltList('P-001,,120,0\nP-001,1,234.5,6,789.0', 'xy');
    expect(r.inputs).toEqual([]);
    expect(r.errors[0]).toMatch(/บรรทัด 1: พิกัดขาด/);
    expect(r.errors[1]).toMatch(/บรรทัด 2: ตัวคั่นกำกวม/);
  });
  it('comma, tab and spaces still work, with notes and unit conversion', () => {
    const r = parseAsBuiltList('P-001, 0.06, -0.04\nP-002\t0.12\t0\tรอยร้าว\nP-003 -0.01 0.02 หมายเหตุ ยาว\nP-004;0;0', 'offset', v => v * 1000);
    expect(r.errors).toEqual([]);
    expect(r.inputs.map(i => [i.pileId, i.x, i.y, i.note ?? ''])).toEqual([['P-001', 60, -40, ''], ['P-002', 120, 0, 'รอยร้าว'], ['P-003', -10, 20, 'หมายเหตุ ยาว'], ['P-004', 0, 0, '']]);
    expect(parseAsBuiltList('P-001\t1,234.5\t6', 'xy').errors[0]).toMatch(/ไม่ใช่ตัวเลข/);
  });
});

describe('PR #7 review 3: the column base must stand on its footing', () => {
  it('pile cap, spread footing and rotated footing moved 10 m away → FOOTING_COLUMN_OUTSIDE', () => {
    const cap = cap4(frame()).project;
    const f = cap.footings[0];
    expect(codes(cap)).not.toContain('error:FOOTING_COLUMN_OUTSIDE');
    expect(codes(updateFooting(cap, f.id, { center: { x: f.center.x + 10000, y: f.center.y } }))).toContain('error:FOOTING_COLUMN_OUTSIDE');
    const sp = createFootings(frame(), columnBaseNodes(frame()), { kind: 'spread', B: 1500, L: 1000, H: 400, materialId: 'MAT-C24' }).project;
    const g = sp.footings[0];
    expect(codes(sp)).not.toContain('error:FOOTING_COLUMN_OUTSIDE');
    expect(codes(updateFooting(sp, g.id, { center: { x: g.center.x + 10000, y: g.center.y } }))).toContain('error:FOOTING_COLUMN_OUTSIDE');
    // rotated: centre 600 mm off along global x; 1500 × 1000 footing — inside when its long side is along x,
    // outside when rotated 90° (the column is then 600 mm from the centre across the 1000 mm side)
    const off = updateFooting(sp, g.id, { center: { x: g.center.x + 600, y: g.center.y } });
    expect(codes(off)).not.toContain('error:FOOTING_COLUMN_OUTSIDE');
    expect(codes(updateFooting(off, g.id, { rotation: Math.PI / 2 }))).toContain('error:FOOTING_COLUMN_OUTSIDE');
    expect(footingEdgeDistance(g, g.center.x + 750, g.center.y)).toBeCloseTo(0, 9); // on the edge counts as inside
  });
});

describe('PR #7 review 4: automatic cap size keeps the sample edge distance for 1–6 piles', () => {
  it('every pile centre ≥ 220 mm from the edge, cap centred on the pile-group centroid', () => {
    for (let n = 1; n <= 6; n++) {
      const r = createFootings(frame(), [columnBaseNodes(frame())[0]], { kind: 'pileCap', H: 600, materialId: 'MAT-C24', piles: { type: 'drivenSquare', size: 220, length: 12000, count: n } });
      const f = r.project.footings[0], ps = r.project.piles;
      const minEdge = Math.min(...ps.map(q => footingEdgeDistance(f, q.design.x, q.design.y)));
      expect(minEdge, `n=${n}`).toBeGreaterThanOrEqual(220 - 1e-9);
      const cx = ps.reduce((a, q) => a + q.design.x, 0) / n, cy = ps.reduce((a, q) => a + q.design.y, 0) / n;
      expect(cx).toBeCloseTo(f.center.x, 9);
      expect(cy).toBeCloseTo(f.center.y, 9);
      expect(codes(r.project)).not.toContain('warning:PILE_EDGE_DISTANCE');
    }
    // 3 piles, s = 660: apex at r = 660/√3 = 381.05 → L = 2·381.05 + 440 = 1202.1 mm (was 1011.6)
    expect(capSizeFor(pileLayout(3, 660), 220).L).toBeCloseTo(2 * 660 / Math.sqrt(3) + 440, 9);
  });
});

import { asBuiltRangeErrors, GEOM_EPS_MM } from '../core/model/foundations';

describe('re-review N01: touching piles on a rotated cap are not an overlap (shared numerical slack)', () => {
  const two = (d: number, rotation: number) => {
    let p = cap4(frame()).project;
    const f = p.footings[0];
    p = updateFooting(p, f.id, { rotation });
    const [a, b] = p.piles.filter(q => q.footingId === f.id);
    // b at d along the cap's rotated x axis from a, written in global coordinates
    const bx = a.design.x + d * Math.cos(rotation), by = a.design.y + d * Math.sin(rotation);
    p = { ...p, piles: p.piles.map(q => (q.id === b.id ? { ...q, design: { x: bx, y: by } } : q)) };
    return { p, f: p.footings[0], a: p.piles.find(q => q.id === a.id)!, b: p.piles.find(q => q.id === b.id)! };
  };
  const deg40 = (40 * Math.PI) / 180;
  it('the slack is 1e-6 mm (same value in the engine)', () => expect(GEOM_EPS_MM).toBe(1e-6));
  it('220 mm squares at (0,0) and (220 cos 40°, 220 sin 40°) on a cap rotated 40° touch → no PILE_OVERLAP, quantities shown', () => {
    const { p, f, a, b } = two(220, deg40);
    expect(pilesOverlap(f, a, b)).toBe(false);
    expect(codes(p).filter(c => c.startsWith('error:'))).toEqual([]);
    expect(projectQuantities(p).status).toBe('provisional');
    expect(projectQuantities(p).pileVolume).not.toBeNull();
  });
  it('a real overlap just inside the edge (1e-3 mm) on the same cap is still found', () => {
    const { p, f, a, b } = two(220 - 1e-3, deg40);
    expect(pilesOverlap(f, a, b)).toBe(true);
    expect(codes(p)).toContain('error:PILE_OVERLAP');
    expect(projectQuantities(p).status).toBe('blocked');
  });
  it('touching at many angles is never an overlap', () => {
    for (let k = 0; k < 360; k += 5) {
      const { f, a, b } = two(220, (k * Math.PI) / 180);
      expect(pilesOverlap(f, a, b), `${k}°`).toBe(false);
    }
  });
});

describe('re-review N02: as-built values out of range block the save', () => {
  it('line 2 with 1e309 is reported after unit conversion; nothing from the list is saved', () => {
    const r = parseAsBuiltList('P-001,0.06,0\nP-002,1e309,0', 'offset', v => v * 1000);
    expect(r.errors).toEqual(['บรรทัด 2: พิกัดเกินช่วงตัวเลข']);
    // the dialog disables the save while any error is listed — line 1 alone is not saved either
  });
  it('a finite input that overflows only after the m → mm conversion is caught', () => {
    expect(parseAsBuiltList('P-001,1e306,0', 'xy', v => v * 1000).errors).toEqual(['บรรทัด 1: พิกัดเกินช่วงตัวเลข']);
  });
  it('an offset that overflows when added to the design position is caught before saving', () => {
    const p = cap4(frame()).project;
    const q = p.piles[0];
    const big = { ...p, piles: p.piles.map(x => (x.id === q.id ? { ...x, design: { x: 1.7e308, y: 0 } } : x)) };
    const r = parseAsBuiltList(`${q.id},1.7e308,0`, 'offset');
    expect(r.errors).toEqual([]);
    expect(asBuiltRangeErrors(big, r.inputs)).toEqual(['บรรทัด 1: พิกัดเกินช่วงตัวเลข']);
    expect(() => setPilesAsBuilt(big, r.inputs)).toThrow(/เกินช่วง/);
  });
  it('normal comma, tab and space lists still convert units', () => {
    const r = parseAsBuiltList('P-001,0.06,-0.04\nP-002\t0.12\t0\nP-003 -0.01 0.02', 'offset', v => v * 1000);
    expect(r.errors).toEqual([]);
    expect(r.inputs.map(i => [i.pileId, i.x, i.y, i.line])).toEqual([['P-001', 60, -40, 1], ['P-002', 120, 0, 2], ['P-003', -10, 20, 3]]);
  });
});

describe('PR #8 review: numbers inside the note are not extra coordinates', () => {
  it('space, tab and comma lists with a numbered note are read', () => {
    const r = parseAsBuiltList('P-001 120 0 สำรวจครั้งที่ 1\nP-002\t60\t-40\tสำรวจครั้งที่ 2\nP-003,10,20,รอบ 3', 'offset');
    expect(r.errors).toEqual([]);
    expect(r.inputs.map(i => [i.pileId, i.x, i.y, i.note])).toEqual([['P-001', 120, 0, 'สำรวจครั้งที่ 1'], ['P-002', 60, -40, 'สำรวจครั้งที่ 2'], ['P-003', 10, 20, 'รอบ 3']]);
  });
  it('a number right after the coordinates is still ambiguous', () => {
    expect(parseAsBuiltList('P-001,1,234.5,6,789.0', 'xy').errors[0]).toMatch(/บรรทัด 1: ตัวคั่นกำกวม/);
    expect(parseAsBuiltList('P-001 1 234.5 6', 'xy').errors[0]).toMatch(/ตัวคั่นกำกวม/);
  });
});
