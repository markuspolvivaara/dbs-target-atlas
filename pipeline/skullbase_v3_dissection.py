"""Skull base v3 for the skull base dissection module (src/dissection/, milestone 4): the bone each approach removes, on
both sides and in stages, and landmark points the dissection steps name, located on this CT.

  pipeline/.venv/bin/python -I -W ignore pipeline/skullbase_v3_dissection.py masks     the stages' voxels (cached)
  pipeline/.venv/bin/python -I -W ignore pipeline/skullbase_v3_dissection.py meshes    cut bones and pieces, the json
  node pipeline/compress.mjs dissection                                                 -> public/assets/dissection/
  pipeline/.venv/bin/python -I -W ignore pipeline/skullbase_v3_dissection.py bytes     the shipped files' sizes

The cuts are skullbase_v3_approach.py's makers, on the same skull grid: the skull base module's craniotomies (right side
only) are left as they are. On the left the makers cut this CT's own left anatomy: the grid is seen in a frame reflected
left to right (Skull.mirror), and every landmark, sinus and nerve the makers read is the left one's, brought into that
frame (Skull.own); nothing of the right is mirrored. Where the fitted model has a landmark on one side only, the left's
own is the fitted model's point on the left where that is where it lies, else it is located on this CT by rule
(located(), below). The pieces are cumulative stages (the plan of 15 December 2026, section 4):

  clinoidectomy  the pterional craniotomy, the lateral sphenoid ridge with the side wall below the opening down to
                 the middle fossa floor (the skull base module's pterional pieces), the
                 optic canal's roof (the clinoid's anterior root), the clinoid process with the optic strut
  kawase         the temporal craniotomy, the rhomboid drilled at the petrous apex
  retrosigmoid   the craniotomy along the transverse and sigmoid sinuses
  far lateral    the retrosigmoid craniotomy, its extension down to the foramen magnum's rim; the condylar extension
                 (the condyle's posterior third) as an outline only: it is never removed

Each side's copy of a cut bone holds that side's node only (the dissection page shows one side at a time). A piece is
meshed as the skull base module meshes its removed bone. Writes pipeline/data/build/dissection/*.glb and
src/data/generated/dissection-manifest.json.
"""
from __future__ import annotations

import gc
import json
import sys
from contextlib import contextmanager
from pathlib import Path

import nibabel as nib
import numpy as np
from scipy import ndimage
from scipy.spatial import ConvexHull, Delaunay, cKDTree

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import skullbase_ct as K  # noqa: E402
import skullbase_v3_approach as A  # noqa: E402
from build import isosurface  # noqa: E402

REPO = ROOT.parent
GEN = REPO / "src" / "data" / "generated"
BUILD = ROOT / "data" / "build" / "skullbase-v3"
OUT = ROOT / "data" / "build" / "dissection"
CACHE = OUT / "masks.npz"
KIND = "dissection"
MANIFEST = GEN / "dissection-manifest.json"
STEP = A.STEP
SIDES = ("R", "L")

# the optic canal on this CT: where the optic nerve (as routed through the CT) is surrounded by bone. The canal's
# landmark (skullbase_v3_base.py) is where the nerve first passes between bone on most sides; here the whole stretch:
# rays square to the nerve from its centre line, CANAL_RAYS of them, meet bone within the nerve's radius and
# CANAL_NEAR_MM on at least CANAL_SHARE of them (the landmark's own 60 % and 2 mm)
CANAL_RAYS = 24
CANAL_NEAR_MM = 2.0
CANAL_SHARE = 0.6
CANAL_GAP = 2               # (a stretch may miss the rule at this many points in a row, 0.5 mm apart, and go on)
REACH_MM = 6.0              # the canal's walls and its roof looked for this far from the nerve's centre line
# the optic strut (the clinoid's posterior root): the bone between the canal and the superior orbital fissure over the
# canal's first STRUT_ALONG_MM from its intracranial opening (Tayebi Meybodi 2023: the strut's mean width, 4.23 mm), on
# rays from the nerve's centre line towards the fissure's nerves, fanned STRUT_FAN_DEG either side (a drawing choice)
STRUT_ALONG_MM = 4.23
STRUT_FAN_DEG = 45.0
STRUT_REACH_MM = 8.0        # (a ray's run of bone looked for this far)
SOF_NERVES = ("Oculomotor nerve (III)", "Trochlear nerve (IV)", "Ophthalmic nerve (V1)", "Abducens nerve (VI)")
CLINOID_SOFT = A.PT_SOFT_MM
# the far lateral's condyle outline: the skull base module's rule (the condyle's bone within FL_CONDYLE_MM of its point,
# the posterior FL_CONDYLE_SHARE of it), on the condyle as located on this CT (located(), both sides)


# ---------------------------------------------------------------------------------------------------------- sides
def own_left_landmarks(S: A.Skull, loc: dict) -> dict:
    """The fitted model's landmarks for the left, in the reflected frame: a point the fitted model has on the left (or on
    the midline) as it is, x negated; the two the makers need that it has on the right only, located on this CT; and the
    frontozygomatic suture's upper end and the point near the supraorbital notch located by the right's rules, in place of
    the fitted model's left labels for the zygomatic process of the frontal bone and the notch (located_frontozygomatic(),
    located_notch())."""
    out = {}
    for lm in S.ex["landmarks"]:
        p = np.array(lm["ras"], float)
        if p[0] <= 1.0:
            out.setdefault(lm["name"], p * [-1.0, 1.0, 1.0])
    for name, key in (("Sphenoidal angle of parietal bone", "pterion"), ("Occipital condyle", "condyle"),
                      (FZ_NAME, "frontozygomatic"), (NOTCH_NAME, "supraorbitalNotch")):
        out[name] = np.array(loc[key]["L"]["ras"], float) * [-1.0, 1.0, 1.0]
    return out


def model_left_label(S: A.Skull, name: str) -> np.ndarray:
    """The fitted model's own point for a name on the left (or the midline), in the model's frame (own_left_landmarks)."""
    return next(np.array(lm["ras"], float) for lm in S.ex["landmarks"] if lm["name"] == name and lm["ras"][0] <= 1.0)


@contextmanager
def on_side(S: A.Skull, side: str, loc: dict):
    """The makers cut `side`: on the left, the grid seen in the reflected frame, with the left's own landmarks."""
    if side == "R":
        yield S
        return
    saved = (S.a, S.inv, S.zp, S.centre, S.lms, S.side, S.mirror)
    F = np.diag([-1.0, 1.0, 1.0, 1.0])
    S.a = F @ S.a
    S.inv = np.linalg.inv(S.a)
    S.zp = S.zp * [-1.0, 1.0, 1.0]
    S.centre = S.centre * [-1.0, 1.0, 1.0]
    S.lms = own_left_landmarks(S, loc)
    S.side, S.mirror = "L", True
    try:
        yield S
    finally:
        S.a, S.inv, S.zp, S.centre, S.lms, S.side, S.mirror = saved


def manifest_items() -> dict:
    return {it["name"]: it for it in json.loads((GEN / "sbv3-manifest.json").read_text())["structures"]
            if not it.get("pushedFrom") and not it.get("approach") and not it.get("forView") and not it.get("tumourView")
            and not it.get("herniationView")}


def centre_line(name: str, side: str) -> tuple[np.ndarray, np.ndarray]:
    """A shipped tube's centre line and radius on one side, in the model's frame (from its build file)."""
    import skullbase_v3_cavernous as CAV
    it = manifest_items()[name]
    c, r = CAV.centre_lines(ROOT / "data" / "build" / it["file"].replace("assets/", ""))[side]
    return np.asarray(c, float), np.asarray(r, float)


def lm3(name: str, side: str) -> np.ndarray:
    for lm in json.loads((GEN / "sbv3-landmarks.json").read_text()):
        if lm["name"] == name and lm["side"] in (side, "M"):
            return np.array(lm["ras"], float)
    raise KeyError((name, side))


# ---------------------------------------------------------------------------------------------------------- the optic canal, its roof, the strut
def perp_basis(t: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Square to a direction: 'up' (the frame's up, made square to it) and 'side' (lateral on the right of the frame,
    which on the left side's reflected frame is the left's lateral too)."""
    up = np.array([0.0, 0.0, 1.0]) - t[2] * t
    up /= np.linalg.norm(up)
    sd = np.cross(t, up)
    if sd[0] < 0:
        sd = -sd
    return up, sd


def first_bone(S: A.Skull, p: np.ndarray, d: np.ndarray, start: float, reach: float, step: float = 0.25) -> float | None:
    t = np.arange(start, reach + 1e-9, step)
    hit = S.bone_at(p + t[:, None] * d)
    return float(t[int(np.argmax(hit))]) if hit.any() else None


def optic_canal(S: A.Skull) -> dict:
    """The optic canal along the nerve (in the frame the makers cut in): its centre line points from the intracranial
    opening forwards, their directions, and the nerve's radius."""
    C, R = centre_line("Optic nerve (II)", S.side)
    C = S.own(C)
    import skullbase_v3_cavernous as CAV
    C = CAV.resample(C, 0.5)
    if C[0, 1] > C[-1, 1]:
        C = C[::-1]                        # from the chiasm forwards
    r = float(np.median(R))
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    ang = np.linspace(0, 2 * np.pi, CANAL_RAYS, endpoint=False)
    share = np.zeros(len(C))
    for i, (c, t) in enumerate(zip(C, T)):
        up, sd = perp_basis(t)
        dirs = np.cos(ang)[:, None] * up + np.sin(ang)[:, None] * sd
        s = np.arange(0.0, r + CANAL_NEAR_MM + 1e-9, 0.25)
        hit = S.bone_at((c + s[None, :, None] * dirs[:, None, :]).reshape(-1, 3)).reshape(len(dirs), len(s))
        share[i] = hit.any(1).mean()
    ok = share >= CANAL_SHARE
    # the longest stretch meeting the rule (with short gaps)
    best, cur, start, miss = (0, 0), None, 0, 0
    for i, v in enumerate(ok):
        if v:
            if cur is None:
                cur, start = i, i
            miss = 0
            if i - start > best[1] - best[0]:
                best = (start, i)
        elif cur is not None:
            miss += 1
            if miss > CANAL_GAP:
                cur = None
    i0, i1 = best
    return {"C": C[i0:i1 + 1], "T": T[i0:i1 + 1], "r": r, "share": share[i0:i1 + 1],
            "lengthMm": round(float(np.linalg.norm(np.diff(C[i0:i1 + 1], axis=0), axis=1).sum()), 1)}


def to_mask(S: A.Skull, P: np.ndarray) -> np.ndarray:
    m = np.zeros(S.b.shape, bool)
    if len(P):
        ijk = np.rint(nib.affines.apply_affine(S.inv, P)).astype(int)
        ok = (ijk >= 0).all(1) & (ijk < np.array(S.b.shape)).all(1)
        m[tuple(ijk[ok].T)] = True
    return m


def canal_roof(S: A.Skull, cn: dict) -> tuple[np.ndarray, dict]:
    """The optic canal's roof (the anterior root of the anterior clinoid process: Mishra 2017, Tayebi Meybodi 2023): along
    the canal, between its medial and lateral walls as this CT has them (Tayebi Meybodi 2023 delineates the anterior root
    between lines from the canal's medial and lateral aspects), the bone straight above the canal, from its ceiling up to
    where the bone ends (the cranial cavity)."""
    pts, widths, thick = [], [], []
    for c, t in zip(cn["C"], cn["T"]):
        up, sd = perp_basis(t)
        wl = first_bone(S, c, sd, cn["r"] * 0.5, REACH_MM) or cn["r"]
        wm = first_bone(S, c, -sd, cn["r"] * 0.5, REACH_MM) or cn["r"]
        widths.append(wl + wm)
        for u in np.arange(-wm, wl + 1e-9, 0.25):
            q = c + u * sd
            z0 = first_bone(S, q, up, 0.0, REACH_MM)
            if z0 is None:
                continue
            s = np.arange(z0, REACH_MM + 1e-9, 0.25)
            hit = S.bone_at(q + s[:, None] * up)
            n = int(np.argmin(hit)) if not hit.all() else len(hit)
            pts.append(q + s[:n, None] * up)
            thick.append(n * 0.25)
    P = np.vstack(pts) if pts else np.zeros((0, 3))
    m = ndimage.binary_closing(to_mask(S, P), iterations=1) & (S.b > K.SURFACE_LEVEL)
    return m, {"canalWidthMm": [round(float(np.min(widths)), 1), round(float(np.max(widths)), 1)],
               "roofThickMm": [round(float(np.min(thick)), 1), round(float(np.max(thick)), 1)] if thick else None}


def optic_strut(S: A.Skull, cn: dict) -> tuple[np.ndarray, dict]:
    """The optic strut (the clinoid's posterior root: "separates the optic canal from the superior orbital fissure",
    Mishra 2017; "forms the floor of the optic canal", Tayebi Meybodi 2023): over the canal's first STRUT_ALONG_MM from
    its intracranial opening, the bone met on rays from the nerve's centre line towards the nearest of the fissure's
    nerves (as routed through this CT), fanned STRUT_FAN_DEG either side, from the canal's wall to where that bone ends."""
    sof = np.vstack([S.own(centre_line(n, S.side)[0]) for n in SOF_NERVES])
    tree = cKDTree(sof)
    s = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(cn["C"], axis=0), axis=1))]
    pts, runs = [], []
    for c, t, si in zip(cn["C"], cn["T"], s):
        if si > STRUT_ALONG_MM:
            break
        q = sof[tree.query(c)[1]]
        d = q - c
        d = d - (d @ t) * t
        d /= np.linalg.norm(d)
        e = np.cross(t, d)
        for a in np.radians(np.arange(-STRUT_FAN_DEG, STRUT_FAN_DEG + 1e-9, 7.5)):
            ray = np.cos(a) * d + np.sin(a) * e
            z0 = first_bone(S, c, ray, cn["r"] * 0.5, REACH_MM)
            if z0 is None:
                continue
            ss = np.arange(z0, z0 + STRUT_REACH_MM + 1e-9, 0.25)
            hit = S.bone_at(c + ss[:, None] * ray)
            n = int(np.argmin(hit)) if not hit.all() else len(hit)
            pts.append(c + ss[:n, None] * ray)
            runs.append(n * 0.25)
    P = np.vstack(pts) if pts else np.zeros((0, 3))
    m = ndimage.binary_closing(to_mask(S, P), iterations=1) & (S.b > K.SURFACE_LEVEL)
    return m, {"thickMm": [round(float(np.min(runs)), 1), round(float(np.median(runs)), 1), round(float(np.max(runs)), 1)] if runs else None}


def hull_mask(S: A.Skull, m: np.ndarray) -> np.ndarray:
    """The voxels inside the convex hull of a mask's voxels."""
    idx = np.argwhere(m)
    if len(idx) < 5:
        return m.copy()
    hull = Delaunay(idx[ConvexHull(idx).vertices])
    lo, hi = idx.min(0), idx.max(0) + 1
    box = np.stack(np.meshgrid(*[np.arange(lo[k], hi[k]) for k in range(3)], indexing="ij"), -1).reshape(-1, 3)
    inside = hull.find_simplex(box) >= 0
    out = np.zeros(S.b.shape, bool)
    out[tuple(box[inside].T)] = True
    return out


def clinoid_body(S: A.Skull, clinoid: np.ndarray, strut: np.ndarray, cn: dict, taken: np.ndarray) -> np.ndarray:
    """The anterior clinoid process to its roots: the skull base module's clinoid piece (the rest of the ridge from where
    the drilling stops to the tip, and the bone round the tip found on this CT; its lateral root, the sphenoid ridge, is
    the earlier stage) and the strut (its posterior root), with the bone within the convex hull of the two that lies
    lateral to the optic nerve (the canal's medial wall and the planum stay), less what earlier stages took (its anterior
    root, the canal's roof, among them)."""
    H = hull_mask(S, clinoid | strut) & (S.b > K.SURFACE_LEVEL)
    idx = np.argwhere(H)
    P = nib.affines.apply_affine(S.a, idx)
    j = cKDTree(cn["C"]).query(P)[1]
    lateral = np.einsum("ij,ij->i", P - cn["C"][j], np.array([perp_basis(t)[1] for t in cn["T"]])[j]) >= 0
    out = np.zeros(S.b.shape, bool)
    out[tuple(idx[lateral].T)] = True
    return (out | clinoid) & ~taken


# ---------------------------------------------------------------------------------------------------------- the stages
def stages(S: A.Skull, aid: str, loc: dict) -> dict:
    """One side's stages of an approach (in the frame the makers cut in; the masks are on the shared grid):
    {"stages": [(stage id, mask)], "outline": [(id, mask)], "soft", "guard", "measure": {...}}."""
    if aid == "clinoidectomy":
        pt = A.pterional(S)
        flap = pt["cut"] & ~pt["ridge"]
        ridge = pt["ridge"]
        cn = optic_canal(S)
        roof, rinfo = canal_roof(S, cn)
        roof &= ~(flap | ridge)
        strut, sinfo = optic_strut(S, cn)
        strut &= ~(flap | ridge | roof)
        body = clinoid_body(S, pt["clinoid"], strut, cn, flap | ridge | roof)
        # (the process is one piece of bone with its strut: what the skull base module's rule for the rest of the ridge
        # takes apart from it, as bone between the fossae far behind the tip on the left, is not the clinoid)
        tip = A.clinoid_tip(S, S.lm("Anterior clinoid process"))
        lab_, _ = ndimage.label((body | strut) & (S.b > K.SURFACE_LEVEL), np.ones((3, 3, 3)))
        seed = (strut | S.region(lambda P: np.ones(len(P), bool), tip, A.CLINOID_TIP_MM)) & (lab_ > 0)
        body &= np.isin(lab_, np.unique(lab_[seed]))
        # (thin plates with air or the cavity on both sides, as the roof: the smoothed cut averages a piece with what lies
        # round it, so the air next to it counts as taken too, or the smoothing would leave the plate standing (the skull
        # base module does the same for its drilled ridge); spread through air only)
        k = int(np.ceil(2 * pt["softMm"] / STEP))
        air = S.b <= K.SURFACE_LEVEL
        roof = roof | (ndimage.binary_dilation(roof, iterations=k, mask=air | roof) & air & ~(flap | ridge))
        clin = body | strut
        clin = clin | (ndimage.binary_dilation(clin, iterations=k, mask=air | clin) & air & ~(flap | ridge | roof))
        return {"stages": [("craniotomy", flap), ("ridge", ridge), ("roof", roof), ("clinoid", clin)],
                "parts": {"strut": strut, "body": body & ~strut, "shippedClinoid": pt["clinoid"]},
                "soft": pt["softMm"], "guard": pt["guard"], "protect": pt.get("protect"),
                "info": {"canal": {"lengthMm": cn["lengthMm"], "from": S.own(cn["C"][0]).round(2).tolist(), "to": S.own(cn["C"][-1]).round(2).tolist(),
                                   "nerveRadiusMm": round(cn["r"], 2), **rinfo}, "strut": sinfo, **burr_holes(S, pt),
                         # (the parts of the ridge's search drilled and dropped: the build's report only)
                         **({"ridgeParts": pt["ridgeParts"]} if "ridgeParts" in pt else {}),
                         # (the left's points located by rule in place of the fitted model's labels, recorded as the skull
                         # base module records the right's own points: its pterional's "landmarks"; in the model's frame)
                         **({"landmarks": {n_: {**loc[key]["L"], "modelLabelWas": model_left_label(S, n_).round(2).tolist()}
                                           for n_, key in ((FZ_NAME, "frontozygomatic"), (NOTCH_NAME, "supraorbitalNotch"))}}
                            if S.mirror else {})}, "canal": cn}
    if aid == "kawase":
        kw = A.kawase(S)
        return {"stages": [("craniotomy", kw["flap"]), ("rhomboid", kw["drill"] & ~kw["flap"])], "soft": 0.0, "guard": None,
                "info": {"corners": np.round(S.own(kw["corners"]), 2).tolist(), "measured": kw["measured"],
                         "guide": np.round(S.own(kw["guide"]["points"]), 2).tolist()}}
    if aid == "retrosigmoid":
        rs = A.retrosigmoid(S)
        return {"stages": [("craniotomy", rs["cut"])], "soft": rs["softMm"], "guard": None,
                "info": {"keypoint": S.own(rs["keypoint"]).round(1).tolist(), "outlineMm2": rs["areaMm2"], **burr_holes(S, rs)}, "sinusRef": True}
    if aid == "farlateral":
        rs = A.retrosigmoid(S)
        fl = A.far_lateral(S)
        ext = fl["flap"] & ~rs["cut"]
        cond, space = condyle_third(S, loc)
        # (the condyle's piece is drawn as a region of space: its smoothed edge reads that region whole, its air too, on
        # both sides, as the skull base module's orbitozygomatic reads its region-drawn pieces: soft_edge())
        return {"stages": [("craniotomy", rs["cut"]), ("extension", ext)],
                "outline": [("condyle", cond & ~(rs["cut"] | ext))], "soft": rs["softMm"], "guard": None,
                "air": {"condyle": space & (S.b <= K.SURFACE_LEVEL)},
                "info": {"keypoint": S.own(rs["keypoint"]).round(1).tolist(), **burr_holes(S, rs)}, "sinusRef": True}
    raise KeyError(aid)


def burr_holes(S: A.Skull, ap: dict) -> dict:
    """A maker's burr holes (its craniotomy step's), in the model's frame, for the manifest: where they are, and for the
    pterional where the sources place them and how far each was moved onto the flap (skullbase_v3_approach.py,
    hole_onto_flap); how near the real orbit comes to the bone each one's disc drills (skullbase_v3.py validate()); the
    same order."""
    out = {"burrHoles": np.round(S.own(np.array(ap["burrHoles"], float).reshape(-1, 3)), 1).tolist()}
    if "burrHolesPlaced" in ap:
        out["burrHolesPlaced"] = np.round(S.own(np.array(ap["burrHolesPlaced"], float)), 1).tolist()
        out["burrHolesMovedMm"] = ap["burrHolesMovedMm"]
    if "burrHolesOrbitMm" in ap:
        out["burrHolesOrbitMm"] = ap["burrHolesOrbitMm"]
    return out


def condyle_third(S: A.Skull, loc: dict) -> tuple[np.ndarray, np.ndarray]:
    """The condylar extension (Luzzi 2022, Pai 2018: the condyle's posterior third), as the skull base module draws it,
    on the occipital condyle as located on this CT (located()): (its bone, the region of space it is drawn as)."""
    cond = S.own(loc["condyle"][S.side]["ras"])
    near = S.region(lambda P: np.ones(len(P), bool), cond, A.FL_CONDYLE_MM)
    P = nib.affines.apply_affine(S.a, np.argwhere(near))
    y_cut = P[:, 1].min() + A.FL_CONDYLE_SHARE * (P[:, 1].max() - P[:, 1].min())
    space = S.space(lambda Q: Q[:, 1] <= y_cut, cond, A.FL_CONDYLE_MM)
    return space & (S.b > K.SURFACE_LEVEL), space


APPROACHES = ("clinoidectomy", "kawase", "retrosigmoid", "farlateral")
# the skull base module's approach whose pieces a stage shares, and the dissection approach's view there
SHARED = {("retrosigmoid", "R"): "retrosigmoid"}


# ---------------------------------------------------------------------------------------------------------- landmarks located on this CT
def bone_verts(S: A.Skull, base: str, side: str) -> np.ndarray:
    """A bone's vertices (v3's skull, its division into bones by the fitted model) on one side of the midline."""
    sx = 1 if side == "R" else -1
    names = [n for n in S.bones if n == base or n == f"{base}.{side.lower()}"]
    V = np.vstack([np.array(S.bones[n]["verts"], float) for n in names])
    return V[V[:, 0] * sx > 0]


def snap(S: A.Skull, p: np.ndarray, mask: np.ndarray | None = None) -> np.ndarray:
    """The nearest voxel centre of the bone (or of a mask) to p."""
    idx = np.argwhere(mask if mask is not None else S.b > K.SURFACE_LEVEL)
    P = nib.affines.apply_affine(S.a, idx)
    return P[int(np.argmin(np.linalg.norm(P - p, axis=1)))]


PTERION_CONTACT_MM = 1.0    # the parietal bone's vertices this near the sphenoid's: the sphenoparietal suture as divided
CONDYLE_BELOW_MM = (2.0, 12.0)   # the occipital condyle: the bone from this far below the hypoglossal canal ...
CONDYLE_RADIUS_MM = 12.0         # ... within this of the canal's vertical line, lateral to it (drawing choices)


def located_pterion(S: A.Skull, side: str) -> dict:
    """The pterion (the parietal bone's sphenoidal angle): where v3's skull, divided into bones by the fitted model, has
    its parietal bone meet the sphenoid on that side, on the outer surface: the middle of the parietal bone's vertices
    within PTERION_CONTACT_MM of the sphenoid's, carried out to the surface."""
    P, Q = bone_verts(S, "Parietal bone", side), bone_verts(S, "Sphenoid bone", side)
    d = cKDTree(Q).query(P)[0]
    c = P[d <= PTERION_CONTACT_MM]
    m = c.mean(0)
    p = S.surface(m, S.outward(m))
    return {"ras": p.round(2).tolist(), "contactVertices": int(len(c)),
            "how": ("Located on this CT's skull by rule: where its parietal bone meets the sphenoid bone, as the fitted model "
                    "divides this CT's bone into bones (the parietal bone's surface points within "
                    f"{PTERION_CONTACT_MM:g} mm of the sphenoid's, their middle), on the outer surface.")}


def located_condyle(S: A.Skull, side: str) -> dict:
    """The occipital condyle: the middle of the bone below the hypoglossal canal (which runs through the condyle's base)
    and lateral to it, CONDYLE_BELOW_MM below the canal's landmark and within CONDYLE_RADIUS_MM of its vertical line."""
    hc = lm3("Hypoglossal canal", side)
    sx = 1 if side == "R" else -1
    lo, hi = CONDYLE_BELOW_MM
    m = S.region(lambda P: (P[:, 2] <= hc[2] - lo) & (P[:, 2] >= hc[2] - hi) & (np.linalg.norm(P[:, :2] - hc[:2], axis=1) <= CONDYLE_RADIUS_MM)
                 & (P[:, 0] * sx >= hc[0] * sx), hc, hi + CONDYLE_RADIUS_MM)
    c = nib.affines.apply_affine(S.a, np.argwhere(m)).mean(0)
    p = snap(S, c, m)
    return {"ras": p.round(2).tolist(), "boneMl": round(float(m.sum()) * STEP ** 3 / 1000, 2),
            "how": ("Located on this CT by rule: the middle of the bone below the hypoglossal canal (the canal runs through the "
                    f"condyle's base), from {lo:g} to {hi:g} mm below the canal's landmark and within {CONDYLE_RADIUS_MM:g} mm "
                    "of its vertical line, lateral to it (drawing choices).")}


FZ_NAME = "Zygomatic process of frontal bone"
NOTCH_NAME = "(Supra-orbital notch)"


def located_frontozygomatic(S: A.Skull, side: str) -> dict:
    """The upper end of the frontozygomatic suture, where the pterional's keyhole is placed from: located by the skull base
    module's rule for the right's own point (skullbase_v3_approach.frontozygomatic_top, its two numbers), the same rule on
    the left (the owner's choice, 25 December 2026: the left's keyhole had started from the fitted model's left label for
    the zygomatic process of the frontal bone, the right's from this point). In the model's frame: read before the grid is
    seen in the reflected frame (on_side), since the rule reads the bone meshes, which stay in the model's frame."""
    assert not S.mirror, "located_frontozygomatic: the grid must be in the model's frame"
    p = A.frontozygomatic_top(S, side)
    return {"ras": p.round(2).tolist(), "how": A.FZ_HOW}


def located_notch(S: A.Skull, side: str) -> dict:
    """A point near the supraorbital notch, where the pterional's frontal burr hole is placed from: located by the skull
    base module's rule for the right's own point (skullbase_v3_approach.supraorbital_notch), the same rule on the left (the
    owner's choice, 27 December 2026: the left's frontal hole had started from the fitted model's left label for the
    notch). In the model's frame, read before the grid is seen in the reflected frame, as located_frontozygomatic(). It is
    read off the supraorbital nerve as the fitted model draws it, not a notch seen on the CT."""
    assert not S.mirror, "located_notch: the grid must be in the model's frame"
    p = A.supraorbital_notch(S, side)
    return {"ras": p.round(2).tolist(), "how": A.NOTCH_HOW,
            "verify": "TODO(verify): read off the fitted model's supraorbital nerve, not a notch seen on this CT."}


def located_basic(S: A.Skull) -> dict:
    """The points the left's cuts need (the pterion and the condyle both sides, so the right can be compared with the
    fitted model's; the frontozygomatic suture's upper end and the point near the supraorbital notch on the left only: the
    right's are the skull base module's own, skullbase_v3_approach.right_points())."""
    return {"pterion": {s: located_pterion(S, s) for s in SIDES}, "condyle": {s: located_condyle(S, s) for s in SIDES},
            "frontozygomatic": {"L": located_frontozygomatic(S, "L")}, "supraorbitalNotch": {"L": located_notch(S, "L")}}


# ---------------------------------------------------------------------------------------------------------- run
def save_masks(res: dict) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    arrs = {}
    for key, m in res.items():
        arrs[key] = np.argwhere(m).astype(np.int16)
    np.savez_compressed(CACHE, **arrs)


def load_masks(shape) -> dict:
    out = {}
    with np.load(CACHE) as c:
        for k in c.files:
            m = np.zeros(shape, bool)
            if len(c[k]):
                m[tuple(c[k].astype(int).T)] = True
            out[k] = m
    return out


def masks(only: list[str] | None = None) -> int:
    S = A.Skull()
    loc = located_basic(S)
    info = {"located": loc, "approaches": {}}
    res = {}
    if only and CACHE.exists():
        res = load_masks(S.b.shape)
        info = json.loads((OUT / "masks.json").read_text())
        info["located"] = loc
    for aid in APPROACHES:
        if only and aid not in only:
            continue
        for side in SIDES:
            with on_side(S, side, loc):
                st = stages(S, aid, loc)
            for k in [k for k in res if k.startswith(f"{aid}|{side}|")]:
                del res[k]
            for sid, m in st["stages"]:
                res[f"{aid}|{side}|stage|{sid}"] = m
            for sid, m in st.get("outline", []):
                res[f"{aid}|{side}|outline|{sid}"] = m
            for sid, m in st.get("parts", {}).items():
                res[f"{aid}|{side}|part|{sid}"] = m
            if st.get("guard") is not None:
                res[f"{aid}|{side}|guard"] = st["guard"]
            if st.get("protect") is not None:
                res[f"{aid}|{side}|protect"] = st["protect"]
            for sid, m in st.get("air", {}).items():
                res[f"{aid}|{side}|air|{sid}"] = m
            info["approaches"].setdefault(aid, {})[side] = {"soft": st["soft"], "info": st["info"],
                                                            "ml": {k: round(float(m.sum()) * STEP ** 3 / 1000, 2) for k, m in st["stages"]}}
            print(aid, side, info["approaches"][aid][side]["ml"], flush=True)
            del st
            gc.collect()
    save_masks(res)
    (OUT / "masks.json").write_text(json.dumps(info, indent=1))
    return 0


STAGE_NAMES = {
    ("clinoidectomy", "craniotomy"): "Pterional craniotomy",
    ("clinoidectomy", "ridge"): "Sphenoid ridge and temporal squama (drilled)",
    ("clinoidectomy", "roof"): "Optic canal roof",
    ("clinoidectomy", "clinoid"): "Anterior clinoid process and optic strut",
    ("kawase", "craniotomy"): "Temporal craniotomy",
    ("kawase", "rhomboid"): "Petrous apex (Kawase rhomboid)",
    ("retrosigmoid", "craniotomy"): "Retrosigmoid craniotomy",
    ("farlateral", "craniotomy"): "Retrosigmoid craniotomy",
    ("farlateral", "extension"): "Extension to the foramen magnum",
    ("farlateral", "condyle"): "Condylar extension (outline only)",
}
FACES = {"craniotomy": 60_000, "extension": 60_000, "ridge": 40_000, "rhomboid": 40_000}   # (else 20,000)
SIDE_WORD = {"R": "right", "L": "left"}


def side_sinus(side: str):
    """The side's transverse and sigmoid sinuses (centre lines and radii), in the model's frame."""
    sin = json.loads((BUILD / "sinuses.json").read_text())
    return ((np.array(sin["transverse"][side]["path"]), np.array(sin["transverse"][side]["radius"])),
            (np.array(sin["sigmoid"][side]["path"]), np.array(sin["sigmoid"][side]["radius"])))


def surface_points(names, side: str) -> dict:
    """Surface points of shipped structures on one side (the meshes the viewer shows), for distances."""
    return A.structure_points(set(names), side=side)


def measure_piece(aid: str, sid: str, side: str, M: "A.Removed", ctx: dict) -> dict:
    """What the card and the report say of a piece, measured on it as meshed (mm, ml)."""
    out = {"ml": M.ml, "faceOnMm2": round(M.area)}
    if aid in ("retrosigmoid", "farlateral"):
        (tp, tr), (gp, gr) = side_sinus(side)
        out["toTransverseSinusMm"] = round(M.off(tp, tr), 1)
        out["toSigmoidSinusMm"] = round(M.off(gp, gr), 1)
    if aid == "farlateral" and sid in ("extension", "condyle"):
        out["toHypoglossalCanalMm"] = round(M.nearest(lm3("Hypoglossal canal", side)), 1)
        out["toJugularForamenMm"] = round(M.nearest(lm3("Jugular foramen", side)), 1)
    if aid == "clinoidectomy":
        pts = ctx.setdefault(("clin", side), surface_points(["Optic nerve (II)", "Internal carotid artery", "Oculomotor nerve (III)"], side))
        for n_, key in (("Optic nerve (II)", "toOpticNerveMm"), ("Internal carotid artery", "toCarotidMm"), ("Oculomotor nerve (III)", "toOculomotorNerveMm")):
            if n_ in pts:
                out[key] = round(float(cKDTree(pts[n_]).query(M.V)[0].min()), 1)
        out["toClinoidTipMm"] = round(M.nearest(lm3("Anterior clinoid process", side)), 1)
    if aid == "kawase" and sid == "rhomboid":
        pts = ctx.setdefault(("kw", side), surface_points(set(A.KW_KEEP_MM) | {"Inferior petrosal sinus"}, side))
        out["marginsMm"] = {n_: round(float(cKDTree(p_).query(M.V)[0].min()), 1) for n_, p_ in pts.items()}
    return out


def meshes(only: list[str] | None = None) -> int:
    """Each side's copies of the bones its stages cut (that side's node only), and each stage's piece, as GLBs; the
    manifest of them, the stages and what was measured (dissection-manifest.json)."""
    import skullbase_build as SB
    import skullbase_v3 as V3
    from glb import write_glb
    from meshcheck import orient_outward
    S = A.Skull()
    info = json.loads((OUT / "masks.json").read_text())
    MK = load_masks(S.b.shape)
    sbman = {it["id"]: it for it in json.loads((GEN / "sbv3-manifest.json").read_text())["structures"]}
    shipped = json.loads((GEN / "sbv3-approaches.json").read_text())
    items, out, ctx = [], {}, {}
    if only and MANIFEST.exists():      # (the other approaches' files and entries kept as they are)
        old = json.loads(MANIFEST.read_text())
        out = {k: v for k, v in old["approaches"].items() if k not in only}
        items = [it for it in old["structures"] if not any(it["id"].startswith(f"dx_{a}_") for a in only)]
    for f in OUT.glob("*.glb"):
        if not only or any(f.name.startswith(f"dx_{a}_") for a in only):
            f.unlink()

    def entry(src: dict, **kw) -> dict:
        return {**{k: src[k] for k in ("aliases", "colour", "dataset", "source", "licence", "citation", "citationUrls")}, "bytes": 0, "refIds": [], **kw}

    def write(sid_: str, side: str, V, T) -> list:
        T = orient_outward(V, T)
        write_glb(OUT / f"{sid_}.glb", [{"name": side, "positions": V, "normals": SB.normals(V, T), "indices": T, "mode": V3.TRIANGLES}], {"id": sid_})
        c = V.mean(0).round(2).tolist()
        return c
    for aid in APPROACHES:
        if only and aid not in only:
            continue
        for side in SIDES:
            a_info = info["approaches"][aid][side]
            stage_ids = list(a_info["ml"])
            st = [(k, MK[f"{aid}|{side}|stage|{k}"]) for k in stage_ids]
            outl = [(k.split("|")[-1], m) for k, m in MK.items() if k.startswith(f"{aid}|{side}|outline|")]
            soft, guard = a_info["soft"], MK.get(f"{aid}|{side}|guard")
            # (the air of the pieces drawn as regions of space, by piece: their smoothed edge reads it, soft_edge())
            airs = {k.split("|")[-1]: m for k, m in MK.items() if k.startswith(f"{aid}|{side}|air|")}
            air_all = None
            for m in airs.values():
                air_all = m if air_all is None else air_all | m
            # (the burr holes go with the craniotomy step's record: stage_holes)
            rec = {"stages": [], "outline": [], "info": {k: v for k, v in a_info["info"].items() if k not in ("burrHoles", "burrHolesPlaced", "burrHolesMovedMm", "burrHolesOrbitMm", "ridgeParts")}}
            pre = f"dx_{aid}_{side.lower()}"
            if (aid, side) in SHARED:
                # the skull base module's own pieces: its copies of the cut bones, its bone removed
                g = shipped[SHARED[(aid, side)]]
                rec["copies"] = g["bones"]
                rec["shared"] = SHARED[(aid, side)]
                M = A.Removed(*_glb(sbman[g["removed"]]))
                rec["stages"].append({"id": st[0][0], "name": STAGE_NAMES[(aid, st[0][0])], "bone": None, "removed": g["removed"],
                                      "measured": measure_piece(aid, st[0][0], side, M, ctx), **stage_holes(a_info, st[0][0])})
                out.setdefault(aid, {})[side] = rec
                print(aid, side, "shared with the skull base module's", g["removed"], flush=True)
                continue
            cut_all = np.zeros(S.b.shape, bool)
            for _, m in st + outl:
                cut_all |= m
            cutb = set(S.bone_names(cut_all))
            touched = cutb | S.near_bones(cut_all, cutb)
            keep = S.whole_bones(cut_all, cutb) if soft else None
            protect = MK.get(f"{aid}|{side}|protect")
            if protect is not None and keep is not None:
                keep = keep | protect      # (the smoothing takes nothing of the leaf over the hollow behind the rim: pterional())
            bones = S.cut_bones(cut_all, only=touched, soft_mm=soft, guard=guard, keep=keep, air=air_all)
            by_base: dict[str, dict] = {}
            for n, b in bones.items():
                base, sd = SB.split_pair(n)
                by_base.setdefault(base, {})[sd or "M"] = (np.array(b["verts"], float), np.array(b["tris"], int), np.array(b["ao"], float))
            del bones
            copies = []
            for base, sides in sorted(by_base.items()):
                nodes, cent = V3.bone_nodes(sides)
                nodes = [n_ for n_ in nodes if n_["name"] == side]
                if not nodes:
                    continue
                cid = f"{pre}__{SB.slug(base)[3:]}"
                write_glb(OUT / f"{cid}.glb", nodes, {"id": cid})
                src = sbman[SB.slug(base)]
                cut = any(SB.split_pair(c)[0] == base for c in cutb)
                items.append(entry(src, id=cid, name=base, type="bone", file=f"assets/{KIND}/{cid}.glb", category="bone",
                                   replaces=SB.slug(base), centroid={"L": cent[side], "R": cent[side]},
                                   derivation=(f"This model's {base.lower()} with the bone of the {SIDE_WORD[side]} {aid_name(aid)} removed, every stage "
                                               "of it, for the dissection module (pipeline/skullbase_v3_dissection.py)." if cut else
                                               f"This model's {base.lower()}, which the {SIDE_WORD[side]} {aid_name(aid)} does not cut, remeshed within a few "
                                               "millimetres of the cut so that it meets the cut bone on one surface (pipeline/skullbase_v3_dissection.py).")
                                              + V3.brow_note(base)))
                copies.append(cid)
            rec["copies"] = copies
            for kind_, group in (("stages", st), ("outline", outl)):
                for sid_, m in group:
                    lvl = K.SURFACE_LEVEL if soft else 0.5
                    # (in_parts: the pterional's ridge with the side wall, pterional()'s ridgeInParts)
                    field = np.minimum(S.b, S.soft(A.soft_edge(m, airs.get(sid_)), soft, guard, keep, in_parts=sid_ == "ridge")) if soft else m.astype(np.float32)
                    piece = isosurface(field, S.a, lvl, 0.6, FACES.get(sid_, 20_000))
                    del field
                    V, T = np.asarray(piece.vertices).round(3), np.asarray(piece.faces)
                    M = A.Removed(V, T)
                    pid = f"{pre}__{sid_}"
                    c = write(pid, side, V, T)
                    main_bone = S.bone_names(m)
                    src = sbman[SB.slug(SB.split_pair(main_bone[0])[0])] if main_bone else sbman["sb_sphenoid_bone"]
                    name = STAGE_NAMES[(aid, sid_)]
                    how = piece_how(aid, sid_, a_info)
                    items.append(entry(src, id=pid, name=name, type="bone", file=f"assets/{KIND}/{pid}.glb", category="bone",
                                       centroid={"L": c, "R": c}, schematic=True,
                                       derivation=f"{name}, {SIDE_WORD[side]} side, drawn by rule on this model's bone: {M.ml} ml. {how}"))
                    r = {"id": sid_, "name": name, "bone": pid, "measured": measure_piece(aid, sid_, side, M, ctx),
                         **(stage_holes(a_info, sid_) if kind_ == "stages" else {})}
                    if kind_ == "stages":
                        rid = f"{pid}__removed"
                        items.append(entry(src, id=rid, name="Bone removed", type="soft", file=f"assets/{KIND}/{pid}.glb", category="removed",
                                           colour=V3.colour("sbRemoved"), centroid={"L": c, "R": c}, dataset="rule",
                                           source="Cut out of this model's bone by rule", citation=[], citationUrls=[],
                                           derivation=f"{name} ({SIDE_WORD[side]}), the bone this stage of the {aid_name(aid)} removes: {M.ml} ml. {how}"))
                        r["removed"] = rid
                    rec[kind_].append(r)
                    print(aid, side, sid_, r["measured"], flush=True)
            if aid == "kawase":     # the rhomboid drawn on the floor (the skull base module's guide; on the left this side's own)
                if side == "R":
                    rec["guide"] = shipped["kawase"]["guides"][0]
                else:
                    gid = f"{pre}__guide"
                    pts = np.array(a_info["info"]["guide"])
                    gv, gn, gt = SB.tube(np.c_[pts, np.full(len(pts), 0.35)])
                    write_glb(OUT / f"{gid}.glb", [{"name": side, "positions": gv, "normals": gn, "indices": gt, "mode": V3.TRIANGLES}], {"id": gid})
                    g0 = sbman[shipped["kawase"]["guides"][0]]
                    gc_ = gv.mean(0).round(2).tolist()
                    items.append({**{k: g0[k] for k in ("aliases", "colour", "dataset", "source", "licence", "citation", "citationUrls", "derivation")},
                                  "id": gid, "name": g0["name"], "type": g0["type"], "file": f"assets/{KIND}/{gid}.glb", "bytes": 0, "refIds": [],
                                  "category": "guide", "schematic": True, "centroid": {"L": gc_, "R": gc_}})
                    rec["guide"] = gid
            out.setdefault(aid, {})[side] = rec
            del cut_all, keep, airs, air_all
            gc.collect()
    for it in items:        # (each belongs to its approach in this module: drawn only where a step plan names it)
        it.setdefault("approach", "dissection-" + it["id"].split("_")[1])
    doc = {"generatedBy": "pipeline/skullbase_v3_dissection.py",
           "note": ("The dissection module's bone removal on both sides, in stages, cut out of the skull base model's bone (this CT) by "
                    "the skull base module's rules for its craniotomies, on each side from that side's own landmarks and sinuses."),
           "structures": items, "approaches": out, "located": info["located"]}
    MANIFEST.write_text(json.dumps(doc, indent=1, ensure_ascii=False))
    print("structures", len(items))
    return 0


def stage_holes(a_info: dict, sid: str) -> dict:
    """The burr holes of an approach's craniotomy step, for its stage record (the check that each lies within
    A.HOLE_REACH_MM of the piece: tests/unit/burr-holes.test.ts; that its disc keeps A.HOLE_ORBIT_MM off the real orbit:
    skullbase_v3.py validate())."""
    inf = a_info["info"]
    if sid != "craniotomy" or "burrHoles" not in inf:
        return {}
    return {k: inf[k] for k in ("burrHoles", "burrHolesPlaced", "burrHolesMovedMm", "burrHolesOrbitMm") if k in inf}


# The left clinoidectomy's keyhole stands on the fitted model's bone, not this person's (the owner's wording, 29 December
# 2026). Measured on this skull: the drawn outer surface within 5 mm of the hole lies a median 3.2 mm (10th to 90th percentile
# 1.7 to 4.9) from the CT's own bone mask, 3.5 mm from its bone over 400 HU; every other hole of either side 2.0 mm or less.
# The words hold for the hole at this place (mm): one that has moved more than 1 mm from it is to be measured again.
ON_MODEL_KEYHOLE = (np.array([-50.1, 29.7, 29.9]), "about 3 mm")


def piece_how(aid: str, sid: str, a_info: dict) -> str:
    """A piece's description (PIECE_HOW); the clinoidectomy's craniotomy says how far this side's burr holes were moved
    onto the flap by rule, if any was (measured; skullbase_v3_approach.py, hole_onto_flap; a hole moved less than
    A.HOLE_SAY_MM is not named), and that the left keyhole stands on the model's bone (ON_MODEL_KEYHOLE)."""
    how = PIECE_HOW[(aid, sid)]
    mv = a_info["info"].get("burrHolesMovedMm") if (aid, sid) == ("clinoidectomy", "craniotomy") else None
    if mv and any(d >= A.HOLE_SAY_MM for d in mv):
        names = ("the keyhole", "the frontal hole", "the temporal hole", "the posterior hole")
        moved = [f"{n_} moved {d:.0f} mm" for n_, d in zip(names, mv) if d >= A.HOLE_SAY_MM]
        # (a_info's first hole is the keyhole, in the model's frame: the left's x is negative)
        model, key, (at, far) = "", np.array(a_info["info"]["burrHoles"][0], float), ON_MODEL_KEYHOLE
        if key[0] < 0:
            if np.linalg.norm(key - at) > 1.0:
                raise SystemExit(f"piece_how: the left keyhole {key.tolist()} has moved from {at.tolist()}: measure again how "
                                 "far outside the CT's own bone it stands (ON_MODEL_KEYHOLE)")
            model = f"; the keyhole stands on the model’s bone, {far} outside this person’s own"
        how = how.replace("four burr holes (pipeline/skullbase_v3_approach.py, pterional)",
                          "four burr holes (pipeline/skullbase_v3_approach.py, pterional; on this side "
                          + " and ".join(moved) + " onto the flap by rule from where the sources place "
                          + ("it" if len(moved) == 1 else "them") + model + ")")
        assert how != PIECE_HOW[(aid, sid)], "piece_how: the clinoidectomy craniotomy's text has changed"
    return how


def _glb(it: dict):
    from glb import read_glb_full
    d = read_glb_full(BUILD / Path(it["file"]).name)
    n = d.get("R") or next(iter(d.values()))
    return n["positions"], n["indices"].reshape(-1, 3)


def aid_name(aid: str) -> str:
    return {"clinoidectomy": "extradural anterior clinoidectomy", "kawase": "anterior petrosectomy (Kawase)",
            "retrosigmoid": "retrosigmoid craniotomy", "farlateral": "far lateral approach"}[aid]


PIECE_HOW = {
    ("clinoidectomy", "craniotomy"): ("The skull base module's pterional flap through four burr holes (pipeline/skullbase_v3_approach.py, "
                                      "pterional), without the drilled ridge."),
    ("clinoidectomy", "ridge"): ("The skull base module's drilling of the lateral sphenoid ridge, to two-thirds of the way from the pterion to "
                                 "the anterior clinoid process's tip (Yasargil's modification, Yilmaz 2025). "
                                 # (the owner's wording, 29 December 2026)
                                 "With it, the temporal squama and greater wing left below the opening, down to the middle fossa floor and, "
                                 "behind, to the upper surface of the zygomatic arch’s root (drawn by rule)."),
    ("clinoidectomy", "roof"): ("The optic canal's roof, the clinoid's anterior root (Mishra 2017; Tayebi Meybodi 2023): along the canal as "
                                "this CT has it (where rays from the routed optic nerve meet bone on 60 % of sides within 2 mm of it), "
                                "between the canal's medial and lateral walls, the bone straight above the canal up to where it ends."),
    ("clinoidectomy", "clinoid"): ("The anterior clinoid process with the optic strut, its posterior root (Mishra 2017; Tayebi Meybodi 2023): "
                                   "the strut as the bone between the optic canal and the superior orbital fissure over the canal's first "
                                   f"{STRUT_ALONG_MM:g} mm (the strut's mean width, Tayebi Meybodi 2023), on rays from the nerve towards the "
                                   f"fissure's nerves fanned {STRUT_FAN_DEG:g} degrees either side (a drawing choice); the process as the skull "
                                   "base module draws it (the rest of the ridge to the tip found on this CT, and the bone round the tip), and "
                                   "the bone in the convex hull of the two lateral to the optic nerve. Its lateral root, the sphenoid ridge, "
                                   "and its anterior root, the canal's roof, are the earlier stages."),
    ("kawase", "craniotomy"): ("The skull base module's temporal flap for the anterior petrosectomy (two thirds in front of the external "
                               "auditory canal, Flores-Justa 2021), flush with the middle fossa floor."),
    ("kawase", "rhomboid"): ("The petrous apex drilled within the rhomboid of this side's petrous apex, the meeting of the greater petrosal "
                             "nerve with V3, the geniculate ganglion and the arcuate eminence (Signoretti 2025), down to the inferior "
                             "petrosal sinus, kept off the carotid, the cochlea and labyrinth and the nerves (the skull base module's rule)."),
    ("retrosigmoid", "craniotomy"): ("The skull base module's retrosigmoid flap: its upper edge along this side's transverse sinus, its "
                                     "front edge along the sigmoid sinus (Jian 2021), the sinuses traced through this CT's lumen."),
    ("farlateral", "craniotomy"): ("The retrosigmoid flap (as the retrosigmoid approach's), the far lateral approach's first opening."),
    ("farlateral", "extension"): ("The skull base module's far lateral craniectomy, without the condyle, beyond the retrosigmoid flap: "
                                  "down along the sigmoid sinus's posterior margin and through the foramen magnum's posterior rim "
                                  "(Luzzi 2022: the retrosigmoid opening extended to the lateral rim)."),
    ("farlateral", "condyle"): ("The condylar extension as an outline only, never removed in these steps: the occipital condyle's posterior "
                                "third (Luzzi 2022), drawn by the skull base module's rule on the condyle as located on this CT."),
}


# ---------------------------------------------------------------------------------------------------------- landmark points (part C)
HIATUS_ABOVE_MM = 1.0       # the greater petrosal nerve's hiatus: the first point, from the ganglion, with the cranial cavity
#                             this far above the nerve's surface (a drawing choice)
RIDGE_SLAB_MM = 1.5         # the petrous ridge above the meatus: the highest bone within this of the plane across the ridge
RIDGE_REACH_MM = 12.0       # ... through the meatus's opening, within this of the opening (drawing choices)
JT_REACH_MM = 20.0          # the jugular tubercle: looked for this far above the hypoglossal canal
MASTOID_BEHIND_MM = 0.0     # the mastoid tip: the lowest temporal bone behind and lateral to the facial nerve's distal end
BRIDGE_TUBE_MM = 3.0        # an interclinoid bridge: bone joining the two clinoids within this of the line between their tips
RING_RAYS = 36              # a caroticoclinoid foramen: rays round the carotid at the clinoid's tip ...
RING_REACH_MM = 4.0         # ... meeting bone within this of its wall on every one of them


def impression(TRG, M, bone, F: np.ndarray) -> dict:
    """skullbase_trigeminal.impression's rule (the same constants), with one difference: where the nerve as drawn ends at
    the ganglion before the bone under it falls away in front, its end is the run's front (said in the point's text)."""
    C5 = TRG.tube_centreline(M.mesh(M.cfg["nerve"], "R"))
    porus = C5[int(np.argmin(TRG.Surf(M.mesh(M.cfg["sps"], "R")).closest(C5)[1]))]
    C = TRG.resample(C5, TRG.IMPRESSION_STEP_MM)
    if np.linalg.norm(C[0] - F) > np.linalg.norm(C[-1] - F):
        C = C[::-1]
    sa = TRG.arclen(C)
    h = TRG.surface_below(bone, C)
    ip = int(np.argmin(np.linalg.norm(C - porus, axis=1)))
    k = int(round(TRG.EDGE_RUN_MM / TRG.IMPRESSION_STEP_MM))
    at_end = []

    def edge(step: int) -> int:
        i = ip
        while 0 <= i + step * k < len(C):
            nxt = h[i + step * k]
            if not np.isfinite(nxt) or nxt < h[i] - TRG.EDGE_FALL_MM:
                return i
            i += step
        at_end.append(step)
        return i
    i0, i1 = edge(-1), edge(1)
    if 1 in at_end:
        raise RuntimeError("no back edge of the petrous apex under the nerve")
    im = int(np.argmin(np.abs(sa - 0.5 * (sa[i0] + sa[i1]))))
    return {"middle": np.array([C[im, 0], C[im, 1], h[im]]), "run": float(sa[i1] - sa[i0]), "porus": porus, "frontAtEnd": -1 in at_end}


class _TrigShim:
    """What skullbase_trigeminal.impression() reads of a model, on one side: the nerve and the superior petrosal sinus as
    shipped (their build files), mirrored onto the right where the side is the left (the function reads 'R')."""

    def __init__(self, side: str):
        import trimesh
        self.key, self.cfg, self.side, self.tm = "v3-dissection", {"nerve": "tb_trigeminal_nerve_v", "sps": "sb_superior_petrosal_sinus"}, side, trimesh

    def mesh(self, sid: str, side: str | None = None):
        from glb import read_glb_full
        it = {i["id"]: i for i in json.loads((GEN / "sbv3-manifest.json").read_text())["structures"]}[sid]
        n = read_glb_full(ROOT / "data" / "build" / it["file"].replace("assets/", ""))[self.side]
        V = n["positions"] * ([-1.0, 1.0, 1.0] if self.side == "L" else 1.0)
        T = n["indices"].reshape(-1, 3)
        return self.tm.Trimesh(V, T[:, ::-1] if self.side == "L" else T, process=False)


def landmark(name: str, side: str, ras, how: str, frm: list[str] | None = None) -> dict:
    slug = "".join(ch if ch.isalnum() else "_" for ch in name.lower()).strip("_")
    while "__" in slug:
        slug = slug.replace("__", "_")
    return {"id": f"lm_dx_{slug}_{side.lower()}", "name": name, "bone": BONE_OF[name], "part": None,
            "ras": np.round(np.asarray(ras, float), 2).tolist(), "side": side, "boneFrom": "located on this CT",
            "distanceToBoneMm": 0.0, "how": how, **({"from": frm} if frm else {})}


BONE_OF = {"Optic strut": "Sphenoid bone", "Anterior root of the anterior clinoid process": "Sphenoid bone",
           "Lateral root of the anterior clinoid process": "Sphenoid bone", "Hiatus of the greater petrosal nerve": "Temporal bone",
           "Trigeminal impression": "Temporal bone", "Porus trigeminus": "Temporal bone", "Petrous ridge": "Temporal bone",
           "Dorello’s canal": "Temporal bone", "Mastoid tip": "Temporal bone", "Superior nuchal line": "Occipital bone",
           "Occipital condyle": "Occipital bone", "Jugular tubercle": "Occipital bone", "Asterion": "Occipital bone",
           "Mastoid emissary foramen": "Temporal bone", "Posterior condylar canal": "Occipital bone"}


def landmarks() -> int:
    """The points the dissection steps name, both sides, located on this CT (or on what is drawn on it, said so); and what
    was looked for and not found. Into dissection-manifest.json ('landmarks', 'notFound', 'checks')."""
    import skullbase_trigeminal as TRG
    S = A.Skull()
    MK = load_masks(S.b.shape)
    info = json.loads((OUT / "masks.json").read_text())
    loc = info["located"]
    bone = S.b > K.SURFACE_LEVEL
    out, checks = [], {}
    up = np.array([0.0, 0.0, 1.0])
    for side in SIDES:
        sx = 1.0 if side == "R" else -1.0
        # the clinoid's roots (the stage pieces' own voxels, before their spread through air)
        roof = MK[f"clinoidectomy|{side}|stage|roof"] & bone
        strut = MK[f"clinoidectomy|{side}|part|strut"] & bone
        body = MK[f"clinoidectomy|{side}|part|body"] & bone
        ridge = MK[f"clinoidectomy|{side}|stage|ridge"] & bone
        mid = lambda m: snap(S, nib.affines.apply_affine(S.a, np.argwhere(m)).mean(0), m)   # noqa: E731
        out.append(landmark("Optic strut", side, mid(strut),
                            "Located on this CT: the middle of the optic strut as this module draws it (the bone between the optic "
                            "canal and the superior orbital fissure at the canal's intracranial end: the clinoidectomy's last stage)."))
        out.append(landmark("Anterior root of the anterior clinoid process", side, mid(roof),
                            "Located on this CT: the middle of the optic canal's roof as this module draws it (the bone straight above "
                            "the canal, between its walls: the clinoidectomy's third stage)."))
        lat = body & ndimage.binary_dilation(ridge, iterations=2)
        if not lat.any():
            lat = body
        out.append(landmark("Lateral root of the anterior clinoid process", side, mid(lat),
                            "Located on this CT: where the clinoid process as this module draws it meets the drilled sphenoid ridge "
                            "(the lesser wing), the middle of its bone within 1 mm of the ridge's."))
        # the greater petrosal nerve's hiatus
        C, R = centre_line("Greater petrosal nerve", side)
        gg = lm3("Geniculate ganglion", side)
        if np.linalg.norm(C[0] - gg) > np.linalg.norm(C[-1] - gg):
            C, R = C[::-1], R[::-1]
        import skullbase_v3_cavernous as CAV
        Cr = CAV.resample(C, 0.25)
        r = float(np.median(R))
        open_ = S.cavity_at(Cr + (r + HIATUS_ABOVE_MM) * up)
        i = int(np.argmax(open_)) if open_.any() else None
        if i is not None:
            out.append(landmark("Hiatus of the greater petrosal nerve", side, Cr[i],
                                "Located on what is drawn on this CT: where the greater petrosal nerve (drawn by rule from the geniculate "
                                f"ganglion towards foramen lacerum) first has the cranial cavity {HIATUS_ABOVE_MM:g} mm above it, followed "
                                f"from the ganglion: {float(np.linalg.norm(np.diff(Cr[:i + 1], axis=0), axis=1).sum()):.1f} mm along it.",
                                ["Greater petrosal nerve", "Geniculate ganglion"]))
        # the trigeminal impression and the porus trigeminus (skullbase_trigeminal.py's rule, on this side)
        Ms = _TrigShim(side)
        ov = lm3("Foramen ovale", side) * [sx, 1.0, 1.0]
        bone_fn = (lambda P: S.bone_at(np.atleast_2d(P) * [sx, 1.0, 1.0]))
        imp = impression(TRG, Ms, bone_fn, ov)
        back = lambda p: np.asarray(p, float) * [sx, 1.0, 1.0]   # noqa: E731
        checks[f"impression{side}"] = {"middle": back(imp["middle"]).round(2).tolist(), "runMm": round(imp["run"], 1)}
        out.append(landmark("Trigeminal impression", side, back(imp["middle"]),
                            "Located on this CT by the skull base module's rule (skullbase_trigeminal.py): the bone's upper surface "
                            "straight below the trigeminal nerve where it crosses the petrous apex, edge to edge, its middle "
                            f"({imp['run']:.1f} mm between the edges)"
                            + ("; in front, where the nerve as drawn meets the ganglion before the bone falls away, from there." if imp["frontAtEnd"] else "."),
                            ["Trigeminal nerve (V)", "Superior petrosal sinus"]))
        out.append(landmark("Porus trigeminus", side, back(imp["porus"]),
                            "Located on what is drawn on this CT (the skull base module's rule): the trigeminal nerve's point nearest the "
                            "superior petrosal sinus.", ["Trigeminal nerve (V)", "Superior petrosal sinus"]))
        # the petrous ridge above the meatus
        apex, ae, iam = lm3("Apex of petrous part", side), lm3("Arcuate eminence", side), lm3("Internal acoustic meatus", side)
        ax = ae - apex
        ax[2] = 0.0
        ax /= np.linalg.norm(ax)
        reg = S.region(lambda P: (np.abs((P - iam) @ ax) <= RIDGE_SLAB_MM), iam + [0, 0, RIDGE_REACH_MM / 2], RIDGE_REACH_MM)
        P = nib.affines.apply_affine(S.a, np.argwhere(reg))
        P = P[np.linalg.norm((P - iam)[:, :2], axis=1) <= RIDGE_REACH_MM]
        top = P[int(np.argmax(P[:, 2]))]
        out.append(landmark("Petrous ridge", side, top,
                            "Located on this CT: the crest of the petrous bone above the internal acoustic meatus (the highest bone within "
                            f"{RIDGE_SLAB_MM:g} mm of the plane across the ridge through the meatus's opening, within {RIDGE_REACH_MM:g} mm "
                            "of the opening).", ["Internal acoustic meatus", "Apex of petrous part", "Arcuate eminence"]))
        # Dorello’s canal
        C6, _ = centre_line("Abducens nerve (VI)", side)
        d = int(np.argmin(np.linalg.norm(C6 - apex, axis=1)))
        out.append(landmark("Dorello’s canal", side, C6[d],
                            "Located on what is drawn on this CT: where the abducens nerve, routed by rule under the petroclinoid "
                            "(Gruber's) ligament at the petrous apex, passes nearest the apex.", ["Abducens nerve (VI)", "Apex of petrous part"]))
        # the mastoid tip
        T_ = bone_verts(S, "Temporal bone", side)
        fe = lm3("Distal end of the specimen's facial nerve", side)
        sel = T_[(T_[:, 0] * sx >= fe[0] * sx) & (T_[:, 1] <= fe[1] + MASTOID_BEHIND_MM)]
        tip = sel[int(np.argmin(sel[:, 2]))]
        out.append(landmark("Mastoid tip", side, tip,
                            "Located on this CT's skull: the lowest point of the temporal bone lateral to and behind the facial nerve's "
                            "end at the stylomastoid foramen (the styloid process lies in front of it).", ["Temporal bone"]))
        # the occipital condyle (as the cuts use it)
        out.append(landmark("Occipital condyle", side, loc["condyle"][side]["ras"], loc["condyle"][side]["how"]))
        # the jugular tubercle: the bone straight above the hypoglossal canal, its top
        hc = lm3("Hypoglossal canal", side)
        zs = np.arange(0.0, JT_REACH_MM, 0.25)
        col = S.bone_at(hc + zs[:, None] * up)
        j0 = int(np.argmax(col)) if col.any() else None
        if j0 is not None:
            j1 = j0 + int(np.argmin(col[j0:])) if not col[j0:].all() else len(col)
            out.append(landmark("Jugular tubercle", side, hc + zs[j1 - 1] * up,
                                "Located on this CT: the top of the bone straight above the hypoglossal canal (the tubercle overlies the "
                                f"canal), {zs[j1 - 1]:.1f} mm above the canal's landmark.", ["Hypoglossal canal"]))
        # checks: an interclinoid bridge, a caroticoclinoid foramen
        acp, pcp = lm3("Anterior clinoid process", side), lm3("Posterior clinoid process", side)
        seg = pcp - acp
        tube = S.region(lambda P: np.linalg.norm(P - (acp + np.clip(((P - acp) @ seg) / (seg @ seg), 0, 1)[:, None] * seg), axis=1) <= BRIDGE_TUBE_MM,
                        (acp + pcp) / 2, np.linalg.norm(seg) / 2 + BRIDGE_TUBE_MM + 1)
        lab, _ = ndimage.label(tube, np.ones((3, 3, 3)))
        ia, ip = [tuple(np.rint(nib.affines.apply_affine(S.inv, p)).astype(int)) for p in (snap(S, acp, tube), snap(S, pcp, tube))]
        bridged = bool(lab[ia] and lab[ia] == lab[ip])
        Ci, Ri = centre_line_ica(side)
        k = int(np.argmin(np.linalg.norm(Ci - acp, axis=1)))
        t = Ci[min(k + 1, len(Ci) - 1)] - Ci[max(k - 1, 0)]
        t /= np.linalg.norm(t)
        u_, s_ = perp_basis(t)
        ang = np.linspace(0, 2 * np.pi, RING_RAYS, endpoint=False)
        hits = [first_bone(S, Ci[k], np.cos(a_) * u_ + np.sin(a_) * s_, Ri[k], Ri[k] + RING_REACH_MM) is not None for a_ in ang]
        ring = float(np.mean(hits))
        checks[side] = {"interclinoidBridge": bridged, "ringRoundCarotidShare": round(ring, 2),
                        "carotidPointNearClinoidTipMm": round(float(np.linalg.norm(Ci[k] - acp)), 1)}
    doc = json.loads(MANIFEST.read_text())
    doc["landmarks"] = out
    doc["checks"] = checks
    MANIFEST.write_text(json.dumps(doc, indent=1, ensure_ascii=False))
    for l in out:
        print(l["id"], l["ras"])
    print(json.dumps(checks, indent=1))
    return 0


def centre_line_ica(side: str) -> tuple[np.ndarray, np.ndarray]:
    """The internal carotid artery's centre line on one side (its CT label's mesh, as shipped; thinned by rings)."""
    from glb import read_glb_full
    import skullbase_v3_cavernous as CAV
    it = manifest_items()["Internal carotid artery"]
    V = read_glb_full(ROOT / "data" / "build" / it["file"].replace("assets/", ""))[side]["positions"]
    # (a segmented vessel, not a tube: its centre line as the means of its vertices in 1 mm slabs along z, near the clinoid)
    zs = np.arange(V[:, 2].min(), V[:, 2].max(), 1.0)
    C, R = [], []
    for z in zs:
        sel = np.abs(V[:, 2] - z) < 0.5
        if sel.sum() >= 8:
            c = V[sel].mean(0)
            C.append(c)
            R.append(float(np.median(np.linalg.norm(V[sel][:, :2] - c[:2], axis=1))))
    return np.array(C), np.array(R)


def file_bytes() -> int:
    """The shipped files' sizes into the manifest (after compress.mjs); a file named there and not shipped is an error."""
    doc = json.loads(MANIFEST.read_text())
    for it in doc["structures"]:
        f = REPO / "public" / it["file"]
        if not f.exists():
            raise SystemExit(f"missing {f}")
        it["bytes"] = f.stat().st_size
    shipped = {Path(it["file"]).name for it in doc["structures"]}
    stale = [f.name for f in (REPO / "public" / "assets" / KIND).glob("*.glb") if f.name not in shipped]
    for name in stale:
        (REPO / "public" / "assets" / KIND / name).unlink()
    MANIFEST.write_text(json.dumps(doc, indent=1, ensure_ascii=False))
    print("files", len(shipped), "removed stale", stale)
    return 0


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "masks":
        sys.exit(masks(sys.argv[2:] or None))
    if cmd == "bytes":
        sys.exit(file_bytes())
    if cmd == "landmarks":
        sys.exit(landmarks())
    if cmd == "meshes":
        sys.exit(meshes(sys.argv[2:] or None))
    raise SystemExit(__doc__)
