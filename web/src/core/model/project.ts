import { DEFAULT_DISPLAY_UNITS } from '../units/units';
import { SCHEMA_ID, SCHEMA_VERSION, type Project, type ProjectMeta } from './schema';

/** Next sequential id like N-001 that is not in `taken`. */
export function nextId(prefix: string, taken: Iterable<string>, width = 3): string {
  const set = taken instanceof Set ? (taken as Set<string>) : new Set(taken);
  let max = 0;
  const re = new RegExp(`^${prefix.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}-(\\d+)$`);
  for (const t of set) {
    const m = re.exec(t);
    if (m) max = Math.max(max, Number(m[1]));
  }
  let k = max + 1;
  let cand = `${prefix}-${String(k).padStart(width, '0')}`;
  while (set.has(cand)) cand = `${prefix}-${String(++k).padStart(width, '0')}`;
  return cand;
}

/** Generate `count` ids at once (avoids O(n²) when bulk-creating). */
export function nextIds(prefix: string, taken: Iterable<string>, count: number, width = 3): string[] {
  const set = new Set(taken);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const n = nextId(prefix, set, width);
    set.add(n);
    out.push(n);
  }
  return out;
}

function uuid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return 'p-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export type NewProjectInput = Partial<Pick<ProjectMeta, 'name' | 'number' | 'description' | 'client' | 'location' | 'engineer'>>;

export function createProject(input: NewProjectInput = {}, now = new Date()): Project {
  const t = now.toISOString();
  return {
    schema: SCHEMA_ID,
    schemaVersion: SCHEMA_VERSION,
    meta: {
      projectId: uuid(),
      name: input.name ?? 'Untitled Project',
      number: input.number ?? '',
      description: input.description ?? '',
      client: input.client ?? '',
      location: input.location ?? '',
      engineer: input.engineer ?? '',
      createdAt: t,
      modifiedAt: t,
      projectVersion: 0,
    },
    settings: { units: { ...DEFAULT_DISPLAY_UNITS }, coordinateSystem: 'global-rh-z-up', mergeTolerance: 1 },
    grids: { x: [], y: [], visible: true },
    stories: [],
    nodes: [],
    materials: [],
    sections: [],
    members: [],
    future: {
      loadCases: [],
      loadCombinations: [],
      nodalLoads: [],
      memberLoads: [],
      boundaryConditions: [],
      endReleases: [],
      analysisResults: null,
      designResults: null,
      reinforcement: [],
      quantities: null,
      drawingRefs: [],
    },
    view: {
      displayMode: 'solid',
      projection: 'perspective',
      show: { grid: true, nodes: true, columns: true, beams: true, stories: true, labels: false, globalAxes: true, localAxes: false },
      activeStoryId: null,
      storyFilter: 'all',
    },
  };
}

/** Lookup helpers built once per model version. */
export function indexById<T extends { id: string }>(arr: readonly T[]): Map<string, T> {
  return new Map(arr.map(o => [o.id, o]));
}
