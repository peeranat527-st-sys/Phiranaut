"""Unit conversion mirror of web/src/core/units/units.ts.

Canonical internal units: N, mm, MPa, kg, rad, N·mm, mm², mm³, kg/m³.
kg (mass) and kgf (force) / tonne (mass) and tf (force) live in different
dimensions and can never be converted into each other.
"""
from __future__ import annotations

import math

STANDARD_GRAVITY = 9.80665  # m/s², exact by definition
G = STANDARD_GRAVITY

UNIT_TABLE: dict[str, dict[str, float]] = {
    "length": {"mm": 1.0, "cm": 10.0, "m": 1000.0},
    "force": {"N": 1.0, "kN": 1000.0, "kgf": G, "tf": G * 1000.0},
    # ksc = kgf/cm²; tf/m² = 9806.65 N / 1e6 mm² (unit of the legacy 3D Frame tool)
    # kN/m² = kPa; kgf/m² = 9.80665 N / 1e6 mm² (area loads, schema v3)
    "stress": {"Pa": 1e-6, "kPa": 1e-3, "MPa": 1.0, "ksc": G / 100.0, "tf/m²": G / 1000.0, "kN/m²": 1e-3, "kgf/m²": G / 1e6},
    "mass": {"kg": 1.0, "tonne": 1000.0},
    "angle": {"rad": 1.0, "deg": math.pi / 180.0},
    "moment": {"N·mm": 1.0, "N·m": 1000.0, "kN·m": 1e6, "kgf·m": G * 1000.0, "tf·m": G * 1e6},
    "area": {"mm²": 1.0, "cm²": 100.0, "m²": 1e6},
    "volume": {"mm³": 1.0, "cm³": 1000.0, "m³": 1e9},
    "density": {"kg/m³": 1.0, "tonne/m³": 1000.0},
    # schema v3: second moment of area; line load (canonical N/mm = kN/m)
    "inertia": {"mm⁴": 1.0, "cm⁴": 1e4, "m⁴": 1e12},
    "forcePerLength": {"N/mm": 1.0, "N/m": 1e-3, "kN/m": 1.0, "kgf/m": G / 1000.0, "tf/m": G},
}

# ---------------------------------------------------------------- display units by quantity kind (schema v3)
# Mirror of QUANTITY_KINDS in units.ts: kind -> dimension. Order = display order.
QUANTITY_KINDS: dict[str, str] = {
    "structureLength": "length",
    "angle": "angle",
    "sectionLength": "length",
    "sectionArea": "area",
    "sectionModulus": "volume",
    "sectionInertia": "inertia",
    "displacement": "length",
    "force": "force",
    "moment": "moment",
    "lineLoad": "forcePerLength",
    "areaLoad": "stress",
    "stress": "stress",
    "density": "density",
    "volume": "volume",
    "mass": "mass",
}
MAX_DIGITS = 10

UNIT_DIGITS: dict[str, dict[str, int]] = {
    "length": {"mm": 1, "cm": 2, "m": 3},
    "force": {"N": 0, "kN": 3, "kgf": 1, "tf": 3},
    "stress": {"Pa": 0, "kPa": 2, "MPa": 2, "ksc": 1, "tf/m²": 3, "kN/m²": 2, "kgf/m²": 1},
    "mass": {"kg": 1, "tonne": 3},
    "angle": {"rad": 4, "deg": 2},
    "moment": {"N·mm": 0, "N·m": 1, "kN·m": 3, "kgf·m": 1, "tf·m": 3},
    "area": {"mm²": 0, "cm²": 2, "m²": 4},
    "volume": {"mm³": 0, "cm³": 1, "m³": 4},
    "density": {"kg/m³": 0, "tonne/m³": 3},
    "inertia": {"mm⁴": 0, "cm⁴": 1, "m⁴": 6},
    "forcePerLength": {"N/mm": 3, "N/m": 1, "kN/m": 3, "kgf/m": 1, "tf/m": 3},
}
KIND_EXTRA_DIGITS = {"displacement": 2}


def default_digits(kind: str, unit: str) -> int:
    base = UNIT_DIGITS[QUANTITY_KINDS[kind]].get(unit, 3) if isinstance(unit, str) else 3
    return min(MAX_DIGITS, base + KIND_EXTRA_DIGITS.get(kind, 0))


_V2_DIMS = ("length", "force", "stress", "mass", "angle", "moment", "area", "volume", "density")


def migrate_display_units_v2(old: object) -> object:
    """v2 -> v3 settings.units (same as migrateDisplayUnitsV2 in units.ts).

    v2 stored one unit per dimension; v3 stores {unit, digits} per quantity kind.
    Units chosen in v2 are kept; unknown keys are kept; an invalid unit is copied
    unchanged so schema validation still rejects it.
    """
    if not isinstance(old, dict):
        return old
    o = old

    def lookup(table: dict[str, str], key: object, fallback: str) -> str:
        return table[key] if isinstance(key, str) and key in table else fallback

    def pick(kind: str, unit: object) -> dict[str, object]:
        return {"unit": unit, "digits": default_digits(kind, unit) if isinstance(unit, str) else 3}

    area, force = o.get("area"), o.get("force")
    nxt: dict[str, object] = {
        "structureLength": pick("structureLength", o.get("length")) if "length" in o else None,
        "angle": pick("angle", o.get("angle")) if "angle" in o else None,
        "sectionLength": pick("sectionLength", "mm"),
        "sectionArea": pick("sectionArea", area) if "area" in o else None,
        "sectionModulus": pick("sectionModulus", lookup({"mm²": "mm³", "cm²": "cm³", "m²": "cm³"}, area, "cm³")),
        "sectionInertia": pick("sectionInertia", lookup({"mm²": "mm⁴", "cm²": "cm⁴", "m²": "cm⁴"}, area, "cm⁴")),
        "displacement": pick("displacement", "mm"),
        "force": pick("force", force) if "force" in o else None,
        "moment": pick("moment", o.get("moment")) if "moment" in o else None,
        "lineLoad": pick("lineLoad", lookup({"N": "N/mm", "kN": "kN/m", "kgf": "kgf/m", "tf": "tf/m"}, force, "kN/m")),
        "areaLoad": pick("areaLoad", lookup({"N": "MPa", "kN": "kN/m²", "kgf": "kgf/m²", "tf": "tf/m²"}, force, "kN/m²")),
        "stress": pick("stress", o.get("stress")) if "stress" in o else None,
        "density": pick("density", o.get("density")) if "density" in o else None,
        "volume": pick("volume", o.get("volume")) if "volume" in o else None,
        "mass": pick("mass", o.get("mass")) if "mass" in o else None,
    }
    out = {k: v for k, v in nxt.items() if v is not None}
    for k, v in o.items():
        if k not in _V2_DIMS and k not in out:
            out[k] = v
    return out


class UnitError(ValueError):
    pass


def assert_unit_table() -> None:
    """Every factor must be a finite positive float (checked at import)."""
    for dim, table in UNIT_TABLE.items():
        for unit, f in table.items():
            if isinstance(f, bool) or not isinstance(f, (int, float)) or not math.isfinite(f) or f <= 0:
                raise UnitError(f"Invalid factor for {dim}.{unit}: {f!r}")


assert_unit_table()


def _factor(dim: str, unit: str) -> float:
    table = UNIT_TABLE.get(dim) if isinstance(dim, str) else None
    if table is None:
        raise UnitError(f"Unknown dimension '{dim}'")
    if not isinstance(unit, str) or unit not in table:
        raise UnitError(f"Unknown {dim} unit '{unit}'")
    return table[unit]


def _check(value: float) -> None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise UnitError(f"Value must be a finite number (got {value!r})")
    try:
        ok = math.isfinite(value)
    except OverflowError:  # int too large for a float
        ok = False
    if not ok:
        raise UnitError(f"Value must be a finite number (got {value!r})")


# smallest positive normal double; smaller non-zero magnitudes have lost precision
MIN_NORMAL = 2.2250738585072014e-308


def _result(value: float, result: float, dim: str, unit: str) -> float:
    """Package 01.2 (M02): the converted value must be finite and must not underflow."""
    if not math.isfinite(result):
        raise UnitError(f"{dim}: {value} {unit} is out of numeric range (overflow)")
    if value != 0 and abs(result) < MIN_NORMAL:
        raise UnitError(f"{dim}: {value} {unit} is out of numeric range (underflow)")
    return result


def to_canonical(dim: str, value: float, unit: str) -> float:
    _check(value)
    f = _factor(dim, unit)
    try:
        r = float(value) * f
    except OverflowError as exc:
        raise UnitError(f"{dim}: {value} {unit} is out of numeric range (overflow)") from exc
    return _result(value, r, dim, unit)


def from_canonical(dim: str, value: float, unit: str) -> float:
    _check(value)
    f = _factor(dim, unit)
    try:
        r = float(value) / f
    except OverflowError as exc:
        raise UnitError(f"{dim}: {value} {unit} is out of numeric range (overflow)") from exc
    return _result(value, r, dim, unit)


def convert(dim: str, value: float, src: str, dst: str) -> float:
    return from_canonical(dim, to_canonical(dim, value, src), dst)
