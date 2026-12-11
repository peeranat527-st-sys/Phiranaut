import { formatQuantity, fromCanonical, kindDim, parseNumber, parseQuantity, type DimOf, type QuantityKind, type UnitOf } from '../core/units/units';
import { describeSection } from '../core/library/sections';
import type { Section } from '../core/model/schema';
import { useApp } from '../store/store';

/**
 * Display helpers. Every value is shown and entered by QUANTITY KIND (schema v3):
 * the kind picks the unit and the number of decimals from project settings,
 * e.g. 'structureLength' (grid, levels) and 'sectionLength' (b, h) can differ.
 */
type KindUnit<K extends QuantityKind> = UnitOf<DimOf<K>>;

/** Display unit for a quantity kind from the current project settings. */
export function du<K extends QuantityKind>(kind: K): KindUnit<K> {
  return useApp.getState().project.settings.units[kind].unit as KindUnit<K>;
}
export function useDu<K extends QuantityKind>(kind: K): KindUnit<K> {
  return useApp(s => s.project.settings.units[kind].unit) as KindUnit<K>;
}

/** Format a canonical value with the kind's unit (or `unit`) and the kind's decimal places. */
export function fmt<K extends QuantityKind>(kind: K, canonical: number, unit: KindUnit<K> = du(kind)): string {
  if (!Number.isFinite(canonical)) return '—';
  const digits = useApp.getState().project.settings.units[kind].digits;
  return formatQuantity(kindDim(kind), canonical, unit as never, digits);
}

/** number string in display unit (for input fields). Non-finite (e.g. "multiple values") → empty. */
export function toInput<K extends QuantityKind>(kind: K, canonical: number, unit: KindUnit<K> = du(kind)): string {
  if (!Number.isFinite(canonical)) return '';
  let v: number;
  try { v = fromCanonical(kindDim(kind), canonical, unit as never); } catch { return ''; }
  // 12 significant digits: removes float noise without rounding small values (e.g. m⁴) to zero
  return String(Number(v.toPrecision(12)));
}

/** Strict: empty / malformed text → null (never 0). */
export function fromInput<K extends QuantityKind>(kind: K, text: string, unit: KindUnit<K> = du(kind)): number | null {
  return parseQuantity(kindDim(kind), text, unit as never);
}

/** Plain (dimensionless) number input, strict. */
export const num = parseNumber;

/** Section size text in the project's section-size unit (Package 01.5). */
export function secSize(s: Pick<Section, 'shape' | 'dims'>): string {
  return describeSection(s, useApp.getState().project.settings.units.sectionLength);
}
