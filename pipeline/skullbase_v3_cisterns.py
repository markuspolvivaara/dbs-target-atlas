"""Skull base v3: three basal cisterns taken from this patient's CT (suprasellar, interpeduncular, prepontine).

  systemd-run --user --unit=sbv3-cisterns -p MemoryMax=6G -p MemorySwapMax=0 --wait --collect \
      pipeline/.venv/bin/python -u -I -W ignore pipeline/skullbase_v3_cisterns.py
  (after skullbase_v3_herniation.py, the last of v3's steps; then node pipeline/compress.mjs skullbase-v3 cs_*.glb and
  skullbase_v3.py finalize)

A view-only step: it adds three see-through meshes and changes no other item. The owner's decisions (14 December 2026,
module plan section 4; the cistern test and the third-ventricle floor test of 12 December 2026; the borders chosen
14 December 2026):

  * only three cisterns, and only where this CT shows fluid: suprasellar (chiasmatic), interpeduncular and prepontine.
    The CT angiogram does not show the cerebellopontine, ambient, quadrigeminal, Sylvian cisterns or the cisterna magna
    as fluid (the cistern test), so they are not drawn, and no cistern is drawn by rule between brain and bone;
  * the fluid: the CT blurred by BLUR_MM (a normalised Gaussian that leaves out bone, the labelled vessels and everything
    over BRIGHT_HU, with their rims), under FLUID_HU, inside the cranial cavity and the scan, and outside the bone, the
    model's and the patient's vessels, the model's nerves, its soft parts (the pituitary gland and stalk, the walls of
    the cavernous sinus) and the fitted brain and hindbrain;
  * streak voxels (blurred under STREAK_HU, beam-hardening streaks between the petrous bones: fluid cannot read so low)
    count as fluid only when more than half of their neighbours that could be fluid are fluid (the floor test's rule);
  * the top of the suprasellar cistern is where the fluid ends on this CT; where the fluid runs higher, it is capped
    level at the chiasm's height on this CT (CHIASM_Z, skullbase_v3_chiasm.py). The fluid column above the cap, in front
    of and above the chiasm beside the anterior communicating artery, is left out (its volume is reported). The floor
    test's traced third-ventricle floor was tried as the top and bounded none of the cistern (the fluid ends below it
    everywhere): dropped by the owner on 14 December 2026;
  * a CT does not show the arachnoid membranes that divide the cisterns, so every border between them, and every
    border towards a cistern not drawn, is a rule on the model's landmarks (borders(); each said in one sentence, with a source where an open one could
    be read, on the cards: src/skullbase/cisterns-text.ts CS_BORDERS).

Contents are measured, not listed: a structure runs through a cistern where its centre line (the skeleton of its
voxelised mesh) has at least half of a ring of RING_N points, RING_MM outside its local radius and across its course,
inside that cistern's fluid.

Writes v3's build (cs_*.glb, cisterns_items.json), src/data/generated/sbv3-cisterns.json (the report the front end and
finalize read) and merges the items into sbv3-manifest.json.
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import trimesh
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage import measure
from skimage.morphology import skeletonize

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from glb import TRIANGLES, read_glb_full, write_glb  # noqa: E402

REPO = ROOT.parent
KIND = "skullbase-v3"
PREFIX = "sbv3"
DATA = ROOT / "data" / "build"
BUILD = DATA / KIND
GEN = REPO / "src" / "data" / "generated"
CS_ITEMS = BUILD / "cisterns_items.json"
OUT_JSON = GEN / f"{PREFIX}-cisterns.json"
GRID_CACHE = BUILD / "cisterns_grid.npz"

# ---------------------------------------------------------------- the fluid (the cistern test's main variant b1.0_T20)
STEP = 0.5                          # mm, the grid (the CT is 0.498 x 0.498 x 0.5 mm)
FULL = ((-76, 76), (-112, 56), (-56, 106))      # the whole grid: the cranial cavity and the fitted brain are filled on it
CROP = ((-62, 62), (-92, 40), (-50, 40))        # the blur's crop (as the test's)
WORK = ((-30, 30), (-40, 30), (-35, 35))        # where the cisterns and the structures measured against them lie
BLUR_MM = 1.0
FLUID_HU = 20.0
BRIGHT_HU = 120.0                   # left out of the blur, with bone and the labelled vessels, and a 1 mm rim round them
STREAK_HU = -10.0
MIN_PART_VOX = 27                   # fluid parts smaller than this (3.4 mm3) dropped
SEAL_MM = 7.0                       # the cranial cavity: the bone dilated this far closes the foramina (the test's)
FM_Z = -46.1                        # ... and the cavity shut below this height (the test's; far below the cisterns)
SCAN_EDGE_MM = 2.0                  # fluid only this far inside the scanned volume

# ---------------------------------------------------------------- the suprasellar top
CHIASM_Z = 15.48                    # the chiasm's height on this CT (skullbase_v3_chiasm.ct_height; checked in run)
POOL_B_Y = 3.0                      # the fluid above the cap in front of this y: the column beside the anterior
                                    # communicating artery (the floor test's pool B), reported on its own
TISSUE_HU = 30.0                    # the floor test's tissue cut

# ---------------------------------------------------------------- contents
RING_N, RING_MM = 12, 1.0
CONTENT_CATS = ("artery", "nerve")   # what is measured as running through: the model's arteries and nerves ...
CONTENT_NAMES = ("Pituitary stalk",)  # ... and the stalk
RUNS_MIN_MM = 2.0                   # a structure is listed as running through a cistern from this length of centre line

# ---------------------------------------------------------------- checks (bounds stated before the run)
FLUID_SHARE_MIN = 0.85              # of each cistern mesh's volume under FLUID_HU at BLUR_MM ...
TISSUE_SHARE_MAX = 0.03             # ... and at most this share at or over 30 HU (the floor test's tissue cut)
ENTRY_TOL_MM = 0.3                  # no vertex deeper than this inside bone, the fitted brain, a vessel or a nerve
BORDER_TOL_MM = 0.05                # each cistern on its own side of its shared border planes; overlap between them

TOKEN = "sbCsf"
LICENCE = "TopBrain data: open use with attribution, non-commercial (University Hospital Zurich); the drawing GPL-3.0"


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


class Grid:
    def __init__(self, ext):
        self.o = np.array([e[0] for e in ext], float)
        self.ax = [np.arange(a, b + 1e-6, STEP) for a, b in ext]
        self.shape = tuple(len(a) for a in self.ax)

    def ijk(self, P):
        return np.rint((np.asarray(P, float) - self.o) / STEP).astype(int)

    def raster(self, V, T):
        """A triangle mesh's surface voxelised (bool shell)."""
        V = np.asarray(V, float)
        T = np.asarray(T).reshape(-1, 3)
        out = np.zeros(self.shape, bool)
        a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
        L = np.maximum.reduce([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1), np.linalg.norm(c - b, axis=1)])
        n = np.clip(np.ceil(L / 0.2).astype(int), 1, 60)
        for k in np.unique(n):
            sel = n == k
            u, v = np.meshgrid(np.arange(k + 1), np.arange(k + 1), indexing="ij")
            ok = u + v <= k
            u, v = u[ok] / k, v[ok] / k
            pts = (a[sel][:, None] * (1 - u - v)[None, :, None] + b[sel][:, None] * u[None, :, None]
                   + c[sel][:, None] * v[None, :, None]).reshape(-1, 3)
            ijk = self.ijk(pts)
            good = np.all((ijk >= 0) & (ijk < self.shape), axis=1)
            out[tuple(ijk[good].T)] = True
        return out

    def solid(self, shell, close=1):
        """A voxel shell filled (closed first so that small gaps seal)."""
        if not shell.any():
            return shell
        idx = np.argwhere(shell)
        lo, hi = np.maximum(idx.min(0) - 4, 0), np.minimum(idx.max(0) + 5, self.shape)
        sub = shell[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]
        if close:
            sub = ndimage.binary_closing(sub, iterations=close, border_value=0)
        sub = ndimage.binary_fill_holes(sub)
        out = np.zeros(self.shape, bool)
        out[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]] = sub
        return out

    def sub(self, other: "Grid"):
        """The slices of this grid that make up the (smaller, aligned) grid other."""
        i0 = np.rint((other.o - self.o) / STEP).astype(int)
        return tuple(slice(a, a + n) for a, n in zip(i0, other.shape))


def mesh_path(it: dict) -> Path:
    return DATA / it["file"].replace("assets/", "")


def nodes_of(path: Path):
    for nd in read_glb_full(path).values():
        yield np.asarray(nd["positions"], float).reshape(-1, 3), np.asarray(nd["indices"]).reshape(-1, 3)


def plain_items(man: list) -> list:
    """The model's own structures: not a surgical, tumour or herniation view's copy or part, nor a cistern."""
    return [it for it in man if not any(it.get(k) for k in ("approach", "pushedFrom", "tumourView", "replaces", "forView",
                                                            "herniationView")) and it.get("category") != "cistern"]


# ---------------------------------------------------------------- A. the grid
def build_grid(man: list) -> dict:
    """The CT, the bone, the labelled vessels, the cranial cavity, the fitted brain and hindbrain and the model's vessels,
    nerves and soft parts on one 0.5 mm grid in v3's frame (as the cistern test's base.py)."""
    import skullbase_canals as CC
    G, C, W = Grid(FULL), Grid(CROP), Grid(WORK)
    ctf = CC.CTFrame()
    f = np.load(DATA / "skullbase-ct" / "bone.npz")
    s = np.load(BUILD / "skull_bone.npz")
    bf, fb, flab = s["b"].astype(np.float32), f["b"].astype(np.float32), f["lab"]
    ainv, sinv = np.linalg.inv(f["a"]), np.linalg.inv(s["a"])
    skull = np.zeros(G.shape, bool)
    bone_ct = np.zeros(G.shape, bool)
    hu = np.zeros(C.shape, np.float32)
    cov = np.zeros(C.shape, bool)
    lab = np.zeros(C.shape, np.uint8)
    cs = G.sub(C)
    xs, ys, zs = G.ax
    Yg, Zg = np.meshgrid(ys, zs, indexing="ij")
    for i, x in enumerate(xs):
        P = np.c_[np.full(Yg.size, x), Yg.ravel(), Zg.ravel()]
        sc = np.c_[ctf.to_scanner(P), np.ones(len(P))].T
        qa = (ainv @ sc)[:3]
        bone_ct[i] = (ndimage.map_coordinates(fb, qa, order=1, mode="constant") > 0.4).reshape(Yg.shape)
        qs = (sinv @ np.c_[P, np.ones(len(P))].T)[:3]
        skull[i] = (ndimage.map_coordinates(bf, qs, order=1, mode="constant") > 0.4).reshape(Yg.shape)
        if cs[0].start <= i < cs[0].stop:
            k = i - cs[0].start
            Yc, Zc = np.meshgrid(C.ax[1], C.ax[2], indexing="ij")
            P2 = np.c_[np.full(Yc.size, x), Yc.ravel(), Zc.ravel()]
            sc2 = np.c_[ctf.to_scanner(P2), np.ones(len(P2))].T
            hu[k] = ctf.sample(P2).reshape(C.shape[1:])
            q = (ctf.inv @ sc2)[:3]
            cov[k] = np.all((q > -0.5) & (q < np.array(ctf.hu.shape)[:, None] - 0.5), axis=0).reshape(C.shape[1:])
            lab[k] = ndimage.map_coordinates(flab, (ainv @ sc2)[:3], order=0, mode="constant").reshape(C.shape[1:])
    del bf, fb, flab, ctf
    log("grid: CT and bone sampled")
    # the cranial cavity
    B = skull | bone_ct
    shut = ndimage.distance_transform_edt(~B) * STEP <= SEAL_MM
    shut[:, :, zs < FM_Z] = True
    for a in range(3):
        sl = [slice(None)] * 3
        sl[a] = 0
        shut[tuple(sl)] = True
        sl[a] = -1
        shut[tuple(sl)] = True
    labc, _ = ndimage.label(~shut)
    seed = tuple(G.ijk([0.0, -10.0, 35.0]))
    cav = (ndimage.distance_transform_edt(labc != labc[seed]) * STEP <= SEAL_MM) & ~B
    cav[:, :, zs < FM_Z] = False
    cav = ndimage.binary_fill_holes(cav)
    del shut, labc
    log("grid: cavity", round(float(cav.sum()) * STEP ** 3 / 1000, 1), "ml")
    # the fitted brain and hindbrain (open surfaces, filled together on the whole grid)
    shells = {"brain": np.zeros(G.shape, bool), "hindbrain": np.zeros(G.shape, bool), "ventricle": np.zeros(G.shape, bool)}
    vox, info = {}, {}
    for it in plain_items(man):
        cat = it.get("category")
        fp = mesh_path(it)
        if not fp.exists():
            raise SystemExit(f"{fp} missing")
        if cat in shells:
            for V, T in nodes_of(fp):
                shells[cat] |= G.raster(V, T)
        elif cat in ("artery", "vein", "nerve", "soft"):
            acc = np.zeros(W.shape, bool)
            for V, T in nodes_of(fp):
                lo, hi = V.min(0), V.max(0)
                if (hi < W.o).any() or (lo > W.o + STEP * (np.array(W.shape) - 1)).any():
                    continue
                sh = W.raster(V, T)
                acc |= W.solid(sh, close=1) | sh
            if acc.any():
                vox[it["id"]] = acc
                info[it["id"]] = {"name": it["name"], "category": cat}
    both = G.solid(shells["brain"] | shells["hindbrain"], close=2)
    hind = G.solid(shells["hindbrain"], close=2)
    v4 = G.solid(shells["ventricle"], close=2)
    out = {"hu": hu, "cov": cov, "lab": lab, "cav": cav[cs], "bone_ct": bone_ct[cs], "skull": skull[cs],
           "brain": (both & ~hind)[cs], "hind": (hind & ~v4)[cs], "v4": v4[cs], "work_origin": W.o}
    log("grid: brain", round(float(out["brain"].sum()) * STEP ** 3 / 1000, 1), "ml, hindbrain",
        round(float(out["hind"].sum()) * STEP ** 3 / 1000, 1), "ml;", len(vox), "vessels, nerves and soft parts in the work box")
    ids = sorted(vox)
    np.savez_compressed(GRID_CACHE, **out, origin=C.o, step=STEP, item_ids=np.array(ids),
                        item_vox=np.stack([vox[i] for i in ids]), item_info=json.dumps(info))
    return load_grid()


def load_grid() -> dict:
    g = np.load(GRID_CACHE)
    out = {k: g[k] for k in g.files if k not in ("item_ids", "item_vox", "item_info")}
    ids = [str(i) for i in g["item_ids"]]
    vox = g["item_vox"]         # (read once: each read of an npz entry is a new copy, and a view keeps it all)
    out["items"] = {i: vox[k] for k, i in enumerate(ids)}
    out["item_info"] = json.loads(str(g["item_info"]))
    return out


# ---------------------------------------------------------------- B. the fluid
def nblur(hu: np.ndarray, valid: np.ndarray, sigma_mm: float) -> np.ndarray:
    """Normalised convolution: the mean of the valid voxels round each point (NaN where too few are valid)."""
    s = sigma_mm / STEP
    v = valid.astype(np.float32)
    num = ndimage.gaussian_filter(hu * v, s)
    den = ndimage.gaussian_filter(v, s)
    return np.where(den > 0.25, num / np.maximum(den, 1e-6), np.nan).astype(np.float32)


def fluid(g: dict, cats: tuple = ("artery", "vein", "nerve", "soft"), solids: bool = True) -> dict:
    """The CT's fluid on the crop: blurred under FLUID_HU, in the cranial cavity and the scan, outside the bone, the
    vessels (labelled and the model's), the model's nerves and soft parts, and the fitted brain and hindbrain; the streak
    voxels by the floor test's rule. Returns the masks and the blurred CT."""
    C = Grid(CROP)
    W = Grid(WORK)
    ws = C.sub(W)
    hu = g["hu"]
    cov_raw = g["cov"]
    bone = g["bone_ct"] | (g["skull"] & ~cov_raw)
    vessel_lab = g["lab"] > 0
    bright = (hu > BRIGHT_HU) | bone | vessel_lab | ~cov_raw
    valid = ~ndimage.binary_dilation(bright, iterations=2)
    b1 = nblur(hu, valid, BLUR_MM)
    zs = C.ax[2]
    cav = g["cav"] & (zs[None, None, :] >= FM_Z)
    lb, _ = ndimage.label(cav)
    cav = lb == lb[tuple(C.ijk([0, -10, 30]))]
    cov = ndimage.binary_erosion(cov_raw, iterations=int(round(SCAN_EDGE_MM / STEP)))
    model = np.zeros(C.shape, bool)
    for iid, v in g["items"].items():
        if g["item_info"][iid]["category"] in cats:
            model[ws] |= v
    excl = ndimage.binary_dilation(vessel_lab | model, iterations=1) | ndimage.binary_dilation(bone, iterations=2)
    if solids:
        excl |= g["brain"] | g["hind"] | g["v4"]
    finite = np.isfinite(b1)
    B1 = np.nan_to_num(b1, nan=999.0)
    cand = cav & cov & ~excl & finite
    raw = cand & (B1 < FLUID_HU)
    streak = raw & (B1 < STREAK_HU)
    cur = raw & ~streak
    K = np.ones((3, 3, 3), np.int16)
    K[1, 1, 1] = 0
    ncand = ndimage.convolve(cand.astype(np.int16), K, mode="constant")
    passes = 0
    while passes < 200:
        passes += 1
        nf = ndimage.convolve(cur.astype(np.int16), K, mode="constant")
        add = streak & ~cur & (nf * 2 > ncand)
        if not add.any():
            break
        cur |= add
    lb, _ = ndimage.label(cur)
    sz = np.bincount(lb.ravel())
    keep = sz >= MIN_PART_VOX
    keep[0] = False
    m = keep[lb]
    return {"mask": m, "b1": b1, "bone": bone, "excl": excl, "cand": cand, "streak": streak, "streak_kept": m & streak,
            "streak_passes": passes, "raw": raw, "model": model, "lab": vessel_lab}


# ---------------------------------------------------------------- C. the suprasellar top
def top_field() -> np.ndarray:
    """The top of the suprasellar and interpeduncular cisterns over the crop's columns: the chiasm's height on this CT."""
    return np.full(Grid(CROP).shape[:2], CHIASM_Z)


# ---------------------------------------------------------------- D. the borders (rules on the model's landmarks)
def landmarks() -> dict:
    lms = json.loads((GEN / f"{PREFIX}-landmarks.json").read_text())
    by = {}
    for lm in lms:
        by[(lm["name"], lm.get("side", "M"))] = np.array(lm["ras"], float)
    return by


def stem_borders(man: list) -> dict:
    """The fitted pons' upper and lower borders at its front in the midline: the highest and lowest points of its
    surface within PONS_MID_MM of the midline and in front of PONS_FRONT_Y (its basilar part)."""
    it = next(i for i in plain_items(man) if i["name"] == "Pons")
    V = np.vstack([v for v, t in nodes_of(mesh_path(it))])
    front = V[(np.abs(V[:, 0]) < PONS_MID_MM) & (V[:, 1] > PONS_FRONT_Y)]
    hi, lo = front[np.argmax(front[:, 2])], front[np.argmin(front[:, 2])]
    return {"upper": hi, "lower": lo}


PONS_MID_MM, PONS_FRONT_Y = 2.0, -22.0


def plane(p0, n) -> dict:
    n = np.asarray(n, float)
    n = n / np.linalg.norm(n)
    return {"p": np.asarray(p0, float), "n": n}


def side(pl: dict, P: np.ndarray) -> np.ndarray:
    """Signed distance (mm) of points from a plane, positive on its normal's side."""
    return (np.asarray(P, float) - pl["p"]) @ pl["n"]


CISTERNS = ("suprasellar", "interpeduncular", "prepontine")
CS_ID = {c: f"cs_{c}_cistern" for c in CISTERNS}
CS_NAME = {"suprasellar": "Suprasellar (chiasmatic) cistern", "interpeduncular": "Interpeduncular cistern",
           "prepontine": "Prepontine cistern"}
CS_ALIASES = {"suprasellar": ["Chiasmatic cistern"], "interpeduncular": [], "prepontine": []}
FACES = 3000                        # triangles per cistern (the fourth ventricle has 1932, the cavernous sinus 4706)
SMOOTH_MM = 0.5                     # the mask smoothed by this much before its surface is taken (the test's trial meshes)
TAUBIN_ITER = 10


def borders(man: list) -> dict:
    """Every border as a rule on the model's own landmarks and meshes (each said in one sentence on the cards, cisterns-text.ts CS_BORDERS)."""
    L = landmarks()
    D = L[("Dorsum sellae", "M")]
    PR, PL = L[("Posterior clinoid process", "R")], L[("Posterior clinoid process", "L")]
    AR, AL = L[("Anterior clinoid process", "R")], L[("Anterior clinoid process", "L")]
    TR, TL = L[("Apex of petrous part", "R")], L[("Apex of petrous part", "L")]
    sb = stem_borders(man)
    n1 = np.cross(PR - PL, D - PL)
    n1 = n1 if n1[1] > 0 else -n1                      # the front (suprasellar) side positive
    up = sb["upper"]
    n2 = np.cross([1.0, 0.0, 0.0], up - D)
    n2 = n2 if n2[2] > 0 else -n2                      # the upper (interpeduncular) side positive
    # the supraclinoid carotids' medial walls: the model's carotid's innermost point on each side above the anterior
    # clinoid's height, between the dorsum and the limbus of the sphenoid
    ica = next(i for i in plain_items(man) if i["name"] == "Internal carotid artery")
    V = np.vstack([v for v, t in nodes_of(mesh_path(ica))])
    lim = (V[:, 1] > D[1] - 2) & (V[:, 1] < L[("Limbus of sphenoid", "M")][1])
    icaR = float(V[lim & (V[:, 0] > 0) & (V[:, 2] > AR[2]), 0].min())
    icaL = float(V[lim & (V[:, 0] < 0) & (V[:, 2] > AL[2]), 0].max())
    return {"R1": plane(D, n1), "R2": plane(D, n2), "R3": plane(sb["lower"], [0, 0, 1]),
            # (the chosen rules of 14 December 2026. TODO(verify): no open source names the posterior clinoids as the
            # interpeduncular cistern's sides, nor the petrous apices as the prepontine cistern's: rules of this model)
            "supra_x": (icaL, icaR), "interped_x": (float(PL[0]), float(PR[0])), "prepontine_x": (float(TL[0]), float(TR[0])),
            "points": {"dorsum": D, "pcpR": PR, "pcpL": PL, "acpR": AR, "acpL": AL, "apexR": TR, "apexL": TL,
                       "ponsUpper": up, "ponsLower": sb["lower"]}}


def zone_parts(b: dict, c: str) -> list:
    """A cistern's zone as half-spaces: ("plane", plane, sign) or ("x", lo, hi) or ("top",)."""
    if c == "suprasellar":
        return [("plane", b["R1"], 1), ("plane", b["R2"], 1), ("top",), ("x",) + b["supra_x"]]
    if c == "interpeduncular":
        return [("plane", b["R1"], -1), ("plane", b["R2"], 1), ("top",), ("x",) + b["interped_x"]]
    return [("plane", b["R1"], -1), ("plane", b["R2"], -1), ("plane", b["R3"], 1), ("x",) + b["prepontine_x"]]


def top_at(top: np.ndarray, P: np.ndarray) -> np.ndarray:
    C = Grid(CROP)
    q = (np.asarray(P, float)[:, :2] - C.o[:2]) / STEP
    return ndimage.map_coordinates(top, q.T, order=1, mode="nearest")


def zone_sd(parts: list, P: np.ndarray, top: np.ndarray) -> np.ndarray:
    """Signed distance (mm, positive inside; vertical for the top) of points from a zone's boundary."""
    d = np.full(len(P), np.inf)
    for z in parts:
        if z[0] == "plane":
            d = np.minimum(d, z[2] * side(z[1], P))
        elif z[0] == "x":
            d = np.minimum(d, np.minimum(P[:, 0] - z[1], z[2] - P[:, 0]))
        else:
            d = np.minimum(d, top_at(top, P) - P[:, 2])
    return d


def clip_to(parts: list, V: np.ndarray, top: np.ndarray) -> np.ndarray:
    """Vertices outside their zone moved back onto its boundary (after smoothing and decimation)."""
    V = V.copy()
    for _ in range(3):
        for z in parts:
            if z[0] == "plane":
                d = z[2] * side(z[1], V)
                o = d < 0
                V[o] -= (d[o] * z[2])[:, None] * z[1]["n"]
            elif z[0] == "x":
                V[:, 0] = np.clip(V[:, 0], z[1], z[2])
            else:
                V[:, 2] = np.minimum(V[:, 2], top_at(top, V))
    return V


def largest(m: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    lb, _ = ndimage.label(m, structure=np.ones((3, 3, 3)))
    sz = np.bincount(lb.ravel())
    sz[0] = 0
    return lb == np.argmax(sz), np.sort(sz[sz > 0])[::-1]


def ml(m) -> float:
    return round(float(np.count_nonzero(m)) * STEP ** 3 / 1000, 3)


def cistern_mesh(fl: np.ndarray, core: np.ndarray, parts: list, top: np.ndarray) -> trimesh.Trimesh:
    """The surface of a cistern: the fluid round its core part, smoothed by SMOOTH_MM, cut by its zone's half-spaces
    exactly (the shared borders are flat faces on the planes), the largest piece, Taubin-smoothed, reduced to FACES."""
    C = Grid(CROP)
    near = ndimage.distance_transform_edt(~core) * STEP <= 2.0
    idx = np.argwhere(near)
    lo, hi = np.maximum(idx.min(0) - 6, 0), np.minimum(idx.max(0) + 7, C.shape)
    S = tuple(slice(a, b) for a, b in zip(lo, hi))
    f = ndimage.gaussian_filter((fl & near)[S].astype(np.float32), SMOOTH_MM / STEP) - 0.5
    f /= 0.8                                           # about mm near the surface (the slope of the smoothed edge)
    o = C.o + lo * STEP
    ax = [o[k] + STEP * np.arange(hi[k] - lo[k]) for k in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
    g = np.minimum(f.ravel(), zone_sd(parts, P, top)).reshape(f.shape)
    g = np.pad(g, 1, constant_values=-1.0)
    V, F, _, _ = measure.marching_cubes(g, 0.0)
    m = trimesh.Trimesh(o + (V - 1) * STEP, F, process=True)
    pieces = m.split(only_watertight=False)
    m = max(pieces, key=lambda q: abs(q.volume) if q.is_watertight else q.area * 1e-3)
    trimesh.smoothing.filter_taubin(m, iterations=TAUBIN_ITER)
    m.vertices = clip_to(parts, m.vertices, top)
    if len(m.faces) > FACES:
        m = m.simplify_quadric_decimation(face_count=FACES)
    m = trimesh.Trimesh(clip_to(parts, np.asarray(m.vertices), top), np.asarray(m.faces), process=True)
    m.remove_unreferenced_vertices()
    m.fix_normals()
    if m.volume < 0:
        m.invert()
    return m


def mesh_voxels(m: trimesh.Trimesh) -> np.ndarray:
    """The crop's voxels whose centres lie inside a closed mesh (or on its surface)."""
    C = Grid(CROP)
    sh = C.raster(m.vertices, m.faces)
    return ndimage.binary_fill_holes(sh)


# ---------------------------------------------------------------- E. contents and checks
def depth_inside(P: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """How deep each point lies inside a closed mesh (triangles (n, 3, 3)): 0 outside, else the distance to its surface."""
    from skullbase_v3_herniation import Inside, closest_on_tri
    out = np.zeros(len(P))
    if not len(tri) or not len(P):
        return out
    ins = Inside(tri)(P)
    if not ins.any():
        return out
    Q = P[ins]
    cen = tri.mean(1)
    _, j = cKDTree(cen).query(Q, k=min(24, len(tri)))
    j = np.atleast_2d(j).reshape(len(Q), -1)
    best = np.full(len(Q), np.inf)
    for k in range(j.shape[1]):
        T = tri[j[:, k]]
        best = np.minimum(best, np.linalg.norm(closest_on_tri(Q, T[:, 0], T[:, 1], T[:, 2]) - Q, axis=1))
    out[ins] = best
    return out


def field_at(arr: np.ndarray, grid: Grid, P: np.ndarray, order: int = 1) -> np.ndarray:
    q = (np.asarray(P, float) - grid.o) / STEP
    return ndimage.map_coordinates(arr.astype(np.float32), q.T, order=order, mode="nearest")


def contents(g: dict, vox: dict) -> dict:
    """What runs through each cistern, measured: each structure's centre line (the skeleton of its voxels), and at each
    of its points a ring of RING_N points RING_MM outside its local radius, across its course; the point counts for a
    cistern where at least half the ring lies in that cistern's mesh. Per side of the midline, in mm of centre line
    (points x the grid's 0.5 mm: a lower bound, as diagonal steps are longer)."""
    C, W = Grid(CROP), Grid(WORK)
    near_any = np.zeros(W.shape, bool)
    ws = C.sub(W)
    for c in CISTERNS:
        near_any |= vox[c][ws]
    near_any = ndimage.distance_transform_edt(~near_any) * STEP <= 4.0
    out = {}
    for iid, v in sorted(g["items"].items()):
        info = g["item_info"][iid]
        if not (info["category"] in CONTENT_CATS or info["name"] in CONTENT_NAMES) or not (v & near_any).any():
            continue
        sk = skeletonize(v)
        if not sk.any():
            continue
        r = ndimage.distance_transform_edt(v) * STEP
        idx = np.argwhere(sk & near_any)
        if not len(idx):
            continue
        Pall = W.o + np.argwhere(sk) * STEP
        P = W.o + idx * STEP
        rad = r[tuple(idx.T)]
        tree = cKDTree(Pall)
        hits = {c: np.zeros(len(P), bool) for c in CISTERNS}
        for n, (p, rr) in enumerate(zip(P, rad)):
            nb = Pall[tree.query_ball_point(p, 1.5)]
            if len(nb) >= 3:
                w, U = np.linalg.eigh(np.cov((nb - nb.mean(0)).T))
                t = U[:, -1]
            else:
                t = np.array([0.0, 0.0, 1.0])
            a = np.cross(t, [1.0, 0.0, 0.0] if abs(t[0]) < 0.9 else [0.0, 1.0, 0.0])
            a /= np.linalg.norm(a)
            b = np.cross(t, a)
            ang = np.arange(RING_N) * 2 * np.pi / RING_N
            ring = p + (rr + RING_MM) * (np.cos(ang)[:, None] * a + np.sin(ang)[:, None] * b)
            for c in CISTERNS:
                hits[c][n] = field_at(vox[c], C, ring, order=0).sum() * 2 >= RING_N
        rec = {}
        for c in CISTERNS:
            if hits[c].any():
                L = {s_: round(float(np.count_nonzero(hits[c] & sel)) * STEP, 1) for s_, sel in (("L", P[:, 0] < 0), ("R", P[:, 0] >= 0))}
                rec[c] = {k: v_ for k, v_ in L.items() if v_ > 0}
        if rec:
            out[iid] = {"name": g["item_info"][iid]["name"], "category": g["item_info"][iid]["category"], "mm": rec}
    return out


def checks(g: dict, fl: dict, meshes: dict, vox: dict, b: dict, top: np.ndarray, man: list) -> dict:
    """The numbers the step and finalize hold the cisterns to."""
    C, W = Grid(CROP), Grid(WORK)
    B1 = np.nan_to_num(fl["b1"], nan=999.0)
    rep = {}
    # bone (the CT's and, outside the scan, the model skull's), the fitted brain and hindbrain: voxel masks, depth by
    # distance inside them (the voxels' centres; trilinear)
    obst = {"bone": fl["bone"], "fitted brain": g["brain"], "fitted hindbrain": g["hind"] | g["v4"]}
    deep = {k: ndimage.distance_transform_edt(v) * STEP - STEP / 2 for k, v in obst.items()}
    items = {it["id"]: it for it in plain_items(man)}
    for c, m in meshes.items():
        V = np.asarray(m.vertices)
        r = {"volumeMl": round(float(m.volume) / 1000, 3), "watertight": bool(m.is_watertight), "triangles": int(len(m.faces)),
             "vertices": int(len(V))}
        vv = vox[c]
        r["voxels"] = int(vv.sum())
        r["fluidShare"] = round(float(np.mean(B1[vv] < FLUID_HU)), 3)
        r["tissueShare"] = round(float(np.mean(B1[vv] >= TISSUE_HU)), 4)
        r["medianHU"] = round(float(np.median(fl["b1"][vv][np.isfinite(fl["b1"][vv])])), 1)
        r["streakShare"] = round(float(np.mean(B1[vv] < STREAK_HU)), 3)
        r["intoMm"] = {k: round(float(max(0.0, field_at(d, C, V).max())), 2) for k, d in deep.items()}
        # the model's vessels, nerves and soft parts: exact, on their meshes, both ways (the cistern's vertices inside
        # them, and theirs inside the cistern)
        tri_c = V[np.asarray(m.faces)]
        worst = {}
        for iid in sorted(g["items"]):
            v = g["items"][iid]
            if not (v & vv[C.sub(W)]).any() and not (ndimage.binary_dilation(v, iterations=2) & vv[C.sub(W)]).any():
                continue
            tri = np.vstack([V2[T2] for V2, T2 in nodes_of(mesh_path(items[iid]))])
            Vi = np.unique(tri.reshape(-1, 3), axis=0)
            closed = trimesh.Trimesh(tri.reshape(-1, 3), np.arange(3 * len(tri)).reshape(-1, 3), process=True).is_watertight
            if closed:      # exact: the ray parity on its mesh (the halves of a midline item together)
                d1 = float(depth_inside(V, tri).max())
            else:           # a sheet drawn open (the basilar venous plexus, the falx): its voxels, depth by distance
                d1 = float(max(0.0, field_at(ndimage.distance_transform_edt(v) * STEP - STEP / 2, W, V).max()))
            d2 = float(depth_inside(Vi, tri_c).max())
            if max(d1, d2) > 0:
                worst[items[iid]["name"]] = {"cisternIn": round(d1, 3), "itIn": round(d2, 3), "how": "mesh" if closed else "voxels"}
        r["vesselsNervesMm"] = worst
        r["vesselsNervesMaxMm"] = round(max([max(w["cisternIn"], w["itIn"]) for w in worst.values()] or [0.0]), 3)
        # its own zone: no vertex beyond its border planes and top
        r["outsideZoneMm"] = round(float(max(0.0, -zone_sd(zone_parts(b, c), V, top).min())), 3)
        rep[c] = r
    # no two overlap
    ov = {}
    for a in CISTERNS:
        for c in CISTERNS:
            if a < c:
                Va, Vc = np.asarray(meshes[a].vertices), np.asarray(meshes[c].vertices)
                d = max(float(depth_inside(Va, Vc[np.asarray(meshes[c].faces)]).max()),
                        float(depth_inside(Vc, Va[np.asarray(meshes[a].faces)]).max()))
                ov[f"{a}/{c}"] = {"depthMm": round(d, 3), "sharedVoxels": int((vox[a] & vox[c]).sum())}
    rep["overlap"] = ov
    return rep


def top_shares(m: trimesh.Trimesh, top: np.ndarray) -> dict:
    """How a cistern's upper surface (its faces facing up, by area) is bounded: where the fluid itself ends on the CT, or
    at a vessel or nerve taken out of it (fluidEdge), or the cap at the chiasm's height (chiasmHeight)."""
    V, F = np.asarray(m.vertices), np.asarray(m.faces)
    on = np.abs(top_at(top, V) - V[:, 2]) < 0.02
    up = m.face_normals[:, 2] > 0.5
    fo = on[F].all(1) & up
    cap = float(m.area_faces[fo].sum())
    own = float(m.area_faces[up & ~fo].sum())
    tot = cap + own
    return {"upFacingAreaMm2": round(tot, 1), "capAreaMm2": round(cap, 1),
            "fluidEdge": round(own / tot, 3) if tot else 0.0, "chiasmHeight": round(cap / tot, 3) if tot else 0.0}


# ---------------------------------------------------------------- F. the run
def r2(x) -> float:
    return round(float(x), 2)


LAST: dict = {}      # the last build's meshes and masks (for the pictures and the hand-run scripts)


def build(man: list, write: bool) -> dict:
    """The cisterns, their checks and contents; with write, the files, the items and the report."""
    import skullbase_v3_chiasm as CH
    C = Grid(CROP)
    # (the grid is built afresh each run, 30 s; --cached reuses the last one, for the hand-run scripts only)
    g = load_grid() if GRID_CACHE.exists() and "--cached" in sys.argv else build_grid(man)
    fl = fluid(g)
    M = fl["mask"]
    log("fluid", ml(M), "ml in the crop; streak voxels", int(fl["streak"].sum()), "kept", int(fl["streak_kept"].sum()))
    top = top_field()
    b = borders(man)
    X, Y, Z = np.meshgrid(*C.ax, indexing="ij")
    P = np.c_[X.ravel(), Y.ravel(), Z.ravel()]
    del X, Y, Z
    zones = {c: (zone_sd(zone_parts(b, c), P, top) > 0).reshape(C.shape) for c in CISTERNS}
    cores, meshes, vox, parts = {}, {}, {}, {}
    for c in CISTERNS:
        core, sz = largest(M & zones[c])
        cores[c] = core
        parts[c] = {"largestMl": ml(core), "allPartsMl": ml(M & zones[c]), "otherPartsVoxels": [int(x) for x in sz[1:6]]}
        meshes[c] = cistern_mesh(M, core, zone_parts(b, c), top)
        vox[c] = mesh_voxels(meshes[c])
        log(c, parts[c], "mesh", round(float(meshes[c].volume) / 1000, 3), "ml", len(meshes[c].faces), "triangles, watertight",
            meshes[c].is_watertight)
    # what the borders leave out, for the record
    Pz = P[:, 2].reshape(C.shape)
    Py = P[:, 1].reshape(C.shape)
    zone_no_top = (zone_sd([z for z in zone_parts(b, "suprasellar") if z[0] != "top"], P, top) > 0).reshape(C.shape)
    sup_free, _ = largest(M & zone_no_top)
    above = sup_free & (Pz > top[:, :, None])
    xlo, xhi = b["supra_x"]
    wide = (zone_sd([z if z[0] != "x" else ("x", b["points"]["acpL"][0], b["points"]["acpR"][0]) for z in zone_parts(b, "suprasellar")], P, top) > 0).reshape(C.shape)
    left_out = {"aboveCapMl": ml(above), "poolBMl": ml(above & (Py > POOL_B_Y)),
                "besideCarotidsToAnteriorClinoidsMl": ml(M & wide & ~zones["suprasellar"])}
    log("left out", left_out)
    con = contents(g, vox)
    chk = checks(g, fl, meshes, vox, b, top, man)
    for c in ("suprasellar", "interpeduncular"):
        chk[c]["top"] = top_shares(meshes[c], top)
    placed = json.loads(CH.CH_ITEMS.read_text())["measured"]["placed"]["ct"]
    if abs(placed["z"] - CHIASM_Z) > 0.005:
        raise SystemExit(f"the chiasm's CT height is {placed['z']}, not CHIASM_Z {CHIASM_Z}: the rule's number is out of date")
    pts = {k: [r2(x) for x in v] for k, v in b["points"].items()}
    rep = {"rules": {"R1": {"through": ["dorsum", "pcpL", "pcpR"], "normal": [round(float(x), 4) for x in b["R1"]["n"]]},
                     "R2": {"through": ["dorsum", "ponsUpper"], "normal": [round(float(x), 4) for x in b["R2"]["n"]]},
                     "R3": {"z": r2(b["R3"]["p"][2])},
                     "suprasellarX": [r2(x) for x in b["supra_x"]], "interpeduncularX": [r2(x) for x in b["interped_x"]],
                     "prepontineX": [r2(x) for x in b["prepontine_x"]], "points": pts},
           "params": {"blurMm": BLUR_MM, "fluidHU": FLUID_HU, "streakHU": STREAK_HU, "brightHU": BRIGHT_HU, "minPartVoxels": MIN_PART_VOX,
                      "gridMm": STEP, "smoothMm": SMOOTH_MM, "faces": FACES, "ringMm": RING_MM, "ringN": RING_N, "runsMinMm": RUNS_MIN_MM,
                      "fluidShareMin": FLUID_SHARE_MIN, "tissueShareMax": TISSUE_SHARE_MAX, "entryTolMm": ENTRY_TOL_MM,
                      "borderTolMm": BORDER_TOL_MM},
           "fluid": {"cropMl": ml(M), "streakVoxels": int(fl["streak"].sum()), "streakKept": int(fl["streak_kept"].sum()),
                     "streakPasses": int(fl["streak_passes"])},
           "top": {"chiasmZ": CHIASM_Z, "poolBY": POOL_B_Y}, "leftOut": left_out, "parts": parts, "checks": chk, "contents": con,
           "chiasmCtHeight": {k: placed[k] for k in ("z", "columns") if k in placed}}
    fails = [m_ for ok, m_ in report_checks(rep) if not ok]
    rep["fails"] = fails
    LAST.update(meshes=meshes, vox=vox, fluid=fl, top=top, borders=b, grid=g, cores=cores)
    if not write:
        return rep
    if fails:
        for f_ in fails:
            print("FAIL", f_)
        raise SystemExit("the cisterns fail their checks: nothing written")
    import skullbase_build as SB
    items = []
    for c in CISTERNS:
        m = meshes[c]
        halves = SB.mesh_split(np.asarray(m.vertices), np.asarray(m.faces), np.ones(len(m.vertices)))
        nodes, cent = [], {}
        for s_, (v, t, _) in sorted(halves.items()):
            nodes.append({"name": s_, "positions": v, "normals": SB.normals(v, t), "indices": t, "mode": TRIANGLES})
            cent[s_] = v.mean(0).round(2).tolist()
        write_glb(BUILD / f"{CS_ID[c]}.glb", nodes, {"id": CS_ID[c]})
        items.append({"id": CS_ID[c], "name": CS_NAME[c], "aliases": CS_ALIASES[c], "type": "soft",
                      "file": f"assets/{KIND}/{CS_ID[c]}.glb", "bytes": 0, "colour": colour(TOKEN), "dataset": "traced",
                      "source": "Taken from the fluid on the TopBrain CT, its borders by rule",
                      "licence": "GPL-3.0 (the project's own drawing, on the TopBrain CT)", "citation": [], "citationUrls": [], "refIds": [],
                      "category": "cistern", "cistern": c, "derivation": derivation(c, rep), "centroid": cent})
    CS_ITEMS.write_text(json.dumps(items, indent=1, ensure_ascii=False))
    OUT_JSON.write_text(json.dumps(rep, indent=1, ensure_ascii=False) + "\n")
    merge()
    log("written", " ".join(Path(it["file"]).name for it in items))
    return rep


def colour(token: str) -> dict:
    pal = json.loads((REPO / "src" / "data" / "palette.json").read_text())
    return {"token": token, "light": pal["light"][token], "dark": pal["dark"][token]}


def derivation(c: str, rep: dict) -> str:
    k = rep["checks"][c]
    p = rep["params"]
    base = (f"Cut at the midline (x = 0) into left and right halves. Taken from this CT (skullbase_v3_cisterns.py): what reads "
            f"as fluid after a {p['blurMm']:g} mm blur (under {p['fluidHU']:g} HU), inside the cranial cavity and outside the bone, "
            f"the vessels, the nerves and the fitted brain and brainstem; voxels darker than {p['streakHU']:g} HU (streaks from the "
            f"bone) count as fluid only where most of their neighbours are fluid. Its borders with the other cisterns are rules, "
            f"since a CT does not show the arachnoid membranes between them. {k['volumeMl']:g} ml as drawn; "
            f"{round(100 * k['fluidShare'])} % of its volume reads under {p['fluidHU']:g} HU.")
    if c == "suprasellar":
        t = k["top"]
        base += (f" Its top is where the fluid ends on this CT ({round(100 * t['fluidEdge'])} % of its upward-facing area, the vessels "
                 f"and nerves taken out of it included); the rest ({round(100 * t['chiasmHeight'])} %) is capped level at the "
                 f"chiasm's height on this CT ({CHIASM_Z:g} mm), and the fluid above the cap is left out.")
    return base


def report_checks(rep: dict) -> list[tuple[bool, str]]:
    """The checks the step and finalize hold the cisterns to (on the report's numbers)."""
    out = []
    p = rep["params"]
    for c in CISTERNS:
        k = rep["checks"][c]
        out.append((k["watertight"], f"{c}: not watertight"))
        out.append((k["fluidShare"] >= p["fluidShareMin"], f"{c}: {k['fluidShare']} of its volume under {p['fluidHU']} HU (at least {p['fluidShareMin']})"))
        out.append((k["tissueShare"] <= p["tissueShareMax"], f"{c}: {k['tissueShare']} of its volume at or over 30 HU (at most {p['tissueShareMax']})"))
        for what, d in k["intoMm"].items():
            out.append((d <= p["entryTolMm"], f"{c}: {d} mm into the {what} (at most {p['entryTolMm']})"))
        out.append((k["vesselsNervesMaxMm"] <= p["entryTolMm"], f"{c}: {k['vesselsNervesMaxMm']} mm into a vessel, nerve or soft part {k['vesselsNervesMm']}"))
        out.append((k["outsideZoneMm"] <= p["borderTolMm"], f"{c}: {k['outsideZoneMm']} mm beyond its borders"))
        out.append((0.05 <= k["volumeMl"] <= 5.0, f"{c}: {k['volumeMl']} ml"))
    for pair, o in rep["checks"]["overlap"].items():
        out.append((o["depthMm"] <= p["borderTolMm"], f"{pair}: overlap {o['depthMm']} mm"))
    t = rep["checks"]["suprasellar"]["top"]
    out.append((abs(t["fluidEdge"] + t["chiasmHeight"] - 1) < 0.01 and t["upFacingAreaMm2"] > 0,
                f"suprasellar top shares {t}"))
    return out


def merge() -> None:
    """The cisterns into v3's manifest (skullbase_v3_endonasal.carry_sellar and skullbase_v3_tumours.merge keep them)."""
    p = GEN / f"{PREFIX}-manifest.json"
    m = json.loads(p.read_text())
    new = json.loads(CS_ITEMS.read_text()) if CS_ITEMS.exists() else []
    for it in new:
        f = REPO / "public" / it["file"]
        if f.exists():
            it["bytes"] = f.stat().st_size
    ids = {it["id"] for it in new}
    m["structures"] = [s for s in m["structures"] if s["id"] not in ids and s.get("category") != "cistern"] + new
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))


def check(structures: list) -> list[tuple[bool, str]]:
    """For skullbase_v3.validate: the report's checks, each cistern listed with its file, and nothing else touched."""
    if not OUT_JSON.exists():
        return [(False, f"{OUT_JSON.name} missing")]
    rep = json.loads(OUT_JSON.read_text())
    out = report_checks(rep)
    ids = {s["id"]: s for s in structures}
    for c in CISTERNS:
        s = ids.get(CS_ID[c])
        out.append((s is not None and s.get("category") == "cistern" and s.get("cistern") == c, f"{CS_ID[c]} missing"))
    out.append((sum(1 for s in structures if s.get("category") == "cistern") == len(CISTERNS), "cisterns: other items of the category"))
    return out


def main() -> int:
    man = json.loads((GEN / f"{PREFIX}-manifest.json").read_text())["structures"]
    rep = build(man, write="--dry" not in sys.argv)
    print(json.dumps({k: rep[k] for k in ("rules", "fluid", "top", "leftOut", "parts", "fails")}, indent=1, default=float))
    for c in CISTERNS:
        print(c, json.dumps(rep["checks"][c], default=float))
    print("overlap", rep["checks"]["overlap"])
    for iid, r in rep["contents"].items():
        print(f"  {r['name']:<55} {r['mm']}")
    return 0


if __name__ == "__main__" and sys.argv[1:] == ["grid"]:
    man_ = json.loads((GEN / f"{PREFIX}-manifest.json").read_text())["structures"]
    build_grid(man_)
    sys.exit(0)
if __name__ == "__main__" and sys.argv[1:2] == ["explore"]:
    exec(Path(sys.argv[2]).read_text())
    sys.exit(0)
if __name__ == "__main__":
    sys.exit(main())
