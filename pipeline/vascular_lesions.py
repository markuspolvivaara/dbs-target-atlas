"""Vascular section: the lesions, drawn by rule onto this CT angiogram's vessels and the fitted brain (vascular_build.py).

Every lesion is a drawing, not a patient's: its place is chosen to show the type (the sites where saccular aneurysms are
commonest, an arteriovenous malformation of each Spetzler-Martin grade's make-up, a dural fistula at the transverse-sigmoid
junction, direct and indirect carotid-cavernous fistulas), its shape and size are illustrative, and its vessels join
this CT's own where they would.

  Aneurysms: saccular ones where this CT's arteries meet (the anterior communicating artery; the internal carotid at the
  posterior communicating and ophthalmic arteries; the middle cerebral bifurcation; the basilar tip; the vertebral artery
  at the PICA), each a dome on a neck, joined smoothly (an implicit surface); a fusiform one on the basilar trunk (the
  whole circumference widened over a length, no neck); a blister on the internal carotid's dorsal wall.
  Arteriovenous malformations: a nidus drawn as a network (after Jain 2019's theoretical model): tortuous plexiform
  vessels between junctions in an irregular, lobulated envelope of the chosen greatest diameter, a compartment for each
  feeder and larger fistulous channels from a feeder to a draining vein; compact (clear margins) or diffuse (brain left
  between its vessels, margins unravelled: Wu 2024). Feeders from the nearest of this CT's arteries that supply that
  territory, dilated, branching into their compartments; tortuous draining veins to this CT's sinuses: superficial
  (superior sagittal or transverse sinus) or deep (the vein of Galen, straight sinus).
  Dural fistula: feeders from this CT's middle meningeal artery and an occipital artery branch drawn through the bone,
  the fistula on the right transverse-sigmoid junction's wall; drainage into the sinus (on to the jugular vein, and back
  along the transverse sinus) and back into a cortical vein over the temporal lobe.
  Carotid-cavernous fistulas: direct, the cavernous carotid opening into the sinus; indirect, small dural branches of
  the carotid (in the sinus) and of the external carotid (through the foramina ovale and spinosum) feeding its wall.
"""
from __future__ import annotations

import json

import numpy as np
from scipy.spatial import cKDTree

import vascular_build as VB

RNG = np.random.default_rng(7)


# ---------------------------------------------------------------- geometry helpers
def catmull(P: np.ndarray, step: float = 0.5, closed: bool = False) -> np.ndarray:
    """A smooth curve through points (centripetal-ish uniform Catmull-Rom), resampled every `step` mm."""
    P = np.asarray(P, float)
    Q = np.vstack([P[-1], P, P[0], P[1]]) if closed else np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        n = max(2, int(np.linalg.norm(p2 - p1) / (step / 3)))
        for t in np.linspace(0, 1, n, endpoint=False):
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(Q[-2] if not closed else Q[1])
    out = np.array(out)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]
    s = np.arange(0, d[-1], step)
    return np.stack([np.interp(s, d, out[:, k]) for k in range(3)], 1)


def tube(P: np.ndarray, r: np.ndarray, sides: int = 8) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """A tube round a centre line with a radius per point, closed with caps: positions, normals, triangles, and each
    vertex's centre-line index."""
    r = np.broadcast_to(np.asarray(r, float), (len(P),))
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    a = np.array([1.0, 0, 0]) if abs(T[0, 0]) < 0.9 else np.array([0, 1.0, 0])
    N = [np.cross(T[0], a) / np.linalg.norm(np.cross(T[0], a))]
    for i in range(1, len(P)):
        n = N[-1] - T[i] * np.dot(N[-1], T[i])
        ln = np.linalg.norm(n)
        N.append(n / ln if ln > 1e-9 else N[-1])
    N = np.array(N)
    B = np.cross(T, N)
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    dirs = np.cos(ang)[None, :, None] * N[:, None, :] + np.sin(ang)[None, :, None] * B[:, None, :]
    pos = np.vstack([(P[:, None, :] + r[:, None, None] * dirs).reshape(-1, 3), P[[0, -1]]])
    nrm = np.vstack([dirs.reshape(-1, 3), -T[0], T[-1]])
    idx = np.r_[np.repeat(np.arange(len(P)), sides), 0, len(P) - 1]
    tris = []
    for i in range(len(P) - 1):
        for k in range(sides):
            a_, b_ = i * sides + k, i * sides + (k + 1) % sides
            tris += [[a_, b_, b_ + sides], [a_, b_ + sides, a_ + sides]]
    c0, c1 = len(P) * sides, len(P) * sides + 1
    for k in range(sides):
        tris += [[c0, (k + 1) % sides, k], [c1, (len(P) - 1) * sides + k, (len(P) - 1) * sides + (k + 1) % sides]]
    return pos, nrm, np.array(tris), idx


def implicit_mesh(sdf, lo: np.ndarray, hi: np.ndarray, step: float = 0.15):
    """The zero surface of a signed distance function on a box (marching cubes): positions, triangles."""
    from skimage.measure import marching_cubes
    ax = [np.arange(lo[k], hi[k] + step, step) for k in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing="ij"), -1)
    vol = sdf(G.reshape(-1, 3)).reshape(G.shape[:3])
    v, f, _, _ = marching_cubes(vol, 0.0, spacing=(step, step, step))
    v = v + lo
    # wound outward whatever marching_cubes' convention is: the closed surface must enclose a positive volume. (Its
    # faces were turned round here unconditionally, which left every sac, fistula and clip inside out: lit and culled
    # from the wrong side.)
    c = v.mean(0)
    if np.einsum("ij,ij->i", v[f[:, 0]] - c, np.cross(v[f[:, 1]] - c, v[f[:, 2]] - c)).sum() < 0:
        f = f[:, ::-1]
    return v, f.copy()


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def capsule(P, a, b, r):
    pa, ba = P - a, b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return np.linalg.norm(pa - h[:, None] * ba, axis=1) - r


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) + 1e-12)


# ---------------------------------------------------------------- this CT's vessels
class Vessels:
    """The normal vessels by (name, side) with their arrival times, for finding sites and timing what joins them."""

    def __init__(self, vessels: list[dict], t_art: dict, t_ven: dict):
        self.mesh, self.t = {}, {}
        for v in vessels:
            for n, (P, T) in v["nodes"].items():
                self.mesh[(v["name"], n)] = (P, T)
                self.t[(v["name"], n)] = (t_art if v["category"] == "artery" else t_ven)[(v["name"], n)]

    def get(self, name: str, side: str):
        for s in (side, "R", "L"):
            if (name, s) in self.mesh:
                return self.mesh[(name, s)], self.t[(name, s)]
        raise KeyError(name)

    def nearest(self, name: str, side: str, p: np.ndarray) -> tuple[np.ndarray, float, np.ndarray]:
        """The vessel's vertex nearest p, its arrival and outward normal."""
        (P, T), t = self.get(name, side)
        i = int(np.argmin(np.linalg.norm(P - p, axis=1)))
        return P[i], float(t[i]), VB.normals(P, T)[i]

    def contact(self, a: str, b: str, side: str) -> np.ndarray:
        """Where two vessels meet: the middle of the closest pairs of their vertices."""
        (Pa, _), _ = self.get(a, side)
        (Pb, _), _ = self.get(b, side)
        d, j = cKDTree(Pb).query(Pa)
        k = np.argsort(d)[:30]
        return (Pa[k] + Pb[j[k]]) / 2

    def axis(self, name: str, side: str, p: np.ndarray, reach: float = 6.0) -> np.ndarray:
        (P, _), _ = self.get(name, side)
        Q = P[np.linalg.norm(P - p, axis=1) < reach]
        return np.linalg.svd(Q - Q.mean(0), full_matrices=False)[2][0]


# ---------------------------------------------------------------- this CT's bone round a lesion
BONE_FREE_SHARE = 0.10    # a dome with more than this share of its surface in this CT's bone is sited afresh:
SITE_REACH_MM = 5.0       # on its artery's wall within this of the site, where a dome drawn the same way has the least
#                           of its surface in bone (the nearest such point)
NIDUS_BONE_MM = 2.5       # a nidus's junctions are kept this far inside the cranial cavity (a junction's knot and its
#                           vessels' bends reach about 2 mm from it)
NIDUS_SPREAD_MM = 6.0     # ... a junction's move shared with its neighbours (a Gaussian), so that the network keeps its
#                           spacing and is not flattened against the bone
NIDUS_ROUNDS = 60


class Bone:
    """This CT's bone over a box (skullbase_v3_endonasal.ct_grid, as Skull base v3 draws it), for a lesion drawn by rule
    to keep out of (the site audit's MB-19: the ophthalmic aneurysm's dome lay 41 % in the bone over it, the grade III
    AVM's nidus 19 %, up to 6.6 mm deep)."""

    def __init__(self, lo: np.ndarray, hi: np.ndarray):
        import skullbase_v3_endonasal as ENDO
        from scipy import ndimage
        self.nd = ndimage
        g = ENDO.ct_grid(tuple((float(a), float(b)) for a, b in zip(lo, hi)))
        self.lo, self.step = np.asarray(lo, float), float(ENDO.GRID_MM)
        self.bone = g["bone"].reshape(g["shape"]) >= ENDO.FIELD_ISO

    def at(self, F: np.ndarray, P: np.ndarray) -> np.ndarray:
        return self.nd.map_coordinates(F, ((P - self.lo) / self.step).T, order=1, mode="nearest")

    def share(self, P: np.ndarray) -> float:
        """The share of points that lie in bone."""
        return float((self.at(self.bone.astype(np.float32), P) > 0.5).mean())

    def into_cavity(self, P: np.ndarray, inside: np.ndarray, margin: float) -> tuple[np.ndarray, int]:
        """Points moved to lie `margin` inside the space that holds `inside` (the cranial cavity: the part of the box
        outside bone that is joined to that point): each one short of it is pushed the shortest way in, its neighbours
        with it (a normalised Gaussian, NIDUS_SPREAD_MM), in rounds. Returns the points and how many were short."""
        lab, _ = self.nd.label(~self.bone)
        k = lab[tuple(np.clip(np.rint((inside - self.lo) / self.step).astype(int), 0, np.array(self.bone.shape) - 1))]
        cav = lab == k if k else ~self.bone
        depth = (self.nd.distance_transform_edt(cav, sampling=self.step) - self.nd.distance_transform_edt(~cav, sampling=self.step)).astype(np.float32)
        grad = [self.nd.gaussian_filter(x, 1.0) for x in np.gradient(depth, self.step)]
        X = P.copy()
        first = self.at(depth, X) < margin
        w = np.exp(-((P[:, None] - P[None]) ** 2).sum(2) / (2 * NIDUS_SPREAD_MM ** 2))
        for _ in range(NIDUS_ROUNDS):
            short = margin - self.at(depth, X)
            need = short > 0
            if not need.any():
                break
            g = np.stack([self.at(gg, X[need]) for gg in grad], 1)
            D = np.zeros_like(X)
            D[need] = g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9) * (short[need] + 0.1)[:, None]
            X = X + (w[:, need] @ D[need]) / np.maximum(w[:, need].sum(1), 1.0)[:, None]
        return X, int(first.sum())


def sphere_points(n: int = 300) -> np.ndarray:
    """Points spread evenly over the unit sphere (a Fibonacci lattice)."""
    i = np.arange(n) + 0.5
    ph, th = np.arccos(1 - 2 * i / n), np.pi * (1 + 5 ** 0.5) * i
    return np.c_[np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)]


def clear_of_bone(Pp: np.ndarray, Np: np.ndarray, i: int, direction, R: float, rn: float) -> tuple[int, dict]:
    """Where on its artery's wall a dome is drawn, kept out of this CT's bone: at vertex i itself where at most
    BONE_FREE_SHARE of the dome's surface lies in bone; otherwise at the wall vertex within SITE_REACH_MM of it where
    the dome, pointing as `direction` gives it there, has the least of its surface in bone (the nearest of those that
    do equally). The ophthalmic aneurysm's site lay under the anterior clinoid process, 46 % of its dome in it."""
    base = Pp[i]
    bone = Bone(base - SITE_REACH_MM - 2 * R - rn - 4, base + SITE_REACH_MM + 2 * R + rn + 4)
    U = sphere_points()
    share = lambda j: bone.share(Pp[j] + direction(Pp[j], Np[j]) * (R + 0.6 * rn) + R * U)
    s0 = share(i)
    if s0 <= BONE_FREE_SHARE:
        return i, {}
    dist = np.linalg.norm(Pp - base, axis=1)
    near = np.nonzero(dist < SITE_REACH_MM)[0]
    j = int(min(near, key=lambda k: (round(share(k), 2), dist[k])))
    return j, {"movedFromBoneMm": round(float(dist[j]), 1), "inBoneBefore": round(s0, 2), "inBone": round(share(j), 2)}


# ---------------------------------------------------------------- aneurysms
ANEURYSMS = [  # id, name, parent, branch (None: its tip), side, dome radius, neck radius, how the dome points
    ("acom", "Anterior communicating artery aneurysm", "Anterior communicating artery", None, "R", 3.0, 1.6, "anterior"),
    ("pcom", "Posterior communicating artery aneurysm", "Internal carotid artery", "Posterior communicating artery", "R", 3.5, 1.9, "out"),
    ("mca", "Middle cerebral artery bifurcation aneurysm", "Middle cerebral artery (M1 segment)", "Middle cerebral artery (M2 segment)", "R", 3.5, 2.0, "along"),
    ("basilar", "Basilar tip aneurysm", "Basilar artery", None, "R", 4.0, 2.2, "along"),
    ("ophthalmic", "Ophthalmic segment (paraclinoid) aneurysm", "Internal carotid artery", "Ophthalmic artery", "L", 3.5, 2.0, "up"),
    ("pica", "Vertebral artery–PICA aneurysm", "Vertebral artery", "Posterior inferior cerebellar artery", "L", 2.5, 1.4, "out"),
]


def saccular(V: Vessels, parent, branch, side, R, rn, how) -> tuple[np.ndarray, np.ndarray, np.ndarray, float, dict]:
    (Pp, Tp), tp = V.get(parent, side)
    if branch:
        site = V.contact(parent, branch, side).mean(0)
    elif parent == "Basilar artery":
        site = Pp[np.argmax(Pp[:, 2])]
    else:
        site = Pp.mean(0)
    i = int(np.argmin(np.linalg.norm(Pp - site, axis=1)))
    Np = VB.normals(Pp, Tp)

    def direction(base, n0):
        if how == "along":              # on the line of the inflow: from the parent 8-15 mm back, on through the site
            dd = np.linalg.norm(Pp - base, axis=1)
            back = Pp[(dd > 8) & (dd < 15)]
            return unit(base - (back.mean(0) if len(back) else Pp.mean(0)))
        if how == "anterior":
            return unit(np.array([0.0, 1.0, 0.4]))
        if how == "up":
            return unit(n0 + np.array([0, 0, 1.0]))
        ax = V.axis(parent, side, base)
        return unit(n0 - (n0 @ ax) * ax)
    i, moved = clear_of_bone(Pp, Np, i, direction, R, rn)
    base, d = Pp[i], direction(Pp[i], Np[i])
    centre = base + d * (R + 0.6 * rn)

    def sdf(P):
        return smin(np.linalg.norm(P - centre, axis=1) - R, capsule(P, base - d * rn * 0.6, centre, rn), 1.0)
    lo, hi = np.minimum(base, centre) - R - 2.5, np.maximum(base, centre) + R + 2.5
    v, f = implicit_mesh(sdf, lo, hi)
    t0 = float(tp[i])
    arr = t0 + 0.05 + np.clip((v - base) @ d, 0, None) / 200.0
    return v, f, arr, t0, {"siteMm": np.round(base, 1).tolist(), "domeDiameterMm": 2 * R, "neckMm": round(2 * rn, 1),
                           "direction": np.round(d, 2).tolist(), **moved}


def fusiform(V: Vessels) -> tuple:
    """The basilar trunk widened all round over FUSI_LEN_MM: a tube on its centre line (slices along its axis), its radius
    swelling to FUSI_GAIN times the artery's own."""
    (P, T), t = V.get("Basilar artery", "R")
    ax = np.linalg.svd(P - P.mean(0), full_matrices=False)[2][0]
    ax = ax if ax[2] > 0 else -ax
    s = (P - P.mean(0)) @ ax
    cs, rs, ts = [], [], []
    for x in np.arange(s.min() + 2, s.max() - 2, 0.5):
        k = np.abs(s - x) < 0.6
        if k.sum() < 6:
            continue
        c = P[k].mean(0)
        cs.append(c); rs.append(float(np.median(np.linalg.norm(P[k] - c, axis=1)))); ts.append(float(t[k].mean()))
    C, r0, tt = np.array(cs), np.array(rs), np.array(ts)
    mid = len(C) // 2
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    u = (arc - arc[mid]) / (FUSI_LEN_MM / 2)
    bump = np.clip(1 - u ** 2, 0, None) ** 1.5
    R = r0 * (1 + (FUSI_GAIN - 1) * bump)
    sel = bump > 0.02
    pos, nrm, tri, idx = tube(C[sel], R[sel], 16)
    return pos, tri, tt[sel][idx] + 0.05, {"lengthMm": FUSI_LEN_MM, "widestMm": round(float(2 * R.max()), 1),
                                            "arteryMm": round(float(2 * np.median(r0)), 1)}


FUSI_LEN_MM = 12.0
FUSI_GAIN = 2.2
BLISTER_MM = (1.3, 1.6)    # the blister's base radius and height (illustrative)


def blister(V: Vessels) -> tuple:
    """A broad-based bleb on the right internal carotid's dorsal (upper) wall, just past the ophthalmic artery."""
    (P, T), t = V.get("Internal carotid artery", "R")
    site0 = V.contact("Internal carotid artery", "Ophthalmic artery", "R").mean(0)
    N = VB.normals(P, T)
    near = np.linalg.norm(P - site0, axis=1) < 7
    cand = np.nonzero(near & (N[:, 2] > 0.6))[0]
    i = int(cand[np.argmax(P[cand, 2])]) if len(cand) else int(np.argmin(np.linalg.norm(P - site0, axis=1)))
    base, n = P[i], N[i]
    rb, hb = BLISTER_MM
    centre = base + n * (hb - rb * 0.6)

    def sdf(Q):
        e = (Q - centre) / np.array([rb, rb, rb])
        return smin(np.linalg.norm(e, axis=1) * rb - rb, np.linalg.norm(Q - base, axis=1) - 0.6, 0.8)
    v, f = implicit_mesh(sdf, np.minimum(base, centre) - 3, np.maximum(base, centre) + 3, 0.1)
    return v, f, np.full(len(v), float(t[i]) + 0.05), {"siteMm": np.round(base, 1).tolist(), "baseMm": 2 * rb, "heightMm": hb}


# ---------------------------------------------------------------- arteriovenous malformations
AVMS = [
    # id, name, where (lobe, side, rule), nidus diameter (mm), feeders [(vessel, side)], drainage [(vessel, side, kind)],
    # Spetzler-Martin points (size, eloquence, deep drainage)
    ("avm1", "AVM, Spetzler–Martin grade I", ("frontal", "R", "pole"), 22.0,
     [("Anterior cerebral artery (A3)", "R")], [("Superior sagittal sinus", "R", "superficial")], (1, 0, 0)),
    ("avm3", "AVM, Spetzler–Martin grade III", ("frontal", "L", "central"), 42.0,
     [("Middle cerebral artery (M3 segment)", "L"), ("Middle cerebral artery (M3 segment)", "L")],
     [("Superior sagittal sinus", "L", "superficial"), ("Superior sagittal sinus", "L", "superficial")], (2, 1, 0)),
    ("avm5", "AVM, Spetzler–Martin grade V", ("occipital", "R", "deep"), 64.0,
     [("Posterior cerebral artery (P3–P4)", "R"), ("Posterior cerebral artery (P3–P4)", "R"), ("Middle cerebral artery (M3 segment)", "R")],
     [("Great cerebral vein (of Galen)", "R", "deep"), ("Straight sinus", "R", "deep"), ("Superior sagittal sinus", "R", "superficial")], (3, 1, 1)),
]
NIDUS_SPEED = 200.0    # mm/s through the nidus (illustrative)
FEEDER_SPEED = 400.0   # mm/s along a feeder (illustrative: a high-flow shunt)
NIDUS_MIDLINE_MM = 4.0  # a nidus is kept this far off the midline, in its own hemisphere
CENTRAL_X_MM = 38.0    # the sensorimotor AVM's place on the central sulcus: this far from the midline (illustrative)
CENTRAL_BAND_MM = 3.0  # ... within this


class Brain:
    def __init__(self):
        self.lobes = {}
        for it in VB.v3_manifest()["structures"]:
            if it.get("category") == "brain":
                nodes = VB.read_glb(VB.DATA / it["file"].replace("assets/", ""))
                for s, (P, T) in nodes.items():
                    self.lobes[(it["name"].split()[0].lower(), s)] = (P, VB.normals(P, T))
        self.all = np.vstack([P for P, _ in self.lobes.values()])
        self.centre = self.all.mean(0)

    def site(self, lobe: str, side: str, rule: str) -> tuple[np.ndarray, np.ndarray]:
        """A cortical point and its outward normal: the frontal pole; the lateral convexity at the central sulcus (the
        frontal lobe's border with the parietal, CENTRAL_X_MM from the midline: the sensorimotor cortex); the occipital
        lobe's middle."""
        P, N = self.lobes[(lobe, side)]
        if rule == "pole":
            i = int(np.argmax(P[:, 1]))
        elif rule == "central":
            Pp, _ = self.lobes[("parietal", side)]
            d = cKDTree(Pp).query(P)[0]
            k = np.nonzero(d < 2.5)[0]
            k = k[N[k] @ np.array([np.sign(P[k, 0]).mean(), 0, 0.5]) > 0.3]     # (the outer, convex surface)
            # the highest of the border's points at that distance from the midline: on the convexity. (The single nearest
            # one can lie down in the sulcus, 30 mm lower, and which it is turned on a millimetre of the brain's fit)
            band = k[np.abs(np.abs(P[k, 0]) - CENTRAL_X_MM) <= CENTRAL_BAND_MM]
            i = int(band[np.argmax(P[band, 2])]) if len(band) else int(k[np.argmin(np.abs(np.abs(P[k, 0]) - CENTRAL_X_MM))])
        else:
            c = P.mean(0)
            i = int(np.argmin(np.linalg.norm(P - c, axis=1)))
        return P[i], N[i]


NIDUS_JUNCTIONS = 260     # junctions in a nidus network (illustrative; Jain 2019's model: 97 vessels)
PLEXI_R_MM = 0.5          # a plexiform nidus vessel's radius (Jain 2019's model: 0.05 cm)
FISTULA_R_MM = 1.0        # an intranidal fistula's radius (Jain 2019's model: 0.10 cm)
FISTULA_SPEED = 600.0     # mm/s through an intranidal fistula (illustrative: faster than the plexiform vessels)
DIFFUSE_HOLES = 8         # pockets of brain left in a diffuse nidus (illustrative)
SURFACE_MM = 1.5          # a cortical nidus is kept this far under the cortex at its site


def extent(X: np.ndarray) -> float:
    """The greatest diameter of a point cloud (over its convex hull)."""
    from scipy.spatial import ConvexHull
    from scipy.spatial.distance import pdist
    return float(pdist(X[ConvexHull(X).vertices]).max())


def icosphere(c: np.ndarray, r: float) -> tuple[np.ndarray, np.ndarray]:
    t = (1 + 5 ** 0.5) / 2
    v = np.array([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
                  [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], float)
    f = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6],
                  [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    return c + r * v / np.linalg.norm(v, axis=1, keepdims=True), f


def tortuous(a: np.ndarray, b: np.ndarray, amount: float, step: float) -> np.ndarray:
    """A winding vessel from a to b: two middle points pushed off the straight line by `amount` of its length."""
    L = np.linalg.norm(b - a)
    d = unit(b - a)
    def off():
        q = RNG.normal(size=3)
        return unit(q - (q @ d) * d) * amount * L * RNG.uniform(0.5, 1.0)
    return catmull(np.array([a, a + (b - a) / 3 + off(), a + 2 * (b - a) / 3 + off(), b]), step)


class Nidus:
    """A nidus drawn as a network (after Jain 2019's theoretical model), not a patient's: junctions scattered through an
    irregular, lobulated envelope scaled to the chosen greatest diameter, each linked to its nearest neighbours by a
    tortuous plexiform vessel; a lobe (a compartment) for each feeder, the links between compartments fewer; fistulous
    channels of larger calibre straight from a feeder's entry to a draining vein's exit. Compact: the lobes merged and the
    margins clear; diffuse: the lobes apart, pockets of brain left between the vessels and stray vessels unravelled off
    the margins (Wu 2024's definition). Kept in its own hemisphere (NIDUS_MIDLINE_MM off the midline) and, for a cortical
    nidus, under the cortex at its site."""

    def __init__(self, centre, dia, side, feed_dirs, diffuse, surface=None, axis=None):
        self.centre, self.diffuse = centre, diffuse
        self.sgn, self.surface = (1.0 if side == "R" else -1.0), surface
        R = dia / 2
        spread = 0.8 if diffuse else 0.45
        dirs = [unit(f) for f in feed_dirs] + [unit(RNG.normal(size=3)) for _ in range(3)]
        if axis is not None:              # stretched along an axis (a deep nidus: from the cortex towards the deep veins)
            dirs += [unit(axis), unit(-axis)]
        lobes = []
        for i, d in enumerate(dirs):
            d = unit(d + 0.35 * RNG.normal(size=3))
            Q = np.linalg.qr(RNG.normal(size=(3, 3)))[0]
            a = R * RNG.uniform(0.28, 0.5, 3) * (0.85 if diffuse else 1.0)
            a[RNG.integers(3)] *= RNG.uniform(1.3, 1.9)           # (each lobe drawn out one way)
            lobes.append((d * R * spread * RNG.uniform(0.7, 1.15), Q, a, i < len(feed_dirs)))
        waves = [(unit(RNG.normal(size=3)) * RNG.uniform(1.2, 3.0) / R, RNG.uniform(0, 2 * np.pi)) for _ in range(5)]
        lobe_m = lambda X: np.array([np.linalg.norm(((X - c) @ Q) / a, axis=1) for c, Q, a, _ in lobes])
        box = np.abs(np.array([c for c, *_ in lobes])).max() + R
        X = RNG.uniform(-box, box, (80000, 3))
        X = X[lobe_m(X).min(0) - 1 + 0.45 * sum(np.sin(X @ w + ph) for w, ph in waves) / len(waves) < 0]
        if diffuse:
            for h in X[RNG.choice(len(X), DIFFUSE_HOLES, replace=False)]:
                X = X[np.linalg.norm(X - h, axis=1) > R * RNG.uniform(0.2, 0.3)]
        # scale about the centre so that what the clamps leave has the chosen greatest diameter
        S = 1.0
        for _ in range(6):
            f = dia / extent(self.clamp(X))
            X, S = X * f, S * f
        X = self.clamp(X)
        # junctions: about NIDUS_JUNCTIONS of them, apart by a spacing that varies through the nidus (denser clusters,
        # sparser stretches: a Poisson-disc pick)
        vol = len(X) / 80000 * (2 * box * S) ** 3
        gap = (0.7 * vol / NIDUS_JUNCTIONS) ** (1 / 3)
        dens = [(unit(RNG.normal(size=3)) * RNG.uniform(2.0, 4.0) / dia, RNG.uniform(0, 2 * np.pi)) for _ in range(4)]
        field = 1 + 0.35 * sum(np.sin(X @ w + ph) for w, ph in dens) / len(dens)
        order = RNG.permutation(len(X))
        for _ in range(4):                 # (the spacing set again until the count is near NIDUS_JUNCTIONS)
            local, J = gap * field, []
            for i in order:
                if not J or np.min(np.linalg.norm(np.array(J) - X[i], axis=1)) >= local[i]:
                    J.append(X[i])
            if 0.85 < len(J) / NIDUS_JUNCTIONS < 1.2:
                break
            gap *= (len(J) / NIDUS_JUNCTIONS) ** (1 / 3)
        J = np.array(J)
        if diffuse:                        # unravelled margins: stray junctions off the envelope's edge
            rr = np.linalg.norm(J, axis=1)
            edge = J[rr > np.percentile(rr, 80)]
            S = edge[RNG.choice(len(edge), max(6, len(edge) // 4), replace=False)]
            S = S + S / np.linalg.norm(S, axis=1, keepdims=True) * RNG.uniform(0.6, 1.6, (len(S), 1)) * gap
            J = np.vstack([J, self.clamp(S)])
            J = J * min(1.0, dia / extent(J))       # (shrunk back to the chosen diameter: towards the centre, inside the clamps)
        self.gap, self.J = gap, J + centre
        fl = [k for k, l in enumerate(lobes) if l[3]]
        self.comp = np.argmin(lobe_m(J)[fl], axis=0)
        d, nb = cKDTree(J).query(J, 4)
        E = set()
        for i in range(len(J)):
            for dd, j in zip(d[i, 1:], nb[i, 1:]):
                if dd > 2.2 * gap or (self.comp[i] != self.comp[j] and RNG.random() > 0.3):
                    continue
                E.add((min(i, j), max(i, j)))
        self.edges = self.connect(J, E)
        self.fistulas: list[tuple[int, int]] = []

    def clamp(self, X: np.ndarray) -> np.ndarray:
        P = X + self.centre
        k = self.sgn * P[:, 0] >= NIDUS_MIDLINE_MM
        if self.surface is not None:
            p, n = self.surface
            k &= (P - p) @ n <= -SURFACE_MM
        return X[k]

    @staticmethod
    def connect(J: np.ndarray, E: set) -> list:
        """Join the pieces the links leave apart, each to the largest by its nearest pair of junctions."""
        import scipy.sparse as sp
        from scipy.sparse.csgraph import connected_components
        while True:
            e = np.array(sorted(E))
            G = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(J), len(J)))
            n, lab = connected_components(G, directed=False)
            if n == 1:
                return sorted(E)
            big = np.argmax(np.bincount(lab))
            main = np.nonzero(lab == big)[0]
            tree = cKDTree(J[main])
            for c in set(range(n)) - {big}:
                m = np.nonzero(lab == c)[0]
                dd, jj = tree.query(J[m])
                k = int(np.argmin(dd))
                E.add(tuple(sorted((int(m[k]), int(main[jj[k]])))))

    def nearest(self, p: np.ndarray, comp: int | None = None) -> int:
        k = np.arange(len(self.J)) if comp is None else np.nonzero(self.comp == comp)[0]
        return int(k[np.argmin(np.linalg.norm(self.J[k] - p, axis=1))])

    def draw(self, seeds: list[tuple[int, float]]) -> tuple[list, np.ndarray]:
        """The vessels as tubes timed from the seeds (a junction and when contrast reaches it): [(positions, triangles,
        arrival)] and each junction's arrival."""
        import scipy.sparse as sp
        from scipy.sparse.csgraph import dijkstra
        curves = []
        for i, j in self.edges:
            r = PLEXI_R_MM * float(np.clip(RNG.lognormal(0, 0.35), 0.6, 2.0))     # (calibres varying about it)
            curves.append((i, j, tortuous(self.J[i], self.J[j], RNG.uniform(0.15, 0.4), 0.4), r, NIDUS_SPEED))
        for i, j in self.fistulas:
            curves.append((i, j, tortuous(self.J[i], self.J[j], 0.12, 0.4), FISTULA_R_MM, FISTULA_SPEED))
        n = len(self.J)
        w = [(i, j, np.linalg.norm(np.diff(C, axis=0), axis=1).sum() / v) for i, j, C, _, v in curves]
        rows = [i for i, j, _ in w] + [n] * len(seeds)
        cols = [j for i, j, _ in w] + [k for k, _ in seeds]
        t0 = min(t for _, t in seeds)
        vals = [x for *_, x in w] + [t - t0 + 1e-6 for _, t in seeds]
        G = sp.coo_matrix((vals, (rows, cols)), shape=(n + 1, n + 1)).tocsr()
        T = dijkstra(G, directed=False, indices=n)[:n] + t0
        parts, rmax = [], np.zeros(n)
        for i, j, C, r, v in curves:
            s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
            tt = np.minimum(T[i] + s / v, T[j] + (s[-1] - s) / v)
            pos, nrm, tri, idx = tube(C, r, 6)
            parts.append((pos, tri, tt[idx]))
            rmax[i], rmax[j] = max(rmax[i], r), max(rmax[j], r)
        for k in range(n):                 # a junction's knot, so that the vessels meeting there join
            v, f = icosphere(self.J[k], 1.05 * rmax[k])
            parts.append((v, f, np.full(len(v), T[k])))
        return parts, T

    def facts(self) -> dict:
        return {"junctions": len(self.J), "plexiform": len(self.edges), "fistulous": len(self.fistulas),
                "measuredMm": round(extent(self.J), 1), "compact": not self.diffuse,
                **({"movedOutOfBone": self.moved} if getattr(self, "moved", 0) else {})}


def route(a: np.ndarray, b: np.ndarray, push: np.ndarray, amount: float) -> np.ndarray:
    """A smooth vessel from a to b bowed by `amount` of its length towards `push`."""
    m = (a + b) / 2 + unit(push) * amount * np.linalg.norm(b - a)
    return catmull(np.array([a, (a + m) / 2 + unit(push) * 0.2 * amount * np.linalg.norm(b - a), m, (m + b) / 2, b]), 0.5)


# ---------------------------------------------------------------- early veins (the shunt's drainage)
EARLY_SPEED = 250.0      # mm/s: contrast running on from a shunt through this CT's veins and sinuses (illustrative)
EARLIER_S, EARLIER_SHARE = 0.3, 0.05   # a vein is copied into a lesion's view if this share of it fills this much earlier
def early_veins(net: dict, t_flat: np.ndarray, seeds: list[tuple[np.ndarray, float]], speed: float,
                names: set | None = None, reversed_: dict | None = None) -> np.ndarray:
    """Venous arrival with a shunt: from each seed (a point and the time contrast reaches it) on through the veins at
    `speed`, with the stated flow (vascular_flow), and against it only in the lesion's reversed vessels
    ({(vein, side or "both"): reach in mm}, measured inside the vein from where the early flow enters it). `names`: the
    lesion's own veins, which the early flow does not leave (its seeds start at their nearest vertex among them)."""
    import vascular_flow as VF
    V, flow = net["ven"], net["flow"]
    allowed = None if names is None else np.isin(flow.vname, list(names))
    start = np.ones(len(V.P), bool) if allowed is None else allowed
    rev = {k: reach for (vein, side), reach in (reversed_ or {}).items() for k in VF.vessel_keys(vein, side)}
    best = t_flat.copy()
    for p, t, *into in seeds:            # (a seed may name the vein it drains into: it starts there)
        cand = np.nonzero(start & (flow.vname == into[0]))[0] if into else np.nonzero(start)[0]
        i = int(cand[np.argmin(np.linalg.norm(V.P[cand] - p, axis=1))])
        d = flow.early(i, rev, allowed)  # (in millimetres along the vessels: how far the shunt's contrast runs)
        te = t + d / speed
        best = np.where(np.isfinite(d) & (te < best), te, best)
    return best


def flat(net, split: dict) -> np.ndarray:
    return np.concatenate([split[k] for k in net["ven"].keys])


# ---------------------------------------------------------------- assembling the lesions
RULE = {"dataset": "rule", "source": "Drawn by rule on the TopBrain CT angiogram (Skull base v3)",
        "licence": "GPL-3.0 (the project's own drawing, on the TopBrain CT)", "citation": [], "citationUrls": [], "refIds": [],
        "aliases": [], "schematic": True, "bytes": 0, "type": "tube"}


class Out:
    def __init__(self, vessels, t_art, t_ven, net):
        self.vessels, self.t_art, self.t_ven, self.net = vessels, t_art, t_ven, net
        self.V = Vessels(vessels, t_art, t_ven)
        self.items, self.info = [], []
        self.aneu = {}      # each saccular aneurysm's geometry, for its treatments

    def part(self, lesion: str, pid: str, name: str, cat: str, token: str, parts: list, dwell: float, derivation: str,
             replaces: str | None = None) -> str:
        """A lesion's part: [(positions, triangles, arrival)] in one GLB, its one node named for the side it lies on."""
        vs, ts, arr, off = [], [], [], 0
        for v, t, a in parts:
            vs.append(v); ts.append(t + off); arr.append(np.broadcast_to(a, (len(v),))); off += len(v)
        V, T, A = np.vstack(vs), np.vstack(ts), np.concatenate(arr)
        vid = f"va_{lesion}__{pid}"
        VB.write_glb(VB.BUILD / f"{vid}.glb", [{"name": VB.lesion_side(V), "positions": V, "normals": VB.normals(V, T), "indices": T, "mode": VB.TRIANGLES,
                                                "scalars": {"_ARRIVAL": np.clip(A / VB.T_MAX_S, 0, 1).astype(np.float32),
                                                            "_DWELL": np.full(len(V), dwell / VB.T_MAX_S, np.float32)}}], {"id": vid})
        c = V.mean(0).round(2).tolist()
        self.items.append({**RULE, "id": vid, "name": name, "file": f"assets/{VB.KIND}/{vid}.glb", "colour": VB.colour(token),
                           "category": cat, "lesion": lesion, "derivation": derivation, "centroid": {"L": c, "R": c},
                           "layer": {"feeder": "tracts", "drainer": "vessels"}.get(cat, "targets"),
                           **({"replaces": replaces} if replaces else {})})
        return vid

    def vein_copies(self, lesion: str, early: np.ndarray, dilate: dict | None = None) -> list[str]:
        """Copies of the veins a shunt fills early (or dilates), standing in for them in its view."""
        net, ids = self.net, []
        split = net["ven"].split(early)
        by = {v["name"]: v for v in self.vessels}
        for name in sorted({k[0] for k in net["ven"].keys}):
            keys = [k for k in net["ven"].keys if k[0] == name]
            earlier = any((split[k] < self.t_ven[k] - EARLIER_S).mean() > EARLIER_SHARE for k in keys)
            if not earlier and not (dilate and name in dilate):
                continue
            v = by[name]
            nodes = {}
            for k in keys:
                P, T = v["nodes"][k[1]]
                if dilate and name in dilate:
                    P = P + VB.normals(P, T) * dilate[name]
                nodes[k[1]] = (P, T)
            vid = f"va_{lesion}__{VB.slug(name)}"
            cent = VB.write_vessel(vid, nodes, {k[1]: split[k] for k in keys}, VB.DWELL_VEN_S)
            base = VB.base_item(v["item"], vid, cent, "")
            self.items.append({**base, "lesion": lesion, "replaces": "va_" + VB.slug(name),
                               "derivation": base["derivation"] + (f" Here filled early by the lesion's shunt" if earlier else "")
                               + (f", drawn {dilate[name]:g} mm wider (dilated, illustrative)" if dilate and name in dilate else "") + "."})
            ids.append(vid)
        return ids


def build_aneurysms(o: Out) -> None:
    for aid, name, parent, branch, side, R, rn, how in ANEURYSMS:
        v, f, arr, t0, facts = saccular(o.V, parent, branch, side, R, rn, how)
        pid = o.part(aid, "sac", name, "aneurysm", "vaAneurysm", [(v, f, arr)], VB.DWELL_ART_S + 0.8,
                     f"Drawn by rule, not this patient's: a saccular aneurysm {2 * R:g} mm across on a {2 * rn:g} mm neck (illustrative "
                     f"sizes), where this CT's {parent.lower()}" + (f" meets its {branch.lower()}" if branch else "") +
                     ", its dome and neck joined smoothly (an implicit surface)." +
                     (f" Sited {facts['movedFromBoneMm']:g} mm from that point round the artery's wall, where the dome clears this CT's "
                      "bone." if facts.get("movedFromBoneMm") else ""))
        o.info.append({"id": aid, "kind": "aneurysm", "type": "saccular", "name": name, "parts": [pid], "parent": parent,
                       "branch": branch, "side": side, **facts})
        o.aneu[aid] = {"v": v, "f": f, "arr": arr, "t0": t0, "R": R, "rn": rn, "parent": parent, "side": side, "name": name,
                       "base": np.array(facts["siteMm"]), "d": np.array(facts["direction"]) / np.linalg.norm(facts["direction"])}
    v, f, arr, facts = fusiform(o.V)
    pid = o.part("fusiform", "sac", "Fusiform basilar trunk aneurysm", "aneurysm", "vaAneurysm", [(v, f, arr)], VB.DWELL_ART_S + 0.8,
                 f"Drawn by rule, not this patient's: this CT's basilar trunk widened all round over {FUSI_LEN_MM:g} mm, to "
                 f"{FUSI_GAIN:g} times its own width at the middle (illustrative), with no neck.")
    o.info.append({"id": "fusiform", "kind": "aneurysm", "type": "fusiform", "name": "Fusiform basilar trunk aneurysm", "parts": [pid],
                   "parent": "Basilar artery", "side": "M", **facts})
    v, f, arr, facts = blister(o.V)
    pid = o.part("blister", "sac", "Blister aneurysm of the internal carotid artery", "aneurysm", "vaAneurysm", [(v, f, arr)], VB.DWELL_ART_S + 0.5,
                 "Drawn by rule, not this patient's: a broad-based bleb on the upper (dorsal) wall of this CT's right internal carotid "
                 "artery just past the ophthalmic artery (illustrative size), with no neck.")
    o.info.append({"id": "blister", "kind": "aneurysm", "type": "blister", "name": "Blister aneurysm of the internal carotid artery",
                   "parts": [pid], "parent": "Internal carotid artery", "side": "R", **facts})


AVM_SHAPE = {"avm1": ("compact", 1), "avm3": ("compact", 1), "avm5": ("diffuse", 2)}   # nidus type, fistulous channels


def build_avms(o: Out, brain: Brain) -> None:
    tflat = flat(o.net, o.t_ven)
    for lid, name, (lobe, side, rule), dia, feeders, drains, smpts in AVMS:
        R = dia / 2
        kind, n_fist = AVM_SHAPE[lid]
        p, n = brain.site(lobe, side, rule)
        if rule == "deep":
            (Pg, _), _ = o.V.get("Great cerebral vein (of Galen)", "R")
            c_occ = brain.lobes[(lobe, side)][0].mean(0)
            centre = c_occ + 0.25 * (Pg.mean(0) - c_occ)
            surface, axis = None, Pg.mean(0) - c_occ
        else:
            centre = p - n * R * 0.8
            surface, axis = (p, n), None
        # the feeding arteries' points on this CT (a second from the same artery at least 15 mm from the first)
        starts, used = [], {}
        for vname, vs in feeders:
            (P, T), t = o.V.get(vname, vs)
            d = np.linalg.norm(P - centre, axis=1)
            for q in used.get(vname, []):
                d = np.where(np.linalg.norm(P - q, axis=1) < 15, np.inf, d)
            i = int(np.argmin(d))
            used.setdefault(vname, []).append(P[i])
            starts.append((P[i], float(t[i])))
        nid = Nidus(centre, dia, side, [A - centre for A, _ in starts], kind == "diffuse", surface, axis)
        # out of this CT's bone: the junctions in it, or nearer it than NIDUS_BONE_MM, moved the shortest way back into
        # the cranial cavity (the envelope is drawn on the fitted brain, which the skull's curve cuts across)
        # (and drawn out again about its centre where that left it over 1 % short of its diameter, then moved in again)
        bone, nid.moved = Bone(nid.J.min(0) - 10, nid.J.max(0) + 10), 0
        for _ in range(4):
            nid.J, k = bone.into_cavity(nid.J, centre, NIDUS_BONE_MM)
            nid.moved = max(nid.moved, k)
            f = dia / extent(nid.J)
            if abs(f - 1) <= 0.01:
                break
            nid.J = centre + (nid.J - centre) * f
        else:
            nid.J, _ = bone.into_cavity(nid.J, centre, NIDUS_BONE_MM)
        # feeders: to the nearest junction of their own compartment, branching there into two more of its junctions
        fparts, seeds, entries = [], [], []
        for k, (A, tA) in enumerate(starts):
            e = nid.nearest(A, k)
            C = route(A, nid.J[e], A - brain.centre, 0.12)
            s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
            pos, nrm, tri, idx = tube(C, np.linspace(1.3, 0.9, len(C)), 10)
            ta = tA + s / FEEDER_SPEED
            fparts.append((pos, tri, ta[idx]))
            seeds.append((e, float(ta[-1]))); entries.append(e)
            b0 = int(0.8 * len(C))
            mine = np.nonzero(nid.comp == k)[0]
            near = mine[np.argsort(np.linalg.norm(nid.J[mine] - C[b0], axis=1))]
            for j in [x for x in near if x != e][:2]:
                Cb = tortuous(C[b0], nid.J[j], 0.15, 0.5)
                sb = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Cb, axis=0), axis=1))]
                pos, nrm, tri, idx = tube(Cb, np.linspace(0.8, 0.6, len(Cb)), 8)
                tb = ta[b0] + sb / FEEDER_SPEED
                fparts.append((pos, tri, tb[idx]))
                seeds.append((int(j), float(tb[-1])))
        # draining veins' exits: the junction nearest each target (a second exit on the same vein 20 mm along)
        targets, used = [], {}
        for vname, vs, dk in drains:
            (P, T), t = o.V.get(vname, vs)
            d = np.linalg.norm(P - centre, axis=1)
            for q in used.get(vname, []):
                d = np.where(np.linalg.norm(P - q, axis=1) < 20, np.inf, d)
            i = int(np.argmin(d))
            used.setdefault(vname, []).append(P[i])
            targets.append((P[i], dk, nid.nearest(P[i]), vname))
        # fistulous channels: straight from a feeder's entry to a draining vein's exit
        for k in range(n_fist):
            nid.fistulas.append((entries[k % len(entries)], targets[k % len(targets)][2]))
        nparts, T = nid.draw(seeds)
        dparts, vseeds = [], []
        for Tg, dk, x, vn in targets:
            X = nid.J[x]
            C = route(X, Tg, (X + Tg) / 2 - brain.centre, 0.15 if dk == "superficial" else 0.04)
            C = catmull(wiggle(C, 1.6, max(2, np.linalg.norm(Tg - X) / 14))[::3], 0.5)
            s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
            pos, nrm, tri, idx = tube(C, np.linspace(1.5, 2.3, len(C)), 10)
            ta = T[x] + s / VB.SHUNT_SPEED
            dparts.append((pos, tri, ta[idx]))
            vseeds.append((Tg, float(ta[-1]), vn))
        S, E_, Vp = smpts
        grade = S + E_ + Vp
        loc = {"pole": "the right frontal pole (not eloquent)", "central": "the left sensorimotor cortex at the central sulcus (eloquent)",
               "deep": "the right occipital lobe, visual cortex (eloquent), reaching deep towards the vein of Galen"}[rule]
        f = nid.facts()
        ids = [o.part(lid, "feeders", f"{name}: feeding arteries", "feeder", "sbArtery", fparts, VB.DWELL_ART_S,
                      "Drawn by rule: from the nearest point of this CT's " + ", ".join(sorted({x[0].lower() for x in feeders})) +
                      " to the nidus, dilated (illustrative), each into its own compartment and branching there."),
               o.part(lid, "nidus", f"{name}: nidus", "nidus", "vaNidus", nparts, VB.DWELL_ART_S + 0.6,
                      f"Drawn by rule, not this patient's: a {kind} nidus {f['measuredMm']:g} mm across at its greatest in {loc}; a "
                      f"network of {f['plexiform']} tortuous plexiform vessels ({2 * PLEXI_R_MM:g} mm wide) between {f['junctions']} "
                      f"junctions in an irregular, lobulated envelope, a compartment for each of its {len(feeders)} feeders, and "
                      f"{f['fistulous']} fistulous channel{'s' if f['fistulous'] > 1 else ''} ({2 * FISTULA_R_MM:g} mm wide) straight "
                      "from a feeder to a draining vein (vessel sizes after Jain 2019's theoretical model)"
                      + ("; pockets of brain left between its vessels and stray vessels off its margins." if kind == "diffuse" else
                         "; its margins clear.")
                      + (f" Where the envelope reached this CT's bone its junctions ({f['movedOutOfBone']} of them) are moved back, "
                         f"{NIDUS_BONE_MM:g} mm inside the skull." if f.get("movedOutOfBone") else "")),
               o.part(lid, "drainers", f"{name}: draining veins", "drainer", "sbVein", dparts, VB.DWELL_VEN_S,
                      "Drawn by rule: from the nidus to this CT's " + ", ".join(sorted({x[0].lower() for x in drains})) +
                      ", dilated and tortuous (illustrative); they fill straight from the nidus, in the arterial phase.")]
        early = early_veins(o.net, tflat, vseeds, EARLY_SPEED)       # (with the flow only: none of its veins runs backwards)
        ids += o.vein_copies(lid, early)
        o.info.append({"id": lid, "kind": "avm", "name": name, "parts": ids, "location": loc, "nidusMm": dia,
                       "nidus": {**f, "type": kind},
                       "sm": {"size": S, "eloquence": E_, "deep": Vp, "grade": grade}, "feeders": [x[0] for x in feeders],
                       "drainage": [{"vessel": x[0], "kind": x[2]} for x in drains], "centreMm": np.round(centre, 1).tolist()})


CCFA_CORTICAL_MM = 160.0   # a direct fistula's flow runs this far back into the sphenoparietal sinus and the superficial
                           # middle cerebral vein (illustrative; the reach of the earlier rule)
CCFD_OPHTHALMIC_MM = 120.0  # an indirect fistula's flow runs this far back into the ophthalmic veins (illustrative)
CS_NET = {"Cavernous sinus", "Anterior intercavernous sinus", "Posterior intercavernous sinus", "Superior ophthalmic vein",
          "Inferior ophthalmic vein", "Superior petrosal sinus", "Inferior petrosal sinus", "Sphenoparietal sinus", "Basilar venous plexus",
          "Superficial middle cerebral vein", "Internal jugular vein", "Sigmoid sinus", "Transverse sinus"}


def wiggle(C: np.ndarray, amp: float, waves: float) -> np.ndarray:
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    Nn = np.cross(T, [0, 0, 1.0])
    Nn /= np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-12
    s = np.linspace(0, 1, len(C))
    return C + amp * np.sin(2 * np.pi * waves * s)[:, None] * np.sin(np.pi * s)[:, None] * Nn


DAVF_MM = 5.0             # the drawn fistula's diameter (illustrative)
LABBE = "Inferior anastomotic vein (of Labbé)"
DAVF_REVERSED = {          # where the fistula's flow runs backwards (reach in mm inside each vein, from where it enters):
    ("Sigmoid sinus", "R"): 20.0,             # up the sigmoid sinus from the fistula to the transverse sinus's end (10 mm)
    ("Transverse sinus", "R"): 130.0,         # back along the transverse sinus (to the torcular: drawn)
    (LABBE, "R"): 93.0,                       # into the vein of Labbé: the transverse sinus's 130 mm less the 37 mm from the
}                                             # fistula to the vein's mouth (the reach before the stated flow directions)


def build_davf(o: Out, brain: Brain) -> None:
    lid = "davf"
    F0 = o.V.contact("Transverse sinus", "Sigmoid sinus", "R").mean(0)
    # the fistula on the sinus's outer wall (away from the brain) at the junction, where the dural feeders reach it
    W = np.vstack([o.V.get(n, "R")[0][0] for n in ("Transverse sinus", "Sigmoid sinus")])
    near = W[np.linalg.norm(W - F0, axis=1) < 8]
    F = near[np.argmax((near - F0) @ unit(F0 - brain.centre))]
    parts, ends = [], []
    mma, t_mma, _ = o.V.nearest("Middle meningeal artery", "R", F)
    C = wiggle(route(mma, F, F - brain.centre, 0.12), 1.0, 3)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    pos, nrm, tri, idx = tube(C, np.linspace(0.9, 0.7, len(C)), 8)
    ta = t_mma + s / FEEDER_SPEED
    parts.append((pos, tri, ta[idx])); ends.append(float(ta[-1]))
    S0 = F + unit(np.array([0.5, -0.7, -0.5])) * 26.0           # an occipital artery branch, outside the skull (drawn)
    C = wiggle(route(S0, F, S0 - brain.centre, 0.1), 1.2, 4)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    pos, nrm, tri, idx = tube(C, np.linspace(1.1, 0.7, len(C)), 8)
    ta = VB.ECA_DELAY_S + 0.35 + s / FEEDER_SPEED
    parts.append((pos, tri, ta[idx])); ends.append(float(ta[-1]))
    tF = min(ends) + 0.05
    ids = [o.part(lid, "feeders", "Dural AV fistula: feeding arteries", "feeder", "sbArtery", parts, VB.DWELL_ART_S,
                  "Drawn by rule: a branch from this CT's right middle meningeal artery, and an occipital artery branch drawn "
                  "through the bone from outside the skull (this angiogram does not show the external carotid), to the fistula.")]
    sph_v, sph_f = implicit_mesh(lambda Q: np.linalg.norm(Q - F, axis=1) - DAVF_MM / 2, F - 4, F + 4, 0.2)
    ids.append(o.part(lid, "fistula", "Dural AV fistula: the fistula", "fistula", "vaNidus", [(sph_v, sph_f, np.full(len(sph_v), tF))],
                      VB.DWELL_ART_S + 0.6, f"Drawn by rule: where the feeders open into the outer wall of this CT's right sinus, at the "
                      f"junction of its transverse and sigmoid parts, {DAVF_MM:g} mm across (illustrative)."))
    # cortical venous reflux: the vein of Labbé (Skull base v3's, drawn on the fitted brain) filled backwards from the
    # transverse sinus, as the sinus is back from the fistula
    early = early_veins(o.net, flat(o.net, o.t_ven), [(F, tF)], EARLY_SPEED,
                        {"Transverse sinus", "Sigmoid sinus", "Internal jugular vein", LABBE}, DAVF_REVERSED)
    ids += o.vein_copies(lid, early)
    for it in o.items:
        if it.get("lesion") == lid and it["name"] == LABBE:
            it["category"] = "drainer"
            it["derivation"] += (" Here it fills backwards from the transverse sinus, in the arterial phase: the fistula's cortical "
                                 "venous reflux (Borden type II).")
    o.info.append({"id": lid, "kind": "davf", "name": "Dural arteriovenous fistula (transverse–sigmoid)", "parts": ids,
                   "borden": 2, "fistulaMm": np.round(F, 1).tolist(), "feeders": ["Middle meningeal artery", "Occipital artery (drawn)"],
                   "drainage": ["Sigmoid sinus and internal jugular vein (antegrade)", "Transverse sinus (retrograde)", "Cortical vein (reflux)"]})


def build_ccfs(o: Out) -> None:
    tflat = flat(o.net, o.t_ven)
    (Pcs, _), _ = o.V.get("Cavernous sinus", "R")
    cs = Pcs.mean(0)
    # direct (Barrow A): the cavernous carotid opening into the sinus
    F, tI, _ = o.V.nearest("Internal carotid artery", "R", cs)
    tF = tI + 0.03
    sph_v, sph_f = implicit_mesh(lambda Q: np.linalg.norm(Q - F, axis=1) - 1.8, F - 3, F + 3, 0.15)
    ids = [o.part("ccfa", "fistula", "Direct carotid-cavernous fistula: the tear", "fistula", "vaNidus", [(sph_v, sph_f, np.full(len(sph_v), tF))],
                  VB.DWELL_ART_S + 0.6, "Drawn by rule: where the right cavernous carotid (this CT's) opens straight into the sinus.")]
    # (the sinus's raised pressure runs its flow backwards into the ophthalmic veins, whole, and into the sphenoparietal
    # sinus and the superficial middle cerebral vein, as far as CCFA_CORTICAL_MM inside them)
    early = early_veins(o.net, tflat, [(F, tF)], EARLY_SPEED, CS_NET,
                        {("Superior ophthalmic vein", "both"): np.inf, ("Inferior ophthalmic vein", "both"): np.inf,
                         ("Sphenoparietal sinus", "both"): CCFA_CORTICAL_MM, ("Superficial middle cerebral vein", "both"): CCFA_CORTICAL_MM})
    ids += o.vein_copies("ccfa", early, {"Superior ophthalmic vein": 1.2, "Inferior ophthalmic vein": 0.8})
    o.info.append({"id": "ccfa", "kind": "ccf", "barrow": "A", "name": "Direct carotid-cavernous fistula (Barrow type A)", "parts": ids,
                   "fistulaMm": np.round(F, 1).tolist()})
    # indirect (Barrow D): small dural branches of the carotid in the sinus and of the external carotid through the foramina
    cav = json.loads((VB.GEN / "sbv3-cavernous.json").read_text())["landmarks"]["R"]
    pc = np.array(cav["posteriorClinoid"], float)
    A0, tA, _ = o.V.nearest("Internal carotid artery", "R", pc)
    parts, ends = [], []
    for start, t0, label in ((A0, tA, "ica"), (VB.landmark("Foramen ovale", "R"), VB.ECA_DELAY_S + 0.25, "ovale"),
                             (VB.landmark("Foramen spinosum", "R"), VB.ECA_DELAY_S + 0.25, "spinosum")):
        end = Pcs[np.argmin(np.linalg.norm(Pcs - start, axis=1))]
        C = wiggle(route(start, end, start - cs, 0.25), 0.9, 4)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
        pos, nrm, tri, idx = tube(C, np.linspace(0.55, 0.4, len(C)), 6)
        ta = t0 + s / 120.0
        parts.append((pos, tri, ta[idx])); ends.append((end, float(ta[-1])))
    ids = [o.part("ccfd", "feeders", "Indirect carotid-cavernous fistula: dural feeders", "feeder", "sbArtery", parts, VB.DWELL_ART_S,
                  "Drawn by rule: a small dural branch of this CT's right cavernous carotid (as the meningohypophyseal trunk runs), and "
                  "external carotid branches through the foramen ovale and spinosum (this angiogram does not show them), to the "
                  "sinus's wall.")]
    # (backwards only into the ophthalmic veins, as far as CCFD_OPHTHALMIC_MM: a low-flow shunt)
    early = early_veins(o.net, tflat, [(e, t + 0.3) for e, t in ends], 60.0, CS_NET - {"Superficial middle cerebral vein"},
                        {("Superior ophthalmic vein", "both"): CCFD_OPHTHALMIC_MM, ("Inferior ophthalmic vein", "both"): CCFD_OPHTHALMIC_MM})
    ids += o.vein_copies("ccfd", early)
    o.info.append({"id": "ccfd", "kind": "ccf", "barrow": "D", "name": "Indirect carotid-cavernous fistula (Barrow type D)", "parts": ids})


def build(vessels, t_art, t_ven, net) -> tuple[list, list]:
    o = Out(vessels, t_art, t_ven, net)
    brain = Brain()
    build_aneurysms(o)
    build_avms(o, brain)
    build_davf(o, brain)
    build_ccfs(o)
    build_treatments(o)
    build_variants(o)
    return o.items, o.info


# ---------------------------------------------------------------- treatments of aneurysms
TREATMENTS = [  # (id, name, the aneurysm it treats, kind)
    ("clip", "Clipping", "mca", "clip"),
    ("coil", "Coiling", "basilar", "coil"),
    ("fd", "Flow diversion", "ophthalmic", "fd"),
]
CLIP_BLADE_MM = 0.45        # a clip's blade radius (illustrative) ...
CLIP_HEAD_MM = 1.3          # ... and its head's
COIL_WIRE_MM = 0.12         # a coil's wire radius (illustrative), as many loops as COIL_LOOPS
COIL_LOOPS = 36
FD_SPAN_MM = 9.0            # a flow diverter reaches this far either side of the neck along its parent (illustrative) ...
FD_OFF_MM = 0.25            # ... drawn this far outside the artery's wall
FD_DELAY_S, FD_DWELL_S = 1.6, 4.0   # contrast entering a flow-diverted aneurysm late and lingering (stasis, illustrative)


def build_treatments(o: Out) -> None:
    """The three treatments, each on one of the drawn aneurysms: a clip across the neck (the sac then fills no more), coils
    packing the dome (in its place), a flow diverter along the parent artery across the neck (the sac filling late and
    slowly). Each comes with a copy of its aneurysm as treated, standing in for it when shown."""
    for tid, name, aid, kind in TREATMENTS:
        a = o.aneu[aid]
        base, d, R, rn = a["base"], a["d"], a["R"], a["rn"]
        centre = base + d * (R + 0.6 * rn)
        (P, T), _ = o.V.get(a["parent"], a["side"])
        ax = o.V.axis(a["parent"], a["side"], base)
        ax = unit(ax - (ax @ d) * d)
        w = np.cross(d, ax)
        parts = []
        if kind == "clip":
            # two straight blades across the neck, along the parent, closing it just above the parent's wall; the head
            # outside, turned away from the parent
            h0 = base + d * (0.9 * rn)
            L = 2 * rn + 5.0
            blades = [(h0 + s_ * 0.35 * w - ax * L / 2, h0 + s_ * 0.35 * w + ax * L / 2) for s_ in (-1, 1)]
            hp = h0 - ax * (L / 2 + CLIP_HEAD_MM)

            def sdf(X):
                f_ = capsule(X, *blades[0], CLIP_BLADE_MM)
                f_ = np.minimum(f_, capsule(X, *blades[1], CLIP_BLADE_MM))
                return np.minimum(f_, capsule(X, hp - d * 1.5, hp + d * 1.5, CLIP_HEAD_MM))
            pts = np.vstack([blades[0][0], blades[0][1], blades[1][0], blades[1][1], hp])
            v, f = implicit_mesh(sdf, pts.min(0) - 3, pts.max(0) + 3, 0.15)
            dev = o.part(tid, "device", "Aneurysm clip", "device", "vaDevice", [(v, f, np.full(len(v), VB.T_MAX_S))], 0.0,
                         f"Drawn by rule: a straight clip (two blades {2 * CLIP_BLADE_MM:g} mm thick and its head; illustrative) across "
                         f"the neck of the drawn {a['name'].lower()}, along its parent, just above the parent's wall.")
            sac = o.part(tid, "sac", f"{a['name']} (clipped)", "aneurysm", "vaAneurysm",
                         [(a["v"], a["f"], np.full(len(a["v"]), VB.T_MAX_S))], 0.0,
                         "The drawn aneurysm, clipped: its neck closed, it no longer fills in the angiogram.", replaces=f"va_{aid}__sac")
        elif kind == "coil":
            # loops of thin wire packed in the dome (in place of the sac: the coils fill its shape)
            loops = []
            for _ in range(COIL_LOOPS):
                c0 = centre + RNG.normal(size=3) * R * 0.3
                pts_ = []
                for _ in range(RNG.integers(5, 9)):
                    q = c0 + RNG.normal(size=3) * R * 0.45
                    r_ = np.linalg.norm(q - centre)
                    if r_ > 0.82 * R:
                        q = centre + (q - centre) / r_ * 0.82 * R
                    pts_.append(q)
                C = catmull(np.array(pts_), 0.25, closed=True)
                pos, nrm, tri, idx = tube(C, np.full(len(C), COIL_WIRE_MM), 5)
                loops.append((pos, tri, np.full(len(pos), VB.T_MAX_S)))
            dev = o.part(tid, "device", "Coil mass", "device", "vaDevice", loops, 0.0,
                         f"Drawn by rule: {COIL_LOOPS} loops of thin wire ({2 * COIL_WIRE_MM:g} mm; illustrative) packed in the dome of the "
                         f"drawn {a['name'].lower()}, in its place; the coiled sac no longer fills in the angiogram.",
                         replaces=f"va_{aid}__sac")
            sac = None
        else:
            # a sleeve over the parent's wall either side of the neck, drawn see-through
            near = np.linalg.norm(P - base, axis=1) < FD_SPAN_MM
            keep = near[T].all(1)
            used = np.unique(T[keep])
            remap = -np.ones(len(P), int)
            remap[used] = np.arange(len(used))
            Ps, Ts = P[used], remap[T[keep]]
            Ps = Ps + VB.normals(Ps, Ts) * FD_OFF_MM
            dev = o.part(tid, "device", "Flow diverter", "device", "vaDevice", [(Ps, Ts, np.full(len(Ps), VB.T_MAX_S))], 0.0,
                         f"Drawn by rule: a sleeve over this CT's {a['parent'].lower()} for {FD_SPAN_MM:g} mm either side of the drawn "
                         f"aneurysm's neck, just outside its wall (illustrative; a real device is a braided mesh).")
            arr = a["arr"] + FD_DELAY_S
            sac = o.part(tid, "sac", f"{a['name']} (flow-diverted)", "aneurysm", "vaAneurysm", [(a["v"], a["f"], arr)],
                         VB.DWELL_ART_S + FD_DWELL_S,
                         f"The drawn aneurysm behind a flow diverter: contrast enters it late ({FD_DELAY_S:g} s) and lingers "
                         f"({FD_DWELL_S:g} s longer: stasis; illustrative timing).", replaces=f"va_{aid}__sac")
        o.info.append({"id": tid, "kind": "treatment", "name": name, "treats": aid, "treatment": kind,
                       "parts": [p_ for p_ in (dev, sac) if p_]})


# ---------------------------------------------------------------- variants of the circle of Willis
VARIANTS = [  # (id, name, side, thinned segment (vessel, from, to), widened [(vessel, factor)], ...)
    ("fetal", "Fetal posterior communicating artery", "R",
     ("Posterior cerebral artery (P1–P2)", "Basilar artery", "Posterior communicating artery"),
     [("Posterior communicating artery", 1.8)]),
    ("a1hypo", "Hypoplastic A1 segment", "R",
     ("Anterior cerebral artery (A1–A2)", "Internal carotid artery", "Anterior communicating artery"),
     [("Anterior communicating artery", 1.4)]),
]
VARIANT_THIN = 0.35         # a hypoplastic segment drawn this share of its width (illustrative)
VARIANT_SLOW = 25.0         # ... and contrast crossing it this many times slower (it fills from the other side)


def radial(P: np.ndarray, mask: np.ndarray, factor: float, reach: float = 3.0) -> np.ndarray:
    """A vessel's surface narrowed or widened about its local axis (the mean and main direction of its surface within
    reach) where mask, by factor (fading to 1 over 2 mm from the mask's edge)."""
    tree = cKDTree(P)
    out = P.copy()
    edge = cKDTree(P[~mask]).query(P[mask])[0] if (~mask).any() else np.full(mask.sum(), np.inf)
    fade = np.clip(edge / 2.0, 0, 1)
    for k, (i, nb) in enumerate(zip(np.nonzero(mask)[0], tree.query_ball_point(P[mask], reach))):
        Q = P[nb]
        c = Q.mean(0)
        a = np.linalg.svd(Q - c, full_matrices=False)[2][0]
        proj = c + ((P[i] - c) @ a) * a
        f_ = 1 + (factor - 1) * fade[k]
        out[i] = proj + f_ * (P[i] - proj)
    return out


def build_variants(o: Out) -> None:
    """Two common variants of the circle of Willis, drawn on this CT's arteries: a segment narrowed (hypoplastic) between
    the vessels it joins, its partner widened, and the arteries timed again with contrast crossing the narrowed segment
    VARIANT_SLOW times slower (so what lies beyond fills from the other side): copies of the arteries that change, in
    place of them."""
    from scipy.sparse.csgraph import dijkstra
    A = o.net["art"]
    by = {v["name"]: v for v in o.vessels}
    for vid, name, side, (seg, frm, to), widen in VARIANTS:
        nodes = {k: (P.copy(), T) for k, (P, T) in by[seg]["nodes"].items()}
        P, T = nodes[side]
        a_ = o.V.contact(seg, frm, side).mean(0)
        b_ = o.V.contact(seg, to, side).mean(0)
        ab = b_ - a_
        t = np.clip((P - a_) @ ab / (ab @ ab), -0.2, 1.2)
        dist = np.linalg.norm(P - (a_ + t[:, None] * ab), axis=1)
        mask = (t > 0.05) & (t < 0.95) & (dist < 4.0)
        nodes[side] = (radial(P, mask, VARIANT_THIN), T)
        changed = {seg: nodes}
        for wname, fac in widen:
            wn = {k: (P_.copy(), T_) for k, (P_, T_) in by[wname]["nodes"].items()}
            P2, T2 = wn[side]
            wn[side] = (radial(P2, np.ones(len(P2), bool), fac), T2)
            changed[wname] = wn
        # the arteries timed again: the narrowed segment's edges slowed
        k_ = A.keys.index((seg, side))
        region = np.zeros(len(A.P), bool)
        region[A.cut[k_]:A.cut[k_ + 1]] = mask
        G = A.G.tocoo()
        slow = region[G.row] | region[G.col]
        import scipy.sparse as sp
        G2 = sp.coo_matrix((np.where(slow, G.data * VARIANT_SLOW, G.data), (G.row, G.col)), shape=G.shape).tocsr()
        d = dijkstra(G2, indices=o.net["roots"], min_only=True)
        tn = d / o.net["span"] * VB.ART_SPAN_S
        tn = np.where(np.isfinite(tn), tn, o.net["t_art_flat"])
        tn = np.minimum(tn, VB.ART_SPAN_S * 1.15)
        for i_, (vn_, _) in enumerate(A.keys):       # (the external carotid's branches keep their own timing)
            if "meningeal" in vn_.lower():
                tn[A.cut[i_]:A.cut[i_ + 1]] = o.net["t_art_flat"][A.cut[i_]:A.cut[i_ + 1]]
        split = A.split(tn)
        ids = []
        for vname in sorted({k[0] for k in A.keys}):
            keys = [k for k in A.keys if k[0] == vname]
            later = any(np.abs(split[k] - o.t_art[k]).max() > 0.05 for k in keys)
            if not later and vname not in changed:
                continue
            v = by[vname]
            nds = changed.get(vname, v["nodes"])
            cid = f"va_{vid}__{VB.slug(vname)}"
            cent = VB.write_vessel(cid, nds, {k[1]: split[k] for k in keys}, VB.DWELL_ART_S)
            base = VB.base_item(v["item"], cid, cent, "")
            how = (" Drawn here narrowed (hypoplastic: {:g} of its width, illustrative) between the {} and the {}.".format(VARIANT_THIN, frm.lower(), to.lower())
                   if vname == seg else
                   " Drawn here widened ({:g} times, illustrative).".format(dict(widen)[vname]) if vname in dict(widen) else "")
            o.items.append({**base, "lesion": vid, "replaces": "va_" + VB.slug(vname),
                            "derivation": base["derivation"] + how + " Timed again for the variant: contrast crosses the narrowed segment "
                                                                       f"{VARIANT_SLOW:g} times slower, so what lies beyond it fills from the other side."})
            ids.append(cid)
        o.info.append({"id": vid, "kind": "variant", "name": name, "parts": ids, "side": side, "segment": seg})
