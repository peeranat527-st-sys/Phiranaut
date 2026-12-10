"""Server-side model checks — full port of web/src/core/validation/validate.ts.

Package 01.1 (R03, R07, R08): same issue codes, severities and counts as the
TypeScript validator (checked against samples/validation-contract.json), and no
input that passed the schema can raise an exception here or in summary().
No structural analysis is performed in Package 01.
"""
from __future__ import annotations

import math
from dataclasses import asdict, dataclass, field
from typing import Optional

from .schema import Material, ProjectFile, Section
from .units import UNIT_TABLE

SAMPLE_SOURCE = "SAMPLE DATA — for software testing only, not verified against a design standard"

# required dimensions per shape (mirror of SHAPE_INFO in web/src/core/library/sections.ts)
SHAPE_DIMS: dict[str, tuple[list[str], bool]] = {
    "rect": (["b", "h"], True),
    "circle": (["d"], True),
    "H": (["h", "b", "tw", "tf"], False),
    "I": (["h", "b", "tw", "tf"], False),
    "channel": (["h", "b", "tw", "tf"], False),
    "angle": (["h", "b", "t"], False),
    "RHS": (["h", "b", "t"], False),
    "SHS": (["b", "t"], False),
    "CHS": (["d", "t"], False),
}


@dataclass
class Issue:
    severity: str
    code: str
    message: str
    refs: list[dict[str, str]] = field(default_factory=list)


@dataclass
class SectionStatus:
    status: str  # ok | invalid | pending
    area: Optional[float] = None
    errors: list[str] = field(default_factory=list)


def section_status(s: Section) -> SectionStatus:
    """Mirror of computeSectionProps(): only the area is needed on the server in Package 01."""
    info = SHAPE_DIMS.get(s.shape)
    if info is None:
        return SectionStatus("invalid", errors=[f"unknown shape {s.shape}"])
    keys, supported = info
    errors = [f"{k} must be > 0" for k in keys if not (isinstance(s.dims.get(k), (int, float)) and math.isfinite(s.dims[k]) and s.dims[k] > 0)]
    if errors:
        return SectionStatus("invalid", errors=errors)
    if s.shape == "rect":
        return SectionStatus("ok", area=s.dims["b"] * s.dims["h"])
    if s.shape == "circle":
        return SectionStatus("ok", area=math.pi * s.dims["d"] ** 2 / 4)
    return SectionStatus("pending")


def section_area(s: Section) -> Optional[float]:
    """Area in mm² for supported, valid sections; None otherwise (never raises)."""
    return section_status(s).area


def has_standard_reference(source: str) -> bool:
    s = (source or "").strip()
    return len(s) >= 3 and s != SAMPLE_SOURCE and not s.lower().startswith("sample")


def material_problems(m: Material) -> list[str]:
    out: list[str] = []
    if m.kind == "concrete":
        if m.fc > 0 and (m.fc < 10 or m.fc > 120):
            out.append(f"fc' = {m.fc} MPa outside the usual range 10-120 MPa")
        if m.density > 0 and (m.density < 1500 or m.density > 3000):
            out.append("unusual concrete density (expected 1500-3000 kg/m3)")
    else:
        if m.fu < m.fy:
            out.append("fu must not be less than fy")
        if m.E > 0 and (m.E < 150000 or m.E > 220000):
            out.append("unusual steel E (expected 150,000-220,000 MPa)")
    return out


def validate(p: ProjectFile) -> list[Issue]:
    out: list[Issue] = []

    def push(sev: str, code: str, msg: str, refs: Optional[list[dict[str, str]]] = None) -> None:
        out.append(Issue(sev, code, msg, refs or []))

    # ---- duplicate ids ----
    for kind, ids in (
        ("node", [n.id for n in p.nodes]),
        ("member", [m.id for m in p.members]),
        ("material", [m.id for m in p.materials]),
        ("section", [s.id for s in p.sections]),
        ("story", [s.id for s in p.stories]),
        ("grid", [g.id for g in [*p.grids.x, *p.grids.y]]),
    ):
        seen: set[str] = set()
        for i in ids:
            if i in seen:
                push("error", "DUPLICATE_ID", f"{kind} id {i} duplicated", [{"kind": kind, "id": i}])
            seen.add(i)

    # ---- units / settings ----
    for msg in p.settings.units.problems():
        push("error", "INCONSISTENT_UNITS", msg, [{"kind": "project", "id": "settings"}])
    tol = p.settings.mergeTolerance
    if not tol > 0:
        push("error", "INVALID_TOLERANCE", "merge tolerance must be > 0", [{"kind": "project", "id": "settings"}])

    # ---- stories ----
    st = sorted(p.stories, key=lambda s: s.elevation)
    for a, b in zip(st, st[1:]):
        if b.elevation - a.elevation < tol:
            push("error", "DUPLICATE_STORY_LEVEL", f"story levels {a.name} and {b.name} coincide", [{"kind": "story", "id": b.id}])

    # ---- nodes ----
    stories = {}
    for s in p.stories:
        stories.setdefault(s.id, s)
    grids = {"x": {}, "y": {}}
    for ax in ("x", "y"):
        for g in getattr(p.grids, ax):
            grids[ax].setdefault(g.id, g)
    for n in p.nodes:
        ref = [{"kind": "node", "id": n.id}]
        if n.storyId and n.storyId not in stories:
            push("warning", "INVALID_STORY_REF", f"node {n.id}: story {n.storyId} not found", ref)
        s = stories.get(n.storyId) if n.storyId else None
        if s is not None and abs(s.elevation - n.z) > tol:
            push("warning", "STORY_ELEVATION_MISMATCH", f"node {n.id} is not at the level of story {s.name}", ref)
        for ax in ("x", "y"):
            gid = getattr(n.grid, ax)
            if not gid:
                continue
            g = grids[ax].get(gid)
            if g is None:
                push("warning", "INVALID_GRID_REF", f"node {n.id}: grid {gid} not found", ref)
            elif abs(g.coord - getattr(n, ax)) > tol:
                push("warning", "GRID_POSITION_MISMATCH", f"node {n.id} is not on grid {g.label}", ref)

    # duplicate positions via spatial hash (each coincident pair reported once)
    cell = max(tol, 1e-6)
    buckets: dict[tuple[int, int, int], list] = {}
    for n in p.nodes:
        ci, cj, ck = math.floor(n.x / cell), math.floor(n.y / cell), math.floor(n.z / cell)
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for c in (-1, 0, 1):
                    for q in buckets.get((ci + a, cj + b, ck + c), ()):
                        if math.dist((q.x, q.y, q.z), (n.x, n.y, n.z)) <= tol:
                            push("error", "DUPLICATE_NODE", f"nodes {q.id} and {n.id} coincide", [{"kind": "node", "id": q.id}, {"kind": "node", "id": n.id}])
        buckets.setdefault((ci, cj, ck), []).append(n)

    # ---- materials ----
    for m in p.materials:
        ref = [{"kind": "material", "id": m.id}]
        for msg in material_problems(m):
            push("error", "INVALID_MATERIAL", f"material {m.id}: {msg}", ref)
        if m.sample:
            push("info", "SAMPLE_MATERIAL", f"material {m.id} is sample data, not verified against a standard", ref)
        elif not has_standard_reference(m.source):
            push("warning", "UNVERIFIED_MATERIAL_SOURCE", f"material {m.id} is not marked sample but has no standard reference", ref)

    # ---- sections ----
    mats = {m.id for m in p.materials}
    for s in p.sections:
        ref = [{"kind": "section", "id": s.id}]
        if s.materialId not in mats:
            push("error", "INVALID_MATERIAL_REF", f"section {s.id}: material {s.materialId} not found", ref)
        r = section_status(s)
        if r.status == "invalid":
            push("error", "INVALID_SECTION_DIMENSION", f"section {s.id}: {', '.join(r.errors)}", ref)
        elif r.status == "pending":
            push("warning", "SECTION_PROPS_PENDING", f"section {s.id}: properties pending implementation", ref)

    # ---- members ----
    nodes = {}
    for n in p.nodes:
        nodes.setdefault(n.id, n)
    secs = {}
    for s in p.sections:
        secs.setdefault(s.id, s)
    story_ids = {s.id for s in p.stories}
    degree: dict[str, int] = {}
    for m in p.members:
        for i in (m.startNode, m.endNode):
            degree[i] = degree.get(i, 0) + 1
    pair_seen: dict[str, str] = {}
    for m in p.members:
        ref = [{"kind": "member", "id": m.id}]
        a, b = nodes.get(m.startNode), nodes.get(m.endNode)
        if a is None:
            push("error", "MISSING_NODE_REF", f"{m.id}: start node {m.startNode} not found", ref)
        if b is None:
            push("error", "MISSING_NODE_REF", f"{m.id}: end node {m.endNode} not found", ref)
        if m.sectionId not in secs:
            push("error", "INVALID_SECTION_REF", f"{m.id}: section {m.sectionId} not found", ref)
        if m.materialId not in mats:
            push("error", "INVALID_MATERIAL_REF", f"{m.id}: material {m.materialId} not found", ref)
        sec = secs.get(m.sectionId)
        if sec is not None and sec.materialId != m.materialId:
            push("info", "MATERIAL_DIFFERS_FROM_SECTION", f"{m.id}: material differs from section {sec.name}", ref)
        off_ok = all(math.isfinite(v) and v >= 0 for v in (m.offsets.start, m.offsets.end))
        if not off_ok:
            push("error", "INVALID_OFFSET", f"{m.id}: end offsets must be non-negative numbers", ref)
        srefs = [m.baseStoryId, m.topStoryId] if m.type == "column" else [m.storyId]
        if any(s and s not in story_ids for s in srefs):
            push("warning", "INVALID_STORY_REF", f"{m.id}: story reference not found", ref)
        if a is None or b is None:
            continue
        if m.type == "column":
            mismatch = (a.storyId is not None and m.baseStoryId != a.storyId) or (b.storyId is not None and m.topStoryId != b.storyId)
        else:
            mismatch = a.storyId is not None and a.storyId == b.storyId and m.storyId != a.storyId
        if mismatch:
            push("warning", "MEMBER_STORY_MISMATCH", f"{m.id}: member story references differ from its nodes", ref)
        L = math.dist((a.x, a.y, a.z), (b.x, b.y, b.z))
        if L <= tol:
            push("error", "ZERO_LENGTH_MEMBER", f"{m.id}: zero length", ref)
        elif off_ok and m.offsets.start + m.offsets.end >= L:
            push("error", "INVALID_OFFSET", f"{m.id}: end offsets longer than member", ref)
        if m.type == "column" and L > tol and a.z > b.z + tol:
            push("warning", "COLUMN_REVERSED", f"{m.id}: column start is above its end", ref)
        if L > tol:
            vertical = abs(b.z - a.z) / L >= 0.999999
            if m.type == "column" and not vertical:
                push("warning", "INCLINED_COLUMN", f"{m.id}: inclined column", ref)
            if m.type == "beam" and vertical:
                push("warning", "VERTICAL_BEAM", f"{m.id}: vertical beam", ref)
        sig = "|".join(sorted((m.startNode, m.endNode)))
        prev = pair_seen.get(sig)
        if prev is not None:
            push("error", "DUPLICATE_MEMBER", f"{prev} and {m.id} share the same nodes", [{"kind": "member", "id": prev}, *ref])
        else:
            pair_seen[sig] = m.id
        if degree.get(m.startNode, 0) == 1 and degree.get(m.endNode, 0) == 1:
            push("warning", "DISCONNECTED_MEMBER", f"{m.id}: not connected to other members", ref)

    unused = [n for n in p.nodes if n.id not in degree]
    if unused:
        push("info", "UNUSED_NODES", f"{len(unused)} nodes without members", [{"kind": "node", "id": n.id} for n in unused[:200]])

    # ---- connectivity ----
    if p.members:
        adj: dict[str, list[str]] = {}
        for m in p.members:
            if m.startNode not in nodes or m.endNode not in nodes:
                continue
            adj.setdefault(m.startNode, []).append(m.endNode)
            adj.setdefault(m.endNode, []).append(m.startNode)
        comp: dict[str, int] = {}
        c = 0
        for start in adj:
            if start in comp:
                continue
            stack = [start]
            comp[start] = c
            while stack:
                for nb in adj.get(stack.pop(), []):
                    if nb not in comp:
                        comp[nb] = c
                        stack.append(nb)
            c += 1
        if c > 1:
            sizes = [0] * c
            for v in comp.values():
                sizes[v] += 1
            main = sizes.index(max(sizes))
            stray = [m for m in p.members if m.startNode in comp and comp[m.startNode] != main]
            push("warning", "DISCONNECTED_GROUPS", f"model has {c} disconnected groups ({len(stray)} members outside the main group)", [{"kind": "member", "id": m.id} for m in stray[:200]])

    rank = {"error": 0, "warning": 1, "info": 2}
    return sorted(out, key=lambda i: rank[i.severity])


def summary(p: ProjectFile) -> dict:
    """Counts + gross concrete volume (m³) of members with valid, supported sections. Never raises."""
    nodes = {n.id: n for n in p.nodes}
    secs = {s.id: s for s in p.sections}
    vol = 0.0
    skipped = 0
    for m in p.members:
        a, b, s = nodes.get(m.startNode), nodes.get(m.endNode), secs.get(m.sectionId)
        area = section_area(s) if s is not None else None
        if a is None or b is None or area is None:
            skipped += 1
            continue
        L = math.dist((a.x, a.y, a.z), (b.x, b.y, b.z)) - m.offsets.start - m.offsets.end
        if not (L > 0 and m.offsets.start >= 0 and m.offsets.end >= 0):
            skipped += 1
            continue
        vol += area * L
    return {
        "nodes": len(p.nodes),
        "columns": sum(1 for m in p.members if m.type == "column"),
        "beams": sum(1 for m in p.members if m.type == "beam"),
        "grossVolume_m3": vol / 1e9,
        "membersExcludedFromVolume": skipped,
    }


def issues_as_dicts(issues: list[Issue]) -> list[dict]:
    return [asdict(i) for i in issues]


__all__ = ["Issue", "validate", "summary", "section_status", "section_area", "issues_as_dicts", "UNIT_TABLE"]
