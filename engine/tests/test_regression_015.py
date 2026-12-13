"""Package 01.5 — schema v4 (Founder approved 2026-12-11): beam usage override, level offsets, cardinal point."""
import copy
import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from civilverse_engine.schema import SCHEMA_VERSION, ProjectFile, load_project_with_report
from civilverse_engine.validate import summary

DEMO = Path(__file__).resolve().parents[2] / "samples" / "demo-project.cvp.json"


@pytest.fixture
def raw():
    return json.loads(DEMO.read_text(encoding="utf-8"))


def test_version_is_4(raw):
    assert SCHEMA_VERSION == 8 and raw["schemaVersion"] == 8


def test_v3_file_migrates_keeping_geometry(raw):
    v3 = copy.deepcopy(raw)
    v3["schemaVersion"] = 3
    for m in v3["members"]:
        for k in ("usageOverride", "levelOffsets", "cardinalPoint"):
            m.pop(k, None)
    p, src = load_project_with_report(v3)
    assert src == 3 and p.schemaVersion == 8
    beams = [m for m in p.members if m.type == "beam"]
    assert beams and all(b.cardinalPoint == 10 and b.usageOverride is None for b in beams)
    assert all(b.levelOffsets.start == 0 and b.levelOffsets.end == 0 for b in beams)
    # columns get no beam fields
    assert all(not hasattr(m, "cardinalPoint") for m in p.members if m.type == "column")


@pytest.mark.parametrize("bad", [0, 12, 8.5, "8", True])
def test_cardinal_point_range(raw, bad):
    doc = copy.deepcopy(raw)
    next(m for m in doc["members"] if m["type"] == "beam")["cardinalPoint"] = bad
    with pytest.raises(ValidationError):
        ProjectFile.model_validate(doc)


def test_usage_override_values(raw):
    doc = copy.deepcopy(raw)
    b = next(m for m in doc["members"] if m["type"] == "beam")
    b["usageOverride"] = "secondary"
    ProjectFile.model_validate(doc)
    b["usageOverride"] = "unsupported"  # derived only, never stored
    with pytest.raises(ValidationError):
        ProjectFile.model_validate(doc)


def test_level_offsets_change_physical_volume(raw):
    """Hand check: beam 250 x 500, 4000 mm span, end raised 3000 mm -> L = 5000, V = 0.625 m3 (was 0.5)."""
    doc = copy.deepcopy(raw)
    base = summary(ProjectFile.model_validate(doc))["grossVolume_m3"]
    nodes = {n["id"]: n for n in doc["nodes"]}
    secs = {s["id"]: s for s in doc["sections"]}
    b = next(
        m for m in doc["members"]
        if m["type"] == "beam" and secs[m["sectionId"]]["dims"] == {"b": 250, "h": 500}
        and abs(nodes[m["endNode"]]["x"] - nodes[m["startNode"]]["x"]) == 4000
    )
    b["levelOffsets"] = {"start": 0, "end": 3000}
    after = summary(ProjectFile.model_validate(doc))["grossVolume_m3"]
    assert after - base == pytest.approx(0.625 - 0.5)


# ---------------------------------------------------------------- Independent Review (Codex) fixes
from civilverse_engine.schema import unknown_fields
from civilverse_engine.validate import validate


def _one_beam(raw, a, b, **beam):
    doc = copy.deepcopy(raw)
    doc["nodes"] += [
        {"id": "N-P1", "x": a[0], "y": a[1], "z": a[2], "storyId": None, "grid": {"x": None, "y": None}, "restraintId": None, "metadata": {}},
        {"id": "N-P2", "x": b[0], "y": b[1], "z": b[2], "storyId": None, "grid": {"x": None, "y": None}, "restraintId": None, "metadata": {}},
    ]
    tmpl = next(m for m in doc["members"] if m["type"] == "beam")
    m = dict(tmpl, id="B-PHYS", startNode="N-P1", endNode="N-P2", storyId=None, cardinalPoint=10,
             levelOffsets={"start": 0, "end": 0}, offsets={"start": 0, "end": 0})
    m.update(beam)
    doc["members"].append(m)
    return ProjectFile.model_validate(doc)


def _errors(p):
    return {i.code for i in validate(p) if i.severity == "error"}


def test_c01_physical_line_shorter_than_offsets(raw):
    p = _one_beam(raw, (90000, 0, 0), (90000, 0, 3000), levelOffsets={"start": 0, "end": -2500}, offsets={"start": 1000, "end": 0})
    assert "INVALID_OFFSET" in _errors(p)
    assert summary(p)["quantityStatus"] == "blocked"


def test_c01_physical_line_longer_than_analytical(raw):
    base = summary(ProjectFile.model_validate(raw))["grossVolume_m3"]
    p = _one_beam(raw, (90000, 0, 0), (94000, 0, 0), levelOffsets={"start": 0, "end": 3000}, offsets={"start": 4500, "end": 0})
    assert _errors(p) == set()
    assert summary(p)["grossVolume_m3"] - base == pytest.approx(0.0625)  # 0.25 x 0.5 x (5000 - 4500) mm


def test_c01_collapse_and_overflow(raw):
    assert "ZERO_LENGTH_PHYSICAL" in _errors(_one_beam(raw, (90000, 0, 0), (90000, 0, 3000), levelOffsets={"start": 0, "end": -3000}))
    assert "NON_FINITE_GEOMETRY" in _errors(_one_beam(raw, (90000, 0, 0), (94000, 0, 0), levelOffsets={"start": -1.7e308, "end": 1.7e308}))


def test_m02_cardinal_pending_for_channel(raw):
    doc = copy.deepcopy(raw)
    doc["sections"].append({"id": "SEC-CH", "name": "C 300", "shape": "channel", "dims": {"h": 300, "b": 100, "tw": 6, "tf": 10}, "materialId": doc["materials"][0]["id"], "source": "", "sample": False, "verification": None})
    p = _one_beam(doc, (90000, 0, 0), (94000, 0, 0), sectionId="SEC-CH", cardinalPoint=11)
    assert "CARDINAL_POINT_PENDING" in {i.code for i in validate(p)}


def test_m06_reserved_keys(raw):
    doc = copy.deepcopy(raw)
    doc["constructor"] = "retained"
    doc["__proto__"] = {"polluted": True}
    p, _ = load_project_with_report(doc)
    assert set(unknown_fields(p)) >= {"constructor", "__proto__ (ignored)"}
    dumped = p.model_dump(by_alias=True, mode="json")
    assert dumped["constructor"] == "retained" and "__proto__" not in dumped


def test_m01_safe_integer_bound(raw):
    doc = copy.deepcopy(raw)
    doc["meta"]["projectVersion"] = 2**53
    with pytest.raises(ValidationError):
        ProjectFile.model_validate(doc)
    doc["meta"]["projectVersion"] = 2**53 - 1
    ProjectFile.model_validate(doc)


# ---------------------------------------------------------------- re-review (PR #5)
def test_rr_c01_physical_end_coordinates_overflow(raw):
    """z = 1e308 and level offsets 1e308 at both ends: length 4000 mm is finite, the ends are not."""
    p = _one_beam(raw, (90000, 0, 1e308), (94000, 0, 1e308), levelOffsets={"start": 1e308, "end": 1e308})
    assert "NON_FINITE_GEOMETRY" in _errors(p)
    s = summary(p)
    assert s["quantityStatus"] == "blocked" and s["grossVolume_m3"] is None
