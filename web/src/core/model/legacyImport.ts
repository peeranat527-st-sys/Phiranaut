/**
 * Import a model JSON exported from the earlier "3D Frame วิเคราะห์โครงสร้าง" web tool.
 *
 * Legacy format (units tonne-force, metre):
 *   { E, G, gamma, selfWeight, sections: {name: {b, h} | {A, Iy, Iz, J, E?, G?, gamma?}},
 *     nodes: [{id,x,y,z}], members: [{id,i,j,sec,rel?}], supports: {id: [6]}, cases, slabs }
 *   E, G in t/m² (= tf/m²), gamma in t/m³ (unit weight, tf/m³).
 *   Global axes: right-handed, Z up — same as CIVILVERSE, so coordinates map 1:1 (m → mm).
 *
 * Material properties are CONVERTED, never recomputed (Package 01.1, finding R02):
 *   E [MPa]        = E [tf/m²] × 9.80665 / 1000        (units.ts 'tf/m²')
 *   ν              = E / (2G) − 1                       (isotropic relation the legacy solver used)
 *   ρ [kg/m³]      = γ [tf/m³] × 1000                   (1 tf is the weight of 1 tonne under standard gravity)
 *   fc′ (display)  = (E / 151000)² ksc → MPa            (inverse of the legacy E = 15100√fc′ ksc; informational)
 * A section with its own E/G/gamma gets its own material.
 *
 * Local-axis mapping (legacy solver `localAxes`):
 *   legacy: x along member; if |x_z| > 0.999 → z_L = unit(x × X̂) else z_L = unit(x × Ẑ); y_L = z_L × x
 *           rectangle h lies along y_L (major-axis bending Mz), b along z_L.
 *   CIVILVERSE: h lies along local 3 (z), b along local 2 (y).
 *   → for every imported member the `rotation` is set so that local 3 ∥ legacy y_L
 *     (normalised to (−90°, 90°], the section is doubly symmetric). For members the
 *     legacy tool treated as vertical but CIVILVERSE does not (0.999 < |x_z| < 0.999999)
 *     this gives a non-zero rotation; for all other members it is 0.
 * Members the legacy tool treated as vertical (|x_z| > 0.999) are imported as columns.
 *
 * Traceability (Package 01.2, M05): every member keeps `metadata.legacy` =
 *   { id, i, j, section, endpointsReversed, axisMap: { local1|local2|local3: { legacyAxis, sign } } }
 *   meaning  CIVILVERSE local n = sign × legacy axis.
 *
 * Not imported (reported): loads/cases, slabs, end releases, steel (A/Iy/Iz/J) sections.
 * Supports are kept in node metadata (no boundary-condition system in Package 01).
 */
import { cross, dot, memberLocalAxes, unit, type Vec3 } from '../coords/transform';
import { rotationPreservingZ } from './integrity';
import { createProject, idAllocator, nextIds } from './project';
import { toCanonical } from '../units/units';
import { SAMPLE_SOURCE } from '../library/materials';
import type { ConcreteMaterial, Member, ModelNode, Project, Section } from './schema';

interface LegacySection { b?: number; h?: number; A?: number; Iy?: number; Iz?: number; J?: number; E?: number; G?: number; gamma?: number; label?: string }
interface LegacyModel {
  nodes: { id: string | number; x: number; y: number; z: number }[];
  members: { id: string | number; i: string | number; j: string | number; sec: string; rel?: string }[];
  sections: Record<string, LegacySection>;
  supports?: Record<string, number[]>;
  E?: number;
  G?: number;
  gamma?: number;
  selfWeight?: boolean;
  cases?: unknown;
  slabs?: unknown[];
}

export interface LegacyImportReport {
  nodes: number;
  columns: number;
  beams: number;
  sections: number;
  materials: number;
  skipped: string[];
  notes: string[];
  axisMapping: string;
}

/** Legacy vertical threshold (|x_z| > 0.999) — kept for classification and axis mapping. */
export const LEGACY_VERTICAL_COS = 0.999;

export const AXIS_MAPPING_NOTE =
  'แกนท้องถิ่น: h ของหน้าตัดเดิมอยู่ตามแกน y ของโปรแกรมเดิม → ตั้ง rotation ให้ h อยู่ตามแกน 3 (z) ของ CIVILVERSE ในทิศเดียวกัน; b อยู่ตามแกน 2 (y)';

export function isLegacyModel(raw: unknown): raw is LegacyModel {
  const r = raw as LegacyModel;
  return !!r && typeof r === 'object' && Array.isArray(r.nodes) && Array.isArray(r.members) && !!r.sections && typeof r.sections === 'object' && !(raw as { schema?: unknown }).schema;
}

/** Legacy local y axis (direction of h) for a member a→b. */
export function legacyLocalY(a: Vec3, b: Vec3): [number, number, number] {
  const x = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const z = unit(Math.abs(x[2]) > LEGACY_VERTICAL_COS ? cross(x, [1, 0, 0]) : cross(x, [0, 0, 1]));
  return cross(z, x);
}

const finitePos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function importLegacyModel(raw: LegacyModel, name = 'Imported 3D Frame model'): { project: Project; report: LegacyImportReport } {
  const skipped: string[] = [];
  const notes: string[] = [];
  const m = (v: number) => toCanonical('length', v, 'm');
  let p = createProject({ name, description: 'นำเข้าจากโปรแกรม 3D Frame เดิม (หน่วย ตัน-เมตร)' });

  // ---------------- materials (converted, not recomputed)
  const baseE = finitePos(raw.E) ? raw.E : null;
  const materials: ConcreteMaterial[] = [];
  const matKey = new Map<string, string>();
  const makeMaterial = (E_tm2: number | null, G_tm2: number | undefined, gamma: number | undefined, id: string, label: string): ConcreteMaterial => {
    const E = E_tm2 !== null ? toCanonical('stress', E_tm2, 'tf/m²') : 4700 * Math.sqrt(24);
    let poisson = 0.2;
    if (E_tm2 !== null && finitePos(G_tm2)) {
      const nu = E_tm2 / (2 * G_tm2) - 1;
      if (nu >= 0 && nu < 0.5) poisson = nu;
      else notes.push(`${label}: ν = E/2G − 1 = ${nu.toFixed(3)} อยู่นอกช่วง 0–0.5 จึงใช้ค่าตัวอย่าง 0.2`);
    } else notes.push(`${label}: ไม่มีค่า G ใช้ ν = 0.2 (ค่าตัวอย่าง)`);
    const density = finitePos(gamma) ? toCanonical('density', gamma, 'tonne/m³') : 2400; // review m06: legacy γ in t/m³
    if (!finitePos(gamma)) notes.push(`${label}: ไม่มีค่า γ ใช้ความหนาแน่น 2400 kg/m³ (ค่าตัวอย่าง)`);
    const fcKsc = E_tm2 !== null ? (E_tm2 / 151000) ** 2 : null;
    const fc = fcKsc !== null ? Math.round(toCanonical('stress', fcKsc, 'ksc') * 100) / 100 : 24;
    if (E_tm2 === null) notes.push(`${label}: ไม่มีค่า E ในไฟล์ ใช้ค่าตัวอย่าง fc′ 24 MPa, E = 4700√fc′`);
    return {
      id, kind: 'concrete', name: `${label} (fc′≈${fc} MPa)`, fc, E, poisson, density, thermal: 1.0e-5,
      source: E_tm2 !== null
        ? `Imported from legacy 3D Frame model: E = ${E_tm2} t/m²${finitePos(G_tm2) ? `, G = ${G_tm2} t/m²` : ''}${finitePos(gamma) ? `, γ = ${gamma} t/m³` : ''}; fc′ back-calculated from E = 15100√fc′ (ksc). Not verified against a standard.`
        : SAMPLE_SOURCE,
      sample: true,
      verification: null,
    };
  };
  const materialFor = (E: number | null, G: number | undefined, gamma: number | undefined, label: string): string => {
    const k = `${E}|${G}|${gamma}`;
    const hit = matKey.get(k);
    if (hit) return hit;
    const id = materials.length === 0 ? 'MAT-C-IMP' : `MAT-C-IMP-${materials.length + 1}`;
    materials.push(makeMaterial(E, G, gamma, id, label));
    matKey.set(k, id);
    return id;
  };
  materialFor(baseE, raw.G, raw.gamma, 'Imported concrete');

  // ---------------- sections
  const secMap = new Map<string, string>();
  const sections: Section[] = [];
  const secIds = nextIds('SEC', [], Object.keys(raw.sections).length);
  Object.entries(raw.sections).forEach(([nm, s], k) => {
    if (s.A || !(finitePos(s.b) && finitePos(s.h))) { skipped.push(`หน้าตัด ${nm}: หน้าตัดเหล็ก/กำหนดค่า A, I เองยังไม่รองรับใน Package 01`); return; }
    const own = finitePos(s.E) || finitePos(s.G) || finitePos(s.gamma);
    const matId = own
      ? materialFor(finitePos(s.E) ? s.E : baseE, finitePos(s.G) ? s.G : raw.G, finitePos(s.gamma) ? s.gamma : raw.gamma, `Imported concrete (${nm})`)
      : 'MAT-C-IMP';
    sections.push({ id: secIds[k], name: nm, shape: 'rect', dims: { b: m(s.b), h: m(s.h) }, materialId: matId, source: 'Imported legacy model (unverified)', sample: false, verification: null });
    secMap.set(nm, secIds[k]);
  });

  // ---------------- nodes, stories
  const nodeMap = new Map<string, string>();
  const nIds = nextIds('N', [], raw.nodes.length);
  const nodes: ModelNode[] = raw.nodes.map((n, k) => {
    nodeMap.set(String(n.id), nIds[k]);
    return { id: nIds[k], x: m(n.x), y: m(n.y), z: m(n.z), storyId: null, grid: { x: null, y: null }, restraintId: null, metadata: { legacyId: String(n.id) } };
  });
  const byId = new Map(nodes.map(n => [n.id, n]));
  const zs = [...new Set(nodes.map(n => n.z))].sort((a, b) => a - b);
  const stories = zs.map((z, k) => ({ id: `ST-${String(k + 1).padStart(2, '0')}`, name: k === 0 ? 'Base' : `Level ${k}`, elevation: z, visible: true, description: '' }));
  for (const n of nodes) n.storyId = stories.find(s => s.elevation === n.z)!.id;

  // ---------------- members (+ axis mapping)
  const members: Member[] = [];
  const cIds = new Set<string>(), bIds = new Set<string>();
  const cId = idAllocator('C', []), bId = idAllocator('B', []);
  const P = (n: ModelNode): Vec3 => [n.x, n.y, n.z];
  let rotated = 0;
  for (const lm of raw.members) {
    const a = nodeMap.get(String(lm.i)), b = nodeMap.get(String(lm.j)), sid = secMap.get(lm.sec);
    if (!a || !b) { skipped.push(`ชิ้นส่วน ${lm.id}: อ้างจุดต่อที่ไม่มี`); continue; }
    if (!sid) { skipped.push(`ชิ้นส่วน ${lm.id}: หน้าตัด ${lm.sec} ไม่ได้นำเข้า`); continue; }
    const na = byId.get(a)!, nb = byId.get(b)!;
    const L = Math.hypot(nb.x - na.x, nb.y - na.y, nb.z - na.z);
    if (L === 0) { skipped.push(`ชิ้นส่วน ${lm.id}: ความยาวเป็นศูนย์`); continue; }
    if (lm.rel) skipped.push(`ชิ้นส่วน ${lm.id}: end release "${lm.rel}" ไม่ได้นำเข้า (Package 02)`);
    const hDir = legacyLocalY(P(na), P(nb)); // legacy direction of h
    const isCol = Math.abs(nb.z - na.z) / L > LEGACY_VERTICAL_COS;
    const [s, e] = isCol && na.z > nb.z ? [nb, na] : [na, nb];
    // rotation so that new local z ∥ legacy y_L; section is doubly symmetric → keep within (−π/2, π/2]
    let rot = rotationPreservingZ(P(s), P(e), hDir, 0);
    if (rot > Math.PI / 2 + 1e-12) rot -= Math.PI; else if (rot <= -Math.PI / 2 + 1e-12) rot += Math.PI;
    if (Math.abs(rot) < 1e-12) rot = 0;
    if (rot !== 0) rotated++;
    const axes = memberLocalAxes(P(s), P(e), rot);
    const zNew = axes.z;
    if (Math.abs(dot(zNew, hDir)) < 0.999999) throw new Error(`axis mapping failed for ${lm.id}`);
    // legacy local z (direction of b): y_L = z_L × x_L  ⇒  z_L = x_L × y_L
    const xL = unit([nb.x - na.x, nb.y - na.y, nb.z - na.z]);
    const zL = cross(xL, hDir);
    // Package 01.2 (M05): keep the legacy id, the original i → j order and the axis map
    const legacy = {
      id: String(lm.id), i: String(lm.i), j: String(lm.j), section: lm.sec,
      endpointsReversed: s !== na,
      axisMap: {
        local1: { legacyAxis: 'x', sign: s !== na ? -1 : 1 },
        local2: { legacyAxis: 'z', sign: Math.sign(dot(axes.y, zL)) || 1 },
        local3: { legacyAxis: 'y', sign: Math.sign(dot(zNew, hDir)) || 1 },
      },
    };
    const base = { sectionId: sid, materialId: sections.find(q => q.id === sid)!.materialId, rotation: rot, offsets: { start: 0, end: 0 }, releaseId: null, startNode: s.id, endNode: e.id, metadata: { legacy } };
    if (isCol) {
      const id = cId(); cIds.add(id);
      members.push({ ...base, id, type: 'column', baseStoryId: s.storyId, topStoryId: e.storyId });
    } else {
      const id = bId(); bIds.add(id);
      members.push({ ...base, id, type: 'beam', storyId: s.storyId === e.storyId ? s.storyId : null, usageOverride: null, levelOffsets: { start: 0, end: 0 }, cardinalPoint: 10 });
    }
  }
  if (rotated) notes.push(`ชิ้นส่วน ${rotated} ชิ้นได้รับค่า rotation เพื่อคงทิศของ h ให้ตรงกับโปรแกรมเดิม`);

  // ---------------- grids from column positions
  const colNodes = members.filter(q => q.type === 'column').map(q => byId.get(q.startNode)!);
  const gx = [...new Set(colNodes.map(n => n.x))].sort((a, b) => a - b), gy = [...new Set(colNodes.map(n => n.y))].sort((a, b) => a - b);
  const LET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const grids = {
    x: gx.map((c, k) => ({ id: `GX-${String(k + 1).padStart(2, '0')}`, label: LET[k] ?? `X${k + 1}`, coord: c, storyRange: null })),
    y: gy.map((c, k) => ({ id: `GY-${String(k + 1).padStart(2, '0')}`, label: String(k + 1), coord: c, storyRange: null })),
    visible: true,
  };
  for (const n of nodes) n.grid = { x: grids.x.find(g => g.coord === n.x)?.id ?? null, y: grids.y.find(g => g.coord === n.y)?.id ?? null };

  const fixed = Object.entries(raw.supports ?? {}).filter(([, f]) => Array.isArray(f) && f.some(Boolean));
  if (fixed.length) skipped.push(`จุดรองรับ ${fixed.length} จุด: เก็บเป็น metadata (ยังไม่มีระบบ boundary condition ใน Package 01)`);
  for (const [lid, f] of fixed) { const nid = nodeMap.get(lid); const n = nid && byId.get(nid); if (n) n.metadata = { ...n.metadata, legacySupport: f }; }
  if (raw.cases) skipped.push('น้ำหนักบรรทุก (DL/LL) ไม่ได้นำเข้า (Package 02)');
  if (raw.selfWeight) skipped.push('ตัวเลือกน้ำหนักตัวเอง (selfWeight) ไม่ได้นำเข้า (Package 02)');
  if (raw.slabs?.length) skipped.push(`พื้น ${raw.slabs.length} แผ่นไม่ได้นำเข้า (ยังไม่มีระบบพื้น)`);

  p = { ...p, nodes, materials, sections, members, stories, grids, view: { ...p.view, activeStoryId: stories[1]?.id ?? null } };
  return {
    project: p,
    report: { nodes: nodes.length, columns: cIds.size, beams: bIds.size, sections: sections.length, materials: materials.length, skipped, notes, axisMapping: AXIS_MAPPING_NOTE },
  };
}
