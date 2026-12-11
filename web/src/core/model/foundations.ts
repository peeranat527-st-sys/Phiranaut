/**
 * Foundations — Package 01.6 (schema v5).
 *
 * Pile caps and spread footings (Footing) and vertical piles (Pile). Each pile keeps TWO plan
 * positions: `design` (drawings) and `asBuilt` (surveyed after installation). The as-built data
 * is entered either as surveyed coordinates or as the deviation (dx, dy) from the design position,
 * one pile at a time or as a pasted list, and the model shows the pile where it really is.
 *
 * Everything here is GEOMETRY: deviations, the centroid of the pile group and its eccentricity
 * from the column. Pile capacities, the load each pile takes and the design of eccentric pile
 * groups belong to Package 02 (analysis) and later (design) — nothing here is an analysis result.
 *
 * Practice values (minimum spacing, edge distance, as-built tolerance, embedment) are SAMPLE
 * values until they are checked against the Thai standards the Founder selects (AGENTS.md rule 6).
 */
import { nextIds } from './project';
import type { Footing, FootingKind, Pile, PileType, Project } from './schema';

export const FOOTING_KIND_LABEL: Record<FootingKind, string> = { pileCap: 'Pile cap (ฐานรากบนเข็ม)', spread: 'Spread footing (ฐานแผ่)' };
export const PILE_TYPE_LABEL: Record<PileType, string> = { drivenSquare: 'เข็มตอกสี่เหลี่ยม', bored: 'เข็มเจาะ' };

/**
 * SAMPLE practice values (not yet checked against a standard). Validation reports them as
 * warnings only and says they are sample values.
 */
/**
 * Numerical slack for foundation geometry, mm (re-review N01). Rotating a cap by e.g. 40° leaves
 * ~1e-13 mm of round-off, so a limit reached exactly (touching piles, a pile on the edge distance,
 * a column base on the footing edge) is not reported. Same value in engine/validate.py (GEOM_EPS_MM).
 * Not an engineering tolerance — it is far below any construction tolerance.
 */
export const GEOM_EPS_MM = 1e-6;

export const FOUNDATION_RULES = {
  sample: true,
  source: 'SAMPLE — แนวปฏิบัติทั่วไป ยังไม่ได้ตรวจกับมาตรฐาน (มยผ./วสท.) · ต้องให้ Founder ยืนยันก่อนใช้งานจริง',
  /** minimum centre-to-centre spacing = factor × pile size */
  minSpacingFactor: 3,
  /** minimum distance from pile centre to the edge of the cap = factor × pile size */
  minEdgeFactor: 1,
  /** allowed as-built deviation of a pile from its design position, mm */
  asBuiltTolerance: 75,
  /** default embedment of the pile head into the cap above its underside, mm */
  headEmbedment: 75,
  /** default clear cover from the outer piles to the cap edge = factor × size (used to size new caps) */
  capEdgeFactor: 1,
} as const;

export const pileArea = (p: Pick<Pile, 'type' | 'size'>) => (p.type === 'bored' ? (Math.PI * p.size * p.size) / 4 : p.size * p.size);
/** mm³ */
export const pileVolume = (p: Pile) => pileArea(p) * p.length;
/** mm³ */
export const footingVolume = (f: Footing) => f.size.B * f.size.L * f.size.H;

/**
 * Standard pile-group layouts, offsets from the cap centre in the cap's local axes, mm.
 * s = centre-to-centre spacing. 1–6 piles (the common Thai pile-cap shapes F1–F6).
 */
export function pileLayout(n: number, s: number): [number, number][] {
  const h = s / 2;
  switch (n) {
    case 1: return [[0, 0]];
    case 2: return [[-h, 0], [h, 0]];
    case 3: { const r = s / Math.sqrt(3); return [[-h, -r / 2], [h, -r / 2], [0, r]]; } // equilateral, centroid at 0
    case 4: return [[-h, -h], [h, -h], [-h, h], [h, h]];
    case 5: { const c = s / Math.SQRT2; return [[-c, -c], [c, -c], [0, 0], [-c, c], [c, c]]; } // centre to corner = s
    case 6: return [[-s, -h], [0, -h], [s, -h], [-s, h], [0, h], [s, h]];
    default: throw new Error('รองรับกลุ่มเข็ม 1–6 ต้น');
  }
}

/**
 * Cap plan size, centred on the pile-group centroid (the layout origin), so that every pile centre
 * is at least `edge` from the cap edge. Symmetric about the centroid (review PR #7: the 3-pile
 * layout is not symmetric about its centroid, so a bounding-box size left the apex pile short).
 */
export function capSizeFor(layout: [number, number][], edge: number): { B: number; L: number } {
  return { B: 2 * Math.max(...layout.map(q => Math.abs(q[0]))) + 2 * edge, L: 2 * Math.max(...layout.map(q => Math.abs(q[1]))) + 2 * edge };
}

/**
 * Do two piles of one footing overlap in plan? Uses the real section shapes (review PR #7):
 * square piles are aligned with the footing's local axes, bored piles are circles. Touching
 * (distance exactly equal to the limit) is not an overlap. Same rule as `_piles_overlap` in Python.
 */
export function pilesOverlap(f: Footing | undefined, a: Pile, b: Pile): boolean {
  const pa = pilePlan(a), pb = pilePlan(b);
  const rot0 = f?.rotation ?? 0;
  const loc = (x: number, y: number) => rot(x, y, -rot0);
  const [dx, dy] = loc(pb.x - pa.x, pb.y - pa.y);
  const e = GEOM_EPS_MM;
  if (a.type === 'bored' && b.type === 'bored') return Math.hypot(dx, dy) < (a.size + b.size) / 2 - e;
  if (a.type === 'drivenSquare' && b.type === 'drivenSquare') { const h = (a.size + b.size) / 2 - e; return Math.abs(dx) < h && Math.abs(dy) < h; }
  // circle against square: distance from the circle centre to the square
  const [sq, ci, sx, sy] = a.type === 'drivenSquare' ? [a, b, dx, dy] : [b, a, -dx, -dy];
  const h = sq.size / 2, ex = Math.max(Math.abs(sx) - h, 0), ey = Math.max(Math.abs(sy) - h, 0);
  return Math.hypot(ex, ey) < ci.size / 2 - e;
}

/** Is a plan point inside the footing's rectangle (on the edge counts as inside)? Distance to the nearest edge (negative = outside). */
export function footingEdgeDistance(f: Footing, x: number, y: number): number {
  const [lx, ly] = toFootingLocal(f, x, y);
  return Math.min(f.size.B / 2 - Math.abs(lx), f.size.L / 2 - Math.abs(ly));
}

const rot = (x: number, y: number, a: number): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** Position of a plan point in the footing's local axes (origin at its centre). */
export function toFootingLocal(f: Footing, x: number, y: number): [number, number] {
  return rot(x - f.center.x, y - f.center.y, -f.rotation);
}

export interface FootingOptions {
  kind: FootingKind;
  /** mm; for a pile cap left empty they are computed from the pile layout */
  B?: number;
  L?: number;
  H: number;
  /** mm; default = the column base node's z */
  topZ?: number;
  rotation?: number;
  materialId: string;
  piles?: { type: PileType; size: number; length: number; count: number; spacing?: number; materialId?: string };
}

/** Nodes where a column starts and no other column ends — the column bases. */
export function columnBaseNodes(p: Project): string[] {
  const tops = new Set(p.members.filter(m => m.type === 'column').map(m => m.endNode));
  return [...new Set(p.members.filter(m => m.type === 'column').map(m => m.startNode))].filter(id => !tops.has(id));
}

/**
 * Create a footing (and, for a pile cap, its piles) under each of `nodeIds`. A node that already
 * carries a footing is skipped and reported. Pile head = cap underside + embedment (SAMPLE value).
 */
export function createFootings(p: Project, nodeIds: readonly string[], o: FootingOptions): { project: Project; footingIds: string[]; pileIds: string[]; skipped: string[] } {
  if (!(o.H > 0)) throw new Error('ความหนาฐานรากต้องมากกว่า 0');
  if (!p.materials.some(m => m.id === o.materialId)) throw new Error(`ไม่พบวัสดุ ${o.materialId}`);
  if (o.kind === 'pileCap' && !o.piles) throw new Error('ฐานรากบนเข็มต้องกำหนดเสาเข็ม');
  if (o.piles && !(o.piles.size > 0 && o.piles.length > 0)) throw new Error('ขนาดและความยาวเสาเข็มต้องมากกว่า 0');
  const used = new Set(p.footings.map(f => f.columnNodeId).filter(Boolean));
  const nodes = new Map(p.nodes.map(n => [n.id, n]));
  const want = nodeIds.filter(id => nodes.has(id) && !used.has(id));
  const skipped = nodeIds.filter(id => !want.includes(id));
  const spacing = o.piles ? o.piles.spacing ?? FOUNDATION_RULES.minSpacingFactor * o.piles.size : 0;
  const layout = o.kind === 'pileCap' ? pileLayout(o.piles!.count, spacing) : [];
  const auto = o.kind === 'pileCap' ? capSizeFor(layout, FOUNDATION_RULES.capEdgeFactor * o.piles!.size) : null;
  const B = o.B ?? auto?.B, L = o.L ?? auto?.L;
  if (!(B! > 0 && L! > 0)) throw new Error('ต้องกำหนดขนาดฐานราก B × L');
  const fIds = nextIds('F', p.footings.map(f => f.id), want.length);
  const pIds = nextIds('P', p.piles.map(q => q.id), want.length * layout.length);
  const footings: Footing[] = [], piles: Pile[] = [];
  want.forEach((nid, i) => {
    const n = nodes.get(nid)!;
    const f: Footing = {
      id: fIds[i], kind: o.kind, name: '', center: { x: n.x, y: n.y }, topZ: o.topZ ?? n.z,
      size: { B: B!, L: L!, H: o.H }, rotation: o.rotation ?? 0, columnNodeId: nid, materialId: o.materialId, metadata: {},
    };
    footings.push(f);
    layout.forEach(([lx, ly], k) => {
      const [dx, dy] = rot(lx, ly, f.rotation);
      piles.push({
        id: pIds[i * layout.length + k], type: o.piles!.type, size: o.piles!.size, length: o.piles!.length,
        headZ: f.topZ - f.size.H + FOUNDATION_RULES.headEmbedment,
        design: { x: f.center.x + dx, y: f.center.y + dy }, asBuilt: null, footingId: f.id,
        materialId: o.piles!.materialId ?? o.materialId, metadata: {},
      });
    });
  });
  return { project: { ...p, footings: [...p.footings, ...footings], piles: [...p.piles, ...piles] }, footingIds: fIds, pileIds: piles.map(q => q.id), skipped };
}

export type FootingPatch = Partial<Pick<Footing, 'name' | 'topZ' | 'rotation' | 'materialId'>> & { size?: Partial<Footing['size']>; center?: Footing['center'] };

/**
 * Edit a footing. Moving or rotating it moves the DESIGN positions of its piles with it (the pile
 * group keeps its shape); surveyed as-built positions are facts and never move. Changing topZ or H
 * keeps each pile head at the same height relative to the cap underside.
 */
export function updateFooting(p: Project, id: string, patch: FootingPatch): Project {
  const f = p.footings.find(q => q.id === id);
  if (!f) throw new Error(`ไม่พบฐานราก ${id}`);
  const size = { ...f.size, ...patch.size };
  if (![size.B, size.L, size.H].every(v => Number.isFinite(v) && v > 0)) throw new Error('ขนาดฐานรากต้องมากกว่า 0');
  if (patch.materialId && !p.materials.some(m => m.id === patch.materialId)) throw new Error(`ไม่พบวัสดุ ${patch.materialId}`);
  const nf: Footing = { ...f, ...patch, size, center: patch.center ?? f.center };
  if (![nf.center.x, nf.center.y, nf.topZ, nf.rotation].every(Number.isFinite)) throw new Error('ค่าตำแหน่งฐานรากไม่ถูกต้อง');
  const dUnder = (nf.topZ - nf.size.H) - (f.topZ - f.size.H);
  const piles = p.piles.map(q => {
    if (q.footingId !== id) return q;
    const [lx, ly] = toFootingLocal(f, q.design.x, q.design.y);
    const [gx, gy] = rot(lx, ly, nf.rotation);
    return { ...q, design: { x: nf.center.x + gx, y: nf.center.y + gy }, headZ: q.headZ + dUnder };
  });
  return { ...p, footings: p.footings.map(q => (q.id === id ? nf : q)), piles };
}

/** Delete footings and their piles. */
export function deleteFootings(p: Project, ids: readonly string[]): Project {
  const S = new Set(ids);
  return { ...p, footings: p.footings.filter(f => !S.has(f.id)), piles: p.piles.filter(q => !q.footingId || !S.has(q.footingId)) };
}

export type PilePatch = Partial<Pick<Pile, 'type' | 'size' | 'length' | 'headZ' | 'design' | 'materialId'>>;
export function updatePiles(p: Project, ids: readonly string[], patch: PilePatch): Project {
  if (patch.size !== undefined && !(patch.size > 0)) throw new Error('ขนาดเสาเข็มต้องมากกว่า 0');
  if (patch.length !== undefined && !(patch.length > 0)) throw new Error('ความยาวเสาเข็มต้องมากกว่า 0');
  if (patch.materialId && !p.materials.some(m => m.id === patch.materialId)) throw new Error(`ไม่พบวัสดุ ${patch.materialId}`);
  const S = new Set(ids);
  if (!p.piles.some(q => S.has(q.id))) throw new Error('ไม่ได้เลือกเสาเข็ม');
  return { ...p, piles: p.piles.map(q => (S.has(q.id) ? { ...q, ...patch } : q)) };
}

// ------------------------------------------------------------------ as-built (surveyed) positions
export interface AsBuiltInput {
  pileId: string;
  /** surveyed coordinates (mode 'xy') or deviation from the design position (mode 'offset'), mm */
  mode: 'xy' | 'offset';
  x: number;
  y: number;
  surveyedAt?: string;
  note?: string;
  /** 1-based line of a pasted list (for messages) */
  line?: number;
}

/**
 * Record surveyed pile positions — the pile then sits at that position in the model, in the
 * drawing, in the quantities and in the eccentricity. `mode: 'offset'` takes the deviation
 * reported by the survey (dx, dy) and moves the pile by that amount from its design position.
 */
export function setPilesAsBuilt(p: Project, inputs: readonly AsBuiltInput[]): Project {
  const byId = new Map(p.piles.map(q => [q.id, q]));
  const next = new Map<string, Pile>();
  for (const i of inputs) {
    const q = byId.get(i.pileId);
    if (!q) throw new Error(`ไม่พบเสาเข็ม ${i.pileId}`);
    if (![i.x, i.y].every(Number.isFinite)) throw new Error(`${i.pileId}: ค่าพิกัดหรือค่าเยื้องต้องเป็นตัวเลข`);
    const x = i.mode === 'offset' ? q.design.x + i.x : i.x;
    const y = i.mode === 'offset' ? q.design.y + i.y : i.y;
    if (![x, y].every(Number.isFinite)) throw new Error(`${i.pileId}: พิกัดเกินช่วงตัวเลข`);
    next.set(q.id, { ...q, asBuilt: { x, y, surveyedAt: i.surveyedAt ?? q.asBuilt?.surveyedAt ?? '', note: i.note ?? q.asBuilt?.note ?? '' } });
  }
  return { ...p, piles: p.piles.map(q => next.get(q.id) ?? q) };
}

/** Back to the design position (as-built record removed). */
export function clearPilesAsBuilt(p: Project, ids: readonly string[]): Project {
  const S = new Set(ids);
  return { ...p, piles: p.piles.map(q => (S.has(q.id) ? { ...q, asBuilt: null } : q)) };
}

/**
 * Parse a pasted survey list, one pile per line: `id, a, b` (comma, tab or spaces).
 * mode 'offset' → a, b = dx, dy; mode 'xy' → a, b = surveyed x, y. Values in mm.
 * Blank lines and lines starting with # are ignored. Returns the inputs and per-line errors.
 */
export function parseAsBuiltList(text: string, mode: AsBuiltInput['mode'], toMm: (v: number) => number = v => v): { inputs: AsBuiltInput[]; errors: string[] } {
  const inputs: AsBuiltInput[] = [], errors: string[] = [];
  // review PR #7: one separator per line (tab, else comma/semicolon, else spaces); empty fields are
  // "missing", and comma-separated lines with extra numbers (e.g. 1,234.5) are refused as ambiguous
  const num = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
  text.split(/\r?\n/).forEach((line, i) => {
    const t = line.trim();
    const L = `บรรทัด ${i + 1}`;
    if (!t || t.startsWith('#')) return;
    const sep = t.includes('\t') ? /\t/ : /[,;]/.test(t) ? /[,;]/ : / +/;
    const parts = t.split(sep).map(s => s.trim());
    if (!parts[0]) { errors.push(`${L}: ไม่มีรหัสเข็ม`); return; }
    if (parts.length < 3) { errors.push(`${L}: ต้องมี รหัสเข็ม และค่า 2 ค่า`); return; }
    if (parts[1] === '' || parts[2] === '') { errors.push(`${L}: พิกัดขาด (ช่องว่างระหว่างตัวคั่น)`); return; }
    // PR #8 review: only a number right after the two coordinates is ambiguous (1,234.5,6 → 1 | 234.5 | 6);
    // numbers later in the note ("สำรวจครั้งที่ 1") are part of the note
    if (parts.length > 3 && num.test(parts[3])) { errors.push(`${L}: ตัวคั่นกำกวม — มีตัวเลขเกิน 2 ค่า (ห้ามใช้ , คั่นหลักพัน)`); return; }
    if (!num.test(parts[1]) || !num.test(parts[2])) { errors.push(`${L}: ค่า "${parts[1]}", "${parts[2]}" ไม่ใช่ตัวเลข`); return; }
    const x = toMm(Number(parts[1])), y = toMm(Number(parts[2]));
    // re-review N02: check the value after unit conversion (1e309 → Infinity, 1e306 m → Infinity mm)
    if (!Number.isFinite(x) || !Number.isFinite(y)) { errors.push(`${L}: พิกัดเกินช่วงตัวเลข`); return; }
    inputs.push({ pileId: parts[0], mode, x, y, note: parts.slice(3).filter(Boolean).join(' ') || undefined, line: i + 1 });
  });
  return { inputs, errors };
}

/**
 * Errors for parsed inputs that would give a non-finite as-built position in this model
 * (offset mode adds to the design position) — checked before saving (re-review N02).
 */
export function asBuiltRangeErrors(p: Project, inputs: readonly AsBuiltInput[]): string[] {
  const byId = new Map(p.piles.map(q => [q.id, q]));
  const out: string[] = [];
  for (const i of inputs) {
    const q = byId.get(i.pileId);
    if (!q) continue;
    const x = i.mode === 'offset' ? q.design.x + i.x : i.x, y = i.mode === 'offset' ? q.design.y + i.y : i.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) out.push(`${i.line ? `บรรทัด ${i.line}` : i.pileId}: พิกัดเกินช่วงตัวเลข`);
  }
  return out;
}

/** Plan position used by the model: as-built when surveyed, otherwise design. */
export const pilePlan = (q: Pile) => q.asBuilt ?? q.design;

/** Deviation of the as-built position from the design position (null when not surveyed). */
export function pileDeviation(q: Pile): { dx: number; dy: number; d: number } | null {
  if (!q.asBuilt) return null;
  const dx = q.asBuilt.x - q.design.x, dy = q.asBuilt.y - q.design.y;
  return { dx, dy, d: Math.hypot(dx, dy) };
}

export interface Eccentricity {
  /** pile-group centroid minus the column point, mm (global x, y) */
  ex: number;
  ey: number;
  e: number;
  centroid: { x: number; y: number };
}
export interface FootingEccentricity {
  /** point the eccentricity is measured from: the column base node, or the footing centre */
  reference: { x: number; y: number; from: 'column' | 'center' };
  piles: number;
  surveyed: number;
  design: Eccentricity | null;
  /** with surveyed piles at their as-built position (unsurveyed piles at design); null if no pile surveyed */
  asBuilt: Eccentricity | null;
}

/**
 * Eccentricity of the pile group from the column (geometry only — equal piles assumed, which is
 * how the centroid of a pile group is defined; pile loads come from the analysis in Package 02).
 */
export function footingEccentricity(p: Project, footingId: string): FootingEccentricity | null {
  const f = p.footings.find(q => q.id === footingId);
  if (!f) return null;
  const col = f.columnNodeId ? p.nodes.find(n => n.id === f.columnNodeId) : undefined;
  const ref = col ? { x: col.x, y: col.y, from: 'column' as const } : { x: f.center.x, y: f.center.y, from: 'center' as const };
  const ps = p.piles.filter(q => q.footingId === f.id);
  const ecc = (pts: { x: number; y: number }[]): Eccentricity | null => {
    if (!pts.length) return null;
    const cx = pts.reduce((a, q) => a + q.x, 0) / pts.length, cy = pts.reduce((a, q) => a + q.y, 0) / pts.length;
    const ex = cx - ref.x, ey = cy - ref.y;
    return { ex, ey, e: Math.hypot(ex, ey), centroid: { x: cx, y: cy } };
  };
  const surveyed = ps.filter(q => q.asBuilt).length;
  return { reference: ref, piles: ps.length, surveyed, design: ecc(ps.map(q => q.design)), asBuilt: surveyed ? ecc(ps.map(pilePlan)) : null };
}

/** Footings + piles quantities (mm³), by kind/type. */
export function foundationQuantities(p: Project) {
  const footings = p.footings.map(f => ({ id: f.id, kind: f.kind, volume: footingVolume(f) }));
  const piles = p.piles.map(q => ({ id: q.id, type: q.type, length: q.length, volume: pileVolume(q) }));
  return {
    footings, piles,
    footingVolume: footings.reduce((a, r) => a + r.volume, 0),
    pileVolume: piles.reduce((a, r) => a + r.volume, 0),
    pileLength: piles.reduce((a, r) => a + r.length, 0),
  };
}
