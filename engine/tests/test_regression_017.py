"""Package 01.7 — slabs (schema v6): hand checks on the demo and the geometry port.

Demo (grid 12 m x 10 m): slab on ground 12.0 m3; floor 2 (120 - 2.88) x 0.12 = 14.0544 m3;
floor 3 14.4 m3; roof precast 120 m2 with topping 6.0 m3 -> cast concrete 46.4544 m3.
"""
import copy
import json
import math
from pathlib import Path

import pytest

from civilverse_engine.schema import SCHEMA_VERSION, ProjectFile, load_project_with_report
from civilverse_engine.slabs import (
    edge_covered, opening_inside, point_in_polygon, polygon_problem, polygons_overlap, signed_area, triangulate,
)
from civilverse_engine.validate import summary, validate

DEMO = Path(__file__).resolve().parents[2] / "samples" / "demo-project.cvp.json"
L_SHAPE = [(0, 0), (6000, 0), (6000, 3000), (3000, 3000), (3000, 6000), (0, 6000)]


def rect(cx, cy, w, l):
    return [(cx - w / 2, cy - l / 2), (cx + w / 2, cy - l / 2), (cx + w / 2, cy + l / 2), (cx - w / 2, cy + l / 2)]


@pytest.fixture
def raw():
    return json.loads(DEMO.read_text(encoding="utf-8"))


def test_v6_and_migration(raw):
    assert SCHEMA_VERSION == 7 and raw["schemaVersion"] == 7
    doc = copy.deepcopy(raw)
    doc["schemaVersion"] = 5
    del doc["slabs"], doc["view"]["show"]["slabs"]
    doc["slabsNote"] = "kept"
    p, src = load_project_with_report(doc)
    assert src == 5 and p.slabs == [] and p.view.show.slabs is True
    assert p.model_extra["slabsNote"] == "kept"


def test_demo_hand_checks(raw):
    p = ProjectFile.model_validate(raw)
    assert len(p.slabs) == 19
    issues = validate(p)
    assert not [i for i in issues if i.severity == "error"]
    assert not [i for i in issues if "SLAB" in i.code]
    s = summary(p, issues)
    assert math.isclose(s["slabVolume_m3"], 46.4544, rel_tol=1e-12)
    assert math.isclose(s["precastArea_m2"], 120.0, rel_tol=1e-12)
    assert s["slabs"] == 19


def test_geometry_port():
    assert polygon_problem([(0, 0), (1000, 0)], 1) == "few"
    assert polygon_problem([(0, 0), (1000, 0), (2000, 0)], 1) == "zeroArea"
    assert polygon_problem([(0, 0), (3000, 1000), (3000, 0), (0, 2000)], 1) == "selfIntersect"
    assert polygon_problem([(0, 0), (2000, 0), (1000, 0), (1000, 1000)], 1) == "selfIntersect"
    assert polygon_problem(L_SHAPE, 1) is None
    for poly in (L_SHAPE, L_SHAPE[::-1], [(0, 0), (10, 0), (10, 10), (5, 2), (0, 10)]):
        assert math.isclose(sum(abs(signed_area(t)) for t in triangulate(poly)), abs(signed_area(poly)), rel_tol=1e-12)
    assert not polygons_overlap(rect(2000, 2500, 4000, 5000), rect(6000, 2500, 4000, 5000))
    assert not polygons_overlap(L_SHAPE, rect(4500, 4500, 3000, 3000))
    assert polygons_overlap(L_SHAPE, rect(4499, 4499, 3000, 3000))
    assert point_in_polygon((3000, 4500), L_SHAPE) == 0
    assert opening_inside(rect(1500, 1500, 1000, 1000), L_SHAPE)
    assert not opening_inside([(2500, 2500), (5000, 2500), (2500, 5000)], L_SHAPE)
    assert not edge_covered((0, 0), (4000, 0), [((0, 0), (1990, 0)), ((2010, 0), (4000, 0))], 1)


def test_twin_slab_blocks_quantities(raw):
    doc = copy.deepcopy(raw)
    s = copy.deepcopy(next(x for x in doc["slabs"] if x["id"] == "SL-003"))
    s.update(id="SL-900", openings=[])
    doc["slabs"].append(s)
    p = ProjectFile.model_validate(doc)
    assert "SLAB_OVERLAP" in {i.code for i in validate(p)}
    assert summary(p)["slabVolume_m3"] is None


def test_pr10_polygon_within_notch_at_vertex():
    """PR #10 review P2-1: B's edge runs outside the opening across a notch at an opening vertex."""
    from civilverse_engine.slabs import polygon_problem as pp, polygon_within
    O = [(0, 0), (10000, 0), (10000, 2000), (3000, 2000), (2500, 1500), (2000, 2000), (0, 2000)]
    assert not polygon_within(rect(5000, 1500, 8000, 1000), O)
    assert polygon_within(rect(6000, 1000, 4000, 1000), O)
    assert polygon_within(O, O)
    circle = [(5000 * math.cos(2 * math.pi * i / 1001), 5000 * math.sin(2 * math.pi * i / 1001)) for i in range(1001)]
    assert pp(circle, 1) == "tooMany"
