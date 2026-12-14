"""Skull base v3, beyond the temporal bone: the cranial nerves routed through this CT's own foramina, the foramina
themselves, and the vessels the CT shows at the skull base.

Nerves (skullbase_nerves.route): each nerve's fitted Z-Anatomy course (Skull base v2) gives where it leaves the brainstem
and which way it runs; the path drawn is the least-cost route through the CT near that course, which cannot pass bone
except through an opening. VII and VIII are routed to the internal acoustic meatus' opening of the registered OpenEar
ear (skullbase_v3) and drawn on through the meatus to its fundus as this CT shows it (skullbase_v3_meatal.py: VIII
divided into its cochlear and vestibular nerves), at the calibre measured in the meatus (Reimann 2024); the specimen's
own facial nerve continues through the temporal bone. Each other nerve is drawn to just past the skull base (MAX_MM
along its fitted course).

Foramina: where a routed nerve is most closely surrounded by bone (the bone mask within ENCLOSE_MM of its path); the
foramen lacerum and the foramen magnum from the through-holes of the cranial floor seen from above; the carotid canal's
outer opening at the top of TotalSegmentator's internal carotid artery.

Independent checks (reported in sbv3-fit.json): the mandibular nerve's foramen against the floor's foramen ovale holes;
the optic nerve's route against TotalSegmentator's optic nerve; the jugular foramen's nerves against the top of
TotalSegmentator's internal jugular vein (the jugular bulb).
"""
from __future__ import annotations

import json
from pathlib import Path

import nibabel as nib
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

import skullbase_nerves as NV
import skullbase_v3_meatal as MEATAL

ROOT = Path(__file__).resolve().parent
CT_BUILD = ROOT / "data" / "build" / "skullbase-ct"
TS = CT_BUILD / "ts"
ENCLOSE_MM = 2.0
ENCLOSED = 0.5            # a path point this much surrounded by bone is in a foramen or canal
SOF_NERVES = ("Oculomotor nerve (III)", "Trochlear nerve (IV)", "Ophthalmic nerve (V1)", "Abducens nerve (VI)")

# name, cranial nerve, fitted source (v2 line name, run, then optional more), MAX_MM along it, colour category
NERVES = [
    ("Olfactory nerve (I)", 1, [("Olfactory nerve (I)", 1)], None),
    ("Optic nerve (II)", 2, [("Optic nerve (II)", 0)], None),
    ("Oculomotor nerve (III)", 3, [("Oculomotor nerve (III)", 0)], 55),
    ("Trochlear nerve (IV)", 4, [("Trochlear nerve (IV)", 0)], 75),
    ("Trigeminal nerve (V)", 5, [("Trigeminal nerve (V)", 0)], None),
    ("Ophthalmic nerve (V1)", 5, [("Ophthalmic nerve", 0)], 50),
    ("Maxillary nerve (V2)", 5, [("Maxillary nerve", 0)], 45),
    ("Mandibular nerve (V3)", 5, [("Trigeminal nerve (V)", 1), ("Posterior division of mandibular nerve", 0)], None),
    ("Abducens nerve (VI)", 6, [("Abducens nerve (VI)", 0)], 65),
    ("Facial nerve (VII)", 7, [("Facial nerve (VII)", 0)], "porus"),
    ("Vestibulocochlear nerve (VIII)", 8, [("Vestibulocochlear nerve (VIII)", 0)], "porus"),
    ("Glossopharyngeal nerve (IX)", 9, [("Glossopharyngeal nerve (IX)", 0)], 45),
    ("Vagus nerve (X)", 10, [("Vagus nerve (X)", 1)], 45),
    ("Accessory nerve (XI)", 11, [("Accessory nerve (XI)", 0)], 50),
    ("Hypoglossal nerve (XII)", 12, [("Hypoglossal nerve (XII)", 0)], 40),
]
ARTERIES = [("Middle meningeal artery", [("Middle meningeal artery", 0)], None)]
# VII and VIII drawn at the calibre Reimann 2024 measured in the internal acoustic canal, carried along the cisternal part
# (skullbase_v3_meatal.py: VIII's is derived, the round section of its vestibular and cochlear areas added)
MEATAL_RADIUS = {"Facial nerve (VII)": MEATAL.R_VII, "Vestibulocochlear nerve (VIII)": MEATAL.R_VIII}
# foramen landmark <- the route it is taken from (and a window on the route, frame mm, where needed)
FORAMEN_OF = {
    "Optic canal": ("Optic nerve (II)", None),
    "Foramen rotundum": ("Maxillary nerve (V2)", None),
    "Foramen ovale": ("Mandibular nerve (V3)", None),
    "Foramen spinosum": ("Middle meningeal artery", None),
    "Hypoglossal canal": ("Hypoglossal nerve (XII)", None),
}
JUGULAR_NERVES = ("Glossopharyngeal nerve (IX)", "Vagus nerve (X)", "Accessory nerve (XI)")
JUGULAR_ORDER = ("Vagus nerve (X)", "Glossopharyngeal nerve (IX)", "Accessory nerve (XI)")   # see jugular_routes
XI_BESIDE_X_MM = 16.0      # the accessory nerve follows the vagus nerve's route within this of the jugular foramen
NERVE_OFF_NERVE_MM = 1.2   # the foramen's nerves keep this far from each other's centre lines (their tubes are 0.4 to 0.5 mm in radius)
JUGULAR_OFF_MM = 0.8       # their routes keep this far outside the traced sigmoid sinus's lumen (their tubes are 0.3 to 0.5 mm in radius)
# the trigeminal complex, placed on this CT: the fitted model's ganglion lies medial of where this skull's foramina put
# it, and its root runs in front of the fitted pons rather than out of its side. The ganglion is a crescent of the published
# size whose place is fitted to the three divisions' published lengths (Chaware 2023, 80 sides, mm, measured with a calliper:
# straight distances from the ganglion's convex margin to the foramen; its abstract and its Table 1 disagree on the nerves'
# and the foramen spinosum's distances: Table 1 is used), the foramina as located on this CT. Until December 2026 the
# ganglion was drawn THROUGH three origins found by cutting each division's route back by its length: on this CT those lie
# 18 to 19 mm apart, and the ganglion came out 28 mm long (27.4 mm is V1's length, not the ganglion's).
TG_BRANCHES = {"Ophthalmic nerve (V1)": ("Superior orbital fissure", 27.38), "Maxillary nerve (V2)": ("Foramen rotundum", 11.23),
               "Mandibular nerve (V3)": ("Foramen ovale", 4.54)}
TG_LENGTH_MM, TG_WIDTH_MM, TG_THICK_MM = 15.39, 4.39, 2.54   # the ganglion: between its horns, across its middle, thick (Chaware 2023)
TG_CLEAR_MM = 1.0          # kept at least this far off bone and off this patient's petrous carotid as traced
TG_HOLLOW_MM = 1.5         # how deep its concave margin is, from the line between the horns (a drawing choice: no source gives it)
# where each division leaves the convex margin, as a share of the margin's length from the lateral horn to the medial one
# (the owner's decision of 2 December 2026: the horns and the middle)
TG_ORIGIN_AT = {"Mandibular nerve (V3)": 0.0, "Maxillary nerve (V2)": 0.5, "Ophthalmic nerve (V1)": 1.0}
TG_TILT_MAX_DEG = 45.0     # the seat: the flat body may tilt this far about its long axis and about its symmetry axis (a choice)
TG_FLOOR_FROM_Z = 4.0      # the floor under it is looked for from this height down (frame mm; under the clinoids and the lesser wing)
TG_FIELD_MM = 0.25         # the grid the seat is found on
TG_BOX = ((6.0, 34.0), (-18.0, 12.0), (-20.0, 8.0))     # ... over this box (|x|, y, z; frame mm)
TG_SEARCH = ((10.0, 30.0), (-14.0, 9.0))                 # the centre's place is looked for here (|x|, y), every ...
TG_SEARCH_STEPS = (0.5, 0.1)                             # ... this far, then this finely round the best
TG_STATIONS, TG_RING = 41, 12                            # its mesh: sections along its length, points round each
TG_OTHER_MM = 1.5          # the fit's report names the best place at least this far from the chosen one (how sharp the choice is)
TG_JOIN_PAST_MM = 5.0      # a division is routed anew from the ganglion to this far past its foramen along its route ...
TG_JOIN_PTS = (15, 10, 6, 3)   # ... and rounded into the route there over this many points (0.3 mm apart) either side, or the
#                            next fewer where that curve would bring more of the path into bone


def _arc(a: float, s: float, n: int) -> np.ndarray:
    """The circular arc through (-a, 0), (0, s), (a, 0), n points from u = -a to u = +a (s < a)."""
    if s < 1e-9:
        return np.c_[np.linspace(-a, a, n), np.zeros(n)]
    r = (a * a + s * s) / (2 * s)
    th = np.linspace(-np.arcsin(a / r), np.arcsin(a / r), n)
    return np.c_[r * np.sin(th), r * np.cos(th) - (r - s)]


def _along(curve: np.ndarray, f: float) -> np.ndarray:
    s = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(curve, axis=0), axis=1))]
    return np.array([np.interp(f * s[-1], s, curve[:, k]) for k in range(curve.shape[1])])


def _rot(axis: np.ndarray, deg: float) -> np.ndarray:
    k = axis / np.linalg.norm(axis)
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    a = np.radians(deg)
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * (K @ K)


def crescent() -> dict:
    """The ganglion's shape in its own plane (u along the line between the horns, from the lateral horn to the medial;
    v towards the convexity; w its thickness): the convex and the concave margin are circular arcs through the two horns,
    TG_WIDTH_MM apart at the middle, the concave one TG_HOLLOW_MM deep; each section across it is an ellipse, as wide as
    the margins are apart there and thinning to the horns with the square root of that width. Origin: the middle of its
    centre line. Returns the margins and the centre line, the surface points (sections of TG_RING points, the two horns
    as single points) with their triangles, and where each division leaves the convex margin."""
    a = TG_LENGTH_MM / 2
    cv, cc, cl = _arc(a, TG_WIDTH_MM + TG_HOLLOW_MM, 401), _arc(a, TG_HOLLOW_MM, 401), _arc(a, TG_HOLLOW_MM + TG_WIDTH_MM / 2, 401)
    v0 = TG_HOLLOW_MM + TG_WIDTH_MM / 2
    us = a * np.sin(np.linspace(-np.pi / 2, np.pi / 2, TG_STATIONS))[1:-1]       # closer together towards the horns
    vc, vk = np.interp(us, cv[:, 0], cv[:, 1]), np.interp(us, cc[:, 0], cc[:, 1])
    mid, hw = (vc + vk) / 2, (vc - vk) / 2
    ht = TG_THICK_MM / 2 * np.sqrt(np.clip(hw / (TG_WIDTH_MM / 2), 0, 1))
    th = np.linspace(0, 2 * np.pi, TG_RING, endpoint=False)
    ring = np.stack([np.repeat(us, TG_RING), (mid[:, None] + hw[:, None] * np.cos(th)).ravel() - v0, (ht[:, None] * np.sin(th)).ravel()], 1)
    V = np.vstack([[[-a, -v0, 0.0]], ring, [[a, -v0, 0.0]]])
    n, m = len(us), TG_RING
    F = [[0, 1 + j, 1 + (j + 1) % m] for j in range(m)]
    for i in range(n - 1):
        for j in range(m):
            p, q, r, t = 1 + i * m + j, 1 + i * m + (j + 1) % m, 1 + (i + 1) * m + j, 1 + (i + 1) * m + (j + 1) % m
            F += [[p, r, q], [q, r, t]]
    last = 1 + n * m
    F += [[last, 1 + (n - 1) * m + (j + 1) % m, 1 + (n - 1) * m + j] for j in range(m)]
    shift = np.array([0.0, v0])
    return {"points": V, "faces": np.array(F), "convex": cv - shift, "concave": cc - shift, "centre": cl - shift,
            "origins": {name: _along(cv, f) - shift for name, f in TG_ORIGIN_AT.items()}, "rootEnd": _along(cc, 0.5) - shift}


class _Seat:
    """What the ganglion may not touch near one side's Meckel's cave, on a grid in the frame (TG_BOX, TG_FIELD_MM): the
    distance to the bone mask and to the traced petrous carotid's surface, and the floor seen from above: at each (x, y),
    going down from TG_FLOOR_FROM_Z, the lowest height that is still TG_CLEAR_MM off both (-inf over an opening that
    reaches the box's bottom, +inf where there is no room at the top)."""

    def __init__(self, g: NV.Grid, side: str, carotid: dict):
        sg = 1.0 if side == "R" else -1.0
        (x0, x1), (y0, y1), (z0, z1) = TG_BOX
        self.lo = np.array([min(sg * x0, sg * x1), y0, z0])
        hi = np.array([max(sg * x0, sg * x1), y1, z1])
        n = np.rint((hi - self.lo) / TG_FIELD_MM).astype(int) + 1
        self.ax = [self.lo[k] + TG_FIELD_MM * np.arange(n[k]) for k in range(3)]
        bone = np.zeros(tuple(n), bool)
        car = np.zeros(tuple(n), np.float32)
        C, r = np.asarray(carotid["path"], float), np.asarray(carotid["radius"], float)
        tree = cKDTree(C)
        X, Y = np.meshgrid(self.ax[0], self.ax[1], indexing="ij")
        for k, z in enumerate(self.ax[2]):                     # (a slab at a time: the step's memory is near its cap)
            P = np.c_[X.ravel(), Y.ravel(), np.full(X.size, z)]
            bone[:, :, k] = g.in_bone(P).reshape(X.shape)
            d, j = tree.query(P)
            car[:, :, k] = (d - r[j]).reshape(X.shape)
        self.bone_d = (ndimage.distance_transform_edt(~bone) * TG_FIELD_MM).astype(np.float32)
        self.car_d = car
        obst = np.minimum(self.bone_d, np.maximum(car, 0))
        zi = int(np.searchsorted(self.ax[2], TG_FLOOR_FROM_Z))
        blocked = (obst < TG_CLEAR_MM)[:, :, :zi + 1][:, :, ::-1]          # from TG_FLOOR_FROM_Z downwards
        first = np.argmax(blocked, axis=2)
        self.floor = np.where(blocked.any(2), self.ax[2][zi] - (first - 1) * TG_FIELD_MM, -np.inf)
        self.floor[blocked[:, :, 0]] = np.inf

    def floor_at(self, xy: np.ndarray) -> np.ndarray:
        i = np.clip(np.rint((xy - self.lo[:2]) / TG_FIELD_MM).astype(int), 0, np.array(self.floor.shape) - 1)
        return self.floor[i[:, 0], i[:, 1]]

    def off(self, field: np.ndarray, P: np.ndarray) -> np.ndarray:
        return ndimage.map_coordinates(field, ((np.atleast_2d(P) - self.lo) / TG_FIELD_MM).T, order=1, mode="nearest")

    def under(self, P: np.ndarray) -> dict:
        """What lies straight below each point of P first, the bone mask or the traced carotid (or neither, down to the
        box's bottom): the shares, and the median gap down to each."""
        i = np.clip(np.rint((P - self.lo) / TG_FIELD_MM).astype(int), 0, np.array(self.bone_d.shape) - 1)
        kind, gap = [], []
        for a, b, c in i:
            bone, car = self.bone_d[a, b, :c + 1][::-1] <= 0, self.car_d[a, b, :c + 1][::-1] <= 0
            kb, kc = (int(np.argmax(bone)) if bone.any() else 10 ** 6), (int(np.argmax(car)) if car.any() else 10 ** 6)
            kind.append("none" if min(kb, kc) == 10 ** 6 else "carotid" if kc < kb else "bone")
            gap.append(min(kb, kc) * TG_FIELD_MM)
        kind, gap = np.array(kind), np.array(gap)
        out = {k: round(float((kind == k).mean()), 2) for k in ("bone", "carotid", "none")}
        for k in ("bone", "carotid"):
            out[k + "GapMedianMm"] = round(float(np.median(gap[kind == k])), 1) if (kind == k).any() else None
        return out


def seat(st: _Seat, shape: dict, cx: float, cy: float, porus: np.ndarray, sign: float) -> dict | None:
    """The crescent seated with the middle of its centre line at (cx, cy) seen from above: its concave margin's middle
    faces the porus trigeminus (seen from above, before it tilts); of all tilts up to TG_TILT_MAX_DEG about its long axis
    and about its symmetry axis (found on grids of 15, 5 and 1.7 degrees) the one in which, lowered until it first comes
    TG_CLEAR_MM from bone or carotid, it leaves the least mean gap to the floor under it (points over an opening do not
    count). None where it has no place."""
    vp = np.array([cx, cy]) - porus[:2]
    v0 = np.r_[vp / np.linalg.norm(vp), 0.0]
    n0 = np.array([0.0, 0.0, 1.0])
    u0 = np.cross(v0, n0)
    if u0[0] * sign > 0:                 # u runs to the medial horn
        u0 = -u0
    L = shape["points"]
    best, centre, half, step = None, (0.0, 0.0), TG_TILT_MAX_DEG, 15.0
    for _ in range(3):
        for a in np.arange(max(centre[0] - half, -TG_TILT_MAX_DEG), min(centre[0] + half, TG_TILT_MAX_DEG) + 1e-6, step):
            Ra = _rot(u0, a)
            for b in np.arange(max(centre[1] - half, -TG_TILT_MAX_DEG), min(centre[1] + half, TG_TILT_MAX_DEG) + 1e-6, step):
                R = _rot(v0, b) @ Ra
                D = L @ np.stack([R @ u0, R @ v0, R @ n0])
                h = st.floor_at(D[:, :2] + [cx, cy])
                fin = np.isfinite(h)
                if np.isposinf(h).any() or fin.sum() < 0.5 * len(h):
                    continue
                z = float((h[fin] - D[fin, 2]).max())
                gap = float((z + D[fin, 2] - h[fin]).mean())
                if best is None or gap < best[0] - 1e-9:
                    best = (gap, float(a), float(b), z, R)
        if best is None:
            return None
        centre, half, step = (best[1], best[2]), step, step / 3
    gap, a, b, z, R = best
    axes = np.stack([R @ u0, R @ v0, R @ n0])
    o = np.array([cx, cy, z])
    for _ in range(40):                  # (the floor is read at the nearest grid point: lifted until the surface itself is clear)
        if min(st.off(st.bone_d, o + L @ axes).min(), st.off(st.car_d, o + L @ axes).min()) >= TG_CLEAR_MM:
            break
        o = o + [0, 0, 0.05]
    else:
        return None
    return {"o": o, "axes": axes, "pitchDeg": a, "rollDeg": b, "meanGapMm": gap}


def join_division(g: NV.Grid, origin: np.ndarray, P: np.ndarray, k: int, avoid: np.ndarray) -> tuple[np.ndarray, int]:
    """A division from where it leaves the ganglion: the least-cost path through the CT (skullbase_nerves.route, the
    traced petrous carotid counted as a vessel) from its origin on the convex margin through its foramen (its route's
    point P[k]) to the route's point TG_JOIN_PAST_MM beyond the foramen, led by the straight line to the foramen and the
    route beyond it; from there on the route as it was. Where the two meet, the path is rounded: over TG_JOIN_PTS points
    either side one cubic curve that leaves and meets the path along its own direction (the widest of them that brings no
    more of the path into bone). Returns the path and the index of its point at the foramen."""
    arc = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    k2 = min(int(np.searchsorted(arc, arc[k] + TG_JOIN_PAST_MM)), len(P) - 3)
    first = NV.route(g, np.vstack([np.linspace(origin, P[k], 40)[:-1], P[k:k2 + 1]]), origin, P[k2], avoid=avoid)
    if first is None:
        raise SystemExit("a division finds no way from the ganglion through its foramen")
    first = np.vstack([origin, first[np.linalg.norm(first - origin, axis=1) >= 0.9]])   # (the path begins at the grid point nearest the origin)
    if np.linalg.norm(first[-1] - P[k2]) < 0.15:                                   # (and ends at the one nearest P[k2])
        first = first[:-1]
    J = np.vstack([first, P[k2:]])
    j = len(first)
    unit = lambda v: v / max(float(np.linalg.norm(v)), 1e-9)

    def in_bone_share(A):
        L = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=1))]
        return float(g.in_bone(np.stack([np.interp(np.linspace(0, L[-1], 200), L, A[:, c]) for c in range(3)], 1)).mean())
    for n in TG_JOIN_PTS:
        i0, i1 = max(j - n, 1), min(j + n, len(J) - 2)
        if i1 - i0 < 2:
            continue
        p0, p1 = J[i0], J[i1]
        chord = float(np.linalg.norm(p1 - p0))
        m0, m1 = chord * unit(J[i0 + 1] - J[i0 - 1]), chord * unit(J[i1 + 1] - J[i1 - 1])
        t = np.linspace(0, 1, 200)[:, None]
        H = (2 * t ** 3 - 3 * t ** 2 + 1) * p0 + (t ** 3 - 2 * t ** 2 + t) * m0 + (-2 * t ** 3 + 3 * t ** 2) * p1 + (t ** 3 - t ** 2) * m1
        if in_bone_share(H) > in_bone_share(J[i0:i1 + 1]) + 1e-9:
            continue
        L = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(H, axis=0), axis=1))]
        m = max(int(round(L[-1] / 0.3)), 1) + 1
        W = np.stack([np.interp(np.linspace(0, L[-1], m), L, H[:, c]) for c in range(3)], 1)
        J = np.vstack([J[:i0], W, J[i1 + 1:]])
        break
    return J, int(np.argmin(np.linalg.norm(J - P[k], axis=1)))


def trigeminal(g: NV.Grid, routes: dict, landmarks: list, side: str, root: np.ndarray, carotid: dict) -> dict:
    """The trigeminal ganglion on this CT: a flat crescent of the published size (crescent()), seated on the floor of the
    middle fossa and over the petrous carotid (seat()), its concave margin's middle towards the porus trigeminus
    (skullbase_v3_tentorium.PORUS: where the root crosses the petrous ridge). Its place (the middle of its centre line,
    seen from above: two numbers) is the one for which the three straight distances from where the divisions leave its
    convex margin (TG_ORIGIN_AT) to their foramina as located on this CT are nearest, by least squares, to the published
    mean lengths (TG_BRANCHES). A 15 mm crescent cannot meet all three on this CT: what is left over is reported per
    division (drawn length less published mean). Each division then runs from its origin to its foramen and on along its
    route (join_division); the root joins the middle of the concave margin."""
    import skullbase_v3_tentorium as TENT
    sign = 1.0 if side == "R" else -1.0
    porus = np.array(TENT.PORUS[side], float)

    def lm(name):
        return next(np.array(l["ras"], float) for l in landmarks if l["name"] == name and l["side"] == side)
    shape = crescent()
    st = _Seat(g, side, carotid)
    target = {name: (lm(foramen), length) for name, (foramen, length) in TG_BRANCHES.items()}

    def world(ps, uv):
        return ps["o"] + np.r_[uv, 0.0] @ ps["axes"]

    def residuals(ps):
        return {name: float(np.linalg.norm(world(ps, shape["origins"][name]) - f) - length) for name, (f, length) in target.items()}
    best, coarse = None, []
    (xa, xb), (ya, yb) = TG_SEARCH
    cands = [(x, y) for x in np.arange(xa, xb + 1e-6, TG_SEARCH_STEPS[0]) for y in np.arange(ya, yb + 1e-6, TG_SEARCH_STEPS[0])]
    for rnd in range(2):
        for x, y in cands:
            ps = seat(st, shape, sign * x, y, porus, sign)
            if ps is None:
                continue
            res = residuals(ps)
            cost = sum(v * v for v in res.values())
            if rnd == 0:
                coarse.append((cost, x, y, res))
            if best is None or cost < best[0] - 1e-9:
                best = (cost, (x, y), ps, res)
        if best is None:
            raise SystemExit(f"trigeminal ganglion {side}: no place off bone and carotid in the search area")
        bx, by = best[1]
        fine = np.arange(-TG_SEARCH_STEPS[0], TG_SEARCH_STEPS[0] + 1e-6, TG_SEARCH_STEPS[1])
        cands = [(bx + dx, by + dy) for dx in fine for dy in fine]
    cost, (bx, by), ps, res = best
    if min(bx - xa, xb - bx, by - ya, yb - by) < TG_SEARCH_STEPS[0]:
        raise SystemExit(f"trigeminal ganglion {side}: the best place lies at the search area's edge ({bx}, {by})")
    V = ps["o"] + shape["points"] @ ps["axes"]
    T = shape["faces"]
    vol = float(np.einsum("ij,ij->i", V[T[:, 0]], np.cross(V[T[:, 1]], V[T[:, 2]])).sum() / 6)
    if vol < 0:                          # wound outward on either side
        T, vol = T[:, ::-1], -vol
    origins = {name: world(ps, shape["origins"][name]) for name in TG_BRANCHES}
    centre = np.array([world(ps, p) for p in shape["centre"][::10]])
    avoid = tube_mask(g, carotid["path"], carotid["radius"])
    ctree, crad = cKDTree(np.asarray(carotid["path"], float)), np.asarray(carotid["radius"], float)
    paths, divisions = {}, {}
    for name, (f, length) in target.items():
        P = routes[(name, side)]["path"]
        k = int(np.argmin(np.linalg.norm(P - f, axis=1)))                # where the route passes its foramen
        J, j = join_division(g, origins[name], P, k, avoid)
        paths[name] = J
        d, i = ctree.query(J[:j + 1])
        drawn = float(np.linalg.norm(origins[name] - f))
        divisions[name] = {"origin": origins[name].round(2).tolist(), "foramen": TG_BRANCHES[name][0], "publishedMm": length,
                           "drawnMm": round(drawn, 2), "residualMm": round(drawn - length, 2),
                           "alongMm": round(float(np.linalg.norm(np.diff(J[:j + 1], axis=0), axis=1).sum()), 1),
                           "firstStretchInBoneMm": round(NV.bone_crossed_mm(g, J[:j + 1]), 1),
                           "firstStretchOffCarotidMm": round(float((d - crad[i]).min()), 2)}
    n = ps["axes"][2]
    v = ps["axes"][1]
    report = {
        "lengthMm": TG_LENGTH_MM, "widthMm": TG_WIDTH_MM, "thickMm": TG_THICK_MM, "hollowMm": TG_HOLLOW_MM,
        "centreLineMm": round(float(np.linalg.norm(np.diff(centre, axis=0), axis=1).sum()), 1), "volumeMm3": round(vol, 1),
        "clearMm": TG_CLEAR_MM, "tiltMaxDeg": TG_TILT_MAX_DEG,
        "centre": ps["o"].round(2).tolist(), "horns": {"lateral": V[0].round(2).tolist(), "medial": V[-1].round(2).tolist()},
        "rootEnd": world(ps, shape["rootEnd"]).round(2).tolist(),
        "tiltDeg": round(float(np.degrees(np.arccos(abs(n[2])))), 1), "pitchDeg": round(ps["pitchDeg"], 1), "rollDeg": round(ps["rollDeg"], 1),
        "medialHornAboveLateralMm": round(float(V[-1, 2] - V[0, 2]), 1),
        "convexityLateralOfForwardDeg": round(float(np.degrees(np.arctan2(sign * v[0], v[1]))), 1),
        "meanGapToFloorMm": round(ps["meanGapMm"], 2),
        "offBoneMm": round(float(st.off(st.bone_d, V).min()), 2), "offCarotidMm": round(float(st.off(st.car_d, V).min()), 2),
        "porus": porus[:2].round(2).tolist(), "rootEndToPorusMm": round(float(np.linalg.norm(world(ps, shape["rootEnd"])[:2] - porus[:2])), 1),
        "fitRmsMm": round(float(np.sqrt(cost / 3)), 2),
        # how sharply the fit chooses: the best place on the first grid at least TG_OTHER_MM from the chosen one
        "otherPlace": (lambda o: {"centre": [round(sign * o[1], 1), round(o[2], 1)], "awayMm": round(float(np.hypot(o[1] - bx, o[2] - by)), 1),
                                  "rmsMm": round(float(np.sqrt(o[0] / 3)), 2), "residualsMm": {k: round(v, 2) for k, v in o[3].items()}})(
            min((c for c in coarse if np.hypot(c[1] - bx, c[2] - by) >= TG_OTHER_MM), key=lambda c: c[0])),
        "under": st.under(V),
        "divisions": divisions,
    }
    return {"meckel": ps["o"], "ganglion": centre, "mesh": (V, T), "origins": origins, "paths": paths,
            "root_end": world(ps, shape["rootEnd"]), "spanMm": round(float(np.linalg.norm(V[-1] - V[0])), 1), "report": report}


def fitted_course(ex: dict, sources, side: str, max_mm) -> np.ndarray:
    P = np.vstack([np.array(ex["lines"][f"{n}.{side.lower()}"]["runs"][i])[:, :4] for n, i in sources])
    if isinstance(max_mm, (int, float)):
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1))]
        P = P[s <= max_mm]
    return P


def enclosure(g: NV.Grid, P: np.ndarray) -> np.ndarray:
    """Share of bone in a ball of ENCLOSE_MM around each path point."""
    r = int(round(ENCLOSE_MM / g.step))
    off = np.argwhere(np.ones((2 * r + 1,) * 3, bool)) - r
    off = off[np.linalg.norm(off, axis=1) <= r]
    q = np.rint(g.to_ijk(P)).astype(int)
    out = np.zeros(len(P))
    for i, p in enumerate(q):
        nb = p + off
        ok = (nb >= 0).all(1) & (nb < np.array(g.bone.shape)).all(1)
        out[i] = g.bone[tuple(nb[ok].T)].mean() if ok.any() else 0.0
    return out


def first_enclosed(e: np.ndarray) -> int:
    """The foramen on a path (from inside the skull outwards): the most enclosed point of the first stretch where the
    path is at least ENCLOSED surrounded by bone (the first opening it meets), or the most enclosed point overall."""
    lab, n = ndimage.label(e >= ENCLOSED)
    if not n:
        return int(np.argmax(e))
    idx = np.nonzero(lab == 1)[0]
    return int(idx[np.argmax(e[idx])])


def ts_points(rel: str, ct_fossa, ct_R) -> np.ndarray:
    img = nib.load(TS / f"{rel}.nii.gz")
    idx = np.argwhere(np.asanyarray(img.dataobj) > 0)
    return (nib.affines.apply_affine(img.affine, idx) - ct_fossa) @ ct_R


def floor_holes(g: NV.Grid) -> list[dict]:
    """Openings of the cranial floor seen from above: where a vertical ray from z = +22 finds no bone (CT over 350 HU:
    small openings the smoothed bone mask closes stay open) down to z = -62 (frame mm), as connected areas not touching
    the map's edge. Centre (at the rim's height), area."""
    import skullbase_canals as CC
    ctf = CC.CTFrame()
    S = 0.25
    xs, ys, zs = np.arange(-62, 62.001, S), np.arange(-62, 52.001, S), np.arange(22, -62, -0.5)
    X, Y = np.meshgrid(xs, ys, indexing="xy")
    depth = np.full(X.shape, np.nan)
    for z in zs:
        b = (ctf.sample(np.c_[X.ravel(), Y.ravel(), np.full(X.size, z)]) > CC.BONE_HU).reshape(X.shape)
        new = np.isnan(depth) & b
        depth[new] = z
    hole = np.isnan(depth)
    lab, n = ndimage.label(hole)
    edge = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]).tolist())
    out = []
    for k in range(1, n + 1):
        if k in edge:
            continue
        m = lab == k
        area = float(m.sum() * S * S)
        if area < 3.0:
            continue
        yy, xx = np.nonzero(m)
        ring = ndimage.binary_dilation(m, iterations=4) & ~m
        out.append({"centre": np.array([xs[xx].mean(), ys[yy].mean(), float(np.nanmedian(depth[ring]))]), "area": area})
    return out


def lift_onto_floor(g: NV.Grid, F: np.ndarray, clear_mm: float = 1.5) -> np.ndarray:
    """Points of a fitted course that lie in or under bone moved straight up to clear_mm above the bone surface over
    them (a structure lying on the cranial floor)."""
    out = F.copy()
    for i, p in enumerate(F[:, :3]):
        zs = np.arange(-4.0, 12.0, 0.25)
        col = g.in_bone(p + np.c_[np.zeros(len(zs)), np.zeros(len(zs)), zs])
        if not col[zs >= 0][:int(clear_mm / 0.25) + 1].any():
            continue
        top = zs[np.nonzero(col)[0].max()]
        out[i, 2] = p[2] + top + clear_mm
    return out


def centre_line(T: np.ndarray) -> np.ndarray:
    """The centre line of an elongated point set: centroids of 1 mm slabs along its principal axis."""
    c = T.mean(0)
    ax = np.linalg.svd(T - c)[2][0]
    t = (T - c) @ ax
    out = [T[(t >= a) & (t < a + 1.0)].mean(0) for a in np.arange(t.min(), t.max(), 1.0) if ((t >= a) & (t < a + 1.0)).sum() > 5]
    return np.array(out)


def optic_guide(F: np.ndarray, T: np.ndarray) -> np.ndarray:
    """The optic nerve's course: from the fitted chiasm end to the segmented nerve's posterior end, then along it."""
    C = centre_line(T)
    if np.linalg.norm(C[0] - F[0, :3]) > np.linalg.norm(C[-1] - F[0, :3]):
        C = C[::-1]
    r = np.median(F[:, 3])
    lead = np.linspace(F[0, :3], C[0], 12)
    return np.c_[np.vstack([lead[:-1], C]), np.full(len(lead) - 1 + len(C), r)]


def build(ex: dict, ct_fossa: np.ndarray, ct_R: np.ndarray, porus: dict, carotid_guide: dict, roots: dict,
          clear=None, meatus: dict | None = None) -> dict:
    """Routes, foramina, vessels and checks. porus: side -> the internal acoustic meatus' opening (frame mm) of the
    OpenEar ear; carotid_guide: side -> the registered specimen's petrous carotid (points, frame mm); roots: side -> where
    the trigeminal nerve leaves the fitted pons (skullbase_pfossa.py); clear: (points, radii) -> points, the faded and
    continued arteries' final courses moved out of the fitted hindbrain; meatus: side -> the registered OpenEar ear's
    canal contents, cochlea, vestibule and facial nerve's centre line, for VII and VIII through the meatus
    (skullbase_v3_meatal.py: their routes then run on from the porus to the fundus, VIII divided)."""
    g = NV.Grid()
    routes, report = {}, {}
    # the sigmoid and transverse sinuses first: the nerves of the jugular foramen are routed round the sigmoid sinus
    lum = Lumen(g)
    sinuses = traced_sinuses(ex, ct_fossa, ct_R, g, lum)
    # (and round the inferior petrosal sinus, which is laid onto this CT's bone and carried to the jugular bulb by
    # skullbase_v3_petrosal.py: its course follows from the bone and the bulb, not from the nerves, so it is found here
    # as skullbase_v3.py lays it afterwards)
    import skullbase_v3_petrosal as PET
    ips = PET.courses(ex, {s: np.asarray(sinuses[s]["sigmoid"][0][0], float) for s in ("R", "L")})[0]["sb_inferior_petrosal_sinus"]
    jugular_veins = {s: jugular_lumen(g, [sinuses[s]["sigmoid"], ips[s]], ct_fossa, ct_R, s) for s in ("R", "L")}
    jugular, through = {}, {}
    optic_ts = {s: ts_points("head_glands_cavities/optic_nerve_" + ("right" if s == "R" else "left"), ct_fossa, ct_R) for s in ("R", "L")}
    for name, cn, sources, max_mm in NERVES + [(a, None, s, m) for a, s, m in ARTERIES]:
        for side in ("R", "L"):
            F = fitted_course(ex, sources, side, max_mm)
            if name == "Optic nerve (II)":    # the CT's own optic nerve (TotalSegmentator) guides it past the chiasm
                F = optic_guide(F, optic_ts[side])
            if name == "Olfactory nerve (I)":  # it lies on the anterior fossa's floor: lifted onto it where fitted below it
                F = lift_onto_floor(g, F)
            start, end = F[0, :3], F[-1, :3]
            if max_mm == "porus":
                end = porus[side]
                k = int(np.argmin(np.linalg.norm(F[:, :3] - end, axis=1)))
                F = F[: k + 1]
            if name in JUGULAR_NERVES:
                # (IX, X and XI together, on the first of them: see jugular_routes)
                if side not in jugular:
                    jugular[side] = jugular_routes(g, ex, side, jugular_veins[side])
                P, near_x = jugular[side][name]
                # (its least-cost path as every other nerve's is found, through the venous part of the foramen: where the
                # foramen's landmark is taken from, below)
                through[(name, side)] = NV.route(g, F[:, :3], start, end)
            else:
                P, near_x = NV.route(g, F[:, :3], start, end), None
            if P is None:
                raise SystemExit(f"{name} {side}: no route")
            dev = cKDTree(F[:, :3]).query(P)[0]
            r = float(max(np.median(F[:, 3]), NV.MIN_RADIUS_MM if hasattr(NV, "MIN_RADIUS_MM") else 0.3))
            if name in MEATAL_RADIUS:     # VII and VIII: the calibre measured in the meatus (skullbase_v3_meatal.py)
                r = MEATAL_RADIUS[name]
            routes[(name, side)] = {"path": P, "radius": r, "cn": cn}
            report.setdefault(name, {})[side] = {"lengthMm": round(float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum()), 1),
                                                 "boneCrossedMm": round(NV.bone_crossed_mm(g, P), 1),
                                                 "maxFromFittedMm": round(float(dev.max()), 1)}
            if near_x is not None:
                # (the accessory nerve, led beside the vagus nerve: how far it lies from its own fitted course or, where
                # that is nearer, from the vagus nerve's route)
                report[name][side]["maxFromGuideMm"] = round(float(np.minimum(dev, cKDTree(near_x).query(P)[0]).max()), 1)
    # VII and VIII on through the internal acoustic meatus to its fundus (skullbase_v3_meatal.py)
    meatal = {}
    if meatus is not None:
        mt = MEATAL.build(g, porus, meatus, routes)
        for s_ in ("R", "L"):
            routes[("Facial nerve (VII)", s_)]["path"] = mt[s_]["VII"]
            routes[("Vestibulocochlear nerve (VIII)", s_)]["path"] = mt[s_]["VIII"]
            routes[("Vestibulocochlear nerve (VIII)", s_)]["divisions"] = {"cochlear": mt[s_]["cochlear"], "vestibular": mt[s_]["vestibular"]}
            meatal[s_] = mt[s_]["report"]
    # the optic nerve: drawn as thick as TotalSegmentator's segmentation of it (its volume over its length)
    landmarks, checks = [], {}
    for side, rel in (("R", "head_glands_cavities/optic_nerve_right"), ("L", "head_glands_cavities/optic_nerve_left")):
        T = ts_points(rel, ct_fossa, ct_R)
        P = routes[("Optic nerve (II)", side)]["path"]
        inside = P[(P[:, 1] >= T[:, 1].min()) & (P[:, 1] <= T[:, 1].max())]
        d = cKDTree(T).query(inside)[0] if len(inside) else np.array([np.nan])
        checks.setdefault("opticNerveToSegmentationMm", {})[side] = round(float(np.median(d)), 1)
        img = nib.load(TS / f"{rel}.nii.gz")
        vol = float((np.asanyarray(img.dataobj) > 0).sum() * abs(np.linalg.det(img.affine[:3, :3])))
        span = float(np.ptp(T @ np.linalg.svd(T - T.mean(0))[2][0]))
        routes[("Optic nerve (II)", side)]["radius"] = round(float(np.sqrt(vol / (np.pi * span))), 2)
    # foramina from the routes
    for lm, (src, window) in FORAMEN_OF.items():
        for side in ("R", "L"):
            P = routes[(src, side)]["path"]
            e = enclosure(g, P)
            i = first_enclosed(e)
            nerve = src[0].lower() + src[1:]
            landmarks.append({"name": lm, "side": side, "ras": P[i], "from": [src],
                              "how": (f"Where the {nerve}, routed through this CT, first passes between bone on most sides "
                                      if e[i] >= ENCLOSED else f"Where the {nerve}, routed through this CT, is most closely surrounded by bone ")
                                     + f"({round(float(e[i]) * 100)} % bone within {ENCLOSE_MM:.0f} mm of it)."})
    # the superior orbital fissure: where the nerves that pass it run closest together, between the cavernous sinus
    # and the orbit (located before the trigeminal complex is placed: Meckel's cave is placed from it)
    for side in ("R", "L"):
        paths = [routes[(n, side)]["path"] for n in SOF_NERVES]
        trees = [cKDTree(p) for p in paths[1:]]
        spread = np.array([sum(t.query(q)[0] for t in trees) for q in paths[0]])
        i = int(np.argmin(spread))
        pts = [paths[0][i]] + [p[t.query(paths[0][i])[1]] for p, t in zip(paths[1:], trees)]
        landmarks.append({"name": "Superior orbital fissure", "side": side, "ras": np.mean(pts, 0), "from": list(SOF_NERVES),
                          "how": "Where the oculomotor, trochlear, ophthalmic and abducens nerves, routed through this CT, run "
                                 f"closest together (within {spread[i] / 3:.1f} mm of each other on average)."})
    # this patient's carotid between the cervical segment (TotalSegmentator) and the cavernous one (TopBrain): traced
    # before the trigeminal complex, whose ganglion is seated over it
    cstart, cend = {}, {}
    for side in ("R", "L"):
        C = ts_points("headneck_bones_vessels/internal_carotid_artery_" + ("right" if side == "R" else "left"), ct_fossa, ct_R)
        cstart[side] = C[C[:, 2] > C[:, 2].max() - 1.5].mean(0)
        T = topbrain_surface("Internal carotid artery", side, ct_fossa, ct_R)
        cend[side] = T[np.argmin(T[:, 2])]
    carotids = trace_carotids(g, lum, cstart, cend, carotid_guide)
    # the trigeminal complex, on this CT: the ganglion fitted to the divisions' published lengths, the root from the
    # fitted pons to its concave margin, V1-V3 from its convex margin to their foramina
    tri = {}
    for side in ("R", "L"):
        old_origin = np.mean([routes[(n, side)]["path"][0] for n in TG_BRANCHES], axis=0)
        tri[side] = trigeminal(g, routes, landmarks, side, roots[side], carotids[side])
        tri[side]["movedFromFittedMm"] = round(float(np.linalg.norm(tri[side]["meckel"] - old_origin)), 1)
        for name in TG_BRANCHES:                    # each division now starts at the ganglion's margin
            routes[(name, side)]["path"] = tri[side]["paths"][name]
        start = tri[side]["root_end"]
        routes[("Trigeminal nerve (V)", side)]["path"] = NV.route(g, np.linspace(roots[side], start, 40), roots[side], start)
        for name in ["Trigeminal nerve (V)", *TG_BRANCHES]:
            P = routes[(name, side)]["path"]
            report[name][side].update({"lengthMm": round(float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum()), 1),
                                       "boneCrossedMm": round(NV.bone_crossed_mm(g, P), 1)})
        landmarks.append({"name": "Meckel's cave", "side": side, "ras": tri[side]["meckel"], "from": [],
                          "how": "The middle of the centre line of the trigeminal ganglion as drawn on this CT: half-way between its two "
                                 "horns and between its convex and concave margins. It marks the drawn ganglion, which is placed by rule "
                                 "(a crescent of the published size, its place fitted to the three divisions' published lengths, Chaware "
                                 "2023); the dural cave itself is not drawn."})
    for side in ("R", "L"):
        pts = []
        for n in JUGULAR_NERVES:
            # (the paths through the whole opening, not the nerves as drawn, which are led round the veins in its medial
            # part: taken from those the landmark lay 4 to 6 mm further in and up, at the opening's inner edge)
            P = through[(n, side)]
            pts.append(P[first_enclosed(enclosure(g, P))])
        landmarks.append({"name": "Jugular foramen", "side": side, "ras": np.mean(pts, 0), "from": list(JUGULAR_NERVES),
                          "how": "The middle of where the least-cost paths of the glossopharyngeal, vagus and accessory nerves through "
                                 "this CT are most closely surrounded by bone (the nerves as drawn are then led round the veins of the "
                                 "foramen, in its medial part)."})
        bulb = ts_points("headneck_bones_vessels/internal_jugular_vein_" + ("right" if side == "R" else "left"), ct_fossa, ct_R)
        top = bulb[bulb[:, 2] > bulb[:, 2].max() - 2].mean(0)
        checks.setdefault("jugularNervesToBulbMm", {})[side] = {n: round(float(cKDTree(routes[(n, side)]["path"]).query(top)[0]), 1)
                                                                 for n in JUGULAR_NERVES}
        ica = ts_points("headneck_bones_vessels/internal_carotid_artery_" + ("right" if side == "R" else "left"), ct_fossa, ct_R)
        landmarks.append({"name": "External opening of carotid canal", "side": side, "ras": ica[ica[:, 2] > ica[:, 2].max() - 1.5].mean(0),
                          "from": ["Internal carotid artery (cervical part)"],
                          "how": "The top of the internal carotid artery as TotalSegmentator segments it in this CT, where it enters the "
                                 "carotid canal."})
        landmarks.append({"name": "Internal acoustic meatus", "side": side, "ras": porus[side], "from": [],
                          "how": "The medial end of the canal's contents as the registered OpenEar ear labels them (that label is not drawn): "
                                 "the meatus' opening."})
    # the floor's openings: foramen ovale (a check), foramen lacerum and foramen magnum
    holes = floor_holes(g)
    big = max(holes, key=lambda h: h["area"])
    landmarks.append({"name": "Foramen magnum", "side": "M", "ras": big["centre"], "from": [],
                      "how": f"The centre of the largest opening of the cranial floor seen from above ({big['area']:.0f} mm²), at its rim's height."})
    for side, sign in (("R", 1.0), ("L", -1.0)):
        ov = next(l for l in landmarks if l["name"] == "Foramen ovale" and l["side"] == side)["ras"]
        near = [h for h in holes if h is not big and np.linalg.norm(h["centre"][:2] - ov[:2]) < 6]
        checks.setdefault("mandibularNerveToOvaleHoleMm", {})[side] = round(float(min(np.linalg.norm(h["centre"][:2] - ov[:2]) for h in near)), 1) if near else None
        # the foramen lacerum: the opening beside the sella, between the foramen ovale and the midline
        cand = [h for h in holes if h is not big and sign * h["centre"][0] > 5 and sign * h["centre"][0] < sign * ov[0] - 5
                and abs(h["centre"][1] - ov[1]) < 8]
        if cand:
            h = max(cand, key=lambda h: h["area"])
            landmarks.append({"name": "Foramen lacerum", "side": side, "ras": h["centre"], "from": [],
                              "how": f"The opening of the cranial floor beside the sella, medial to the foramen ovale, seen from above "
                                     f"({h['area']:.0f} mm²), at its rim's height."})
    smalls = small_arteries(g, ex, ct_fossa, ct_R, clear)
    return {"routes": routes, "report": report, "landmarks": landmarks, "checks": checks, "sinuses": sinuses, "trigeminal": tri, "meatal": meatal,
            "carotids": carotids, "small": smalls}


# ---------------------------------------------------------------- vessels traced through the CT's contrast
VENOUS_HU = (110.0, 320.0)   # the contrast in this angiogram's veins (the jugular vein's middle half: about 120-165 HU)
ARTERIAL_HU = (150.0, 550.0) # in its large arteries (the carotids' middle: 250-320 HU; partial volume with bone above)
CORE_MM = 1.5                # a trace point counts as in the lumen this deep inside the contrast range


class Lumen:
    """The CT on the bone grid, and how deep each voxel lies inside a contrast range (mm)."""

    def __init__(self, g: NV.Grid):
        img = nib.load(NV.CT_PATH)
        hu = np.asanyarray(img.dataobj).astype(np.float32)
        ijk = np.indices(g.bone.shape).reshape(3, -1).T
        q = nib.affines.apply_affine(np.linalg.inv(img.affine), nib.affines.apply_affine(g.a, ijk)).T
        self.HU = ndimage.map_coordinates(hu, q, order=1, mode="nearest").reshape(g.bone.shape)
        self.g = g
        self._depth = {}

    def depth(self, rng: tuple[float, float], exclude_bone: bool) -> np.ndarray:
        key = (rng, exclude_bone)
        if key not in self._depth:
            m = (self.HU > rng[0]) & (self.HU < rng[1])
            if exclude_bone:
                m &= ~self.g.bone
            self._depth[key] = ndimage.distance_transform_edt(m) * self.g.step
        return self._depth[key]


def trace_lumen(g: NV.Grid, depth: np.ndarray, guide: np.ndarray, start, end, sigma: float, corridor: float,
                bone_cost: float | None) -> tuple[np.ndarray, np.ndarray, dict]:
    """The least-cost path from start to end near a guiding course, where each step costs less the deeper it lies
    inside a contrast-filled lumen (so it follows the lumen's middle, not a blurred edge whose values pass through the
    same range) and more the further it is from the guide; bone costs bone_cost times more (None: no extra cost, for a
    lumen that runs inside a bony canal). Returns the path (frame mm), the lumen depth along it (smoothed; the drawn
    radius) and a report."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    lo = np.maximum(np.floor(g.to_ijk(guide).min(0) - corridor / g.step - 2).astype(int), 0)
    hi = np.minimum(np.ceil(g.to_ijk(guide).max(0) + corridor / g.step + 2).astype(int), g.bone.shape)
    sub = tuple(slice(a, b) for a, b in zip(lo, hi))
    shape = tuple(hi - lo)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(guide, axis=0), axis=1))]
    u = np.arange(0, s[-1] + 1e-6, 0.25)
    dense = np.stack([np.interp(u, s, guide[:, k]) for k in range(3)], 1)
    seed = np.zeros(shape, bool)
    qi = np.rint(g.to_ijk(dense) - lo).astype(int)
    ok = (qi >= 0).all(1) & (qi < np.array(shape)).all(1)
    seed[tuple(qi[ok].T)] = True
    dist = ndimage.distance_transform_edt(~seed) * g.step
    d = depth[sub]
    cost = (1.0 + (dist / sigma) ** 2) * (1.0 + 8.0 * np.clip(CORE_MM + 1.0 - d, 0, None))
    if bone_cost:
        cost = np.where(g.bone[sub], cost * bone_cost, cost)
    nodes = np.argwhere(dist <= corridor)
    idx = -np.ones(shape, np.int64)
    idx[tuple(nodes.T)] = np.arange(len(nodes))
    rows, cols, w = [], [], []
    for dv in [(i, j, k) for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1) if (i, j, k) > (0, 0, 0)]:
        nb = nodes + np.array(dv)
        okn = (nb >= 0).all(1) & (nb < np.array(shape)).all(1)
        a_, j_ = np.nonzero(okn)[0], idx[tuple(nb[okn].T)]
        keep = j_ >= 0
        a_, j_ = a_[keep], j_[keep]
        rows.append(a_); cols.append(j_)
        w.append(0.5 * (cost[tuple(nodes[a_].T)] + cost[tuple(nodes[j_].T)]) * np.sqrt(sum(x * x for x in dv)) * g.step)
    rows, cols, w = map(np.concatenate, (rows, cols, w))
    G = coo_matrix((np.r_[w, w], (np.r_[rows, cols], np.r_[cols, rows])), shape=(len(nodes),) * 2).tocsr()

    def nearest(p):
        return int(np.argmin(np.linalg.norm(nodes - (g.to_ijk(p)[0] - lo), axis=1)))
    a0, b0 = nearest(start), nearest(end)
    _, pred = dijkstra(G, indices=a0, return_predecessors=True)
    path = [b0]
    while path[-1] != a0:
        path.append(int(pred[path[-1]]))
    V = nodes[path[::-1]]
    dd = d[tuple(V.T)]
    P = ndimage.gaussian_filter1d(g.to_frame(V + lo), 2, axis=0, mode="nearest")
    rad = ndimage.gaussian_filter1d(dd, 3)
    length = float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum())
    rep = {"lengthMm": round(length, 1), "inLumenShare": round(float((dd >= CORE_MM).mean()), 2),
           "medianRadiusMm": round(float(np.median(rad)), 1), "boneCrossedMm": round(float(g.bone[sub][tuple(V.T)].mean() * length), 1)}
    return P, rad, rep


def tube_mask(g: NV.Grid, C: np.ndarray, r) -> np.ndarray:
    """The grid's voxels within r (one value, or one for each point) of the line C (frame mm)."""
    C = np.asarray(C, float)
    r = np.broadcast_to(np.asarray(r, float), (len(C),))
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    t = np.r_[np.arange(0, L[-1], 0.2), L[-1]]
    D, R = np.stack([np.interp(t, L, C[:, k]) for k in range(3)], 1), np.interp(t, L, r)
    q = g.to_ijk(D)
    pad = int(np.ceil(R.max() / g.step)) + 2
    lo = np.maximum(np.floor(q.min(0)).astype(int) - pad, 0)
    hi = np.minimum(np.ceil(q.max(0)).astype(int) + pad + 1, g.bone.shape)
    sub = np.indices(tuple(hi - lo)).reshape(3, -1).T + lo
    d, j = cKDTree(D).query(g.to_frame(sub))
    m = np.zeros(g.bone.shape, bool)
    m[tuple(sub[d < R[j]].T)] = True
    return m


def jugular_routes(g: NV.Grid, ex: dict, side: str, veins: np.ndarray) -> dict:
    """The three nerves of a jugular foramen routed together: {name: (path, the vagus nerve's route for the accessory
    nerve, else None)}.

    Routed like the other nerves, 7 to 21 % of IX's and XI's tubes lay in the sigmoid sinus, 11 % of the left X's in the
    inferior petrosal sinus, and the left IX and XI ran through each other. So here:
      * the venous lumen at the foramen (`veins`: jugular_lumen) counts as vessel lumen, as TopBrain's labelled vessels
        do for every nerve (Ayeni 1995 and Katsuta 1997, abstracts: the three nerves lie anteromedial to the jugular
        bulb, between the sigmoid and petrosal parts of the foramen);
      * so does the tube of each of the three routed before (NERVE_OFF_NERVE_MM round its centre line);
      * the accessory nerve is led beside the vagus nerve through the foramen (beside_vagus; Ayeni 1995: X and XI pass
        one opening of the dura; Rubinstein 1995: they could not be told apart on CT). Kept off the veins alone, the
        left one went the long way round the sigmoid sinus, 9 mm longer and turning 124 degrees within 3 mm;
      * in the order JUGULAR_ORDER: the vagus nerve, the glossopharyngeal, the accessory. With the glossopharyngeal
        nerve first, the left accessory nerve again went the long way round (55 mm against 46); with it last, it did
        (52 mm against 49, and 89 degrees within 3 mm against 81). An order found for this CT, not a rule of anatomy."""
    by_name = {name: (sources, max_mm) for name, _, sources, max_mm in NERVES}
    out, avoid = {}, veins
    for name in JUGULAR_ORDER:
        F = fitted_course(ex, by_name[name][0], side, by_name[name][1])[:, :3]
        x = out["Vagus nerve (X)"][0] if name == "Accessory nerve (XI)" else None
        P = NV.route(g, F if x is None else beside_vagus(g, F, x), F[0], F[-1], avoid=avoid)
        if P is None:
            raise SystemExit(f"{name} {side}: no route")
        out[name] = (P, x)
        avoid = avoid | tube_mask(g, P, NERVE_OFF_NERVE_MM)
    return out


def beside_vagus(g: NV.Grid, F: np.ndarray, X: np.ndarray) -> np.ndarray:
    """The accessory nerve's guide, for it to pass the jugular foramen beside the vagus nerve: within XI_BESIDE_X_MM of
    the foramen (the vagus nerve's point most enclosed by bone) its fitted course F gives way to the vagus nerve's
    route X. (X's own tube counts as vessel lumen for it, as the foramen's other nerve's does: they run side by side.)"""
    c = X[first_enclosed(enclosure(g, X))]
    near = np.nonzero(np.linalg.norm(F - c, axis=1) < XI_BESIDE_X_MM)[0]
    if not len(near):
        return F
    i0, i1 = int(near[0]), int(near[-1])
    j0, j1 = sorted((int(np.argmin(np.linalg.norm(X - F[i0], axis=1))), int(np.argmin(np.linalg.norm(X - F[i1], axis=1)))))
    return np.vstack([F[:i0], X[j0:j1 + 1], F[i1 + 1:]])


def jugular_lumen(g: NV.Grid, sinuses: list, ct_fossa, ct_R, side: str) -> np.ndarray:
    """The venous lumen at a jugular foramen, on the grid: the sinuses drawn as tubes there (`sinuses`: each its centre
    line and radius: the traced sigmoid sinus and the inferior petrosal sinus as laid; within the radius and
    JUGULAR_OFF_MM of the line) and TotalSegmentator's internal jugular vein (grown one voxel). The nerves of the
    foramen are routed with it counted as vessel lumen (NV.route's `avoid`)."""
    m = np.zeros(g.bone.shape, bool)
    for C, r in sinuses:
        m |= tube_mask(g, C, np.asarray(r, float) + JUGULAR_OFF_MM)
    V = ts_points("headneck_bones_vessels/internal_jugular_vein_" + ("right" if side == "R" else "left"), ct_fossa, ct_R)
    v = np.rint(g.to_ijk(V)).astype(int)
    v = v[(v >= 0).all(1) & (v < np.array(g.bone.shape)).all(1)]
    vein = np.zeros(g.bone.shape, bool)
    vein[tuple(v.T)] = True
    return m | ndimage.binary_dilation(vein)


def traced_sinuses(ex: dict, ct_fossa: np.ndarray, ct_R: np.ndarray, g: NV.Grid | None = None, lum: Lumen | None = None) -> dict:
    """trace_sinuses from each side's jugular bulb (the top of TotalSegmentator's internal jugular vein). It needs
    only the CT and v2's fitted lines, so the tentorial surface (skullbase_v3_tentorium.py) can be built from it before
    the brain is fitted."""
    g = g or NV.Grid()
    bulbs = {}
    for side in ("R", "L"):
        B = ts_points("headneck_bones_vessels/internal_jugular_vein_" + ("right" if side == "R" else "left"), ct_fossa, ct_R)
        bulbs[side] = B[B[:, 2] > B[:, 2].max() - 2].mean(0)
    return trace_sinuses(g, lum or Lumen(g), ex, bulbs)


def trace_sinuses(g: NV.Grid, lum: Lumen, ex: dict, bulb: dict) -> dict:
    """Each side's sigmoid and transverse sinus, traced through this CT's own enhanced lumen (trace_lumen) from the
    jugular bulb (the top of TotalSegmentator's internal jugular vein) to the fitted transverse sinus' medial end, near
    the fitted course; bone (it lies in a groove on it, never through it) costs COST_BONE times more. Split into sigmoid
    and transverse sinus at the point nearest the fitted junction of the two."""
    depth = lum.depth(VENOUS_HU, True)
    out = {}
    for side in ("R", "L"):
        S = np.array(ex["lines"][f"Sigmoid sinus.{side.lower()}"]["runs"][0])[:, :3]
        T = np.array(ex["lines"][f"Transverse sinus.{side.lower()}"]["runs"][0])[:, :3]
        guide = np.vstack([bulb[side], S[::-1], T[::-1]])
        P, rad, rep = trace_lumen(g, depth, guide, bulb[side], T[0], sigma=10.0, corridor=20.0, bone_cost=NV.COST_BONE)
        k = int(np.argmin(np.linalg.norm(P - S[0], axis=1)))
        rad = np.maximum(rad, 1.0)
        out[side] = {"sigmoid": (P[: k + 1], rad[: k + 1]), "transverse": (P[k:], rad[k:]), "report": rep}
    return out


def trace_carotids(g: NV.Grid, lum: Lumen, start: dict, end: dict, guide: dict) -> dict:
    """This patient's internal carotid artery through the carotid canal and the foramen lacerum: traced (trace_lumen)
    through its contrast-filled lumen from the top of TotalSegmentator's cervical carotid to the lowest point of
    TopBrain's carotid label, near the registered OpenEar specimen's carotid (guide). The canal's bone around it is not
    penalised: the lumen is inside it."""
    depth = lum.depth(ARTERIAL_HU, False)
    out = {}
    for side in ("R", "L"):
        G = np.vstack([start[side], guide[side], end[side]])
        P, rad, rep = trace_lumen(g, depth, G, start[side], end[side], sigma=6.0, corridor=10.0, bone_cost=None)
        rep["medianFromSpecimenMm"] = round(float(np.median(cKDTree(guide[side]).query(P)[0])), 1)
        rep.pop("boneCrossedMm")   # the bone mask's thin-bone margin reaches into the contrast-filled canal: says nothing here
        out[side] = {"path": P, "radius": np.maximum(rad, 1.0), "report": rep}
    return out


# ---------------------------------------------------------------- small arteries the CT does not resolve
# the fitted Z-Anatomy branches (Skull base v2) that this angiogram cannot show, each moved to start on this patient's own
# parent vessel (TopBrain's label), or routed through the CT's openings where it crosses bone; drawn as approximate
TOPBRAIN = {"Internal carotid artery": {"R": [4], "L": [6]}, "Basilar artery": {"R": [1], "L": [1]}, "Middle cerebral artery (M1 segment)": {"R": [5], "L": [7]},
            "Vertebral artery": {"R": [23], "L": [24]}, "Ophthalmic artery": {"R": [33], "L": [34]},
            "Superior cerebellar artery": {"R": [25], "L": [26]}}
ANCHORED = [  # name, parent (TopBrain), artery system
    ("Proximal lateral striate branches", "Middle cerebral artery (M1 segment)", "Middle cerebral artery"),
    ("Distal lateral striate branches", "Middle cerebral artery (M1 segment)", "Middle cerebral artery"),
    ("Medial pontine branches of basilar artery", "Basilar artery", "Basilar artery"),
    ("Lateral pontine branches of basilar artery", "Basilar artery", "Basilar artery"),
    ("Anterior spinal artery", "Vertebral artery", "Vertebral artery"),
]
# long branches whose distal course the fit places well (the anterior inferior cerebellar artery's loop at the internal
# acoustic meatus, by the petrous bone): their origin moved onto this patient's parent vessel, the move fading out along
# the first FADE_MM of their course (the fitted line from skullbase_v3_skull.py: v2 leaves it out)
FADED = [("Anterior inferior cerebellar artery", "Basilar artery", "Basilar artery")]
FADE_MM = 15.0
# arteries whose first part this CT labels: the fitted model's course carried on from the label's far end (the end away
# from the basilar artery), its start moved there, the move fading out over FADE_MM (name, Z-Anatomy line, its run, the
# TopBrain label it continues, artery system)
CONTINUED = [("Superior cerebellar artery (fitted course)", "Superior cerebellar artery", 0, "Superior cerebellar artery", "Basilar artery")]
ROUTED_ARTERIES = [  # name, parent (TopBrain, or None), artery system
    ("Anterior ethmoidal artery", "Ophthalmic artery", "Ethmoidal arteries"),
    ("Posterior ethmoidal artery", "Ophthalmic artery", "Ethmoidal arteries"),
    ("Accessory branch of middle meningeal artery", None, "Middle meningeal artery"),
]


# branches that run on the brainstem's surface: after the move onto their parent vessel they are laid onto the fitted
# brainstem (skullbase_v3.hindbrain_clearance with `onto`): a point is drawn onto its surface from as far as it has run
# from the origin, at most this many mm, and none stays inside it. Before November 2026 they kept the fitted model's
# shape, unchanged: the right lateral pontine branches ran 34 mm through the petrous apex, and neither side touched the
# pons (the audit's finding MB-04)
ON_HINDBRAIN = {"Medial pontine branches of basilar artery": 12.0, "Lateral pontine branches of basilar artery": 12.0,
                "Anterior spinal artery": 4.0}
COURSE_STEP_MM = 0.5       # a smoothed course's points are this far apart ...
COURSE_SMOOTH_MM = 1.5     # ... and it is smoothed along its length with a Gaussian this wide (its corners rounded to a
                           # radius of a few tube radii), its ends held over COURSE_ENDS_MM, in COURSE_ROUNDS rounds, each
COURSE_ENDS_MM = 3.0       # followed by the clearance (smoothing can cut a corner back into the hindbrain)
COURSE_ROUNDS = 3
CORNER_MAX_DEG = 95.0      # a corner the last clearing leaves sharper than this is rounded again where it lies (round_corners)
CORNER_REACH_MM = 4.0      # ... the course smoothed within this of it, fading to none at twice that
CORNER_ROUNDS = 30
KINK_SPAN_MM = 2.0         # a corner: the turn between a course's directions this far before and after a point ...
KINK_DEG = 70.0            # ... of more than this
SPUR_DEG = 140.0           # a spur: a turn of more than this, where the line doubles back ...
SPUR_MM = 1.0              # ... its two legs this close to each other


def dense(P: np.ndarray, r: np.ndarray, step: float = COURSE_STEP_MM) -> tuple[np.ndarray, np.ndarray]:
    """A centre line and its radii resampled every `step` mm."""
    d = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    if d[-1] < step:
        return P, r
    t = np.r_[np.arange(0.0, d[-1], step), d[-1]]
    return np.stack([np.interp(t, d, P[:, k]) for k in range(3)], 1), np.interp(t, d, r)


def despur(P: np.ndarray, r: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """A course without its spurs: where the line runs out and back along itself (a turn of more than SPUR_DEG, the two
    legs within SPUR_MM of each other), the excursion is cut out. The fitted model's lines have such whiskers (a side
    twig traced there and back), and a clearing can fold a line onto itself."""
    P, r = dense(np.asarray(P, float), np.asarray(r, float))
    k = int(round(KINK_SPAN_MM / COURSE_STEP_MM))
    for _ in range(40):
        if len(P) < 2 * k + 3:
            break
        a, b = P[k:-k] - P[:-2 * k], P[2 * k:] - P[k:-k]
        c = (a * b).sum(1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-9)
        ang = np.degrees(np.arccos(np.clip(c, -1, 1)))
        # the sharpest turn whose two legs lie together KINK_SPAN_MM from it: a spur's tip (a sharp corner between
        # legs that part is no spur and stays)
        tips = [j for j in np.argsort(-ang) if ang[j] > SPUR_DEG and np.linalg.norm(P[j] - P[j + 2 * k]) <= SPUR_MM]
        if not tips:
            break
        i = int(tips[0]) + k
        n = k
        while i - n - 1 >= 0 and i + n + 1 < len(P) and np.linalg.norm(P[i - n - 1] - P[i + n + 1]) <= SPUR_MM:
            n += 1
        keep = np.r_[np.arange(0, i - n + 1), np.arange(i + n + 1, len(P))]
        P, r = dense(P[keep], r[keep])
    return P, r


def smooth_course(P: np.ndarray, r: np.ndarray, clear=None) -> tuple[np.ndarray, np.ndarray]:
    """A fitted course as a smooth line: resampled every COURSE_STEP_MM, its corners rounded (a Gaussian of
    COURSE_SMOOTH_MM along it, the ends held), then cleared of the hindbrain again; COURSE_ROUNDS times. The fitted
    model's lines have few points and the moves onto this CT put corners in them (up to 106 deg in the anterior
    inferior cerebellar artery: the audit's finding MB-08)."""
    P, r = despur(P, r)
    for _ in range(COURSE_ROUNDS):
        arc = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        w = np.clip(np.minimum(arc, arc[-1] - arc) / COURSE_ENDS_MM, 0, 1)[:, None]
        S = ndimage.gaussian_filter1d(P, COURSE_SMOOTH_MM / COURSE_STEP_MM, axis=0, mode="nearest")
        P = w * S + (1 - w) * P
        if clear is not None:
            P = clear(P, np.maximum(r, 0.3))
        P, r = despur(P, r)        # (resampled; and a clearing can fold the line onto itself)
    # (the last clearing's own corners rounded lightly: the tube may then touch the hindbrain's surface again, by less
    # than the clearance step lifts its surface out)
    arc = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    w = np.clip(np.minimum(arc, arc[-1] - arc) / COURSE_ENDS_MM, 0, 1)[:, None]
    P = w * ndimage.gaussian_filter1d(P, 0.5 * COURSE_SMOOTH_MM / COURSE_STEP_MM, axis=0, mode="nearest") + (1 - w) * P
    return round_corners(P, r)


def round_corners(P: np.ndarray, r: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """A course's sharpest corners rounded where they lie: while it turns by more than CORNER_MAX_DEG at a point (over
    KINK_SPAN_MM before and after, as kinks measures), the course is smoothed along its length (a Gaussian of
    COURSE_SMOOTH_MM) within CORNER_REACH_MM of that point, fading to none at twice that, its ends held; up to
    CORNER_ROUNDS times. The clearing after each smoothing round can leave one sharp corner where the course crosses a
    groove of the hindbrain (the left anterior inferior cerebellar artery turned by 119 deg once the hindbrain was fitted
    round the fourth ventricle); the course is not cleared again after this (skullbase_v3_clearance.py lifts its tube's
    surface out where it then touches)."""
    k = int(round(KINK_SPAN_MM / COURSE_STEP_MM))
    for _ in range(CORNER_ROUNDS):
        P, r = dense(P, r)                  # (evenly spaced, as kinks measures it)
        if len(P) < 2 * k + 1:
            break
        a, b = P[k:-k] - P[:-2 * k], P[2 * k:] - P[k:-k]
        c = (a * b).sum(1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-9)
        ang = np.degrees(np.arccos(np.clip(c, -1, 1)))
        if ang.max() <= CORNER_MAX_DEG:
            break
        arc = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        at = arc[k + int(np.argmax(ang))]
        w = np.clip(2 - np.abs(arc - at) / CORNER_REACH_MM, 0, 1) * np.clip(np.minimum(arc, arc[-1] - arc) / COURSE_ENDS_MM, 0, 1)
        S = ndimage.gaussian_filter1d(P, COURSE_SMOOTH_MM / COURSE_STEP_MM, axis=0, mode="nearest")
        P = w[:, None] * S + (1 - w[:, None]) * P
    return P, r


def kinks(P: np.ndarray) -> dict:
    """A course's corners: how many points turn by more than KINK_DEG between the directions KINK_SPAN_MM before and
    after them, and the sharpest turn (deg)."""
    P, _ = dense(np.asarray(P, float), np.zeros(len(P)))
    k = int(round(KINK_SPAN_MM / COURSE_STEP_MM))
    if len(P) < 2 * k + 1:
        return {"cornersOver70": 0, "sharpestDeg": 0.0}
    a, b = P[k:-k] - P[:-2 * k], P[2 * k:] - P[k:-k]
    c = (a * b).sum(1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-9)
    ang = np.degrees(np.arccos(np.clip(c, -1, 1)))
    # (a corner is counted once: runs of points over the limit are one corner)
    over = ang > KINK_DEG
    n = int((over & ~np.r_[False, over[:-1]]).sum())
    return {"cornersOver70": n, "sharpestDeg": round(float(ang.max()), 0), "lengthMm": round(float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum()), 1)}


def topbrain_surface(parent: str, side: str, ct_fossa, ct_R) -> np.ndarray:
    lab = nib.load(ROOT / "data" / "raw" / "topbrain" / "topcow_ct_011.nii.gz")
    L = np.asanyarray(lab.dataobj)
    m = np.isin(L, TOPBRAIN[parent][side])
    edge = m & ~ndimage.binary_erosion(m)
    return (nib.affines.apply_affine(lab.affine, np.argwhere(edge)) - ct_fossa) @ ct_R


def small_arteries(g: NV.Grid, ex: dict, ct_fossa, ct_R, clear=None) -> dict:
    """{(name, side): {"runs": [(P, r)], "system", "how", "moved"}}"""
    out = {}
    cache = {}

    def surf(parent, side):
        if (parent, side) not in cache:
            cache[(parent, side)] = cKDTree(topbrain_surface(parent, side, ct_fossa, ct_R))
        return cache[(parent, side)]
    for name, parent, system in ANCHORED:
        for side in ("R", "L"):
            runs, moves = [], []
            for r in ex["lines"][f"{name}.{side.lower()}"]["runs"]:
                R = np.array(r)
                if len(R) < 2:
                    continue
                t = surf(parent, side)
                ends = [0, len(R) - 1]
                d = [t.query(R[e, :3])[0] for e in ends]
                origin = ends[int(np.argmin(d))]
                shift = t.data[t.query(R[origin, :3])[1]] - R[origin, :3]
                Pn, rn = R[:, :3] + shift, R[:, 3]
                if clear is not None and name in ON_HINDBRAIN:
                    # laid onto the fitted brainstem, from its origin on
                    if origin != 0:
                        Pn, rn = Pn[::-1], rn[::-1]
                    Pn, rn = dense(Pn, rn)
                    arc = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(Pn, axis=0), axis=1))]
                    Pn = clear(Pn, np.maximum(rn, 0.3), onto=np.minimum(arc, ON_HINDBRAIN[name]))
                    Pn, rn = smooth_course(Pn, rn, clear)
                runs.append((Pn, rn))
                moves.append(float(np.linalg.norm(shift)))
            on = clear is not None and name in ON_HINDBRAIN
            out[(name, side)] = {"runs": runs, "system": system, "moved": round(float(np.median(moves)), 1), "parent": parent,
                                 "how": (f"each branch moved to start on this patient's {parent.lower()} (TopBrain's label), then laid onto the fitted "
                                         f"brainstem's surface (drawn onto it from up to {ON_HINDBRAIN[name]:g} mm away, none of it left inside) and smoothed"
                                         if on else
                                         f"each branch moved, unchanged in shape, to start on this patient's {parent.lower()} (TopBrain's label)"),
                                 **({"kinks": [kinks(P_) for P_, _ in runs]} if on else {})}
    for name, parent, system in FADED:
        for side in ("R", "L"):
            key = f"{name}.{side.lower()}"
            if key not in ex["lines"]:
                continue
            R = np.vstack([np.array(r) for r in ex["lines"][key]["runs"] if len(r) > 1])
            t = surf(parent, side)
            if t.query(R[-1, :3])[0] < t.query(R[0, :3])[0]:
                R = R[::-1]
            shift = t.data[t.query(R[0, :3])[1]] - R[0, :3]
            arc = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(R[:, :3], axis=0), axis=1))]
            f = np.clip(1 - arc / FADE_MM, 0, 1)
            f = f * f * (3 - 2 * f)                 # smooth
            P = R[:, :3] + f[:, None] * shift
            route = getattr(clear, "route", clear)     # (the fitted cerebellar arteries: re-drawn round the hindbrain, vessel_route.py)
            unrouted = smooth_course(P, R[:, 3])
            P, rr = smooth_course(route(P, R[:, 3]) if route else P, R[:, 3], route)
            out[(name, side)] = {"runs": [(P, rr)], "unrouted": [unrouted], "system": system,
                                 "moved": round(float(np.linalg.norm(shift)), 1), "parent": parent,
                                 "how": f"its origin moved onto this patient's {parent.lower()} (TopBrain's label), the move fading out "
                                        f"over its first {FADE_MM:.0f} mm, the rest where the fit puts it; its corners rounded",
                                 "kinks": [kinks(P)]}
    for name, line, run, parent, system in CONTINUED:
        for side in ("R", "L"):
            key = f"{line}.{side.lower()}"
            if key not in ex["lines"]:
                continue
            R = np.array(ex["lines"][key]["runs"][run], float)
            stub, bas = surf(parent, side).data, surf("Basilar artery", side)
            end = stub[int(np.argmax(bas.query(stub)[0]))]          # the label's far end
            if bas.query(R[-1, :3])[0] < bas.query(R[0, :3])[0]:
                R = R[::-1]
            k = int(np.argmin(np.linalg.norm(R[:, :3] - end, axis=1)))
            R = R[k:]
            shift = end - R[0, :3]
            arc = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(R[:, :3], axis=0), axis=1))]
            f = np.clip(1 - arc / FADE_MM, 0, 1)
            f = f * f * (3 - 2 * f)
            P = R[:, :3] + f[:, None] * shift
            route = getattr(clear, "route", clear)     # (the fitted cerebellar arteries: re-drawn round the hindbrain, vessel_route.py)
            unrouted = smooth_course(P, R[:, 3])
            P, rr = smooth_course(route(P, R[:, 3]) if route else P, R[:, 3], route)
            out[(name, side)] = {"runs": [(P, rr)], "unrouted": [unrouted], "system": system,
                                 "moved": round(float(np.linalg.norm(shift)), 1), "parent": parent,
                                 "how": f"carried on from the far end of this patient's {parent.lower()} as TopBrain labels it (its first "
                                        f"part), the start moved there and the move fading out over {FADE_MM:.0f} mm; its corners rounded",
                                 "kinks": [kinks(P)]}
    for name, parent, system in ROUTED_ARTERIES:
        for side in ("R", "L"):
            R = np.vstack([np.array(r) for r in ex["lines"][f"{name}.{side.lower()}"]["runs"] if len(r) > 1])
            F = R[:, :3]
            start, end = F[0], F[-1]
            if parent:
                t = surf(parent, side)
                if t.query(F[-1])[0] < t.query(F[0])[0]:
                    F, R = F[::-1], R[::-1]
                start = t.data[t.query(F[0])[1]]
                end = F[-1]
            P = NV.route(g, F, start, end)
            if P is None:
                continue
            out[(name, side)] = {"runs": [(P, np.full(len(P), max(float(np.median(R[:, 3])), 0.3)))], "system": system,
                                 "moved": round(float(cKDTree(F).query(P)[0].max()), 1), "parent": parent,
                                 "how": ("from this patient's " + parent.lower() + " (TopBrain's label), " if parent else "")
                                        + "routed through the CT near its fitted course, crossing bone only through an opening"}
    return out
