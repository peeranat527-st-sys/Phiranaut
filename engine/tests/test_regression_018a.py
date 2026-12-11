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
    assert SCHEMA_VERSION == 7 and raw["schemaVersion"] == 7
    doc = copy.deepcopy(raw)
    doc["schemaVersion"] = 6
    p, src = load_project_with_report(doc)
    assert src == 6
    doc = copy.deepcopy(raw)
    doc["sections"].append({"id": "SEC-H", "name": "H", "shape": "H", "dims": {"h": 200, "b": 100, "tw": 5.5, "tf": 8}, "materialId": "MAT-S245"})
    beam = next(m for m in doc["members"] if m["type"] == "beam")
    a = next(n for n in doc["nodes"] if n["id"] == beam["startNode"])
    doc["nodes"] += [dict(a, id="N-S1", x=90000.0, y=0.0, storyId=None, grid={"x": None, "y": None}), dict(a, id="N-S2", x=96000.0, y=0.0, storyId=None, grid={"x": None, "y": None})]
    doc["members"].append(dict(beam, id="B-S", startNode="N-S1", endNode="N-S2", sectionId="SEC-H", materialId="MAT-S245", storyId=None))
    p = ProjectFile.model_validate(doc)
    s = summary(p, validate(p))
    assert math.isclose(s["steelWeight_kg"], 2612 * 6000 / 1e9 * 7850, rel_tol=1e-12)
