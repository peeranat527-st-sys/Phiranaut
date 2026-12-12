"""Package 01.8a — steel section properties (port of steelProps), steel weight, schema v7."""
import copy
import json
import math
from pathlib import Path

import pytest

from civilverse_engine.schema import SCHEMA_VERSION, ProjectFile, load_project_with_report
from civilverse_engine.validate import _steel_props, summary, validate

DEMO = Path(__file__).resolve().parents[2] / "samples" / "demo-project.cvp.json"


@pytest.fixture
def raw():
    return json.loads(DEMO.read_text(encoding="utf-8"))


def test_hand_checks():
    h = _steel_props("H", {"h": 200, "b": 100, "tw": 5.5, "tf": 8})
    assert math.isclose(h["A"], 2612)
    assert math.isclose(h["Iy"], (100 * 200**3 - 94.5 * 184**3) / 12)
    assert math.isclose(h["J"], (2 * 100 * 8**3 + 184 * 5.5**3) / 3)
    c = _steel_props("channel", {"h": 150, "b": 75, "tw": 6.5, "tf": 10})
    assert math.isclose(c["cy"], (2 * 75 * 10 * 37.5 + 130 * 6.5 * 3.25) / 2345)
    a = _steel_props("angle", {"h": 75, "b": 75, "t": 6})
    assert a["A"] == 864 and math.isclose(a["cy"], (75 * 6 * 37.5 + 69 * 6 * 3) / 864)
    assert math.isclose(_steel_props("lippedChannel", {"h": 100, "b": 50, "c": 20, "t": 3.2})["A"], 727.04)
    assert math.isclose(_steel_props("RHS", {"h": 100, "b": 50, "t": 3.2})["A"], 919.04)
    assert math.isclose(_steel_props("CHS", {"d": 89.1, "t": 3.2})["A"], math.pi / 4 * (89.1**2 - 82.7**2))
    assert isinstance(_steel_props("angle", {"h": 50, "b": 50, "t": 50}), str)


def test_v7_and_steel_weight(raw):
    assert SCHEMA_VERSION == 8 and raw["schemaVersion"] == 8
    doc = copy.deepcopy(raw)
    doc["schemaVersion"] = 6
    p, src = load_project_with_report(doc)
    assert src == 6
    doc = copy.deepcopy(raw)
    doc["sections"].append({"id": "SEC-H", "name": "H", "shape": "H", "dims": {"h": 200, "b": 100, "tw": 5.5, "tf": 8}, "materialId": "MAT-S245", "source": "", "sample": False, "verification": None})
    beam = next(m for m in doc["members"] if m["type"] == "beam")
    a = next(n for n in doc["nodes"] if n["id"] == beam["startNode"])
    doc["nodes"] += [dict(a, id="N-S1", x=90000.0, y=0.0, storyId=None, grid={"x": None, "y": None}), dict(a, id="N-S2", x=96000.0, y=0.0, storyId=None, grid={"x": None, "y": None})]
    doc["members"].append(dict(beam, id="B-S", startNode="N-S1", endNode="N-S2", sectionId="SEC-H", materialId="MAT-S245", storyId=None))
    p = ProjectFile.model_validate(doc)
    s = summary(p, validate(p))
    assert math.isclose(s["steelWeight_kg"], 2612 * 6000 / 1e9 * 7850, rel_tol=1e-12)


def test_review_m01_steel_mass_is_representable_or_nan():
    """Independent review M-01: same rule as steelMass() in web/src/core/model/mass.ts."""
    from civilverse_engine.validate import MIN_NORMAL, steel_mass

    assert steel_mass(2612 * 6000, 7850) == pytest.approx(123.0252, abs=1e-4)
    assert math.isnan(steel_mass(2612 * 6000, 5e-324))  # underflow of a positive product
    assert math.isnan(steel_mass(2612 * 6e15, 1.7e308))  # overflow
    assert steel_mass(2612 * 6000, 1e308) == pytest.approx(1.5672e306, rel=1e-12)
    assert steel_mass(0, 7850) == 0  # zero volume is a real 0, not an underflow
    assert MIN_NORMAL == 2.0 ** -1022


def test_review_m01_density_underflow_blocks_the_summary(raw):
    """A steel beam whose density underflows the mass → error, summary withheld (never 0 kg)."""
    p = ProjectFile.model_validate(raw)
    steel = next(m for m in p.materials if m.kind == "steel")
    sec = p.sections[0].model_copy(update={"id": "SEC-H", "shape": "H", "dims": {"h": 200, "b": 100, "tw": 5.5, "tf": 8}, "materialId": steel.id})
    p.sections.append(sec)
    beam = next(m for m in p.members if m.type == "beam")
    p.members[p.members.index(beam)] = beam.model_copy(update={"sectionId": "SEC-H", "materialId": steel.id})
    p.materials[p.materials.index(steel)] = steel.model_copy(update={"density": 5e-324})
    codes = {i.code for i in validate(p) if i.severity == "error"}
    assert "STEEL_MASS_OUT_OF_RANGE" in codes
    assert summary(p)["steelWeight_kg"] is None


@pytest.mark.parametrize("version", [1, 2, 3, 4, 5, 6, 7])
def test_review_m06_every_version_migrates_to_v8_unverified(raw, version):
    """Schema v8 (review M-06): sections without provenance become unverified, never verified."""
    doc = copy.deepcopy(raw)
    doc["schemaVersion"] = version
    if version <= 2:
        doc["settings"]["units"] = {"length": "m", "force": "kN", "stress": "MPa", "mass": "kg", "angle": "deg", "moment": "kN·m", "area": "mm²", "volume": "m³", "density": "kg/m³"}
    for s in doc["sections"]:
        for k in ("source", "sample", "verification"):
            s.pop(k, None)
    p, src = load_project_with_report(doc)
    assert src == version and p.schemaVersion == 8
    assert all(s.source == "" and s.sample is False and s.verification is None for s in p.sections)


def test_review_m06_section_verification_snapshot(raw):
    from civilverse_engine.validate import section_verification_problem

    doc = copy.deepcopy(raw)
    s = doc["sections"][0]
    s["sample"] = False
    s["verification"] = {"standard": "Example Standard 2026 (test)", "clause": "Table 1", "verifiedBy": "T", "verifiedAt": "2026-12-12T00:00:00.000Z",
                         "snapshot": {"shape": s["shape"], "dims": dict(s["dims"]), "materialId": s["materialId"]}, "note": ""}
    p = ProjectFile.model_validate(doc)
    assert section_verification_problem(p.sections[0]) is None
    assert "SECTION_VERIFICATION_STALE" not in {i.code for i in validate(p)}
    doc["sections"][0]["dims"]["b"] += 1
    p = ProjectFile.model_validate(doc)
    assert section_verification_problem(p.sections[0]) is not None
    assert "SECTION_VERIFICATION_STALE" in {i.code for i in validate(p)}
