/**
 * Engineering model / project file schema (single source of truth for types).
 * All numeric quantities are canonical internal units — see core/units/units.ts.
 */
import { z } from 'zod';
import { kindDim, MAX_DIGITS, QUANTITY_KIND_LIST, UNIT_TABLE, type DisplayUnits, type QuantityKind } from '../units/units';

export const SCHEMA_ID = 'civilverse.project';
/**
 * v1 → Package 01 / 01.1
 * v2 → Package 01.2 (Founder approved): Member.metadata, Material.verification,
 *      size limits. Migration v1→v2 in serialize.ts / schema.py.
 * v3 → Package 01.3: settings.units per quantity kind { unit, digits } instead
 *      of one unit per dimension. Migration v2→v3 in units.ts / units.py.
 * v4 → Package 01.5 (Founder approved 2026-12-11): Beam.usageOverride,
 *      Beam.levelOffsets, Beam.cardinalPoint. Migration v3→v4 in serialize.ts / schema.py
 *      keeps the old geometry (cardinalPoint 10 = centroid, level offsets 0, no override).
 * v5 → Package 01.6: `footings` (pile caps, spread footings) and `piles` (driven square, bored)
 *      with design AND as-built pile positions. Migration v4→v5 adds two empty lists.
 * v6 → Package 01.7: `slabs` (on ground, cast-in-place, precast) with `openings`, and
 *      view.show.slabs. Migration v5→v6 adds an empty list and show.slabs = true.
 * v7 → Package 01.8a: section shape `lippedChannel` (cold-formed C: h, b, c, t). Migration v6→v7
 *      changes nothing (a new allowed value only).
 * v8 → Package 01.8a independent review M-06 (Founder approved 2026-12-12): Section provenance
 *      `source`, `sample`, `verification` (snapshot of shape, dims, material). Migration v7→v8
 *      gives every existing section source '', sample false, verification null: unverified, never
 *      verified automatically.
 * v9 → Package 01.10 (Founder request 2026-12-13, D-27): GridLine.storyRange `{ from, to } | null` —
 *      the stories a grid line applies to (null = every story). Migration v8→v9 gives every
 *      existing grid line storyRange null, so every file keeps its current behaviour.
 */
export const SCHEMA_VERSION = 9;
/** Maximum objects per collection (also enforced by the engine). */
export const MAX_OBJECTS = 200_000;

const id = z.string().min(1);
const finite = z.number().refine(Number.isFinite, 'must be a finite number');
const positive = finite.refine(v => v > 0, 'must be > 0');

const unitField = <D extends keyof typeof UNIT_TABLE>(dim: D) =>
  z.string().refine(u => Object.prototype.hasOwnProperty.call(UNIT_TABLE[dim], u), `unknown ${dim} unit`);

/** schema v3: one { unit, digits } per quantity kind (see QUANTITY_KINDS in units.ts). */
const unitSetting = (k: QuantityKind) => z.object({ unit: unitField(kindDim(k)), digits: z.number().int().min(0).max(MAX_DIGITS) });
export const DisplayUnitsSchema = z.object(
  Object.fromEntries(QUANTITY_KIND_LIST.map(k => [k, unitSetting(k)])) as { [K in QuantityKind]: ReturnType<typeof unitSetting> },
);

// ---------- 1. project metadata ----------
export const ProjectMetaSchema = z.object({
  projectId: id,
  name: z.string(),
  number: z.string(),
  description: z.string(),
  client: z.string(),
  location: z.string(),
  engineer: z.string(),
  createdAt: z.string(), // ISO 8601
  modifiedAt: z.string(),
  projectVersion: z.number().int().nonnegative(), // increments on every save
});

export const SettingsSchema = z.object({
  units: DisplayUnitsSchema,
  coordinateSystem: z.literal('global-rh-z-up'),
  mergeTolerance: positive, // mm
});

// ---------- 2. grid and story ----------
/** v9: inclusive story range by elevation (from/to in any order); null = the line applies to every story */
export const GridStoryRangeSchema = z.object({ from: id, to: id });
export const GridLineSchema = z.object({ id, label: z.string().min(1), coord: finite, storyRange: GridStoryRangeSchema.nullable() });
export const GridsSchema = z.object({
  x: z.array(GridLineSchema), // lines of constant X (label A, B, C ...)
  y: z.array(GridLineSchema), // lines of constant Y (label 1, 2, 3 ...)
  visible: z.boolean(),
});
export const StorySchema = z.object({
  id,
  name: z.string().min(1),
  elevation: finite, // mm, global Z
  visible: z.boolean(),
  description: z.string(),
});

// ---------- 3. nodes ----------
export const NodeSchema = z.object({
  id,
  x: finite,
  y: finite,
  z: finite,
  storyId: id.nullable(),
  grid: z.object({ x: id.nullable(), y: id.nullable() }), // GridLine ids
  restraintId: id.nullable(), // → boundaryConditions (Package 02+)
  metadata: z.record(z.string(), z.unknown()),
});

// ---------- 4. materials ----------
/**
 * Traceable verification record (schema v2). A material is "verified" only when
 * sample === false AND this record exists AND `values` equals the current values.
 */
export const VerificationSchema = z.object({
  standard: z.string().min(3), // document, e.g. "มยผ. 1103-xx"
  clause: z.string().min(1), // clause / table used
  verifiedBy: z.string().min(1), // person responsible
  verifiedAt: z.string().min(1), // ISO 8601
  values: z.record(z.string(), z.union([finite, z.string()])), // snapshot of the verified values
  note: z.string(),
});
const MaterialBase = {
  id,
  name: z.string().min(1),
  density: positive, // kg/m³
  source: z.string(), // reference document / "SAMPLE DATA"
  sample: z.boolean(), // true = sample data for software testing only
  verification: VerificationSchema.nullable(),
};
export const ConcreteSchema = z.object({
  ...MaterialBase,
  kind: z.literal('concrete'),
  fc: positive, // MPa (specified compressive strength)
  E: positive, // MPa
  poisson: finite.refine(v => v >= 0 && v < 0.5, 'must be in [0, 0.5)'),
  thermal: finite, // 1/°C
});
export const RebarSchema = z.object({
  ...MaterialBase,
  kind: z.literal('rebar'),
  grade: z.string().min(1),
  fy: positive,
  fu: positive,
  E: positive,
});
export const SteelSchema = z.object({
  ...MaterialBase,
  kind: z.literal('steel'),
  grade: z.string().min(1),
  fy: positive,
  fu: positive,
  E: positive,
  poisson: finite.refine(v => v >= 0 && v < 0.5, 'must be in [0, 0.5)'),
});
export const MaterialSchema = z.discriminatedUnion('kind', [ConcreteSchema, RebarSchema, SteelSchema]);

// ---------- 5. sections ----------
export const SECTION_SHAPES = ['rect', 'circle', 'H', 'I', 'channel', 'angle', 'lippedChannel', 'RHS', 'SHS', 'CHS'] as const; // lippedChannel: v7
/**
 * Schema v8 (review M-06): a section verification record. The section counts as verified only when
 * sample === false AND this record names a standard, clause and verifier AND `snapshot` equals the
 * current shape, dims and material exactly (sectionVerificationProblem in library/sections.ts).
 */
export const SectionVerificationSchema = z.object({
  standard: z.string().min(3),
  clause: z.string().min(1),
  verifiedBy: z.string().min(1),
  verifiedAt: z.string().min(1), // ISO 8601
  snapshot: z.object({ shape: z.enum(SECTION_SHAPES), dims: z.record(z.string(), finite), materialId: id }),
  note: z.string(),
});
export const SectionSchema = z.object({
  id,
  name: z.string().min(1),
  shape: z.enum(SECTION_SHAPES),
  /** mm. rect: b (local y), h (local z). circle: d. steel shapes (H, I, channel, angle, lippedChannel, RHS, SHS, CHS): see DATA_SCHEMA.md */
  dims: z.record(z.string(), finite),
  materialId: id,
  /** v8: where the size comes from ('' = entered by the user / unknown) */
  source: z.string(),
  /** v8: true = sample data (sample steel table, roof generator samples, demo) — not checked against a standard */
  sample: z.boolean(),
  /** v8: traceable check against a standard document (never set automatically) */
  verification: SectionVerificationSchema.nullable(),
});

// ---------- 6. structural members ----------
const MemberBase = {
  id,
  startNode: id,
  endNode: id,
  sectionId: id,
  materialId: id,
  rotation: finite, // rad about local x
  offsets: z.object({ start: finite, end: finite }), // rigid end offsets along local x, mm
  releaseId: id.nullable(), // → end releases (Package 02+)
  metadata: z.record(z.string(), z.unknown()), // v2: traceability, e.g. metadata.legacy
};
export const ColumnSchema = z.object({ ...MemberBase, type: z.literal('column'), baseStoryId: id.nullable(), topStoryId: id.nullable() });
/** v4: structural usage chosen by the user (null = derived from the model topology). */
export const BEAM_USAGE_OVERRIDES = ['girder', 'secondary', 'cantilever'] as const;
/**
 * v4: cardinal (insertion) point — where the analytical line (node to node) passes
 * through the section. Local y = left(−)/right(+), local z = bottom(−)/top(+):
 *   7 8 9   top
 *   4 5 6   middle      10 = centroid, 11 = shear centre
 *   1 2 3   bottom
 */
export const CARDINAL_POINTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
export const BeamSchema = z.object({
  ...MemberBase,
  type: z.literal('beam'),
  storyId: id.nullable(),
  usageOverride: z.enum(BEAM_USAGE_OVERRIDES).nullable(), // v4
  levelOffsets: z.object({ start: finite, end: finite }), // v4: vertical offset of each physical end from its node, mm (+ up)
  cardinalPoint: z.number().int().min(1).max(11), // v4
});
export const MemberSchema = z.discriminatedUnion('type', [ColumnSchema, BeamSchema]);

// ---------- 6b. foundations (schema v5, Package 01.6) ----------
export const FOOTING_KINDS = ['pileCap', 'spread'] as const;
export const PILE_TYPES = ['drivenSquare', 'bored'] as const;
const xy = z.object({ x: finite, y: finite });
/**
 * Pile cap or spread footing: a rectangular block B (local x) × L (local y) × H, top at topZ,
 * centred at `center` (plan), rotated by `rotation` about global Z. `columnNodeId` is the node
 * where the column it carries starts (null for a footing without a column).
 */
export const FootingSchema = z.object({
  id,
  kind: z.enum(FOOTING_KINDS),
  name: z.string(),
  center: xy, // mm, plan position (design)
  topZ: finite, // mm, top of footing
  size: z.object({ B: positive, L: positive, H: positive }), // mm
  rotation: finite, // rad about global Z
  columnNodeId: id.nullable(),
  materialId: id,
  metadata: z.record(z.string(), z.unknown()),
});
/**
 * Vertical pile. `design` = position on the drawings; `asBuilt` = surveyed position after
 * installation (null until surveyed). Head (cut-off) at headZ, tip at headZ − length.
 * size = side of a driven square pile or diameter of a bored pile.
 */
export const PileSchema = z.object({
  id,
  type: z.enum(PILE_TYPES),
  size: positive, // mm
  length: positive, // mm
  headZ: finite, // mm, cut-off level
  design: xy,
  asBuilt: z.object({ x: finite, y: finite, surveyedAt: z.string(), note: z.string() }).nullable(),
  footingId: id.nullable(),
  materialId: id,
  metadata: z.record(z.string(), z.unknown()),
});

// ---------- 6c. slabs (schema v6, Package 01.7) ----------
export const SLAB_KINDS = ['onGround', 'castInPlace', 'precast'] as const;
export const OPENING_KINDS = ['stair', 'shaft', 'other'] as const;
const nonNegative = finite.refine(v => v >= 0, 'must be >= 0');
/** Opening in a slab: a plan polygon (mm) strictly inside the slab boundary. */
export const SlabOpeningSchema = z.object({
  id,
  kind: z.enum(OPENING_KINDS),
  name: z.string(),
  boundary: z.array(xy).min(3).max(1000),
  metadata: z.record(z.string(), z.unknown()),
});
/**
 * Slab: plan polygon `boundary` (mm, stored counter-clockwise) at story `storyId`; top of slab =
 * story elevation + levelOffset. thickness = slab thickness (precast: plank thickness);
 * topping = cast topping on precast planks (0 for the other kinds); spanAngle = direction the
 * precast planks span, rad about global Z.
 */
export const SlabSchema = z.object({
  id,
  kind: z.enum(SLAB_KINDS),
  name: z.string(),
  storyId: id,
  levelOffset: finite, // mm (+ up) from the story elevation to the top of the slab
  boundary: z.array(xy).min(3).max(1000),
  thickness: positive, // mm
  topping: nonNegative, // mm
  spanAngle: finite, // rad
  openings: z.array(SlabOpeningSchema).max(1000),
  materialId: id,
  metadata: z.record(z.string(), z.unknown()),
});

// ---------- 7+. reserved schema for future modules (data only, no solver in Package 01) ----------
export const FutureSchema = z.object({
  loadCases: z.array(z.object({ id, name: z.string(), kind: z.string() })),
  loadCombinations: z.array(z.object({ id, name: z.string(), factors: z.record(z.string(), finite) })),
  nodalLoads: z.array(z.object({ id, caseId: id, nodeId: id, F: z.array(finite).length(6) })),
  memberLoads: z.array(z.object({ id, caseId: id, memberId: id, kind: z.string(), values: z.array(finite) })),
  boundaryConditions: z.array(z.object({ id, name: z.string(), dof: z.array(z.boolean()).length(6) })),
  endReleases: z.array(z.object({ id, name: z.string(), start: z.array(z.boolean()).length(6), end: z.array(z.boolean()).length(6) })),
  analysisResults: z.null(),
  designResults: z.null(),
  reinforcement: z.array(z.unknown()),
  quantities: z.null(),
  drawingRefs: z.array(z.unknown()),
});

export const ViewSettingsSchema = z.object({
  displayMode: z.enum(['solid', 'wireframe', 'analytical']),
  projection: z.enum(['perspective', 'orthographic']),
  show: z.object({
    grid: z.boolean(),
    nodes: z.boolean(),
    columns: z.boolean(),
    beams: z.boolean(),
    slabs: z.boolean(), // v6
    stories: z.boolean(),
    labels: z.boolean(),
    globalAxes: z.boolean(),
    localAxes: z.boolean(),
  }),
  activeStoryId: id.nullable(),
  storyFilter: z.enum(['all', 'active']),
});

export const ProjectFileSchema = z.object({
  schema: z.literal(SCHEMA_ID),
  schemaVersion: z.literal(SCHEMA_VERSION),
  meta: ProjectMetaSchema,
  settings: SettingsSchema,
  grids: GridsSchema,
  stories: z.array(StorySchema).max(MAX_OBJECTS),
  nodes: z.array(NodeSchema).max(MAX_OBJECTS),
  materials: z.array(MaterialSchema).max(MAX_OBJECTS),
  sections: z.array(SectionSchema).max(MAX_OBJECTS),
  members: z.array(MemberSchema).max(MAX_OBJECTS),
  footings: z.array(FootingSchema).max(MAX_OBJECTS), // v5
  piles: z.array(PileSchema).max(MAX_OBJECTS), // v5
  slabs: z.array(SlabSchema).max(MAX_OBJECTS), // v6
  future: FutureSchema,
  view: ViewSettingsSchema,
});

export type ProjectMeta = z.infer<typeof ProjectMetaSchema>;
export type GridLine = z.infer<typeof GridLineSchema>;
export type GridStoryRange = z.infer<typeof GridStoryRangeSchema>;
export type Grids = z.infer<typeof GridsSchema>;
export type Story = z.infer<typeof StorySchema>;
export type ModelNode = z.infer<typeof NodeSchema>;
export type Material = z.infer<typeof MaterialSchema>;
export type Verification = z.infer<typeof VerificationSchema>;
export type SectionVerification = z.infer<typeof SectionVerificationSchema>;
export type ConcreteMaterial = z.infer<typeof ConcreteSchema>;
export type RebarMaterial = z.infer<typeof RebarSchema>;
export type SteelMaterial = z.infer<typeof SteelSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type SectionShape = (typeof SECTION_SHAPES)[number];
export type Member = z.infer<typeof MemberSchema>;
export type Column = z.infer<typeof ColumnSchema>;
export type Beam = z.infer<typeof BeamSchema>;
export type BeamUsageOverride = (typeof BEAM_USAGE_OVERRIDES)[number];
export type CardinalPoint = (typeof CARDINAL_POINTS)[number];
export type ViewSettings = z.infer<typeof ViewSettingsSchema>;
export type Footing = z.infer<typeof FootingSchema>;
export type Pile = z.infer<typeof PileSchema>;
export type FootingKind = (typeof FOOTING_KINDS)[number];
export type PileType = (typeof PILE_TYPES)[number];
export type Slab = z.infer<typeof SlabSchema>;
export type SlabOpening = z.infer<typeof SlabOpeningSchema>;
export type SlabKind = (typeof SLAB_KINDS)[number];
export type OpeningKind = (typeof OPENING_KINDS)[number];
export type Settings = Omit<z.infer<typeof SettingsSchema>, 'units'> & { units: DisplayUnits };
export type Project = Omit<z.infer<typeof ProjectFileSchema>, 'settings'> & { settings: Settings };
