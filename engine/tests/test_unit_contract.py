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
