/**
 * Package 01.9 — independent review (GPT) of PR #12: M-02, M-03, M-04, M-05 and the roof part of M-06.
 * Each block was run against the code before the fix first (logs in the closeout deliverables).
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { addSection, sectionProvenance } from '../core/library/sections';
import { STEEL_TABLE_SOURCE } from '../core/library/steelTable';
import { ensureSampleRafterSections, generateRafterRoof, type RafterRoofFramingOptions } from '../core/model/rafters';
import { ensureSampleRoofSections, generateRoofFraming, splitBeamsAt, ROOF_SAMPLE_SOURCE } from '../core/model/trusses';
import type { Beam, Project } from '../core/model/schema';
import { parseProjectWithReport, serializeProject } from '../core/model/serialize';
import { elevationView, planView } from '../render/views2d';
import { useApp } from '../store/store';

const T = new Date('2026-12-12T00:00:00.000Z');
const steelId = (p: Project) => p.materials.find(m => m.kind === 'steel')!.id;
/** one 6 m beam N-1 (0,0,3000) → N-2 (6000,0,3000) on an otherwise empty copy of the demo */
function sixMetre(extra: Record<string, unknown> = {}): Project {
  const d = buildDemoProject(T);
  const b = d.members.find(m => m.type === 'beam')! as Beam;
  const n = (id: string, x: number) => ({ id, x, y: 0, z: 3000, storyId: null, grid: { x: null, y: null }, restraintId: null, metadata: {} });
  return { ...d, nodes: [n('N-1', 0), n('N-2', 6000)], members: [{ ...b, id: 'B-1', startNode: 'N-1', endNode: 'N-2', storyId: null, offsets: { start: 100, end: 100 }, levelOffsets: { start: 0, end: 0 }, releaseId: null, metadata: {}, ...extra } as Beam], slabs: [], footings: [], piles: [] };
}
const reopen = (p: Project) => parseProjectWithReport(serializeProject(p)).project;

function roofSetup() {
  let p: Project = buildDemoProject(T);
  const s = ensureSampleRafterSections(p, steelId(p));
  p = s.project;
  const roof = p.stories.find(x => x.name === 'Roof')!;
  const opts: RafterRoofFramingOptions = {
    shape: 'gable', footprint: { x0: 0, x1: 12000, y0: 0, y1: 10000 }, eaveZ: roof.elevation, pitchDeg: 30, overhang: 0, ridgeAxis: 'x',
    maxRafterSpacing: 1200, maxPurlinSpacing: 1200, materialId: steelId(p), posts: true, bracing: false,
    sections: { rafter: s.ids.rafter, ridge: s.ids.ridge, hip: s.ids.ridge, purlin: s.ids.purlin, post: s.ids.post, brace: s.ids.brace },
  };
  const N = new Map(p.nodes.map(n => [n.id, n]));
  const eave = p.members.find(m => {
    const a = N.get(m.startNode)!, b = N.get(m.endNode)!;
    return m.type === 'beam' && a.z === roof.elevation && b.z === roof.elevation && a.y === 0 && b.y === 0 && Math.min(a.x, b.x) === 0 && Math.max(a.x, b.x) === 4000;
  })!;
  return { p, roof, opts, eave };
}
function trussOpts(p: Project) {
  const s = ensureSampleRoofSections(p, steelId(p));
  const roof = s.project.stories.find(x => x.name === 'Roof')!;
  return {
    project: s.project,
    o: {
      footprint: { x0: 0, x1: 12000, y0: 0, y1: 10000 }, eaveZ: roof.elevation, ridgeAxis: 'x' as const, maxTrussSpacing: 3000, materialId: steelId(p), bracing: true,
      layout: { type: 'howe' as const, profile: 'duo' as const, pitchDeg: 20, heel: 300, panels: 0, maxPurlinSpacing: 1500, overhang: 600 },
      sections: { top: s.ids.chord, bottom: s.ids.chord, web: s.ids.web, purlin: s.ids.purlin, brace: s.ids.brace },
    },
  };
}

// ---------------------------------------------------------------- M-02
describe('review M-02: splitting a beam with load or engineering references is refused (all or nothing)', () => {
  it('a 6 m beam with a member load is not split at 3000 mm; the load keeps its member', () => {
    const p = sixMetre();
    p.future.memberLoads.push({ id: 'ML-1', caseId: 'LC-1', memberId: 'B-1', kind: 'uniform', values: [-10] });
    expect(() => splitBeamsAt(p, [3000, 0, 3000])).toThrow(/B-1.*ML-1|ML-1.*B-1/);
    expect(reopen(p).future.memberLoads).toEqual([{ id: 'ML-1', caseId: 'LC-1', memberId: 'B-1', kind: 'uniform', values: [-10] }]);
  });
  it('a reference in unknown engineering data (drawingRefs, reinforcement, extension field) is refused too', () => {
    const a = sixMetre(); a.future.drawingRefs.push({ memberId: 'B-1', sheet: 'S-101' });
    expect(() => splitBeamsAt(a, [3000, 0, 3000])).toThrow(/future\.drawingRefs/);
    const b = sixMetre(); b.future.reinforcement.push({ member: 'B-1', bars: '3DB16' });
    expect(() => splitBeamsAt(b, [3000, 0, 3000])).toThrow(/future\.reinforcement/);
    const c = { ...sixMetre(), vendorSchedule: [{ ref: 'B-1' }] } as Project;
    expect(() => splitBeamsAt(c, [3000, 0, 3000])).toThrow(/vendorSchedule/);
    // a load on another member does not block
    const d = sixMetre(); d.future.memberLoads.push({ id: 'ML-9', caseId: 'LC-1', memberId: 'B-999', kind: 'uniform', values: [-1] });
    expect(splitBeamsAt(d, [3000, 0, 3000]).split).toHaveLength(1);
  });
  it('rafter and truss generators refuse as a whole; the store keeps the project and Undo history unchanged', () => {
    const { p, opts, eave } = roofSetup();
    const q = { ...p, future: { ...p.future, memberLoads: [{ id: 'ML-1', caseId: 'LC-1', memberId: eave.id, kind: 'uniform', values: [-5] }] } };
    expect(() => generateRafterRoof(q, opts)).toThrow(/ML-1/);
    const t = trussOpts(q);
    expect(() => generateRoofFraming(t.project, t.o)).toThrow(/ML-1/);
    useApp.getState().load(q, null, 'reset');
    const before = useApp.getState().project;
    expect(useApp.getState().apply('roof', x => generateRafterRoof(x, opts).project)).toBe(false);
    expect(useApp.getState().project).toBe(before);
  });
});

// ---------------------------------------------------------------- M-04
describe('review M-04: member extension data is never dropped by a split', () => {
  it('unknown fields in offsets / levelOffsets / the member survive Save → Reopen and block the split with their path', () => {
    const p = reopen(sixMetre({ offsets: { start: 100, end: 100, endDetail: 'original-detail' } }));
    expect((p.members[0].offsets as Record<string, unknown>).endDetail).toBe('original-detail');
    expect(() => splitBeamsAt(p, [3000, 0, 3000])).toThrow(/offsets\.endDetail/);
    const q = reopen(sixMetre({ levelOffsets: { start: 0, end: 0, surveyId: 'S-001' } }));
    expect(() => splitBeamsAt(q, [3000, 0, 3000])).toThrow(/levelOffsets\.surveyId/);
    const r = reopen(sixMetre({ vendorTag: 'x' }));
    expect(() => splitBeamsAt(r, [3000, 0, 3000])).toThrow(/vendorTag/);
    // generators refuse too (atomic): nothing created
    const { p: d, opts, eave } = roofSetup();
    const e = { ...d, members: d.members.map(m => (m.id === eave.id ? { ...m, offsets: { ...m.offsets, endDetail: 'x' } } : m)) } as Project;
    expect(() => generateRafterRoof(e, opts)).toThrow(/offsets\.endDetail/);
  });
  it('known end data goes to the piece at that end; whole-member data is kept on both pieces', () => {
    const p = sixMetre({ offsets: { start: 100, end: 200 }, levelOffsets: { start: -50, end: 50 }, rotation: 0.25, cardinalPoint: 4, metadata: { legacy: { name: 'B1' } } });
    const r = splitBeamsAt(p, [3000, 0, 3000]);
    const [a, b] = [r.project.members.find(m => m.id === 'B-1')! as Beam, r.project.members.find(m => m.id === r.split[0])! as Beam];
    expect([a.offsets, b.offsets]).toEqual([{ start: 100, end: 0 }, { start: 0, end: 200 }]);
    expect([a.levelOffsets, b.levelOffsets]).toEqual([{ start: -50, end: 0 }, { start: 0, end: 50 }]);
    expect([a.rotation, b.rotation, a.cardinalPoint, b.cardinalPoint, a.releaseId, b.releaseId]).toEqual([0.25, 0.25, 4, 4, null, null]);
    expect(b.metadata).toEqual({ legacy: { name: 'B1' }, splitFrom: 'B-1' });
    expect(a.startNode).toBe('N-1'); expect(b.endNode).toBe('N-2'); expect(a.endNode).toBe(b.startNode);
  });
});

// ---------------------------------------------------------------- M-05 and the roof part of M-06
describe('review M-05: sample roof sections are reused only when the data is identical', () => {
  const C = 'C-100×50×20×2.3';
  for (const [label, ensure, key] of [['truss', ensureSampleRoofSections, 'purlin'], ['rafter', ensureSampleRafterSections, 'purlin']] as const) {
    it(`${label}: same name but t = 4 mm → a new sample section; the user's section is untouched`, () => {
      let p = buildDemoProject(T);
      p = addSection(p, { name: C, shape: 'lippedChannel', dims: { h: 100, b: 50, c: 20, t: 4 }, materialId: steelId(p) });
      const mine = p.sections.at(-1)!;
      const r = ensure(p, steelId(p));
      const got = r.project.sections.find(s => s.id === (r.ids as Record<string, string>)[key])!;
      expect(got.id).not.toBe(mine.id);
      expect(got.dims.t).toBe(2.3);
      expect(r.project.sections.find(s => s.id === mine.id)).toEqual(mine);
      expect(new Set(r.project.sections.map(s => s.name)).size).toBe(r.project.sections.length);
    });
    it(`${label}: same name, different shape / material / provenance → new; identical sample → reused; repeated calls add nothing`, () => {
      let p = buildDemoProject(T);
      const steel2 = { ...p.materials.find(m => m.kind === 'steel')!, id: 'MAT-S2', name: 'Steel grade 2', grade: 'SS540' };
      p = { ...p, materials: [...p.materials, steel2] } as Project;
      const base = ensure(p, steelId(p));
      const once = base.project.sections.length;
      expect(ensure(base.project, steelId(p)).project.sections.length).toBe(once); // identical sample → reused
      const other = ensure(base.project, 'MAT-S2');
      const id2 = (other.ids as Record<string, string>)[key];
      expect(other.project.sections.find(s => s.id === id2)!.materialId).toBe('MAT-S2'); // other grade → new section
      expect(id2).not.toBe((base.ids as Record<string, string>)[key]);
      let u = addSection(buildDemoProject(T), { name: C, shape: 'lippedChannel', dims: { h: 100, b: 50, c: 20, t: 2.3 }, materialId: steelId(p) }); // user, not sample
      const r = ensure(u, steelId(p));
      expect((r.ids as Record<string, string>)[key]).not.toBe(u.sections.at(-1)!.id);
      u = addSection(buildDemoProject(T), { name: C, shape: 'channel', dims: { h: 100, b: 50, tw: 2.3, tf: 2.3 }, materialId: steelId(p), sample: true, source: STEEL_TABLE_SOURCE });
      expect(ensure(u, steelId(p)).project.sections.find(s => s.id === (ensure(u, steelId(p)).ids as Record<string, string>)[key])!.shape).toBe('lippedChannel');
    });
    it(`${label}: every sample section is marked sample with its source, and stays so after Save → Reopen`, () => {
      const r = ensure(buildDemoProject(T), steelId(buildDemoProject(T)));
      const added = Object.values(r.ids as Record<string, string>).map(id => reopen(r.project).sections.find(s => s.id === id)!);
      for (const s of added) {
        expect(sectionProvenance(s)).toBe('sample');
        expect([STEEL_TABLE_SOURCE, ROOF_SAMPLE_SOURCE]).toContain(s.source);
      }
    });
  }
});

// ---------------------------------------------------------------- M-03
describe('review M-03: 2D views of large models (no spread of huge arrays)', () => {
  function big(n: number): Project {
    const d = buildDemoProject(T);
    const st = d.stories.find(s => s.name === 'Floor 2')!;
    const b = d.members.find(m => m.type === 'beam')! as Beam;
    const nodes = Array.from({ length: n + 1 }, (_, i) => ({ id: `N-${i + 1}`, x: i * 100, y: 0, z: st.elevation, storyId: st.id, grid: { x: null, y: null }, restraintId: null, metadata: {} }));
    const members = Array.from({ length: n }, (_, i) => ({ ...b, id: `B-${i + 1}`, startNode: `N-${i + 1}`, endNode: `N-${i + 2}`, storyId: st.id }) as Beam);
    return { ...d, nodes, members, slabs: [], footings: [], piles: [] };
  }
  it('30,000 beams / 30,001 nodes on one story: plan and elevation, finite bounding box', () => {
    const p = big(30000);
    const st = p.stories.find(s => s.name === 'Floor 2')!;
    const v = planView(p, st.id);
    expect(v.shapes).toHaveLength(30000);
    expect(v.box.min[0]).toBeLessThanOrEqual(-1500 + 1e-6); // grid extension
    expect(v.box.max[0]).toBeGreaterThanOrEqual(3000000);
    for (const x of [...v.box.min, ...v.box.max]) expect(Number.isFinite(x)).toBe(true);
    const gy = p.grids.y.find(g => g.coord === 0)!;
    const e = elevationView(p, 'y', gy.id);
    expect(e.shapes.length).toBe(30000);
    for (const x of [...e.box.min, ...e.box.max]) expect(Number.isFinite(x)).toBe(true);
  });
  it('empty model, single node, zero extent: finite boxes', () => {
    const d = buildDemoProject(T);
    const empty = { ...d, nodes: [], members: [], slabs: [], footings: [], piles: [], grids: { ...d.grids, x: [], y: [] } };
    const v = planView(empty, d.stories[0].id);
    for (const x of [...v.box.min, ...v.box.max]) expect(Number.isFinite(x)).toBe(true);
    const one = { ...empty, nodes: [d.nodes[0]] };
    for (const x of [...planView(one, d.stories[0].id).box.min, ...planView(one, d.stories[0].id).box.max]) expect(Number.isFinite(x)).toBe(true);
  });
});
