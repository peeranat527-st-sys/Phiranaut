/**
 * Import a model JSON exported from the earlier "3D Frame วิเคราะห์โครงสร้าง" web tool
 * (units t, m; nodes {id,x,y,z}; sections {b,h} or steel props; members {id,i,j,sec}).
 * Geometry, rectangular sections and supports are imported. Loads and steel
 * sections are reported as skipped (no solver / steel props in Package 01).
 */
import { toCanonical } from '../units/units';
import { sampleConcrete } from '../library/materials';
import { createProject, nextIds } from './project';
import { isVerticalBetween } from './members';
import type { Member, ModelNode, Project, Section } from './schema';

interface LegacyModel {
  nodes: { id: string | number; x: number; y: number; z: number }[];
  members: { id: string | number; i: string | number; j: string | number; sec: string; rel?: string }[];
  sections: Record<string, { b?: number; h?: number; A?: number; label?: string }>;
  supports?: Record<string, number[]>;
  E?: number;
  cases?: unknown;
  slabs?: unknown[];
}

export interface LegacyImportReport {
  nodes: number;
  columns: number;
  beams: number;
  sections: number;
  skipped: string[];
}

export function isLegacyModel(raw: unknown): raw is LegacyModel {
  const r = raw as LegacyModel;
  return !!r && Array.isArray(r.nodes) && Array.isArray(r.members) && typeof r.sections === 'object' && !(raw as { schema?: unknown }).schema;
}

export function importLegacyModel(raw: LegacyModel, name = 'Imported 3D Frame model'): { project: Project; report: LegacyImportReport } {
  const skipped: string[] = [];
  const m = (v: number) => toCanonical('length', v, 'm');
  let p = createProject({ name, description: 'นำเข้าจากโปรแกรม 3D Frame เดิม (หน่วย ตัน-เมตร)' });
  // material: fc′ back-calculated from E = 15100√fc′ (ksc) used by the old tool
  let fcMPa = 24;
  if (raw.E && raw.E > 0) {
    const fcKsc = (raw.E / 151000) ** 2;
    fcMPa = Math.round(toCanonical('stress', fcKsc, 'ksc') * 10) / 10;
  }
  const mat = sampleConcrete('MAT-C-IMP', `Imported concrete fc′≈${fcMPa} MPa`, fcMPa);
  mat.source = 'Back-calculated from legacy model E = 15100√fc′ (ksc). Verify.';
  p = { ...p, materials: [mat] };

  const secMap = new Map<string, string>();
  const sections: Section[] = [];
  const secIds = nextIds('SEC', [], Object.keys(raw.sections).length);
  Object.entries(raw.sections).forEach(([nm, s], k) => {
    if (s.A || !(s.b && s.h)) { skipped.push(`หน้าตัด ${nm}: หน้าตัดเหล็กยังไม่รองรับใน Package 01`); return; }
    sections.push({ id: secIds[k], name: nm, shape: 'rect', dims: { b: m(s.b), h: m(s.h) }, materialId: mat.id });
    secMap.set(nm, secIds[k]);
  });

  const nodeMap = new Map<string, string>();
  const nIds = nextIds('N', [], raw.nodes.length);
  const nodes: ModelNode[] = raw.nodes.map((n, k) => {
    nodeMap.set(String(n.id), nIds[k]);
    return { id: nIds[k], x: m(n.x), y: m(n.y), z: m(n.z), storyId: null, grid: { x: null, y: null }, restraintId: null, metadata: { legacyId: String(n.id) } };
  });
  const byId = new Map(nodes.map(n => [n.id, n]));

  // stories from distinct z levels; grids from distinct x / y of column nodes
  const zs = [...new Set(nodes.map(n => n.z))].sort((a, b) => a - b);
  const stories = zs.map((z, k) => ({ id: `ST-${String(k + 1).padStart(2, '0')}`, name: k === 0 ? 'Base' : `Level ${k}`, elevation: z, visible: true, description: '' }));
  for (const n of nodes) n.storyId = stories.find(s => s.elevation === n.z)!.id;

  const members: Member[] = [];
  const cIds = new Set<string>(), bIds = new Set<string>();
  for (const lm of raw.members) {
    const a = nodeMap.get(String(lm.i)), b = nodeMap.get(String(lm.j)), sid = secMap.get(lm.sec);
    if (!a || !b) { skipped.push(`ชิ้นส่วน ${lm.id}: อ้างจุดต่อที่ไม่มี`); continue; }
    if (!sid) { skipped.push(`ชิ้นส่วน ${lm.id}: หน้าตัด ${lm.sec} ไม่ได้นำเข้า`); continue; }
    if (lm.rel) skipped.push(`ชิ้นส่วน ${lm.id}: end release "${lm.rel}" ไม่ได้นำเข้า (Package 02)`);
    const na = byId.get(a)!, nb = byId.get(b)!;
    const base = { sectionId: sid, materialId: mat.id, rotation: 0, offsets: { start: 0, end: 0 }, releaseId: null, startNode: a, endNode: b };
    if (isVerticalBetween(na, nb)) {
      const [id] = nextIds('C', cIds, 1); cIds.add(id);
      const [lo, hi] = na.z <= nb.z ? [na, nb] : [nb, na];
      members.push({ ...base, id, type: 'column', startNode: lo.id, endNode: hi.id, baseStoryId: lo.storyId, topStoryId: hi.storyId, });
    } else {
      const [id] = nextIds('B', bIds, 1); bIds.add(id);
      members.push({ ...base, id, type: 'beam', storyId: na.storyId === nb.storyId ? na.storyId : null });
    }
  }
  const colNodes = members.filter(q => q.type === 'column').flatMap(q => [byId.get(q.startNode)!]);
  const gx = [...new Set(colNodes.map(n => n.x))].sort((a, b) => a - b), gy = [...new Set(colNodes.map(n => n.y))].sort((a, b) => a - b);
  const LET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const grids = {
    x: gx.map((c, k) => ({ id: `GX-${String(k + 1).padStart(2, '0')}`, label: LET[k] ?? `X${k + 1}`, coord: c })),
    y: gy.map((c, k) => ({ id: `GY-${String(k + 1).padStart(2, '0')}`, label: String(k + 1), coord: c })),
    visible: true,
  };
  for (const n of nodes) n.grid = { x: grids.x.find(g => g.coord === n.x)?.id ?? null, y: grids.y.find(g => g.coord === n.y)?.id ?? null };

  const fixed = Object.entries(raw.supports ?? {}).filter(([, f]) => f.some(Boolean));
  if (fixed.length) skipped.push(`จุดรองรับ ${fixed.length} จุด: เก็บเป็น metadata (ยังไม่มีระบบ boundary condition ใน Package 01)`);
  for (const [lid, f] of fixed) { const nid = nodeMap.get(lid); const n = nid && byId.get(nid); if (n) n.metadata = { ...n.metadata, legacySupport: f }; }
  if (raw.cases) skipped.push('น้ำหนักบรรทุก (DL/LL) ไม่ได้นำเข้า (Package 02)');
  if (raw.slabs?.length) skipped.push(`พื้น ${raw.slabs.length} แผ่นไม่ได้นำเข้า (ยังไม่มีระบบพื้น)`);

  p = { ...p, nodes, sections, members, stories, grids, view: { ...p.view, activeStoryId: stories[1]?.id ?? null } };
  return { project: p, report: { nodes: nodes.length, columns: cIds.size, beams: bIds.size, sections: sections.length, skipped } };
}
