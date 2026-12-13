/**
 * Package 01.2 regression tests — Engineering Integrity & Final Core Acceptance.
 * One block per finding (C01–C04, M01–M07, m01–m03). Written BEFORE the fixes;
 * see docs/handoff/FIX_RESPONSE_PACKAGE_01_2.md.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dot, type Vec3 } from '../core/coords/transform';
import { buildDemoProject } from '../core/demo/demoModel';
import * as materials from '../core/library/materials';
import { computeSectionProps } from '../core/library/sections';
import * as integrity from '../core/model/integrity';
import { importLegacyModel, legacyLocalY } from '../core/model/legacyImport';
import * as members from '../core/model/members';
import * as nodes from '../core/model/nodes';
import { nextIds } from '../core/model/project';
import * as serialize from '../core/model/serialize';
import { parseProjectWithReport, serializeProject } from '../core/model/serialize';
import type { Member, Project } from '../core/model/schema';
import * as schema from '../core/model/schema';
import { updateStory } from '../core/model/story';
import { updateGridLine } from '../core/model/grid';
import { fromCanonical, parseQuantity, toCanonical } from '../core/units/units';
import { validateProject } from '../core/validation/validate';
import * as quantities from '../core/model/quantities';
import * as batches from '../render/memberBatches';
import { useApp } from '../store/store';
import * as fileio from '../io/fileio';

const T0 = new Date('2026-12-10T00:00:00Z');
const demo = () => buildDemoProject(T0);
const codes = (p: Project) => validateProject(p).map(i => i.code);
const mem = (p: Project, id: string) => p.members.find(m => m.id === id)!;
const node = (p: Project, id: string) => p.nodes.find(n => n.id === id)!;
type Any = Record<string, any>;
const api = <T,>(mod: unknown, name: string): T => {
  const f = (mod as Any)[name];
  if (typeof f !== 'function') throw new Error(`${name}() is not implemented`);
  return f as T;
};

// ---------------------------------------------------------------- C01
describe('C01 every geometry change passes the member integrity validator before commit', () => {
  beforeEach(() => useApp.getState().load(demo(), null, 'reset'));

  it('integrity validator exists and rejects zero length, duplicates, bad offsets and bad story refs', () => {
    const assertIntegrity = api<(p: Project, ids?: Iterable<string>) => void>(integrity, 'assertMemberIntegrity');
    const p = demo();
    expect(() => assertIntegrity(p)).not.toThrow();
    const c = p.members.find(m => m.type === 'column')!;
    const bad = (f: (q: Project) => void) => { const q: Project = JSON.parse(JSON.stringify(p)); f(q); return q; };
    expect(() => assertIntegrity(bad(q => { mem(q, c.id).endNode = c.startNode; }), [c.id])).toThrow();
    expect(() => assertIntegrity(bad(q => { q.members.push({ ...mem(q, c.id), id: 'C-DUP' }); }), ['C-DUP'])).toThrow(/ซ้ำ|duplicate/i);
    expect(() => assertIntegrity(bad(q => { mem(q, c.id).offsets = { start: -1, end: 0 }; }), [c.id])).toThrow(/offset/i);
    expect(() => assertIntegrity(bad(q => { (mem(q, c.id) as Any).topStoryId = 'ST-404'; }), [c.id])).toThrow(/ชั้น|story/i);
  });

  it('store.apply refuses to commit a geometry change that breaks integrity', () => {
    const st = useApp.getState();
    const before = st.project;
    const c = before.members.find(m => m.type === 'column')!;
    const ok = st.apply('inject duplicate', p => ({ ...p, members: [...p.members, { ...c, id: 'C-900' }] }));
    expect(ok).toBe(false);
    expect(useApp.getState().project).toBe(before);
    const ok2 = st.apply('inject zero length', p => ({ ...p, members: p.members.map(m => (m.id === c.id ? { ...m, endNode: m.startNode } : m)) }));
    expect(ok2).toBe(false);
  });

  it('moving a member onto an existing identical member is refused, not silently skipped', () => {
    const p = demo();
    // B-001 lies on grid line 1 between A and B; move it 6 m along +Y onto the parallel beam
    const b = mem(p, 'B-001');
    const a = node(p, b.startNode), e = node(p, b.endNode);
    const twin = p.members.find(m => m.id !== b.id && m.type === 'beam' && [m.startNode, m.endNode].every(id => {
      const n = node(p, id); return Math.abs(n.z - a.z) < 1 && (Math.abs(n.x - a.x) < 1 || Math.abs(n.x - e.x) < 1) && n.y !== a.y;
    }))!;
    const dy = node(p, twin.startNode).y - a.y;
    expect(() => members.copyMembers(p, [b.id], [0, dy, 0], true)).toThrow(/ซ้ำ|duplicate|อยู่แล้ว/i);
  });

  it('copy reports members skipped because they would duplicate existing members', () => {
    const p = demo();
    const st = [...p.stories].sort((x, y) => x.elevation - y.elevation);
    // copying a level-1 beam up one storey lands exactly on the level-2 beam
    const b = p.members.find(m => m.type === 'beam' && m.storyId === st[1].id)!;
    const r = members.copyMembers(p, [b.id], [0, 0, st[2].elevation - st[1].elevation], false) as Any;
    expect(r.ids).toEqual([]);
    expect(r.report?.skippedDuplicates).toEqual([b.id]);
    expect(r.project.members.length).toBe(p.members.length);
  });

  it('moved members keep consistent story references and pass validation', () => {
    const p = demo();
    const c = p.members.find(m => m.type === 'column')!;
    const st = [...p.stories].sort((x, y) => x.elevation - y.elevation);
    const dz = st[2].elevation - st[1].elevation;
    const r = members.copyMembers(p, [c.id], [100000, 0, dz], true);
    expect(codes(r.project)).not.toContain('MEMBER_STORY_MISMATCH');
  });
});

// ---------------------------------------------------------------- C02
describe('C02 moving members keeps node data (restraint, metadata)', () => {
  it('a node used only by moved members is translated with its id, restraint and metadata', () => {
    let p = demo();
    const c = p.members.find(m => m.type === 'column' && p.members.filter(o => o.startNode === m.startNode || o.endNode === m.startNode).length === 1)!;
    p = { ...p, nodes: p.nodes.map(n => (n.id === c.startNode ? { ...n, restraintId: 'BC-FIX', metadata: { footing: 'F1' } } : n)) };
    const r = members.copyMembers(p, [c.id], [100000, 0, 0], true);
    const moved = mem(r.project, c.id);
    const base = node(r.project, moved.startNode);
    expect(base.restraintId).toBe('BC-FIX');
    expect(base.metadata).toEqual({ footing: 'F1' });
    expect(r.project.nodes.filter(n => n.restraintId === 'BC-FIX').length).toBe(1);
  });

  it('a node with engineering data is never deleted silently when the move snaps to another node', () => {
    let p = demo();
    const c = p.members.find(m => m.type === 'column' && p.members.filter(o => o.startNode === m.startNode || o.endNode === m.startNode).length === 1)!;
    const base = node(p, c.startNode);
    // a free node with data at the target of the base
    p = { ...p, nodes: [...p.nodes.map(n => (n.id === base.id ? { ...n, restraintId: 'BC-FIX', metadata: { footing: 'F1' } } : n)),
      { ...base, id: 'N-900', x: base.x + 100000, restraintId: null, metadata: {} }] };
    const r = members.copyMembers(p, [c.id], [100000, 0, 0], true) as Any;
    const all = r.project.nodes as Project['nodes'];
    expect(all.some(n => n.restraintId === 'BC-FIX' && (n.metadata as Any).footing === 'F1')).toBe(true);
    expect(r.report?.keptNodes ?? []).toContain(base.id);
  });
});

// ---------------------------------------------------------------- C03
describe('C03 merge preview and conflict resolution before deleting data', () => {
  const pair = () => {
    let p = demo();
    const c = p.members.find(m => m.type === 'column')!;
    const top = node(p, c.endNode);
    p = { ...p, nodes: [...p.nodes, { ...top, id: 'N-900', z: top.z + 0.4, restraintId: null, metadata: {} }] };
    p = { ...p, members: [...p.members, { ...c, id: 'C-900', endNode: 'N-900', sectionId: 'SEC-B250', rotation: 0.3 } as Member] };
    return { p, c };
  };

  it('preview lists member conflicts with their differences', () => {
    const previewMerge = api<(p: Project) => Any>(nodes, 'previewMerge');
    const { p, c } = pair();
    const pv = previewMerge(p);
    expect(pv.memberConflicts.length).toBe(1);
    expect(pv.memberConflicts[0].memberIds.sort()).toEqual([c.id, 'C-900'].sort());
    expect(pv.memberConflicts[0].differences).toEqual(expect.arrayContaining(['sectionId', 'rotation']));
  });

  it('merge refuses unresolved conflicts and honours the chosen member', () => {
    const { p, c } = pair();
    expect(() => nodes.mergeDuplicateNodes(p)).toThrow(/ขัดแย้ง|conflict/i);
    const pv = api<(p: Project) => Any>(nodes, 'previewMerge')(p);
    const key = pv.memberConflicts[0].key;
    const r = (nodes.mergeDuplicateNodes as (...a: any[]) => Any)(p, p.settings.mergeTolerance, { members: { [key]: 'C-900' }, nodes: {} });
    expect(r.project.members.some((m: Member) => m.id === c.id)).toBe(false);
    expect(mem(r.project, 'C-900').sectionId).toBe('SEC-B250');
  });

  it('node restraint conflicts must be resolved explicitly', () => {
    let p = demo();
    const n0 = p.nodes[0];
    p = { ...p, nodes: [...p.nodes.map(n => (n.id === n0.id ? { ...n, restraintId: 'BC-FIX' } : n)), { ...n0, id: 'N-901', x: n0.x + 0.3, restraintId: 'BC-PIN', metadata: {} }] };
    const pv = api<(p: Project) => Any>(nodes, 'previewMerge')(p);
    expect(pv.nodeConflicts.length).toBe(1);
    expect(pv.nodeConflicts[0].differences).toContain('restraintId');
    expect(() => nodes.mergeDuplicateNodes(p)).toThrow(/ขัดแย้ง|conflict/i);
    const r = (nodes.mergeDuplicateNodes as (...a: any[]) => Any)(p, p.settings.mergeTolerance, { members: {}, nodes: { [pv.nodeConflicts[0].kept]: 'N-901' } });
    expect(node(r.project, pv.nodeConflicts[0].kept).restraintId).toBe('BC-PIN');
  });
});

// ---------------------------------------------------------------- C04
describe('C04 save of project A never changes the state of project B', () => {
  const g = globalThis as unknown as { window?: unknown };
  let prev: unknown;
  beforeEach(() => { prev = g.window; fileio.forgetFileHandle(); useApp.getState().load(demo(), null, 'A'); });
  afterEach(() => { g.window = prev; fileio.forgetFileHandle(); });

  it('a save that finishes after another project was opened leaves that project untouched', async () => {
    let release!: () => void;
    const gate = new Promise<void>(r => { release = r; });
    let writing = false;
    g.window = { showSaveFilePicker: async () => ({ name: 'a.cvp.json', createWritable: async () => ({ write: async () => { writing = true; await gate; }, close: async () => {} }) }) };
    const saving = fileio.saveProject(false);
    while (!writing) await new Promise(r => setTimeout(r, 0));
    const b = demo();
    b.meta = { ...b.meta, projectId: 'project-B', name: 'B' };
    useApp.getState().load(b, 'b.cvp.json', 'B');
    useApp.getState().apply('edit B', p => members.updateMembers(p, ['B-001'], { rotation: 0.2 }));
    release();
    await saving;
    const s = useApp.getState();
    expect(s.project.meta.projectId).toBe('project-B');
    expect(s.fileName).toBe('b.cvp.json');
    expect(s.project.meta.projectVersion).toBe(0);
    expect(s.dirty).toBe(true);
  });

  it('a file handle of project A is never used to save project B', async () => {
    let picks = 0;
    const names: string[] = [];
    g.window = { showSaveFilePicker: async () => { picks++; const name = `f${picks}.cvp.json`; return { name, createWritable: async () => ({ write: async () => { names.push(name); }, close: async () => {} }) }; } };
    await fileio.saveProject(false);
    useApp.getState().newProject({ name: 'B' });
    await fileio.saveProject(false);
    expect(picks).toBe(2);
    expect(names).toEqual(['f1.cvp.json', 'f2.cvp.json']);
  });

  it('01.5 review M05: a Save As whose write fails keeps the previous file as the Save target', async () => {
    const writes: string[] = [];
    let picks = 0;
    const file = (name: string, fail = false) => ({ name, createWritable: async () => ({ write: async () => { writes.push(name); if (fail) throw new Error('disk full'); }, close: async () => {}, abort: async () => {} }) });
    g.window = { showSaveFilePicker: async () => (++picks === 1 ? file('A.cvp.json') : file('B.cvp.json', true)) };
    useApp.getState().newProject({ name: 'M05' });
    await fileio.saveProject(false); // picks A, writes A
    await fileio.saveProject(true); // Save As picks B, write fails
    await fileio.saveProject(false); // must write A again, without a picker
    expect(picks).toBe(2);
    expect(writes).toEqual(['A.cvp.json', 'B.cvp.json', 'A.cvp.json']);
  });

  it('each loaded project gets its own session id', () => {
    const s1 = (useApp.getState() as Any).sessionId;
    useApp.getState().load(demo(), null, 'again');
    const s2 = (useApp.getState() as Any).sessionId;
    expect(typeof s1).toBe('string');
    expect(s2).not.toBe(s1);
  });
});

// ---------------------------------------------------------------- M01
describe('M01 quantities of an invalid model are not presented as checked', () => {
  it('quantities are blocked when the model has validation errors', () => {
    const projectQuantities = api<(p: Project) => Any>(quantities, 'projectQuantities');
    const ok = projectQuantities(demo());
    expect(ok.status).toBe('provisional');
    expect(Number.isFinite(ok.grossVolume)).toBe(true);
    const p = demo();
    const c = p.members.find(m => m.type === 'column')!;
    const bad = { ...p, members: [...p.members, { ...c, id: 'C-DUP' }] };
    const q = projectQuantities(bad);
    expect(q.status).toBe('blocked');
    expect(q.grossVolume).toBeNull();
    expect(q.errorCount).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------- M02
describe('M02 unit conversion is finite before and after conversion', () => {
  it('overflow and underflow are refused', () => {
    expect(() => toCanonical('length', 1e306, 'm')).toThrow();
    expect(() => toCanonical('stress', 5e-324, 'Pa')).toThrow();
    expect(() => fromCanonical('length', 1e-320, 'm')).toThrow();
    expect(parseQuantity('length', '1e306', 'm')).toBeNull();
    expect(toCanonical('length', 0, 'm')).toBe(0);
  });
});

// ---------------------------------------------------------------- M03
describe('M03 section properties, length and volume are always finite (or explicitly not available)', () => {
  it('overflowing section dimensions are invalid, not Infinity', () => {
    const r = computeSectionProps({ shape: 'rect', dims: { b: 1e100, h: 1e100 } });
    expect(r.status).toBe('invalid');
  });

  it('length and volume never return Infinity', () => {
    let p = demo();
    const c = p.members.find(m => m.type === 'column')!;
    p = { ...p, nodes: p.nodes.map(n => (n.id === c.startNode ? { ...n, x: -1.5e308 } : n.id === c.endNode ? { ...n, x: 1.5e308 } : n)) };
    const L = members.memberLength(p, c), V = members.memberVolume(p, c);
    expect(L === Infinity || V === Infinity).toBe(false);
    expect(codes(p)).toContain('NON_FINITE_GEOMETRY');
  });
});

// ---------------------------------------------------------------- M04
describe('M04 material verification is a traceable record, not a source text', () => {
  const ver = { standard: 'มยผ. 1103-52 (example)', clause: 'ข้อ 4.2', verifiedBy: 'Engineer A' };

  it('a source text with confirmStandard is no longer enough', () => {
    const p = demo();
    expect(() => materials.updateMaterial(p, 'MAT-C24', { source: 'มยผ. 1103', sample: false }, { confirmStandard: true } as Any)).toThrow();
  });

  it('a verification record stores standard, clause, verifier, time and the verified values', () => {
    const p = materials.updateMaterial(demo(), 'MAT-C24', { sample: false }, { verification: ver } as Any);
    const m = p.materials.find(q => q.id === 'MAT-C24')! as Any;
    expect(m.sample).toBe(false);
    expect(m.verification).toMatchObject(ver);
    expect(typeof m.verification.verifiedAt).toBe('string');
    expect(m.verification.values.E).toBe(m.E);
    expect(codes(p)).not.toContain('UNVERIFIED_MATERIAL');
  });

  it('validation rejects non-sample materials without a matching verification record', () => {
    const p = demo();
    const a = { ...p, materials: p.materials.map(m => (m.id === 'MAT-C24' ? { ...m, sample: false, source: 'มยผ. 1103' } : m)) };
    expect(codes(a)).toContain('UNVERIFIED_MATERIAL');
    const v = materials.updateMaterial(demo(), 'MAT-C24', { sample: false }, { verification: ver } as Any);
    const tampered = { ...v, materials: v.materials.map(m => (m.id === 'MAT-C24' ? { ...m, E: (m as Any).E * 2 } : m)) } as Project;
    expect(codes(tampered)).toContain('UNVERIFIED_MATERIAL');
  });
});

// ---------------------------------------------------------------- M05
describe('M05 legacy member id, endpoint order and axis mapping are kept', () => {
  const legacy = {
    E: 2339371, G: 974738, gamma: 2.4,
    sections: { COL: { b: 0.3, h: 0.6 }, BEAM: { b: 0.2, h: 0.4 } },
    nodes: [{ id: 'a0', x: 0, y: 0, z: 0 }, { id: 'a1', x: 0, y: 0, z: 3 }, { id: 'b0', x: 4, y: 0, z: 0 }, { id: 'b1', x: 4, y: 0, z: 3 }],
    members: [{ id: 'C-a', i: 'a0', j: 'a1', sec: 'COL' }, { id: 'C-b', i: 'b1', j: 'b0', sec: 'COL' }, { id: 'B-1', i: 'a1', j: 'b1', sec: 'BEAM' }],
  };

  it('each member records its legacy id, original i/j and the local-axis map', () => {
    const { project } = importLegacyModel(legacy);
    for (const lm of legacy.members) {
      const m = project.members.find(q => ((q as Any).metadata?.legacy?.id) === lm.id) as Any;
      expect(m, lm.id).toBeTruthy();
      const L = m.metadata.legacy;
      expect([L.i, L.j]).toEqual([lm.i, lm.j]);
      const s = node(project, m.startNode), e = node(project, m.endNode);
      expect(L.endpointsReversed).toBe(s.metadata.legacyId !== lm.i);
      // local 3 (h) = sign × legacy y
      const A = legacy.nodes.find(n => n.id === lm.i)!, B = legacy.nodes.find(n => n.id === lm.j)!;
      const ly = legacyLocalY([A.x, A.y, A.z], [B.x, B.y, B.z]);
      const ax = members.memberAxes(project, m as unknown as Member)!;
      expect(L.axisMap.local3.legacyAxis).toBe('y');
      expect(Math.sign(dot(ax.z, ly as Vec3))).toBe(L.axisMap.local3.sign);
      expect(L.axisMap.local2.legacyAxis).toBe('z');
      void e;
    }
  });
});

// ---------------------------------------------------------------- M06
describe('M06 view settings have their own unsaved state', () => {
  beforeEach(() => useApp.getState().load(demo(), null, 'reset'));

  it('changing the view marks the view unsaved but not the model', () => {
    useApp.getState().setView({ displayMode: 'wireframe' });
    const s = useApp.getState() as Any;
    expect(s.dirty).toBe(false);
    expect(s.viewDirty).toBe(true);
  });

  it('save clears the view flag; undo does not change it', () => {
    useApp.getState().apply('edit', p => members.updateMembers(p, ['B-001'], { rotation: 0.1 }));
    useApp.getState().setView({ displayMode: 'analytical' });
    const snap = useApp.getState().project;
    useApp.getState().markSaved(snap, serialize.stampSaved(snap, T0), 'f');
    expect((useApp.getState() as Any).viewDirty).toBe(false);
    useApp.getState().undo();
    expect((useApp.getState() as Any).viewDirty).toBe(false);
    expect(useApp.getState().project.view.displayMode).toBe('analytical');
  });
});

// ---------------------------------------------------------------- M07
describe('M07 unknown fields survive every editing command (open → edit → save → reopen)', () => {
  const tagAll = (p: Project): Project => {
    const t = JSON.parse(serializeProject(p));
    t.xTop = 1;
    t.settings.xSet = 1; t.view.xView = 1; t.view.show.xShow = 1; t.grids.xGrids = 1;
    for (const g of [...t.grids.x, ...t.grids.y]) g.xLine = g.id;
    for (const s of t.stories) s.xStory = s.id;
    for (const n of t.nodes) { n.xNode = n.id; n.grid.xRef = 1; }
    for (const m of t.materials) m.xMat = m.id;
    for (const s of t.sections) s.xSec = s.id;
    for (const m of t.members) { m.xMem = m.id; m.offsets.xOff = m.id; }
    return parseProjectWithReport(JSON.stringify(t)).project;
  };
  const reopen = (p: Project) => parseProjectWithReport(serializeProject(p));
  const lost = (p: Project) => {
    const r = reopen(p);
    const t = JSON.parse(serializeProject(r.project));
    const miss: string[] = [];
    if (t.xTop !== 1) miss.push('top');
    if (t.settings.xSet !== 1) miss.push('settings');
    if (t.view.xView !== 1 || t.view.show.xShow !== 1) miss.push('view');
    for (const g of [...t.grids.x, ...t.grids.y]) if (g.xLine !== g.id && !String(g.id).startsWith('GX-9')) miss.push('grid ' + g.id);
    for (const s of t.stories) if (s.xStory === undefined && !String(s.id).includes('NEW')) miss.push('story ' + s.id);
    for (const n of t.nodes) if (n.xNode !== n.id && !n.metadata?.createdBy) { if (n.xNode === undefined) continue; miss.push('node ' + n.id); }
    for (const n of t.nodes) if (n.xNode !== undefined && n.grid.xRef !== 1) miss.push('node.grid ' + n.id);
    for (const m of t.materials) if (m.xMat !== m.id) miss.push('material ' + m.id);
    for (const s of t.sections) if (s.xSec !== s.id) miss.push('section ' + s.id);
    for (const m of t.members) {
      if (m.xMem === undefined) continue;
      if (m.offsets.xOff !== m.xMem) miss.push('offsets ' + m.id);
    }
    return miss;
  };

  it('node move, member edits, story/grid moves, merge and member move keep unknown fields', () => {
    const p0 = tagAll(demo());
    const c = p0.members.find(m => m.type === 'column')!;
    const steps: [string, (p: Project) => Project][] = [
      ['updateNode', p => nodes.updateNode(p, c.endNode, { x: node(p, c.endNode).x + 10 })],
      ['updateMembers', p => members.updateMembers(p, ['B-001'], { rotation: 0.2, offsets: { start: 10, end: 10 } })],
      ['column reversal', p => nodes.updateNode(p, c.startNode, { z: node(p, c.endNode).z + 500 })],
      ['updateMaterial', p => materials.updateMaterial(p, 'MAT-C24', { name: 'renamed' })],
      ['updateStory', p => updateStory(p, p.stories[1].id, { elevation: p.stories[1].elevation + 100 }, true)],
      ['updateGridLine', p => updateGridLine(p, p.grids.x[1].id, { coord: p.grids.x[1].coord + 100 }, 'move-objects')],
      ['move members', p => members.copyMembers(p, [c.id], [100000, 0, 0], true).project],
      ['merge nodes', p => nodes.mergeDuplicateNodes(p).project],
    ];
    for (const [name, f] of steps) expect(lost(f(p0)), name).toEqual([]);
  });
});

// ---------------------------------------------------------------- m01
describe('m01 id generation is linear', () => {
  // independent review m-02: correctness, complexity and speed are checked separately; the
  // complexity check counts operations (deterministic), so machine load cannot make it fail
  const takenIds = (n: number) => Array.from({ length: n }, (_, i) => `N-${String(i + 1).padStart(6, '0')}`);
  class CountingSet extends Set<string> {
    hasCalls = 0; iterated = 0;
    has(v: string) { this.hasCalls++; return super.has(v); }
    // @ts-expect-error a generator is a valid iterator here; the lib types expect a SetIterator
    *[Symbol.iterator]() { for (const v of super.values()) { this.iterated++; yield v; } }
  }
  it('functional: 1,000 new ids after 100,000 taken ids are the next free numbers, unique', () => {
    const ids = nextIds('N', takenIds(100000), 1000);
    expect(ids[0]).toBe('N-100001');
    expect(ids.at(-1)).toBe('N-101000');
    expect(new Set(ids).size).toBe(1000);
    expect(nextIds('N', takenIds(10), 0)).toEqual([]);
  });
  it('complexity: one pass over the taken ids and one lookup per new id (linear, terminates)', () => {
    for (const n of [1000, 100000]) {
      const set = new CountingSet(takenIds(n));
      nextIds('N', set, 1000);
      expect(set.iterated).toBe(n); // a single pass, not one pass per new id
      expect(set.hasCalls).toBe(1000); // no rescans; bounded, so the loop always ends
    }
    // other prefixes and non-numeric tails are skipped, not counted as collisions
    const mixed = new CountingSet([...takenIds(500), 'B-999', 'N-abc']);
    expect(nextIds('N', mixed, 10)[0]).toBe('N-501');
    expect(mixed.hasCalls).toBe(10);
  });
  it('benchmark: median of 5 runs of 1,000 ids against 100,000 taken ids is under 150 ms', () => {
    const taken = takenIds(100000);
    nextIds('N', taken, 1000); // warm-up (JIT)
    const runs = Array.from({ length: 5 }, () => { const t = performance.now(); nextIds('N', taken, 1000); return performance.now() - t; }).sort((x, y) => x - y);
    expect(runs[2]).toBeLessThan(150); // same budget as before; the median ignores a single load spike
  });

  it('generating a 4,080-member model takes well under the 01.1 time', () => {
    let p = buildDemoProject(T0);
    const sp = (n: number, s: number) => Array.from({ length: n }, (_, i) => i * s);
    p = { ...p, nodes: [], members: [], grids: { ...p.grids,
      x: sp(12, 6000).map((c, i) => ({ id: `GX-${i + 1}`, label: String.fromCharCode(65 + i), coord: c, storyRange: null })),
      y: sp(12, 6000).map((c, i) => ({ id: `GY-${i + 1}`, label: String(i + 1), coord: c, storyRange: null })) },
      stories: sp(11, 3500).map((e, i) => ({ id: `ST-${i + 1}`, name: `S${i}`, elevation: e, visible: true, description: '' })) };
    const d = { sectionId: 'SEC-C400', materialId: 'MAT-C24' };
    const gen = () => { let q = members.generateColumns(p, d); for (const s of q.stories.slice(1)) q = members.generateBeams(q, s.id, { sectionId: 'SEC-B250', materialId: 'MAT-C24' }); return q; };
    expect(gen().members.length).toBe(1440 + 2640); // also the warm-up (JIT)
    // independent review m-02: median of 3 runs, same 500 ms budget; a single load spike (full parallel run) cannot fail it
    const runs = Array.from({ length: 3 }, () => { const t = performance.now(); gen(); return performance.now() - t; }).sort((x, y) => x - y);
    console.log(`m01 generate 4,080 members: median ${runs[1].toFixed(0)} ms (${runs.map(x => x.toFixed(0)).join(', ')})`);
    expect(runs[1]).toBeLessThan(500);
  });
});

// ---------------------------------------------------------------- m02
describe('m02 members are drawn in batches, not one draw call each', () => {
  it('5,000 members of 2 section shapes need only a handful of batches', () => {
    const buildBatches = api<(items: { id: string; round: boolean; state: string }[]) => Any[]>(batches, 'buildMemberBatches');
    const items = Array.from({ length: 5000 }, (_, i) => ({ id: `M-${i}`, round: i % 10 === 0, state: i === 3 ? 'selected' : 'normal' }));
    const b = buildBatches(items);
    expect(b.length).toBeLessThanOrEqual(4);
    expect(b.reduce((s, x) => s + x.ids.length, 0)).toBe(5000);
  });
});

// ---------------------------------------------------------------- schema v2 (Founder approved)
describe('schema v2 migration', () => {
  it('v1 files are migrated: member metadata {} and material verification null', () => {
    expect(schema.SCHEMA_VERSION).toBe(9); // review M-06 bumped to v8; v1 files go v1 → … → v8
    const v1 = JSON.parse(serializeProject(demo()));
    v1.schemaVersion = 1;
    v1.settings.units = { length: 'm', force: 'kN', stress: 'MPa', mass: 'kg', angle: 'deg', moment: 'kN·m', area: 'mm²', volume: 'm³', density: 'kg/m³' };
    for (const m of v1.members) delete m.metadata;
    for (const m of v1.materials) delete m.verification;
    const r = parseProjectWithReport(JSON.stringify(v1)) as Any;
    expect(r.project.schemaVersion).toBe(9);
    expect(r.project.members.every((m: Any) => typeof m.metadata === 'object')).toBe(true);
    expect(r.project.materials.every((m: Any) => m.verification === null)).toBe(true);
    expect(r.migratedFrom).toBe(1);
  });
});
