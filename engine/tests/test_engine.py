import copy
import json
import math
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from civilverse_engine.app import app
from civilverse_engine.schema import ProjectFile
from civilverse_engine.units import STANDARD_GRAVITY, UNIT_TABLE, UnitError, convert, from_canonical, to_canonical
from civilverse_engine.validate import validate

SAMPLE = Path(__file__).resolve().parents[2] / "samples" / "demo-project.cvp.json"


@pytest.fixture(scope="module")
def raw() -> dict:
    return json.loads(SAMPLE.read_text(encoding="utf-8"))


def test_units_force_and_mass_are_separate():
    assert to_canonical("force", 1, "kgf") == pytest.approx(9.80665)
    assert convert("force", 1, "tf", "kN") == pytest.approx(STANDARD_GRAVITY)
    assert convert("stress", 240, "ksc", "MPa") == pytest.approx(23.536, abs=1e-3)
    assert "kgf" not in UNIT_TABLE["mass"] and "tonne" not in UNIT_TABLE["force"]
    with pytest.raises(UnitError):
        to_canonical("mass", 1, "kgf")
    with pytest.raises(UnitError):
        to_canonical("force", 1, "tonne")


def test_units_round_trip():
    for dim, table in UNIT_TABLE.items():
        for u in table:
            assert from_canonical(dim, to_canonical(dim, 12.5, u), u) == pytest.approx(12.5)


def test_sample_file_parses_and_round_trips(raw):
    p = ProjectFile.model_validate(raw)
    assert len(p.nodes) == 48
    assert sum(m.type == "column" for m in p.members) == 36
    assert sum(m.type == "beam" for m in p.members) == 51
    again = p.model_dump(by_alias=True, mode="json")
    assert again == raw  # lossless


def test_sample_has_no_errors(raw):
    issues = validate(ProjectFile.model_validate(raw))
    assert [i for i in issues if i.severity == "error"] == []


def test_schema_rejects_bad_data(raw):
    bad = copy.deepcopy(raw)
    bad["nodes"][0]["x"] = float("nan")
    with pytest.raises(ValidationError):
        ProjectFile.model_validate(bad)
    bad = copy.deepcopy(raw)
    bad["schemaVersion"] = 10  # Package 01.10: current version is 9; a newer file is refused
    with pytest.raises(ValidationError):
        ProjectFile.model_validate(bad)


def test_validation_detects_errors(raw):
    bad = copy.deepcopy(raw)
    n0 = copy.deepcopy(bad["nodes"][0]); n0["id"] = "N-DUP"; bad["nodes"].append(n0)
    m0 = copy.deepcopy(bad["members"][0]); m0.update(id="C-ZERO", endNode="N-DUP"); bad["members"].append(m0)
    m1 = copy.deepcopy(bad["members"][0]); m1.update(id="C-BAD", sectionId="SEC-404"); bad["members"].append(m1)
    codes = {i.code for i in validate(ProjectFile.model_validate(bad))}
    assert {"DUPLICATE_NODE", "ZERO_LENGTH_MEMBER", "INVALID_SECTION_REF"} <= codes


def test_api(raw):
    c = TestClient(app)
    assert c.get("/api/health").json()["status"] == "ok"
    r = c.post("/api/v1/projects/validate", json=raw)
    assert r.status_code == 200
    s = r.json()["summary"]
    # 36 columns 0.4×0.4×3 + beams 0.25×0.5×(9×4 + 8×5)×3 storeys
    expected = 36 * 0.4 * 0.4 * 3 + 0.25 * 0.5 * (9 * 4 + 8 * 5) * 3
    assert math.isclose(s["grossVolume_m3"], expected, rel_tol=1e-12)
    assert c.post("/api/v1/projects/validate", json={"schema": "x"}).status_code == 422
    assert c.get("/api/v1/units/convert", params={"dim": "force", "value": 1, "src": "tf", "dst": "kN"}).json()["value"] == pytest.approx(9.80665)
    assert c.get("/api/v1/units/convert", params={"dim": "mass", "value": 1, "src": "kgf", "dst": "kg"}).status_code == 400
