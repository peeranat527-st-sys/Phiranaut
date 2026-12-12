/**
 * Package 01.1 regression tests — one block per reviewer finding (R01–R17).
 * Written BEFORE the fixes; see docs/handoff/FIX_RESPONSE_PACKAGE_01.md.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cross, dot, memberLocalAxes, unit, type Vec3 } from '../core/coords/transform';
import { buildDemoProject } from '../core/demo/demoModel';
import { SAMPLE_SOURCE, updateMaterial } from '../core/library/materials';
import { importLegacyModel } from '../core/model/legacyImport';
import { memberAxes, updateMembers } from '../core/model/members';
import { mergeDuplicateNodes, previewMerge, updateNode } from '../core/model/nodes';
import { parseProject, parseProjectWithReport, serializeProject, stampSaved } from '../core/model/serialize';
import type { Member, Project } from '../core/model/schema';
import { updateStory } from '../core/model/story';
import { convert, parseNumber, parseQuantity, toCanonical, UNIT_TABLE } from '../core/units/units';
import { validateProject } from '../core/validation/validate';
import { memberRenderSpec } from '../render/memberSpec';
import { useApp } from '../store/store';
import * as fileio from '../io/fileio';

const T0 = new Date('2026-12-10T00:00:00Z');
const demo = () => buildDemoProject(T0);
const codes = (p: Project) => new Set(validateProject(p).map(i => i.code));
const col = (p: Project, id: string) => p.members.find(m => m.id === id)!;
const withSection = (p: Project, id: string, b: number, h: number): Project => ({
  ...p, sections: [...p.sections, { id, name: id, shape: 'rect', dims: { b, h }, materialId: 'MAT-C24', source: '', sample: false, verification: null }],
});

// ---------------------------------------------------------------- R01
describe('R01 save must not overwrite edits made while the save was in progress', () => {
  beforeEach(() => useApp.getState().load(demo(), null, 'reset'));

  it('markSaved keeps later edits and stays dirty', () => {
    const st = useApp.getState();
    const snapshot = st.project;
    st.apply('late edit', p => updateMembers(p, ['B-001'], { sectionId: 'SEC-C400' }));
    const full = useApp.getState().markSaved(snapshot, stampSaved(snapshot, T0), 'a.cvp.json');
    const s = useApp.getState();
    expect(full).toBe(false);
    expect(col(s.project, 'B-001').sectionId).toBe('SEC-C400');
    expect(s.project.meta.projectVersion).toBe(1);
    expect(s.dirty).toBe(true);
    expect(s.fileName).toBe('a.cvp.json');
  });

  it('markSaved without later edits clears dirty', () => {
    const st = useApp.getState();
    st.apply('edit', p => updateMembers(p, ['B-001'], { rotation: 0.1 }));
    const snap = useApp.getState().project;
    expect(useApp.getState().markSaved(snap, stampSaved(snap, T0), 'a')).toBe(true);
    expect(useApp.getState().dirty).toBe(false);
  });

  it('saveProject (File System Access path) keeps an edit made during the write', async () => {
    let release!: () => void;
    const gate = new Promise<void>(r => { release = r; });
    let written = '';
    let writing = false;
    const g = globalThis as unknown as { window?: unknown };
    const prev = g.window;
    g.window = {
      showSaveFilePicker: async () => ({
        name: 'x.cvp.json',
        createWritable: async () => ({ write: async (d: string) => { writing = true; written = d; await gate; }, close: async () => {} }),
      }),
    };
    try {
      fileio.forgetFileHandle();
      const saving = fileio.saveProject(false);
      while (!writing) await new Promise(r => setTimeout(r, 0));
      useApp.getState().apply('edit during save', p => updateMembers(p, ['B-002'], { sectionId: 'SEC-C400' }));
      release();
      await saving;
      const s = useApp.getState();
      expect(col(s.project, 'B-002').sectionId).toBe('SEC-C400');
      expect(s.dirty).toBe(true);
      expect(JSON.parse(written).members.find((m: Member) => m.id === 'B-002').sectionId).toBe('SEC-B250');
    } finally {
      g.window = prev;
      fileio.forgetFileHandle();
    }
  });
});

// ---------------------------------------------------------------- R02
// legacy local axes (3D Frame tool): x along member; vertical (|x_z|>0.999): z = unit(x × X) else z = unit(x × Z); y = z × x.
function legacyAxes(a: Vec3, b: Vec3) {
  const x = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const z = unit(Math.abs(x[2]) > 0.999 ? cross(x, [1, 0, 0]) : cross(x, [0, 0, 1]));
  return { x, y: cross(z, x), z };
}

describe('R02 legacy import keeps material properties and maps local axes', () => {
  const legacy = {
    E: 2339371, G: 974738, gamma: 2.4,
    sections: { COL: { b: 0.3, h: 0.6 }, BEAM: { b: 0.2, h: 0.4 }, STIFF: { b: 0.2, h: 0.2, E: 3000000 } },
    nodes: [
      { id: 'a0', x: 0, y: 0, z: 0 }, { id: 'a1', x: 0, y: 0, z: 3 }, { id: 'b0', x: 4, y: 0, z: 0 }, { id: 'b1', x: 4, y: 0, z: 3 },
      { id: 'c0', x: 8, y: 0, z: 0 }, { id: 'c1', x: 8, y: 0.1, z: 3 }, // slightly inclined (legacy treats as vertical)
    ],
    members: [
      { id: 'C-a', i: 'a0', j: 'a1', sec: 'COL' },
      { id: 'C-b', i: 'b1', j: 'b0', sec: 'COL' }, // defined top → bottom
      { id: 'C-c', i: 'c0', j: 'c1', sec: 'COL' },
      { id: 'B-1', i: 'a1', j: 'b1', sec: 'BEAM' },
      { id: 'B-2', i: 'b1', j: 'c1', sec: 'STIFF' },
    ],
  };

  it('E, poisson and density are converted, not recomputed', () => {
    const { project } = importLegacyModel(legacy);
    const main = project.materials.find(m => m.id === 'MAT-C-IMP')!;
    if (main.kind !== 'concrete') throw new Error('kind');
    expect(main.E).toBeCloseTo(2339371 * 9.80665 / 1000, 6); // t/m² → MPa
    expect(main.poisson).toBeCloseTo(2339371 / (2 * 974738) - 1, 6);
    expect(main.density).toBeCloseTo(2400, 9);
    expect(main.sample).toBe(true);
    // section-level E override becomes its own material
    const stiff = project.sections.find(s => s.name === 'STIFF')!;
    const m2 = project.materials.find(m => m.id === stiff.materialId)!;
    expect(m2.id).not.toBe('MAT-C-IMP');
    expect(m2.kind === 'concrete' && m2.E).toBeCloseTo(3000000 * 9.80665 / 1000, 6);
  });

  it('section depth h keeps the same physical direction as in the legacy tool', () => {
    const { project, report } = importLegacyModel(legacy);
    expect(report.axisMapping).toMatch(/h/);
    const legacyNode = (lid: string) => legacy.nodes.find(n => n.id === lid)!;
    const newByLegacy = (lid: string) => project.nodes.find(n => n.metadata.legacyId === lid)!;
    for (const lm of legacy.members) {
      // Member has no metadata field in schema v1 → identify members by their (legacy) node pair
      const m = project.members.find(q => {
        const a = newByLegacy(lm.i).id, b = newByLegacy(lm.j).id;
        return (q.startNode === a && q.endNode === b) || (q.startNode === b && q.endNode === a);
      })!;
      const A = legacyNode(lm.i), B = legacyNode(lm.j);
      const L = legacyAxes([A.x, A.y, A.z], [B.x, B.y, B.z]);
      const ax = memberAxes(project, m)!;
      // legacy h is along legacy local y; new h is along new local z
      expect(Math.abs(dot(ax.z, L.y))).toBeGreaterThan(0.999999);
    }
  });

  it('legacy near-vertical member stays a column', () => {
    const { project } = importLegacyModel(legacy);
    expect(project.members.filter(m => m.type === 'column').length).toBe(3);
  });
});

// ---------------------------------------------------------------- R04
describe('R04 invalid / negative offsets are refused and reported', () => {
  it('validation reports a negative offset', () => {
    const p = demo();
    const q = { ...p, members: p.members.map(m => (m.id === 'B-001' ? { ...m, offsets: { start: -100, end: 0 } } : m)) };
    expect(codes(q)).toContain('INVALID_OFFSET');
  });

  it('moving a node may not shorten a member below its end offsets', () => {
    let p = demo();
    const b = col(p, 'B-001');
    p = updateMembers(p, [b.id], { offsets: { start: 1500, end: 1500 } });
    const a = p.nodes.find(n => n.id === b.startNode)!, e = p.nodes.find(n => n.id === b.endNode)!;
    const dir = Math.sign(e.x - a.x) || 1;
    expect(() => updateNode(p, e.id, { x: a.x + dir * 2500 })).toThrow(/offset/);
  });
});

// ---------------------------------------------------------------- R05
describe('R05 local axes stay continuous when node coordinates are edited', () => {
  it('a vertical column nudged off-vertical keeps its section orientation', () => {
    let p = withSection(demo(), 'SEC-C3060', 300, 600);
    const c = p.members.find(m => m.type === 'column')!;
    p = updateMembers(p, [c.id], { sectionId: 'SEC-C3060', rotation: 0 });
    const before = memberAxes(p, col(p, c.id))!;
    const top = p.nodes.find(n => n.id === c.endNode)!;
    const q = updateNode(p, top.id, { y: top.y + 10 });
    const after = memberAxes(q, col(q, c.id))!;
    expect(Math.abs(dot(after.z, before.z))).toBeGreaterThan(0.9999);
    expect(Math.abs(dot(after.y, before.y))).toBeGreaterThan(0.9999);
  });

  it('a beam whose end is raised keeps rotation ≈ 0', () => {
    const p = demo();
    const b = col(p, 'B-001');
    const q = updateNode(p, b.endNode, { z: p.nodes.find(n => n.id === b.endNode)!.z + 10 });
    expect(Math.abs(col(q, 'B-001').rotation)).toBeLessThan(1e-9);
  });
});

// ---------------------------------------------------------------- R06
describe('R06 sample flag cannot be cleared without confirming a standard reference', () => {
  it('refuses sample=false without confirmation', () => {
    const p = demo();
    expect(() => updateMaterial(p, 'MAT-C24', { sample: false })).toThrow(/มาตรฐาน/);
  });
  it('requires a real reference even when confirmed', () => {
    const p = demo();
    // Package 01.2 (M04): confirmation is a verification record; a sample-marker standard is refused
    expect(() => updateMaterial(p, 'MAT-C24', { sample: false }, { verification: { standard: SAMPLE_SOURCE, clause: '1', verifiedBy: 'x' } })).toThrow();
    const q = updateMaterial(p, 'MAT-C24', { sample: false }, { verification: { standard: 'มยผ. 1103 (example)', clause: 'ข้อ 1', verifiedBy: 'วศ. ก.' } });
    expect(q.materials.find(m => m.id === 'MAT-C24')!.sample).toBe(false);
  });
  it('changing only the source keeps sample=true', () => {
    const q = updateMaterial(demo(), 'MAT-C24', { source: 'something' });
    expect(q.materials.find(m => m.id === 'MAT-C24')!.sample).toBe(true);
  });
  it('editing values of a verified material returns it to sample unless re-confirmed', () => {
    const p = updateMaterial(demo(), 'MAT-C24', { sample: false }, { verification: { standard: 'ref doc', clause: '1', verifiedBy: 'x' } });
    const q = updateMaterial(p, 'MAT-C24', { fc: 30 } as never);
    expect(q.materials.find(m => m.id === 'MAT-C24')!.sample).toBe(true);
  });
  it('validation rejects a non-sample material without a verification record (01.2: UNVERIFIED_MATERIAL replaces UNVERIFIED_MATERIAL_SOURCE)', () => {
    const p = demo();
    const q = { ...p, materials: p.materials.map(m => (m.id === 'MAT-C24' ? { ...m, sample: false, source: '' } : m)) };
    expect(codes(q)).toContain('UNVERIFIED_MATERIAL');
  });
});

// ---------------------------------------------------------------- R09
describe('R09 undo/redo, selection and view settings', () => {
  beforeEach(() => useApp.getState().load(demo(), null, 'reset'));

  it('undo does not revert view settings', () => {
    const st = useApp.getState();
    st.apply('edit', p => updateMembers(p, ['B-001'], { rotation: 0.2 }));
    useApp.getState().setView({ displayMode: 'wireframe' });
    useApp.getState().undo();
    expect(useApp.getState().project.view.displayMode).toBe('wireframe');
    expect(col(useApp.getState().project, 'B-001').rotation).toBe(0);
  });

  it('undo prunes selection of objects that no longer exist', () => {
    const st = useApp.getState();
    st.apply('add', p => ({ ...p, members: [...p.members, { ...col(p, 'B-001'), id: 'B-999', startNode: p.nodes[0].id, endNode: p.nodes[47].id }] }));
    useApp.getState().select([{ kind: 'member', id: 'B-999' }]);
    useApp.getState().undo();
    expect(useApp.getState().selection).toEqual([]);
  });

  it('undo back to the saved state clears dirty', () => {
    useApp.getState().apply('edit', p => updateMembers(p, ['B-001'], { rotation: 0.2 }));
    expect(useApp.getState().dirty).toBe(true);
    useApp.getState().undo();
    expect(useApp.getState().dirty).toBe(false);
  });

  it('pending beam node is cleared when it is deleted', () => {
    useApp.getState().setPending('N-001');
    useApp.getState().apply('del', p => ({ ...p, nodes: p.nodes.filter(n => n.id !== 'N-001'), members: p.members.filter(m => m.startNode !== 'N-001' && m.endNode !== 'N-001') }));
    expect(useApp.getState().pendingNode).toBeNull();
  });

  it('undo after save does not roll back the saved project version', () => {
    useApp.getState().apply('edit', p => updateMembers(p, ['B-001'], { rotation: 0.2 }));
    const snap = useApp.getState().project;
    useApp.getState().markSaved(snap, stampSaved(snap, T0), 'f');
    useApp.getState().undo();
    expect(useApp.getState().project.meta.projectVersion).toBe(1);
    expect(useApp.getState().dirty).toBe(true);
  });

  it('active story deleted by undo is reset', () => {
    useApp.getState().apply('add story', p => ({ ...p, stories: [...p.stories, { id: 'ST-99', name: 'X', elevation: 20000, visible: true, description: '' }] }));
    useApp.getState().setView({ activeStoryId: 'ST-99' });
    useApp.getState().undo();
    expect(useApp.getState().project.view.activeStoryId).toBeNull();
  });
});

// ---------------------------------------------------------------- R10
describe('R10 merge duplicate nodes', () => {
  const twin = (p: Project, srcId: string, id: string, dz = 0.4): Project => {
    const n = p.nodes.find(q => q.id === srcId)!;
    return { ...p, nodes: [...p.nodes, { ...n, id, z: n.z + dz, metadata: { tag: 'twin' }, restraintId: 'BC-FIX' }] };
  };

  it('removes duplicates of any member type consistently with validation', () => {
    let p = demo();
    const c = p.members.find(m => m.type === 'column')!;
    p = twin(p, c.endNode, 'N-900');
    // a beam drawn between the same two nodes as a column, via the twin node
    p = { ...p, members: [...p.members, { ...col(p, 'B-001'), id: 'B-900', startNode: c.startNode, endNode: 'N-900', storyId: null } as (typeof p.members)[number]] };
    // Package 01.2 (C03): a column and a beam on the same nodes differ → the user must choose which to keep
    expect(() => mergeDuplicateNodes(p)).toThrow(/conflict/);
    const pv = previewMerge(p);
    const { project } = mergeDuplicateNodes(p, p.settings.mergeTolerance, { members: { [pv.memberConflicts[0].key]: c.id }, nodes: {} });
    expect(project.members.some(m => m.id === 'B-900')).toBe(false);
    expect(codes(project).has('DUPLICATE_MEMBER')).toBe(false);
    expect(codes(project).has('DUPLICATE_NODE')).toBe(false);
  });

  it('keeps restraint and metadata of removed nodes', () => {
    let p = demo();
    const n = p.nodes[0];
    p = twin(p, n.id, 'N-901');
    const { project } = mergeDuplicateNodes(p);
    const kept = project.nodes.find(q => q.id === n.id)!;
    expect(kept.restraintId).toBe('BC-FIX');
    expect(kept.metadata.tag).toBe('twin');
  });

  it('random clusters: no duplicate nodes remain', () => {
    let p = demo();
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const extra = p.nodes.slice(0, 30).map((n, k) => ({ ...n, id: `N-${800 + k}`, x: n.x + (rnd() - 0.5) * 1.6, y: n.y + (rnd() - 0.5) * 1.6, z: n.z + (rnd() - 0.5) * 1.6, metadata: {} }));
    p = { ...p, nodes: [...p.nodes, ...extra] };
    const { project } = mergeDuplicateNodes(p);
    expect(codes(project).has('DUPLICATE_NODE')).toBe(false);
  });
});

// ---------------------------------------------------------------- R11
describe('R11 story references and column orientation after moving nodes', () => {
  it('a column whose base is moved above its top is re-oriented and story refs updated', () => {
    const p = demo();
    const c = p.members.find(m => m.type === 'column' && p.nodes.find(n => n.id === m.startNode)!.z === 0)!;
    const q = updateNode(p, c.startNode, { z: 4500 });
    const m = col(q, c.id);
    if (m.type !== 'column') throw new Error();
    const a = q.nodes.find(n => n.id === m.startNode)!, b = q.nodes.find(n => n.id === m.endNode)!;
    expect(a.z).toBeLessThan(b.z);
    expect(m.baseStoryId).toBe(a.storyId);
    expect(m.topStoryId).toBe(b.storyId);
    expect(codes(q).has('MEMBER_STORY_MISMATCH')).toBe(false);
  });

  it('validation reports member story refs that disagree with their nodes', () => {
    const p = demo();
    const q = { ...p, members: p.members.map(m => (m.type === 'beam' && m.id === 'B-001' ? { ...m, storyId: 'ST-04' } : m)) };
    expect(codes(q)).toContain('MEMBER_STORY_MISMATCH');
  });

  it('moving a story keeps column orientation', () => {
    const p = demo();
    const f2 = p.stories.find(s => s.name === 'Floor 2')!;
    const q = updateStory(p, f2.id, { elevation: 7000 }, true);
    for (const m of q.members) {
      if (m.type !== 'column') continue;
      const a = q.nodes.find(n => n.id === m.startNode)!, b = q.nodes.find(n => n.id === m.endNode)!;
      expect(a.z).toBeLessThan(b.z);
    }
    expect(codes(q).has('MEMBER_STORY_MISMATCH')).toBe(false);
  });
});

// ---------------------------------------------------------------- R12 / R16
describe('R12 numeric input validation', () => {
  it('rejects empty, blank, hex and malformed numbers', () => {
    for (const t of ['', '   ', '0x10', '1,0', '1..2', 'Infinity', 'NaN', '1e', '--1', 'abc']) {
      expect(parseNumber(t), t).toBeNull();
      expect(parseQuantity('length', t, 'm'), t).toBeNull();
    }
  });
  it('accepts plain, signed, scientific and thousands-grouped numbers', () => {
    expect(parseNumber('3.5')).toBe(3.5);
    expect(parseNumber(' -2 ')).toBe(-2);
    expect(parseNumber('1e3')).toBe(1000);
    expect(parseNumber('.5')).toBe(0.5);
    expect(parseNumber('12,000.5')).toBe(12000.5);
    expect(parseQuantity('length', '4', 'm')).toBe(4000);
  });
});

describe('R16 unit factor runtime validation', () => {
  it('unknown or prototype unit names throw', () => {
    expect(() => toCanonical('length', 1, 'toString' as never)).toThrow();
    expect(() => toCanonical('length', 1, '__proto__' as never)).toThrow();
    expect(() => convert('force', 1, 'kg' as never, 'N')).toThrow();
  });
  it('every factor is a finite positive number', () => {
    for (const [dim, t] of Object.entries(UNIT_TABLE)) for (const [u, f] of Object.entries(t)) expect(Number.isFinite(f) && f > 0, `${dim}.${u}`).toBe(true);
  });
  it('non-finite values are refused', () => {
    expect(() => toCanonical('length', NaN, 'm')).toThrow();
  });
});

// ---------------------------------------------------------------- R13
describe('R13 file I/O and autosave error handling', () => {
  beforeEach(() => useApp.getState().load(demo(), null, 'reset'));
  afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; });

  it('a failed open leaves the current project and dirty flag unchanged', () => {
    const before = useApp.getState().project;
    expect(fileio.loadFromText('{not json', 'x')).toBe(false);
    expect(useApp.getState().project).toBe(before);
    expect(useApp.getState().dirty).toBe(false);
  });

  it('a failed import does not mark the current project dirty', () => {
    expect(fileio.importFromText('{"schema":"civilverse.project","schemaVersion":1}', 'bad.json')).toBe(false);
    expect(useApp.getState().dirty).toBe(false);
  });

  it('autosave failure is reported once, not silently swallowed', () => {
    (globalThis as { localStorage?: unknown }).localStorage = { setItem: () => { throw new Error('QuotaExceededError'); }, getItem: () => null, removeItem: () => {} };
    useApp.getState().apply('edit', p => updateMembers(p, ['B-001'], { rotation: 0.3 }));
    const n0 = useApp.getState().log.filter(l => l.level === 'warning').length;
    expect(fileio.writeAutosave()).toBe(false);
    expect(fileio.writeAutosave()).toBe(false);
    expect(useApp.getState().log.filter(l => l.level === 'warning').length).toBe(n0 + 1);
  });

  it('refuses files that are too large', () => {
    expect(fileio.checkFileSize(fileio.MAX_FILE_BYTES + 1)).toMatch(/ใหญ่/);
    expect(fileio.checkFileSize(1000)).toBeNull();
  });
});

// ---------------------------------------------------------------- R14
describe('R14 unknown fields are preserved and reported, never silently dropped', () => {
  it('reports and round-trips unknown fields', () => {
    const raw = JSON.parse(serializeProject(demo()));
    raw.customTopLevel = { a: 1 };
    raw.nodes[0].vendorTag = 'X';
    raw.members[3].note = 'keep me';
    raw.settings.extraSetting = true;
    const { project, unknownFields } = parseProjectWithReport(JSON.stringify(raw));
    expect(unknownFields).toEqual(expect.arrayContaining(['customTopLevel', 'nodes[0].vendorTag', 'members[3].note', 'settings.extraSetting']));
    const again = JSON.parse(serializeProject(project));
    expect(again.customTopLevel).toEqual({ a: 1 });
    expect(again.nodes[0].vendorTag).toBe('X');
    expect(again.members[3].note).toBe('keep me');
    expect(parseProject(serializeProject(project))).toEqual(project);
  });
});

// ---------------------------------------------------------------- R15
describe('R15 no made-up geometry for members with bad data', () => {
  const p = demo();
  const m = col(p, 'B-001');
  const a = p.nodes.find(n => n.id === m.startNode)!, b = p.nodes.find(n => n.id === m.endNode)!;
  const sec = p.sections.find(s => s.id === m.sectionId)!;

  it('valid member → solid with real dimensions', () => {
    const s = memberRenderSpec(m, a, b, sec);
    expect(s.kind).toBe('solid');
    if (s.kind === 'solid') expect([s.width, s.depth]).toEqual([250, 500]);
  });
  it('missing section, invalid dims, non-positive clear length → invalid (no fallback size)', () => {
    expect(memberRenderSpec(m, a, b, undefined).kind).toBe('invalid');
    expect(memberRenderSpec(m, a, b, { ...sec, dims: { b: 0, h: 500 } }).kind).toBe('invalid');
    expect(memberRenderSpec({ ...m, offsets: { start: 2000, end: 2000 } }, a, b, sec).kind).toBe('invalid');
    expect(memberRenderSpec(m, a, undefined, sec).kind).toBe('invalid');
  });
  it('pending steel section → outline only', () => {
    expect(memberRenderSpec(m, a, b, { ...sec, shape: 'H', dims: { h: 300, b: 150, tw: 6.5, tf: 9 } }).kind).toBe('outline');
  });
});

// ---------------------------------------------------------------- R17
describe('R17 performance on a larger model', () => {
  it('validates ~4,000 members and merges nodes quickly', async () => {
    const { createProject } = await import('../core/model/project');
    const { setGrid, uniformCoords } = await import('../core/model/grid');
    const { setStories } = await import('../core/model/story');
    const { generateColumns, generateBeams } = await import('../core/model/members');
    const { sampleMaterials } = await import('../core/library/materials');
    let p = createProject({ name: 'big' }, T0);
    p = { ...p, materials: sampleMaterials(), sections: [{ id: 'S', name: 'S', shape: 'rect', dims: { b: 300, h: 600 }, materialId: 'MAT-C24', source: '', sample: false, verification: null }] };
    p = setGrid(setGrid(p, 'x', uniformCoords(12, 6000)), 'y', uniformCoords(12, 6000));
    p = setStories(p, Array.from({ length: 11 }, (_, k) => ({ name: `L${k}`, elevation: k * 3500 })));
    let t = performance.now();
    p = generateColumns(p, { sectionId: 'S', materialId: 'MAT-C24' });
    for (const s of p.stories.slice(1)) p = generateBeams(p, s.id, { sectionId: 'S', materialId: 'MAT-C24' });
    const tGen = performance.now() - t;
    expect(p.members.length).toBe(1440 + 2640);
    t = performance.now();
    const issues = validateProject(p);
    const tVal = performance.now() - t;
    t = performance.now();
    mergeDuplicateNodes(p);
    const tMerge = performance.now() - t;
    expect(issues.filter(i => i.severity === 'error')).toEqual([]);
    console.log(`R17 timings (ms): generate ${tGen.toFixed(0)}, validate ${tVal.toFixed(0)}, merge ${tMerge.toFixed(0)}`);
    expect(tGen).toBeLessThan(3000);
    expect(tVal).toBeLessThan(300);
    expect(tMerge).toBeLessThan(300);
  });
});

// keep helpers referenced
void memberLocalAxes;
