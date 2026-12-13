/**
 * Review F2-M03: which changes must make an analysis/design result OUTDATED, and which must not.
 * Cases are written from the Founder's acceptance examples; each mutates ONE thing.
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { DISPLAY_ONLY, engineeringInputKey } from '../core/model/dependency';
import type { Project } from '../core/model/schema';
import { UNIT_PRESETS } from '../core/units/units';
import { PIN_RELEASE } from '../core/model/trusses';

const base = () => {
  const p = buildDemoProject(new Date(0));
  // a support in the (future) boundary-condition list, FIXED: all six DOF restrained
  p.future.boundaryConditions = [{ id: 'BC-1', name: 'Base', dof: [true, true, true, true, true, true] }];
  return p;
};
const changed = (edit: (p: Project) => void) => {
  const a = base(); const b = base(); edit(b);
  return engineeringInputKey(a) !== engineeringInputKey(b);
};

describe('result validity (engineering input key)', () => {
  it('Fixed → Pinned support, geometry untouched → OUTDATED', () => {
    expect(changed(p => { p.future.boundaryConditions[0].dof = [true, true, true, false, false, false]; })).toBe(true);
  });
  it('display unit mm → m (every preset) → still valid', () => {
    for (const preset of Object.values(UNIT_PRESETS)) expect(changed(p => { p.settings.units = preset.units; }), preset.label).toBe(false);
  });
  it('camera / visibility / labels / project name → still valid', () => {
    expect(changed(p => { p.view.projection = p.view.projection === 'perspective' ? 'orthographic' : 'perspective'; })).toBe(false);
    expect(changed(p => { p.view.show.labels = !p.view.show.labels; })).toBe(false);
    expect(changed(p => { p.grids.visible = !p.grids.visible; })).toBe(false);
    expect(changed(p => { p.stories[0].visible = !p.stories[0].visible; })).toBe(false);
    expect(changed(p => { p.meta.name = 'renamed'; p.meta.projectVersion += 1; })).toBe(false);
  });
  it('every engineering input the schema holds today → OUTDATED', () => {
    const cases: [string, (p: Project) => void][] = [
      ['node coordinate', p => { p.nodes[0].x += 1; }],
      ['material E', p => { const m = p.materials[0]; m.E += 1; }],
      ['section dimension', p => { const s = p.sections[0]; const k = Object.keys(s.dims)[0]; (s.dims as Record<string, number>)[k] += 1; }],
      ['member section', p => { const m = p.members[0]; m.sectionId = p.sections.find(s => s.id !== m.sectionId)!.id; }],
      ['member connectivity', p => { const m = p.members[0]; m.endNode = p.nodes.find(n => n.id !== m.startNode && n.id !== m.endNode)!.id; }],
      ['local axis rotation', p => { p.members[0].rotation += 0.1; }],
      ['end release', p => { p.members[0].releaseId = 'R-X'; }],
      ['release definition', p => { p.future.endReleases = [{ id: 'R-X', name: 'x', start: [false, false, false, false, true, true], end: [false, false, false, false, false, false] }]; }],
      ['load', p => { p.future.nodalLoads = [{ id: 'L1', caseId: 'C1', nodeId: p.nodes[0].id, F: [0, 0, -1000, 0, 0, 0] }]; }],
      ['load combination', p => { p.future.loadCombinations = [{ id: 'U1', name: 'U1', factors: { C1: 1.4 } }]; }],
      ['story elevation', p => { p.stories[1].elevation += 10; }],
      ['merge tolerance (engineering connectivity)', p => { p.settings.mergeTolerance *= 2; }],
    ];
    for (const [name, edit] of cases) expect(changed(edit), name).toBe(true);
  });
  // review observation 8.1: assignments must point at definitions that exist in the same project
  it('support / release ASSIGNMENT changes with real references → OUTDATED', () => {
    const fixture = () => {
      const p = buildDemoProject(new Date(0));
      p.future.boundaryConditions = [
        { id: 'BC-FIX', name: 'Fixed', dof: [true, true, true, true, true, true] },
        { id: 'BC-PIN', name: 'Pinned', dof: [true, true, true, false, false, false] },
      ];
      p.future.endReleases = [JSON.parse(JSON.stringify(PIN_RELEASE))];
      const base = p.nodes.filter(n => n.z === Math.min(...p.nodes.map(q => q.z)));
      for (const n of base) n.restraintId = 'BC-FIX';
      return p;
    };
    const p0 = fixture();
    const bcIds = new Set(p0.future.boundaryConditions.map(b => b.id)), relIds = new Set(p0.future.endReleases.map(r => r.id));
    expect(p0.nodes.filter(n => n.restraintId !== null).every(n => bcIds.has(n.restraintId!))).toBe(true);
    expect(relIds.has('R-PIN')).toBe(true);
    const key0 = engineeringInputKey(p0);
    const edits: [string, (p: Project) => void][] = [
      ['Node.restraintId BC-FIX → BC-PIN (both defined)', p => { p.nodes.find(n => n.restraintId === 'BC-FIX')!.restraintId = 'BC-PIN'; }],
      ['Node.restraintId BC-FIX → none', p => { p.nodes.find(n => n.restraintId === 'BC-FIX')!.restraintId = null; }],
      ['support definition BC-FIX → pinned DOF while assigned', p => { p.future.boundaryConditions[0].dof = [true, true, true, false, false, false]; }],
      ['release assignment none → R-PIN (defined)', p => { p.members[0].releaseId = 'R-PIN'; }],
      ['release definition R-PIN: torsion released too', p => { p.future.endReleases[0].start[3] = true; }],
    ];
    for (const [name, edit] of edits) {
      const q = fixture(); edit(q);
      expect(engineeringInputKey(q), name).not.toBe(key0);
    }
    // the same data rebuilt gives the same key (no false OUTDATED)
    expect(engineeringInputKey(fixture())).toBe(key0);
  });

  it('key ignores property order (stable JSON)', () => {
    const a = base(); const b = base();
    b.nodes[0] = Object.fromEntries(Object.entries(b.nodes[0]).reverse()) as typeof b.nodes[0];
    expect(engineeringInputKey(a)).toBe(engineeringInputKey(b));
  });
  it('display-only list is explicit and documented', () => {
    expect(Object.keys(DISPLAY_ONLY).sort()).toEqual(['grids.visible', 'meta', 'settings.units', 'stories[].description', 'stories[].visible', 'view']);
  });
});
