"""Server-side model checks (subset of web/src/core/validation/validate.ts).

Returns the same issue codes so both sides can be compared in tests.
No structural analysis is performed in Package 01.
"""
from __future__ import annotations

import math
from collections import Counter
from dataclasses import asdict, dataclass, field

import numpy as np

from .schema import ProjectFile


@dataclass
class Issue:
    severity: str
    code: str
    message: str
    refs: list[dict[str, str]] = field(default_factory=list)


def section_area(shape: str, dims: dict[str, float]) -> float | None:
    """Area in mm² for supported solid shapes; None = pending implementation."""
    if shape == "rect":
        return dims["b"] * dims["h"]
    if shape == "circle":
        return math.pi * dims["d"] ** 2 / 4
    return None


def validate(p: ProjectFile) -> list[Issue]:
    out: list[Issue] = []
    tol = p.settings.mergeTolerance

    for kind, ids in (
        ("node", [n.id for n in p.nodes]),
        ("member", [m.id for m in p.members]),
        ("material", [m.id for m in p.materials]),
        ("section", [s.id for s in p.sections]),
        ("story", [s.id for s in p.stories]),
    ):
        for i, c in Counter(ids).items():
            if c > 1:
                out.append(Issue("error", "DUPLICATE_ID", f"{kind} id {i} duplicated", [{"kind": kind, "id": i}]))

    for msg in p.settings.units.problems():
        out.append(Issue("error", "INCONSISTENT_UNITS", msg, [{"kind": "project", "id": "settings"}]))

    # duplicate node positions (vectorised pairwise check; fine for Package 01 model sizes)
    if len(p.nodes) > 1:
        xyz = np.array([[n.x, n.y, n.z] for n in p.nodes])
        d = np.linalg.norm(xyz[:, None, :] - xyz[None, :, :], axis=-1)
        ii, jj = np.where(np.triu(d <= tol, k=1))
        for i, j in zip(ii, jj):
            a, b = p.nodes[i].id, p.nodes[j].id
            out.append(Issue("error", "DUPLICATE_NODE", f"nodes {a} and {b} coincide", [{"kind": "node", "id": a}, {"kind": "node", "id": b}]))

    mats = {m.id for m in p.materials}
    secs = {s.id: s for s in p.sections}
    for s in p.sections:
        if s.materialId not in mats:
            out.append(Issue("error", "INVALID_MATERIAL_REF", f"section {s.id}: material {s.materialId} not found", [{"kind": "section", "id": s.id}]))
        try:
            area = section_area(s.shape, s.dims)
        except KeyError as exc:
            out.append(Issue("error", "INVALID_SECTION_DIMENSION", f"section {s.id}: missing {exc}", [{"kind": "section", "id": s.id}]))
            continue
        if area is None:
            out.append(Issue("warning", "SECTION_PROPS_PENDING", f"section {s.id}: properties pending implementation", [{"kind": "section", "id": s.id}]))
        elif any(v <= 0 for v in s.dims.values()):
            out.append(Issue("error", "INVALID_SECTION_DIMENSION", f"section {s.id}: dimensions must be > 0", [{"kind": "section", "id": s.id}]))

    nodes = {n.id: n for n in p.nodes}
    for m in p.members:
        ref = [{"kind": "member", "id": m.id}]
        a, b = nodes.get(m.startNode), nodes.get(m.endNode)
        if a is None or b is None:
            out.append(Issue("error", "MISSING_NODE_REF", f"{m.id}: node reference not found", ref))
            continue
        if m.sectionId not in secs:
            out.append(Issue("error", "INVALID_SECTION_REF", f"{m.id}: section {m.sectionId} not found", ref))
        if m.materialId not in mats:
            out.append(Issue("error", "INVALID_MATERIAL_REF", f"{m.id}: material {m.materialId} not found", ref))
        if math.dist((a.x, a.y, a.z), (b.x, b.y, b.z)) <= tol:
            out.append(Issue("error", "ZERO_LENGTH_MEMBER", f"{m.id}: zero length", ref))
    return out


def summary(p: ProjectFile) -> dict:
    """Counts + gross concrete volume (m³) of members with supported sections."""
    nodes = {n.id: n for n in p.nodes}
    secs = {s.id: s for s in p.sections}
    vol = 0.0
    for m in p.members:
        a, b, s = nodes.get(m.startNode), nodes.get(m.endNode), secs.get(m.sectionId)
        if not (a and b and s):
            continue
        area = section_area(s.shape, s.dims)
        if area is None:
            continue
        L = math.dist((a.x, a.y, a.z), (b.x, b.y, b.z)) - m.offsets.start - m.offsets.end
        vol += area * L
    return {
        "nodes": len(p.nodes),
        "columns": sum(1 for m in p.members if m.type == "column"),
        "beams": sum(1 for m in p.members if m.type == "beam"),
        "grossVolume_m3": vol / 1e9,
    }


def issues_as_dicts(issues: list[Issue]) -> list[dict]:
    return [asdict(i) for i in issues]
