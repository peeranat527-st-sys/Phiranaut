/**
 * TS ↔ Python contract (Package 01.1, R08).
 *
 * Builds a set of project files and records what the TypeScript side does with them:
 *  - samples/schema-contract.json      : raw JSON text → accepted? + unknown field paths
 *  - samples/validation-contract.json  : project → sorted list of "severity:CODE" issues
 * engine/tests/test_contract.py checks that the Python engine gives identical answers.
 * Regenerate with:  $env:UPDATE_SAMPLES=1; npx vitest run contract
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { materialValues } from '../core/library/materials';
import { projectQuantities } from '../core/model/quantities';
import { parseProjectWithReport } from '../core/model/serialize';
import type { Member, Project } from '../core/model/schema';
import { sortedStories } from '../core/model/story';
import { validateProject } from '../core/validation/validate';
import { ensureSampleRoofSections, generateRoofFraming } from '../core/model/trusses';
import { ensureSampleRafterSections, generateRafterRoof } from '../core/model/rafters';

const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../../../samples');
const FIXED = new Date('2026-12-10T00:00:00.000Z');
const base = (): Project => {
  const p = buildDemoProject(FIXED);
  p.meta.projectId = 'demo-0000-0000-0000-000000000001';
  return JSON.parse(JSON.stringify(p));
};
const J = (p: unknown) => JSON.stringify(p);
/** settings.units as schema v1/v2 stored them (one unit per dimension, old SI preset) */
const V2_SI = { length: 'm', force: 'kN', stress: 'MPa', mass: 'kg', angle: 'deg', moment: 'kN·m', area: 'mm²', volume: 'm³', density: 'kg/m³' };

// ---------------------------------------------------------------- schema cases (raw text)
function schemaCases(): { name: string; text: string }[] {
  const demo = J(base());
  const mut = (name: string, f: (r: Record<string, any>) => void) => { const r = JSON.parse(demo); f(r); return { name, text: J(r) }; };
  return [
    { name: 'demo', text: demo },
    mut('unknown fields at several levels', r => { r.customTopLevel = { a: 1 }; r.nodes[0].vendorTag = 'x'; r.members[3].note = 'keep me'; r.settings.extraSetting = true; r.future.loadCases = []; }),
    mut('number given as string', r => { r.nodes[0].x = '1000'; }),
    mut('boolean given as number', r => { r.nodes[0].y = true; }),
    mut('number given as boolean field', r => { r.grids.visible = 1; }),
    mut('sample flag as string', r => { r.materials[0].sample = 'true'; }),
    mut('id as number', r => { r.nodes[0].id = 5; }),
    mut('empty id', r => { r.nodes[0].id = ''; }),
    mut('unknown display unit', r => { r.settings.units.structureLength.unit = 'inch'; }),
    mut('prototype unit name', r => { r.settings.units.force.unit = 'toString'; }),
    // Package 01.3: schema v3 display units per quantity kind
    mut('unit of another dimension', r => { r.settings.units.sectionInertia.unit = 'cm³'; }),
    mut('digits too large', r => { r.settings.units.sectionLength.digits = 11; }),
    mut('digits not an integer', r => { r.settings.units.sectionLength.digits = 2.5; }),
    mut('digits as string', r => { r.settings.units.force.digits = '3'; }),
    mut('missing quantity kind', r => { delete r.settings.units.lineLoad; }),
    mut('unit setting as plain string (v2 shape in a v3 file)', r => { r.settings.units.force = 'kN'; }),
    mut('unknown key in a unit setting', r => { r.settings.units.force.note = 'kept'; }),
    mut('v2 file is migrated (SI)', r => { r.schemaVersion = 2; r.settings.units = { ...V2_SI, vendorUnit: 'x' }; }),
    mut('v2 file is migrated (MKS)', r => { r.schemaVersion = 2; r.settings.units = { ...V2_SI, length: 'm', force: 'tf', stress: 'ksc', moment: 'tf·m', area: 'cm²' }; }),
    mut('v2 file is migrated (N-mm)', r => { r.schemaVersion = 2; r.settings.units = { ...V2_SI, length: 'mm', force: 'N', moment: 'N·mm', volume: 'mm³' }; }),
    mut('v2 file with unknown unit', r => { r.schemaVersion = 2; r.settings.units = { ...V2_SI, length: 'inch' }; }),
    mut('v2 file with prototype unit name', r => { r.schemaVersion = 2; r.settings.units = { ...V2_SI, force: 'toString' }; }),
    // schema v8 (review M-06): every older version migrates to v8; sections without provenance become
    // unverified (source '', sample false, verification null) — never verified automatically
    ...[1, 2, 3, 4, 5, 6, 7].map(v => mut(`v${v} file migrates to v8 (sections unverified)`, r => {
      r.schemaVersion = v;
      if (v <= 2) r.settings.units = { ...V2_SI };
      for (const x of r.sections) { delete x.source; delete x.sample; delete x.verification; }
      r.sections[0].vendorNote = 'kept'; // unknown field survives the migration
    })),
    mut('v7 file that already carries a sample flag keeps it', r => { r.schemaVersion = 7; for (const x of r.sections) { delete x.verification; } }),
    mut('section sample flag as string', r => { r.sections[0].sample = 'true'; }),
    mut('section verification without snapshot', r => { r.sections[0].sample = false; r.sections[0].verification = { standard: 'Example Std (test)', clause: 'T1', verifiedBy: 'T', verifiedAt: '2026-12-10T00:00:00.000Z', note: '' }; }),
    mut('unknown field inside a section verification', r => { const x = r.sections[0]; x.sample = false; x.verification = { standard: 'Example Std (test)', clause: 'T1', verifiedBy: 'T', verifiedAt: '2026-12-10T00:00:00.000Z', snapshot: { shape: x.shape, dims: x.dims, materialId: x.materialId }, note: '', reviewer2: 'kept' }; }),
    mut('v2 file without units', r => { r.schemaVersion = 2; delete r.settings.units; }),
    mut('non-integer projectVersion', r => { r.meta.projectVersion = 1.5; }),
    mut('negative projectVersion', r => { r.meta.projectVersion = -1; }),
    mut('section dim as string', r => { r.sections[0].dims.b = '300'; }),
    mut('missing field', r => { delete r.members[0].rotation; }),
    mut('null in non-nullable', r => { r.members[0].sectionId = null; }),
    mut('unknown member type', r => { r.members[0].type = 'brace'; }),
    mut('unknown section shape', r => { r.sections[0].shape = 'T'; }),
    mut('poisson out of range', r => { r.materials[0].poisson = 0.5; }),
    mut('zero merge tolerance', r => { r.settings.mergeTolerance = 0; }),
    mut('nodal load with 5 components', r => { r.future.nodalLoads = [{ id: 'L1', caseId: 'DL', nodeId: 'N-001', F: [0, 0, -1, 0, 0] }]; }),
    mut('valid nodal load', r => { r.future.nodalLoads = [{ id: 'L1', caseId: 'DL', nodeId: 'N-001', F: [0, 0, -1, 0, 0, 0] }]; }),
    mut('analysisResults not null', r => { r.future.analysisResults = {}; }),
    mut('newer schema version', r => { r.schemaVersion = 6; }),
    mut('schema version 0', r => { r.schemaVersion = 0; }),
    mut('fractional schema version', r => { r.schemaVersion = 1.5; }),
    // Package 01.2: v1 → v2 migration (members get metadata {}, materials verification null)
    mut('v1 file is migrated', r => { r.schemaVersion = 1; r.settings.units = { ...V2_SI }; for (const m of r.members) delete m.metadata; for (const m of r.materials) delete m.verification; r.members[0].legacyNote = 'kept'; }),
    mut('v3 file without member metadata', r => { delete r.members[0].metadata; }),
    mut('member metadata not an object', r => { r.members[0].metadata = 'x'; }),
    mut('verification record without clause', r => { r.materials[0].verification = { standard: 'Std 1', clause: '', verifiedBy: 'A', verifiedAt: '2026-12-10T00:00:00.000Z', values: {}, note: '' }; }),
    mut('verification values not finite', r => { r.materials[0].verification = { standard: 'Std 1', clause: '1', verifiedBy: 'A', verifiedAt: '2026-12-10T00:00:00.000Z', values: { E: null }, note: '' }; }),
    mut('wrong schema id', r => { r.schema = 'other'; }),
    mut('negative offset (schema accepts, validation reports)', r => { r.members[0].offsets.start = -10; }),
    // Package 01.6 schema
    mut('v4 file without foundations', r => { r.schemaVersion = 4; delete r.footings; delete r.piles; }),
    mut('unknown pile type', r => { r.piles[0].type = 'micro'; }),
    mut('pile size zero', r => { r.piles[0].size = 0; }),
    mut('footing size negative', r => { r.footings[0].size.H = -1; }),
    mut('unknown footing kind', r => { r.footings[0].kind = 'raft'; }),
    mut('as-built without note', r => { r.piles[0].asBuilt = { x: 0, y: 0, surveyedAt: '' }; }),
    // 01.5 review M06: one reserved-key policy — "__proto__" removed and reported, "constructor" kept
    { name: 'reserved and prototype-named keys', text: demo.replace('{', '{"constructor":"retained","prototype":{"a":1},"__proto__":{"polluted":true},').replace('"metadata": {}', '"metadata": {"__proto__": {"x": 1}, "constructor": 2}') },
    { name: 'infinite coordinate', text: demo.replace(/"x":\s*0(?=[,}])/, '"x": 1e999') },
    { name: 'not an object', text: '[1,2,3]' },
  ];
}

// ---------------------------------------------------------------- validation cases
function validationCases(): { name: string; project: Project }[] {
  const cases: { name: string; project: Project }[] = [];
  const add = (name: string, f: (p: Project) => void) => { const p = base(); f(p); cases.push({ name, project: p }); };
  const col = (p: Project) => p.members.find(m => m.type === 'column')!;
  const beam = (p: Project) => p.members.find(m => m.type === 'beam')!;
  add('demo', () => {});
  add('duplicate node, zero length, bad section ref', p => {
    const n0 = { ...p.nodes[0], id: 'N-DUP' }; p.nodes.push(n0);
    p.members.push({ ...col(p), id: 'C-ZERO', endNode: 'N-DUP' } as Member, { ...col(p), id: 'C-BAD', sectionId: 'SEC-404' } as Member);
  });
  add('negative offset', p => { col(p).offsets.start = -10; });
  add('offsets longer than member', p => { col(p).offsets = { start: 2000, end: 2000 }; });
  add('member story mismatch', p => { (beam(p) as Extract<Member, { type: 'beam' }>).storyId = 'ST-04'; (col(p) as Extract<Member, { type: 'column' }>).topStoryId = null; });
  add('invalid member story ref', p => { (beam(p) as Extract<Member, { type: 'beam' }>).storyId = 'ST-404'; });
  add('duplicate member of different type', p => { const c = col(p); p.members.push({ ...c, id: 'B-900', type: 'beam', storyId: null, usageOverride: null, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 8 } as unknown as Member); });
  add('section problems', p => {
    p.sections[0].dims.b = 0;
    p.sections.push({ id: 'SEC-H', name: 'H 200', shape: 'H', dims: { h: 200, b: 100, tw: 5.5, tf: 8 }, materialId: p.materials[0].id, source: '', sample: false, verification: null });
    p.sections.push({ id: 'SEC-MISS', name: 'rect missing h', shape: 'rect', dims: { b: 200 }, materialId: 'MAT-404', source: '', sample: false, verification: null });
  });
  add('material problems', p => {
    const c = p.materials.find(m => m.kind === 'concrete')!;
    Object.assign(c, { sample: false, source: '', fc: 5, density: 1000 });
    const s = p.materials.find(m => m.kind !== 'concrete');
    if (s) Object.assign(s, { sample: false, source: 'SAMPLE something', fu: 1, E: 100000 });
  });
  // Package 01.2 (M04): a source text alone is not a verification
  add('non-sample material with reference text only', p => { Object.assign(p.materials[0], { sample: false, source: 'มยผ. 1103 (example reference)' }); });
  add('verified material with matching record', p => { verify(p, 0); });
  add('verification record does not match values', p => { verify(p, 0); (p.materials[0] as { E: number }).E += 1; });
  add('verification record names sample text', p => { verify(p, 0); p.materials[0].verification!.standard = 'SAMPLE data'; });
  // Package 01.2 (M03): coordinates whose distance overflows
  add('non-finite geometry', p => { const c = col(p); p.nodes.find(n => n.id === c.startNode)!.x = -1.5e308; p.nodes.find(n => n.id === c.endNode)!.x = 1.5e308; });
  add('reversed, inclined and vertical members', p => {
    const c = col(p); [c.startNode, c.endNode] = [c.endNode, c.startNode];
    const c2 = p.members.filter(m => m.type === 'column')[1]; const top = p.nodes.find(n => n.id === c2.endNode)!; top.x += 50;
    const b = beam(p); const nb = p.nodes.find(n => n.id === b.endNode)!; const na = p.nodes.find(n => n.id === b.startNode)!;
    p.members.push({ ...b, id: 'B-VERT', startNode: na.id, endNode: p.members.find(m => m.type === 'column' && m.startNode === na.id)?.endNode ?? nb.id } as Member);
  });
  add('references and levels', p => {
    p.nodes[0].storyId = 'ST-404';
    p.nodes[1].grid = { x: 'GX-404', y: p.nodes[1].grid.y };
    p.nodes[2].x += 10; p.nodes[2].z += 10;
    p.stories.push({ ...p.stories[1], id: 'ST-DUP', name: 'dup level' });
    p.nodes.push({ ...p.nodes[3], id: 'N-ISO', x: 99999, y: 99999 });
    p.members.push({ ...col(p), id: 'C-DANGLING', startNode: 'N-404' } as Member);
    p.members.push({ ...p.members[0], id: p.members[1].id } as Member);
  });
  add('disconnected groups', p => {
    const z = p.stories[0].elevation;
    p.nodes.push({ id: 'N-F1', x: 90000, y: 0, z, storyId: p.stories[0].id, grid: { x: null, y: null }, restraintId: null, metadata: {} },
      { id: 'N-F2', x: 96000, y: 0, z, storyId: p.stories[0].id, grid: { x: null, y: null }, restraintId: null, metadata: {} });
    p.members.push({ ...beam(p), id: 'B-FAR', startNode: 'N-F1', endNode: 'N-F2', storyId: p.stories[0].id } as Member);
  });
  // 01.5 review C01: physical line (after level offsets) is what end offsets are measured on
  const lone = (p: Project, a: [number, number, number], b: [number, number, number], extra: Record<string, unknown>) => {
    p.nodes.push({ id: 'N-P1', x: a[0], y: a[1], z: a[2], storyId: null, grid: { x: null, y: null }, restraintId: null, metadata: {} },
      { id: 'N-P2', x: b[0], y: b[1], z: b[2], storyId: null, grid: { x: null, y: null }, restraintId: null, metadata: {} });
    p.members.push({ ...beam(p), id: 'B-PHYS', startNode: 'N-P1', endNode: 'N-P2', storyId: null, cardinalPoint: 10, levelOffsets: { start: 0, end: 0 }, offsets: { start: 0, end: 0 }, ...extra } as Member);
  };
  add('physical line shorter than end offsets', p => lone(p, [90000, 0, 0], [90000, 0, 3000], { levelOffsets: { start: 0, end: -2500 }, offsets: { start: 1000, end: 0 } }));
  add('physical line longer than analytical', p => lone(p, [90000, 0, 0], [94000, 0, 0], { levelOffsets: { start: 0, end: 3000 }, offsets: { start: 4500, end: 0 } }));
  add('level offsets collapse physical line', p => lone(p, [90000, 0, 0], [90000, 0, 3000], { levelOffsets: { start: 0, end: -3000 } }));
  add('physical length out of range', p => lone(p, [90000, 0, 0], [94000, 0, 0], { levelOffsets: { start: -1.7e308, end: 1.7e308 } }));
  // re-review C01: finite length, physical end coordinates overflow
  add('physical end coordinates out of range', p => lone(p, [90000, 0, 1e308], [94000, 0, 1e308], { levelOffsets: { start: 1e308, end: 1e308 } }));
  // Package 01.6: foundations (base = demo with 12 pile caps / 48 piles, two piles surveyed)
  const pile = (p: Project, i: number) => p.piles[i] as Record<string, any>;
  add('pile head above cap', p => { pile(p, 0).headZ = 100; });
  add('pile head below cap', p => { pile(p, 0).headZ = -700; });
  add('pile outside cap', p => { pile(p, 0).design.x += 2000; });
  add('pile close to cap edge', p => { pile(p, 4).design.x -= 100; });
  add('piles overlap', p => { pile(p, 5).design = { ...pile(p, 4).design }; });
  add('piles closer than sample spacing', p => { pile(p, 5).design.x = pile(p, 4).design.x + 400; });
  add('pile footing missing', p => { pile(p, 6).footingId = 'F-404'; });
  add('pile in spread footing', p => { (p.footings[2] as Record<string, any>).kind = 'spread'; });
  add('pile cap without piles', p => { p.piles = p.piles.filter(q => q.footingId !== p.footings[3].id); });
  add('footing top not at column base', p => { p.footings[4].topZ = -200; });
  add('footing column node missing', p => { p.footings[5].columnNodeId = 'N-404'; });
  add('footing material missing', p => { p.footings[6].materialId = 'MAT-404'; });
  add('as-built deviation and eccentricity', p => {
    for (const q of p.piles.filter(x => x.footingId === p.footings[7].id)) q.asBuilt = { x: q.design.x + 120, y: q.design.y, surveyedAt: '', note: '' };
  });
  add('as-built outside cap', p => { const q = p.piles.find(x => x.footingId === p.footings[8].id)!; q.asBuilt = { x: q.design.x - 900, y: q.design.y, surveyedAt: '', note: '' }; });
  add('rotated cap with bored piles', p => {
    const f = p.footings[9]; f.rotation = Math.PI / 6;
    for (const q of p.piles.filter(x => x.footingId === f.id)) {
      const lx = q.design.x - f.center.x, ly = q.design.y - f.center.y, c = Math.cos(f.rotation), s = Math.sin(f.rotation);
      q.design = { x: f.center.x + lx * c - ly * s, y: f.center.y + lx * s + ly * c }; q.type = 'bored';
    }
    // as-built 250 mm along the cap's LOCAL y from the last pile → outside the rotated cap
    const q = p.piles.filter(x => x.footingId === f.id).at(-1)!;
    q.asBuilt = { x: q.design.x - 250 * Math.sin(f.rotation), y: q.design.y + 250 * Math.cos(f.rotation), surveyedAt: '', note: '' };
  });
  add('duplicate pile id', p => { p.piles.push({ ...p.piles[0] }); });
  // PR #7 review: square overlap from the real shape, column outside its footing
  add('square piles overlap at the corners', p => { pile(p, 5).design = { x: pile(p, 4).design.x + 200, y: pile(p, 4).design.y + 200 }; });
  add('square piles touching', p => { pile(p, 5).design = { x: pile(p, 4).design.x + 220, y: pile(p, 4).design.y }; });
  add('column base outside footing', p => { p.footings[10].center.x += 10000; for (const q of p.piles.filter(x => x.footingId === p.footings[10].id)) q.design.x += 10000; });
  add('rotated footing leaves the column outside', p => {
    const f = p.footings[11]; f.kind = 'spread'; f.size = { B: 1500, L: 1000, H: 400 }; f.center.x += 600; f.rotation = Math.PI / 2;
    p.piles = p.piles.filter(x => x.footingId !== f.id);
  });
  // PR #8 re-review N01: touching / just overlapping on a cap rotated 40°
  const rot40 = (d: number) => (p: Project) => {
    const f = p.footings[9], r = (40 * Math.PI) / 180;
    const ps = p.piles.filter(x => x.footingId === f.id);
    const c = f.center;
    f.rotation = r;
    for (const [k, q] of ps.entries()) q.design = { x: c.x + [-330, 330, -330, 330][k] * Math.cos(r) - [-330, -330, 330, 330][k] * Math.sin(r), y: c.y + [-330, 330, -330, 330][k] * Math.sin(r) + [-330, -330, 330, 330][k] * Math.cos(r) };
    ps[1].design = { x: ps[0].design.x + d * Math.cos(r), y: ps[0].design.y + d * Math.sin(r) };
  };
  add('square piles touching on a cap rotated 40°', rot40(220));
  add('square piles overlapping 1e-3 mm on a cap rotated 40°', rot40(220 - 1e-3));
  // Package 01.7: slabs (demo: SL-001 on ground; SL-002…007 floor 2, SL-002 with OP-001; SL-008…013 floor 3; SL-014…019 precast roof)
  const slab = (p: Project, id: string) => p.slabs.find(s => s.id === id)!;
  const sq = (cx: number, cy: number, w: number, l = w) => [{ x: cx - w / 2, y: cy - l / 2 }, { x: cx + w / 2, y: cy - l / 2 }, { x: cx + w / 2, y: cy + l / 2 }, { x: cx - w / 2, y: cy + l / 2 }];
  const twin = (p: Project, id: string, extra: Partial<Project['slabs'][number]> = {}) => { const s = structuredClone(slab(p, id)); p.slabs.push({ ...s, id: 'SL-900', openings: [], ...extra }); };
  add('slab twin on one bay', p => twin(p, 'SL-003'));
  add('no issue: slab stacked below a bay', p => twin(p, 'SL-003', { levelOffset: -120 }));
  add('no issue: slab inside the opening of another', p => { slab(p, 'SL-003').openings.push({ id: 'OP-900', kind: 'stair', name: '', boundary: sq(6000, 2500, 2000), metadata: {} }); twin(p, 'SL-003', { boundary: sq(6000, 2500, 2000) }); });
  add('no issue: slab in the notch of an L', p => {
    slab(p, 'SL-003').boundary = [{ x: 4000, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 2500 }, { x: 6000, y: 2500 }, { x: 6000, y: 5000 }, { x: 4000, y: 5000 }];
    twin(p, 'SL-003', { boundary: sq(7000, 3750, 2000, 2500) });
  });
  add('slab overlapping the notch of an L', p => {
    slab(p, 'SL-003').boundary = [{ x: 4000, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 2500 }, { x: 6000, y: 2500 }, { x: 6000, y: 5000 }, { x: 4000, y: 5000 }];
    twin(p, 'SL-003', { boundary: sq(6999, 3749, 2000, 2500) });
  });
  add('cast slab on the base story without beams', p => { twin(p, 'SL-003', { storyId: sortedStories(p)[0].id, boundary: sq(20000, 2500, 4000, 5000) }); });
  add('precast span at 45 degrees', p => { slab(p, 'SL-014').spanAngle = Math.PI / 4; });
  add('slab on ground above the base', p => { slab(p, 'SL-001').storyId = sortedStories(p)[1].id; slab(p, 'SL-001').boundary = sq(30000, 5000, 4000); });
  add('slab topping ignored and thin', p => { slab(p, 'SL-001').topping = 30; slab(p, 'SL-001').thickness = 80; slab(p, 'SL-015').topping = 30; });
  add('slab story missing', p => { slab(p, 'SL-004').storyId = 'ST-X'; });
  add('slab bow tie', p => { slab(p, 'SL-004').boundary = [{ x: 8000, y: 0 }, { x: 12000, y: 3000 }, { x: 12000, y: 0 }, { x: 8000, y: 5000 }]; });
  add('openings: outside, overlapping, invalid, duplicate id', p => {
    slab(p, 'SL-005').openings.push({ id: 'OP-901', kind: 'shaft', name: '', boundary: sq(500, 7500, 1000), metadata: {} });
    slab(p, 'SL-006').openings.push({ id: 'OP-902', kind: 'shaft', name: '', boundary: sq(5000, 7500, 600), metadata: {} }, { id: 'OP-903', kind: 'shaft', name: '', boundary: sq(5200, 7500, 600), metadata: {} });
    slab(p, 'SL-007').openings.push({ id: 'OP-904', kind: 'shaft', name: '', boundary: [{ x: 9000, y: 7000 }, { x: 9600, y: 7600 }, { x: 9600, y: 7000 }, { x: 9000, y: 7800 }], metadata: {} });
    slab(p, 'SL-008').openings.push({ id: 'OP-001', kind: 'shaft', name: '', boundary: sq(2000, 2500, 600), metadata: {} });
  });
  add('no issue: opening touching another opening', p => {
    slab(p, 'SL-006').openings.push({ id: 'OP-902', kind: 'shaft', name: '', boundary: sq(5000, 7500, 600), metadata: {} }, { id: 'OP-903', kind: 'shaft', name: '', boundary: sq(5600, 7500, 600), metadata: {} });
  });
  // PR #10 review P2-1: an opening with a notch at a vertex; the slab's edge runs outside it there
  add('slab across the notch of an opening', p => {
    p.slabs = p.slabs.filter(s => s.storyId !== slab(p, 'SL-008').storyId || s.id === 'SL-008');
    const big = slab(p, 'SL-008');
    big.boundary = sq(5000, 1000, 12000, 4000);
    big.openings = [{ id: 'OP-905', kind: 'stair', name: '', boundary: [{ x: 0, y: 0 }, { x: 10000, y: 0 }, { x: 10000, y: 2000 }, { x: 3000, y: 2000 }, { x: 2500, y: 1500 }, { x: 2000, y: 2000 }, { x: 0, y: 2000 }], metadata: {} }];
    twin(p, 'SL-008', { boundary: sq(5000, 1500, 8000, 1000) });
  });
  // Package 01.8a: steel sections (properties, invalid proportions, weight, material mismatch)
  const steelBeam = (p: Project, sec: Record<string, unknown>, mat = 'MAT-S245') => {
    p.sections.push({ id: 'SEC-ST', name: 'steel', materialId: mat, source: '', sample: false, verification: null, ...sec } as Project['sections'][number]);
    lone(p, [90000, 0, 0], [96000, 0, 0], { sectionId: 'SEC-ST', materialId: mat, cardinalPoint: 8 });
  };
  add('steel H beam measured by weight', p => steelBeam(p, { shape: 'H', dims: { h: 200, b: 100, tw: 5.5, tf: 8 } }));
  add('steel lipped channel and tube', p => { steelBeam(p, { shape: 'lippedChannel', dims: { h: 100, b: 50, c: 20, t: 3.2 } }); p.sections.push({ id: 'SEC-T', name: 'tube', shape: 'CHS', dims: { d: 89.1, t: 3.2 }, materialId: 'MAT-S245', source: '', sample: false, verification: null }); });
  // independent review M-01: steel mass must be representable (underflow, member overflow, total overflow)
  const steelDensity = (p: Project, d: number) => { (p.materials.find(m => m.id === 'MAT-S245') as { density: number }).density = d; };
  const steelLine = (p: Project, k: number, y: number, length: number) => {
    p.nodes.push({ id: `N-M${k}A`, x: 90000, y, z: 0, storyId: null, grid: { x: null, y: null }, restraintId: null, metadata: {} },
      { id: `N-M${k}B`, x: 90000 + length, y, z: 0, storyId: null, grid: { x: null, y: null }, restraintId: null, metadata: {} });
    p.members.push({ ...beam(p), id: `B-M${k}`, startNode: `N-M${k}A`, endNode: `N-M${k}B`, storyId: null, cardinalPoint: 8, levelOffsets: { start: 0, end: 0 }, offsets: { start: 0, end: 0 }, sectionId: 'SEC-ST', materialId: 'MAT-S245' } as Member);
  };
  add('steel mass underflows (density 5e-324)', p => { steelBeam(p, { shape: 'H', dims: { h: 200, b: 100, tw: 5.5, tf: 8 } }); steelDensity(p, 5e-324); });
  add('steel member mass overflows', p => {
    steelBeam(p, { shape: 'H', dims: { h: 200, b: 100, tw: 5.5, tf: 8 } });
    steelLine(p, 1, 5000, 600000); // 600 m: 1.5672 m³
    steelDensity(p, 1.7e308);
  });
  add('steel total mass overflows, each member finite', p => {
    steelBeam(p, { shape: 'H', dims: { h: 200, b: 100, tw: 5.5, tf: 8 } });
    steelLine(p, 1, 5000, 600000);
    steelLine(p, 2, 9000, 600000);
    steelDensity(p, 1e308); // 2 × 1.5672e308 > max double
  });
  add('steel angle web too thick', p => steelBeam(p, { shape: 'angle', dims: { h: 50, b: 50, t: 50 } }));
  add('steel channel with concrete material', p => steelBeam(p, { shape: 'channel', dims: { h: 150, b: 75, tw: 6.5, tf: 10 } }, 'MAT-C24'));
  add('slab level out of range', p => { const st = p.stories.find(s => s.id === slab(p, 'SL-009').storyId)!; st.elevation = 1.7e308; slab(p, 'SL-009').levelOffset = 1.7e308; });
  // schema v8 (review M-06): section verification against the current data (snapshot)
  const verifySec = (p: Project, i: number) => {
    const x = p.sections[i];
    x.sample = false;
    x.verification = { standard: 'Example Standard 2026 (test)', clause: 'Table 1', verifiedBy: 'Test Engineer', verifiedAt: '2026-12-10T00:00:00.000Z', snapshot: { shape: x.shape, dims: { ...x.dims }, materialId: x.materialId }, note: 'contract test data' };
  };
  add('no issue: section verified, snapshot matches', p => verifySec(p, 0));
  add('section verification stale after a dimension change', p => { verifySec(p, 0); p.sections[0].dims.b += 50; });
  add('section verification stale after a material change', p => { verifySec(p, 0); p.sections[0].materialId = p.materials.find(m => m.kind === 'concrete' && m.id !== p.sections[0].materialId)!.id; });
  add('section verified but still marked sample', p => { verifySec(p, 1); p.sections[1].sample = true; });
  add('section verification names no standard', p => { verifySec(p, 0); p.sections[0].verification!.standard = 'SAMPLE DATA'; });
  // 01.5 review M02
  add('cardinal 11 on channel is pending', p => {
    p.sections.push({ id: 'SEC-CH', name: 'C 300', shape: 'channel', dims: { h: 300, b: 100, tw: 6, tf: 10 }, materialId: p.materials[0].id, source: '', sample: false, verification: null });
    lone(p, [90000, 0, 0], [94000, 0, 0], { sectionId: 'SEC-CH', cardinalPoint: 11 });
  });
  // Package 01.9a: steel roof trusses on the Roof level (webs pinned, verticals are framing)
  add('no issue: steel roof trusses', p => {
    const steel = p.materials.find(m => m.kind === 'steel')!.id;
    const s = ensureSampleRoofSections(p, steel);
    const roof = s.project.stories.find(x => x.name === 'Roof')!;
    const r = generateRoofFraming(s.project, {
      footprint: { x0: 0, x1: Math.max(...p.grids.x.map(g => g.coord)), y0: 0, y1: Math.max(...p.grids.y.map(g => g.coord)) },
      eaveZ: roof.elevation, ridgeAxis: 'x', maxTrussSpacing: 4000, materialId: steel, bracing: true,
      layout: { type: 'howe', profile: 'duo', pitchDeg: 20, heel: 300, panels: 0, maxPurlinSpacing: 1500, overhang: 600 },
      sections: { top: s.ids.chord, bottom: s.ids.chord, web: s.ids.web, purlin: s.ids.purlin, brace: s.ids.brace },
    });
    Object.assign(p, r.project);
  });
  // Package 01.9b: steel hip rafter roof with ties and struts over one 8 × 5 m part of the roof (keeps the file small)
  add('no issue: steel hip rafter roof with ties and struts', p => {
    const steel = p.materials.find(m => m.kind === 'steel')!.id;
    const s = ensureSampleRafterSections(p, steel);
    const roof = s.project.stories.find(x => x.name === 'Roof')!;
    const r = generateRafterRoof(s.project, {
      shape: 'hip', footprint: { x0: 0, x1: 8000, y0: 0, y1: 5000 }, eaveZ: roof.elevation, pitchDeg: 30, overhang: 600, ridgeAxis: 'x',
      maxRafterSpacing: 2000, maxPurlinSpacing: 1500, materialId: steel, posts: true, bracing: false, ties: true, struts: true,
      sections: { rafter: s.ids.rafter, ridge: s.ids.ridge, hip: s.ids.ridge, purlin: s.ids.purlin, post: s.ids.post, brace: null },
    });
    Object.assign(p, r.project);
  });
  add('release refs and vertical beams', p => {
    const b = p.members.filter(m => m.type === 'beam');
    b[0].releaseId = 'R-404';
    p.future.endReleases.push({ id: 'R-OK', name: 'pinned', start: [false, false, false, false, true, true], end: [false, false, false, false, true, true] });
    b[1].releaseId = 'R-OK';
    const n1 = p.nodes[0];
    p.nodes.push({ ...n1, id: 'N-V1', z: n1.z + 20000, storyId: null }, { ...n1, id: 'N-V2', z: n1.z + 21000, storyId: null }, { ...n1, id: 'N-V3', z: n1.z + 22000, storyId: null });
    p.members.push({ ...b[2], id: 'B-VTRUSS', startNode: 'N-V1', endNode: 'N-V2', storyId: null, metadata: { trussRole: 'vertical' } } as Member,
      { ...b[2], id: 'B-VPLAIN', startNode: 'N-V2', endNode: 'N-V3', storyId: null, metadata: {} } as Member);
  });
  // Package 01.10 (v9): grid story ranges — a valid range, a range to a missing story, a node outside its line's range
  add('grid story ranges', p => {
    const st = [...p.stories].sort((a, b) => a.elevation - b.elevation);
    p.grids.y.push({ id: 'GY-CP', label: 'CP', coord: -5500, storyRange: { from: st[1].id, to: st[0].id } });
    p.grids.y.push({ id: 'GY-BAD', label: 'BAD', coord: -9000, storyRange: { from: 'ST-404', to: st[0].id } });
    const gx = p.grids.x[0];
    p.grids.x[0] = { ...gx, storyRange: { from: st[0].id, to: st[0].id } };
    const top = st[st.length - 1];
    p.nodes.push({ id: 'N-GR1', x: gx.coord, y: -5500, z: top.elevation, storyId: top.id, grid: { x: gx.id, y: 'GY-CP' }, restraintId: null, metadata: {} });
  });
  return cases;
}

/** A complete verification record for material i (test data, not a real verification). */
function verify(p: Project, i: number) {
  const m = p.materials[i] as Project['materials'][number];
  m.sample = false;
  m.verification = { standard: 'Example Standard 2026 (test)', clause: 'Table 1', verifiedBy: 'Test Engineer', verifiedAt: '2026-12-10T00:00:00.000Z', values: materialValues(m), note: 'contract test data' };
}

function writeOrCompare(name: string, data: unknown) {
  const file = resolve(dir, name);
  const text = JSON.stringify(data, null, 2) + '\n';
  if (process.env.UPDATE_SAMPLES || !existsSync(file)) writeFileSync(file, text, 'utf8');
  expect(readFileSync(file, 'utf8')).toBe(text);
}

describe('TS ↔ Python contract files', () => {
  it('schema contract', () => {
    const out = schemaCases().map(c => {
      try {
        const r = parseProjectWithReport(c.text);
        // Package 01.3: a migrated file also records the resulting display units, so the engine must migrate them the same way
        return { name: c.name, text: c.text, tsAccepts: true, unknownFields: r.unknownFields, migratedFrom: r.migratedFrom, ...(r.migratedFrom === null ? {} : { units: r.project.settings.units, sectionProvenance: r.project.sections.map(x => [x.id, x.source, x.sample, x.verification]) }) };
      } catch {
        return { name: c.name, text: c.text, tsAccepts: false, unknownFields: [] as string[], migratedFrom: null };
      }
    });
    expect(out.find(c => c.name === 'demo')!.tsAccepts).toBe(true);
    expect(out.filter(c => c.tsAccepts).length).toBeGreaterThan(2);
    writeOrCompare('schema-contract.json', { generatedBy: 'web/src/regression/contract.test.ts', cases: out });
  });

  it('validation contract', () => {
    const out = validationCases().map(c => {
      const all = validateProject(c.project);
      const issues = all.map(i => `${i.severity}:${i.code}`).sort();
      // Package 01.2 (M01): quantity status and gross volume must match the engine summary
      const q = projectQuantities(c.project, all);
      return { name: c.name, project: c.project, issues, quantity: { status: q.status, grossVolume_m3: q.grossVolume === null ? null : q.grossVolume / 1e9, errorCount: q.errorCount, footingVolume_m3: q.footingVolume === null ? null : q.footingVolume / 1e9, pileVolume_m3: q.pileVolume === null ? null : q.pileVolume / 1e9, slabVolume_m3: q.slabVolume === null ? null : q.slabVolume / 1e9, steelWeight_kg: q.steelWeight, precastArea_m2: q.precastArea === null ? null : q.precastArea / 1e6 } };
    });
    // every case except the demo must produce at least one issue it was built for
    const demoIssues = new Set(out[0].issues);
    // cases named 'no issue: …' check that a valid layout is NOT reported (and its quantities match)
    for (const c of out.slice(1).filter(x => !x.name.startsWith('no issue:'))) expect(c.issues.filter(i => !demoIssues.has(i)).length + Math.abs(c.issues.length - out[0].issues.length), c.name).toBeGreaterThan(0);
    writeOrCompare('validation-contract.json', { generatedBy: 'web/src/regression/contract.test.ts', cases: out });
  });
});
