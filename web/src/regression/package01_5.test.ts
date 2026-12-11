/**
 * Package 01.5 — schema v4 (Founder approved 2026-12-11).
 * Hand checks (demo beams 250 × 500, spans 4000 mm along X):
 *  - cardinal 8 (top centre): node line on the top face → centroid 250 mm below the node line
 *  - cardinal 1 (bottom left): centroid +125 local y, +250 local z from the node line
 *  - level offsets start 0 / end +3000 on a 4000 mm span: physical length √(4000² + 3000²) = 5000 mm,
 *    volume 0.25 × 0.5 × 5 = 0.625 m³ (was 0.5 m³)
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { sampleMaterials } from '../core/library/materials';
import { addSection } from '../core/library/sections';
import { setGrid } from '../core/model/grid';
import { importLegacyModel } from '../core/model/legacyImport';
import { BEAM_V4_DEFAULTS, createBeamByCoords, generateColumns, memberClearLength, memberPhysicalLength, memberVolume, updateBeams } from '../core/model/members';
import { beamUsage, derivedBeamUsage, memberSchedule } from '../core/model/modeling';
import { cardinalShift, physicalLine } from '../core/model/physical';
import { createProject } from '../core/model/project';
import type { Beam, Project } from '../core/model/schema';
import { SCHEMA_VERSION } from '../core/model/schema';
import { parseProjectWithReport, serializeProject } from '../core/model/serialize';
import { setStories } from '../core/model/story';
import { memberRenderSpec } from '../render/memberSpec';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const beams = (p: Project) => p.members.filter((m): m is Beam => m.type === 'beam');
/** a demo beam spanning 4000 mm along X */
function xBeam(p: Project): Beam {
  const n = new Map(p.nodes.map(q => [q.id, q]));
  return beams(p).find(b => Math.abs(n.get(b.endNode)!.x - n.get(b.startNode)!.x) === 4000 && n.get(b.endNode)!.y === n.get(b.startNode)!.y)!;
}

describe('schema v4', () => {
  it('version 4; new beams get cardinal point 8, no override, zero level offsets', () => {
    expect(SCHEMA_VERSION).toBe(4);
    const p = buildDemoProject();
    expect(p.schemaVersion).toBe(4);
    expect(beams(p).every(b => b.cardinalPoint === 8 && b.usageOverride === null && b.levelOffsets.start === 0 && b.levelOffsets.end === 0)).toBe(true);
    expect(BEAM_V4_DEFAULTS.cardinalPoint).toBe(8);
  });

  it('v3 files migrate to v4 keeping the old geometry (cardinal 10) and unknown fields', () => {
    const v3 = JSON.parse(serializeProject(buildDemoProject()));
    v3.schemaVersion = 3;
    for (const m of v3.members) { delete m.usageOverride; delete m.levelOffsets; delete m.cardinalPoint; }
    v3.members[0].vendorTag = 'keep-me';
    const r = parseProjectWithReport(JSON.stringify(v3)) as Any;
    expect(r.migratedFrom).toBe(3);
    expect(r.project.schemaVersion).toBe(4);
    const bs = r.project.members.filter((m: Any) => m.type === 'beam');
    expect(bs.every((b: Any) => b.cardinalPoint === 10 && b.usageOverride === null && b.levelOffsets.start === 0 && b.levelOffsets.end === 0)).toBe(true);
    expect(r.project.members.filter((m: Any) => m.type === 'column').some((c: Any) => 'cardinalPoint' in c)).toBe(false);
    expect(r.project.members[0].vendorTag).toBe('keep-me');
    expect(r.unknownFields).toContain('members[0].vendorTag');
  });

  it('v4 round trip is lossless', () => {
    let p = buildDemoProject();
    const b = xBeam(p);
    p = updateBeams(p, [b.id], { cardinalPoint: 3, usageOverride: 'secondary', levelOffsets: { start: -100, end: 200 } });
    const back = parseProjectWithReport(serializeProject(p)).project;
    expect(back).toEqual(p);
  });

  it('out-of-range cardinal point or unknown usage is refused by the file schema', () => {
    for (const bad of [{ cardinalPoint: 0 }, { cardinalPoint: 12 }, { cardinalPoint: 8.5 }, { usageOverride: 'unsupported' }]) {
      const doc = JSON.parse(serializeProject(buildDemoProject()));
      Object.assign(doc.members.find((m: Any) => m.type === 'beam'), bad);
      expect(() => parseProjectWithReport(JSON.stringify(doc)), JSON.stringify(bad)).toThrow();
    }
  });

  it('legacy import keeps the centroid on the analytical line (cardinal 10)', () => {
    const legacy = {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 4, y: 0, z: 0 }],
      members: [{ id: 1, i: 1, j: 2, sec: 'S1' }],
      sections: { S1: { b: 0.25, h: 0.5 } },
    };
    const { project } = importLegacyModel(legacy as Any);
    expect(beams(project)).toHaveLength(1);
    expect(beams(project)[0].cardinalPoint).toBe(10);
  });
});

describe('cardinal point (insertion point)', () => {
  it('shift of the centroid from the node line, local (y, z)', () => {
    expect(cardinalShift(8, 250, 500)).toEqual([0, -250]);
    expect(cardinalShift(2, 250, 500)).toEqual([0, 250]);
    expect(cardinalShift(1, 250, 500)).toEqual([125, 250]);
    expect(cardinalShift(9, 250, 500)).toEqual([-125, -250]);
    expect(cardinalShift(5, 250, 500)).toEqual([0, 0]);
    expect(cardinalShift(10, 250, 500)).toEqual([0, 0]);
    expect(cardinalShift(11, 250, 500)).toEqual([0, 0]);
  });

  it('demo beam with cardinal 8 is drawn with its top face on the story level; analytical line unchanged', () => {
    const p = buildDemoProject();
    const b = xBeam(p);
    const n = new Map(p.nodes.map(q => [q.id, q]));
    const a = n.get(b.startNode)!, e = n.get(b.endNode)!;
    const spec = memberRenderSpec(b, a, e, p.sections.find(s => s.id === b.sectionId)) as Any;
    expect(spec.kind).toBe('solid');
    expect(spec.mid[2]).toBeCloseTo(a.z - 250, 9); // centroid 250 below → top face at the level
    expect(spec.start).toEqual([a.x, a.y, a.z]); // analytical
    expect(spec.end).toEqual([e.x, e.y, e.z]);
    // same beam at cardinal 10 is centred on the line
    const c = memberRenderSpec({ ...b, cardinalPoint: 10 }, a, e, p.sections.find(s => s.id === b.sectionId)) as Any;
    expect(c.mid[2]).toBeCloseTo(a.z, 9);
  });

  it('the shift follows the member local axes (rotation 90°)', () => {
    const b = { type: 'beam', rotation: Math.PI / 2, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 8 } as unknown as Beam;
    const pl = physicalLine(b, [0, 0, 0], [4000, 0, 0], 250, 500)!;
    // rotated 90° about +x: local z = −global y (right-hand rule), so the centroid moves along global y
    expect(pl.start[2]).toBeCloseTo(0, 9);
    expect(Math.abs(pl.start[1])).toBeCloseTo(250, 9);
  });
});

describe('level offsets', () => {
  it('raising one end gives a sloped physical beam: length 5000, volume 0.625 m³', () => {
    let p = buildDemoProject();
    const b = xBeam(p);
    const v0 = memberVolume(p, b);
    expect(v0 / 1e9).toBeCloseTo(0.5, 9);
    p = updateBeams(p, [b.id], { levelOffsets: { end: 3000 } });
    const nb = p.members.find(m => m.id === b.id)!;
    expect(memberPhysicalLength(p, nb)).toBeCloseTo(5000, 9);
    expect(memberClearLength(p, nb)).toBeCloseTo(5000, 9);
    expect(memberVolume(p, nb) / 1e9).toBeCloseTo(0.625, 9);
    // analytical nodes did not move
    expect(p.nodes).toEqual(buildDemoProject().nodes);
  });

  it('equal offsets move the whole beam (drop beam / raised beam) without changing its length', () => {
    let p = buildDemoProject();
    const b = xBeam(p);
    p = updateBeams(p, [b.id], { levelOffsets: { start: -300, end: -300 } });
    const nb = p.members.find(m => m.id === b.id)!;
    const n = new Map(p.nodes.map(q => [q.id, q]));
    const spec = memberRenderSpec(nb, n.get(nb.startNode), n.get(nb.endNode), p.sections.find(s => s.id === nb.sectionId)) as Any;
    expect(spec.mid[2]).toBeCloseTo(n.get(nb.startNode)!.z - 300 - 250, 9);
    expect(memberPhysicalLength(p, nb)).toBeCloseTo(4000, 9);
  });

  it('refuses non-numeric offsets; a short beam with a raised end gets its sloped length', () => {
    let p = createProject({ name: 'lo' });
    p = { ...p, materials: sampleMaterials() };
    p = setGrid(p, 'x', [0, 1000]);
    p = setGrid(p, 'y', [0]);
    p = setStories(p, [{ name: 'Base', elevation: 0 }, { name: 'L1', elevation: 3000 }]);
    p = addSection(p, { id: 'SEC-B', name: 'B', shape: 'rect', dims: { b: 250, h: 500 }, materialId: 'MAT-C24' });
    const r = createBeamByCoords(p, [0, 0, 3000], [1000, 0, 3000], { sectionId: 'SEC-B', materialId: 'MAT-C24' });
    p = r.project;
    expect(() => updateBeams(p, [r.id], { levelOffsets: { start: NaN } })).toThrow(/ตัวเลข/);
    p = updateBeams(p, [r.id], { levelOffsets: { start: 0, end: 0 } });
    const withOffsets = updateBeams(p, [r.id], { levelOffsets: { end: 500 } });
    expect(memberPhysicalLength(withOffsets, withOffsets.members.find(m => m.id === r.id)!)).toBeCloseTo(Math.hypot(1000, 500), 9);
  });
});

describe('updateBeams', () => {
  it('applies to beams only; columns in the selection are unchanged; no beam → error', () => {
    const p = buildDemoProject();
    const col = p.members.find(m => m.type === 'column')!;
    const b = xBeam(p);
    const q = updateBeams(p, [col.id, b.id], { cardinalPoint: 2 });
    expect(q.members.find(m => m.id === col.id)).toEqual(col);
    expect((q.members.find(m => m.id === b.id) as Beam).cardinalPoint).toBe(2);
    expect(() => updateBeams(p, [col.id], { cardinalPoint: 2 })).toThrow(/ไม่ได้เลือกคาน/);
    expect(() => updateBeams(p, [b.id], { cardinalPoint: 12 as Any })).toThrow(/1–11/);
    expect(() => updateBeams(p, [b.id], { usageOverride: 'unsupported' as Any })).toThrow();
  });
});

describe('structural usage override', () => {
  it('the override wins; the derived value is still available; schedule marks it', () => {
    let p = buildDemoProject();
    const b = xBeam(p);
    const derived = derivedBeamUsage(p, b);
    expect(derived).toBe('girder');
    p = updateBeams(p, [b.id], { usageOverride: 'secondary' });
    const nb = p.members.find(m => m.id === b.id) as Beam;
    expect(beamUsage(p, nb)).toBe('secondary');
    expect(derivedBeamUsage(p, nb)).toBe('girder');
    const row = memberSchedule(p).rows.find(r => r.id === b.id)!;
    expect(row.usage).toBe('secondary');
    expect(row.usageOverridden).toBe(true);
    // back to automatic
    p = updateBeams(p, [b.id], { usageOverride: null });
    expect(beamUsage(p, p.members.find(m => m.id === b.id) as Beam)).toBe('girder');
    expect(memberSchedule(p).rows.find(r => r.id === b.id)!.usageOverridden).toBe(false);
  });
});

describe('generators still give the demo quantities (cardinal point does not change volume)', () => {
  it('36 columns 17.28 m³, beams 28.5 m³', () => {
    const p = buildDemoProject();
    const vol = (t: string) => p.members.filter(m => m.type === t).reduce((a, m) => a + memberVolume(p, m), 0) / 1e9;
    expect(vol('column')).toBeCloseTo(17.28, 6);
    expect(vol('beam')).toBeCloseTo(28.5, 6);
    expect(generateColumns).toBeTypeOf('function');
  });
});

// ---------------------------------------------------------------- closeout fixes (01.1–01.4 open items)
import { describeSection } from '../core/library/sections';
import { gridBubbleSize, labelBox } from '../render/labels';

describe('describeSection uses the section-size unit (01.3 open item)', () => {
  const rect = { shape: 'rect' as const, dims: { b: 250, h: 500 } };
  it('mm by default, cm and m when chosen', () => {
    expect(describeSection(rect)).toBe('250 × 500 mm');
    expect(describeSection(rect, { unit: 'cm', digits: 1 })).toBe('25 × 50 cm');
    expect(describeSection(rect, { unit: 'm', digits: 3 })).toBe('0.25 × 0.5 m');
    expect(describeSection({ shape: 'circle', dims: { d: 600 } }, { unit: 'cm', digits: 0 })).toBe('Ø60 cm');
    expect(describeSection({ shape: 'rect', dims: { b: 250 } } as Any)).toBe('250 × ? mm');
  });
});

describe('3D labels (Known Bugs 1 and 4)', () => {
  it('grid bubbles are 0.7 × the smallest grid spacing (100–1200 mm) so neighbours never overlap', () => {
    expect(gridBubbleSize([0, 4000, 8000], [0, 5000])).toBe(1200);
    expect(gridBubbleSize([0, 1000, 2000], [0, 5000])).toBe(700);
    expect(gridBubbleSize([0, 1000, 1200], [])).toBeCloseTo(140, 9);
    expect(gridBubbleSize([0], [])).toBe(900);
    for (const sp of [150, 300, 600, 1000, 1700]) expect(gridBubbleSize([0, sp], [])).toBeLessThan(sp);
  });
  it('label box sizes', () => {
    const m = (_f: string, s: string) => s.length * 6;
    expect(labelBox('A', 'bubble', m)).toMatchObject({ w: 24, h: 24 });
    expect(labelBox('B12', 'member', m)).toMatchObject({ w: 22, h: 14 });
    expect(labelBox('Floor 2 +3.00', 'tag', m).w).toBe(13 * 6 + 8);
  });
  it('no drei <Html> is used by the viewport any more', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve, dirname } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const src = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../render/Viewport.tsx'), 'utf8');
    expect(src).not.toMatch(/<Html[\s>]/);
    expect(src).not.toMatch(/\bHtml\b.*from '@react-three\/drei'/);
  });
});
