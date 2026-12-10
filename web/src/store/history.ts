/**
 * Undo/redo history over immutable project snapshots.
 * Each snapshot shares unchanged objects with its neighbours (structural sharing),
 * so keeping many steps is cheap and unchanged members keep object identity
 * (the renderer uses that to skip rebuilding untouched geometry).
 */
import type { Project } from '../core/model/schema';

export interface HistoryState {
  past: { project: Project; label: string }[];
  future: { project: Project; label: string }[];
}

export const HISTORY_LIMIT = 200;

export function pushHistory(h: HistoryState, before: Project, label: string): HistoryState {
  const past = [...h.past, { project: before, label }];
  if (past.length > HISTORY_LIMIT) past.shift();
  return { past, future: [] };
}

export function undo(h: HistoryState, current: Project): { history: HistoryState; project: Project; label: string } | null {
  const last = h.past[h.past.length - 1];
  if (!last) return null;
  return { history: { past: h.past.slice(0, -1), future: [{ project: current, label: last.label }, ...h.future] }, project: last.project, label: last.label };
}

export function redo(h: HistoryState, current: Project): { history: HistoryState; project: Project; label: string } | null {
  const next = h.future[0];
  if (!next) return null;
  return { history: { past: [...h.past, { project: current, label: next.label }], future: h.future.slice(1) }, project: next.project, label: next.label };
}
