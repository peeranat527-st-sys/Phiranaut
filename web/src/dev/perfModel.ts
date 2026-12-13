/**
 * DEV ONLY (Package 01.2, m02): a regular grid model of about `target` members for
 * measuring viewport performance in a real browser:  http://localhost:5173/?perf=5000
 * Built with the normal generators; geometry is a test grid, not an engineering design.
 */
import { buildDemoProject } from '../core/demo/demoModel';
import { generateBeams, generateColumns } from '../core/model/members';
import type { Project } from '../core/model/schema';

export function buildPerfModel(target: number): Project {
  const base = buildDemoProject();
  const n = target <= 2500 ? 10 : 12; // grid lines per direction
  const perStory = n * n + 2 * n * (n - 1);
  const levels = Math.max(1, Math.round(target / perStory));
  const sp = (k: number, step: number) => Array.from({ length: k }, (_, i) => i * step);
  let p: Project = {
    ...base,
    meta: { ...base.meta, name: `PERF TEST ${target}`, description: 'DEV performance test model — not an engineering design' },
    nodes: [], members: [],
    grids: { ...base.grids, x: sp(n, 6000).map((c, i) => ({ id: `GX-${i + 1}`, label: `X${i + 1}`, coord: c, storyRange: null })), y: sp(n, 6000).map((c, i) => ({ id: `GY-${i + 1}`, label: `Y${i + 1}`, coord: c, storyRange: null })) },
    stories: sp(levels + 1, 3500).map((e, i) => ({ id: `ST-${i + 1}`, name: i === 0 ? 'Base' : `L${i}`, elevation: e, visible: true, description: '' })),
    view: { ...base.view, activeStoryId: null },
  };
  const col = base.sections.find(s => /^C|col/i.test(s.name)) ?? base.sections[0];
  const beam = base.sections.find(s => /^B|beam/i.test(s.name)) ?? base.sections[0];
  p = generateColumns(p, { sectionId: col.id, materialId: col.materialId });
  for (const s of p.stories.slice(1)) p = generateBeams(p, s.id, { sectionId: beam.id, materialId: beam.materialId });
  return p;
}
