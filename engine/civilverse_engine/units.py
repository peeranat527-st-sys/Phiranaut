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
    "stress": {"Pa": 1e-6, "kPa": 1e-3, "MPa": 1.0, "ksc": G / 100.0},
    "mass": {"kg": 1.0, "tonne": 1000.0},
    "angle": {"rad": 1.0, "deg": math.pi / 180.0},
    "moment": {"N·mm": 1.0, "N·m": 1000.0, "kN·m": 1e6, "kgf·m": G * 1000.0, "tf·m": G * 1e6},
    "area": {"mm²": 1.0, "cm²": 100.0, "m²": 1e6},
    "volume": {"mm³": 1.0, "cm³": 1000.0, "m³": 1e9},
    "density": {"kg/m³": 1.0, "tonne/m³": 1000.0},
}


class UnitError(ValueError):
    pass


def _factor(dim: str, unit: str) -> float:
    try:
        return UNIT_TABLE[dim][unit]
    except KeyError as exc:  # pragma: no cover - message path
        raise UnitError(f"Unknown {dim} unit '{unit}'") from exc


def to_canonical(dim: str, value: float, unit: str) -> float:
    return value * _factor(dim, unit)


def from_canonical(dim: str, value: float, unit: str) -> float:
    return value / _factor(dim, unit)


def convert(dim: str, value: float, src: str, dst: str) -> float:
    return from_canonical(dim, to_canonical(dim, value, src), dst)
