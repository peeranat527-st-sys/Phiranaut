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
