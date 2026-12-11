/**
 * DEMONSTRATION MODEL — NOT FOR CONSTRUCTION.
 * Section sizes are sample values for software testing, not a structural design.
 */
import { columnBaseNodes, createFootings, setPilesAsBuilt } from '../model/foundations';
import { sampleMaterials } from '../library/materials';
import { addSection } from '../library/sections';
import { setGrid } from '../model/grid';
import { generateBeams, generateColumns } from '../model/members';
import { createProject } from '../model/project';
import { setStories, sortedStories } from '../model/story';
import type { Project } from '../model/schema';

export const DEMO_NOTICE = 'DEMONSTRATION MODEL — NOT FOR CONSTRUCTION';

export function buildDemoProject(now = new Date()): Project {
  let p = createProject(
    {
      name: 'Demo RC Frame (3 storeys)',
      number: 'DEMO-001',
      description: `${DEMO_NOTICE}. ขนาดหน้าตัดเป็นค่าตัวอย่างเพื่อทดสอบซอฟต์แวร์ ไม่ใช่ผลการออกแบบโครงสร้าง`,
      client: '—',
      location: '—',
      engineer: '—',
    },
    now,
  );
  p = { ...p, materials: sampleMaterials() };
  p = setGrid(p, 'x', [0, 4000, 8000, 12000]); // A B C D
  p = setGrid(p, 'y', [0, 5000, 10000]); // 1 2 3
  p = setStories(p, [
    { name: 'Base', elevation: 0 },
    { name: 'Floor 2', elevation: 3000 },
    { name: 'Floor 3', elevation: 6000 },
    { name: 'Roof', elevation: 9000 },
  ]);
  p = addSection(p, { id: 'SEC-C400', name: 'C400x400 (sample)', shape: 'rect', dims: { b: 400, h: 400 }, materialId: 'MAT-C24' });
  p = addSection(p, { id: 'SEC-B250', name: 'B250x500 (sample)', shape: 'rect', dims: { b: 250, h: 500 }, materialId: 'MAT-C24' });
  p = generateColumns(p, { sectionId: 'SEC-C400', materialId: 'MAT-C24' });
  for (const s of sortedStories(p).slice(1)) p = generateBeams(p, s.id, { sectionId: 'SEC-B250', materialId: 'MAT-C24' });
  // base supports are not part of Package 01 (no solver); recorded as a fixed boundary condition definition only
  p = {
    ...p,
    future: { ...p.future, boundaryConditions: [{ id: 'BC-FIX', name: 'Fixed (definition only)', dof: [true, true, true, true, true, true] }] },
    view: { ...p.view, activeStoryId: sortedStories(p)[1].id },
  };
  // Package 01.6: 4-pile caps under every column (driven square piles 220 mm, 12 m — SAMPLE sizes)
  p = createFootings(p, columnBaseNodes(p), {
    kind: 'pileCap', H: 600, materialId: 'MAT-C24',
    piles: { type: 'drivenSquare', size: 220, length: 12000, count: 4 },
  }).project;
  // demonstration of surveyed (as-built) positions: two piles of the first cap off their design position
  const f1 = p.footings[0].id;
  const [q1, q2] = p.piles.filter(q => q.footingId === f1);
  p = setPilesAsBuilt(p, [
    { pileId: q1.id, mode: 'offset', x: 60, y: -40, surveyedAt: '2026-12-11', note: 'ตัวอย่าง (DEMO)' },
    { pileId: q2.id, mode: 'offset', x: 120, y: 0, surveyedAt: '2026-12-11', note: 'ตัวอย่าง (DEMO)' },
  ]);
  return p;
}
