/**
 * Result validity key (review F2-M03 · SELF_WEIGHT_AND_DEPENDENCY_SPEC.md).
 *
 * `engineeringInputKey(p)` is a stable fingerprint of every part of the project that can change an
 * analysis or design equation. A stored result (Package 03+) keeps the key it was computed from; a
 * different key means the result is OUTDATED. There are no results yet — this is the contract and its
 * tests for what the program holds today.
 *
 * CONSERVATIVE BY DESIGN: everything counts, except an explicit list of display-only fields. A field
 * wrongly treated as an input only causes an unnecessary re-run; a field wrongly treated as display-only
 * would leave a stale result marked valid. Add to DISPLAY_ONLY only with a reason.
 */
import type { Project } from './schema';

/** Fields that never change an engineering result (with the reason). */
export const DISPLAY_ONLY = {
  'meta': 'project name, client, dates, save counter',
  'view': 'camera, display mode, visibility filters, active story',
  'settings.units': 'display units and digits — stored values are canonical (N, mm, MPa) and do not change',
  'grids.visible': 'grid visibility',
  'stories[].visible': 'story visibility',
  'stories[].description': 'free text',
} as const;

/** JSON with sorted object keys, so the key does not depend on property order. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object).sort().map(k => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

export function engineeringInputKey(p: Project): string {
  const { meta: _meta, view: _view, settings, grids, stories, ...rest } = p;
  const { units: _units, ...engineeringSettings } = settings;
  const { visible: _gv, ...gridLines } = grids;
  return stable({
    ...rest,
    settings: engineeringSettings,
    grids: gridLines,
    stories: stories.map(({ visible: _v, description: _d, ...s }) => s),
  });
}
