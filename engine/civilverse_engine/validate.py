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
from .timestamp import verification_timestamp_problem
from .units import UNIT_TABLE
from .slabs import (
    SLAB_RULES, bearing_edges, opening_inside, polygon_problem, polygons_overlap, slab_concrete_volume,
    slab_depth, slab_net_area, slabs_overlap, supported_edges,
)

SAMPLE_SOURCE = "SAMPLE DATA — for software testing only, not verified against a design standard"

# required dimensions per shape (mirror of SHAPE_INFO in web/src/core/library/sections.ts)
SHAPE_DIMS: dict[str, tuple[list[str], bool]] = {
    "rect": (["b", "h"], True),
    "circle": (["d"], True),
    "H": (["h", "b", "tw", "tf"], False),
    "I": (["h", "b", "tw", "tf"], False),
    "channel": (["h", "b", "tw", "tf"], False),
    "angle": (["h", "b", "t"], False),
    "lippedChannel": (["h", "b", "c", "t"], False),  # v7
    "RHS": (["h", "b", "t"], False),
    "SHS": (["b", "t"], False),
    "CHS": (["d", "t"], False),
}
STEEL_SHAPES = {"H", "I", "channel", "angle", "lippedChannel", "RHS", "SHS", "CHS"}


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
    # Package 01.2 (M03): same properties as computeSectionProps(); every one must be finite and > 0
    try:
        if s.shape == "rect":
            props = _rect_props(s.dims["b"], s.dims["h"])
        elif s.shape == "circle":
            props = _circle_props(s.dims["d"])
        else:
            props = _steel_props(s.shape, s.dims)  # Package 01.8a
            if isinstance(props, str):
                return SectionStatus("invalid", errors=[props])
    except (OverflowError, ZeroDivisionError):
        props = None
    bad = [k for k, v in (props or {"A": math.inf}).items() if not (math.isfinite(v) and v > 0)]
    if bad:
        return SectionStatus("invalid", errors=[f"section property {', '.join(bad)} out of numeric range"])
    return SectionStatus("ok", area=props["A"])


def _rect_torsion_j(b: float, h: float) -> float:
    a, c = max(b, h), min(b, h)
    r = c / a
    return a * c**3 * (1 / 3 - 0.21 * r * (1 - r**4 / 12))


def _rect_props(b: float, h: float) -> dict[str, float]:
    Iy, Iz = (b * h**3) / 12, (h * b**3) / 12
    return {"A": b * h, "cy": b / 2, "cz": h / 2, "Iy": Iy, "Iz": Iz, "Sy": Iy / (h / 2), "Sz": Iz / (b / 2), "J": _rect_torsion_j(b, h)}


def _circle_props(D: float) -> dict[str, float]:
    I = (math.pi * D**4) / 64
    return {"A": (math.pi * D**2) / 4, "cy": D / 2, "cz": D / 2, "Iy": I, "Iz": I, "Sy": I / (D / 2), "Sz": I / (D / 2), "J": (math.pi * D**4) / 32}


def _plates(ps, w: float, d: float) -> dict[str, float]:
    """Mirror of plates() in sections.ts: area, centroid and centroidal second moments of plates."""
    A = Sy = Sz = 0.0
    for y0, z0, bw, bh in ps:
        a = bw * bh
        A += a
        Sy += a * (y0 + bw / 2)
        Sz += a * (z0 + bh / 2)
    cy, cz = Sy / A, Sz / A
    Iy = Iz = J = 0.0
    for y0, z0, bw, bh in ps:
        a = bw * bh
        dy, dz = y0 + bw / 2 - cy, z0 + bh / 2 - cz
        Iy += (bw * bh**3) / 12 + a * dz * dz
        Iz += (bh * bw**3) / 12 + a * dy * dy
        J += (max(bw, bh) * min(bw, bh) ** 3) / 3
    return {"A": A, "cy": cy, "cz": cz, "Iy": Iy, "Iz": Iz, "Sy": Iy / max(cz, d - cz), "Sz": Iz / max(cy, w - cy), "J": J}


def _steel_props(shape: str, d: dict):
    """Mirror of steelProps() in sections.ts (Package 01.8a). Returns props or an error string."""
    if shape in ("H", "I", "channel"):
        h, b, tw, tf = d["h"], d["b"], d["tw"], d["tf"]
        if not tw < b:
            return "tw must be < b"
        if not 2 * tf < h:
            return "2*tf must be < h"
        hw, yw = h - 2 * tf, (0.0 if shape == "channel" else (b - tw) / 2)
        return _plates([(0, 0, b, tf), (0, h - tf, b, tf), (yw, tf, tw, hw)], b, h)
    if shape == "angle":
        h, b, t = d["h"], d["b"], d["t"]
        if not t < min(b, h):
            return "t must be < b and h"
        return _plates([(0, 0, t, h), (t, 0, b - t, t)], b, h)
    if shape == "lippedChannel":
        h, b, c, t = d["h"], d["b"], d["c"], d["t"]
        if not 2 * t < h:
            return "2*t must be < h"
        if not 2 * t < b:
            return "2*t must be < b"
        if not (c > t and 2 * c < h):
            return "c must be > t and < h/2"
        return _plates([(0, 0, t, h), (t, 0, b - t, t), (t, h - t, b - t, t), (b - t, t, t, c - t), (b - t, h - c, t, c - t)], b, h)
    if shape in ("RHS", "SHS"):
        b = d["b"]
        h = b if shape == "SHS" else d["h"]
        t = d["t"]
        if not 2 * t < min(b, h):
            return "2*t must be < the smaller side"
        bi, hi = b - 2 * t, h - 2 * t
        Iy, Iz = (b * h**3 - bi * hi**3) / 12, (h * b**3 - hi * bi**3) / 12
        J = (2 * t * (b - t) ** 2 * (h - t) ** 2) / (b + h - 2 * t)
        return {"A": b * h - bi * hi, "cy": b / 2, "cz": h / 2, "Iy": Iy, "Iz": Iz, "Sy": Iy / (h / 2), "Sz": Iz / (b / 2), "J": J}
    if shape == "CHS":
        D, t = d["d"], d["t"]
        if not 2 * t < D:
            return "2*t must be < d"
        di = D - 2 * t
        I = (math.pi * (D**4 - di**4)) / 64
        return {"A": (math.pi * (D**2 - di**2)) / 4, "cy": D / 2, "cz": D / 2, "Iy": I, "Iz": I, "Sy": I / (D / 2), "Sz": I / (D / 2), "J": 2 * I}
    return f"unknown shape {shape}"


def section_props(s: Section) -> Optional[dict[str, float]]:
    """All section properties for a valid section (same as computeSectionProps().props), else None."""
    r = section_status(s)
    if r.status != "ok":
        return None
    if s.shape == "rect":
        return _rect_props(s.dims["b"], s.dims["h"])
    if s.shape == "circle":
        return _circle_props(s.dims["d"])
    return _steel_props(s.shape, s.dims)


# Independent review M-01: smallest positive normal double (2^-1022), same as MIN_NORMAL in core/model/mass.ts
MIN_NORMAL = 2.2250738585072014e-308


def steel_mass(volume_mm3: float, density: float) -> float:
    """Steel MASS in kg (not weight). NaN when not representable: overflow / NaN, or a positive
    volume × positive density that underflows to 0 or a subnormal. Same as steelMass() in TS."""
    v = volume_mm3 / UNIT_TABLE["volume"]["m³"]
    m = v * density
    if not math.isfinite(m):
        return math.nan
    if v > 0 and density > 0 and not (m >= MIN_NORMAL):
        return math.nan
    return m


def section_area(s: Section) -> Optional[float]:
    """Area in mm² for supported, valid sections; None otherwise (never raises)."""
    return section_status(s).area


def has_standard_reference(source: str) -> bool:
    s = (source or "").strip()
    return len(s) >= 3 and s != SAMPLE_SOURCE and not s.lower().startswith("sample")


# Package 01.2 (M04): values stored in a verification record (VERIFIED_KEYS in materials.ts)
VERIFIED_KEYS: dict[str, tuple[str, ...]] = {
    "concrete": ("fc", "E", "poisson", "density", "thermal"),
    "rebar": ("grade", "fy", "fu", "E", "density"),
    "steel": ("grade", "fy", "fu", "E", "poisson", "density"),
}


def _parse_iso(s: str) -> bool:
    """Strict verification timestamp contract (review M02-C01) - never datetime.fromisoformat()."""
    return verification_timestamp_problem(s) is None


def _same(a: object, b: object) -> bool:
    # JS === : numbers compare by value (1 === 1.0), strings by content, number never equals string
    if isinstance(a, str) or isinstance(b, str):
        return isinstance(a, str) and isinstance(b, str) and a == b
    return a == b


def verification_problem(m: Material) -> Optional[str]:
    """Mirror of verificationProblem() in web/src/core/library/materials.ts (None = verified)."""
    v = m.verification
    if v is None:
        return "no verification record"
    if not has_standard_reference(v.standard):
        return "no standard document"
    if not v.clause.strip():
        return "no clause"
    if not v.verifiedBy.strip():
        return "no verifier"
    if not _parse_iso(v.verifiedAt):
        return "invalid verification date"
    cur = {k: getattr(m, k) for k in VERIFIED_KEYS[m.kind]}
    for k in {*cur, *v.values}:
        if k not in cur or k not in v.values or not _same(cur[k], v.values[k]):
            return f"current {k} does not match the verified value"
    return None


def section_verification_problem(s: Section) -> Optional[str]:
    """Mirror of sectionVerificationProblem() in web/src/core/library/sections.ts (None = verified)."""
    v = s.verification
    if v is None:
        return "no verification record"
    if s.sample:
        return "section still marked sample"
    if not has_standard_reference(v.standard):
        return "no standard document"
    if not v.clause.strip():
        return "no clause"
    if not v.verifiedBy.strip():
        return "no verifier"
    if not _parse_iso(v.verifiedAt):
        return "invalid verification date"
    snap = v.snapshot
    if snap.shape != s.shape or snap.materialId != s.materialId or set(snap.dims) != set(s.dims) or any(not _same(snap.dims[k], s.dims[k]) for k in s.dims):
        return "current shape, dimensions or material differ from the verified snapshot"
    return None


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
        ("footing", [f.id for f in p.footings]),
        ("pile", [q.id for q in p.piles]),
        ("slab", [s.id for s in p.slabs]),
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

    # ---- grid story ranges (v9, Package 01.10; same rules as web/src/core/model/grid.ts) ----
    def range_limits(g):
        r = g.storyRange
        if r is None:
            return None
        a, b = stories.get(r.from_), stories.get(r.to)
        if a is None or b is None:
            return None  # INVALID_GRID_STORY_RANGE: treated as every story
        return (min(a.elevation, b.elevation), max(a.elevation, b.elevation))

    for g in [*p.grids.x, *p.grids.y]:
        r = g.storyRange
        if r is not None and (r.from_ not in stories or r.to not in stories):
            push("warning", "INVALID_GRID_STORY_RANGE", f"grid {g.label}: story range refers to a missing story ({r.from_}-{r.to})", [{"kind": "grid", "id": g.id}])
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
            elif s is not None:
                lim = range_limits(g)
                if lim is not None and not (lim[0] - tol <= s.elevation <= lim[1] + tol):
                    push("warning", "GRID_REF_OUTSIDE_STORY_RANGE", f"node {n.id} references grid {g.label}, which does not apply to story {s.name}",
                         [*ref, {"kind": "grid", "id": g.id}])

    # duplicate positions via spatial hash (each coincident pair reported once)
    cell = max(tol, 1e-6)
    buckets: dict[tuple[int, int, int], list] = {}
    for n in p.nodes:
        ci, cj, ck = _cell(n.x / cell), _cell(n.y / cell), _cell(n.z / cell)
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
        else:
            why = verification_problem(m)
            if why:
                push("error", "UNVERIFIED_MATERIAL", f"material {m.id} is not marked sample but has no valid verification record: {why}", ref)

    # ---- sections ----
    mats = {m.id for m in p.materials}
    mat_kind = {m.id: m.kind for m in p.materials}  # last one wins, like indexById (Map) in TS
    for s in p.sections:
        ref = [{"kind": "section", "id": s.id}]
        if s.materialId not in mats:
            push("error", "INVALID_MATERIAL_REF", f"section {s.id}: material {s.materialId} not found", ref)
        r = section_status(s)
        if r.status == "invalid":
            push("error", "INVALID_SECTION_DIMENSION", f"section {s.id}: {', '.join(r.errors)}", ref)
        elif r.status == "pending":
            push("warning", "SECTION_PROPS_PENDING", f"section {s.id}: properties pending implementation", ref)
        mk = mat_kind.get(s.materialId)
        if s.shape in STEEL_SHAPES and mk is not None and mk != "steel":
            push("warning", "SECTION_MATERIAL_MISMATCH", f"section {s.id}: steel shape {s.shape} with {mk} material", ref)
        # schema v8 (review M-06)
        if s.verification is not None:
            why = section_verification_problem(s)
            if why:
                push("warning", "SECTION_VERIFICATION_STALE", f"section {s.id}: verification not valid: {why}", ref)
    sample_secs = [s for s in p.sections if s.sample]
    if sample_secs:
        push("info", "SAMPLE_SECTION", f"{len(sample_secs)} sections are sample data, not verified against a standard", [{"kind": "section", "id": s.id} for s in sample_secs[:200]])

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
    mat_by_id = {mt.id: mt for mt in p.materials}  # last one wins, like indexById in TS
    steel_total = 0.0  # kg, review M-01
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
        # Package 01.9: end releases are referenced by roof-framing webs, purlins, braces and posts
        if m.releaseId is not None and not any(r.id == m.releaseId for r in p.future.endReleases):
            push("error", "INVALID_RELEASE_REF", f"{m.id}: end release {m.releaseId} not found", ref)
        sec = secs.get(m.sectionId)
        if sec is not None and sec.materialId != m.materialId:
            push("info", "MATERIAL_DIFFERS_FROM_SECTION", f"{m.id}: material differs from section {sec.name}", ref)
        if m.type == "beam" and m.cardinalPoint == 11 and sec is not None and sec.shape in ("channel", "angle", "lippedChannel"):
            # review M02: centroid / shear centre of channel and angle not computed yet
            push("warning", "CARDINAL_POINT_PENDING", f"{m.id}: cardinal point {m.cardinalPoint} pending for {sec.shape} section", ref)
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
        L = _length(a, b)
        # Package 01.5 review C01: analytical AND physical line; end offsets on the physical line
        Lp = _physical_length(m, a, b)
        if not math.isfinite(L) or not math.isfinite(m.rotation):
            push("error", "NON_FINITE_GEOMETRY", f"{m.id}: length or local axes out of numeric range", ref)
        elif L <= tol:
            push("error", "ZERO_LENGTH_MEMBER", f"{m.id}: zero length", ref)
        elif not math.isfinite(Lp) or not _physical_ends_finite(m, a, b):
            push("error", "NON_FINITE_GEOMETRY", f"{m.id}: physical length or end coordinates (after level offsets) out of numeric range", ref)
        elif Lp <= tol:
            push("error", "ZERO_LENGTH_PHYSICAL", f"{m.id}: level offsets collapse the physical member", ref)
        elif off_ok and m.offsets.start + m.offsets.end >= Lp:
            push("error", "INVALID_OFFSET", f"{m.id}: end offsets longer than member", ref)
        if m.type == "column" and math.isfinite(L) and L > tol and a.z > b.z + tol:
            push("warning", "COLUMN_REVERSED", f"{m.id}: column start is above its end", ref)
        if math.isfinite(L) and L > tol:
            vertical = abs(b.z - a.z) / L >= 0.999999
            if m.type == "column" and not vertical:
                push("warning", "INCLINED_COLUMN", f"{m.id}: inclined column", ref)
            # a vertical web of a truss is framing, not a mis-drawn beam (Package 01.9)
            if m.type == "beam" and vertical and not isinstance(m.metadata.get("trussRole"), str):
                push("warning", "VERTICAL_BEAM", f"{m.id}: vertical beam", ref)
        # review M-01: steel mass must be a representable number (steelMass in TS)
        mat = mat_by_id.get(m.materialId)
        area = section_area(sec) if sec is not None else None
        if mat is not None and mat.kind == "steel" and area is not None and off_ok and _physical_ends_finite(m, a, b):
            Lc = Lp - m.offsets.start - m.offsets.end
            v = area * Lc
            if math.isfinite(v) and Lc > 0:
                ms = steel_mass(v, mat.density)
                if math.isnan(ms):
                    push("error", "STEEL_MASS_OUT_OF_RANGE", f"{m.id}: steel mass (volume x density {mat.density} kg/m3) out of numeric range", ref)
                else:
                    steel_total += ms
        sig = "|".join(sorted((m.startNode, m.endNode)))
        prev = pair_seen.get(sig)
        if prev is not None:
            push("error", "DUPLICATE_MEMBER", f"{prev} and {m.id} share the same nodes", [{"kind": "member", "id": prev}, *ref])
        else:
            pair_seen[sig] = m.id
        if degree.get(m.startNode, 0) == 1 and degree.get(m.endNode, 0) == 1:
            push("warning", "DISCONNECTED_MEMBER", f"{m.id}: not connected to other members", ref)

    if not math.isfinite(steel_total):
        push("error", "STEEL_MASS_TOTAL_OUT_OF_RANGE", "total steel mass out of numeric range", [])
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

    # ---- foundations (schema v5, Package 01.6) — same rules as validateFoundations() in TS ----
    _validate_foundations(p, push)
    # ---- slabs (schema v6, Package 01.7) — same rules as validateSlabs() in TS ----
    _validate_slabs(p, push)

    rank = {"error": 0, "warning": 1, "info": 2}
    return sorted(out, key=lambda i: rank[i.severity])


# SAMPLE practice values — mirror of FOUNDATION_RULES in web/src/core/model/foundations.ts
# numerical slack for foundation geometry, mm — same value as GEOM_EPS_MM in foundations.ts (re-review N01)
GEOM_EPS_MM = 1e-6
FOUNDATION_RULES = {"minSpacingFactor": 3, "minEdgeFactor": 1, "asBuiltTolerance": 75.0}


def _pile_plan(q):
    return (q.asBuilt.x, q.asBuilt.y) if q.asBuilt is not None else (q.design.x, q.design.y)


def _footing_local(f, x: float, y: float) -> tuple[float, float]:
    dx, dy = x - f.center.x, y - f.center.y
    c, s = math.cos(-f.rotation), math.sin(-f.rotation)
    return dx * c - dy * s, dx * s + dy * c


def footing_eccentricity(p: ProjectFile, f) -> Optional[dict]:
    """Geometry only: pile-group centroid minus the column point (footingEccentricity in TS)."""
    col = next((n for n in p.nodes if n.id == f.columnNodeId), None) if f.columnNodeId else None
    rx, ry = (col.x, col.y) if col is not None else (f.center.x, f.center.y)
    ps = [q for q in p.piles if q.footingId == f.id]
    if not ps:
        return None

    def ecc(pts):
        cx, cy = sum(x for x, _ in pts) / len(pts), sum(y for _, y in pts) / len(pts)
        return {"ex": cx - rx, "ey": cy - ry, "e": math.hypot(cx - rx, cy - ry)}

    surveyed = sum(1 for q in ps if q.asBuilt is not None)
    return {"design": ecc([(q.design.x, q.design.y) for q in ps]), "asBuilt": ecc([_pile_plan(q) for q in ps]) if surveyed else None, "surveyed": surveyed}


def _edge_distance(f, x: float, y: float) -> float:
    lx, ly = _footing_local(f, x, y)
    return min(f.size.B / 2 - abs(lx), f.size.L / 2 - abs(ly))


def _piles_overlap(f, a, b) -> bool:
    """Real section shapes in the footing's local axes (pilesOverlap in TS). Touching is not overlap."""
    (ax, ay), (bx, by) = _pile_plan(a), _pile_plan(b)
    r = -(f.rotation if f is not None else 0.0)
    c, s = math.cos(r), math.sin(r)
    gx, gy = bx - ax, by - ay
    dx, dy = gx * c - gy * s, gx * s + gy * c
    if a.type == "bored" and b.type == "bored":
        return math.hypot(dx, dy) < (a.size + b.size) / 2 - GEOM_EPS_MM
    if a.type == "drivenSquare" and b.type == "drivenSquare":
        h = (a.size + b.size) / 2 - GEOM_EPS_MM
        return abs(dx) < h and abs(dy) < h
    sq, ci, sx, sy = (a, b, dx, dy) if a.type == "drivenSquare" else (b, a, -dx, -dy)
    h = sq.size / 2
    ex, ey = max(abs(sx) - h, 0.0), max(abs(sy) - h, 0.0)
    return math.hypot(ex, ey) < ci.size / 2 - GEOM_EPS_MM


def _validate_slabs(p: ProjectFile, push) -> None:
    tol = p.settings.mergeTolerance
    mats = {m.id for m in p.materials}
    stories = {s.id: s for s in p.stories}
    lowest = min(p.stories, key=lambda s: s.elevation).id if p.stories else None
    seen: set[str] = set()
    for s in p.slabs:
        for o in s.openings:
            if o.id in seen:
                push("error", "DUPLICATE_ID", f"opening id {o.id} duplicated (slab {s.id})", [{"kind": "slab", "id": s.id}])
            seen.add(o.id)
    valid = []
    for s in p.slabs:
        ref = [{"kind": "slab", "id": s.id}]
        if s.materialId not in mats:
            push("error", "INVALID_MATERIAL_REF", f"slab {s.id}: material {s.materialId} not found", ref)
        st = stories.get(s.storyId)
        if st is None:
            push("error", "SLAB_STORY_MISSING", f"slab {s.id}: story {s.storyId} not found", ref)
        elif not math.isfinite(st.elevation + s.levelOffset - slab_depth(s)):
            push("error", "NON_FINITE_GEOMETRY", f"slab {s.id}: level out of numeric range", ref)
        pr = polygon_problem(s.boundary, tol)
        if pr:
            push("error", "SLAB_INVALID_BOUNDARY", f"slab {s.id}: boundary {pr}", ref)
            continue
        openings_ok = True
        for o in s.openings:
            po = polygon_problem(o.boundary, tol)
            if po:
                push("error", "OPENING_INVALID_BOUNDARY", f"slab {s.id}: opening {o.id} {po}", ref)
                openings_ok = False
                continue
            if not opening_inside(o.boundary, s.boundary):
                push("error", "OPENING_OUTSIDE_SLAB", f"slab {s.id}: opening {o.id} not inside the slab", ref)
                openings_ok = False
        good = [o for o in s.openings if polygon_problem(o.boundary, tol) is None]
        for i in range(len(good)):
            for j in range(i + 1, len(good)):
                if polygons_overlap(good[i].boundary, good[j].boundary):
                    push("error", "OPENING_OVERLAP", f"slab {s.id}: openings {good[i].id} and {good[j].id} overlap", ref)
                    openings_ok = False
        if s.kind != "precast" and s.topping > 0:
            push("warning", "SLAB_TOPPING_IGNORED", f"slab {s.id}: topping only applies to precast slabs", ref)
        if s.thickness < SLAB_RULES["minThickness"][s.kind]:
            push("warning", "SLAB_THIN", f"slab {s.id}: thickness below the sample minimum", ref)
        if s.kind == "precast" and s.topping < SLAB_RULES["minTopping"]:
            push("warning", "SLAB_THIN", f"slab {s.id}: topping below the sample minimum", ref)
        if st is not None and s.kind == "onGround" and s.storyId != lowest:
            push("warning", "SLAB_ON_GROUND_ABOVE_BASE", f"slab {s.id}: slab on ground above the lowest story", ref)
        if st is not None and s.kind == "castInPlace":
            n = sum(1 for x in supported_edges(p, s.storyId, s.boundary) if not x)
            if n:
                push("warning", "SLAB_EDGE_UNSUPPORTED", f"slab {s.id}: {n} edge(s) without a beam", ref)
        if st is not None and s.kind == "precast":
            sup, bear = supported_edges(p, s.storyId, s.boundary), bearing_edges(s)
            n = sum(1 for b, u in zip(bear, sup) if b and u)
            if n < 2:
                push("warning", "SLAB_PRECAST_BEARING", f"slab {s.id}: precast planks bear on {n} edge(s)", ref)
        if st is not None and openings_ok:
            valid.append(s)
    for i in range(len(valid)):
        for j in range(i + 1, len(valid)):
            a, b = valid[i], valid[j]
            if a.storyId != b.storyId:
                continue
            e = stories[a.storyId].elevation
            ta, tb = e + a.levelOffset, e + b.levelOffset
            if not (min(ta, tb) - max(ta - slab_depth(a), tb - slab_depth(b)) > GEOM_EPS_MM):
                continue
            if slabs_overlap(a, b):
                push("error", "SLAB_OVERLAP", f"slabs {a.id} and {b.id} overlap", [{"kind": "slab", "id": a.id}, {"kind": "slab", "id": b.id}])


def _validate_foundations(p: ProjectFile, push) -> None:
    R, tol = FOUNDATION_RULES, p.settings.mergeTolerance
    mats = {m.id for m in p.materials}
    nodes = {n.id: n for n in p.nodes}
    footings = {f.id: f for f in p.footings}
    by_footing: dict[str, list] = {}
    for q in p.piles:
        if q.footingId:
            by_footing.setdefault(q.footingId, []).append(q)
    for f in p.footings:
        ref = [{"kind": "footing", "id": f.id}]
        if f.materialId not in mats:
            push("error", "INVALID_MATERIAL_REF", f"footing {f.id}: material {f.materialId} not found", ref)
        col = nodes.get(f.columnNodeId) if f.columnNodeId else None
        if f.columnNodeId and col is None:
            push("error", "MISSING_NODE_REF", f"footing {f.id}: column node {f.columnNodeId} not found", ref)
        if col is not None and _edge_distance(f, col.x, col.y) < -GEOM_EPS_MM:
            push("error", "FOOTING_COLUMN_OUTSIDE", f"footing {f.id}: column base {col.id} outside the footing", ref)
        if col is not None and abs(col.z - f.topZ) > tol:
            push("warning", "FOOTING_TOP_MISMATCH", f"footing {f.id}: top level differs from the column base", ref)
        ps = by_footing.get(f.id, [])
        if f.kind == "pileCap" and not ps:
            push("warning", "PILECAP_WITHOUT_PILES", f"footing {f.id}: pile cap without piles", ref)
        if f.kind == "pileCap":
            e = footing_eccentricity(p, f)
            if e and e["asBuilt"] and e["asBuilt"]["e"] > R["asBuiltTolerance"]:
                push("warning", "FOOTING_ECCENTRICITY", f"footing {f.id}: as-built pile group eccentricity {e['asBuilt']['e']:.1f} mm (sample limit)", ref)
    for q in p.piles:
        ref = [{"kind": "pile", "id": q.id}]
        if q.materialId not in mats:
            push("error", "INVALID_MATERIAL_REF", f"pile {q.id}: material {q.materialId} not found", ref)
        f = footings.get(q.footingId) if q.footingId else None
        if q.footingId and f is None:
            push("error", "PILE_FOOTING_MISSING", f"pile {q.id}: footing {q.footingId} not found", ref)
            continue
        if f is None:
            continue
        if f.kind == "spread":
            push("error", "PILE_IN_SPREAD_FOOTING", f"pile {q.id}: in spread footing {f.id}", ref)
        under = f.topZ - f.size.H
        if q.headZ > f.topZ + tol:
            push("error", "PILE_HEAD_LEVEL", f"pile {q.id}: head above the top of footing {f.id}", ref)
        elif q.headZ < under - tol:
            push("error", "PILE_HEAD_LEVEL", f"pile {q.id}: head below the underside of footing {f.id}", ref)

        def inside(x, y):
            lx, ly = _footing_local(f, x, y)
            return min(f.size.B / 2 - abs(lx), f.size.L / 2 - abs(ly))

        d_in = inside(q.design.x, q.design.y)
        if d_in < 0:
            push("error", "PILE_OUTSIDE_FOOTING", f"pile {q.id}: design position outside footing {f.id}", ref)
        elif d_in < R["minEdgeFactor"] * q.size - GEOM_EPS_MM:
            push("warning", "PILE_EDGE_DISTANCE", f"pile {q.id}: edge distance {d_in:.0f} mm (sample limit)", ref)
        if q.asBuilt is not None:
            if inside(q.asBuilt.x, q.asBuilt.y) < 0:
                push("warning", "PILE_AS_BUILT_OUTSIDE_FOOTING", f"pile {q.id}: as-built position outside footing {f.id}", ref)
            d = math.hypot(q.asBuilt.x - q.design.x, q.asBuilt.y - q.design.y)
            if d > R["asBuiltTolerance"]:
                push("warning", "PILE_AS_BUILT_DEVIATION", f"pile {q.id}: as-built deviation {d:.1f} mm (sample limit)", ref)
    for ps in by_footing.values():
        for i in range(len(ps)):
            for j in range(i + 1, len(ps)):
                (ax, ay), (bx, by) = _pile_plan(ps[i]), _pile_plan(ps[j])
                d = math.hypot(ax - bx, ay - by)
                refs = [{"kind": "pile", "id": ps[i].id}, {"kind": "pile", "id": ps[j].id}]
                if _piles_overlap(footings.get(ps[i].footingId), ps[i], ps[j]):
                    push("error", "PILE_OVERLAP", f"piles {ps[i].id} and {ps[j].id} overlap", refs)
                elif d < R["minSpacingFactor"] * max(ps[i].size, ps[j].size) - GEOM_EPS_MM:
                    push("warning", "PILE_SPACING", f"piles {ps[i].id} and {ps[j].id} closer than the sample minimum spacing", refs)


def _cell(v: float):
    # Math.floor in TS keeps ±Infinity; math.floor would raise
    return math.floor(v) if math.isfinite(v) else v


def _length(a, b) -> float:
    """Same as Math.hypot in TS: inf (not an exception) when the distance overflows."""
    try:
        return math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
    except OverflowError:
        return math.inf


def _physical_length(m, a, b) -> float:
    """Schema v4: a beam's physical ends move by its level offsets. Same formula and order as
    physicalLength() in web/src/core/model/physical.ts: dz = (zb - za) + (end - start)."""
    try:
        dz = (b.z - a.z) + ((m.levelOffsets.end - m.levelOffsets.start) if m.type == "beam" else 0.0)
        return math.hypot(b.x - a.x, b.y - a.y, dz)
    except OverflowError:
        return math.inf


def _physical_ends_finite(m, a, b) -> bool:
    """re-review C01: z + level offset of both physical ends must be numbers (physicalEndsFinite in TS)."""
    ls, le = (m.levelOffsets.start, m.levelOffsets.end) if m.type == "beam" else (0.0, 0.0)
    try:
        return all(math.isfinite(v) for v in (a.x, a.y, b.x, b.y, a.z + ls, b.z + le))
    except OverflowError:
        return False


def summary(p: ProjectFile, issues: Optional[list[Issue]] = None) -> dict:
    """Counts + model quantity. Never raises.

    Package 01.2 (M01), same rule as projectQuantities() in web/src/core/model/quantities.ts:
      quantityStatus 'blocked'     — the model has validation errors: grossVolume_m3 is None;
      quantityStatus 'provisional' — no errors: gross volume of members with valid, supported
                                     sections, computed from the model as drawn, NOT verified.
    """
    if issues is None:
        issues = validate(p)
    errors = sum(1 for i in issues if i.severity == "error")
    nodes = {n.id: n for n in p.nodes}
    secs = {s.id: s for s in p.sections}
    mats = {mt.id: mt for mt in p.materials}  # last one wins, like indexById in TS
    vol = 0.0
    steel_w = 0.0
    skipped = 0
    for m in p.members:
        a, b, s = nodes.get(m.startNode), nodes.get(m.endNode), secs.get(m.sectionId)
        area = section_area(s) if s is not None else None
        if a is None or b is None or area is None:
            skipped += 1
            continue
        L = _physical_length(m, a, b) - m.offsets.start - m.offsets.end
        v = area * L if math.isfinite(L) else math.inf
        if not (math.isfinite(v) and L > 0 and m.offsets.start >= 0 and m.offsets.end >= 0 and _physical_ends_finite(m, a, b)):
            skipped += 1
            continue
        mat = mats.get(m.materialId)
        if mat is None or mat.kind == "rebar":
            skipped += 1
            continue
        # Package 01.8a: steel members by weight (kg), concrete members by volume
        if mat.kind == "steel":
            steel_w += steel_mass(v, mat.density)  # kg (mass), review M-01
        else:
            vol += v
    # Package 01.6: foundation volumes, same rule as projectQuantities() in TS (withheld when blocked)
    f_vol = sum(f.size.B * f.size.L * f.size.H for f in p.footings)
    p_vol = sum((math.pi * q.size**2 / 4 if q.type == "bored" else q.size**2) * q.length for q in p.piles)
    # Package 01.7: slabs — cast concrete (precast: topping only) and precast plank area
    s_vol = sum(slab_concrete_volume(s) for s in p.slabs)
    s_area = sum(slab_net_area(s) for s in p.slabs if s.kind == "precast")
    blocked = errors > 0 or not math.isfinite(vol) or not math.isfinite(steel_w) or not math.isfinite(f_vol + p_vol) or not math.isfinite(s_vol + s_area)
    m3 = UNIT_TABLE["volume"]["m³"]
    return {
        "steelWeight_kg": None if blocked else steel_w,
        "slabs": len(p.slabs),
        "slabVolume_m3": None if blocked else s_vol / m3,
        "precastArea_m2": None if blocked else s_area / UNIT_TABLE["area"]["m²"],
        "footings": len(p.footings),
        "piles": len(p.piles),
        "footingVolume_m3": None if blocked else f_vol / m3,
        "pileVolume_m3": None if blocked else p_vol / m3,
        "nodes": len(p.nodes),
        "columns": sum(1 for m in p.members if m.type == "column"),
        "beams": sum(1 for m in p.members if m.type == "beam"),
        "quantityStatus": "blocked" if blocked else "provisional",
        "errorCount": errors,
        "grossVolume_m3": None if blocked else vol / UNIT_TABLE["volume"]["m³"],  # review m06: factor from units.py
        "membersExcludedFromVolume": skipped,
        "note": "model has validation errors: quantities withheld" if blocked else "model quantity, not verified (not a BOQ)",
    }


def issues_as_dicts(issues: list[Issue]) -> list[dict]:
    return [asdict(i) for i in issues]


__all__ = ["Issue", "validate", "summary", "section_status", "section_area", "issues_as_dicts", "UNIT_TABLE"]
