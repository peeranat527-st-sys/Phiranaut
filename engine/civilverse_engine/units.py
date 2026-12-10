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
    "stress": {"Pa": 1e-6, "kPa": 1e-3, "MPa": 1.0, "ksc": G / 100.0, "tf/m²": G / 1000.0},
    "mass": {"kg": 1.0, "tonne": 1000.0},
    "angle": {"rad": 1.0, "deg": math.pi / 180.0},
    "moment": {"N·mm": 1.0, "N·m": 1000.0, "kN·m": 1e6, "kgf·m": G * 1000.0, "tf·m": G * 1e6},
    "area": {"mm²": 1.0, "cm²": 100.0, "m²": 1e6},
    "volume": {"mm³": 1.0, "cm³": 1000.0, "m³": 1e9},
    "density": {"kg/m³": 1.0, "tonne/m³": 1000.0},
}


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
