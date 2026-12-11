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
    assert SCHEMA_VERSION == 4 and raw["schemaVersion"] == 4


def test_v3_file_migrates_keeping_geometry(raw):
    v3 = copy.deepcopy(raw)
    v3["schemaVersion"] = 3
    for m in v3["members"]:
        for k in ("usageOverride", "levelOffsets", "cardinalPoint"):
            m.pop(k, None)
    p, src = load_project_with_report(v3)
    assert src == 3 and p.schemaVersion == 4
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
