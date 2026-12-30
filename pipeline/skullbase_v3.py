"""Skull base v3: the temporal bone in detail, on the CT of Skull base v2.

  pipeline/.venv/bin/python -I -W ignore pipeline/skullbase_v3.py
  then: node pipeline/compress.mjs skullbase-v3, pipeline/.venv/bin/python -I pipeline/skullbase_v3.py finalize

Bone and the labelled vessels are the CT angiogram's (TopBrain 2025, case 011): v2's meshes, reused as they are. A CT does
not show the nerves, and this one blurs the canals, so the contents of the temporal bone come from a real ear: the OpenEar
library (Sieber et al. 2019, CC BY 4.0), whose eight cadaver temporal bones were imaged by cone-beam CT and micro-slicing
and segmented at 0.125 mm. Specimen ALPHA (SPECIMEN) is registered onto each temporal bone of this CT: a similarity
transform (rotation, shift and one scale) that maximises the correlation between the specimen's bone and the CT's bone
within ROI_MM of its labyrinth (a global search over rotations, then a local optimisation), started from a point picked
by hand on the CT's slices (START). The left ear is the specimen mirrored. Its facial nerve, chorda tympani,
cochleovestibular nerve, perilymphatic spaces (cochlea, vestibule, semicircular canals), ossicles, tympanic membrane and
petrous carotid then follow the transform, consistent with each other as they were in that ear. CROSSCHECK specimens are
registered the same way and their landmarks compared, as a measure of how far a different ear would put them.
The greater petrosal nerve, which no specimen segments, is drawn by rule (see gspn()).

Inputs: the CT and its labels (pipeline/data/raw/topbrain/), v2's frame (pipeline/data/build/skullbase-ct/frame.npz, written
by skullbase_ct.py), v2's manifest (src/data/generated/sbct-manifest.json) and the OpenEar volumes (fetch_openear.py).
Writes pipeline/data/build/skullbase-v3/*.glb, src/data/generated/sbv3-{manifest,landmarks,definitions,fit}.json.
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
from scipy import ndimage, optimize
from scipy.sparse import csgraph, coo_matrix
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from skimage.morphology import skeletonize

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import nrrd_read  # noqa: E402
import skullbase_v3_tentorium as TENT  # noqa: E402
from build import isosurface  # noqa: E402
from glb import TRIANGLES, write_glb  # noqa: E402
from vessel_route import ROUTED  # noqa: E402

REPO = ROOT.parent
KIND = "skullbase-v3"
PREFIX = "sbv3"
BUILD = ROOT / "data" / "build" / KIND
GEN = REPO / "src" / "data" / "generated"
PUBLIC = REPO / "public" / "assets"
CT_PATH = ROOT / "data" / "raw" / "topbrain" / "topcow_ct_011_0000.nii.gz"
FRAME = ROOT / "data" / "build" / "skullbase-ct" / "frame.npz"
ZEXPORT = ROOT / "data" / "build" / "skullbase" / "export.json"     # Z-Anatomy's definitions (Wikipedia texts)
OPENEAR = ROOT / "data" / "raw" / "openear"
PALETTE = json.loads((REPO / "src" / "data" / "palette.json").read_text())
DATASET_V2_LICENCE = "TopBrain data: open use with attribution, non-commercial (University Hospital Zurich); Z-Anatomy CC BY-SA 4.0"

IAM = "Nerves in the internal acoustic meatus (VII, VIII)"
SPEC_CAROTID = "Internal carotid artery (petrous part)"     # the specimen's: guides the trace of this patient's own
CAROTID = "Internal carotid artery (petrous and lacerum parts)"
OVER_SSC = "Bone over the superior semicircular canal"   # where the arcuate eminence is, when it marks the canal
SPECIMEN = "ALPHA"                 # the best fit of the eight on both sides (correlation, scale near 1, and its carotid,
CROSSCHECK = ["EPSILON", "ZETA"]   # nerve and ear canal falling in the CT's lumen, fluid and air): see the fit report
# the labyrinth of each ear on the CT, picked by hand on its axial slices (scanner mm): only the search's starting point
START = {"R": (31.0, 132.0, -293.0), "L": (-43.0, 145.0, -289.0)}
ROI_MM = 14.0          # the registration compares bone within this radius of the labyrinth
SCALE_RANGE = (0.85, 1.18)
MIN_CORRELATION = 0.6   # below this a fit is taken to have failed
SHIFT_MAX_MM = 10.0
CT_BONE = (300.0, 1400.0)  # HU mapped to 0..1 bone for the comparison
SPEC_BLUR_MM = 0.7          # the specimen's 0.125 mm bone is blurred to about the CT's resolution

# the specimen's segments carried over: our name, category, colour token, faces; matched on lower-case name fragments
PARTS = [
    ("Facial nerve (VII)", "nerve", "sbNerve", 12000, ("facial",)),
    ("Chorda tympani", "nerve", "sbNerve", 3000, ("chorda",)),
    # OpenEar's "cochleovestibular nerve" fills the canal's lumen (ALPHA: 222 mm3), so it stands for all the canal holds
    (IAM, "nerve", "sbNerve", 8000, ("cochleo", "vestibulo", "vestibuc", "vestibulc", "cochlear vest")),
    ("Scala tympani", "labyrinth", "sbLabyrinth", 8000, ("scala tymp",)),
    ("Scala vestibuli, vestibule and semicircular canals", "labyrinth", "sbLabyrinth", 14000, ("scala vest", "scala_vest")),
    ("Malleus", "ossicle", "sbBone", 4000, ("malleus",)),
    ("Incus", "ossicle", "sbBone", 4000, ("incus",)),
    ("Stapes", "ossicle", "sbBone", 2000, ("stapes",)),
    ("Tympanic membrane", "membrane", "sbMembrane", 4000, ("tympanic m", "tympanic d", "tympanic_m")),
    ("Internal carotid artery (petrous part)", "artery", "sbArtery", 8000, ("carot",)),
]


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def colour(token: str) -> dict:
    return {"token": token, "light": PALETTE["light"][token], "dark": PALETTE["dark"][token]}


# ---------------------------------------------------------------- the CT, the frame and the specimens
class CT:
    def __init__(self):
        img = nib.load(CT_PATH)
        self.aff = img.affine
        self.inv = np.linalg.inv(img.affine)
        hu = np.asanyarray(img.dataobj).astype(np.float32)
        self.hu = hu
        self.bone = np.clip((hu - CT_BONE[0]) / (CT_BONE[1] - CT_BONE[0]), 0, 1)
        f = np.load(FRAME)
        self.R, self.fossa = f["R"], f["fossa"]

    def sample(self, vol, P):
        q = (self.inv @ np.c_[P, np.ones(len(P))].T)[:3]
        return ndimage.map_coordinates(vol, q, order=1, mode="constant", cval=0)

    def to_frame(self, P):
        return (np.atleast_2d(P) - self.fossa) @ self.R

    def frame_affine(self) -> np.ndarray:
        F = np.eye(4)
        F[:3, :3] = self.R.T
        F[:3, 3] = -self.R.T @ self.fossa
        return F


class Specimen:
    def __init__(self, name: str):
        self.name = name
        bone, _, self.a_bone = nrrd_read.read(OPENEAR / name / "Bone.nrrd")
        seg, f, self.a_seg = nrrd_read.read(OPENEAR / name / "Segmentation.seg.nrrd")
        self.names = [g["name"] for g in f["segments"]]
        vs = abs(np.linalg.det(self.a_bone[:3, :3])) ** (1 / 3)
        self.blur = ndimage.gaussian_filter(bone.astype(np.float32), SPEC_BLUR_MM / vs)
        self.inv_bone = np.linalg.inv(self.a_bone)
        self.masks = {}
        for name_, cat, tok, faces, keys in PARTS:
            idx = [i for i, n in enumerate(self.names) if any(k in n.lower() for k in keys)]
            if idx:
                self.masks[name_] = np.any(seg[idx] > 0, axis=0)
        for i, n in enumerate(self.names):      # the round window, where the specimen has it
            if n.strip().lower() in ("rw", "round window"):
                self.masks["Round window"] = seg[i] > 0
        del seg
        lab = self.masks["Scala tympani"] | self.masks["Scala vestibuli, vestibule and semicircular canals"]
        self.c_lab = (self.a_seg @ np.r_[np.argwhere(lab).mean(0), 1])[:3]

    def sample_bone(self, P):
        q = (self.inv_bone @ np.c_[P, np.ones(len(P))].T)[:3]
        return ndimage.map_coordinates(self.blur, q, order=1, mode="constant", cval=-1)

    def points(self, part: str, every: int = 1) -> np.ndarray:
        idx = np.argwhere(self.masks[part])[::every]
        return (self.a_seg @ np.c_[idx, np.ones(len(idx))].T)[:3].T


# ---------------------------------------------------------------- registration
def _matrix(params, mirror):
    M = Rotation.from_rotvec(params[:3]).as_matrix() * np.exp(params[6])
    return M @ np.diag([-1.0, 1, 1]) if mirror else M


def register(ct: CT, sp: Specimen, side: str) -> dict:
    """The similarity transform taking this CT's ear (scanner mm) to the specimen: p_spec = M (p_ct - c_ct) + c_lab + t.
    Searched over 1500 rotations, the specimen as it is and mirrored, then the best twelve optimised locally. Cached in
    the build folder under a key of everything it depends on."""
    import hashlib
    key = hashlib.sha256(repr((sp.name, side, START[side], ROI_MM, SCALE_RANGE, SHIFT_MAX_MM, CT_BONE, SPEC_BLUR_MM, 2)).encode()).hexdigest()[:16]
    cache = BUILD / f"reg_{sp.name}_{side}_{key}.npz"
    if cache.exists():
        z = np.load(cache)
        return {"M": z["M"], "Minv": np.linalg.inv(z["M"]), "t": z["t"], "c_ct": z["c_ct"], "c_sp": z["c_sp"],
                "mirror": bool(z["mirror"]), "scale": float(z["scale"]), "correlation": float(z["correlation"])}
    reg = _register(ct, sp, side)
    BUILD.mkdir(parents=True, exist_ok=True)
    np.savez(cache, **{k: v for k, v in reg.items() if k != "Minv"})
    return reg


def _register(ct: CT, sp: Specimen, side: str) -> dict:
    c_ct = np.array(START[side])

    def grid(step):
        g = np.arange(-ROI_MM, ROI_MM + 1e-6, step)
        G = np.stack(np.meshgrid(g, g, g, indexing="ij"), -1).reshape(-1, 3)
        return G[np.linalg.norm(G, axis=1) <= ROI_MM]

    def score(params, G, F, mirror):
        if not (SCALE_RANGE[0] <= np.exp(params[6]) <= SCALE_RANGE[1]) or np.linalg.norm(params[3:6]) > SHIFT_MAX_MM:
            return 1.0
        m = sp.sample_bone(G @ _matrix(params, mirror).T + sp.c_lab + params[3:6])
        ok = m >= 0
        if ok.mean() < 0.6:
            return 1.0
        a, b = F[ok] - F[ok].mean(), m[ok] - m[ok].mean()
        return -(a * b).sum() / (np.sqrt((a * a).sum() * (b * b).sum()) + 1e-9)

    Gc = grid(1.5)
    Fc = ct.sample(ct.bone, Gc + c_ct)
    starts = []
    for mirror in (0, 1):
        for rv in Rotation.random(1500, random_state=0).as_rotvec():
            starts.append((score(np.r_[rv, 0, 0, 0, 0.0], Gc, Fc, mirror), mirror, rv))
    starts.sort(key=lambda s: s[0])
    G = grid(0.75)
    F = ct.sample(ct.bone, G + c_ct)
    best = None
    for _, mirror, rv in starts[:12]:
        r = optimize.minimize(score, np.r_[rv, 0, 0, 0, 0.0], args=(G, F, mirror), method="Powell",
                              options={"xtol": 1e-3, "ftol": 1e-5, "maxfev": 4000})
        if best is None or r.fun < best[0]:
            best = (r.fun, mirror, r.x)
    fun, mirror, x = best
    M = _matrix(x, mirror)
    return {"M": M, "Minv": np.linalg.inv(M), "t": x[3:6], "c_ct": c_ct, "c_sp": sp.c_lab, "mirror": bool(mirror),
            "scale": float(np.exp(x[6])), "correlation": float(-fun)}


def spec_to_scanner(reg: dict, P: np.ndarray) -> np.ndarray:
    return (np.atleast_2d(P) - reg["c_sp"] - reg["t"]) @ reg["Minv"].T + reg["c_ct"]


def voxel_to_frame(ct: CT, reg: dict, a_vox: np.ndarray) -> np.ndarray:
    """Affine from a specimen grid's voxels to the frame (through the specimen's mm, the CT's scanner mm)."""
    S = np.eye(4)
    S[:3, :3] = reg["Minv"]
    S[:3, 3] = -reg["Minv"] @ (reg["c_sp"] + reg["t"]) + reg["c_ct"]
    return ct.frame_affine() @ S @ a_vox


# ---------------------------------------------------------------- the facial nerve's course and landmarks
def centre_line(mask: np.ndarray, a_vox: np.ndarray) -> np.ndarray:
    """The longest path through the skeleton of a tube-like mask (its trunk; branch stubs dropped), in mm, smoothed, and
    carried on at each end along its direction to where the mask ends (a skeleton stops about one radius short)."""
    sk = np.argwhere(skeletonize(mask))
    t = cKDTree(sk)
    pairs = t.query_pairs(1.75, output_type="ndarray")
    w = np.linalg.norm(sk[pairs[:, 0]] - sk[pairs[:, 1]], axis=1)
    g = coo_matrix((np.r_[w, w], (np.r_[pairs[:, 0], pairs[:, 1]], np.r_[pairs[:, 1], pairs[:, 0]])), shape=(len(sk),) * 2)
    d0 = csgraph.dijkstra(g, indices=0)
    a = int(np.nanargmax(np.where(np.isinf(d0), -1, d0)))
    da, pred = csgraph.dijkstra(g, indices=a, return_predecessors=True)
    b = int(np.nanargmax(np.where(np.isinf(da), -1, da)))
    path = [b]
    while path[-1] != a:
        path.append(int(pred[path[-1]]))
    P = (a_vox @ np.c_[sk[path], np.ones(len(path))].T)[:3].T
    # resample every 0.25 mm and smooth over about 1 mm
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    u = np.arange(0, s[-1], 0.25)
    P = np.stack([np.interp(u, s, P[:, k]) for k in range(3)], 1)
    P = ndimage.gaussian_filter1d(P, 4, axis=0, mode="nearest")
    inv = np.linalg.inv(a_vox)
    soft = ndimage.gaussian_filter(mask.astype(np.float32), 1.0)

    def inside(p):
        return ndimage.map_coordinates(soft, (inv @ np.r_[p, 1])[:3, None], order=1)[0] > 0.5
    ends = []
    for end, prev in ((P[0], P[min(8, len(P) - 1)]), (P[-1], P[max(0, len(P) - 9)])):
        d, ext = unit(end - prev), []
        for k in range(1, 13):                  # up to 3 mm
            q = end + 0.25 * k * d
            if not inside(q):
                break
            ext.append(q)
        ends.append(np.array(ext).reshape(-1, 3))
    return np.vstack([ends[0][::-1], P, ends[1]])


def turning(P: np.ndarray, i: int, win: int = 12) -> float:
    a, b = P[i] - P[max(0, i - win)], P[min(len(P) - 1, i + win)] - P[i]
    return float(np.degrees(np.arccos(np.clip(np.dot(unit(a), unit(b)), -1, 1))))


def facial_landmarks(line: np.ndarray, viii_end: np.ndarray) -> dict:
    """On the facial nerve's centre line (frame mm, any direction). Its proximal end, nearer the canal's contents, is where
    the specimen's facial nerve leaves the internal acoustic meatus (the fundus). The geniculate ganglion is the first genu:
    the sharpest turn within 8 mm of it (Gupta 2013: a 75 degree turn posteriorly). The second genu is spread over several
    millimetres, so it is taken where the nerve has turned half way from its tympanic direction (2-7 mm behind the
    geniculate ganglion) to its mastoid direction (its last 8 mm). Returns indices and the angle between the two."""
    if np.linalg.norm(line[0] - viii_end) > np.linalg.norm(line[-1] - viii_end):
        line = line[::-1]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    near = np.nonzero(s <= 8.0)[0]
    gen = int(max(near[4:-4], key=lambda i: turning(line, i, 8)))
    i2, i7 = np.searchsorted(s, s[gen] + 2.0), np.searchsorted(s, s[gen] + 7.0)
    tymp = unit(line[i7] - line[i2])
    j8 = np.searchsorted(s, s[-1] - 8.0)
    mast = unit(line[-1] - line[j8])
    total = float(np.degrees(np.arccos(np.clip(tymp @ mast, -1, 1))))
    second = len(line) - 1
    for i in range(i2, j8):
        tan = unit(line[min(i + 4, len(line) - 1)] - line[max(i - 4, 0)])
        if np.degrees(np.arccos(np.clip(tan @ tymp, -1, 1))) >= total / 2:
            second = i
            break
    return {"line": line, "fundus": 0, "geniculate": gen, "second": second, "genuAngle": 180.0 - total}


def seg_length(line, i, j) -> float:
    return float(np.linalg.norm(np.diff(line[min(i, j):max(i, j) + 1], axis=0), axis=1).sum())


# ---------------------------------------------------------------- one ear
def ear(ct: CT, sp: Specimen, side: str, meshes: bool = True) -> dict:
    reg = register(ct, sp, side)
    out = {"reg": reg, "parts": {}, "landmarks": {}}
    a_frame = voxel_to_frame(ct, reg, sp.a_seg)
    # the fit's checks: the CT's values inside the carried-over structures (cores, so partial volume at edges matters less)
    checks = {}
    for part in (IAM, "Internal carotid artery (petrous part)"):
        if part in sp.masks:
            core = ndimage.binary_erosion(sp.masks[part], iterations=2)
            idx = np.argwhere(core)[::5]
            P = spec_to_scanner(reg, (sp.a_seg @ np.c_[idx, np.ones(len(idx))].T)[:3].T)
            checks[part] = float(np.median(ct.sample(ct.hu, P)))
    out["checks"] = checks
    if meshes:
        for name, cat, tok, faces, _ in PARTS:
            if name in sp.masks and sp.masks[name].sum() > 50:
                m = isosurface(sp.masks[name].astype(np.float32), a_frame, 0.5, 1.0, faces)
                out["parts"][name] = (np.asarray(m.vertices), np.asarray(m.faces))
    # landmarks (frame mm)
    viii = ct.to_frame(spec_to_scanner(reg, sp.points(IAM, 7)))
    lab = ct.to_frame(spec_to_scanner(reg, sp.points("Scala vestibuli, vestibule and semicircular canals", 5)))
    coch = ct.to_frame(spec_to_scanner(reg, sp.points("Scala tympani", 3)))
    # the cochleovestibular nerve's lateral end: its point nearest the labyrinth
    viii_end = viii[np.argmin(cKDTree(np.vstack([lab, coch])).query(viii)[0])]
    fl = facial_landmarks(centre_line(sp.masks["Facial nerve (VII)"], a_frame), viii_end)
    line = fl["line"]
    out["facial"] = fl
    L = out["landmarks"]
    L["Fundus of internal acoustic meatus"] = line[fl["fundus"]]
    L["Geniculate ganglion"] = line[fl["geniculate"]]
    L["Second genu of facial nerve"] = line[fl["second"]]
    L["Distal end of the specimen's facial nerve"] = line[-1]
    if "Stapes" in sp.masks:
        st = ct.to_frame(spec_to_scanner(reg, sp.points("Stapes")))
        # the footplate: the stapes' end nearest the vestibule
        d = cKDTree(lab).query(st)[0]
        L["Oval window"] = st[d <= np.percentile(d, 15)].mean(0)
    if "Round window" in sp.masks:
        L["Round window"] = ct.to_frame(spec_to_scanner(reg, sp.points("Round window"))).mean(0)
    # the superior semicircular canal's top, and the bone surface over it (the arcuate eminence)
    top = lab[np.argmax(lab[:, 2])]
    L["Superior semicircular canal (top)"] = top
    out["ssc_top"] = top
    return out


def bone_surface_above(ct: CT, p_frame: np.ndarray, reach: float = 15.0) -> np.ndarray | None:
    """The first point above p (frame +z) where the CT's bone ends: the bone surface over it."""
    Rinv = ct.R.T
    zs = np.arange(0, reach, 0.25)
    P = p_frame + zs[:, None] * np.array([0, 0, 1.0])
    sc = P @ Rinv + ct.fossa
    v = ct.sample(ct.hu, sc)
    inside = v > 400
    if not inside.any():
        return None
    k = int(np.argmax(inside))           # first bone above (should be at once)
    out = np.nonzero(~inside[k:])[0]
    return P[k + out[0]] if len(out) else None


# ---------------------------------------------------------------- the greater petrosal nerve (rule-built)
GSPN_MM = 13.78   # Nguyen 2026: geniculate ganglion to GSPN ("true GSPN") length, mean of 42 sides
GSPN_CLEAR_MM = 1.0   # its centre line kept this far from the carried-over carotid's surface


def gspn(ct: CT, gen: np.ndarray, carotid: np.ndarray, side_sign: float) -> np.ndarray:
    """The greater petrosal nerve, drawn by rule: from the geniculate ganglion forwards and medially (Gupta 2013: it leaves
    the geniculate ganglion anteriorly and runs along the anterior surface of the temporal bone towards the pterygoid
    canal), aimed over the carried-over petrous carotid's anteromedial end (towards the foramen lacerum); the straight
    line there is lifted onto the middle fossa floor (the CT's bone surface above it, 0.6 mm over it) and drawn for
    GSPN_MM, the published mean length."""
    tip = carotid[np.argmax(carotid[:, 1] - side_sign * carotid[:, 0])]   # most anterior and medial
    end = bone_surface_above(ct, tip, reach=25.0)
    end = tip if end is None else end
    pts = []
    for s in np.linspace(0, 1, 40):
        p = gen + s * (end - gen)
        q = bone_surface_above(ct, p - np.array([0, 0, 6.0]), reach=14.0)
        pts.append((q if q is not None else p) + np.array([0, 0, 0.6]))
    P = np.array(pts)
    P[0] = gen
    P = ndimage.gaussian_filter1d(P, 2, axis=0, mode="nearest")
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    u = np.arange(0, min(GSPN_MM, s[-1]) + 1e-6, 0.4)
    P = np.stack([np.interp(u, s, P[:, k]) for k in range(3)], 1)
    # where the carotid canal's roof is too thin for the CT, the floor found can be the carotid itself: the path is pushed
    # away from the carotid's nearest point until GSPN_CLEAR_MM clear, smoothed, and pushed again (the ends stay)
    tree = cKDTree(carotid)
    for it in range(6):
        d, j = tree.query(P)
        close = d < GSPN_CLEAR_MM
        close[0] = False
        if not close.any():
            break
        away = P[close] - carotid[j[close]]
        away /= np.linalg.norm(away, axis=1, keepdims=True) + 1e-9
        P[close] = carotid[j[close]] + away * GSPN_CLEAR_MM
        if it < 5:
            P[1:] = ndimage.gaussian_filter1d(P, 1, axis=0, mode="nearest")[1:]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]   # the length again, after the pushing
    keep = s <= GSPN_MM + 1e-6
    return seat_on_skull(P[keep], GSPN_R_MM)


GSPN_R_MM = 0.45        # (its radius as drawn)
GSPN_HIATUS_MM = 1.5    # its first part, through the facial hiatus, stays in the bone
GSPN_GAP_MM = 0.15      # beyond that it lies on the drawn skull's surface: its centre this far more than its radius off the bone


def seat_on_skull(P: np.ndarray, r: float) -> np.ndarray:
    """The nerve on the surface v3 draws (skull_bone.npz, the completed skull at its surface level), not on the CT's
    bone, which differs from it by up to a millimetre: past the facial hiatus (GSPN_HIATUS_MM) each point is lifted
    straight up until its centre is r + GSPN_GAP_MM off the bone, the lift then smoothed along the nerve (it may only
    rise), a few rounds. In its groove (the sphenopetrosal groove) it then lies on the bone, not in it."""
    p = BUILD / "skull_bone.npz"
    if not p.exists():
        return P
    import skullbase_ct as K
    c = np.load(p)
    a, b = c["a"], c["b"]
    vox = float(np.abs(a[0, 0]))
    d_out = ndimage.distance_transform_edt(b <= K.SURFACE_LEVEL, sampling=vox)
    inv = np.linalg.inv(a)

    def clear(Q):
        ijk = (Q @ inv[:3, :3].T + inv[:3, 3]).T
        return ndimage.map_coordinates(d_out, ijk, order=1, mode="nearest")
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    free = s > GSPN_HIATUS_MM
    need_r = r + GSPN_GAP_MM
    Q = P.copy()
    lift = np.zeros(len(P))
    for _ in range(6):
        for i in np.nonzero(free)[0]:
            for dz in np.arange(0.0, 6.0, 0.05):
                if clear(Q[i][None] + np.array([[0, 0, dz]]))[0] >= need_r:
                    lift[i] += dz
                    Q[i, 2] += dz
                    break
        sm = ndimage.gaussian_filter1d(lift, 1.5, mode="nearest")
        lift = np.maximum(lift, sm) * free + lift * ~free
        Q = P.copy()
        Q[:, 2] += lift
        if (clear(Q[free]) >= need_r - 0.02).all():
            break
    # (the hiatus part blended into the lifted course over its last millimetre)
    w = np.clip((s - (GSPN_HIATUS_MM - 1.0)) / 1.0, 0, 1)
    Q[:, 2] = P[:, 2] + w * lift
    return Q


def reseat_gspn() -> int:
    """Only the greater petrosal nerve again, seated on the drawn skull (its route as built, re-seated), its file
    rewritten in place (then the Kawase cut, which keeps off it, compress.mjs and finalize)."""
    import skullbase_v3_cavernous as CAV
    sid = "tb_greater_petrosal_nerve"
    lines = CAV.centre_lines(BUILD / f"{sid}.glb")
    nodes = []
    for s in ("L", "R"):
        P = seat_on_skull(lines[s][0], GSPN_R_MM)
        v, n, t = tube_mesh(P, GSPN_R_MM)
        nodes.append({"name": s, "positions": v, "normals": n, "indices": t, "mode": TRIANGLES})
        print(s, "lifted at most", round(float(np.abs(P - lines[s][0]).max()), 2), "mm")
    write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
    p = GEN / f"{PREFIX}-manifest.json"
    m = json.loads(p.read_text())
    for it in m["structures"]:
        if it["id"] == sid and "drawn skull's surface" not in it["derivation"]:
            it["derivation"] = it["derivation"].rstrip() + GSPN_NOTE
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    return 0


GSPN_NOTE = (" Past the facial hiatus it lies on the drawn skull's surface (in the sphenopetrosal groove), its centre its radius "
             "and 0.15 mm off the bone.")


# ---------------------------------------------------------------- output
def mesh_normals(v, t):
    n = np.zeros_like(v)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3):
        np.add.at(n, t[:, k], fn)
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    return n / np.where(ln == 0, 1, ln)


def tube_mesh_var(P: np.ndarray, r: np.ndarray):
    import skullbase_build as SB
    return SB.tube(np.c_[P, r])


def cavernous_splice(name: str, side: str, P: np.ndarray) -> np.ndarray:
    """A nerve's route with its run through the cavernous sinus as skullbase_v3_cavernous.py re-routed it (its splices,
    kept in cavernous.json), if it has and the route is the one it spliced."""
    p = BUILD / "cavernous.json"
    if not p.exists():
        return P
    sp = json.loads(p.read_text())["splices"].get(side, {}).get(name)
    if not sp or sp["n"] != len(P):
        return P
    import skullbase_v3_cavernous as CAV
    return CAV.splice(P, sp["i0"], sp["i1"], [np.asarray(m) for m in sp["middle"]], sp.get("step"))


def tube_mesh(P: np.ndarray, r: float):
    import skullbase_build as SB
    v, n, t = SB.tube(np.c_[P, np.full(len(P), r)])
    return v, n, t


def main() -> int:
    ct = CT()
    BUILD.mkdir(parents=True, exist_ok=True)
    for old in BUILD.glob("tb_*.glb"):      # its own; the brain (br_), the craniotomy and the vessels the brain module
        old.unlink()                        # carries are written by skullbase_brain.py and skullbase_v3_approach.py
    ears, fits = {}, {}
    sp = Specimen(SPECIMEN)
    for side in ("R", "L"):
        ears[side] = ear(ct, sp, side)
        r = ears[side]["reg"]
        fits[side] = {"specimen": SPECIMEN, "correlation": round(r["correlation"], 3), "scale": round(r["scale"], 3),
                      "mirrored": r["mirror"], "checksHU": {k: round(v) for k, v in ears[side]["checks"].items()}}
        print(side, fits[side])
    del sp
    # cross-check: other ears registered the same way, their landmarks against the chosen one's
    cross = {}
    for name in CROSSCHECK:
        other = Specimen(name)
        for side in ("R", "L"):
            o = ear(ct, other, side, meshes=False)
            if o["reg"]["correlation"] < MIN_CORRELATION:   # a failed fit says nothing about where another ear puts things
                cross.setdefault(side, {})[name] = {"correlation": round(o["reg"]["correlation"], 3), "failed": True}
                print("cross-check", name, side, "failed fit", round(o["reg"]["correlation"], 3))
                continue
            d = {k: round(float(np.linalg.norm(o["landmarks"][k] - ears[side]["landmarks"][k])), 1)
                 for k in ("Fundus of internal acoustic meatus", "Geniculate ganglion", "Second genu of facial nerve", "Oval window")
                 if k in o["landmarks"] and k in ears[side]["landmarks"]}
            cross.setdefault(side, {})[name] = {"correlation": round(o["reg"]["correlation"], 3), "scale": round(o["reg"]["scale"], 3),
                                                "distanceMm": d}
            print("cross-check", name, side, cross[side][name])
        del other
    write_outputs(ct, ears, fits, cross)
    return 0


CARRIED = ("Anterior inferior cerebellar artery", "Superior cerebellar artery",   # besides the nerves
           "Medial pontine branches of basilar artery", "Lateral pontine branches of basilar artery", "Anterior spinal artery")
HINDBRAIN_CLEAR_MM = 0.3   # the carried arteries' surfaces kept this far outside the fitted cerebellum and brainstem
# pairs whose left and right halves lie together on the midline: checked as left of each other with their middle within 5 mm
# of x = 0, not each on its own side of it. The anterior spinal artery on the medulla's midline. The nasal bones meet on
# the midline, and at the front this skull's midline is not everywhere x = 0: the CT's own frontal crest, higher up, inside
# the forehead, lies at x +2.5 to +3.5 (y 40 to 50, z 20 to 38), the fitted nose's middle at +3.25, the hard palate's at
# -0.3 (29 December 2026). But the CT's nasal septum behind the blanked block, at the height of the nose, lies at x about 0,
# so the scan neither proves nor contradicts the nose's place. (The owner left the nose where it is, 30 December 2026.)
# TODO(verify): the nose's own place; the scan does not show it (blanked out before release).
MIDLINE_PAIRS = ("Anterior spinal artery", "Nasal bone")
COURSE_TURN_MAX_DEG = 100.0   # a smoothed fitted course turns by no more than this over 4 mm (it does not fold back on itself)
ENTRY_TURN_MAX_DEG = 30.0     # a nerve re-routed into the cavernous sinus (III, IV, VI) turns by no more than this between
                              # points 0.5 mm apart (as built: 7 to 24)
PICA_CORNERS_MAX = 6       # the PICA's carried-on course (some 670 mm of branches a side): at most this many corners over 70 deg a side
CLEAR_PASSES = 40
CARRY_FADE_MM = 12.0       # the carried deformation fades out over this much inside its grid's edge (none beyond it)
CARRY_NEAR_MM, CARRY_REACH_MM = 6.0, 16.0   # ... and in full only this near the fitted hindbrain, none beyond the reach


def carry_lines(ex2: dict) -> None:
    """The cranial nerves' fitted courses (and the anterior inferior cerebellar artery's), carried by the posterior fossa
    fit's deformation near the brainstem (skullbase_pfossa.py, pfossa_carry.npz), so they leave the brainstem where it is
    drawn; at the skull base it has faded out, and the routing takes them through the CT's own foramina. Beyond the
    field's grid (the hindbrain and 15 mm round it) nothing moves: it fades out over CARRY_FADE_MM inside the grid's edge;
    and it applies in full only within CARRY_NEAR_MM of the fitted hindbrain, fading to none at CARRY_REACH_MM (the
    trigeminal ganglion and the divisions in the middle fossa stay where the routing puts them)."""
    p = BUILD / "pfossa_carry.npz"
    if not p.exists():
        return
    c = np.load(p)
    lo, step, F = c["lo"], float(c["step"]), c["field"]
    hb = cKDTree(np.vstack([v for v, _ in hindbrain_meshes()]))
    for name, line in ex2["lines"].items():
        if line.get("kind") != "nerve" and not name.startswith(CARRIED):
            continue
        runs = []
        for r in line["runs"]:
            R = np.array(r, float)
            if not len(R):
                runs.append(r)
                continue
            g = ((R[:, :3] - lo) / step).T
            D = np.stack([ndimage.map_coordinates(F[..., k], g, order=1, mode="constant", cval=0.0) for k in range(3)], 1)
            edge = np.minimum(g, (np.array(F.shape[:3])[:, None] - 1) - g).min(0) * step     # mm inside the grid
            near = np.clip((CARRY_REACH_MM - hb.query(R[:, :3])[0]) / (CARRY_REACH_MM - CARRY_NEAR_MM), 0, 1)
            D *= (np.clip(edge / CARRY_FADE_MM, 0, 1) * near)[:, None]
            runs.append(np.c_[R[:, :3] + D, R[:, 3:]].tolist())
        line["runs"] = runs


def hindbrain_meshes() -> list:
    """skullbase_pfossa.py's fitted cerebellum and brainstem at rest (the fourth ventricle left out): [(verts, faces)]."""
    from pygltflib import GLTF2
    meshes = []
    for f in sorted(BUILD.glob("pf_*.glb")):
        # (its own files only: not a tumour view's pushed copy (pf_x__koos_4.glb) nor a cleared one (pf_x.cleared.glb),
        # which later steps leave in the build. Taken with the rest, the arteries were kept out of the cerebellum as
        # the last run's tumours had pushed it, and came out differently from one run to the next)
        if "fourth_ventricle" in f.name or "__" in f.name or f.name.count(".") > 1:
            continue
        g = GLTF2().load(str(f))
        blob = g.binary_blob()

        def acc(i):
            a = g.accessors[i]
            bv = g.bufferViews[a.bufferView]
            dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a.componentType]
            n = {"SCALAR": 1, "VEC3": 3}[a.type]
            arr = np.frombuffer(blob, dt, a.count * n, (bv.byteOffset or 0) + (a.byteOffset or 0))
            return arr.reshape(a.count, n) if n > 1 else arr
        for node in g.nodes:
            if node.mesh is not None:
                p = g.meshes[node.mesh].primitives[0]
                meshes.append((acc(p.attributes.POSITION).astype(float), acc(p.indices).reshape(-1, 3).astype(int)))
    return meshes


def hindbrain_clearance():
    """(points, radii) -> points: a vessel's centre line moved out of the fitted cerebellum and brainstem
    (skullbase_pfossa.py's pieces at rest) where the fits leave it in or against them: each point closer than its radius
    plus HINDBRAIN_CLEAR_MM to their surface (or inside) pushed out along the shortest way, the pushes smoothed along the
    vessel (a point that must move getting at least its own push), repeated up to CLEAR_PASSES times. None without them."""
    meshes = hindbrain_meshes()
    if not meshes:
        return None
    allv = np.vstack([v for v, _ in meshes])
    step = 0.5
    lo = allv.min(0) - 6
    shape = tuple(np.ceil((allv.max(0) + 6 - lo) / step).astype(int))
    a = np.eye(4)
    a[:3, 3] = lo
    a[[0, 1, 2], [0, 1, 2]] = step
    inv = np.linalg.inv(a)
    # each piece filled on its own (by parity: a half of a midline part counts as solid, which rasterise's open-mesh
    # shell would not), the pieces OR-ed
    from skullbase_brain import fill
    inside = np.zeros(shape, bool)
    for v, t in meshes:
        inside |= fill(v, t, lo, shape, step)
    sd = (ndimage.distance_transform_edt(inside) - ndimage.distance_transform_edt(~inside)) * step   # positive inside
    grad = np.stack(np.gradient(ndimage.gaussian_filter(sd, 1.0)), -1)

    def clear(P: np.ndarray, r: np.ndarray, onto: np.ndarray | None = None, soft: bool = False) -> np.ndarray:
        """onto (mm, per point): a point lying off the surface is first drawn onto it (to its radius plus
        HINDBRAIN_CLEAR_MM) from up to this far, its neighbours along the vessel with it: for branches that run on the
        brainstem (skullbase_v3_base.ON_HINDBRAIN). soft: every point gets the smoothed push only, so the line keeps
        its shape (after a rounding: a point may stay a little inside)."""
        P = np.array(P, float)
        for _ in range(CLEAR_PASSES if onto is not None else 0):
            g = nib.affines.apply_affine(inv, P).T
            off = -(ndimage.map_coordinates(sd, g, order=1, mode="nearest") + r + HINDBRAIN_CLEAR_MM)   # how far off its place
            pull = (off > 0.05) & (off < onto)
            if not pull.any():
                break
            gv = np.stack([ndimage.map_coordinates(grad[..., k], g, order=1, mode="nearest") for k in range(3)], 1)
            gv /= np.maximum(np.linalg.norm(gv, axis=1, keepdims=True), 1e-9)
            D = np.where(pull[:, None], np.minimum(off, 1.0)[:, None] * gv, 0.0)
            P = P + ndimage.gaussian_filter1d(D, 1.5, axis=0, mode="nearest")
        for _ in range(CLEAR_PASSES):
            g = nib.affines.apply_affine(inv, P).T
            need = ndimage.map_coordinates(sd, g, order=1, mode="nearest") + r + HINDBRAIN_CLEAR_MM   # how far to go out
            if not (need > 0).any():
                break
            gv = -np.stack([ndimage.map_coordinates(grad[..., k], g, order=1, mode="nearest") for k in range(3)], 1)
            gv /= np.maximum(np.linalg.norm(gv, axis=1, keepdims=True), 1e-9)
            D = np.where((need > 0)[:, None], need[:, None] * gv, 0.0)
            Ds = ndimage.gaussian_filter1d(D, 1.5, axis=0, mode="nearest")
            # (a point that must move gets its whole push, its neighbours the smoothed share: a vessel dipping in briefly
            # comes out too)
            P = P + (Ds if soft else np.where((need > 0)[:, None], np.where(np.linalg.norm(Ds, axis=1, keepdims=True) > need[:, None], Ds, D), Ds))
        return P
    # the fitted cerebellar arteries (ROUTED) are not pushed but re-drawn round the hindbrain (vessel_route.py), against
    # it with each connected piece (lobule) filled on its own; the gradient push above stays for the branches laid onto
    # the brainstem (`onto`), which it was made for
    clear.route = hindbrain_router().clear
    return clear


_ROUTERS: dict = {}      # (vessel_route.py's routers and the grid they share, built once a run)


def _route_grid():
    """hindbrain_clearance's grid (0.5 mm, the fitted hindbrain and 6 mm round it) and the drawn bone on it."""
    if "grid" not in _ROUTERS:
        import skullbase_v3_clearance as CL
        import vessel_route as VR
        allv = np.vstack([v for v, _ in hindbrain_meshes()])
        step = 0.5
        lo = allv.min(0) - 6
        shape = tuple(np.ceil((allv.max(0) + 6 - lo) / step).astype(int))
        _ROUTERS["grid"] = (lo, shape, step, VR.signed_distance(VR.bone_inside(lo, shape, step, CL.DrawnBone()), step))
    return _ROUTERS["grid"]


def hindbrain_router():
    """vessel_route.py's router against the fitted hindbrain at rest (skullbase_pfossa.py's pieces, each connected piece
    filled on its own), the drawn bone blocking it."""
    if "rest" not in _ROUTERS:
        import vessel_route as VR
        lo, shape, step, sd_b = _route_grid()
        _ROUTERS["rest"] = VR.Router(VR.signed_distance(VR.pieces_inside(hindbrain_meshes(), lo, shape, step), step), sd_b, lo, step)
    return _ROUTERS["rest"]


def posed_router(shape_name: str):
    """The router against the fitted hindbrain as one of the brain's shapes poses it (its pieces' morph targets)."""
    if shape_name not in _ROUTERS:
        import vessel_route as VR
        from glb import read_glb_full
        lo, shape, step, sd_b = _route_grid()
        meshes = []
        for f in sorted(BUILD.glob("pf_*.glb")):
            if "fourth_ventricle" in f.name or "__" in f.name or f.name.count(".") > 1:     # (as hindbrain_meshes)
                continue
            for nd in read_glb_full(f).values():
                tg = {t["name"]: t["positions"] for t in nd["targets"]}
                meshes.append((nd["positions"] + tg.get(shape_name, 0), nd["indices"]))
        sd = VR.signed_distance(VR.pieces_inside(meshes, lo, shape, step), step).astype(np.float32)
        _ROUTERS[shape_name] = VR.Router(sd, sd_b, lo, step)
    return _ROUTERS[shape_name]


def carried(Q: np.ndarray, shape_name: str) -> np.ndarray:
    """A centre line's displacement in one of the brain's shapes: carried by the cerebellum, as the PICA's
    (skullbase_v3_pica.carried_by_shapes)."""
    import skullbase_v3_pica as PICA
    if "hb" not in _ROUTERS:
        _ROUTERS["hb"] = PICA.hindbrain_shapes()
    return PICA.carried_by_shapes(Q, Q, _ROUTERS["hb"])[shape_name]


def routed_tube(rest: list, tube_r, rr, branches: bool) -> tuple[np.ndarray, np.ndarray, dict, dict, dict]:
    """A routed course's tube at rest (vessel_route.tube_nodes) and its shapes (vessel_route.route_poses: carried,
    routed against the posed hindbrain, swept with the rest frames): positions, triangles, {shape: displacement},
    {shape: the route's departure from the carried line and the untouched share}, {shape: the touched points' ranges}
    (what the shape leaves exactly at rest: vessel_route.route_poses)."""
    import vessel_route as VR
    V, F = VR.tube_nodes(rest, tube_r)
    shapes, depart, touched = VR.route_poses(rest, posed_router, carried, rr, tube_r, branches, hindbrain_router())
    return V, F, shapes, depart, touched


def moved_from(new: list, unrouted: list) -> dict:
    """How far a routed course's points lie from the step's unrouted line (median, 95th percentile, maximum, mm)."""
    d = cKDTree(np.vstack([P for P, _ in unrouted])).query(np.vstack([P for P, _ in new]))[0]
    return {"medianMm": round(float(np.median(d)), 2), "p95Mm": round(float(np.percentile(d, 95)), 2), "maxMm": round(float(d.max()), 2)}


def write_route_report(name: str, side: str, rep: dict) -> None:
    """The routed courses' report (BUILD/route.json; skullbase_v3_clearance.py puts it into the fit report)."""
    p = BUILD / "route.json"
    cur = json.loads(p.read_text()) if p.exists() else {}
    cur.setdefault(name, {})[side] = rep
    p.write_text(json.dumps(cur, indent=1))


def fitted_courses(base: dict) -> dict:
    """The smoothed fitted courses' corners (skullbase_v3_base.kinks), by artery and side: the worst of its runs; the
    PICA's carried-on course with them (skullbase_v3_pica.py's report)."""
    out = {}
    for (name, side), info in base["small"].items():
        if "kinks" in info:
            out.setdefault(name, {})[side] = {"cornersOver70": sum(k["cornersOver70"] for k in info["kinks"]),
                                              "sharpestDeg": max(k["sharpestDeg"] for k in info["kinks"]),
                                              "lengthMm": round(sum(k["lengthMm"] for k in info["kinks"]), 1)}
    p = BUILD / "pica.json"
    if p.exists():
        k = json.loads(p.read_text()).get("kinks")
        if k:
            out["Posterior inferior cerebellar artery (fitted course)"] = k
    return out


def porus_point(v: np.ndarray) -> np.ndarray:
    """The medial end of the internal acoustic meatus' contents (a mesh's vertices, frame mm): its opening."""
    c = v.mean(0)
    axis = np.linalg.svd(v - c)[2][0]
    t = (v - c) @ axis
    medial_end = 1 if abs((c + t.max() * axis)[0]) < abs((c + t.min() * axis)[0]) else -1
    t = t * medial_end
    return v[t >= t.max() - 1.0].mean(0)


def write_outputs(ct: CT, ears: dict, fits: dict, cross: dict) -> None:
    """GLBs (left and right ear as nodes L and R), the manifest (v2's CT bone and TopBrain vessels by reference, the
    carried-over structures, the cranial nerves routed through this CT, the vessels TotalSegmentator finds), landmarks,
    definitions and the fit report."""
    import skullbase_build as SB
    import skullbase_v3_base as BASE
    v2 = json.loads((GEN / "sbct-manifest.json").read_text())
    ex2 = json.loads((ROOT / "data" / "build" / "skullbase-ct" / "export.json").read_text())
    if (BUILD / "skull.json").exists():      # vessels v2 leaves out, fitted by skullbase_v3_skull.py
        ex2["lines"].update(json.loads((BUILD / "skull.json").read_text()).get("lines", {}))
    carry_lines(ex2)
    porus = {s: porus_point(ears[s]["parts"][IAM][0]) for s in ("L", "R")}
    roots = {s: np.array(r, float) for s, r in json.loads((BUILD / "pfossa.json").read_text())["report"]["trigeminalRoots"].items()}
    # VII and VIII drawn on through the meatus (skullbase_v3_meatal.py): the specimen's canal contents (not drawn), its
    # labelled labyrinth and its facial nerve give the canal's axis and the nerves' ends
    meatus = {s: {"mass": ears[s]["parts"][IAM][0], "cochlea": ears[s]["parts"]["Scala tympani"][0],
                  "vestibule": ears[s]["parts"]["Scala vestibuli, vestibule and semicircular canals"][0],
                  "facial": ears[s]["facial"]["line"]} for s in ("L", "R")}
    base = BASE.build(ex2, ct.fossa, ct.R, porus, {s: ears[s]["parts"][SPEC_CAROTID][0] for s in ("L", "R")}, roots,
                      hindbrain_clearance(), meatus)
    # VII's and VIII's courses through the meatus, for the skull step, which keeps the drawn canal as wide as the CT's
    # (skullbase_v3_skull.widen_meatus) and runs before this step in the chain: it reads them from this file
    (BUILD / "meatal.json").write_text(json.dumps({s_: {
        "porus": base["meatal"][s_]["porus"], "axis": base["meatal"][s_]["axis"], "endMm": base["meatal"][s_]["endMm"],
        "lines": {"VII": base["routes"][("Facial nerve (VII)", s_)]["path"].round(3).tolist(),
                  "VIII": base["routes"][("Vestibulocochlear nerve (VIII)", s_)]["path"].round(3).tolist(),
                  **{k: v.round(3).tolist() for k, v in base["routes"][("Vestibulocochlear nerve (VIII)", s_)]["divisions"].items()}}}
        for s_ in ("R", "L")}))
    # this patient's own carotid (traced in the CT) as a point cloud of its surface, for clearances
    carotid_surface = {}
    for s in ("L", "R"):
        c = base["carotids"][s]
        carotid_surface[s] = tube_mesh_var(c["path"], c["radius"])[0]
    items = []
    # v3's own skull (completed beyond the scan), else v2's bones; and the vessels the CT itself shows (not the Z-Anatomy
    # structures fitted onto it)
    own_skull = skull_items(items, v2)
    for it in v2["structures"]:
        if (it["type"] == "bone" and not own_skull) or (it.get("category") in ("artery", "vein") and not it.get("fitted")):
            items.append({**it})
    # the sellar structures v2 fits (the endonasal view draws them; skullbase_v3_endonasal.py adds them if this has not run)
    import skullbase_v3_endonasal as ENDO
    items += [{**it} for it in v2["structures"] if it["id"] in ENDO.CARRIED]
    # (and the pituitary modelled in its fossa, which replaces v2's fitted one)
    items += json.loads(ENDO.HYPO_ITEMS.read_text()) if ENDO.HYPO_ITEMS.exists() else []
    # (and skullbase_v3_cavernous.py's: the sinus modelled on this CT, the triangles, the veins it draws)
    items += json.loads(ENDO.CAV_ITEMS.read_text()) if ENDO.CAV_ITEMS.exists() else []
    dataset = {
        "name": "TopBrain 2025 CT angiogram (case 011) with OpenEar temporal bone ALPHA registered onto it",
        "licence": "TopBrain data: open use with attribution, non-commercial (University Hospital Zurich); OpenEar: CC BY 4.0; "
                   "the nerves' courses derive from Z-Anatomy: CC BY-SA 4.0 (BodyParts3D CC BY-SA 2.1 Japan); "
                   "definitions Wikipedia CC BY-SA 3.0 (as shipped with Z-Anatomy); TotalSegmentator segmentations (Apache-2.0 models); "
                   "the surgical view's template brain: Lead-DBS, GPL-3.0 (FreeSurfer labels: research use)",
        "url": "https://zenodo.org/records/1473724",
        "cite": ["sieber2019", "topbrain2025", "topcow2023", "wasserthal2023", "mitsuhashi2009"],
    }
    CITES = SB.CITES
    for name, cat, tok, faces, _ in PARTS:
        if name == SPEC_CAROTID:    # drawn from this patient's own lumen instead (below); the specimen's only guides it
            continue
        if name == IAM:             # the canal's contents as one label: not drawn (the owner's choice of 14 December 2026);
            continue                # VII and VIII are drawn through the canal instead (skullbase_v3_meatal.py)
        sides = {s: ears[s]["parts"][name] for s in ("L", "R") if name in ears[s]["parts"]}
        if len(sides) < 2:
            continue
        sid = SB.slug(name).replace("sb_", "tb_", 1)
        nodes, cent = [], {}
        for s, (v, t) in sorted(sides.items()):
            n_ = mesh_normals(v, t)
            if name == "Facial nerve (VII)":     # with its routed cisternal part, brainstem through the meatus to its fundus
                r_ = base["routes"][(name, s)]
                tv, tn, tt = tube_mesh(r_["path"], r_["radius"])
                v, n_, t = np.vstack([v, tv]), np.vstack([n_, tn]), np.vstack([t, tt + len(v)])
            nodes.append({"name": s, "positions": v, "normals": n_, "indices": t, "mode": TRIANGLES})
            cent[s] = v.mean(0).round(2).tolist()
        write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
        items.append({
            "id": sid, "name": name, "aliases": [], "type": "soft", "file": f"assets/{KIND}/{sid}.glb", "bytes": 0,
            "colour": colour(tok), "dataset": "openear", "source": "OpenEar temporal bone ALPHA (Sieber et al. 2019)",
            "licence": "CC BY 4.0", "citation": [CITES["sieber2019"]["citation"]], "citationUrls": [CITES["sieber2019"]["url"]],
            "refIds": [], "category": cat, "layer": "nuclei" if cat == "ossicle" else "tracts" if cat in ("nerve", "artery") else "cortex",
            "cranialNerve": 7 if "Facial" in name or "Chorda" in name else 8 if name == IAM else None,
            "derivation": f"Segmented in OpenEar specimen {SPECIMEN} (cone-beam CT and micro-slicing, 0.125 mm) and carried onto "
                          "each temporal bone of this CT by the specimen's registration (the left ear mirrored)."
                          + (" " + facial_note(base["meatal"]) if name == "Facial nerve (VII)" else ""),
            "centroid": {"L": cent["L"], "R": cent["R"]},
        })
    # the greater petrosal nerve, rule-built
    nodes, cent = [], {}
    for s, sign in (("L", -1.0), ("R", 1.0)):
        e = ears[s]
        P = gspn(ct, e["landmarks"]["Geniculate ganglion"], carotid_surface[s], sign)
        v, n, t = tube_mesh(P, 0.45)
        nodes.append({"name": s, "positions": v, "normals": n, "indices": t, "mode": TRIANGLES})
        cent[s] = P.mean(0).round(2).tolist()
        e["gspn"] = P
    sid = "tb_greater_petrosal_nerve"
    write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
    items.append({
        "id": sid, "name": "Greater petrosal nerve", "aliases": ["Greater superficial petrosal nerve"], "type": "soft",
        "file": f"assets/{KIND}/{sid}.glb", "bytes": 0, "colour": colour("sbNerve"), "dataset": "rule", "source": "Drawn by rule",
        "licence": "GPL-3.0 (the project's own drawing)", "citation": [], "citationUrls": [], "refIds": ["gupta2013"],
        "category": "nerve", "layer": "tracts", "cranialNerve": 7, "schematic": True,
        "derivation": "Drawn by rule (no specimen segments it): from the carried-over geniculate ganglion forwards and medially, "
                      "towards the foramen lacerum over the anteromedial end of this patient's petrous carotid, lifted onto "
                      f"this CT's middle fossa floor, kept 1 mm clear of the carotid, and stopped at {GSPN_MM} mm (the mean length in Nguyen 2026). Radius 0.45 mm, illustrative."
                      + GSPN_NOTE,
        "centroid": {"L": cent["L"], "R": cent["R"]},
    })
    # the cranial nerves routed through this CT (VII's cisternal part is in the facial nerve above)
    cite_v2 = [CITES[c]["citation"] for c in ("topbrain2025", "mitsuhashi2009")]
    url_v2 = [CITES[c]["url"] for c in ("topbrain2025", "mitsuhashi2009")]
    names = [n for n, *_ in BASE.NERVES if n != "Facial nerve (VII)"] + [a for a, *_ in BASE.ARTERIES]
    fresh_routes = {}     # (as routed here, before skullbase_v3_cavernous.py's splices: that step starts from these)
    for name in names:
        nodes, cent = [], {}
        for s in ("L", "R"):
            r_ = base["routes"][(name, s)]
            fresh_routes[f"{name}|{s}|P"] = r_["path"]
            fresh_routes[f"{name}|{s}|r"] = np.full(len(r_["path"]), float(r_["radius"]))
            v, n_, t = tube_mesh(cavernous_splice(name, s, r_["path"]), r_["radius"])
            if "divisions" in r_:
                # VIII's cochlear and vestibular nerves from its division in the meatus, before the trunk's tube (which
                # stays last in the node: skullbase_v3_roots.py and skullbase_v3_tumours.py read the tube at the end)
                import skullbase_v3_meatal as MEATAL
                pv, pn, pt = [], [], []
                for dn, dP in r_["divisions"].items():
                    dv, dn_, dt = tube_mesh(dP, MEATAL.RADIUS[dn])
                    pt.append(dt + sum(len(x) for x in pv))
                    pv.append(dv)
                    pn.append(dn_)
                pv.append(v)
                pn.append(n_)
                pt.append(t + sum(len(x) for x in pv[:-1]))
                v, n_, t = np.vstack(pv), np.vstack(pn), np.vstack(pt)
            nodes.append({"name": s, "positions": v, "normals": n_, "indices": t, "mode": TRIANGLES})
            cent[s] = r_["path"].mean(0).round(2).tolist()
        sid = SB.slug(name).replace("sb_", "tb_", 1)
        write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
        artery = name in [a for a, *_ in BASE.ARTERIES]
        rep_ = base["report"][name]
        items.append({
            "id": sid, "name": name, "aliases": [], "type": "soft", "file": f"assets/{KIND}/{sid}.glb", "bytes": 0,
            "colour": colour("sbArtery" if artery else "sbNerve"), "dataset": "routed",
            "source": "Routed through the TopBrain CT from the fitted Z-Anatomy course", "licence": DATASET_V2_LICENCE,
            "citation": cite_v2, "citationUrls": url_v2, "refIds": [], "category": "artery" if artery else "nerve", "layer": "tracts",
            **({"system": "Middle meningeal artery"} if artery else {"cranialNerve": base["routes"][(name, "R")]["cn"]}),
            "derivation": "Its course from the Z-Anatomy model fitted onto this CT (Skull base v2), routed through the CT: the "
                          "least-cost path near that course that cannot cross bone except through an opening, so it passes the "
                          "skull base where this CT has its foramen. "
                          + "; ".join(f"{'right' if s_ == 'R' else 'left'}: {rep_[s_]['lengthMm']} mm "
                                      f"{ROUTED_TO_PORUS if name == 'Vestibulocochlear nerve (VIII)' else 'drawn'}, at most "
                                      f"{rep_[s_]['maxFromFittedMm']} mm from the fitted course, {rep_[s_]['boneCrossedMm']} mm through "
                                      "bone the mask closes" for s_ in ("R", "L"))
                          + (". Its cisternal course is approximate (the brainstem is not in the CT); " + vestibulocochlear_note(base["meatal"])
                             if name == "Vestibulocochlear nerve (VIII)" else
                             ". Its cisternal course is approximate (the brainstem is not in the CT); drawn to just past the skull base.")
                          + (TRIGEMINAL_NOTE if name == "Trigeminal nerve (V)" else
                             division_note(name, {s_: base["trigeminal"][s_]["report"] for s_ in ("R", "L")}) if name in BASE.TG_BRANCHES else ""),
            "centroid": {"L": cent["L"], "R": cent["R"]},
        })
        # (re-routed through the cavernous sinus by skullbase_v3_cavernous.py, if it has been run)
        if (BUILD / "cavernous.json").exists():
            import skullbase_v3_cavernous as CAV
            if name in CAV.REROUTE_NOTE:
                items[-1]["derivation"] += " " + CAV.REROUTE_NOTE[name]
    # (skullbase_v3_cavernous.py re-routes some of these through the cavernous sinus and writes their meshes again: it
    # starts from the routes as drawn here. It kept them from its first run, so after a rebuild that moved the nerves at
    # the brainstem it would have spliced the old courses: they are written out every time)
    np.savez_compressed(BUILD / "cavernous_routes.npz", **fresh_routes)
    # the trigeminal ganglion: a crescent of the published size, fitted to the divisions' published lengths on this CT
    nodes, cent = [], {}
    for s in ("L", "R"):
        v, t = base["trigeminal"][s]["mesh"]
        nodes.append({"name": s, "positions": v, "normals": mesh_normals(v, t), "indices": t, "mode": TRIANGLES})
        cent[s] = base["trigeminal"][s]["meckel"].round(2).tolist()
    write_glb(BUILD / "tb_trigeminal_ganglion.glb", nodes, {"id": "tb_trigeminal_ganglion"})
    tgr = {s_: base["trigeminal"][s_]["report"] for s_ in ("R", "L")}
    items.append({
        "id": "tb_trigeminal_ganglion", "name": "Trigeminal ganglion", "aliases": ["Gasserian ganglion", "Semilunar ganglion"], "type": "soft",
        "file": f"assets/{KIND}/tb_trigeminal_ganglion.glb", "bytes": 0, "colour": colour("sbNerve"), "dataset": "rule", "source": "Drawn by rule",
        "licence": "GPL-3.0 (the project's own drawing)", "citation": [], "citationUrls": [], "refIds": ["chaware2023"], "category": "nerve",
        "layer": "tracts", "cranialNerve": 5, "schematic": True,
        "derivation": ganglion_derivation(tgr),
        "centroid": {"L": cent["L"], "R": cent["R"]},
    })
    # the sigmoid and transverse sinuses, traced through this CT's enhanced lumen
    for part, name in (("sigmoid", "Sigmoid sinus"), ("transverse", "Transverse sinus")):
        nodes, cent = [], {}
        for s_ in ("L", "R"):
            P, rad = base["sinuses"][s_][part]
            import skullbase_build as SB_
            v, n_, t = SB_.tube(np.c_[P, rad])
            nodes.append({"name": s_, "positions": v, "normals": n_, "indices": t, "mode": TRIANGLES})
            cent[s_] = P.mean(0).round(2).tolist()
        sid = SB.slug(name).replace("sb_", "tb_", 1)
        write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
        rp = {s_: base["sinuses"][s_]["report"] for s_ in ("R", "L")}
        # the traced centre lines, for the retrosigmoid craniotomy (skullbase_v3_approach.py places its keyhole on them)
        lines = json.loads((BUILD / "sinuses.json").read_text()) if (BUILD / "sinuses.json").exists() else {}
        lines[part] = {s_: {"path": base["sinuses"][s_][part][0].round(2).tolist(), "radius": base["sinuses"][s_][part][1].round(2).tolist()}
                       for s_ in ("R", "L")}
        (BUILD / "sinuses.json").write_text(json.dumps(lines))
        items.append({
            "id": sid, "name": name, "aliases": [], "type": "soft", "file": f"assets/{KIND}/{sid}.glb", "bytes": 0,
            "colour": colour("sbVein"), "dataset": "traced", "source": "Traced through the TopBrain CT's enhanced lumen",
            "licence": DATASET_V2_LICENCE, "citation": cite_v2, "citationUrls": url_v2, "refIds": [], "category": "vein", "layer": "tracts",
            "derivation": "Traced through this CT's own contrast-filled lumen, from the jugular bulb (the top of TotalSegmentator's "
                          "internal jugular vein) to the transverse sinus near the midline, near the fitted Z-Anatomy course and along "
                          "the middle of the enhanced channel; drawn as thick as the lumen is deep. "
                          + "; ".join(f"{'right' if s_ == 'R' else 'left'}: {round(rp[s_]['inLumenShare'] * 100)} % of the trace at least "
                                      f"1.5 mm inside the lumen, median radius {rp[s_]['medianRadiusMm']} mm" for s_ in ("R", "L"))
                          + ". Split from the transverse sinus at the fitted junction of the two.",
            "centroid": {"L": cent["L"], "R": cent["R"]},
        })
    # this patient's carotid through the carotid canal and foramen lacerum, traced in its contrast-filled lumen
    nodes, cent = [], {}
    for s_ in ("L", "R"):
        c = base["carotids"][s_]
        v, n_, t = tube_mesh_var(c["path"], c["radius"])
        nodes.append({"name": s_, "positions": v, "normals": n_, "indices": t, "mode": TRIANGLES})
        cent[s_] = c["path"].mean(0).round(2).tolist()
    sid = SB.slug(CAROTID).replace("sb_", "tb_", 1)
    write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
    cr = {s_: base["carotids"][s_]["report"] for s_ in ("R", "L")}
    items.append({
        "id": sid, "name": CAROTID, "aliases": ["Petrous internal carotid artery"], "type": "soft", "file": f"assets/{KIND}/{sid}.glb",
        "bytes": 0, "colour": colour("sbArtery"), "dataset": "traced", "source": "Traced through the TopBrain CT's contrast-filled lumen",
        "licence": DATASET_V2_LICENCE, "citation": cite_v2, "citationUrls": url_v2, "refIds": [], "category": "artery", "layer": "tracts",
        "system": "Internal carotid artery",
        "derivation": "This patient's own carotid, traced through its contrast-filled lumen from the top of the cervical carotid "
                      "(TotalSegmentator) through the carotid canal and the foramen lacerum to the cavernous carotid (TopBrain's label), "
                      "near the registered OpenEar specimen's carotid; drawn as thick as the lumen is deep. "
                      + "; ".join(f"{'right' if s_ == 'R' else 'left'}: {round(cr[s_]['inLumenShare'] * 100)} % of the trace at least 1.5 mm "
                                  f"inside the lumen, median radius {cr[s_]['medianRadiusMm']} mm, a median {cr[s_]['medianFromSpecimenMm']} mm "
                                  "from the specimen's carotid" for s_ in ("R", "L")) + ".",
        "centroid": {"L": cent["L"], "R": cent["R"]},
    })
    # the small arteries this CT cannot show: anchored to this patient's parent vessels, or routed (approximate)
    names_small = sorted({n for n, _ in base["small"]})
    for name in names_small:
        nodes, cent = [], {}
        sides_ok = [s_ for s_ in ("L", "R") if (name, s_) in base["small"]]
        if len(sides_ok) < 2:
            continue
        for s_ in sides_ok:
            if name in ROUTED:          # routed at rest; its shapes carried, routed and swept (vessel_route.py)
                info_s = base["small"][(name, s_)]
                rest = [(R_[:, :3], R_[:, 3]) for R_ in (SB.resample(np.c_[P, r]) for P, r in info_s["runs"])]   # (SB.tube's rings)
                V, T, shp, dep, tch = routed_tube(rest, lambda r: np.maximum(r, 0.3), lambda r: np.maximum(r, 0.3), False)
                n0 = mesh_normals(V, T)
                nodes.append({"name": s_, "positions": V, "normals": n0, "indices": T, "mode": TRIANGLES,
                              "targets": [{"name": n, "positions": shp[n], "normals": mesh_normals(V + shp[n], T) - n0} for n in shp]})
                cent[s_] = V.mean(0).round(2).tolist()
                write_route_report(name, s_, {"movedFromUnrouted": moved_from(info_s["runs"], info_s["unrouted"]), "poses": dep,
                                              "touched": tch})
                continue
            vs, ns, ts, off = [], [], [], 0
            for P, r in base["small"][(name, s_)]["runs"]:
                if "kinks" in base["small"][(name, s_)]:      # a smoothed course: a point every 0.5 mm, eight sides
                    v, n_, t = SB.tube(np.c_[P, np.maximum(r, 0.3)], sides=8)
                else:
                    v, n_, t = tube_mesh_var(P, np.maximum(r, 0.3))
                vs.append(v); ns.append(n_); ts.append(t + off); off += len(v)
            V = np.vstack(vs)
            nodes.append({"name": s_, "positions": V, "normals": np.vstack(ns), "indices": np.vstack(ts), "mode": TRIANGLES})
            cent[s_] = V.mean(0).round(2).tolist()
        sid = SB.slug(name).replace("sb_", "tb_", 1)
        write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
        info = base["small"][(name, "R")]
        items.append({
            "id": sid, "name": name, "aliases": [], "type": "soft", "file": f"assets/{KIND}/{sid}.glb", "bytes": 0,
            "colour": colour("sbArtery"), "dataset": "fitted", "source": "Z-Anatomy, fitted onto the TopBrain CT and anchored to it",
            "licence": DATASET_V2_LICENCE, "citation": cite_v2, "citationUrls": url_v2, "refIds": [], "category": "artery", "layer": "tracts",
            "system": info["system"], "fitted": True,
            "derivation": "Too small for this angiogram to show: the Z-Anatomy branch fitted onto this CT (Skull base v2), "
                          + info["how"] + f" (a median {info['moved']} mm on the right, {base['small'][(name, 'L')]['moved']} mm on the left)."
                          " Its course is approximate.",
            "centroid": {"L": cent["L"], "R": cent["R"]},
        })
    # vessels TotalSegmentator segments in this CT
    for name, rel, cat in (("Internal carotid artery (cervical part)", "internal_carotid_artery", "artery"),
                           ("Internal jugular vein", "internal_jugular_vein", "vein")):
        nodes, cent = [], {}
        for s, suf in (("L", "left"), ("R", "right")):
            img = nib.load(BASE.TS / "headneck_bones_vessels" / f"{rel}_{suf}.nii.gz")
            m = isosurface((np.asanyarray(img.dataobj) > 0).astype(np.float32), ct.frame_affine() @ img.affine, 0.5, 0.8, 6000)
            v, t = np.asarray(m.vertices), np.asarray(m.faces)
            nodes.append({"name": s, "positions": v, "normals": mesh_normals(v, t), "indices": t, "mode": TRIANGLES})
            cent[s] = v.mean(0).round(2).tolist()
        sid = SB.slug(name).replace("sb_", "tb_", 1)
        write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
        items.append({
            "id": sid, "name": name, "aliases": [], "type": "soft", "file": f"assets/{KIND}/{sid}.glb", "bytes": 0,
            "colour": colour("sbArtery" if cat == "artery" else "sbVein"), "dataset": "totalsegmentator",
            "source": "TotalSegmentator (headneck_bones_vessels) on the TopBrain CT", "licence": DATASET_V2_LICENCE,
            "citation": [CITES["wasserthal2023"]["citation"]], "citationUrls": [CITES["wasserthal2023"]["url"]], "refIds": [],
            "category": cat, "layer": "tracts", **({"system": "Internal carotid artery"} if cat == "artery" else {}),
            "derivation": "Segmented in this CT by TotalSegmentator's headneck_bones_vessels task, up to the skull base.",
            "centroid": {"L": cent["L"], "R": cent["R"]},
        })
    brain_items(items, ex2, v2)
    pfossa_items(items)
    if (BUILD / "pf_tonsil.glb").exists():      # the PICA carried on past its label, moving with the cerebellum
        import skullbase_v3_pica as PICA
        PICA.build(ex2)
        PICA.items(items)
    import skullbase_v3_petrosal as PET         # the petrosal sinuses laid onto this CT's bone
    petrosal = PET.build(ex2, {s_: np.asarray(base["sinuses"][s_]["sigmoid"][0][0], float) for s_ in ("R", "L")})["report"]
    PET.items(items)
    approach_items(items, ex2)
    for it in items:
        if it.get("cranialNerve") is None:
            it.pop("cranialNerve", None)
        if it["id"].startswith("tb_") and it["category"] == "artery" and not it.get("system"):
            it["system"] = "Internal carotid artery"    # listed under its trunk, as the CT's own arteries are
    # landmarks
    landmarks = []
    for s in ("R", "L"):
        e = ears[s]
        lm = dict(e["landmarks"])
        ae = bone_surface_above(ct, e["ssc_top"])
        if ae is not None:
            lm[OVER_SSC] = ae
        lm.pop("Superior semicircular canal (top)", None)
        for name, p in lm.items():
            landmarks.append({"id": SB.slug(name).replace("sb_", "lm_", 1) + "_" + s.lower(), "name": name, "bone": "Temporal bone",
                              "part": "Petrous part", "ras": np.round(p, 2).tolist(), "side": s,
                              "boneFrom": "carried over from OpenEar specimen " + SPECIMEN if name != OVER_SSC
                              else "the CT's bone surface over the carried-over superior semicircular canal",
                              "distanceToBoneMm": 0.0})
    # relations measured on the model, to compare with the published ones (Nguyen 2026)
    relations = {}
    for s in ("R", "L"):
        e = ears[s]
        gg = e["landmarks"]["Geniculate ganglion"]
        coch = e["parts"]["Scala tympani"][0]
        car = carotid_surface[s]
        relations[s] = {"geniculateToCochlea": round(float(cKDTree(coch).query(gg)[0]), 1),
                        "geniculateToSuperiorCanal": round(float(np.linalg.norm(gg - e["ssc_top"])), 1),
                        "gspnLength": round(seg_length(e["gspn"], 0, len(e["gspn"]) - 1), 1),
                        "gspnToCarotid": round(float(cKDTree(car).query(e["gspn"])[0].min()), 1)}
    for lm in base["landmarks"]:
        sfx = "" if lm["side"] == "M" else "_" + lm["side"].lower()
        landmarks.append({"id": SB.slug(lm["name"]).replace("sb_", "lm_", 1) + sfx, "name": lm["name"],
                          "bone": "Occipital bone" if lm["name"] in ("Foramen magnum", "Hypoglossal canal", "Jugular foramen")
                          else "Temporal bone" if lm["name"] in ("External opening of carotid canal", "Internal acoustic meatus", "Foramen lacerum")
                          else "Sphenoid bone", "part": None, "ras": np.round(lm["ras"], 2).tolist(), "side": lm["side"],
                          "boneFrom": "located on this CT", "distanceToBoneMm": 0.0, "how": lm["how"], "from": lm["from"]})
    # facial nerve segments, measured on the carried-over centre line
    seglen = {}
    for s in ("R", "L"):
        fl = ears[s]["facial"]
        line = fl["line"]
        seglen[s] = {"labyrinthine": round(seg_length(line, fl["fundus"], fl["geniculate"]), 1),
                     "tympanic": round(seg_length(line, fl["geniculate"], fl["second"]), 1),
                     "mastoid": round(seg_length(line, fl["second"], len(line) - 1), 1),
                     "secondGenuAngle": round(fl["genuAngle"])}
    GEN.mkdir(parents=True, exist_ok=True)
    manifest = {
        "space": "millimetres from the fitted hypophysial fossa, the CT turned into the Z-Anatomy model's frame (as Skull base v2)",
        "generatedBy": "pipeline/skullbase_ct.py + pipeline/skullbase_v3.py + pipeline/compress.mjs",
        "structures": items,
        "arterySystems": v2["arterySystems"],
        "dataset": {"name": dataset["name"], "licence": dataset["licence"], "url": dataset["url"],
                    "note": "The bone and the labelled vessels are one adult's CT angiogram (TopBrain case 011), but beyond the scan, in "
                            "the face and at the brow the bone is the fitted Z-Anatomy model's; the cervical carotids, "
                            "jugular veins and optic nerves are TotalSegmentator's segmentations of it. The temporal bone's contents "
                            "(facial nerve, chorda tympani, perilymphatic spaces, ossicles, tympanic membrane, "
                            "petrous carotid) are a real ear's: OpenEar specimen ALPHA, registered onto each temporal bone of this CT, the "
                            "left ear mirrored. The cranial nerves are routed through this CT's foramina from the Z-Anatomy model fitted "
                            "onto it (their cisternal courses approximate). The greater petrosal nerve is drawn by rule. "
                            "The surgical view's brain is a template (the Lead-DBS MNI 2009b pial surface, GPL-3.0) fitted into "
                            "this CT, and its craniotomy is cut out of the CT's bone by rule.",
                    "attribution": [
                        "OpenEar library (Sieber D, Erfurt P, John S, et al.), specimen ALPHA: segmentations - "
                        "https://zenodo.org/records/1473724 - CC BY 4.0",
                        *[a for a in v2["dataset"]["attribution"] if "TopBrain" in a or "BodyParts3D" in a or "Z-Anatomy" in a],
                    ],
                    "citation": [CITES[c]["citation"] for c in dataset["cite"]],
                    "citationUrls": [CITES[c]["url"] for c in dataset["cite"]]},
    }
    (GEN / f"{PREFIX}-manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    (GEN / f"{PREFIX}-landmarks.json").write_text(json.dumps(landmarks, indent=1, ensure_ascii=False))
    (GEN / f"{PREFIX}-fit.json").write_text(json.dumps({"fit": fits, "crossCheck": cross, "facialSegmentsMm": seglen, "relationsMm": relations,
                                                   "nerves": base["report"], "nerveChecks": base["checks"], "meatal": base["meatal"],
                                                   "sinuses": {s_: base["sinuses"][s_]["report"] for s_ in ("R", "L")},
                                                   "petrosal": petrosal,
                                                   "fittedCourses": fitted_courses(base),
                                                   "carotids": {s_: base["carotids"][s_]["report"] for s_ in ("R", "L")},
                                                   **({"brain": json.loads((BUILD / "brain.json").read_text())["report"]}
                                                      if (BUILD / "brain.json").exists() else {}),
                                                   **({"pfossa": json.loads((BUILD / "pfossa.json").read_text())["report"]}
                                                      if (BUILD / "pfossa.json").exists() else {}),
                                                   **({"tentorium": TENT.between()}
                                                      if (BUILD / "brain.json").exists() and (BUILD / "pfossa.json").exists() else {}),
                                                   # (the wall points skullbase_v3_cavernous.py's last run left out of the nerves' courses)
                                                   **({"cavernous": {"wallPointsLeftOut": json.loads((BUILD / "cavernous.json").read_text()).get("wallPointsLeftOut", {})}}
                                                      if (BUILD / "cavernous.json").exists() else {}),
                                                   "trigeminal": {s_: {"meckel": base["trigeminal"][s_]["meckel"].round(1).tolist(),
                                                                       "spanMm": base["trigeminal"][s_]["spanMm"],
                                                                       "movedFromFittedMm": base["trigeminal"][s_]["movedFromFittedMm"],
                                                                       **base["trigeminal"][s_]["report"]}
                                                                  for s_ in ("R", "L")},
                                                   **({"skull": {k: v for k, v in json.loads((BUILD / "skull.json").read_text())["report"].items()
                                                                 if k != "beyondScanShare"}}
                                                      if (BUILD / "skull.json").exists() else {})}, indent=1))
    if (GEN / f"{PREFIX}-cavernous.json").exists():    # the cranial floor's landmarks (skullbase_v3_floor.py), put on this CT
        import skullbase_v3_floor as FLOOR
        floor = FLOOR.floor_landmarks()
        landmarks = [l for l in landmarks if l["id"] not in {f["id"] for f in floor}] + floor
        (GEN / f"{PREFIX}-landmarks.json").write_text(json.dumps(landmarks, indent=1, ensure_ascii=False))
    if (BUILD / "pf_fourth_ventricle.glb").exists():   # the floor of the fourth ventricle's (skullbase_v3_rhomboid.py)
        import skullbase_v3_rhomboid as RHOMBOID
        rh = RHOMBOID.rhomboid_landmarks()
        landmarks = [l for l in landmarks if l["id"] not in {f["id"] for f in rh}] + rh
        (GEN / f"{PREFIX}-landmarks.json").write_text(json.dumps(landmarks, indent=1, ensure_ascii=False))
    # definitions: the Wikipedia texts Z-Anatomy ships, for the names shown
    ex = json.loads(ZEXPORT.read_text())
    if (BUILD / "pfossa.json").exists():          # the posterior fossa's (skullbase_pfossa_export.py)
        ex["texts"] = {**json.loads((BUILD / "pfossa.json").read_text())["texts"], **ex["texts"]}
    want = {it["name"] for it in items} | {lm["name"] for lm in landmarks} | {"Cochlea", "Vestibule", "Semicircular canals"}
    alias = {"Facial nerve (VII)": "Facial nerve", IAM: "Internal acoustic meatus",
             "Internal carotid artery (petrous part)": "Internal carotid artery", CAROTID: "Internal carotid artery"}
    defs = {}
    for n in sorted(want):          # (sorted: a set's order changes from run to run)
        raw = ex["texts"].get(n) or ex["texts"].get(alias.get(n, n)) or ex["texts"].get(n + ".r")
        d = SB.definition(raw)
        if d:
            defs[n] = d
    (GEN / f"{PREFIX}-definitions.json").write_text(json.dumps(defs, indent=1, ensure_ascii=False))
    print("v3:", len(items), "structures,", len(landmarks), "landmarks,", len(defs), "definitions; facial segments", seglen)


ROUTED_TO_PORUS = "routed to the meatus' opening"


def _mm(x: float) -> str:
    return f"{x:.1f}"


def facial_note(meatal: dict) -> str:
    """The facial nerve's card: its routed cisternal part and its part in the meatus (skullbase_v3_meatal.py), with the
    numbers of this build (meatal: side -> the meatal report, as the fit report holds it)."""
    import skullbase_v3_meatal as MEATAL
    R, L = meatal["R"], meatal["L"]
    return ("Its cisternal part, from the brainstem to the internal acoustic meatus, is routed through this CT from the fitted "
            "Z-Anatomy course (approximate). From the meatus' opening it is drawn on through the canal as this CT shows it, in the "
            "canal's anterosuperior quadrant (Sarı 2024; Dolovac 2026), to where the canal, as this CT shows it, no longer has room "
            f"for it beside the cochlear and vestibular nerves: {_mm(R['endMm'])} mm (right) and {_mm(L['endMm'])} mm (left) from the opening. Drawn round, "
            f"{MEATAL.R_VII:.2f} mm in radius: the cross-section Reimann 2024 measured inside the canal on 3 T MRI "
            f"({MEATAL.AREA_MM2['facial']:.2f} mm², the nerve's largest), carried along the cisternal part unchanged. Between that "
            f"end and the specimen's facial nerve a stretch of {_mm(R['facialEndToSpecimenMm'])} mm (right) and "
            f"{_mm(L['facialEndToSpecimenMm'])} mm (left) is not drawn: this CT does not show the canal it runs in.")


def vestibulocochlear_note(meatal: dict) -> str:
    """The vestibulocochlear nerve's card, after its routed part: on through the meatus, divided (skullbase_v3_meatal.py)."""
    import skullbase_v3_meatal as MEATAL
    R, L = meatal["R"], meatal["L"]
    A = MEATAL.AREA_MM2
    return ("from the meatus' opening it is drawn on through the canal as this CT shows it (its bone a wall; where the canal is "
            "open behind, within the outline of the specimen's canal contents), never overlapping the facial nerve. Drawn round, "
            f"its trunk {MEATAL.R_VIII:.2f} mm in radius: a derived calibre, not a measured one (the round section of its vestibular "
            f"and cochlear nerves' areas added, {A['vestibular']:.2f} + {A['cochlear']:.2f} mm²). At the canal's mid-length "
            f"({_mm(R['splitMm'])} mm in on the right, {_mm(L['splitMm'])} on the left; Mei 2019: near its mid-portion) it divides "
            f"into the cochlear nerve ({MEATAL.R_COCH:.2f} mm, {A['cochlear']:.2f} mm²) in front and the vestibular nerve "
            f"({MEATAL.R_VEST:.2f} mm, {A['vestibular']:.2f} mm²) behind (Sarı 2024), which run towards the cochlea and the "
            "vestibule as the registered OpenEar ear labels them and end where the canal, as this CT shows it, no longer has room "
            f"for them: {_mm(R['endMm'])} mm (right) and {_mm(L['endMm'])} mm (left) from the opening. The areas are Reimann "
            "2024's, measured inside the canal on 3 T MRI and carried along the cisternal part unchanged; for the cochlear nerve "
            f"the paper gives {A['cochlear']:.2f} mm² in its abstract and table and 1.12 mm² in its text, for the same ten "
            f"normal-hearing ears, and {A['cochlear']:.2f} is drawn. The vestibular nerve's superior and inferior divisions part "
            "near the canal's lateral end (Péporté 2026), which this CT does not resolve: one vestibular nerve is drawn.")


def ganglion_derivation(tgr: dict) -> str:
    """How the trigeminal ganglion is drawn, for its card (tgr: side -> skullbase_v3_base.trigeminal()'s report, as the fit
    report holds it): the rule, each division's drawn length beside the published mean, where the drawn ganglion lies
    and how steeply it stands."""
    import skullbase_v3_base as BASE
    short = {"Ophthalmic nerve (V1)": "V1", "Maxillary nerve (V2)": "V2", "Mandibular nerve (V3)": "V3"}
    signed = lambda x: ("−" if x < 0 else "+") + f"{abs(x):.1f}"
    side_words = lambda s_: ("right" if s_ == "R" else "left") + ": " + ", ".join(
        f"{short[n]} {d['drawnMm']:.1f} mm drawn against {d['publishedMm']:.1f} mm ({signed(d['residualMm'])})" for n, d in tgr[s_]["divisions"].items())
    return (f"Drawn by rule on this CT: a flat crescent of the published mean size ({BASE.TG_LENGTH_MM} mm between its horns, "
            f"{BASE.TG_WIDTH_MM} mm across its middle, {BASE.TG_THICK_MM} mm thick; Chaware 2023, 80 sides), its concave margin "
            f"{BASE.TG_HOLLOW_MM} mm deep (a drawing choice: no source gives its depth). The mandibular nerve leaves its lateral horn, the "
            "maxillary nerve the middle of its convex margin, the ophthalmic nerve its medial horn. It is seated on what lies under "
            f"it, {BASE.TG_CLEAR_MM:g} mm off the bone and off this patient's petrous carotid as traced, its concave margin towards the "
            "porus trigeminus, and placed where the three divisions' straight lengths to their foramina as located on this CT come "
            "nearest (least squares) to the published mean lengths (Chaware 2023). A crescent of this size cannot meet all three on "
            "this CT; " + "; ".join(side_words(s_) for s_ in ("R", "L")) + ". "
            "As drawn it lies in front of the petrous apex's upper face, which the root crosses behind it, its hind margin at "
            "about the apex's front edge: on the slope of the "
            "sphenoid bone beside the cavernous sinus, whose lateral wall is drawn through its medial margin, and partly over the "
            "carotid canal, which has no bony roof under it on this CT (the artery lies straight below "
            f"{round(100 * tgr['R']['under']['carotid'])} % of the right ganglion and {round(100 * tgr['L']['under']['carotid'])} % of the "
            "left with no bone between). It stands steeply: "
            f"{tgr['R']['tiltDeg']:.0f}° from level on the right and {tgr['L']['tiltDeg']:.0f}° on the left, its medial horn "
            f"{tgr['R']['medialHornAboveLateralMm']:.1f} and {tgr['L']['medialHornAboveLateralMm']:.1f} mm higher than its lateral horn. "
            "The root joins the middle of its concave margin.")


def division_note(name: str, tgr: dict) -> str:
    """What a trigeminal division's card adds: where it leaves the ganglion, and its straight length from there to its
    foramen beside the published mean."""
    import skullbase_v3_base as BASE
    d = {s_: tgr[s_]["divisions"][name] for s_ in ("R", "L")}
    signed = lambda x: ("−" if x < 0 else "+") + f"{abs(x):.1f}"
    return (" It leaves the trigeminal ganglion as drawn on this CT (a crescent placed by rule, Chaware 2023: "
            + {"Ophthalmic nerve (V1)": "its medial horn", "Maxillary nerve (V2)": "the middle of its convex margin",
               "Mandibular nerve (V3)": "its lateral horn"}[name]
            + ") and is routed from there through its foramen. Its straight length from the ganglion to the foramen: "
            f"right {d['R']['drawnMm']:.1f} mm ({signed(d['R']['residualMm'])}), left {d['L']['drawnMm']:.1f} mm ({signed(d['L']['residualMm'])}), "
            f"against a published mean of {BASE.TG_BRANCHES[name][1]:.1f} mm; the ganglion's place is a fit to all three divisions' lengths.")


LEAD_DBS = {
    "licence": "GPL-3.0, non-commercial (the Lead-DBS template surface and the FreeSurfer labels shipped with it; FreeSurfer: "
               "research use); its fit into this CT uses the TopBrain data (non-commercial)",
    "cite": ["leaddbs3", "destrieux2010", "topbrain2025"],
}


TRIGEMINAL_NOTE = (" The fitted model's trigeminal root runs in front of the fitted pons, its ganglion medial of where this skull's "
                   "foramina put it: so here the nerve starts where the fitted course leaves the pons (that pons as fitted "
                   "into the posterior fossa: skullbase_pfossa.py) and is routed through this CT to the middle of the concave margin "
                   "of the trigeminal ganglion as drawn on this CT (a crescent placed by rule, Chaware 2023).")


def brain_items(items: list, ex2: dict, v2: dict) -> None:
    """The brain fitted into this CT and its surgical shapes (pipeline/skullbase_brain.py, brain.json): the lobes of both
    hemispheres, the right one with the fissure's opening, the frontal lift and the interhemispheric retraction as named
    morph targets; the middle cerebral artery's M2 and M3 segments again, with the displacement the opening and the lift
    give them as theirs; and v2's falx (the Z-Anatomy model's, fitted onto this CT) for the interhemispheric view."""
    p = BUILD / "brain.json"
    if not p.exists():
        return
    import skullbase_build as SB
    br = json.loads(p.read_text())
    rep = br["report"]
    fit, op = rep["fit"], rep["open"]
    falx = next(it for it in v2["structures"] if it["name"] == "Falx cerebri")
    items.append({**falx})
    for b in br["items"]:
        if "vessel" in b:     # the artery v2 draws, now with a morph target: same mesh, this build's file
            it = next(i for i in items if i["name"] == b["vessel"])
            it["file"] = b["file"]
            it["morph"] = True
            if "cross-sections" not in it.get("derivation", ""):
                it["derivation"] = (it.get("derivation", "") + " In the surgical views it moves with the cortex it lies on where "
                                    "that is moved on purpose (the frontal and parietal opercula as the fissure opens, the frontal "
                                    "lobe and the front of the insula as they are lifted), carried by cross-sections along its "
                                    "centre line, so it is stretched along its length, not squeezed across it.").strip()
            continue
        if b.get("drawnVein"):
            vr = rep["veins"]
            items.append({
                "id": b["id"], "name": b["name"], "aliases": b["aliases"], "type": "tube", "file": f"assets/{KIND}/{b['id']}.glb",
                "bytes": 0, "colour": colour("sbVein"), "dataset": "rule", "schematic": True,
                "source": "Drawn by rule on the template brain fitted into this CT",
                "licence": LEAD_DBS["licence"], "citation": [], "citationUrls": [], "refIds": [], "category": "vein", "morph": True,
                "derivation": {
                    "sb_superficial_middle_cerebral_vein": "Drawn by rule (this angiogram labels no vein near the fissure), on the fitted "
                        "template brain, not traced: one trunk along the fissure's edge on the temporal lip, from its back end forwards "
                        "and down, then on to the outer end of the sphenoparietal sinus (itself drawn by rule) under the lesser wing, "
                        f"{2 * vr['radiusMm']['smcv']:g} mm across (illustrative). Its pattern varies (five types in Imada 2021, some "
                        "with two trunks); here the fissure opens on its frontal side and it stays with the temporal lobe.",
                    "sb_insular_veins": "Drawn by rule on the fitted template's insula, not traced: from the insula's edge in to its pole "
                        "(taken where this patient's M1 meets its M2, TopBrain's labels); the central vein along the boundary of the "
                        "template's short and long gyri, the precentral and posterior veins fanned in front of and behind it "
                        f"(illustrative), each {2 * vr['radiusMm']['insular']:g} mm across.",
                    "sb_deep_middle_cerebral_vein": "Drawn by rule, not traced: from the insula's pole, where the insular veins meet, "
                        "under the brain to the front end of this patient's basal vein (TopBrain's label), kept off the fitted "
                        f"template's cortex, {2 * vr['radiusMm']['deep']:g} mm across (illustrative).",
                    "sb_vein_of_trolard": "Drawn by rule on the fitted template brain, not traced (this angiogram labels no cortical "
                        "vein): from the superficial Sylvian vein's back end up over the gyral crowns (the shortest way over them, "
                        "bridging the sulci) to this CT's superior sagittal sinus, where the template's frontal lobe meets its "
                        "parietal at the top: the central sulcus, near which the vein joins the sinus (Tomasi 2021); "
                        f"{2 * vr['radiusMm'].get('anastomotic', 1.0):g} mm across (illustrative). Which of the anastomotic veins "
                        "dominates varies.",
                    "sb_vein_of_labbe": "Drawn by rule on the fitted template brain, not traced: from the superficial Sylvian vein's "
                        "back end back and down over the temporal lobe's gyral crowns to this CT's traced transverse sinus, where it "
                        "lies about 9.8 cm over the cortex from the temporal pole (the mean distance Tomasi 2021 measured: 9.9 and "
                        f"9.7 cm); {2 * vr['radiusMm'].get('anastomotic', 1.0):g} mm across (illustrative). Which of the "
                        "anastomotic veins dominates varies.",
                }[b["id"]] + " It moves with the brain in the surgical shapes (" + {
                    "sb_superficial_middle_cerebral_vein": "with the temporal lobe",
                    "sb_insular_veins": "with the insula", "sb_deep_middle_cerebral_vein": "with the insula",
                    "sb_vein_of_trolard": "with the frontal and parietal cortex it lies on",
                    "sb_vein_of_labbe": "with the temporal and occipital cortex it lies on"}[b["id"]] +
                             "), carried by cross-sections along its line.",
                "centroid": b["centroid"],
            })
            continue
        items.append({
            "id": b["id"], "name": b["name"], "aliases": [], "type": "soft", "file": f"assets/{KIND}/{b['id']}.glb", "bytes": 0,
            "colour": colour(b["token"]), "dataset": "template", "source": "Lead-DBS MNI 2009b template surface, fitted into this CT",
            "licence": LEAD_DBS["licence"], "citation": [SB.CITES[c]["citation"] for c in LEAD_DBS["cite"]],
            "citationUrls": [SB.CITES[c]["url"] for c in LEAD_DBS["cite"]], "refIds": [], "category": "brain", "layer": "cortex",
            "morph": True,
            "derivation": ("The template's medial wall: where its pial surface is cut at the midline, through the corpus callosum and "
                           "the diencephalon (a cut, not a surface of the brain). " if b["id"] == "br_medial_wall" else "") +
                          "A template brain, not this patient's: the Lead-DBS MNI 2009b pial surface (decimated), split into lobes by "
                          "its Desikan-Killiany labels (the insula by its Destrieux labels), fitted into this CT by a smooth "
                          f"deformation: its hull {rep['params']['tableGapMm']} mm inside the cranial cavity (median error "
                          f"{fit['tableMedianMm']} mm), this patient's arteries outside the cortex on the right (the left hemisphere was not fitted to its vessels, so part of the left middle cerebral artery lies inside it), each hemisphere on its own side of the falx, the M2 segments on the insula "
                          f"(median {fit['m2InsulaMedianMmR']} mm on the right) and the M3 segments in the Sylvian fissure (median "
                          f"{fit['m3FissureMedianMmR']} mm). Its sulci and gyri are the template's. The right hemisphere opens at the "
                          f"Sylvian fissure (the first slider): the lips moved apart {rep['params']['openFrontalMm']:.0f} mm up and "
                          f"{rep['params']['openTemporalMm']:.0f} mm down, the rest following as rigidly as possible; and its frontal lobe "
                          f"lifts off the orbital roof (the second slider: {rep['params']['liftMm']:.0f} mm along a corridor from the "
                          "anterior clinoid process forward to the frontal pole, the front of the insula with it; in the lateral supraorbital "
                          f"view {rep['params']['lsoLiftMm']:.0f} mm along that approach's corridor, out over the lateral orbital roof). In the interhemispheric "
                          f"view its medial surface is held {rep['params']['interhemisphericMm']:.0f} mm off the falx over the craniotomy's "
                          "length, the medial wall and the callosum staying. Shapes, not a simulation of the tissue.",
            "centroid": b["centroid"],
        })


ZANATOMY = {
    "licence": "Z-Anatomy CC BY-SA 4.0 (BodyParts3D CC BY-SA 2.1 Japan); its fit into this CT uses the TopBrain data (non-commercial)",
    "cite": ["mitsuhashi2009", "topbrain2025"],
}


def pfossa_items(items: list) -> None:
    """The cerebellum, brainstem and fourth ventricle fitted into this CT's posterior fossa, the tonsils drawn apart for
    the telovelar view (pipeline/skullbase_pfossa.py, pfossa.json)."""
    p = BUILD / "pfossa.json"
    if not p.exists():
        return
    import skullbase_build as SB
    pf = json.loads(p.read_text())
    rep = pf["report"]
    f, c, tv = rep["fit"], rep["clear"], rep["params"]
    for b in pf["items"]:
        items.append({
            "id": b["id"], "name": b["name"], "aliases": [], "type": "soft", "file": f"assets/{KIND}/{b['id']}.glb", "bytes": 0,
            "colour": colour(b["token"]), "dataset": "zanatomy", "fitted": True,
            "source": "Z-Anatomy model (BodyParts3D), carried onto this CT by Skull base v2's fit and fitted into its posterior fossa",
            "licence": ZANATOMY["licence"], "citation": [SB.CITES[x]["citation"] for x in ZANATOMY["cite"]],
            "citationUrls": [SB.CITES[x]["url"] for x in ZANATOMY["cite"]], "refIds": [], "category": b["category"], "layer": "cortex",
            "morph": b["morph"],
            "derivation": f"One adult's (Z-Anatomy, from BodyParts3D: {', '.join(b['parts']).lower()}), not this patient's: carried onto this CT by the "
                          "fit of the Z-Anatomy model to its bones, then fitted into its posterior fossa by a smooth deformation: the "
                          f"contents' hull {tv['tableGapMm']} mm inside the cavity behind the petrous bones (median error {f['tableMedianMm']} mm), "
                          f"this patient's basilar, vertebral, superior and posterior inferior cerebellar arteries outside them ({round(f['before']['vesselInsideShare'] * 100)} % "
                          f"of their centre-line points inside before, {round(f['vesselInsideShare'] * 100)} % after), the tentorium above; then the "
                          f"{c['inVesselBefore']} vertices still in an artery's way and the {c['inBoneBefore']} in bone's pushed clear."
                          + (f" The telovelar slider draws the tonsils {tv['tvMm']:.0f} mm apart (laterally, a little up) and lifts the nodule "
                             f"and uvula {tv['tvVermisMm']:.0f} mm up and back, the rest of the cerebellum following; the retrosigmoid slider "
                             f"draws the right hemisphere up to {tv['rsMm']:.0f} mm away from the corridor along the back of the petrous bone"
                             + (f"; the far lateral slider lifts the right tonsil and biventral lobule {tv['flMm']:.0f} mm up and "
                                f"{tv['flMm'] * tv['flMedial']:.0f} mm towards the midline" if "flMm" in tv else "")
                             + (f", and its second slider draws them {tv['flBackMm']:.0f} mm straight back" if "flBackMm" in tv else "")
                             + "; shapes, not a simulation of the tissue." if b["morph"] else ""),
            "centroid": b["centroid"],
        })


def bone_nodes(sides: dict) -> tuple[list, dict]:
    """A bone's GLB nodes from its meshes by side ('M': one midline mesh, cut at x = 0 into L and R), with the baked
    shading as vertex colours; and its centroid by side."""
    import skullbase_build as SB
    from meshcheck import orient_outward
    parts = {}
    for side, (v, t, ao) in sides.items():
        t = orient_outward(v, t)
        parts.update(SB.mesh_split(v, t, ao) if side == "M" else {side: (v, t, ao)})
    nodes, cent = [], {}
    for side, (v, t, ao) in sorted(parts.items()):
        nodes.append({"name": side, "positions": v, "normals": SB.normals(v, t), "indices": t, "mode": TRIANGLES,
                      "colors": np.repeat((SB.AO_FLOOR + (1 - SB.AO_FLOOR) * ao)[:, None], 3, axis=1)})
        cent[side] = v.mean(0).round(2).tolist()
    return nodes, cent


def skull_bones() -> dict | None:
    """v3's skull (pipeline/skullbase_v3_skull.py, skull.json): {Z-Anatomy bone name: (verts, tris, ao)}, or None."""
    p = BUILD / "skull.json"
    if not p.exists():
        return None
    return {n: (np.array(b["verts"], float), np.array(b["tris"], int), np.array(b["ao"], float))
            for n, b in json.loads(p.read_text())["bones"].items()}


def skull_items(items: list, v2: dict) -> bool:
    """v3's own skull: every bone of the Z-Anatomy model, the CT's bone where the scan reaches and the fitted model beyond
    it (pipeline/skullbase_v3_skull.py); False if it has not been built (v2's bones are used)."""
    bones = skull_bones()
    if bones is None:
        return False
    import skullbase_build as SB
    rep = json.loads((BUILD / "skull.json").read_text())["report"]
    v2b = {it["name"]: it for it in v2["structures"] if it["type"] == "bone"}
    tmpl = next(iter(v2b.values()))
    by_base: dict[str, dict] = {}
    beyond: dict[str, float] = {}
    for n, mesh in bones.items():
        base, side = SB.split_pair(n)
        by_base.setdefault(base, {})[side or "M"] = mesh
        beyond[base] = max(beyond.get(base, 0.0), rep["beyondScanShare"][n])
    for base, sides in sorted(by_base.items()):
        nodes, cent = bone_nodes(sides)
        sid = SB.slug(base)
        write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
        src = v2b.get(base, tmpl)
        share = round(beyond[base] * 100)
        face = base in rep.get("faceBones", [])
        where = (f"The face is the Z-Anatomy model (another person's anatomy, not this patient's) fitted onto this CT, except small "
                 "areas beside the cranium where the CT’s own bone shows: "
                 "this CT resolves the thin facial bones only in pieces. The model's face was fitted again on its own onto the "
                 f"CT's facial bone (median distance {rep['face']['medianBeforeMm']} mm before, {rep['face']['medianAfterMm']} mm "
                 f"after) and blended into the CT's cranium across the sutures over {rep['seamMm']} mm. " if face else
                 "All of it lies within the scan. " if share == 0 else
                 "Beyond the scan's edge, " + ("in the block blanked out in front of the orbits before the scan was released, "
                                               if base in BLOCK_BONES else "") +
                 f"and on the skull's outer surface where v2 drew walls around enclosed air by rule (about "
                 f"{share} % of its surface in all), it is the Z-Anatomy model itself, fitted onto this CT "
                 f"and fitted again onto the CT's bone within {rep['edgeFitMm']:.0f} mm of the edge (median distance "
                 f"{rep['edge']['medianBeforeMm']} mm before, {rep['edge']['medianAfterMm']} mm after), the CT giving way to it "
                 f"over the last {rep['blendMm']:.0f} mm inside the edge, except where the model covers the CT’s own bone on both sides, "
                 "so the two make one surface (a fitted model, another "
                 "person's anatomy, not this patient's). ")
        items.append({**{k: src[k] for k in ("colour", "dataset", "source", "licence", "citation", "citationUrls")},
                      "aliases": src["aliases"] if base in v2b else [], "id": sid, "name": base, "type": "bone",
                      "file": f"assets/{KIND}/{sid}.glb", "bytes": 0, "refIds": [], "category": "bone",
                      "derivation": ("Cut at the midline (x = 0) into left and right halves. " if "M" in sides else "")
                                    + ("" if face else "The CT angiogram's bone surface where the scan reaches (as in Skull base v2: "
                                       "400 HU, thin bone down to 170 HU next to it and the walls of the air sinuses, outside the labelled "
                                       "vessels; holes in the thin orbital roofs closed by rule), the part nearest this bone of the "
                                       "Z-Anatomy model fitted onto it. ") + where + "Shading darkened where neighbouring bone encloses it." + brow_note(base),
                      "centroid": {"L": cent.get("L", cent.get("R")), "R": cent.get("R", cent.get("L"))}})
    return True


# The brow is the fitted model's (skullbase_v3_skull.py, DRAWN_BROW): the card of every frontal bone drawn from v3's skull
# says so, the whole one's and the cut ones' (the owner's wording, 29 December 2026)
BROW_NOTE = " The brow is the model’s, not this person’s, and the hollow behind it is not a frontal sinus."
# the cranial bones with surface in or beside the block that the scan's defacing blanked out (share of their surface points in
# it: the frontal bone 21 %, the ethmoid 30 %, the sphenoid 0.1 % with 2.5 % within BLEND_MM of it; the others under 1 %)
BLOCK_BONES = ("Frontal bone", "Ethmoid bone", "Sphenoid bone")


def brow_note(base: str) -> str:
    """What the card of a bone of v3's skull says of the brow: BROW_NOTE for the frontal bone, if the brow is drawn."""
    import skullbase_v3_skull as SK
    return BROW_NOTE if base == "Frontal bone" and SK.DRAWN_BROW else ""


def approach_items(items: list, ex2: dict, build: Path | None = None, kind: str = KIND, prefix: str = PREFIX,
                   licence: str = DATASET_V2_LICENCE, owner: str = "This model's", whole_bones: dict | None = None) -> None:
    """The craniotomies (pipeline/skullbase_v3_approach.py, approach.json): each bone a craniotomy cuts again, with the
    cut (it replaces the whole bone in its view), the bone removed as one mesh, and any outline drawn on the bone. For v3
    by default; v1 (skullbase_v1.py) passes its own build folder, asset kind, prefix, licence and whole bones."""
    build = build or BUILD
    p = build / "approach.json"
    if not p.exists():
        return
    import skullbase_build as SB
    from meshcheck import orient_outward
    aps = json.loads(p.read_text())
    whole: dict[str, dict] = {}
    own = whole_bones if whole_bones is not None else skull_bones()
    for n, mesh in (own.items() if own is not None else
                    ((n, (np.array(b["verts"], float), np.array(b["tris"], int), np.array(b["ao"], float))) for n, b in ex2["bones"].items())):
        base, side = SB.split_pair(n)
        whole.setdefault(base, {})[side or "M"] = mesh
    cut_of = {it["id"]: it for it in items}
    summary = {}
    for aid, ap in aps.items():
        ids = []
        by_base: dict[str, dict] = {}
        for n, b in ap["bones"].items():
            base, side = SB.split_pair(n)
            by_base.setdefault(base, {})[side or "M"] = (np.array(b["verts"], float), np.array(b["tris"], int), np.array(b["ao"], float))
        for base, cut_sides in sorted(by_base.items()):
            sides = dict(whole[base])
            sides.update(cut_sides)
            nodes, cent = bone_nodes(sides)
            sid = f"sb_appr_{aid}__{SB.slug(base)[3:]}"
            write_glb(build / f"{sid}.glb", nodes, {"id": sid})
            src = cut_of[SB.slug(base)]
            items.append({**{k: src[k] for k in ("aliases", "colour", "dataset", "source", "licence", "citation", "citationUrls")},
                          "id": sid, "name": base, "type": "bone", "file": f"assets/{kind}/{sid}.glb", "bytes": 0, "refIds": [],
                          "category": "bone", "approach": aid, "replaces": SB.slug(base),
                          "derivation": (f"{owner} {base.lower()} with the bone of the {ap['name'].lower()} removed "
                                         "(pipeline/skullbase_v3_approach.py)." if any(SB.split_pair(c)[0] == base for c in ap.get("cutBones", ap["bones"])) else
                                         f"{owner} {base.lower()}, which the {ap['name'].lower()} does not cut, remeshed within a few "
                                         "millimetres of the cut so that it meets the cut bone on one surface (pipeline/skullbase_v3_approach.py).")
                                        + (brow_note(base) if kind == KIND else ""),       # (v1's skull is another)
                          "centroid": {"L": cent.get("L", cent.get("R")), "R": cent.get("R", cent.get("L"))}})
            ids.append(sid)
        v, t = np.array(ap["removed"]["verts"], float), np.array(ap["removed"]["tris"], int)
        t = orient_outward(v, t)
        sid = f"sb_appr_{aid}__removed"
        write_glb(build / f"{sid}.glb", [{"name": "R", "positions": v, "normals": SB.normals(v, t), "indices": t, "mode": TRIANGLES}], {"id": sid})
        c = v.mean(0).round(2).tolist()
        items.append({"id": sid, "name": "Bone removed", "aliases": [], "type": "soft", "file": f"assets/{kind}/{sid}.glb", "bytes": 0,
                      "colour": colour("sbRemoved"), "dataset": "rule", "source": "Cut out of this model's bone by rule" if kind == KIND else f"Cut out of {owner} bone by rule",
                      "licence": licence, "citation": [], "citationUrls": [], "refIds": [], "category": "removed",
                      "approach": aid, "layer": "nuclei",
                      "derivation": f"The bone the {ap['name'].lower()} removes: {ap['removedMl']} ml. {ap['how']}", "centroid": {"L": c, "R": c}})
        cut_ids = [f"sb_appr_{aid}__{SB.slug(b)[3:]}" for b in sorted({SB.split_pair(c)[0] for c in ap.get("cutBones", ap["bones"])})]
        summary[aid] = {"name": ap["name"], "side": ap["side"], "how": ap["how"], "removedMl": ap["removedMl"], "bones": ids, "cutBones": cut_ids,
                        "removed": sid, "burrHoles": ap["burrHoles"],
                        **{k: ap[k] for k in ("burrHolesPlaced", "burrHolesMovedMm", "burrHolesOrbitMm", "measured", "corners") if k in ap}}
        if ap.get("clinoid"):   # the anterior clinoid process, as a piece of its own: bone until the view's clinoidectomy takes it
            cv, ct = np.array(ap["clinoid"]["verts"], float), np.array(ap["clinoid"]["tris"], int)
            ct = orient_outward(cv, ct)
            cid = f"sb_appr_{aid}__clinoid"
            write_glb(build / f"{cid}.glb", [{"name": "R", "positions": cv, "normals": SB.normals(cv, ct), "indices": ct, "mode": TRIANGLES}], {"id": cid})
            cc = cv.mean(0).round(2).tolist()
            sph = cut_of[SB.slug("Sphenoid bone")]
            items.append({**{k: sph[k] for k in ("colour", "dataset", "source", "licence", "citation", "citationUrls")},
                          "id": cid, "name": "Anterior clinoid process", "aliases": [], "type": "bone", "file": f"assets/{kind}/{cid}.glb",
                          "bytes": 0, "refIds": [], "category": "bone", "approach": aid, "clinoid": True,
                          "derivation": (f"{owner} sphenoid bone's anterior clinoid process, as a piece of its own in the {ap['name'].lower()}'s "
                                         f"view: bone until the view's anterior clinoidectomy (a switch) takes it, {ap['clinoid']['ml']} ml. "
                                         "The rest of the ridge between the anterior and middle fossae from where the view's drilling stops to "
                                         "the process's tip, and the bone round the tip, drawn by rule (pipeline/skullbase_v3_approach.py)."),
                          "centroid": {"L": cc, "R": cc}})
            summary[aid].update({"clinoid": cid, "clinoidMl": ap["clinoid"]["ml"]})
        if ap.get("ridge"):     # the drilled sphenoid ridge, as a piece of its own: bone removed until the view's switch puts it back
            rv, rt = np.array(ap["ridge"]["verts"], float), np.array(ap["ridge"]["tris"], int)
            rt = orient_outward(rv, rt)
            rid = f"sb_appr_{aid}__ridge"
            write_glb(build / f"{rid}.glb", [{"name": "R", "positions": rv, "normals": SB.normals(rv, rt), "indices": rt, "mode": TRIANGLES}], {"id": rid})
            rc = rv.mean(0).round(2).tolist()
            sph = cut_of[SB.slug("Sphenoid bone")]
            items.append({**{k: sph[k] for k in ("colour", "dataset", "source", "licence", "citation", "citationUrls")},
                          "id": rid, "name": "Sphenoid ridge and temporal squama (drilled)" if kind == KIND else "Sphenoid ridge (drilled)", "aliases": [], "type": "bone", "file": f"assets/{kind}/{rid}.glb",
                          "bytes": 0, "refIds": [], "category": "bone", "approach": aid, "ridge": True,
                          "derivation": (f"The bone the {ap['name'].lower()}'s drilling of the lateral sphenoid ridge takes, as a piece of its own "
                                         f"({ap['ridge']['ml']} ml): drawn as the bone removed, or as bone with the view's switch for the ridge off. "
                                         "The ridge between the anterior and middle fossae and the bone round the line from the pterion "
                                         "towards the anterior clinoid process, to two-thirds of the way, and the opening's edge where the "
                                         "ridge starts, "
                                         # (v3's drilling takes the side wall too: skullbase_v3_approach.py, squama_to_floor())
                                         + ("and the side wall below the opening down to the middle fossa floor, " if kind == KIND else "")
                                         # (v3's orbitozygomatic takes the thin bone its cut leaves beside them with the ridge: the
                                         # owner's wording, December 2026)
                                         + ("with the thin bone the cut leaves beside them, " if kind == KIND and aid == "orbitozygomatic" else "")
                                         + "drawn by rule (pipeline/skullbase_v3_approach.py)."),
                          "centroid": {"L": rc, "R": rc}})
            summary[aid].update({"ridge": rid, "ridgeMl": ap["ridge"]["ml"]})
        if ap.get("guide"):     # an outline drawn on the bone (the Kawase rhomboid)
            gid = f"sb_appr_{aid}__guide"
            gv, gn, gt = SB.tube(np.c_[np.array(ap["guide"]["points"]), np.full(len(ap["guide"]["points"]), 0.35)])
            write_glb(build / f"{gid}.glb", [{"name": "R", "positions": gv, "normals": gn, "indices": gt, "mode": TRIANGLES}], {"id": gid})
            gc = gv.mean(0).round(2).tolist()
            items.append({"id": gid, "name": ap["guide"]["name"], "aliases": [], "type": "soft", "file": f"assets/{kind}/{gid}.glb", "bytes": 0,
                          "colour": colour("sbGuide"), "dataset": "rule", "source": "Drawn by rule",
                          "licence": "GPL-3.0 (the project's own drawing, on " + ("the Z-Anatomy model)" if kind == "skullbase" else "the TopBrain CT)"),
                          "citation": [], "citationUrls": [], "refIds": [], "category": "guide", "approach": aid, "schematic": True, "centroid": {"L": gc, "R": gc},
                          "derivation": ("The rhomboid drawn on the middle fossa floor between its four landmarks on this model (Signoretti 2025): the "
                                         "petrous apex, where the greater petrosal nerve meets V3 seen from above, the geniculate ganglion and the "
                                         "arcuate eminence (the bone over the superior semicircular canal).")})
            summary[aid]["guides"] = [gid]
        if aid == "kawase":
            lift_temporal_lobe(items, ap, build, kind)
        if aid == "subtemporal":    # its slider's shape, on a copy of the temporal lobe drawn in that view; what the shape measures
            lift = temporal_lobe_shape(items, ap, build, kind)
            if lift:
                summary[aid]["measured"] = {**summary[aid].get("measured", {}), **lift}
    (GEN / f"{prefix}-approaches.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False))


def finalize() -> int:
    """After compress.mjs: file sizes, stale files, the manifest next to the assets, and checks."""
    p = GEN / f"{PREFIX}-manifest.json"
    m = json.loads(p.read_text())
    own = {Path(it["file"]).name for it in m["structures"] if it["file"].startswith(f"assets/{KIND}/")}
    # (and the files other sections' manifests take from this one, as the ventricles section does)
    for q in GEN.glob("*manifest*.json"):
        if q.name == p.name:
            continue
        for it in json.loads(q.read_text()).get("structures", []):
            if str(it.get("file", "")).startswith(f"assets/{KIND}/"):
                own.add(Path(it["file"]).name)
    for f in (PUBLIC / KIND).glob("*.glb"):
        if f.name not in own:
            f.unlink()
    for it in m["structures"]:
        it["bytes"] = (REPO / "public" / it["file"]).stat().st_size
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    shutil.copy(p, PUBLIC / f"{PREFIX}-manifest.json")
    return validate()


def depth_in_mesh(Q: np.ndarray, P: np.ndarray, T: np.ndarray, reach: float = 3.0) -> np.ndarray:
    """How deep each point lies inside the closed mesh (mm; 0 outside it): inside by points_inside, its depth the
    distance to the nearest of the mesh's triangles within `reach` (reach where none is that near)."""
    out = np.zeros(len(Q))
    ins = points_inside(Q, P, T)
    if not ins.any():
        return out
    from scipy.spatial import cKDTree
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    tree = cKDTree((A + B + C) / 3)
    for i in np.nonzero(ins)[0]:
        j = tree.query_ball_point(Q[i], reach)
        if not j:
            out[i] = reach
            continue
        out[i] = float(point_triangle_distance(Q[i], A[j], B[j], C[j]).min())
    return out


def point_triangle_distance(p: np.ndarray, A: np.ndarray, B: np.ndarray, C: np.ndarray) -> np.ndarray:
    """The distance from the point p to each triangle (A, B, C): to its plane where p's foot lies inside it, else to its
    nearest edge."""
    ab, ac = B - A, C - A
    n = np.cross(ab, ac)
    nn = np.linalg.norm(n, axis=1, keepdims=True)
    n = n / np.where(nn == 0, 1, nn)
    h = ((p - A) * n).sum(1)
    foot = p - h[:, None] * n
    # the foot inside the triangle: its barycentric weights all non-negative
    v0, v1, v2 = ab, ac, foot - A
    d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1)
    d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1)
    den = d00 * d11 - d01 * d01
    den = np.where(den == 0, 1e-12, den)
    v = (d11 * d20 - d01 * d21) / den
    w = (d00 * d21 - d01 * d20) / den
    inside = (v >= 0) & (w >= 0) & (v + w <= 1)
    edge = np.full(len(A), np.inf)
    for X, Y in ((A, B), (B, C), (C, A)):
        e = Y - X
        t = np.clip(((p - X) * e).sum(1) / np.maximum((e * e).sum(1), 1e-12), 0, 1)
        edge = np.minimum(edge, np.linalg.norm(p - (X + e * t[:, None]), axis=1))
    return np.where(inside, np.abs(h), edge)


def points_inside(Q: np.ndarray, P: np.ndarray, T: np.ndarray) -> np.ndarray:
    """Which of the points Q lie inside the closed mesh (vertices P, triangles T): the parity of a ray's crossings (the
    ray a little off the x axis, so that it does not run along the grid's edges)."""
    d = np.array([1.0, 0.0137, 0.0071])
    d /= np.linalg.norm(d)
    a, e1, e2 = P[T[:, 0]], P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]
    h = np.cross(d, e2)
    det = (e1 * h).sum(1)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
    lo, hi = P.min(0), P.max(0)
    out = np.zeros(len(Q), bool)
    for i, q in enumerate(Q):
        if (q < lo).any() or (q > hi).any():
            continue
        s = q - a
        u = (s * h).sum(1) * inv
        qq = np.cross(s, e1)
        v, t = (qq @ d) * inv, (e2 * qq).sum(1) * inv
        out[i] = int((ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-9)).sum()) % 2 == 1
    return out


def validate() -> int:
    m = json.loads((GEN / f"{PREFIX}-manifest.json").read_text())
    fit = json.loads((GEN / f"{PREFIX}-fit.json").read_text())
    lms = json.loads((GEN / f"{PREFIX}-landmarks.json").read_text())
    fails, n = [], 0

    def check(ok, msg):
        nonlocal n
        n += 1
        if not ok:
            fails.append(msg)
    for s, f in fit["fit"].items():
        check(f["correlation"] >= MIN_CORRELATION, f"{s}: correlation {f['correlation']}")
        check(SCALE_RANGE[0] < f["scale"] < SCALE_RANGE[1], f"{s}: scale {f['scale']}")
        check(f["mirrored"] == (s == "L"), f"{s}: mirrored {f['mirrored']} (specimen {SPECIMEN} is a right ear)")
        hu = f["checksHU"]
        check(hu.get(IAM, 999) < 250, f"{s}: canal contents at {hu.get(IAM)} HU (the canal's fluid)")
        check(150 < hu.get("Internal carotid artery (petrous part)", 0) < 600, f"{s}: carotid at {hu.get('Internal carotid artery (petrous part)')} HU (the enhanced lumen)")
    for s, seg in fit["facialSegmentsMm"].items():
        check(2 <= seg["labyrinthine"] <= 8, f"{s}: labyrinthine segment {seg['labyrinthine']} mm")
        check(6 <= seg["tympanic"] <= 16, f"{s}: tympanic segment {seg['tympanic']} mm")
    # the vessels joined where they meet (skullbase_v3_junctions.py)
    # (the parts of the fitted brain pushed aside by a tumour, for its view only, are not checked as the parts)
    base = [it for it in m["structures"] if not it.get("pushedFrom")]
    import skullbase_v3_junctions as JUNC
    for ok, msg in JUNC.gaps(base):
        check(ok, msg)
    import skullbase_v3_clearance as CLEAR
    for ok, msg in CLEAR.check(base):
        check(ok, msg)
    # the routed nerves cut at the brainstem's surface (skullbase_v3_roots.py)
    import skullbase_v3_roots as ROOTS
    for ok, msg in ROOTS.check(base):
        check(ok, msg)
    import skullbase_v3_tumours as TM
    for ok, msg in TM.check(m["structures"]):
        check(ok, msg)
    # the herniation views' copies and guide (skullbase_v3_herniation.py)
    import skullbase_v3_herniation as HN
    for ok, msg in HN.check(m["structures"]):
        check(ok, msg)
    # the cisterns taken from the CT (skullbase_v3_cisterns.py)
    import skullbase_v3_cisterns as CS
    for ok, msg in CS.check(m["structures"]):
        check(ok, msg)
    aps = json.loads((GEN / f"{PREFIX}-approaches.json").read_text())
    for it in m["structures"]:
        check((REPO / "public" / it["file"]).exists(), f"missing {it['file']}")
        if it["file"].startswith(f"assets/{KIND}/"):
            c = it["centroid"]
            if it.get("category") == "removed" and aps[it["approach"]]["side"] == "M":     # a midline craniotomy
                check(abs(c["R"][0]) < 5, f"{it['id']}: not on the midline {c}")
            elif it.get("category") == "removed" or it.get("clinoid") or it.get("ridge"):     # one side only: the craniotomy is on the right
                check(c["R"][0] > 0, f"{it['id']}: not on the right {c}")
            elif it.get("category") in ("tumour", "guide"):     # drawn on the right, or across the midline
                check(c["R"][0] > -5, f"{it['id']}: not on the right {c}")
            elif it.get("tumourView") or it["name"] in MIDLINE_PAIRS:
                # a piece pushed by a tumour may cross the midline, and a pair that lies together on the midline lies where
                # the brainstem's, or the skull's, is there (MIDLINE_PAIRS): each stays on its own side of its other half
                check(c["L"][0] < c["R"][0], f"{it['id']}: sides {c}")
                check(it.get("tumourView") or abs(c["R"][0] + c["L"][0]) / 2 < 5, f"{it['id']}: off the midline {c}")
            else:
                check(c["L"][0] < 0 < c["R"][0], f"{it['id']}: sides {c}")
    for aid in ("pterional", "orbitozygomatic"):    # the anterior clinoidectomy's piece: there, and the size of a clinoid process
        a_ = aps.get(aid, {})
        check(a_.get("clinoid") is not None and 0.05 <= a_.get("clinoidMl", 0) <= 2.0, f"{aid}: the clinoid process's piece {a_.get('clinoidMl')} ml")
        check(a_.get("ridge") is not None and 0.2 <= a_.get("ridgeMl", 0) <= 6.0, f"{aid}: the drilled ridge's piece {a_.get('ridgeMl')} ml")
    # the burr holes on their flaps (the owner's check, December 2026): every burr hole of every approach lies within
    # HOLE_REACH_MM of the bone it removes as drawn (the removed piece's nearest surface; 0 inside it). The lateral
    # supraorbital is left out by name: its one hole, placed by hand with its outline, lies 10.46 mm from its piece
    # (December 2026), and its outline is the owner's separate job (D6). (The dissection module's craniotomy steps are
    # checked the same way by tests/unit/burr-holes.test.ts.)
    from skullbase_v3_approach import HOLE_REACH_MM
    from glb import read_glb_full
    for aid, a_ in aps.items():
        if aid == "lso" or not a_.get("burrHoles"):
            continue
        rem = read_glb_full(BUILD / f"{a_['removed']}.glb")
        rem = rem.get("R") or next(iter(rem.values()))
        P, T = np.asarray(rem["positions"], float), np.asarray(rem["indices"]).reshape(-1, 3)
        for k, h in enumerate(a_["burrHoles"]):
            h = np.asarray(h, float)
            d = 0.0 if points_inside(h[None], P, T)[0] else float(point_triangle_distance(h, P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]).min())
            check(d <= HOLE_REACH_MM, f"{aid}: burr hole {k + 1} {h.tolist()} lies {d:.2f} mm from the bone removed (more than {HOLE_REACH_MM:g})")
    # every burr hole's disc keeps HOLE_ORBIT_MM off the real orbit (the owner's choice, December 2026): how near the
    # orbit's soft tissue on the raw CT comes to the bone a hole of HOLE_DISC_MM drills, through the bone's full depth, as
    # skullbase_v3_approach.py measured it (hole_disc_orbit_mm: the pterional's holes are moved by rule until it holds;
    # the others' are measured), for every approach with burr holes and the dissection module's craniotomy steps, both
    # sides; a hole with no measure fails. (A known limit: this reads the distances the build stored, burrHolesOrbitMm;
    # it does not recompute them from the CT, so it checks the records, not the rule)
    from skullbase_v3_approach import HOLE_DISC_MM, HOLE_ORBIT_MM
    dx = json.loads((GEN / "dissection-manifest.json").read_text())
    holes = [(aid, a_["burrHoles"], a_.get("burrHolesOrbitMm")) for aid, a_ in aps.items() if a_.get("burrHoles")]
    holes += [(f"dissection {aid} {sd} {st['id']}", st["burrHoles"], st.get("burrHolesOrbitMm"))
              for aid, sides in dx["approaches"].items() for sd, rec in sides.items() for st in rec["stages"] if st.get("burrHoles")]
    for name, hs, om in holes:
        check(om is not None and len(om) == len(hs), f"{name}: no orbit distance for its burr holes")
        for k, (h, d) in enumerate(zip(hs, om or [])):
            check(d >= HOLE_ORBIT_MM, f"{name}: burr hole {k + 1} {h}: the real orbit {d} mm from the bone its {HOLE_DISC_MM:g} mm "
                                      f"disc drills (less than {HOLE_ORBIT_MM:g})")
    # the orbitozygomatic takes the thin bone left beside its cut (skullbase_v3_approach.py, thin_by_cut; the owner's
    # choice, December 2026): none of the bone it leaves beside the cut is thin by that rule (the cranial floor and the
    # clinoid process's own piece apart)
    oz = aps.get("orbitozygomatic", {}).get("measured", {})
    check(oz.get("thinLeftMl") == 0, f"orbitozygomatic: {oz.get('thinLeftMl')} ml of thin bone left beside the cut")
    # the orbitozygomatic's smoothed edge reads its pieces' regions whole (skullbase_v3_approach.py, soft_edge()): no
    # group of the bone the cut takes is left half taken and drawn inside them (half_taken(): the largest such group, in
    # voxels). A check's bound, not anatomy: before the rule (December 2026) the largest group was 484 voxels (the comb
    # of strips at the orbital roof's cut edge), after it 5; the bound fails the first by far and leaves room for noise.
    HALF_TAKEN_MAX_VOX = 20
    check(oz.get("halfTakenInSolidVox") is not None and oz["halfTakenInSolidVox"] <= HALF_TAKEN_MAX_VOX,
          f"orbitozygomatic: a group of {oz.get('halfTakenInSolidVox')} voxels of bone half taken inside its pieces (more than {HALF_TAKEN_MAX_VOX})")
    # the skull drawn is the one fitted without the block that the scan's defacing blanked out (skullbase_v3_skull.py,
    # open_fit(): the block counts as outside the scan), and its brow is drawn or not as the switch says
    import skullbase_v3_skull as SK
    of = SK.BUILD / f"skull_open_fit_{SK.params_hash()}.npz"
    check(of.exists() and json.loads(str(np.load(of)["report"])) == fit["skull"]["fit"], "the skull drawn is not the one fitted without the blanked block")
    check(fit["skull"]["brow"]["drawn"] == SK.DRAWN_BROW, f"the brow: drawn {fit['skull']['brow']['drawn']}, the switch says {SK.DRAWN_BROW}")
    for nerve, sides in fit["nerves"].items():
        for s, r in sides.items():
            check(r["boneCrossedMm"] <= 2.0, f"{nerve} {s}: crosses {r['boneCrossedMm']} mm of bone")
            # (the accessory nerve is led along the vagus nerve's route at the jugular foramen: measured from that guide)
            check(r.get("maxFromGuideMm", r["maxFromFittedMm"]) <= 8.0, f"{nerve} {s}: {r.get('maxFromGuideMm', r['maxFromFittedMm'])} mm from its fitted course")
    # VII and VIII through the internal acoustic meatus (skullbase_v3_meatal.py): never overlapping (touching allowed),
    # off the bone mask by the model's tolerance, inside the canal's contents where it is open, VII in the anterosuperior
    # quadrant from VIII's division on, no turn sharper than the model allows a nerve, drawn at the sourced calibre; the
    # canal's contents as one label not drawn
    import skullbase_v3_meatal as MEATAL
    check(set(fit.get("meatal", {})) == {"R", "L"}, "the meatal report is missing")
    for s_, r in fit.get("meatal", {}).items():
        for pair, gap in r["surfaceGapMinMm"].items():
            check(gap >= 0, f"meatus {s_}: {pair} overlap by {-gap:.3f} mm")
        for n_, parts in r["bone"].items():
            for part, b in parts.items():
                check(b["innerInBone"] == 0, f"meatus {s_}: {n_} ({part}) more than {MEATAL.BONE_TOL_MM} mm into the bone mask at {b['atMm']} mm")
        check(r["centresOutside"] == 0, f"meatus {s_}: {r['centresOutside']} centres outside the canal's contents")
        check(r["facialAnterosuperiorShare"] == 1.0, f"meatus {s_}: VII in the anterosuperior quadrant in {r['facialAnterosuperiorShare']} of the sections")
        check(max(r["turnMaxDeg"].values()) <= ENTRY_TURN_MAX_DEG, f"meatus {s_}: a turn of {max(r['turnMaxDeg'].values())} deg")
        check(0 < r["splitMm"] < r["endMm"], f"meatus {s_}: divides at {r['splitMm']}, ends at {r['endMm']} mm")
    check(not any(it["name"] == IAM for it in m["structures"]), "the canal's contents as one label are listed")
    # ... and in the drawn canal (skullbase_v3_skull.widen_meatus): no vertex of their meatal parts (from the porus to the
    # drawn end and past it by a millimetre) more than BONE_IN_MM inside the temporal bone as drawn (the mesh itself:
    # inside it by ray parity, how deep by the distance to its triangles; DrawnBone's 0.5 mm grid reads a vertex touching
    # the wall as up to half a voxel deep)
    from glb import read_glb_full
    tb = read_glb_full(BUILD / "sb_temporal_bone.glb")
    for f_ in ("tb_facial_nerve_vii.cleared.glb", "tb_vestibulocochlear_nerve_viii.cleared.glb"):
        for s_, nd in read_glb_full(BUILD / f_).items():
            r = fit["meatal"][s_]
            P = np.asarray(nd["positions"], float)
            sq = (P - np.array(r["porus"])) @ np.array(r["axis"])
            P = P[(sq >= 0) & (sq <= r["endMm"] + 1.0)]     # (the specimen's facial nerve begins 3.7-4.9 mm further on)
            d = depth_in_mesh(P, np.asarray(tb[s_]["positions"], float), np.asarray(tb[s_]["indices"]).reshape(-1, 3))
            check(int((d > CLEAR.BONE_IN_MM).sum()) == 0, f"{f_} {s_}: {int((d > CLEAR.BONE_IN_MM).sum())} of {len(P)} meatal vertices more than {CLEAR.BONE_IN_MM} mm in the drawn temporal bone (up to {d.max():.2f})")
    from skullbase_v3_roots import tube_part
    from glb import read_glb_full
    for f_, want in (("tb_facial_nerve_vii.glb", MEATAL.R_VII), ("tb_vestibulocochlear_nerve_viii.glb", MEATAL.R_VIII)):
        if (BUILD / f_).exists():
            for s_, nd in read_glb_full(BUILD / f_).items():
                tp = tube_part(np.asarray(nd["positions"], float))
                check(tp is not None and abs(float(np.median(tp[2])) - want) < 0.01, f"{f_} {s_}: tube radius {None if tp is None else round(float(np.median(tp[2])), 3)}, not {want:.3f}")
    ck = fit["nerveChecks"]
    systems = {"Middle meningeal artery": "Middle meningeal artery", "Proximal lateral striate branches": "Middle cerebral artery",
               "Medial pontine branches of basilar artery": "Basilar artery", "Anterior spinal artery": "Vertebral artery",
               "Anterior ethmoidal artery": "Ethmoidal arteries"}
    for it in m["structures"]:
        if it["name"] in systems:
            check(it.get("system") == systems[it["name"]], f"{it['name']}: listed under {it.get('system')}")
    for s in ("R", "L"):
        check(ck["mandibularNerveToOvaleHoleMm"][s] is not None and ck["mandibularNerveToOvaleHoleMm"][s] <= 2.5,
              f"{s}: foramen ovale {ck['mandibularNerveToOvaleHoleMm'][s]} mm from the floor's hole")
        check(ck["opticNerveToSegmentationMm"][s] <= 2.0, f"{s}: optic nerve {ck['opticNerveToSegmentationMm'][s]} mm from TotalSegmentator's")
        check(all(v <= 7.0 for v in ck["jugularNervesToBulbMm"][s].values()), f"{s}: jugular foramen nerves {ck['jugularNervesToBulbMm'][s]}")
    for s, r in fit["carotids"].items():
        check(r["inLumenShare"] >= 0.9, f"{s}: carotid trace {r['inLumenShare']} in the lumen")
        check(r["medianFromSpecimenMm"] <= 3.5, f"{s}: carotid trace {r['medianFromSpecimenMm']} mm from the specimen's")
        check(1.5 <= r["medianRadiusMm"] <= 4, f"{s}: carotid radius {r['medianRadiusMm']}")
    import skullbase_v3_petrosal as PET
    check("petrosal" in fit, "the petrosal sinuses' report is missing")
    for ok, msg in (PET.check(fit["petrosal"]) if "petrosal" in fit else []):
        check(ok, msg)
    for name, sides in fit.get("fittedCourses", {}).items():
        for s, k in sides.items():
            # (no course folds back on itself; the PICA's many small branches may keep a few tight bends)
            if name.startswith("Posterior inferior"):
                check(k["cornersOver70"] <= PICA_CORNERS_MAX, f"{name} {s}: {k['cornersOver70']} corners over 70 deg")
            else:
                check(k["sharpestDeg"] <= COURSE_TURN_MAX_DEG, f"{name} {s}: a turn of {k['sharpestDeg']} deg")
    for s, r in fit["sinuses"].items():
        check(r["inLumenShare"] >= 0.8, f"{s}: sinus trace {r['inLumenShare']} in the lumen")
        check(r["boneCrossedMm"] <= 1.0, f"{s}: sinus trace crosses {r['boneCrossedMm']} mm of bone")
        check(1.5 <= r["medianRadiusMm"] <= 6, f"{s}: sinus radius {r['medianRadiusMm']}")
    names = {lm["name"] for lm in lms}
    for need in ("Geniculate ganglion", "Fundus of internal acoustic meatus", "Second genu of facial nerve", "Oval window", OVER_SSC,
                 "Optic canal", "Superior orbital fissure", "Foramen rotundum", "Foramen ovale", "Foramen spinosum", "Hypoglossal canal",
                 "Jugular foramen", "Foramen magnum", "Foramen lacerum", "Internal acoustic meatus", "External opening of carotid canal"):
        check(need in names, f"landmark {need} missing")
    # the surgical view: the craniotomy's cut bones stand in for whole ones; the brain fitted, cleared and opened
    ids = {it["id"]: it for it in m["structures"]}
    check({"pterional", "lso", "interhemispheric", "suboccipital", "retrosigmoid"} <= set(aps), f"craniotomies: {sorted(aps)}")
    least = {"suboccipital": 2, "retrosigmoid": 1}       # the squama is thin below the inion; the retrosigmoid is a keyhole
    for aid, ap in aps.items():
        check(least.get(aid, 4) <= ap["removedMl"] <= 30, f"{aid}: removes {ap['removedMl']} ml")
        check(ap["removed"] in ids and all(b in ids for b in ap["bones"]), f"{aid}: structures missing")
        for b in ap["bones"]:
            check(ids.get(ids[b].get("replaces", ""), {}).get("type") == "bone", f"{aid}: {b} replaces no bone")
    brain = [it for it in base if it.get("category") == "brain"]
    check(len(brain) == 7 and all(it.get("morph") for it in brain), f"{len(brain)} brain pieces, all with the surgical shapes as morph targets")
    check(any(it["name"] == "Falx cerebri" for it in m["structures"]), "the falx is missing")
    check(all(it.get("morph") for it in m["structures"] if it["name"] in ("Middle cerebral artery (M2 segment)", "Middle cerebral artery (M3 segment)")),
          "M2 and M3 carry the opening")
    pica = [it for it in m["structures"] if it["name"].startswith("Posterior inferior cerebellar artery") and not it.get("tumourView")
            and not it.get("herniationView")]
    check(len(pica) == 2 and all(it.get("morph") for it in pica), "the PICA and its carried-on course move with the cerebellum")
    # a centroid is where an item's label stands: no further from the mesh it ships than a quarter of the mesh's extent
    # (3 mm for a small one). A curved vessel's lies off it by a few millimetres; one carried over from another file's
    # mesh lies further (the PICA's origin had the whole labelled artery's, 9 mm from it).
    from glb import read_glb_full
    for it in base:
        f = BUILD / Path(it["file"]).name
        if not it.get("centroid") or not it["file"].startswith(f"assets/{KIND}/") or not f.exists():
            continue
        for s_, nd in read_glb_full(f).items():
            P = np.asarray(nd["positions"], float).reshape(-1, 3)
            off = float(np.linalg.norm(P - np.asarray(it["centroid"][s_], float), axis=1).min())
            check(off <= max(3.0, 0.25 * float(np.linalg.norm(P.max(0) - P.min(0)))), f"{it['id']} {s_}: its centroid lies {off:.1f} mm from its mesh")
    # III, IV and VI come to their entries into the cavernous sinus in one bend (skullbase_v3_cavernous.ENTRY_LEAD_MM):
    # spliced from the route's point nearest the entry they ran past it and hooked back, turning 40 to 155 degrees
    # within a few millimetres (VI at Dorello's canal: 80 and 43 degrees between two steps)
    import skullbase_v3_cavernous as CAV
    cj, cr = BUILD / "cavernous.json", BUILD / "cavernous_routes.npz"
    if cj.exists() and cr.exists():
        splices, routes = json.loads(cj.read_text())["splices"], np.load(cr)
        for s_ in ("L", "R"):
            for nm in CAV.ENTRY_LEAD_MM:
                sp = splices[s_][nm]
                Q = CAV.resample(CAV.splice(routes[f"{nm}|{s_}|P"], sp["i0"], sp["i1"], [np.asarray(q) for q in sp["middle"]], sp.get("step")), 0.5)
                d = np.diff(Q, axis=0)
                d /= np.linalg.norm(d, axis=1, keepdims=True)
                turn = float(np.degrees(np.arccos(np.clip((d[:-1] * d[1:]).sum(1), -1, 1))).max())
                check(turn <= ENTRY_TURN_MAX_DEG, f"{nm} {s_}: a turn of {turn:.0f} deg between points 0.5 mm apart")
        # ... and none of the nerves re-routed there runs through the carotid as drawn (the abducens nerve's centre line
        # lay 3 mm inside its traced part: the straight way from Dorello's canal to its place beside the artery)
        import skullbase_build as SB
        by_name = {it["name"]: it for it in base}
        for art in ("Internal carotid artery", "Internal carotid artery (petrous and lacerum parts)"):
            mesh = read_glb_full(REPO / "pipeline" / "data" / "build" / by_name[art]["file"].replace("assets/", ""))
            for nm in splices["R"]:
                lines = CAV.centre_lines(BUILD / f"{SB.slug(nm).replace('sb_', 'tb_', 1)}.glb")
                for s_ in ("L", "R"):
                    P, T = np.asarray(mesh[s_]["positions"], float).reshape(-1, 3), np.asarray(mesh[s_]["indices"]).reshape(-1, 3)
                    inside = points_inside(CAV.resample(lines[s_][0], 0.25), P, T)
                    check(not inside.any(), f"{nm} {s_}: {0.25 * inside.sum():.1f} mm of its centre line inside the {art.lower()}")
        # ... nor the nerves of the jugular foramen through the veins there (skullbase_v3_base.jugular_lumen: routed
        # without them, 7 to 21 % of IX's and XI's tubes lay in the sigmoid sinus and 11 % of the left X's in the
        # inferior petrosal sinus)
        import skullbase_v3_base as BASE
        for vein in ("Sigmoid sinus", "Inferior petrosal sinus", "Internal jugular vein"):
            mesh = read_glb_full(REPO / "pipeline" / "data" / "build" / by_name[vein]["file"].replace("assets/", ""))
            for nm in BASE.JUGULAR_NERVES:
                lines = CAV.centre_lines(BUILD / f"{SB.slug(nm).replace('sb_', 'tb_', 1)}.glb")
                for s_ in ("L", "R"):
                    P, T = np.asarray(mesh[s_]["positions"], float).reshape(-1, 3), np.asarray(mesh[s_]["indices"]).reshape(-1, 3)
                    inside = points_inside(CAV.resample(lines[s_][0], 0.25), P, T)
                    check(not inside.any(), f"{nm} {s_}: {0.25 * inside.sum():.1f} mm of its centre line inside the {vein.lower()}")
    # the optic chiasm and tracts lie at the height this CT shows the chiasm, under the anterior cerebral arteries: no
    # point of their surfaces inside an artery as drawn (fitted from Z-Anatomy, 14 % of the chiasm's surface lay in the
    # A1 segments), nor inside the pituitary stalk, which passes behind and under the chiasm
    import skullbase_v3_chiasm as CH
    if CH.CH_ITEMS.exists():
        placed = json.loads(CH.CH_ITEMS.read_text())["measured"].get("placed")
        check(placed is not None and placed["ct"]["columns"] >= CH.CT_MIN_COLUMNS and placed["loweredMm"] <= CH.ARTERY_LOWER_MM[1],
              f"the chiasm's height was not read from the CT: {placed}")
        arteries = CH.artery_meshes(m)
        stalk = [nd for nd in read_glb_full(BUILD / "tb_pituitary_stalk.glb").values()]
        off_, vs_, ts_ = 0, [], []
        for nd in stalk:
            v_ = np.asarray(nd["positions"], float).reshape(-1, 3)
            vs_.append(v_); ts_.append(np.asarray(nd["indices"]).reshape(-1, 3) + off_); off_ += len(v_)
        for f_, nm in (("tb_optic_chiasm.glb", "Optic chiasm"), ("tb_optic_tract.glb", "Optic tract")):
            V_ = np.vstack([np.asarray(nd["positions"], float).reshape(-1, 3) for nd in read_glb_full(BUILD / f_).values()])
            hit = CH.near_arteries(V_, arteries, 0.0)
            check(not hit, f"{nm}: its surface inside {hit}")
            check(not points_inside(V_, np.vstack(vs_), np.vstack(ts_)).any(), f"{nm}: its surface inside the pituitary stalk")
        if placed is not None:
            ch_z = np.vstack([np.asarray(nd["positions"], float).reshape(-1, 3) for nd in read_glb_full(BUILD / "tb_optic_chiasm.glb").values()])[:, 2]
            check(abs((ch_z.min() + ch_z.max()) / 2 - placed["z"]) < 0.1, f"the chiasm's middle at {(ch_z.min() + ch_z.max()) / 2:.2f} mm, placed at {placed['z']}")
    sv = [it for it in m["structures"] if it.get("category") == "vein" and it.get("morph")]
    check(len(sv) == 5 and all(it.get("schematic") for it in sv), f"{len(sv)} veins drawn on the brain (the Sylvian veins, "
          "Trolard's and Labbé's), with the surgical shapes")
    # the anastomotic veins reach their sinuses: Trolard's the superior sagittal sinus, Labbé's the transverse sinus
    vrep = (fit.get("brain") or {}).get("veins", {}).get("lengthMm", {})
    for s_ in ("R", "L"):
        r_ = vrep.get(s_, {})
        check("trolard" in r_ and "labbe" in r_, f"{s_}: the veins of Trolard and Labbé drawn")
        if "labbeFromPoleMm" in r_:
            check(80 <= r_["labbeFromPoleMm"] <= 115, f"{s_}: Labbé joins {r_['labbeFromPoleMm']} mm over the cortex from the temporal pole")
    # the cerebrum and the cerebellum either side of the tentorium (skullbase_v3_tentorium.py)
    check("tentorium" in fit, "the report on the cerebrum and cerebellum at the tentorium is missing")
    for ok, msg in (TENT.check(fit["tentorium"]) if "tentorium" in fit else []):
        check(ok, msg)
    # its free edge, drawn by rule, against the model as fitted and routed (skullbase_v3_tentorium.edge_report): the
    # midbrain inside the notch, the trigeminal nerve under the sheet into its porus, the posterior cerebral arteries and
    # basal veins over it
    # (the files the manifest ships for them, as the build holds them: a .cleared.glb only while the clearance writes one)
    own = {it["id"]: BUILD / Path(it["file"]).name for it in m["structures"] if it["id"] in ("pf_midbrain", "tb_trigeminal_nerve_v")}
    check(len(own) == 2 and all(p_.exists() for p_ in own.values()), f"the free edge's check: the midbrain's or the trigeminal nerve's file is missing ({own})")
    if len(own) == 2 and all(p_.exists() for p_ in own.values()):
        from glb import read_glb_full
        ct_build = ROOT / "data" / "build" / "skullbase-ct"
        meshes = {sid: {s_: np.asarray(nd["positions"], float) for s_, nd in read_glb_full(path).items()}
                  for sid, path in (*own.items(), *[(m_, ct_build / f"{m_}.glb") for m_ in TENT.ABOVE_MESHES])}
        er = TENT.edge_report(TENT.Tentorium(), meshes)
        # (the midbrain at the edge's height, within OUTLINE_BAND_MM of Young's plane: inside the notch and clear of the edge
        # seen from above; all of it clear of the edge, and none of it through the sheet)
        check(er["midbrain"]["outsideNotch"] == 0 and er["midbrain"]["throughSheet"] == 0, f"the midbrain outside the notch or through the tentorium ({er['midbrain']})")
        check(er["midbrain"]["edgeGapMinMm"] >= TENT.EDGE_GAP_MIN_MM and er["midbrain"]["edge3dMinMm"] >= TENT.EDGE_GAP_MIN_MM,
              f"the midbrain {er['midbrain']['edgeGapMinMm']} mm (seen from above) and {er['midbrain']['edge3dMinMm']} mm from the free edge")
        for s_, r_ in er["trigeminal"].items():
            check(r_["aboveSheet"] == 0, f"{s_}: the trigeminal nerve above the tentorium ({r_})")
            check(r_["crossingFromPorusMm"] is not None and r_["crossingFromPorusMm"] <= TENT.PORUS_HALF_MM,
                  f"{s_}: the trigeminal nerve crosses the petrous ridge {r_['crossingFromPorusMm']} mm from the porus drawn for it")
        for k_, r_ in er["above"].items():
            check(r_["underSheet"] == 0, f"{k_} under the tentorium ({r_})")
    b = fit.get("brain")
    check(b is not None, "the brain's report is missing")
    if b:
        f_ = b["fit"]
        check(f_["tableMedianMm"] <= 1.5, f"brain hull {f_['tableMedianMm']} mm from its place in the cavity")
        check(f_["m2InsulaMedianMmR"] <= 2.0 and f_["m3FissureMedianMmR"] <= 2.0, f"right M2 / M3 {f_['m2InsulaMedianMmR']} / {f_['m3FissureMedianMmR']} mm off the insula / fissure")
        check(f_["m2InCortexShareR"] <= 0.1 and f_["m3InCortexShareR"] <= 0.1, "right M2 / M3 inside the cortex")
        check(f_["minRelativeVolume"] > 0, f"the deformation folds (relative volume {f_['minRelativeVolume']})")
        for s in ("R", "L"):
            check(b["clear"][s]["inBoneWayAfter"] == 0 and b["clear"][s]["inVesselAfter"] == 0, f"{s}: brain still in bone's way or in a vessel")
            check(b["clear"][s]["acrossFalxAfter"] == 0, f"{s}: {b['clear'][s]['acrossFalxAfter']} vertices across the falx")
            # (the tentorium's free edge: no cortex over the notch below the edge's local height, none within
            # skullbase_brain.CLEAR_EDGE_MM, 1 mm, of the drawn edge, and no edge point inside the cortex)
            check(b["clear"][s].get("belowNotchEdgeAfter") == 0 and b["clear"][s].get("freeEdgeGapMmAfter", 0.0) >= 0.95
                  and b["clear"][s].get("edgeInsideAfter") == 0,
                  f"{s}: the cortex against the tentorium's free edge: {b['clear'][s].get('belowNotchEdgeAfter')} vertices in the notch below it, "
                  f"{b['clear'][s].get('freeEdgeGapMmAfter')} mm from it")
        o = b["open"]
        check(min(b["params"]["openFrontalMm"], b["params"]["openTemporalMm"]) - 0.5 <= o["maxMovedMm"] <= max(b["params"]["openFrontalMm"], b["params"]["openTemporalMm"]) + 2,
              f"opening moves the brain up to {o['maxMovedMm']} mm")
        lf = b["lift"]
        check(b["params"]["liftMm"] - 0.5 <= lf["maxMovedMm"] <= b["params"]["liftMm"] + 2, f"the lift moves the brain up to {lf['maxMovedMm']} mm")
        check(lf["orbitalHandles"] > 100 and lf["insulaHandles"] > 100, f"the lift holds {lf['orbitalHandles']} orbital, {lf['insulaHandles']} insular vertices")
        ll = b["lsoLift"]
        check(b["params"]["lsoLiftMm"] - 0.5 <= ll["maxMovedMm"] <= b["params"]["lsoLiftMm"] + 2, f"the LSO lift moves the brain up to {ll['maxMovedMm']} mm")
        check(ll["orbitalHandles"] > 100, f"the LSO lift holds {ll['orbitalHandles']} orbital vertices")
        check(ll["crossedTriangles"] <= b["crossedTriangles"]["R"]["fitted"] + 800,
              f"the LSO lift crosses {ll['crossedTriangles']} triangles (fitted: {b['crossedTriangles']['R']['fitted']})")
        ih = b["interhemispheric"]
        check(b["params"]["interhemisphericMm"] - 0.5 <= ih["maxMovedMm"] <= b["params"]["interhemisphericMm"] + 2,
              f"the interhemispheric retraction moves the brain up to {ih['maxMovedMm']} mm")
        check(ih["fullyMoved"] > 300 and ih["outsideCavityAfter"] == 0, f"the retraction moves {ih['fullyMoved']} vertices fully, "
              f"{ih['outsideCavityAfter']} left outside the cavity")
        check(ih["crossedTriangles"] <= b["crossedTriangles"]["R"]["fitted"] + 20,
              f"the retraction crosses {ih['crossedTriangles']} triangles (fitted: {b['crossedTriangles']['R']['fitted']})")
        check("third" in b["aca"]["a3"] and b["aca"]["thirdA2ToAcomMm"] is not None, f"anterior cerebral arteries {b['aca']}")
        for name, mv in b["vesselsMovedMaxMm"].items():
            check(mv["L"]["open"] == 0 and mv["L"]["lift"] == 0 and mv["L"]["lsoLift"] == 0, f"{name}: the left side moves {mv['L']}")
            check(0.5 < mv["R"]["open"] <= b["params"]["openFrontalMm"] + 1, f"{name}: the opening moves it {mv['R']['open']} mm")
            check(mv["R"]["lift"] <= b["params"]["liftMm"] + 1, f"{name}: the lift moves it {mv['R']['lift']} mm")
            check(mv["R"]["lsoLift"] <= b["params"]["lsoLiftMm"] + 1, f"{name}: the LSO lift moves it {mv['R']['lsoLift']} mm")
    # the telovelar view: the cerebellum, brainstem and fourth ventricle fitted into the posterior fossa, the tonsils drawn apart
    pf = [it for it in base if it.get("category") in ("hindbrain", "ventricle")]
    check(len(pf) == 8 and {it["name"] for it in pf if it.get("morph")} == {"Cerebellar hemisphere", "Tonsil of cerebellum", "Vermis"},
          f"{len(pf)} posterior fossa pieces")
    pr = fit.get("pfossa")
    check(pr is not None, "the posterior fossa's report is missing")
    if pr:
        f_, c_, t_ = pr["fit"], pr["clear"], pr["telovelar"]
        check(f_["tableMedianMm"] <= 1.5 and f_["vesselInsideShare"] <= 0.1 and f_["minRelativeVolume"] > 0,
              f"posterior fossa fit: table {f_['tableMedianMm']} mm, vessels inside {f_['vesselInsideShare']}, volume {f_['minRelativeVolume']}")
        check(c_["inBoneAfter"] == 0 and c_["inVesselAfter"] <= 20, f"posterior fossa clearance {c_}")
        tp_ = pr["params"]
        check(tp_["tvMm"] - 0.5 <= t_["maxMovedMm"] <= tp_["tvMm"] + tp_["tvVermisMm"] + 1.5 and t_["inBoneAfter"] == 0 and t_["inVesselAfter"] == 0,
              f"telovelar shape {t_}")
        check(t_["tonsilToMedullaMm"]["moved"] > t_["tonsilToMedullaMm"]["rest"], f"the tonsils do not part from the medulla {t_}")
        check(tp_["tvVermisMm"] - 0.5 <= t_["vermisLiftMm"] <= tp_["tvVermisMm"] + 1.5 and t_["uvulaToMedullaMm"]["moved"] > t_["uvulaToMedullaMm"]["rest"],
              f"the vermis lift {t_}")
        check(t_["inVentricle"]["moved"] <= t_["inVentricle"]["rest"], f"the lift carries the cerebellum into the fourth ventricle {t_['inVentricle']}")
        r_ = pr["retrosigmoid"]
        check(tp_["rsMm"] / tp_["rsReachMm"] < 1 and r_["maxMovedMm"] <= tp_["rsMm"] + 1.5 and r_["inBoneAfter"] == 0 and r_["inVesselAfter"] == 0,
              f"retrosigmoid shape {r_}")
        # (2 % of the points that lay in the corridors: 1 % until the hindbrain was fitted round the fourth ventricle, when
        # 22 of 1904 stayed, points drawn 11.7 mm from one corridor to the edge of the other)
        check(r_["meatusToCerebellumMm"]["moved"] > r_["meatusToCerebellumMm"]["rest"] + 2 and r_["inCorridor"]["moved"] <= 0.02 * r_["inCorridor"]["rest"],
              f"the retrosigmoid shape does not clear the corridor {r_}")
        fl_ = pr.get("farLateral")
        check(fl_ is not None, "the far lateral shape's report is missing")
        if fl_:
            rise = fl_["tonsilLowestZMm"]["lifted"] - fl_["tonsilLowestZMm"]["rest"]
            check(fl_["maxMovedMm"] <= tp_["flMm"] * float(np.hypot(1, tp_["flMedial"])) + 1.5 and fl_["inBoneAfter"] == 0 and fl_["inVesselAfter"] == 0,
                  f"far lateral shape {fl_}")
            check(0.5 * tp_["flMm"] <= rise <= tp_["flMm"] + 1.5, f"the far lateral shape lifts the right tonsil {rise:.1f} mm, not about {tp_['flMm']} {fl_}")
            g_ = fl_.get("vertebralGapMm")
            check(g_ is None or g_["lifted"] > g_["rest"], f"the far lateral shape brings the cerebellum nearer the vertebral artery {fl_}")
        fb_ = pr.get("farLateralBack")
        check(fb_ is not None, "the far lateral view's second shape's report is missing")
        if fb_:
            back = fb_["tonsilFrontYMm"]["rest"] - fb_["tonsilFrontYMm"]["back"]
            check(fb_["maxMovedMm"] <= tp_["flBackMm"] + 1.5 and fb_["inBoneAfter"] == 0 and fb_["inVesselAfter"] == 0,
                  f"far lateral (back) shape {fb_}")
            check(0.5 * tp_["flBackMm"] <= back <= tp_["flBackMm"] + 1.5, f"the second far lateral shape draws the right tonsil {back:.1f} mm back, not about {tp_['flBackMm']} {fb_}")
            check(fb_["medullaGapMm"]["back"] > fb_["medullaGapMm"]["rest"], f"the second far lateral shape does not draw the cerebellum off the medulla {fb_}")
    aica = ids.get("tb_anterior_inferior_cerebellar_artery")
    check(aica is not None and aica.get("fitted"), "the anterior inferior cerebellar artery (fitted) is missing")
    print(f"skull base v3 validation: {n - len(fails)}/{n} checks passed")
    for f in fails:
        print("FAIL", f)
    return 1 if fails else 0


KW_LIFT_MM = 15.0       # the Kawase view: the temporal lobe held up (with its dura, extradurally) this far over the rhomboid ...
KW_LIFT_SPAN_MM = 16.0  # ... the lift falling off with a Gaussian of this width front to back ...
KW_LIFT_FALL_MM = 18.0  # ... and exponentially over this height above the floor (illustrative)


def lift_temporal_lobe(items: list, ap: dict, build: Path | None = None, kind: str = KIND) -> None:
    """The temporal lobe held up off the middle fossa floor for the Kawase view (a copy that stands in for it there): each
    point lifted KW_LIFT_MM times a weight falling off front to back from the rhomboid's middle (KW_LIFT_SPAN_MM), towards
    the midline from 8 to 18 mm off it, and with height above the rhomboid (KW_LIFT_FALL_MM). Its gradient stays below 1,
    so it does not fold. A shape, not a simulation."""
    src = next((it for it in items if it["id"] == "br_temporal_lobe"), None)
    if src is None:
        return
    from glb import read_glb_full
    build = build or BUILD
    nodes = read_glb_full(build / Path(src["file"]).name)
    c = np.array(ap["corners"]).mean(0)
    out, cent = [], dict(src["centroid"])
    moved = 0.0
    for s_, nd in nodes.items():
        V = nd["positions"].copy()
        if s_ == "R":
            w = (np.exp(-((V[:, 1] - c[1]) ** 2) / (2 * KW_LIFT_SPAN_MM ** 2)) * np.clip((V[:, 0] - 8.0) / 10.0, 0, 1)
                 * np.exp(-np.maximum(0.0, V[:, 2] - c[2]) / KW_LIFT_FALL_MM))
            V[:, 2] += KW_LIFT_MM * w
            moved = float((KW_LIFT_MM * w).max())
            cent["R"] = V.mean(0).round(2).tolist()
        out.append({"name": s_, "positions": V, "normals": mesh_normals(V, nd["indices"]), "indices": nd["indices"], "mode": TRIANGLES})
    nid = "br_temporal_lobe__kawase"
    write_glb(build / f"{nid}.glb", out, {"id": nid})
    items.append({**{k: v for k, v in src.items() if k not in ("morph",)}, "id": nid, "file": f"assets/{kind}/{nid}.glb", "bytes": 0,
                  "replaces": src["id"], "pushedFrom": src["file"], "forView": "kawase", "centroid": cent,
                  "derivation": src["derivation"].rstrip() + f" In the Kawase view held up off the middle fossa floor (extradurally, with its dura) "
                  f"by up to {moved:.0f} mm over the petrous apex (skullbase_v3.py: lift_temporal_lobe; illustrative): a shape, not a simulation."})


ST_LIFT_MM = 15.0        # the subtemporal view's slider: at full, the temporal lobe's basal surface is this far up ...
ST_LIFT_SPAN_MM = 16.0   # ... the lift falling off with a Gaussian of this width front to back from the flap's middle ...
ST_LIFT_FALL_MM = 18.0   # ... and exponentially over this height above the middle fossa floor (all three illustrative: the
#                          Kawase view's values). ST_LIFT_MM / ST_LIFT_FALL_MM is below 1: no point overtakes the one above
#                          it, so the lobe cannot fold
ST_LIFT_MEDIAL_MM = (8.0, 18.0)   # none of it nearer the midline than the first, all of it beyond the second (as the Kawase view's)
ST_SHAPE = "subtemporal"  # the shape's name: the morph target the viewer's slider moves (MORPH_PARAMS in src/skullbase/state.ts)


def temporal_lobe_shape(items: list, ap: dict, build: Path | None = None, kind: str = KIND) -> dict | None:
    """The temporal lobe as the subtemporal view draws it: a copy that stands in for it there, at rest as the lobe is, with
    one shape of the brain (ST_SHAPE, a morph target: the view's slider): each point of the right lobe lifted ST_LIFT_MM
    times a weight that falls off front to back from the flap's middle (the zygomatic arch's root; ST_LIFT_SPAN_MM), towards
    the midline (ST_LIFT_MEDIAL_MM) and with height above the middle fossa floor (ST_LIFT_FALL_MM). The Kawase view's
    lift (lift_temporal_lobe) is the same kind of field, fixed; this one is a slider. Nothing else is moved: the arteries
    and nerves at the tentorial edge stay, and the vein of Labbe lies behind the lift's reach. A shape, not a simulation.
    Returns what the card says of it."""
    src = next((it for it in items if it["id"] == "br_temporal_lobe"), None)
    if src is None or "root" not in ap:
        return None
    from glb import read_glb_full
    build = build or BUILD
    nodes = read_glb_full(build / Path(src["file"]).name)
    c = np.array(ap["root"], float)
    out, moved, n_moved = [], 0.0, 0
    for s_, nd in nodes.items():
        V = nd["positions"]
        node = {"name": s_, "positions": V, "normals": mesh_normals(V, nd["indices"]), "indices": nd["indices"], "mode": TRIANGLES}
        if s_ == "R":
            w = (np.exp(-((V[:, 1] - c[1]) ** 2) / (2 * ST_LIFT_SPAN_MM ** 2))
                 * np.clip((V[:, 0] - ST_LIFT_MEDIAL_MM[0]) / (ST_LIFT_MEDIAL_MM[1] - ST_LIFT_MEDIAL_MM[0]), 0, 1)
                 * np.exp(-np.maximum(0.0, V[:, 2] - c[2]) / ST_LIFT_FALL_MM))
            D = np.zeros_like(V)
            D[:, 2] = ST_LIFT_MM * w
            moved, n_moved = float(D[:, 2].max()), int((D[:, 2] > 0.5).sum())
            node["targets"] = [{"name": ST_SHAPE, "positions": D, "normals": mesh_normals(V + D, nd["indices"]) - node["normals"]}]
        out.append(node)
    assert ST_LIFT_MM / ST_LIFT_FALL_MM < 1, "the subtemporal lift would fold the lobe"
    nid = "br_temporal_lobe__subtemporal"
    write_glb(build / f"{nid}.glb", out, {"id": nid})
    items.append({**{k: v for k, v in src.items() if k not in ("morph",)}, "id": nid, "file": f"assets/{kind}/{nid}.glb", "bytes": 0,
                  "replaces": src["id"], "pushedFrom": src["file"], "forView": "subtemporal", "morph": True, "centroid": dict(src["centroid"]),
                  "derivation": src["derivation"].rstrip() + f" In the subtemporal view its slider lifts it off the middle fossa floor by up to "
                  f"{moved:.0f} mm at the flap's middle, less front and back of it, towards the midline and with height above the floor "
                  "(skullbase_v3.py: temporal_lobe_shape; illustrative): a shape, not a simulation."})
    return {"liftMm": ST_LIFT_MM, "liftSpanMm": ST_LIFT_SPAN_MM, "liftFallMm": ST_LIFT_FALL_MM, "liftedMaxMm": round(moved, 1)}


def approaches_only() -> int:
    """The craniotomies' items again from approach.json (after skullbase_v3_approach.py only ...), into the manifest as it
    stands, without running the rest of this step (then compress.mjs and finalize)."""
    p = GEN / f"{PREFIX}-manifest.json"
    m = json.loads(p.read_text())
    items = [it for it in m["structures"] if not it.get("approach") and not it.get("forView")]
    for f in BUILD.glob("sb_appr_*.glb"):
        f.unlink()
    approach_items(items, None)
    for it in items:
        f = REPO / "public" / it["file"]
        if not it.get("bytes") and f.exists():
            it["bytes"] = f.stat().st_size
    m["structures"] = items
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    print("approach items:", sum(1 for it in items if it.get("approach")))
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["finalize"]:
        sys.exit(finalize())
    if sys.argv[1:] == ["approaches"]:
        sys.exit(approaches_only())
    if sys.argv[1:] == ["gspn"]:
        sys.exit(reseat_gspn())
    sys.exit(main())
