"""Package 01.6 — foundations (schema v5): hand checks on the demo (12 four-pile caps, 48 piles)."""
import copy
import json
import math
from pathlib import Path

import pytest

from civilverse_engine.schema import SCHEMA_VERSION, ProjectFile, load_project_with_report
from civilverse_engine.validate import footing_eccentricity, summary, validate

DEMO = Path(__file__).resolve().parents[2] / "samples" / "demo-project.cvp.json"


@pytest.fixture
def raw():
    return json.loads(DEMO.read_text(encoding="utf-8"))


def test_v5(raw):
    assert SCHEMA_VERSION == 5 and raw["schemaVersion"] == 5


def test_v4_migrates_with_empty_foundations(raw):
    doc = copy.deepcopy(raw)
    doc["schemaVersion"] = 4
    del doc["footings"], doc["piles"]
    p, src = load_project_with_report(doc)
    assert src == 4 and p.footings == [] and p.piles == []


def test_demo_foundation_quantities(raw):
    """cap 1.1 x 1.1 x 0.6 = 0.726 m3 x 12 = 8.712; pile 0.22^2 x 12 = 0.5808 m3 x 48 = 27.8784"""
    s = summary(ProjectFile.model_validate(raw))
    assert s["footings"] == 12 and s["piles"] == 48
    assert s["footingVolume_m3"] == pytest.approx(8.712, rel=1e-12)
    assert s["pileVolume_m3"] == pytest.approx(27.8784, rel=1e-12)


def test_demo_as_built_eccentricity(raw):
    """offsets (+60, -40) and (+120, 0) on 2 of 4 piles: ex 45, ey -10, e 46.10 mm"""
    p = ProjectFile.model_validate(raw)
    e = footing_eccentricity(p, p.footings[0])
    assert e["design"]["e"] == pytest.approx(0, abs=1e-9)
    assert e["asBuilt"]["ex"] == pytest.approx(45) and e["asBuilt"]["ey"] == pytest.approx(-10)
    assert e["asBuilt"]["e"] == pytest.approx(math.hypot(45, 10))
    codes = {i.code for i in validate(p)}
    assert "PILE_AS_BUILT_DEVIATION" in codes and "FOOTING_ECCENTRICITY" not in codes


def test_bored_pile_volume(raw):
    doc = copy.deepcopy(raw)
    for q in doc["piles"]:
        q["type"] = "bored"
    s = summary(ProjectFile.model_validate(doc))
    assert s["pileVolume_m3"] == pytest.approx(48 * math.pi * 0.11**2 * 12, rel=1e-12)


# ---------------------------------------------------------------- Codex review of PR #7
def _codes(doc):
    return {i.code for i in validate(ProjectFile.model_validate(doc))}


def test_square_piles_overlap_by_shape(raw):
    """220 mm squares 200/200 apart overlap 20 x 20 mm; 220 apart only touch."""
    doc = copy.deepcopy(raw)
    a, b = [q for q in doc["piles"] if q["footingId"] == doc["footings"][1]["id"]][:2]
    b["design"] = {"x": a["design"]["x"] + 200, "y": a["design"]["y"] + 200}
    assert "PILE_OVERLAP" in _codes(doc)
    assert summary(ProjectFile.model_validate(doc))["quantityStatus"] == "blocked"
    b["design"] = {"x": a["design"]["x"] + 220, "y": a["design"]["y"]}
    assert "PILE_OVERLAP" not in _codes(doc)


def test_column_base_outside_footing(raw):
    doc = copy.deepcopy(raw)
    f = doc["footings"][1]
    f["center"]["x"] += 10000
    for q in doc["piles"]:
        if q["footingId"] == f["id"]:
            q["design"]["x"] += 10000
    assert "FOOTING_COLUMN_OUTSIDE" in _codes(doc)


def test_rotated_spread_footing_column_outside(raw):
    doc = copy.deepcopy(raw)
    f = doc["footings"][1]
    doc["piles"] = [q for q in doc["piles"] if q["footingId"] != f["id"]]
    f.update(kind="spread", size={"B": 1500, "L": 1000, "H": 400})
    f["center"]["x"] += 600
    assert "FOOTING_COLUMN_OUTSIDE" not in _codes(doc)
    f["rotation"] = math.pi / 2
    assert "FOOTING_COLUMN_OUTSIDE" in _codes(doc)


def _rot40_pair(raw, d):
    """Two 220 mm squares d apart along the x axis of a cap rotated 40° (re-review N01)."""
    from civilverse_engine.validate import GEOM_EPS_MM  # noqa: F401  (shared slack, same as TS)
    doc = copy.deepcopy(raw)
    f = doc["footings"][1]
    r = math.radians(40)
    f["rotation"] = r
    ps = [q for q in doc["piles"] if q["footingId"] == f["id"]]
    cx, cy = f["center"]["x"], f["center"]["y"]
    for q, (lx, ly) in zip(ps, [(-330, -330), (330, -330), (-330, 330), (330, 330)]):
        q["design"] = {"x": cx + lx * math.cos(r) - ly * math.sin(r), "y": cy + lx * math.sin(r) + ly * math.cos(r)}
    a, b = ps[0], ps[1]
    b["design"] = {"x": a["design"]["x"] + d * math.cos(r), "y": a["design"]["y"] + d * math.sin(r)}
    return doc


def test_geom_eps_matches_ts():
    from civilverse_engine.validate import GEOM_EPS_MM
    assert GEOM_EPS_MM == 1e-6


def test_touching_squares_on_cap_rotated_40_deg(raw):
    doc = _rot40_pair(raw, 220.0)
    issues = validate(ProjectFile.model_validate(doc))
    assert "PILE_OVERLAP" not in {i.code for i in issues}
    assert not [i for i in issues if i.severity == "error"]
    assert summary(ProjectFile.model_validate(doc))["quantityStatus"] == "provisional"


def test_real_overlap_near_edge_on_cap_rotated_40_deg(raw):
    doc = _rot40_pair(raw, 220.0 - 1e-3)
    assert "PILE_OVERLAP" in _codes(doc)
    assert summary(ProjectFile.model_validate(doc))["quantityStatus"] == "blocked"
