"""Package 01.2 regression tests (Python side). See docs/handoff/FIX_RESPONSE_PACKAGE_01_2.md."""
import copy
import json
import math
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from civilverse_engine import schema as S
from civilverse_engine.app import app
from civilverse_engine.units import UnitError, from_canonical, to_canonical
from civilverse_engine.validate import summary, validate

# settings.units as schema v1/v2 stored them (one unit per dimension)
V2_SI = {"length": "m", "force": "kN", "stress": "MPa", "mass": "kg", "angle": "deg", "moment": "kN·m", "area": "mm²", "volume": "m³", "density": "kg/m³"}

SAMPLES = Path(__file__).resolve().parents[2] / "samples"


@pytest.fixture(scope="module")
def raw() -> dict:
    return json.loads((SAMPLES / "demo-project.cvp.json").read_text(encoding="utf-8"))


def load(raw: dict):
    f = getattr(S, "load_project", None)
    return f(raw) if f else S.ProjectFile.model_validate(raw)


def codes(raw: dict) -> list[str]:
    return [i.code for i in validate(load(raw))]


def client():
    return TestClient(app, raise_server_exceptions=False)


# ---------- M01 quantities of an invalid model are not presented as checked
def test_m01_summary_blocked_by_errors(raw):
    ok = summary(load(raw))
    assert ok["quantityStatus"] == "provisional"
    assert math.isfinite(ok["grossVolume_m3"])
    bad = copy.deepcopy(raw)
    dup = copy.deepcopy(bad["members"][0])
    dup["id"] = "C-DUP"
    bad["members"].append(dup)
    s = summary(load(bad))
    assert s["quantityStatus"] == "blocked"
    assert s["grossVolume_m3"] is None
    assert s["errorCount"] > 0
    r = client().post("/api/v1/projects/validate", json=bad)
    assert r.status_code == 200 and r.json()["summary"]["grossVolume_m3"] is None


# ---------- M02 finite before and after conversion
@pytest.mark.parametrize("dim,value,unit", [("length", 1e306, "m"), ("stress", 5e-324, "Pa")])
def test_m02_to_canonical_overflow_underflow(dim, value, unit):
    with pytest.raises(UnitError):
        to_canonical(dim, value, unit)


def test_m02_from_canonical_underflow_and_api():
    with pytest.raises(UnitError):
        from_canonical("length", 1e-320, "m")
    assert to_canonical("length", 0, "m") == 0
    r = client().get("/api/v1/units/convert", params={"dim": "length", "value": 1e306, "src": "m", "dst": "mm"})
    assert r.status_code == 400


# ---------- M03 geometry results are finite
def test_m03_non_finite_geometry(raw):
    bad = copy.deepcopy(raw)
    c = next(m for m in bad["members"] if m["type"] == "column")
    for n in bad["nodes"]:
        if n["id"] == c["startNode"]:
            n["x"] = -1.5e308
        if n["id"] == c["endNode"]:
            n["x"] = 1.5e308
    assert "NON_FINITE_GEOMETRY" in codes(bad)
    s = summary(load(bad))
    assert s["grossVolume_m3"] is None or math.isfinite(s["grossVolume_m3"])


def test_m03_overflowing_section(raw):
    bad = copy.deepcopy(raw)
    bad["sections"][0]["dims"] = {"b": 1e200, "h": 1e200}
    assert "INVALID_SECTION_DIMENSION" in codes(bad)


# ---------- M04 material verification record
def test_m04_non_sample_without_record(raw):
    bad = copy.deepcopy(raw)
    bad["materials"][0].update(sample=False, source="มยผ. 1103")
    assert "UNVERIFIED_MATERIAL" in codes(bad)


def test_m04_record_must_match_values(raw):
    good = copy.deepcopy(raw)
    m = good["materials"][0]
    vals = {k: m[k] for k in ("fc", "E", "poisson", "density", "thermal") if k in m}
    m.update(sample=False, verification={"standard": "มยผ. 1103-52 (example)", "clause": "4.2", "verifiedBy": "A",
                                         "verifiedAt": "2026-12-10T00:00:00.000Z", "values": vals, "note": ""})
    assert "UNVERIFIED_MATERIAL" not in codes(good)
    m["E"] = m["E"] * 2
    assert "UNVERIFIED_MATERIAL" in codes(good)


# ---------- m03 engine request limits
def test_m03_body_too_large():
    big = b'{"x":"' + b"a" * (S.MAX_BODY_BYTES + 10) + b'"}'
    r = client().post("/api/v1/projects/validate", content=big, headers={"content-type": "application/json"})
    assert r.status_code == 413


def test_m03_deep_json_is_not_500(raw):
    deep = "[" * 100000 + "]" * 100000
    r = client().post("/api/v1/projects/validate", content=deep, headers={"content-type": "application/json"})
    assert r.status_code in (400, 422)


def test_m03_too_many_objects(raw):
    bad = copy.deepcopy(raw)
    n0 = bad["nodes"][0]
    bad["nodes"] = [dict(n0, id=f"N-{i}") for i in range(S.MAX_OBJECTS + 1)]
    r = client().post("/api/v1/projects/validate", json=bad)
    assert r.status_code == 422


# ---------- schema v2
def test_schema_v2_and_v1_migration(raw):
    assert S.SCHEMA_VERSION == 4  # Package 01.5; v1 files go v1 -> v2 -> v3 -> v4
    v1 = copy.deepcopy(raw)
    v1["schemaVersion"] = 1
    v1["settings"]["units"] = dict(V2_SI)
    for m in v1["members"]:
        m.pop("metadata", None)
    for m in v1["materials"]:
        m.pop("verification", None)
    p = S.load_project(v1)
    assert p.schemaVersion == 4
    assert all(m.metadata == {} for m in p.members)
    assert all(m.verification is None for m in p.materials)
