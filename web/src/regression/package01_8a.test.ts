/**
 * Package 01.8a — steel section properties (schema v7: lippedChannel), sample size table, steel
 * weight in the quantities, cardinal points with the real centroid.
 *
 * Hand checks (no fillets / corner radii):
 *  - H-200×100×5.5×8: A = 2·100·8 + 184·5.5 = 2612 mm²; Iy = (100·200³ − 94.5·184³)/12 = 17 609 322.7 mm⁴;
 *    Iz = (2·8·100³ + 184·5.5³)/12 = 1 335 884.4 mm⁴; J = (2·100·8³ + 184·5.5³)/3 = 44 337.7 mm⁴
 *  - RHS-100×50×3.2: A = 100·50 − 93.6·43.6 = 919.04 mm²; J = 2·3.2·46.8²·96.8²/143.6 (Bredt, mid-line)
 *  - CHS-Ø89.1×3.2: A = π/4·(89.1² − 82.7²) = 863.56 mm²
 *  - L-75×75×6: A = 6·(75 + 75 − 6) = 864 mm²; cy = cz = (75·6·37.5 + 69·6·3)/864 = 20.969 mm
 *  - C-100×50×20×3.2: A = 3.2·100 + 2·46.8·3.2 + 2·3.2·16.8 = 727.04 mm²
 *  - channel [-150×75×6.5×10: cy = (2·75·10·37.5 + 130·6.5·3.25)/2345 = 25.158 mm
 *  - steel weight of a 6 m H-200×100 beam (steel 7850 kg/m³): 2612 mm² × 6000 mm = 0.015672 m³ → 123.03 kg
 */
import { describe, expect, it } from 'vitest';
import { materialProblems, sampleMaterials } from '../core/library/materials';
import { addSection, copySection, sectionProvenance, sectionVerificationProblem, updateSection, verifySection, type NewSection, computeSectionProps, SHAPE_INFO, STEEL_SHAPES } from '../core/library/sections';
import { STEEL_TABLE, STEEL_TABLE_SOURCE } from '../core/library/steelTable';
import { useApp } from '../store/store';
import { cardinalPointPending, cardinalShift, physicalLine } from '../core/model/physical';
import { memberSchedule } from '../core/model/modeling';
import { createProject } from '../core/model/project';
import { projectQuantities, steelMass } from '../core/model/quantities';
import { SECTION_SHAPES, type Beam, type Project, type Section } from '../core/model/schema';
import { parseProjectWithReport, serializeProject } from '../core/model/serialize';
import { buildDemoProject } from '../core/demo/demoModel';
import { mergeDuplicateNodes, previewMerge } from '../core/model/nodes';
import { validateProject } from '../core/validation/validate';
import { memberRenderSpec } from '../render/memberSpec';

const props = (shape: Section['shape'], dims: Record<string, number>) => {
  const r = computeSectionProps({ shape, dims });
  if (r.status !== 'ok') throw new Error(JSON.stringify(r));
  return r.props;
};

function oneBeam(sec: Omit<NewSection, 'id' | 'materialId'>, material = 'MAT-S245', beam: Partial<Beam> = {}): Project {
  let p = createProject({ name: 's' });
  p = { ...p, materials: sampleMaterials() };
  p = addSection(p, { id: 'SEC-S', materialId: material, ...sec });
  const n = (id: string, x: number) => ({ id, x, y: 0, z: 3000, storyId: null, grid: { x: null, y: null }, restraintId: null, metadata: {} });
  const m: Beam = { id: 'B-1', type: 'beam', startNode: 'N-1', endNode: 'N-2', sectionId: 'SEC-S', materialId: material, rotation: 0, offsets: { start: 0, end: 0 }, releaseId: null, metadata: {}, storyId: null, usageOverride: null, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 10, ...beam } as Beam;
  return { ...p, nodes: [n('N-1', 0), n('N-2', 6000)], members: [m] };
}

describe('steel section properties (hand checks)', () => {
  it('H / I (doubly symmetric)', () => {
    const h = props('H', { h: 200, b: 100, tw: 5.5, tf: 8 });
    expect(h.A).toBeCloseTo(2612, 9);
    expect(h.Iy).toBeCloseTo((100 * 200 ** 3 - 94.5 * 184 ** 3) / 12, 6);
    expect(h.Iz).toBeCloseTo((2 * 8 * 100 ** 3 + 184 * 5.5 ** 3) / 12, 6);
    expect(h.J).toBeCloseTo((2 * 100 * 8 ** 3 + 184 * 5.5 ** 3) / 3, 6);
    expect([h.cy, h.cz]).toEqual([50, 100]);
    expect(h.Sy).toBeCloseTo(h.Iy / 100, 6);
    expect(props('I', { h: 200, b: 100, tw: 5.5, tf: 8 })).toEqual(h);
  });
  it('channel and lipped channel: centroid off the box centre towards the web', () => {
    const c = props('channel', { h: 150, b: 75, tw: 6.5, tf: 10 });
    expect(c.A).toBeCloseTo(2345, 9);
    expect(c.cy).toBeCloseTo((2 * 75 * 10 * 37.5 + 130 * 6.5 * 3.25) / 2345, 9);
    expect(c.Iy).toBeCloseTo((75 * 150 ** 3 - 68.5 * 130 ** 3) / 12, 6); // same strong-axis formula as an H
    const lc = props('lippedChannel', { h: 100, b: 50, c: 20, t: 3.2 });
    expect(lc.A).toBeCloseTo(3.2 * 100 + 2 * 46.8 * 3.2 + 2 * 3.2 * 16.8, 9);
    expect(lc.cz).toBeCloseTo(50, 9);
    expect(lc.cy).toBeGreaterThan(0);
    expect(lc.cy).toBeLessThan(25);
  });
  it('angle: geometric axes through the centroid', () => {
    const a = props('angle', { h: 75, b: 75, t: 6 });
    expect(a.A).toBe(864);
    expect(a.cy).toBeCloseTo((75 * 6 * 37.5 + 69 * 6 * 3) / 864, 9);
    expect(a.cz).toBeCloseTo(a.cy, 9);
    const Iy = (6 * 75 ** 3) / 12 + 6 * 75 * (37.5 - a.cz) ** 2 + (69 * 6 ** 3) / 12 + 69 * 6 * (3 - a.cz) ** 2;
    expect(a.Iy).toBeCloseTo(Iy, 6);
    expect(a.Iz).toBeCloseTo(a.Iy, 6); // equal legs
  });
  it('hollow sections (sharp corners) and tube', () => {
    const r = props('RHS', { h: 100, b: 50, t: 3.2 });
    expect(r.A).toBeCloseTo(919.04, 9);
    expect(r.J).toBeCloseTo((2 * 3.2 * 46.8 ** 2 * 96.8 ** 2) / (150 - 6.4), 6);
    expect(props('SHS', { b: 100, t: 3.2 }).Iy).toBeCloseTo(props('RHS', { h: 100, b: 100, t: 3.2 }).Iy, 6);
    const t = props('CHS', { d: 89.1, t: 3.2 });
    expect(t.A).toBeCloseTo((Math.PI / 4) * (89.1 ** 2 - 82.7 ** 2), 9);
    expect(t.J).toBeCloseTo(2 * t.Iy, 6);
  });
  it('impossible proportions are invalid, never Pending', () => {
    const bad: [Section['shape'], Record<string, number>][] = [
      ['H', { h: 200, b: 100, tw: 100, tf: 8 }], ['H', { h: 200, b: 100, tw: 5, tf: 100 }], ['channel', { h: 150, b: 75, tw: 80, tf: 10 }],
      ['angle', { h: 50, b: 50, t: 50 }], ['lippedChannel', { h: 100, b: 50, c: 3, t: 3.2 }], ['lippedChannel', { h: 100, b: 50, c: 60, t: 3.2 }],
      ['RHS', { h: 100, b: 50, t: 25 }], ['SHS', { b: 50, t: 30 }], ['CHS', { d: 50, t: 25 }],
    ];
    for (const [shape, dims] of bad) expect(computeSectionProps({ shape, dims }).status, `${shape} ${JSON.stringify(dims)}`).toBe('invalid');
    for (const s of SECTION_SHAPES) expect(SHAPE_INFO[s].supported).toBe(true);
    expect(computeSectionProps({ shape: 'H', dims: { h: 1e200, b: 1e200, tw: 1, tf: 1 } }).status).toBe('invalid'); // overflow
  });
});

describe('sample size table', () => {
  it('every row is a valid section with a unique name', () => {
    expect(new Set(STEEL_TABLE.map(r => r.name)).size).toBe(STEEL_TABLE.length);
    for (const r of STEEL_TABLE) {
      expect(STEEL_SHAPES.has(r.shape), r.name).toBe(true);
      expect(computeSectionProps(r).status, r.name).toBe('ok');
      expect(Object.keys(r.dims).sort(), r.name).toEqual([...SHAPE_INFO[r.shape].dims].sort());
    }
  });
});

describe('quantities: steel by weight', () => {
  it('6 m H-200×100 steel beam → 123.03 kg; concrete volume excludes it', () => {
    const p = oneBeam({ name: 'H', shape: 'H', dims: { h: 200, b: 100, tw: 5.5, tf: 8 } });
    const q = projectQuantities(p);
    expect(q.status).toBe('provisional');
    expect(q.grossVolume).toBe(0);
    expect(q.steelWeight!).toBeCloseTo(2612 * 6000 / 1e9 * 7850, 9);
    expect(q.steelWeight!).toBeCloseTo(123.0252, 4);
    const row = memberSchedule(p).rows[0];
    expect(row.weight).toBeCloseTo(q.steelWeight!, 9);
    expect(memberSchedule(p).groups[0].weight).toBeCloseTo(q.steelWeight!, 9);
  });
  it('a concrete beam has no weight; demo totals unchanged', () => {
    const p = buildDemoProject();
    const q = projectQuantities(p);
    expect(q.steelWeight).toBe(0);
    expect(memberSchedule(p).rows.every(r => Number.isNaN(r.weight))).toBe(true);
  });
  it('steel shape with a concrete material → SECTION_MATERIAL_MISMATCH warning', () => {
    const p = oneBeam({ name: 'H', shape: 'H', dims: { h: 200, b: 100, tw: 5.5, tf: 8 } }, 'MAT-C24');
    expect(validateProject(p).map(i => `${i.severity}:${i.code}`)).toContain('warning:SECTION_MATERIAL_MISMATCH');
    expect(validateProject(oneBeam({ name: 'R', shape: 'rect', dims: { b: 200, h: 400 } }, 'MAT-S245')).map(i => i.code)).not.toContain('SECTION_MATERIAL_MISMATCH');
  });
});

describe('cardinal points with the real centroid', () => {
  it('cardinal 10 is no longer pending; 11 is pending only for channel / angle / lipped channel', () => {
    expect(cardinalPointPending(10, 'channel')).toBe(false);
    for (const s of ['channel', 'angle', 'lippedChannel']) expect(cardinalPointPending(11, s)).toBe(true);
    for (const s of ['rect', 'H', 'RHS', 'CHS']) expect(cardinalPointPending(11, s)).toBe(false);
  });
  it('shift = centroid − point; symmetric shapes unchanged', () => {
    expect(cardinalShift(8, 250, 500)).toEqual([0, -250]); // top centre of a rect (as before)
    expect(cardinalShift(1, 250, 500)).toEqual([125, 250]);
    const c = props('channel', { h: 150, b: 75, tw: 6.5, tf: 10 });
    const [sy, sz] = cardinalShift(4, 75, 150, [c.cy, c.cz]); // middle of the web side (−y edge)
    expect(sy).toBeCloseTo(c.cy, 9);
    expect(sz).toBe(0);
  });
  it('channel at cardinal 4: the web face lies on the node line; the drawn box is offset from the centroid', () => {
    const p = oneBeam({ name: 'C', shape: 'channel', dims: { h: 150, b: 75, tw: 6.5, tf: 10 } }, 'MAT-S245', { cardinalPoint: 4 });
    const m = p.members[0], [a, b] = p.nodes;
    const c = props('channel', { h: 150, b: 75, tw: 6.5, tf: 10 });
    const pl = physicalLine(m, [a.x, a.y, a.z], [b.x, b.y, b.z], 75, 150, [c.cy, c.cz])!;
    const spec = memberRenderSpec(m, a, b, p.sections[0]);
    if (spec.kind === 'invalid') throw new Error(spec.reason);
    expect(spec.kind).toBe('outline'); // steel is drawn as its envelope, never as a solid block
    // box centre − centroid = (b/2 − cy) along local y; centroid − node line = cy along local y → box centre = node line + b/2
    const ax = pl.axes;
    const boxFromLine = [0, 1, 2].map(i => spec.mid[i] - ((a as never as Record<string, number>)[['x', 'y', 'z'][i]] + (b.x - a.x) * (i === 0 ? 0.5 : 0)));
    expect(boxFromLine[0]).toBeCloseTo(0, 9);
    const along = boxFromLine[0] * ax.y[0] + boxFromLine[1] * ax.y[1] + boxFromLine[2] * ax.y[2];
    expect(along).toBeCloseTo(75 / 2, 9);
  });
});

describe('schema v7 / v8', () => {
  it('v6 files load as v8 (sections unverified); lipped channel round-trips', () => {
    const v6 = JSON.parse(serializeProject(buildDemoProject()));
    v6.schemaVersion = 6;
    for (const s of v6.sections) { delete s.source; delete s.sample; delete s.verification; } // a real v6 file has no provenance
    const r = parseProjectWithReport(JSON.stringify(v6));
    expect(r.migratedFrom).toBe(6);
    expect(r.project.schemaVersion).toBe(8);
    expect(r.project.sections.map(s => [s.source, s.sample, s.verification])).toEqual(r.project.sections.map(() => ['', false, null]));
    const p = oneBeam({ name: 'C', shape: 'lippedChannel', dims: { h: 100, b: 50, c: 20, t: 3.2 } });
    expect(parseProjectWithReport(serializeProject(p)).project.sections[0]).toEqual(p.sections[0]);
  });
});

describe('Codex review of PR #11: lipped channel orientation counts when merging duplicate nodes', () => {
  // two beams on coincident node pairs, cardinal 10, rotation 0 and π: the lips face opposite ways
  function twin(shape: 'lippedChannel' | 'rect', r2: number): Project {
    let p = createProject({ name: 'pr11' });
    p = { ...p, materials: sampleMaterials(), settings: { ...p.settings, mergeTolerance: 1 } };
    const sec = shape === 'rect' ? { shape, dims: { b: 50, h: 100 } } : { shape, dims: { h: 100, b: 50, c: 20, t: 2.3 } };
    p = addSection(p, { id: 'SEC-C', name: 'C', materialId: p.materials.find(m => m.kind === 'steel')!.id, ...sec } as NewSection);
    const n = (id: string, x: number, y: number) => ({ id, x, y, z: 0, storyId: null, grid: { x: null, y: null }, restraintId: null, metadata: {} });
    const b = (id: string, s: string, e: string, rotation: number) => ({ id, type: 'beam', startNode: s, endNode: e, sectionId: 'SEC-C', materialId: p.sections[0].materialId, rotation, offsets: { start: 0, end: 0 }, releaseId: null, metadata: {}, storyId: null, usageOverride: null, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 10 }) as Beam;
    return { ...p, nodes: [n('N-1', 0, 0), n('N-2', 4000, 0), n('N-3', 0, 0.5), n('N-4', 4000, 0.5)], members: [b('B-1', 'N-1', 'N-2', 0), b('B-2', 'N-3', 'N-4', r2)] };
  }
  it('rotation 0 vs π on a lipped channel → rotation conflict, merge needs a choice', () => {
    const pv = previewMerge(twin('lippedChannel', Math.PI));
    expect(pv.memberConflicts).toHaveLength(1);
    expect(pv.memberConflicts[0].differences).toContain('rotation');
    expect(() => mergeDuplicateNodes(twin('lippedChannel', Math.PI))).toThrow();
  });
  it('same rotation is not a conflict; a doubly symmetric box at 0 vs π is not either', () => {
    expect(previewMerge(twin('lippedChannel', 0)).memberConflicts).toEqual([]);
    expect(previewMerge(twin('rect', Math.PI)).memberConflicts).toEqual([]);
  });
});

describe('independent review M-01: steel mass numerical integrity (TS ↔ Python)', () => {
  const H = { name: 'H', shape: 'H' as const, dims: { h: 200, b: 100, tw: 5.5, tf: 8 } };
  const withDensity = (p: Project, d: number): Project => ({ ...p, materials: p.materials.map(m => (m.id === 'MAT-S245' ? { ...m, density: d } : m)) as Project['materials'] });
  const codesOf = (p: Project) => validateProject(p).map(i => `${i.severity}:${i.code}`);
  /** n separate 6 m steel beams (no shared or duplicate nodes) */
  function many(n: number): Project {
    const p = oneBeam(H);
    const nodes = [], members = [];
    for (let i = 0; i < n; i++) {
      nodes.push({ ...p.nodes[0], id: `N-${2 * i + 1}`, y: i * 1000 }, { ...p.nodes[1], id: `N-${2 * i + 2}`, y: i * 1000 });
      members.push({ ...p.members[0], id: `B-${i + 1}`, startNode: `N-${2 * i + 1}`, endNode: `N-${2 * i + 2}` });
    }
    return { ...p, nodes, members } as Project;
  }
  it('normal density 7850: 123.0252 kg, no mass issue', () => {
    const p = withDensity(oneBeam(H), 7850);
    expect(projectQuantities(p).steelWeight!).toBeCloseTo(123.0252, 4);
    expect(codesOf(p).filter(c => c.includes('STEEL_MASS'))).toEqual([]);
    expect(steelMass(2612 * 6000, 7850)).toBeCloseTo(123.0252, 4);
  });
  it('zero and negative density are rejected by the material schema', () => {
    const s = oneBeam(H).materials.find(m => m.id === 'MAT-S245')!;
    expect(materialProblems({ ...s, density: 0 }).length).toBeGreaterThan(0);
    expect(materialProblems({ ...s, density: -7850 }).length).toBeGreaterThan(0);
  });
  it('extremely small positive density (5e-324): mass underflows → error, quantities blocked, never a silent 0', () => {
    const p = withDensity(oneBeam(H), 5e-324);
    expect(codesOf(p)).toContain('error:STEEL_MASS_OUT_OF_RANGE');
    const q = projectQuantities(p);
    expect(q.status).toBe('blocked');
    expect(q.steelWeight).toBeNull();
    expect(q.errorCount).toBeGreaterThan(0);
    expect(Number.isNaN(steelMass(2612 * 6000, 5e-324))).toBe(true);
    expect(Number.isNaN(memberSchedule(p).rows[0].weight)).toBe(true);
  });
  it('extremely large density (1e308): member mass overflows → error, blocked', () => {
    const p = withDensity(oneBeam(H), 1e308);
    expect(steelMass(2612 * 6000, 1e308)).toBeCloseTo(1.5672e306, -300); // still finite per member
    const big = withDensity(oneBeam(H, 'MAT-S245', {}), 1.7e308);
    // 0.015672 m³ × 1.7e308 is finite; push the volume up with a longer beam so the product overflows
    const long = { ...big, nodes: big.nodes.map(n => (n.id === 'N-2' ? { ...n, x: 6e15 } : n)) };
    expect(Number.isFinite(steelMass(2612 * 6e15, 1.7e308))).toBe(false);
    expect(codesOf(long)).toContain('error:STEEL_MASS_OUT_OF_RANGE');
    expect(projectQuantities(long).status).toBe('blocked');
    expect(codesOf(p)).not.toContain('error:STEEL_MASS_OUT_OF_RANGE');
  });
  it('aggregate overflow: every member finite, the total is not → error, blocked', () => {
    const p = withDensity(many(120), 1e308); // 120 × 1.5672e306 = 1.88e308 > Number.MAX_VALUE
    expect(codesOf(p)).not.toContain('error:STEEL_MASS_OUT_OF_RANGE');
    expect(codesOf(p)).toContain('error:STEEL_MASS_TOTAL_OUT_OF_RANGE');
    expect(projectQuantities(p).status).toBe('blocked');
    const ok = withDensity(many(100), 1e308); // 1.5672e308 < MAX_VALUE
    expect(codesOf(ok).filter(c => c.includes('STEEL_MASS'))).toEqual([]);
    expect(projectQuantities(ok).steelWeight!).toBeCloseTo(1.5672e308, -304);
  });
});

describe('independent review M-06: section provenance and verification (schema v8)', () => {
  const STD = { standard: 'Example Standard 2026 (test)', clause: 'Table 1', verifiedBy: 'Test Engineer' };
  const T = new Date('2026-12-12T00:00:00.000Z');
  const tableRow = STEEL_TABLE.find(r => r.name === 'C-100×50×20×2.3')!;
  const withTable = () => addSection(buildDemoProject(T), { name: tableRow.name, shape: tableRow.shape, dims: tableRow.dims, materialId: 'MAT-S245', source: STEEL_TABLE_SOURCE, sample: true });
  const last = (p: Project) => p.sections.at(-1)!;
  it('a section from the sample table stays sample after Save → Reopen; a user section is unverified, not sample', () => {
    const p = withTable();
    const back = parseProjectWithReport(serializeProject(p)).project;
    expect(last(back)).toEqual(last(p));
    expect(sectionProvenance(last(back))).toBe('sample');
    expect(last(back).source).toBe(STEEL_TABLE_SOURCE);
    const u = addSection(p, { name: 'my box', shape: 'RHS', dims: { h: 120, b: 60, t: 3 }, materialId: 'MAT-S245' });
    expect([last(u).sample, last(u).source, last(u).verification, sectionProvenance(last(u))]).toEqual([false, '', null, 'unverified']);
    expect(validateProject(p).find(i => i.code === 'SAMPLE_SECTION')!.refs.map(r => r.id)).toContain(last(p).id);
  });
  it('verification is never set on creation or by a plain edit', () => {
    const p = withTable();
    expect(() => addSection(p, { name: 'x', shape: 'rect', dims: { b: 1, h: 1 }, materialId: 'MAT-C24', verification: {} } as never)).toThrow();
    expect(() => updateSection(p, last(p).id, { verification: {} } as never)).toThrow();
    expect(() => verifySection(p, last(p).id, { ...STD, standard: 'SAMPLE DATA' })).toThrow();
  });
  it('verifying records a snapshot; the section is verified and no longer sample', () => {
    const q = verifySection(withTable(), withTable().sections.at(-1)!.id, STD, T);
    const s = last(q);
    expect(s.sample).toBe(false);
    expect(s.verification!.snapshot).toEqual({ shape: 'lippedChannel', dims: { b: 50, c: 20, h: 100, t: 2.3 }, materialId: 'MAT-S245' });
    expect(sectionProvenance(s)).toBe('verified');
    expect(sectionVerificationProblem(s)).toBeNull();
    expect(validateProject(q).map(i => i.code)).not.toContain('SECTION_VERIFICATION_STALE');
    expect(parseProjectWithReport(serializeProject(q)).project.sections.at(-1)).toEqual(s);
  });
  it('changing shape, a dimension or the material revokes the verification; renaming does not', () => {
    const v = verifySection(withTable(), withTable().sections.at(-1)!.id, STD, T);
    const id = last(v).id;
    expect(last(updateSection(v, id, { name: 'renamed C' })).verification).not.toBeNull();
    expect(last(updateSection(v, id, { dims: { t: 3.2 } })).verification).toBeNull();
    expect(last(updateSection(v, id, { shape: 'channel', dims: { tw: 2.3, tf: 2.3 } })).verification).toBeNull();
    const steel2 = { ...v.materials.find(m => m.id === 'MAT-S245')!, id: 'MAT-S2', name: 'Steel 2' };
    const v2 = { ...v, materials: [...v.materials, steel2] } as Project;
    const moved = last(updateSection(v2, id, { materialId: 'MAT-S2' }));
    expect([moved.verification, sectionProvenance(moved)]).toEqual([null, 'unverified']);
    // a record edited outside the program (file) that no longer matches is reported, never trusted
    const hand = { ...v, sections: v.sections.map(s => (s.id === id ? { ...s, dims: { ...s.dims, t: 4 } } : s)) };
    expect(sectionProvenance(last(hand))).toBe('stale');
    expect(validateProject(hand).map(i => `${i.severity}:${i.code}`)).toContain('warning:SECTION_VERIFICATION_STALE');
  });
  it('copy keeps the provenance; Undo / Redo restore it', () => {
    const p = withTable();
    const c = last(copySection(p, last(p).id));
    expect([c.sample, c.source]).toEqual([true, STEEL_TABLE_SOURCE]);
    useApp.getState().load(p, null, 'reset');
    const id = last(p).id;
    useApp.getState().apply('verify', q => verifySection(q, id, STD, T));
    expect(sectionProvenance(last(useApp.getState().project))).toBe('verified');
    useApp.getState().apply('edit', q => updateSection(q, id, { dims: { t: 3.2 } }));
    expect(sectionProvenance(last(useApp.getState().project))).toBe('unverified');
    useApp.getState().undo();
    expect(sectionProvenance(last(useApp.getState().project))).toBe('verified');
    useApp.getState().undo();
    expect(sectionProvenance(last(useApp.getState().project))).toBe('sample');
    useApp.getState().redo();
    expect(last(useApp.getState().project).verification!.snapshot.dims.t).toBe(2.3);
  });
});
