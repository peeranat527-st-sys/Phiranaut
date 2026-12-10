import { formatQuantity, fromCanonical, parseNumber, parseQuantity, type Dimension, type UnitOf } from '../core/units/units';
import { useApp } from '../store/store';

/** Display unit for a dimension from the current project settings. */
export function du<D extends Dimension>(dim: D): UnitOf<D> {
  return useApp.getState().project.settings.units[dim] as UnitOf<D>;
}
export function useDu<D extends Dimension>(dim: D): UnitOf<D> {
  return useApp(s => s.project.settings.units[dim]) as UnitOf<D>;
}

const DIGITS: Partial<Record<Dimension, number>> = { length: 3, angle: 2, stress: 2, force: 3, area: 0, volume: 4 };

export function fmt<D extends Dimension>(dim: D, canonical: number, unit: UnitOf<D> = du(dim)): string {
  if (!Number.isFinite(canonical)) return '—';
  let d = DIGITS[dim] ?? 3;
  if (dim === 'length' && unit === 'mm') d = 1;
  if (dim === 'area' && unit !== 'mm²') d = 3;
  return formatQuantity(dim, canonical, unit, d);
}

/** number string in display unit (for input fields). Non-finite (e.g. "multiple values") → empty. */
export function toInput<D extends Dimension>(dim: D, canonical: number, unit: UnitOf<D> = du(dim)): string {
  if (!Number.isFinite(canonical)) return '';
  let v: number;
  try { v = fromCanonical(dim, canonical, unit); } catch { return ''; }
  return String(Math.round(v * 1e6) / 1e6);
}

/** Strict: empty / malformed text → null (never 0). */
export function fromInput<D extends Dimension>(dim: D, text: string, unit: UnitOf<D> = du(dim)): number | null {
  return parseQuantity(dim, text, unit);
}

/** Plain (dimensionless) number input, strict. */
export const num = parseNumber;
