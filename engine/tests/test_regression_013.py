"""Package 01.3 — display units per quantity kind (schema v3), engine side."""
import copy
import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from civilverse_engine import schema as S
from civilverse_engine.units import (
    QUANTITY_KINDS,
    UNIT_TABLE,
    convert,
    default_digits,
    from_canonical,
    migrate_display_units_v2,
)
from civilverse_engine.validate import validate

SAMPLES = Path(__file__).resolve().parents[2] / "samples"
V2_SI = {"length": "m", "force": "kN", "stress": "MPa", "mass": "kg", "angle": "deg", "moment": "kN·m", "area": "mm²", "volume": "m³", "density": "kg/m³"}


@pytest.fixture
def raw():
    return json.loads((SAMPLES / "demo-project.cvp.json").read_text(encoding="utf-8"))


def test_every_kind_maps_to_a_dimension():
    assert set(QUANTITY_KINDS.values()) <= set(UNIT_TABLE)
    assert len(QUANTITY_KINDS) == 15


def test_new_units_hand_checks():
    assert convert("forcePerLength", 1, "tf/m", "kN/m") == pytest.approx(9.80665, rel=1e-12)
    assert convert("stress", 1000, "kgf/m²", "tf/m²") == pytest.approx(1, rel=1e-12)
    assert convert("stress", 2.4, "kN/m²", "kPa") == pytest.approx(2.4, rel=1e-12)
    assert from_canonical("inertia", 300 * 600**3 / 12, "cm⁴") == pytest.approx(540000, rel=1e-12)


def test_default_digits():
    assert default_digits("sectionLength", "mm") == 1
    assert default_digits("displacement", "mm") == 3
    assert default_digits("stress", "no-such-unit") == 3


def test_v2_units_migration_matches_ts():
    v3 = migrate_display_units_v2({**V2_SI, "force": "tf", "area": "cm²", "vendor": "x"})
    assert v3["structureLength"] == {"unit": "m", "digits": 3}
    assert v3["sectionLength"] == {"unit": "mm", "digits": 1}
    assert v3["sectionInertia"]["unit"] == "cm⁴"
    assert v3["lineLoad"]["unit"] == "tf/m"
    assert v3["areaLoad"]["unit"] == "tf/m²"
    assert v3["vendor"] == "x"
    assert "length" not in v3
    assert migrate_display_units_v2({**V2_SI, "force": "toString"})["lineLoad"]["unit"] == "kN/m"
    assert migrate_display_units_v2(None) is None


def test_v2_file_loads_as_v3(raw):
    v2 = copy.deepcopy(raw)
    v2["schemaVersion"] = 2
    v2["settings"]["units"] = dict(V2_SI)
    p, src = S.load_project_with_report(v2)
    assert src == 2 and p.schemaVersion == 3
    assert p.settings.units.structureLength.unit == "m"
    assert p.settings.units.sectionLength.unit == "mm"
    assert [i for i in validate(p) if i.code == "INCONSISTENT_UNITS"] == []


@pytest.mark.parametrize("kind,setting", [
    ("structureLength", {"unit": "inch", "digits": 3}),
    ("sectionInertia", {"unit": "cm³", "digits": 1}),  # unit of another dimension
    ("sectionLength", {"unit": "mm", "digits": 11}),
    ("sectionLength", {"unit": "mm", "digits": True}),
    ("force", "kN"),  # v2 shape inside a v3 file
])
def test_bad_unit_settings_rejected(raw, kind, setting):
    bad = copy.deepcopy(raw)
    bad["settings"]["units"][kind] = setting
    with pytest.raises(ValidationError):
        S.ProjectFile.model_validate(bad)


def test_integer_valued_float_digits_accepted(raw):
    ok = copy.deepcopy(raw)
    ok["settings"]["units"]["force"]["digits"] = 2.0
    assert S.ProjectFile.model_validate(ok).settings.units.force.digits == 2
