import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../demo/demoModel';
import { computeSectionProps, rectTorsionJ } from '../library/sections';
import { addMaterial, deleteMaterial, materialProblems, sampleConcrete } from '../library/materials';
import { validateProject } from '../validation/validate';
import { addGridLine, coordsFromSpacings, gridImpact, setGrid, updateGridLine, deleteGridLine } from './grid';
import { importLegacyModel } from './legacyImport';
import { copyMembers, createBeamBetween, createColumnAtGrid, createColumnBetween, deleteMembers, memberLength, memberVolume, updateMembers } from './members';
import { addNode, deleteNodes, ensureNode, findNodeAt, mergeDuplicateNodes, updateNode } from './nodes';
import { createProject, nextId } from './project';
import { parseProject, serializeProject, stampSaved, ProjectFileError } from './serialize';
import { addStory, deleteStory, duplicateStory, storyHeight, updateStory } from './story';

const demo = () => buildDemoProject(new Date('2026-12-10T00:00:00Z'));

describe('project creation', () => {
  it('creates an empty project with metadata and defaults', () => {
    const p = createProject({ name: 'Test', engineer: 'Eng' }, new Date('2026-01-01T00:00:00Z'));
    expect(p.meta.name).toBe('Test');
    expect(p.meta.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(p.schemaVersion).toBe(8); // review M-06: schema v8 (section provenance)
    expect(p.settings.coordinateSystem).toBe('global-rh-z-up');
    expect(p.nodes).toEqual([]);
  });

  it('nextId pads and skips taken ids', () => {
    expect(nextId('N', [])).toBe('N-001');
    expect(nextId('N', ['N-001', 'N-007'])).toBe('N-008');
  });
});

describe('serialization', () => {
  it('round-trips the demo project without loss', () => {
    const p = demo();
    const back = parseProject(serializeProject(p));
    expect(back).toEqual(p);
  });

  it('rejects broken files with messages', () => {
    expect(() => parseProject('{')).toThrow(ProjectFileError);
    expect(() => parseProject('{"schema":"other"}')).toThrow(/CIVILVERSE/);
    const p = JSON.parse(serializeProject(demo()));
    p.nodes[0].x = 'abc';
    expect(() => parseProject(JSON.stringify(p))).toThrow(/schema/);
    p.nodes[0].x = 0;
    p.schemaVersion = 99;
    expect(() => parseProject(JSON.stringify(p))).toThrow(/รุ่นใหม่กว่า/);
  });

  it('stampSaved bumps version', () => {
    const p = stampSaved(demo(), new Date('2027-01-01T00:00:00Z'));
    expect(p.meta.projectVersion).toBe(1);
    expect(p.meta.modifiedAt).toBe('2027-01-01T00:00:00.000Z');
  });
});

describe('grid', () => {
  it('generates from spacings and labels A.. / 1..', () => {
    let p = createProject();
    p = setGrid(p, 'x', coordsFromSpacings([4000, 4000, 4000]));
    p = setGrid(p, 'y', [0, 5000, 10000]);
    expect(p.grids.x.map(g => [g.label, g.coord])).toEqual([['A', 0], ['B', 4000], ['C', 8000], ['D', 12000]]);
    expect(p.grids.y.map(g => g.label)).toEqual(['1', '2', '3']);
  });

  it('refuses duplicates and supports add/rename', () => {
    let p = setGrid(createProject(), 'x', [0, 4000]);
    expect(() => addGridLine(p, 'x', 4000)).toThrow();
    p = addGridLine(p, 'x', 6000, 'X9');
    expect(p.grids.x.at(-1)!.label).toBe('X9');
    const id = p.grids.x[0].id;
    p = updateGridLine(p, id, { label: 'AA' });
    expect(p.grids.x[0].label).toBe('AA');
  });

  it('editing a referenced grid requires a decision and moves or detaches nodes', () => {
    const p = demo();
    const B = p.grids.x.find(g => g.label === 'B')!;
    const imp = gridImpact(p, B.id);
    expect(imp.nodeIds.length).toBe(12); // 3 y-lines × 4 levels
    expect(() => updateGridLine(p, B.id, { coord: 4500 })).toThrow(/ย้าย/);
    const moved = updateGridLine(p, B.id, { coord: 4500 }, 'move-objects');
    expect(moved.nodes.filter(n => n.grid.x === B.id).every(n => n.x === 4500)).toBe(true);
    const detached = updateGridLine(p, B.id, { coord: 4500 }, 'detach-objects');
    expect(detached.nodes.filter(n => n.x === 4000).every(n => n.grid.x === null)).toBe(true);
    expect(() => deleteGridLine(p, B.id)).toThrow();
    expect(deleteGridLine(p, B.id, true).grids.x.length).toBe(3);
  });
});

describe('stories', () => {
  it('computes heights and refuses duplicate levels/names', () => {
    const p = demo();
    const s2 = p.stories.find(s => s.name === 'Floor 2')!;
    expect(storyHeight(p, s2.id)).toBe(3000);
    expect(() => addStory(p, 'X', 3000)).toThrow(/ซ้ำ/);
    expect(() => addStory(p, 'Roof', 12000)).toThrow(/ซ้ำ/);
    expect(addStory(p, 'Foundation', -1500).stories.length).toBe(5);
  });

  it('protects referenced stories', () => {
    const p = demo();
    const roof = p.stories.find(s => s.name === 'Roof')!;
    expect(() => deleteStory(p, roof.id)).toThrow();
    const q = deleteStory(p, roof.id, true);
    expect(q.nodes.length).toBe(36);
    expect(() => updateStory(p, roof.id, { elevation: 9500 })).toThrow();
    const r = updateStory(p, roof.id, { elevation: 9500 }, true);
    expect(r.nodes.filter(n => n.storyId === roof.id).every(n => n.z === 9500)).toBe(true);
  });

  it('duplicates a story with nodes and beams', () => {
    const p = demo();
    const roof = p.stories.find(s => s.name === 'Roof')!;
    const q = duplicateStory(p, roof.id, 'Roof 2', 12000);
    expect(q.nodes.length).toBe(60);
    expect(q.members.filter(m => m.type === 'beam').length).toBe(68);
  });
});

describe('nodes', () => {
  it('creates by coordinates and snaps within tolerance', () => {
    let p = createProject();
    const r1 = ensureNode(p, { x: 0, y: 0, z: 0 });
    p = r1.project;
    const r2 = ensureNode(p, { x: 0.5, y: 0, z: 0 });
    expect(r2.created).toBe(false);
    expect(r2.id).toBe(r1.id);
    expect(findNodeAt(p, 10, 0, 0)).toBeNull();
  });

  it('merges duplicates and removes resulting zero-length members', () => {
    let p = createProject();
    p = { ...p, settings: { ...p.settings, mergeTolerance: 1 } };
    p = { ...p, materials: [sampleConcrete('M', 'c', 24)], sections: [{ id: 'S', name: 's', shape: 'rect', dims: { b: 200, h: 200 }, materialId: 'M', source: '', sample: false, verification: null }] };
    p = addNode(p, { x: 0, y: 0, z: 0 });
    p = addNode(p, { x: 0, y: 0, z: 3000 });
    // force a near-duplicate bypassing snap
    p = { ...p, nodes: [...p.nodes, { ...p.nodes[1], id: 'N-099', z: 3000.4 }] };
    p = createColumnBetween(p, 'N-001', 'N-099', { sectionId: 'S', materialId: 'M' }).project;
    p = { ...p, members: [...p.members, { ...p.members[0], id: 'C-002', startNode: 'N-002', endNode: 'N-099' }] };
    const { project, report } = mergeDuplicateNodes(p);
    expect(project.nodes.length).toBe(2);
    expect(report.merged[0]).toEqual({ kept: 'N-002', removed: ['N-099'] });
    expect(report.removedMembers).toEqual(['C-002']);
    expect(project.members[0].endNode).toBe('N-002');
  });

  it('does not delete connected nodes without cascade; refuses moving onto another node', () => {
    const p = demo();
    const n = p.nodes[0];
    expect(() => deleteNodes(p, [n.id])).toThrow(/เชื่อม/);
    expect(deleteNodes(p, [n.id], true).members.length).toBe(87 - 1);
    expect(() => updateNode(p, n.id, { x: 4000 })).toThrow(/ซ้อน/);
    const q = updateNode(p, n.id, { x: -100 });
    expect(q.nodes[0].grid.x).toBeNull();
  });
});

describe('materials and sections', () => {
  it('rectangle and circle properties', () => {
    const r = computeSectionProps({ shape: 'rect', dims: { b: 250, h: 500 } });
    if (r.status !== 'ok') throw new Error();
    expect(r.props.A).toBe(125000);
    expect(r.props.Iy).toBeCloseTo((250 * 500 ** 3) / 12, 6);
    expect(r.props.Iz).toBeCloseTo((500 * 250 ** 3) / 12, 6);
    expect(r.props.Sy).toBeCloseTo((250 * 500 ** 2) / 6, 6);
    // square: J ≈ 0.1406 a⁴ (Timoshenko β = 0.141)
    expect(rectTorsionJ(400, 400) / 400 ** 4).toBeCloseTo(0.1406, 3);
    const c = computeSectionProps({ shape: 'circle', dims: { d: 600 } });
    if (c.status !== 'ok') throw new Error();
    expect(c.props.A).toBeCloseTo(Math.PI * 300 ** 2, 6);
    expect(c.props.J).toBeCloseTo(2 * c.props.Iy, 6);
  });

  it('invalid dimensions; steel shapes are computed (Package 01.8a)', () => {
    expect(computeSectionProps({ shape: 'rect', dims: { b: 0, h: 500 } }).status).toBe('invalid');
    expect(computeSectionProps({ shape: 'H', dims: { h: 200, b: 100, tw: 5.5, tf: 8 } }).status).toBe('ok');
    expect(computeSectionProps({ shape: 'H', dims: { h: 200, b: 100, tw: 5.5, tf: 100 } }).status).toBe('invalid');
  });

  it('material validation and usage protection', () => {
    const bad = { ...sampleConcrete('X', 'x', 24), fc: -5 };
    expect(materialProblems(bad).length).toBeGreaterThan(0);
    const p = demo();
    expect(() => addMaterial(p, bad)).toThrow();
    expect(() => deleteMaterial(p, 'MAT-C24')).toThrow(/ถูกใช้/);
    expect(deleteMaterial(p, 'MAT-C28').materials.length).toBe(3);
  });
});

describe('columns and beams', () => {
  it('demo model has the specified counts', () => {
    const p = demo();
    expect(p.nodes.length).toBe(48);
    expect(p.members.filter(m => m.type === 'column').length).toBe(36);
    expect(p.members.filter(m => m.type === 'beam').length).toBe(51);
    for (const s of p.stories.slice(1)) expect(p.members.filter(m => m.type === 'beam' && m.storyId === s.id).length).toBe(17);
    expect(validateProject(p).filter(i => i.severity === 'error')).toEqual([]);
  });

  it('length and volume follow real data', () => {
    const p = demo();
    const c = p.members.find(m => m.type === 'column')!;
    expect(memberLength(p, c)).toBe(3000);
    expect(memberVolume(p, c)).toBe(400 * 400 * 3000);
    const b = p.members.find(m => m.type === 'beam')!;
    expect(memberLength(p, b)).toBe(4000);
  });

  it('refuses zero-length and duplicate members', () => {
    const p = demo();
    const n = p.nodes[0];
    expect(() => createColumnBetween(p, n.id, n.id, { sectionId: 'SEC-C400', materialId: 'MAT-C24' })).toThrow(/ตำแหน่งเดียวกัน/);
    const c = p.members.find(m => m.type === 'column')!;
    expect(() => createColumnBetween(p, c.startNode, c.endNode, { sectionId: 'SEC-C400', materialId: 'MAT-C24' })).toThrow(/อยู่แล้ว/);
    expect(() => createBeamBetween(p, c.startNode, c.startNode, { sectionId: 'SEC-B250', materialId: 'MAT-C24' })).toThrow();
  });

  it('creates a column by grid intersection', () => {
    let p = demo();
    p = addStory(p, 'Penthouse', 12000);
    const A = p.grids.x[0], one = p.grids.y[0];
    const roof = p.stories.find(s => s.name === 'Roof')!, ph = p.stories.find(s => s.name === 'Penthouse')!;
    const r = createColumnAtGrid(p, A.id, one.id, roof.id, ph.id, { sectionId: 'SEC-C400', materialId: 'MAT-C24' });
    expect(r.project.nodes.length).toBe(49);
    expect(memberLength(r.project, r.project.members.find(m => m.id === r.id)!)).toBe(3000);
  });

  it('edits properties, copies, moves and deletes', () => {
    const p = demo();
    const b = p.members.find(m => m.type === 'beam')!;
    const q = updateMembers(p, [b.id], { sectionId: 'SEC-C400', rotation: Math.PI / 2 });
    expect(q.members.find(m => m.id === b.id)!.sectionId).toBe('SEC-C400');
    expect(() => updateMembers(p, [b.id], { sectionId: 'NOPE' })).toThrow();
    expect(() => updateMembers(p, [b.id], { offsets: { start: 3000, end: 2000 } })).toThrow();
    const c = copyMembers(p, [b.id], [0, 0, 3000]);
    expect(c.ids).toEqual([]); // target already has the same beam
    const c2 = copyMembers(p, [b.id], [0, 2500, 0]);
    expect(c2.ids.length).toBe(1);
    expect(c2.project.nodes.length).toBe(50);
    const mv = copyMembers(c2.project, c2.ids, [0, 1000, 0], true);
    expect(mv.ids).toEqual(c2.ids);
    expect(mv.project.nodes.length).toBe(50); // old nodes dropped, new created
    expect(deleteMembers(p, [b.id]).members.length).toBe(86);
  });
});

describe('validation', () => {
  it('detects bad references, zero length, duplicates and disconnected members', () => {
    let p = demo();
    const n0 = p.nodes[0];
    p = { ...p, nodes: [...p.nodes, { ...n0, id: 'N-DUP' }, { ...n0, id: 'N-FAR', x: 50000, y: 50000 }, { ...n0, id: 'N-FAR2', x: 50000, y: 50000, z: 3000 }] };
    p = {
      ...p,
      members: [
        ...p.members,
        { ...p.members[0], id: 'C-ZERO', startNode: n0.id, endNode: 'N-DUP' },
        { ...p.members[0], id: 'C-BADREF', endNode: 'N-404', sectionId: 'SEC-404' },
        { ...p.members[0], id: 'C-ALONE', startNode: 'N-FAR', endNode: 'N-FAR2' },
        { ...p.members[0], id: p.members[0].id },
      ],
    };
    const codes = new Set(validateProject(p).map(i => i.code));
    for (const c of ['DUPLICATE_NODE', 'ZERO_LENGTH_MEMBER', 'MISSING_NODE_REF', 'INVALID_SECTION_REF', 'DISCONNECTED_MEMBER', 'DUPLICATE_ID', 'DISCONNECTED_GROUPS']) expect(codes).toContain(c);
  });

  it('flags invalid section dimensions and unknown units', () => {
    const p = demo();
    const q = { ...p, sections: [...p.sections, { id: 'SEC-BAD', name: 'bad', shape: 'rect' as const, dims: { b: -1, h: 100 }, materialId: 'MAT-C24', source: '', sample: false, verification: null }], settings: { ...p.settings, units: { ...p.settings.units, force: 'lbf' as never } } };
    const codes = validateProject(q).map(i => i.code);
    expect(codes).toContain('INVALID_SECTION_DIMENSION');
    expect(codes).toContain('INCONSISTENT_UNITS');
  });
});

describe('legacy import', () => {
  it('imports the old 3D Frame JSON (t, m)', () => {
    const legacy = {
      E: 2339371, sections: { COL: { b: 0.2, h: 0.2 }, BEAM: { b: 0.2, h: 0.4 }, 'C150': { A: 1e-3, label: 'C150' } },
      nodes: [{ id: '1A-0', x: 0, y: 0, z: 0 }, { id: '1A-1', x: 0, y: 0, z: 3 }, { id: '2A-0', x: 4, y: 0, z: 0 }, { id: '2A-1', x: 4, y: 0, z: 3 }],
      supports: { '1A-0': [1, 1, 1, 1, 1, 1], '2A-0': [1, 1, 1, 1, 1, 1] },
      members: [{ id: 'C1 1A', i: '1A-0', j: '1A-1', sec: 'COL' }, { id: 'C1 2A', i: '2A-0', j: '2A-1', sec: 'COL' }, { id: 'B1', i: '1A-1', j: '2A-1', sec: 'BEAM' }],
      cases: { DL: {} },
    };
    const { project, report } = importLegacyModel(legacy);
    expect(report).toMatchObject({ nodes: 4, columns: 2, beams: 1, sections: 2 });
    expect(project.nodes[1].z).toBe(3000);
    expect(project.sections.find(s => s.name === 'BEAM')!.dims).toEqual({ b: 200, h: 400 });
    expect(project.materials[0].kind === 'concrete' && project.materials[0].fc).toBeCloseTo(23.5, 0);
    expect(validateProject(project).filter(i => i.severity === 'error')).toEqual([]);
    expect(parseProject(serializeProject(project))).toEqual(project);
  });
});
