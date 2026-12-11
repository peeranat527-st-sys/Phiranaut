import { DEFAULT_DISPLAY_UNITS } from '../units/units';
import { SCHEMA_ID, SCHEMA_VERSION, type Project, type ProjectMeta } from './schema';

/** Next sequential id like N-001 that is not in `taken`. */
export function nextId(prefix: string, taken: Iterable<string>, width = 3): string {
  return nextIds(prefix, taken, 1, width)[0];
}

/**
 * Generate `count` ids at once: one pass over `taken` to find the highest number,
 * then sequential numbers after it. O(n + count) (Package 01.2, m01; the previous
 * version rescanned all ids for every new id).
 */
export function nextIds(prefix: string, taken: Iterable<string>, count: number, width = 3): string[] {
  const set = taken instanceof Set ? (taken as Set<string>) : new Set(taken);
  const head = prefix + '-';
  let max = 0;
  for (const t of set) {
    if (!t.startsWith(head)) continue;
    const tail = t.slice(head.length);
    if (/^\d+$/.test(tail)) { const v = Number(tail); if (v > max) max = v; }
  }
  const out: string[] = [];
  for (let k = max + 1; out.length < count; k++) {
    const cand = `${prefix}-${String(k).padStart(width, '0')}`;
    if (!set.has(cand)) out.push(cand);
  }
  return out;
}

/** Id allocator for bulk creation: each call returns the next free id. O(1) per id. */
export function idAllocator(prefix: string, taken: Iterable<string>, width = 3): () => string {
  const set = new Set(taken);
  let k = Number(nextIds(prefix, set, 1, width)[0].slice(prefix.length + 1));
  return () => {
    let cand = `${prefix}-${String(k++).padStart(width, '0')}`;
    while (set.has(cand)) cand = `${prefix}-${String(k++).padStart(width, '0')}`;
    set.add(cand);
    return cand;
  };
}

/** Spatial hash for "node within tolerance of a point" queries. */
export class NodeIndex {
  private cells = new Map<string, { id: string; x: number; y: number; z: number }[]>();
  constructor(private tol: number, nodes: readonly { id: string; x: number; y: number; z: number }[] = []) {
    for (const n of nodes) this.add(n);
  }
  private key(i: number, j: number, k: number) { return `${i},${j},${k}`; }
  private cell(v: number) { return Math.floor(v / Math.max(this.tol, 1e-9)); }
  add(n: { id: string; x: number; y: number; z: number }) {
    const k = this.key(this.cell(n.x), this.cell(n.y), this.cell(n.z));
    const l = this.cells.get(k);
    if (l) l.push(n); else this.cells.set(k, [n]);
  }
  /** nearest node within tolerance, or null */
  find(x: number, y: number, z: number): string | null {
    const ci = this.cell(x), cj = this.cell(y), ck = this.cell(z);
    let best: string | null = null, bd = this.tol;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const n of this.cells.get(this.key(ci + a, cj + b, ck + c)) ?? []) {
        const d = Math.hypot(n.x - x, n.y - y, n.z - z);
        if (d <= bd) { bd = d; best = n.id; }
      }
    }
    return best;
  }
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
    settings: { units: structuredClone(DEFAULT_DISPLAY_UNITS),coordinateSystem: 'global-rh-z-up', mergeTolerance: 1 },
    grids: { x: [], y: [], visible: true },
    stories: [],
    nodes: [],
    materials: [],
    sections: [],
    members: [],
    footings: [],
    piles: [],
    slabs: [],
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
      show: { grid: true, nodes: true, columns: true, beams: true, slabs: true, stories: true, labels: false, globalAxes: true, localAxes: false },
      activeStoryId: null,
      storyFilter: 'all',
    },
  };
}

/** Lookup helpers built once per model version. */
export function indexById<T extends { id: string }>(arr: readonly T[]): Map<string, T> {
  return new Map(arr.map(o => [o.id, o]));
}
