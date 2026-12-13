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
import { addOpening, createSlabs, createSlabsFromBays, rectPolygon, slabBays } from '../model/slabs';
import { setStories, sortedStories } from '../model/story';
import type { Project } from '../model/schema';

export const DEMO_NOTICE = 'DEMONSTRATION MODEL — NOT FOR CONSTRUCTION';
/** Master 02 Part 13: what the UI shows. DEMO_NOTICE stays the detection key so older demo files are still flagged. */
export const DEMO_STATUS = `${DEMO_NOTICE} · NOT STRUCTURALLY VERIFIED`;

/** schema v8 (review M-06): the demonstration sections are sample data */
export const DEMO_SECTION_SOURCE = 'SAMPLE — CIVILVERSE demonstration model, not a design';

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
  p = addSection(p, { id: 'SEC-C400', name: 'C400x400 (sample)', shape: 'rect', dims: { b: 400, h: 400 }, materialId: 'MAT-C24', source: DEMO_SECTION_SOURCE, sample: true });
  p = addSection(p, { id: 'SEC-B250', name: 'B250x500 (sample)', shape: 'rect', dims: { b: 250, h: 500 }, materialId: 'MAT-C24', source: DEMO_SECTION_SOURCE, sample: true });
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
  // Package 01.7 (SAMPLE thicknesses): slab on ground 100 mm on the base story, cast-in-place 120 mm on
  // floors 2–3 (every bay framed by beams), precast planks 50 mm + topping 50 mm on the roof spanning X,
  // and a stair opening 1200 × 2400 in bay A-B/1-2 of floor 2
  const [base, f2, f3, roof] = sortedStories(p);
  p = createSlabs(p, base.id, [rectPolygon(6000, 5000, 12000, 10000)], { kind: 'onGround', thickness: 100, materialId: 'MAT-C24' }).project;
  p = { ...p, slabs: p.slabs.map(s => ({ ...s, name: 'Slab on ground' })) };
  for (const s of [f2, f3]) p = createSlabsFromBays(p, s.id, slabBays(p, s.id).filter(b => b.supported).map(b => b.key), { kind: 'castInPlace', thickness: 120, materialId: 'MAT-C24' }).project;
  p = createSlabsFromBays(p, roof.id, slabBays(p, roof.id).filter(b => b.supported).map(b => b.key), { kind: 'precast', thickness: 50, topping: 50, spanAngle: 0, materialId: 'MAT-C24' }).project;
  const stairBay = p.slabs.find(s => s.storyId === f2.id && s.name === 'A-B/1-2')!;
  p = addOpening(p, stairBay.id, { kind: 'stair', name: 'บันได (DEMO)', boundary: rectPolygon(2000, 2500, 1200, 2400) }).project;
  return p;
}
