/**
 * Steel member MASS (kg) from volume (mm³) and mass density (kg/m³) — Independent review M-01.
 *
 * This is mass, not weight: the weight (a force, N) is mass × g and is a Package 02 load quantity.
 * A mass that cannot be represented is never returned as a number:
 *  - the product overflows to ±Infinity or is NaN;
 *  - the product of a positive volume and a positive density underflows to 0 or to a subnormal
 *    number (below the smallest normal double, where precision is lost).
 * No minimum engineering density is assumed here: the material schema only requires density > 0.
 * Same rule in engine/civilverse_engine/validate.py (steel_mass).
 */
import { UNIT_TABLE } from '../units/units';

/** smallest positive normal double (2^-1022) */
export const MIN_NORMAL = 2.2250738585072014e-308;

/** kg; NaN when the mass is not a representable number (see above). */
export function steelMass(volumeMm3: number, density: number): number {
  const v = volumeMm3 / UNIT_TABLE.volume['m³'];
  const m = v * density;
  if (!Number.isFinite(m)) return NaN;
  if (v > 0 && density > 0 && !(m >= MIN_NORMAL)) return NaN;
  return m;
}
