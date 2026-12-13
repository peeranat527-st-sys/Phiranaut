"""Package 01.1 regression tests (Python side). See docs/handoff/FIX_RESPONSE_PACKAGE_01.md."""
import copy
import json
import math
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from civilverse_engine.app import app
from civilverse_engine.schema import ProjectFile, unknown_fields
from civilverse_engine.units import UNIT_TABLE, UnitError, convert, to_canonical
from civilverse_engine.validate import summary, validate

SAMPLES = Path(__file__).resolve().parents[2] / "samples"


@pytest.fixture(scope="module")
def raw() -> dict:
    return json.loads((SAMPLES / "demo-project.cvp.json").read_text(encoding="utf-8"))


def codes(p: dict) -> list[str]:
    return [i.code for i in validate(ProjectFile.model_validate(p))]


# ---------- R03 duplicate members are reported by the engine
def test_r03_duplicate_member_reported(raw):
    bad = copy.deepcopy(raw)
    m = copy.deepcopy(bad["members"][0])
    m["id"] = "C-COPY"
    bad["members"].append(m)
    rev = copy.deepcopy(bad["members"][1])
    rev.update(id="B-REV", type="beam", storyId=None, usageOverride=None, levelOffsets={"start": 0, "end": 0}, cardinalPoint=8, startNode=rev["endNode"], endNode=rev["startNode"])
    rev.pop("baseStoryId"); rev.pop("topStoryId")
    bad["members"].append(rev)
    assert codes(bad).count("DUPLICATE_MEMBER") == 2


# ---------- R04 negative / too long offsets
def test_r04_negative_offset(raw):
    bad = copy.deepcopy(raw)
    bad["members"][0]["offsets"]["start"] = -50
    assert "INVALID_OFFSET" in codes(bad)
    bad["members"][0]["offsets"] = {"start": 2000, "end": 2000}
    assert "INVALID_OFFSET" in codes(bad)


# ---------- R07 invalid sections never cause HTTP 500
@pytest.mark.parametrize("dims", [{"b": 300}, {"h": 600}, {}, {"b": 0, "h": 600}, {"b": -300, "h": 600}])
def test_r07_invalid_section_is_422_or_issue_never_500(raw, dims):
    bad = copy.deepcopy(raw)
    bad["sections"][0]["dims"] = dims
    r = TestClient(app, raise_server_exceptions=False).post("/api/v1/projects/validate", json=bad)
    assert r.status_code == 200, r.text
    body = r.json()
    assert any(i["code"] == "INVALID_SECTION_DIMENSION" for i in body["issues"])
    # Package 01.2 (M01): a model with errors gets no quantity (01.1 expected a finite partial volume)
    assert body["summary"]["quantityStatus"] == "blocked" and body["summary"]["grossVolume_m3"] is None
    assert body["summary"]["membersExcludedFromVolume"] > 0


def test_r07_summary_never_raises_on_bad_refs(raw):
    bad = copy.deepcopy(raw)
    bad["members"][0]["sectionId"] = "SEC-404"
    bad["members"][1]["startNode"] = "N-404"
    bad["sections"].append({"id": "SEC-H", "name": "H", "shape": "H", "dims": {"h": 200}, "materialId": "MAT-404", "source": "", "sample": False, "verification": None})
    s = summary(ProjectFile.model_validate(bad))
    assert s["membersExcludedFromVolume"] == 2


# ---------- R08 strict types (same decisions as zod)
@pytest.mark.parametrize("path,value", [
    (("nodes", 0, "x"), "1000"),
    (("nodes", 0, "y"), True),
    (("grids", "visible"), 1),
    (("materials", 0, "sample"), "true"),
    (("nodes", 0, "id"), 5),
    (("settings", "units", "structureLength", "unit"), "inch"),
    (("settings", "units", "sectionLength", "digits"), 2.5),
    (("meta", "projectVersion"), 1.5),
])
def test_r08_strict_types(raw, path, value):
    bad = copy.deepcopy(raw)
    t = bad
    for k in path[:-1]:
        t = t[k]
    t[path[-1]] = value
    with pytest.raises(ValidationError):
        ProjectFile.model_validate(bad)


def test_r08_integer_valued_float_accepted_for_int(raw):
    ok = copy.deepcopy(raw)
    ok["meta"]["projectVersion"] = 3.0
    ok["schemaVersion"] = 9.0  # Package 01.10: schema v9
    p = ProjectFile.model_validate(ok)
    assert p.meta.projectVersion == 3


# ---------- R14 unknown fields are kept and reported
def test_r14_unknown_fields_round_trip(raw):
    x = copy.deepcopy(raw)
    x["customTopLevel"] = {"a": 1}
    x["nodes"][0]["vendorTag"] = "v"
    x["members"][3]["note"] = "keep"
    p = ProjectFile.model_validate(x)
    assert sorted(unknown_fields(p)) == sorted(["customTopLevel", "nodes[0].vendorTag", "members[3].note"])
    assert p.model_dump(by_alias=True, mode="json") == x
    r = TestClient(app).post("/api/v1/projects/validate", json=x)
    assert sorted(r.json()["unknownFields"]) == sorted(["customTopLevel", "nodes[0].vendorTag", "members[3].note"])


# ---------- R16 unit runtime checks
def test_r16_units():
    for dim, t in UNIT_TABLE.items():
        for u, f in t.items():
            assert isinstance(f, float) and math.isfinite(f) and f > 0, (dim, u)
    for bad in ("toString", "__proto__", "", None):
        with pytest.raises(UnitError):
            to_canonical("force", 1, bad)
    for v in (float("nan"), float("inf"), True):
        with pytest.raises(UnitError):
            to_canonical("length", v, "m")
    with pytest.raises(UnitError):
        to_canonical("nope", 1, "m")
    assert convert("stress", 1, "tf/m²", "MPa") == pytest.approx(0.00980665)
    c = TestClient(app)
    assert c.get("/api/v1/units/convert", params={"dim": "length", "value": "nan", "src": "m", "dst": "mm"}).status_code == 400
