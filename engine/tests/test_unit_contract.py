"""TS <-> Python unit contract (engineering foundation audit, Part 3).

samples/unit-contract.json is generated from web/src/core/units/units.ts; the Python
mirror must have the same factor tables and give the same numbers (exactly) and the
same rejections.
"""
import json
from pathlib import Path

import pytest

from civilverse_engine.units import STANDARD_GRAVITY, UNIT_TABLE, UnitError, from_canonical, to_canonical, unit_weight_from_density, weight_from_mass

DATA = json.loads((Path(__file__).resolve().parents[2] / "samples" / "unit-contract.json").read_text(encoding="utf-8"))


def _try(f):
    try:
        return f()
    except UnitError:
        return "error"


def test_same_factor_tables_and_gravity():
    assert DATA["standardGravity"] == STANDARD_GRAVITY
    assert {d: dict(t) for d, t in UNIT_TABLE.items()} == DATA["table"]


@pytest.mark.parametrize("c", DATA["conversions"], ids=[f'{c["dim"]}-{c["unit"]}-{c["value"]}' for c in DATA["conversions"]])
def test_conversion(c):
    t = _try(lambda: to_canonical(c["dim"], c["value"], c["unit"]))
    assert t == c["toCanonical"]
    assert _try(lambda: from_canonical(c["dim"], c["value"], c["unit"])) == c["fromCanonical"]
    assert ("error" if t == "error" else _try(lambda: from_canonical(c["dim"], t, c["unit"]))) == c["roundTrip"]


@pytest.mark.parametrize("c", DATA["physics"], ids=[c["name"] for c in DATA["physics"]])
def test_mass_weight_helpers(c):
    f = {"weightFromMass": weight_from_mass, "unitWeightFromDensity": unit_weight_from_density}[c["f"]]
    assert _try(lambda: f(*c["args"])) == c["result"]


@pytest.mark.parametrize("c", DATA["rejected"], ids=[c["name"] for c in DATA["rejected"]])
def test_rejected(c):
    assert c["result"] == "error"
    assert _try(lambda: to_canonical(c["dim"], c["value"], c["unit"])) == "error"


# ---- review F2-O04: independent hand-calculated factors, written here in Python, NOT read from the
# fixture or produced by units.py. 1 [unit] = value [canonical]; g = 9.80665 m/s² (kgf, tf by definition).
HAND = [
    ("force", "kgf", 9.80665), ("force", "tf", 9806.65), ("force", "kN", 1000),
    ("moment", "kN·m", 1e6), ("moment", "tf·m", 9.80665e6), ("moment", "kgf·m", 9806.65),
    ("stress", "ksc", 0.0980665), ("stress", "tf/m²", 0.00980665), ("stress", "kN/m²", 0.001), ("stress", "kgf/m²", 9.80665e-6),
    ("forcePerLength", "kN/m", 1), ("forcePerLength", "tf/m", 9.80665), ("forcePerLength", "kgf/m", 0.00980665),
    ("unitWeight", "kN/m³", 1e-6), ("unitWeight", "kgf/m³", 9.80665e-9), ("unitWeight", "tf/m³", 9.80665e-6),
    ("subgradeModulus", "kgf/cm³", 0.00980665), ("subgradeModulus", "kN/m³", 1e-6),
    ("translationalStiffness", "kN/m", 1), ("translationalStiffness", "kgf/cm", 0.980665), ("translationalStiffness", "tf/m", 9.80665),
    ("rotationalStiffness", "kN·m/rad", 1e6), ("rotationalStiffness", "kgf·m/rad", 9806.65), ("rotationalStiffness", "tf·m/rad", 9.80665e6),
    ("massPerLength", "kg/m", 0.001), ("massPerLength", "tonne/m", 1), ("massPerArea", "kg/m²", 1e-6), ("massPerArea", "tonne/m²", 0.001),
    ("massMomentOfInertia", "kg·m²", 1e6), ("massMomentOfInertia", "tonne·m²", 1e9),
    ("temperatureChange", "K", 1), ("thermalExpansion", "1/K", 1), ("angle", "deg", 3.141592653589793 / 180),
    ("length", "m", 1000), ("area", "m²", 1e6), ("volume", "m³", 1e9), ("mass", "tonne", 1000), ("density", "tonne/m³", 1000),
]


@pytest.mark.parametrize("dim,unit,expected", HAND, ids=[f"{d}-{u}" for d, u, _ in HAND])
def test_hand_calculated_factor(dim, unit, expected):
    assert to_canonical(dim, 1, unit) == pytest.approx(expected, rel=1e-12)


def test_both_languages_hand_lists_agree():
    assert [tuple(h) for h in DATA["hand"]] == [(d, u, pytest.approx(v, rel=1e-15)) for d, u, v in HAND]


NORMAL = [1, 123.456, -0.001, 2400]


def test_ordinary_values_never_error():
    normal = [c for c in DATA["conversions"] if c["value"] in NORMAL]
    assert normal
    for c in normal:
        assert "error" not in (c["toCanonical"], c["fromCanonical"], c["roundTrip"]), c


# ---- review F2-O03: physical magnitudes
def test_negative_mass_and_density_rejected():
    for f, args in ((weight_from_mass, (-1, 9.81)), (unit_weight_from_density, (-2400, 9.81)), (unit_weight_from_density, (0, 9.81))):
        with pytest.raises(UnitError):
            f(*args)


def test_zero_mass_is_positive_zero():
    import math
    for m in (0, 0.0, -0.0):
        w = weight_from_mass(m, 9.81)
        assert w == 0 and math.copysign(1, w) == 1


def test_generic_conversion_keeps_sign():
    assert to_canonical("force", -1, "kgf") == -9.80665
