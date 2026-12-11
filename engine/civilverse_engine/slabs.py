"""Slab geometry (Package 01.7, schema v6) — port of web/src/core/model/slabs.ts.

Same functions, same order of operations and the same tolerances, so the TS and Python
validators give the same issue codes (checked by samples/validation-contract.json).
"""
from __future__ import annotations

import math
from typing import Optional, Sequence

GEOM_EPS_MM = 1e-6  # same value as GEOM_EPS_MM in foundations.ts / validate.py

SLAB_RULES = {
    "sample": True,
    "minThickness": {"onGround": 100.0, "castInPlace": 100.0, "precast": 50.0},
    "minTopping": 50.0,
    "bearingCos": 0.1,
}

MAX_POLYGON_POINTS = 1000
POLYGON_PROBLEMS = ("few", "tooMany", "nonFinite", "duplicate", "zeroArea", "selfIntersect")

Pt = tuple[float, float]


def _xy(p) -> Pt:
    return (p.x, p.y) if hasattr(p, "x") else (p[0], p[1])


def _orient(a: Pt, b: Pt, c: Pt) -> float:
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def signed_area(pts: Sequence[Pt]) -> float:
    a = 0.0
    n = len(pts)
    for i in range(n):
        p, q = pts[i], pts[(i + 1) % n]
        a += p[0] * q[1] - q[0] * p[1]
    return a / 2


def segment_distance(p: Pt, a: Pt, b: Pt) -> float:
    dx, dy = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dy * dy
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) if L2 > 0 else 0.0
    return math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))


def _proper_cross(a: Pt, b: Pt, c: Pt, d: Pt) -> bool:
    o1, o2, o3, o4 = _orient(a, b, c), _orient(a, b, d), _orient(c, d, a), _orient(c, d, b)
    return ((o1 > 0 and o2 < 0) or (o1 < 0 and o2 > 0)) and ((o3 > 0 and o4 < 0) or (o3 < 0 and o4 > 0))


def segments_meet(a: Pt, b: Pt, c: Pt, d: Pt, eps: float) -> bool:
    if _proper_cross(a, b, c, d):
        return True
    return min(segment_distance(c, a, b), segment_distance(d, a, b), segment_distance(a, c, d), segment_distance(b, c, d)) <= eps


def polygon_problem(raw, tol: float) -> Optional[str]:
    pts = [_xy(p) for p in raw]
    n = len(pts)
    if n < 3:
        return "few"
    if n > MAX_POLYGON_POINTS:
        return "tooMany"
    if not all(math.isfinite(x) and math.isfinite(y) for x, y in pts):
        return "nonFinite"
    for i in range(n):
        p, q = pts[i], pts[(i + 1) % n]
        if math.hypot(q[0] - p[0], q[1] - p[1]) <= tol:
            return "duplicate"
    try:
        A = signed_area(pts)
    except OverflowError:
        return "nonFinite"
    if not math.isfinite(A):
        return "nonFinite"
    if not abs(A) > tol * tol:
        return "zeroArea"
    eps = GEOM_EPS_MM
    for i in range(n):
        a, b, c = pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        ux, uy, vx, vy = a[0] - b[0], a[1] - b[1], c[0] - b[0], c[1] - b[1]
        if abs(ux * vy - uy * vx) <= 1e-9 * math.hypot(ux, uy) * math.hypot(vx, vy) and ux * vx + uy * vy > 0:
            return "selfIntersect"
        for j in range(i + 2, n):
            if i == 0 and j == n - 1:
                continue
            if segments_meet(a, b, pts[j], pts[(j + 1) % n], eps):
                return "selfIntersect"
    return None


def point_in_polygon(p: Pt, poly: Sequence[Pt], eps: float = GEOM_EPS_MM) -> int:
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        a, b = poly[i], poly[j]
        if segment_distance(p, a, b) <= eps:
            return 0
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]:
            inside = not inside
        j = i
    return 1 if inside else -1


def triangulate(poly: Sequence[Pt]) -> list[tuple[Pt, Pt, Pt]]:
    pts = list(reversed(poly)) if signed_area(poly) < 0 else list(poly)
    idx = list(range(len(pts)))
    out: list[tuple[Pt, Pt, Pt]] = []
    guard = 0
    while len(idx) > 3 and guard < 4 * len(pts) * len(pts):
        guard += 1
        clipped = False
        for k in range(len(idx)):
            ia, ib, ic = idx[(k + len(idx) - 1) % len(idx)], idx[k], idx[(k + 1) % len(idx)]
            a, b, c = pts[ia], pts[ib], pts[ic]
            o = _orient(a, b, c)
            if abs(o) <= 1e-12 * math.hypot(b[0] - a[0], b[1] - a[1]) * math.hypot(c[0] - b[0], c[1] - b[1]):
                idx.pop(k)
                clipped = True
                break
            if o < 0:
                continue
            ear = True
            for m in idx:
                if m in (ia, ib, ic):
                    continue
                q = pts[m]
                if _orient(a, b, q) >= 0 and _orient(b, c, q) >= 0 and _orient(c, a, q) >= 0:
                    ear = False
                    break
            if ear:
                out.append((a, b, c))
                idx.pop(k)
                clipped = True
                break
        if not clipped:
            break
    if len(idx) == 3:
        out.append((pts[idx[0]], pts[idx[1]], pts[idx[2]]))
    return out


def _triangles_overlap(t, u, eps: float) -> bool:
    for tri in (t, u):
        for i in range(3):
            a, b = tri[i], tri[(i + 1) % 3]
            nx, ny = -(b[1] - a[1]), b[0] - a[0]
            L = math.hypot(nx, ny)
            if not L > 0:
                return False
            p1 = [(q[0] * nx + q[1] * ny) / L for q in t]
            p2 = [(q[0] * nx + q[1] * ny) / L for q in u]
            if max(p1) <= min(p2) + eps or max(p2) <= min(p1) + eps:
                return False
    return True


def polygons_overlap(A, B, eps: float = GEOM_EPS_MM) -> bool:
    A = [_xy(p) for p in A]
    B = [_xy(p) for p in B]
    ax0, ax1, ay0, ay1 = min(p[0] for p in A), max(p[0] for p in A), min(p[1] for p in A), max(p[1] for p in A)
    bx0, bx1, by0, by1 = min(p[0] for p in B), max(p[0] for p in B), min(p[1] for p in B), max(p[1] for p in B)
    if ax1 <= bx0 + eps or bx1 <= ax0 + eps or ay1 <= by0 + eps or by1 <= ay0 + eps:
        return False
    ta, tb = triangulate(A), triangulate(B)
    return any(_triangles_overlap(t, u, eps) for t in ta for u in tb)


def opening_inside(O, S, eps: float = GEOM_EPS_MM) -> bool:
    O = [_xy(p) for p in O]
    S = [_xy(p) for p in S]
    if not all(point_in_polygon(p, S, eps) == 1 for p in O):
        return False
    for i in range(len(O)):
        for j in range(len(S)):
            if segments_meet(O[i], O[(i + 1) % len(O)], S[j], S[(j + 1) % len(S)], eps):
                return False
    return True


def polygon_within(B, O, eps: float = GEOM_EPS_MM) -> bool:
    """PR #10 review: split every edge of B where it meets O and check the middle of every piece
    (same as polygonWithin in TS); no vertex of O may be strictly inside B."""
    B = [_xy(p) for p in B]
    O = [_xy(p) for p in O]
    if any(point_in_polygon(v, B, eps) == 1 for v in O):
        return False
    for i in range(len(B)):
        a, b = B[i], B[(i + 1) % len(B)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L2 = dx * dx + dy * dy
        if not L2 > 0:
            continue
        ts = [0.0, 1.0]
        for j in range(len(O)):
            c, d = O[j], O[(j + 1) % len(O)]
            if _proper_cross(a, b, c, d):
                den = dx * (d[1] - c[1]) - dy * (d[0] - c[0])
                ts.append(((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den)
            if segment_distance(c, a, b) <= eps:
                ts.append(((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / L2)
        ts.sort()
        for k in range(len(ts) - 1):
            t0, t1 = max(0.0, ts[k]), min(1.0, ts[k + 1])
            if not t1 > t0:
                continue
            tm = (t0 + t1) / 2
            if point_in_polygon((a[0] + tm * dx, a[1] + tm * dy), O, eps) < 0:
                return False
        if point_in_polygon(a, O, eps) < 0:
            return False
    return True


def slabs_overlap(a, b) -> bool:
    if not polygons_overlap(a.boundary, b.boundary):
        return False
    if any(polygon_within(b.boundary, o.boundary) for o in a.openings) or any(polygon_within(a.boundary, o.boundary) for o in b.openings):
        return False
    return True


def edge_covered(a: Pt, b: Pt, segs, tol: float) -> bool:
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    if not L > tol:
        return True
    ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    iv = []
    for c, d in segs:
        dc = abs((c[0] - a[0]) * uy - (c[1] - a[1]) * ux)
        dd = abs((d[0] - a[0]) * uy - (d[1] - a[1]) * ux)
        if not (dc <= tol and dd <= tol):
            continue
        t1 = (c[0] - a[0]) * ux + (c[1] - a[1]) * uy
        t2 = (d[0] - a[0]) * ux + (d[1] - a[1]) * uy
        lo, hi = max(0.0, min(t1, t2)), min(L, max(t1, t2))
        if hi > lo:
            iv.append((lo, hi))
    iv.sort(key=lambda x: x[0])
    reach = 0.0
    for lo, hi in iv:
        if lo > reach + tol:
            return False
        reach = max(reach, hi)
    return reach >= L - tol


def story_beam_segments(p, story_id: str):
    nodes = {}
    for n in p.nodes:
        nodes[n.id] = n  # last one wins, like indexById (Map) in TS
    out = []
    for m in p.members:
        if m.type != "beam" or m.storyId != story_id:
            continue
        a, b = nodes.get(m.startNode), nodes.get(m.endNode)
        if a is not None and b is not None and all(math.isfinite(v) for v in (a.x, a.y, b.x, b.y)):
            out.append(((a.x, a.y), (b.x, b.y)))
    return out


def supported_edges(p, story_id: str, poly) -> list[bool]:
    segs = story_beam_segments(p, story_id)
    tol = p.settings.mergeTolerance
    pts = [_xy(q) for q in poly]
    return [edge_covered(a, pts[(i + 1) % len(pts)], segs, tol) for i, a in enumerate(pts)]


def bearing_edges(s) -> list[bool]:
    dx, dy = math.cos(s.spanAngle), math.sin(s.spanAngle)
    pts = [_xy(q) for q in s.boundary]
    out = []
    for i, a in enumerate(pts):
        b = pts[(i + 1) % len(pts)]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        out.append(L > 0 and abs(((b[0] - a[0]) * dx + (b[1] - a[1]) * dy) / L) <= SLAB_RULES["bearingCos"])
    return out


def slab_depth(s) -> float:
    return s.thickness + (s.topping if s.kind == "precast" else 0.0)


def slab_net_area(s) -> float:
    return abs(signed_area([_xy(q) for q in s.boundary])) - sum(abs(signed_area([_xy(q) for q in o.boundary])) for o in s.openings)


def slab_concrete_volume(s) -> float:
    return slab_net_area(s) * (s.topping if s.kind == "precast" else s.thickness)
