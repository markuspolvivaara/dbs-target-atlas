"""Skull base v3: the skull completed beyond the CT's field of view. TopBrain's CT angiogram is a box around the head
that cuts off the front of the face, the lower maxillae and part of the vault, and v2 draws only the cranial bones in it.
Here every bone of the Z-Anatomy model is drawn: the CT's own bone wherever the scan reaches, and beyond it the Z-Anatomy
model fitted onto this CT, joined so that the seam does not show.

  pipeline/.venv/bin/python -I -W ignore pipeline/skullbase_v3_skull.py      (before skullbase_v3_approach.py)

How:
  1. The Z-Anatomy model is fitted onto the CT's bone as v2 fits it (skullbase_ct.fit: a similarity by ICP, then a smooth
     non-rigid warp), but with the block that the scan's defacing blanked out in front of the orbits (blanked_block())
     counted as outside the scan (open_fit()), and carried into v2's frame. (v2's own fit is still made: the lines at the
     end are carried by it.)
  2. Its face is fitted again on its own: the whole-skull fit scales the model to the cranium, and this patient's face
     is larger than the model's would then be. The model's facial bones (FACE_BONES), where they lie in the scan, are
     fitted onto the CT's bone there by an affine map held close to a rotation (trimmed ICP, FACE_PAIR_MM, the ridge
     FACE_RIDGE), and that correction is spread smoothly (Gaussian, FACE_SIGMA_MM) from the face onto the rest, fading
     with distance, so the face continues past the scan's edge where the CT's face does.
     Near the scan's edge (here and below the blanked block's edge too) it is then fitted again, more finely: its points within EDGE_FIT_MM inside the edge are drawn onto
     the CT's bone surface there (skullbase_ct.nonrigid at EDGE_SIGMAS, pairs within EDGE_NEAR_MM), and that local
     correction carries on, fading, past the edge. So where the scan stops, the model continues the CT's own surface.
  3. The bones are rasterised on the CT's 0.5 mm grid, extended to hold them, with a soft edge like the CT's mask (each
     voxel near a bone's surface occupied by 0.5 minus its signed distance to it), so the model's part shows no grid
     steps (solid where the mesh is closed, a SHELL_MM shell where it is not). The sign needs each mesh wound outward: a
     closed one that encloses a negative volume is turned first (eight of Z-Anatomy's are inside out, seven left bones
     and the vomer, listed in the report as "turned"; filled as they stood, the band round their surface came out the
     wrong way round: bone just outside it, in steps, and none just inside it). Where the nearest point of the surface lies on an edge or a corner, the side is read from the mean normal
     there, not from whichever of its faces was sampled last (which left crumbs along sharp edges, at the nasal bones).
  4. One bone field on that grid: the CT's bone mask inside the scan, the fitted model outside it and in the blanked
     block, the CT giving way to the model over the last BLEND_MM before either edge (its own solid bone only at the
     scan's edge, and not there where the model covers it on both faces: covered()). The face (FACE_BONES) is the fitted model throughout, in the scan
     too: this CT resolves the thin facial bones (the orbital floors, the walls of the maxillary sinuses) only as beads,
     and its rule-drawn sinus walls as one-voxel shells, which mesh as a terraced sheet. Every voxel goes to the face or
     the cranium by the nearest bone of the fitted model, and the two are blended across that boundary (the sutures)
     over SEAM_MM. Its surface is taken exactly as v2 takes the CT's (level,
     smoothing, face density, baked shading), so the CT's part and the model's part are one surface.
     v2's bone mask is hard voxels (its rule-drawn bone, the walls around enclosed air and the plates closing the orbital
     roofs, one-voxel shells), which mesh as terraces where a surface runs gently sloping across the grid (the forehead,
     the front wall of the frontal sinus under the brow). Here it is softened: the CT's bone by a Gaussian of CT_SOFT_MM
     rescaled by CT_GAIN, the rule-drawn bone by WALL_SOFT_MM and WALL_GAIN, so a plate one voxel thick keeps its surface
     and thick bone moves by about a tenth of a millimetre. On the skull's outer surface (within OUTER_MM of the head's
     bone envelope, its holes closed over ENVELOPE_MM) the rule-drawn walls are not this patient's surface but ridges and
     a shelf over the frontal sinus (the walls v2 drew round the blanked block, taking it for enclosed air, are dropped
     altogether after the fits): there, and within PATCH_REACH_MM of them, the fitted model stands in for the CT,
     blended in over PATCH_MM. Inside the scan the CT's own solid bone (above K.BONE_HU on the CT) never gives way to it:
     where the patch acts, the field is at least the CT's own softened field wherever that bone is solid (the smaller of
     the CT's field and its solid bone softened as the CT's bone is, solid_ct, faded by the scan-edge blend alone), so
     the CT's solid bone shows there with the CT's own surface, and where the patch does not act nothing changes (while
     the walls round the blanked block were still drawn, the patch had dropped the CT's cortical bone with them where the
     model has none: the left lateral orbital wall and pterion, a strip across the frontal bone, the right lateral
     orbital rim, both mastoids: about 5.7 ml, December 2026). Beside the blanked block the CT's thin bone (170 to 400 HU)
     stays too, along the cranial cavity's wall.
     After the face is split off, some of the scan's own cranial bone is still not drawn: beside the sutures, where the
     face's fitted model stands in for it, and over the last BLEND_MM inside the scan's edge, where the CT gives way.
     scan_bone() lays part of it back: where it closes an opening of the skull drawn so far (the left greater sphenoid
     wing, the floor under the sphenoid sinus), and, beside the scan's air cells near its edge (both mastoids), up to the
     scan's edge. Then join_beside_block() fills by rule the narrow gap between the model's bone and the CT's beside the
     blanked block, at both temples (the CT shows soft tissue there: a drawn join).
     The blanked block took the brow ridges, the glabella and the front of the orbital rims. With DRAWN_BROW the fitted
     model's brow is brought out to meet the CT's bone at the cut (skullbase_v3_brow.py) and this step is run once more
     with it: a generic model's brow, not this person's. The space left behind it is not a frontal sinus.
     Two corrections near the nerves of the cavernous sinus (the audit of November 2026, finding MB-06: the maxillary
     and abducens nerves lay 50 to 70 % and 25 to 30 % under the bone drawn here):
       inside the cavernous sinuses (as skullbase_v3_cavernous.py draws them, grown THIN_SINUS_GROW_MM) the CT's
       thin-bone rule (skullbase_ct.bone_mask: 170 to 400 HU next to bone counts as bone) is dropped: there those
       voxels are the contrast-filled venous blood (about 220 HU here), not bone;
       the courses that must lie clear of the bone drawn here (CLEAR_COURSES: V2, VI and, since it is kept off the
       carotid, III; and the petrosal sinuses, which skullbase_v3_petrosal.py seats off v2's thinner bone) are carved
       out of the field, each tube with a
       margin, but never within CLEAR_AIR_MM of air the bone encloses or the CT shows (a sinus they pass keeps its wall,
       the sphenoid sinus too, which opens into the nose). Where the bone
       is thick the nerve then runs in a canal (V2 in the foramen rotundum), where it is thin in a groove.
     Both read those structures from the cavernous and petrosal steps' last run (skullbase_v3.py,
     skullbase_v3_cavernous.py, which come after this step). They are drawn on the CT, not on this skull, so after a
     change that moves them this step runs again (then skullbase_v3_approach.py and the v3 chain);
     skullbase_v3_clearance.py's check of the courses against the bone drawn here fails until it has.
  5. That surface is split into bones by the nearest bone of the fitted model (as v2 splits the CT's).
It also carries Z-Anatomy vessels v2 leaves out (FITTED_LINES: the anterior inferior cerebellar arteries, which TopBrain
labels in other cases but not in this one, and the superior cerebellar arteries, of which it labels only the first
centimetre) into the frame by the same fit: each point moved as the model's bone around it
moved (a Gaussian-weighted mean of the bone's displacements within LINE_SIGMA_MM; these vessels run within a few
centimetres of the petrous bone and the clivus).
Writes pipeline/data/build/skullbase-v3/skull.json (bones {name: verts, tris, ao}, each bone's share beyond the scan,
the fitted lines {name: {runs}} as v2's export has them, the fit report) and skull_bone.npz (the bone field and its affine, in v2's frame: skullbase_v3_approach.py cuts its
craniotomies out of it).
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import skullbase_ct as K  # noqa: E402
from build import isosurface  # noqa: E402
from meshcheck import orient_outward, signed_volume  # noqa: E402

CT_BUILD = ROOT / "data" / "build" / "skullbase-ct"
ZEXPORT = ROOT / "data" / "build" / "skullbase" / "export.json"
BUILD = ROOT / "data" / "build" / "skullbase-v3"
STEP = K.GRID_MM
EDGE_FIT_MM = 25.0          # the model is fitted again onto the CT's bone within this inside the scan's edge ...
EDGE_NEAR_MM = 4.0          # ... each of its points paired with CT bone within this ...
EDGE_SIGMAS = (12.0, 7.0, 4.0)   # ... at these scales (mm), the correction fading past the edge over about three times them
EDGE_SKIP_MM = 1.0          # (the CT's surface this close to the edge is the scan's cut, not bone surface)
FACE_BONES = ("Maxilla", "Zygomatic bone", "Nasal bone", "Lacrimal bone", "Palatine bone", "Vomer", "Inferior nasal concha bone")
FACE_PAIR_MM = (10.0, 7.0, 5.0, 4.0)   # the face's ICP: pairs within these (mm), coarse to fine, 10 rounds each
FACE_RIDGE = 0.2            # ... its linear part held towards a rotation by this share of the points' spread
FACE_SIGMA_MM = 20.0        # ... and spread from the face with a Gaussian this wide
SEAM_MM = 1.5               # the face's model and the cranium's CT blended across the sutures with a Gaussian this wide
CT_SOFT_MM = 0.5            # the CT's bone softened by a Gaussian this wide ...
CT_GAIN = 1.4               # ... and rescaled by this (a one-voxel plate still reaches the surface level)
WALL_SOFT_MM = 0.75         # the CT's rule-drawn walls and plates softened by a Gaussian this wide ...
WALL_GAIN = 2.0             # ... and rescaled by this (a 1 mm wall peaks near 1 again)
OUTER_MM = 3.0              # the rule-drawn walls this close to the skull's outer surface are replaced by the model ...
ENVELOPE_MM = 20.0          # ... the surface taken from the bone with gaps up to twice this closed (the orbits, the nose) ...
PATCH_REACH_MM = 5.0        # ... and in this much around them (the CT's beads of thin bone next to them go too) ...
PATCH_MM = 2.0              # ... blended in with a Gaussian this wide
BLEND_MM = 6.0              # the CT gives way to the model over this, inside the edge
PAD_MM = 6.0                # the grid is extended this far beyond the fitted model
DRAWN_BROW = True           # the model's brow brought out to the CT's bone at the defacing's cut (skullbase_v3_brow.py);
                            # False: left where the fits put it, behind a ledge of the CT's bone over both orbits. The
                            # skull and the cards follow this switch; the methods page's sentences on the brow do not
                            # (src/ui/skullbase-pages.ts): change them by hand with it
SHELL_MM = 1.0              # a bone mesh that is not closed is drawn as a shell this thick
FACES = 720_000             # the whole skull's surface after decimation (v2: 640,000 for the cranial bones in the scan)
SINUSES = ("Sinus of frontal bone", "Sinus of sphenoid bone")
FITTED_LINES = ["Anterior inferior cerebellar artery.r", "Anterior inferior cerebellar artery.l",
                "Superior cerebellar artery.r", "Superior cerebellar artery.l"]
LINE_SIGMA_MM = 8.0         # a line point moves as the model's bone within about twice this moved
THIN_SINUS = "tb_cavernous_sinus"   # inside these (skullbase_v3_cavernous.py), grown by ...
THIN_SINUS_GROW_MM = 1.5    # ... this, the CT's thin-bone rule does not make bone (the venous blood's contrast)
# the courses kept clear of the bone drawn here (their files as the v3 chain wrote them): a margin (mm) round each tube
CLEAR_COURSES = {"tb_maxillary_nerve_v2": 0.5, "tb_abducens_nerve_vi": 0.5,
                 # (the oculomotor nerve: on this CT's left it passes between the back of the carotid's label and the
                 # posterior clinoid, where the skull drawn here is thicker than the CT's bone; kept off the artery, 4 %
                 # of its tube lay up to 1 mm under the clinoid's surface)
                 "tb_oculomotor_nerve_iii": 0.3,
                 "sb_superior_petrosal_sinus": 0.3, "sb_inferior_petrosal_sinus": 0.3}   # (skullbase_v3_petrosal.GAP_MM)
CLEAR_AIR_MM = 1.0          # ... never carved within this of air the bone encloses (else the maxillary sinus opens) ...
CLEAR_CT_AIR_HU = K.SINUS_AIR_HU   # ... nor of air this CT itself shows (below this, in the scan): the sphenoid sinus opens
                            # into the nose, so the bone does not enclose it, and the nerves' tubes opened its thin lateral
                            # wall (the rotundum check of 14 December 2026: the abducens and maxillary nerves, right)
CLEAR_NOTE_START = "The skull is carved round it"


def frame_affine(a: np.ndarray, R: np.ndarray, fossa: np.ndarray) -> np.ndarray:
    """A scanner-RAS grid affine carried into v2's frame (a point p is at (p - fossa) @ R there)."""
    f = a.copy()
    f[:3, :3] = R.T @ a[:3, :3]
    f[:3, 3] = (a[:3, 3] - fossa) @ R
    return f


def edge_distance(shape: tuple, ijk: np.ndarray) -> np.ndarray:
    """Distance (mm) of grid points (indices on the CT's grid) to the scan's edge: positive inside, negative outside."""
    n = np.array(shape) - 1
    d = np.minimum(ijk, n - ijk).min(1)
    return d * STEP


def edge_grid(shape: tuple) -> np.ndarray:
    """edge_distance for every point of a grid of that shape (mm, float32), from three 1-D distances."""
    d = [np.minimum(np.arange(n), n - 1 - np.arange(n)).astype(np.float32) * STEP for n in shape]
    return np.minimum(np.minimum(d[0][:, None, None], d[1][None, :, None]), d[2][None, None, :])


def envelope(solid: np.ndarray, pad: int = 0) -> np.ndarray:
    """The skull's outline with its openings bridged: solid (the bone and the cranial cavity) closed over ENVELOPE_MM, which
    shuts the orbits and the nose, then filled. pad: voxels of air added round the grid for the closing (without them the
    closing reaches the grid's edge wherever the bone lies within ENVELOPE_MM of it)."""
    r = ENVELOPE_MM / STEP
    closed = ndimage.distance_transform_edt(~np.pad(solid, pad)) <= r                     # dilated ...
    closed = ndimage.distance_transform_edt(closed) > r                                   # ... and eroded by r
    return ndimage.binary_fill_holes(closed[tuple(slice(pad, n + pad) for n in solid.shape)] | solid)


def outer_zone(bone: np.ndarray, cavity: np.ndarray) -> np.ndarray:
    """The voxels within OUTER_MM inside the skull's outer surface: the envelope of the bone and the cranial cavity near
    the outside: the cavity and the sinuses are inside it."""
    env = envelope(bone | cavity)
    return env & (ndimage.distance_transform_edt(env) <= OUTER_MM / STEP)


def params_hash() -> str:
    """The whole-skull fits' inputs (v2's fit depends on nothing set here; open_fit() does, see there)."""
    h = hashlib.sha1()
    for p in (CT_BUILD / "bone.npz", CT_BUILD / "frame.npz", ZEXPORT, ROOT / "skullbase_ct.py"):
        h.update(hashlib.sha1(p.read_bytes()).digest())
    return h.hexdigest()[:16]


def fitted_model(ex: dict, p: np.ndarray, a: np.ndarray, R: np.ndarray, fossa: np.ndarray) -> tuple[dict, dict]:
    """Step 1: every Z-Anatomy bone fitted onto the CT (v2's fit), in v2's frame. Cached by its inputs."""
    cache = BUILD / f"skull_fit_{params_hash()}.npz"
    if cache.exists():
        c = np.load(cache, allow_pickle=False)
        return {n: c[f"v_{i}"] for i, n in enumerate(json.loads(str(c["names"])))}, json.loads(str(c["report"]))
    s, Rz, t, warp, rep = K.fit(ex, K.surface_points(p, a))
    out = {}
    for n, b in ex["bones"].items():
        v = np.array(b["verts"], float)
        out[n] = (warp(s * v @ Rz.T + t) - fossa) @ R
    names = list(out)
    np.savez(cache, names=json.dumps(names), report=json.dumps(rep), **{f"v_{i}": out[n] for i, n in enumerate(names)})
    return out, rep


def blanked_block(p: np.ndarray, walls: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """The block the CT's defacing blanked out, on the CT's grid: the largest connected piece of the fill (the scan's most
    common stored value); each voxel's distance to it on edge_distance's footing (mm: 0 at the first voxel outside it,
    negative inside); and which of the rule-drawn walls (walls) v2 drew round it alone, taking it for enclosed air (a wall
    voxel belongs to the kind of air with the larger share of it)."""
    ct, a = K.load_ct()
    vals, counts = np.unique(ct, return_counts=True)
    fill = ct == vals[counts.argmax()]
    lab, _ = ndimage.label(fill)
    size = np.bincount(lab.ravel())
    size[0] = 0
    fill = lab == size.argmax()
    del lab
    zooms = np.sqrt((a[:3, :3] ** 2).sum(0))
    air = K.enclosed_air(ct, zooms)
    drawn_walls = K.sinus_walls(ct, np.asanyarray(nib.load(K.LABELS).dataobj).astype(np.uint8), zooms)
    it = max(1, int(round(K.SINUS_SHELL_MM / float(zooms.min()))))
    only = drawn_walls & ndimage.binary_dilation(air & fill, iterations=it) & ~ndimage.binary_dilation(air & ~fill, iterations=it)
    every = K.resample(drawn_walls.astype(np.float32), a, K.GRID_MM, 1)[0]
    others = K.resample((drawn_walls & ~only).astype(np.float32), a, K.GRID_MM, 1)[0]
    round_it = walls & (np.load(CT_BUILD / "bone_raw.npz")["b"].astype(np.float32) > 0.5) & (every - others > others)
    del air, drawn_walls, only, every, others
    scale = (np.array(ct.shape) - 1) / (np.array(p.shape) - 1)
    block = fill[np.ix_(*[np.rint(np.arange(n) * k).astype(int) for n, k in zip(p.shape, scale)])]
    mm = np.where(block, -ndimage.distance_transform_edt(block) * STEP, ndimage.distance_transform_edt(~block) * STEP - STEP)
    return block, mm.astype(np.float32), round_it


def open_fit(ex: dict, p: np.ndarray, a: np.ndarray, R: np.ndarray, fossa: np.ndarray, block_mm: np.ndarray) -> tuple[dict, dict]:
    """Step 1 with the blanked block outside the scan: v2's fit (skullbase_ct.fit, its scales and distances) without the CT's
    points at the block's cut (within EDGE_SKIP_MM), and with no pair for the model's points that lie in the block (they
    follow their neighbours). v2's own fit pairs the model's face with the bone behind the cut, which squashed the
    maxillae to about half their depth. v2 keeps that fit, and so do the lines and the PICA it carries (fitted_model).
    The cache's name says nothing of blanked_block()'s rule, of EDGE_SKIP_MM or of the numbers below: delete
    skull_open_fit_*.npz after changing one of them."""
    cache = BUILD / f"skull_open_fit_{params_hash()}.npz"
    if cache.exists():
        c = np.load(cache, allow_pickle=False)
        return {n: c[f"v_{i}"] for i, n in enumerate(json.loads(str(c["names"])))}, json.loads(str(c["report"]))
    inv = np.linalg.inv(a)
    to_block = lambda P: ndimage.map_coordinates(block_mm, nib.affines.apply_affine(inv, P).T, order=1, mode="constant", cval=99.0)   # noqa: E731
    pts = K.surface_points(p, a, 10 ** 9)
    pts = pts[to_block(pts) > EDGE_SKIP_MM]
    pts = pts[:: max(1, len(pts) // 60000)]
    s, Rz, t, _, _ = K.fit(ex, pts)
    z = s * K.zanatomy_points(ex, K.FIT_BONES) @ Rz.T + t
    warp, tree, moved = K.Warp(), cKDTree(pts), z[:: max(1, len(z) // 40000)]
    start = moved.copy()
    for sigma in (24.0, 14.0, 9.0, 6.0):        # (skullbase_ct.nonrigid's scales, steps and pair distance)
        cell = np.floor(moved / (sigma / 3)).astype(np.int64)
        ctrl = moved[np.sort(np.unique(cell, axis=0, return_index=True)[1])].copy()
        for _ in range(6):
            d, j = tree.query(ctrl)
            ok = ((d < 6.0) & (to_block(ctrl) > EDGE_SKIP_MM)).astype(float)
            m, w = K.gauss(ctrl, ctrl, 0.5 * (pts[j] - ctrl) * ok[:, None], sigma, ok)
            m = m / np.maximum(w, 1e-9)[:, None]
            m[w < 1e-6] = 0
            warp.levels.append((ctrl.copy(), m, sigma))
            ctrl = ctrl + m
        moved = warp(start)
    d0, d1 = tree.query(z)[0], tree.query(warp(z))[0]
    rep = {"scale": round(s, 3), "similarityMedianMm": round(float(np.median(d0)), 2), "similarityP90Mm": round(float(np.percentile(d0, 90)), 2),
           "warpedMedianMm": round(float(np.median(d1)), 2), "warpedP90Mm": round(float(np.percentile(d1, 90)), 2)}
    out = {n: (warp(s * np.array(b["verts"], float) @ Rz.T + t) - fossa) @ R for n, b in ex["bones"].items()}
    names = list(out)
    np.savez(cache, names=json.dumps(names), report=json.dumps(rep), **{f"v_{i}": out[n] for i, n in enumerate(names)})
    return out, rep


def carry_lines(ex: dict, model: dict) -> dict:
    """FITTED_LINES carried by the fit (the model's bone vertices before and after it: their displacement, interpolated)."""
    src = np.vstack([np.array(ex["bones"][n]["verts"], float) for n in model if n in ex["bones"]])
    dst = np.vstack([model[n] for n in model if n in ex["bones"]])
    sub = slice(None, None, max(1, len(src) // 60000))
    src, disp = src[sub], (dst - np.vstack([np.array(ex["bones"][n]["verts"], float) for n in model if n in ex["bones"]]))[sub]
    out = {}
    for name in FITTED_LINES:
        runs = []
        for r in ex["lines"][name]["runs"]:
            R = np.array(r, float)
            num, wsum = K.gauss(R[:, :3], src, disp, LINE_SIGMA_MM)
            runs.append(np.c_[R[:, :3] + num / np.maximum(wsum, 1e-9)[:, None], R[:, 3:]].round(3).tolist())
        out[name] = {"kind": ex["lines"][name].get("kind"), "runs": runs, "fitted": True}
    return out


def is_face(name: str) -> bool:
    return name.rsplit(".", 1)[0] in FACE_BONES if name.endswith((".l", ".r")) else name in FACE_BONES


def fit_face(model: dict, names: list, ct_pts: np.ndarray, inside) -> tuple:
    """Step 2: the model's face fitted onto the CT's: an affine map (ridge towards a rotation) by trimmed ICP, spread as a
    smooth displacement (a Warp level). Pairs both ways: each point of the CT's facial bone with the nearest point of the
    model's face (wherever that lies: the CT's face reaching the scan's edge pulls the model's face out past it), and each
    point of the model's face that lies in the scan with the nearest CT bone. Fitting only the model's points in the scan
    would pull the face into it, where more of them find bone. Returns (warp, report)."""
    X = np.vstack([model[n] for n in names if is_face(n)])
    X = X[:: max(1, len(X) // 20000)]
    allz = np.vstack([model[n] for n in names])
    lab = np.concatenate([np.full(len(model[n]), is_face(n)) for n in names])
    _, j = cKDTree(allz).query(ct_pts)
    C = ct_pts[lab[j] & (cKDTree(X).query(ct_pts)[0] < FACE_PAIR_MM[0] * 2)]     # the CT's facial bone
    C = C[:: max(1, len(C) // 20000)]
    ct_tree = cKDTree(C)
    A, t = np.eye(3), np.zeros(3)

    def residual(A, t):
        Y = X @ A.T + t
        d1 = cKDTree(Y).query(C)[0]
        d2 = ct_tree.query(Y[inside(Y)])[0]
        return np.r_[d1, d2]
    r0 = residual(A, t)
    for pair in FACE_PAIR_MM:
        for _ in range(10):
            Y = X @ A.T + t
            d1, j1 = cKDTree(Y).query(C)
            ok = inside(Y)
            d2, j2 = ct_tree.query(Y[ok])
            src = np.vstack([X[j1[d1 < pair]], X[ok][d2 < pair]])
            dst = np.vstack([C[d1 < pair], C[j2[d2 < pair]]])
            mx, my = src.mean(0), dst.mean(0)
            Xc, Yc = src - mx, dst - my
            lam = FACE_RIDGE * (Xc ** 2).sum() / 3
            U, _, Vt = np.linalg.svd(A)       # the linear part held towards its nearest rotation (Procrustes) by the ridge
            Rn = U @ Vt
            A = np.linalg.solve(Xc.T @ Xc + lam * np.eye(3), Xc.T @ Yc + lam * Rn.T).T
            t = my - mx @ A.T
    r1 = residual(A, t)
    warp = K.Warp()
    cell = np.floor(X / (FACE_SIGMA_MM / 3)).astype(np.int64)
    _, first = np.unique(cell, axis=0, return_index=True)
    ctrl = X[np.sort(first)]
    warp.levels.append((ctrl, ctrl @ A.T + t - ctrl, FACE_SIGMA_MM))
    lim = FACE_PAIR_MM[-1]
    rep = {"ctPoints": int(len(C)), "medianBeforeMm": round(float(np.median(r0[r0 < lim])), 2), "withinBefore": round(float(np.mean(r0 < lim)), 3),
           "medianAfterMm": round(float(np.median(r1[r1 < lim])), 2), "withinAfter": round(float(np.mean(r1 < lim)), 3),
           "scales": [round(float(x), 3) for x in np.linalg.svd(A, compute_uv=False)],
           "shiftMm": [round(float(x), 1) for x in (X @ A.T + t - X).mean(0)]}
    return warp, rep


def watertight(V: np.ndarray, T: np.ndarray) -> bool:
    """Whether a mesh encloses a volume (duplicate vertices merged first)."""
    import trimesh
    return trimesh.Trimesh(V, T, process=True).is_watertight


def side_normals(V: np.ndarray, T: np.ndarray, tri: np.ndarray, fn: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The normals that tell a mesh's inside from its outside at its corners and edges, where the nearest face's own
    normal can point the wrong way (a sharp edge): at a corner the mean of the faces' normals there, each weighted by its
    angle, at an edge the mean of its two faces' (the angle-weighted pseudonormals of Baerentzen and Aanaes, IEEE TVCG
    2005). V, T: the mesh (vertices at one place counted as one); tri: its triangles' corners, fn: their unit normals.
    Returns the unit normals per triangle's corner (n, 3, 3) and per triangle's edge (n, 3, 3; edge c runs from corner c
    to the next)."""
    unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-12)  # noqa: E731
    _, same = np.unique(np.round(V, 5), axis=0, return_inverse=True)
    M = same.ravel()[T]
    nv = int(M.max()) + 1
    corner = np.zeros((nv, 3))
    for c in range(3):
        p, q = unit(tri[:, (c + 1) % 3] - tri[:, c]), unit(tri[:, (c + 2) % 3] - tri[:, c])
        np.add.at(corner, M[:, c], np.arccos(np.clip((p * q).sum(1), -1, 1))[:, None] * fn)
    e = np.sort(np.stack([M[:, [0, 1]], M[:, [1, 2]], M[:, [2, 0]]], 1), 2).astype(np.int64)
    key = e[..., 0] * nv + e[..., 1]
    _, k = np.unique(key, return_inverse=True)
    k = k.reshape(key.shape)
    edge = np.zeros((int(k.max()) + 1, 3))
    for c in range(3):
        np.add.at(edge, k[:, c], fn)
    return unit(corner)[M], unit(edge)[k]


def rasterise(V: np.ndarray, T: np.ndarray, inv: np.ndarray, shape: tuple) -> tuple[np.ndarray, tuple]:
    """A bone mesh, wound outward, as an occupancy (0..1) on the grid, with a soft edge like the CT's mask (whose bone is
    partial volume), not the grid's steps: each voxel near the surface is occupied by 0.5 minus its signed distance to the
    surface (in voxels; the sign from the face's normal, at its edges and corners side_normals), clipped; voxels further
    inside are 1. A closed mesh is solid (filled); an open one a shell SHELL_MM thick around its surface. Returns the
    occupancy in the mesh's own box of the grid and that box (slices)."""
    ijk = nib.affines.apply_affine(inv, V)
    lo = np.maximum(np.floor(ijk.min(0)).astype(int) - 4, 0)
    hi = np.minimum(np.ceil(ijk.max(0)).astype(int) + 5, shape)
    box = tuple(slice(x, y) for x, y in zip(lo, hi))
    tri = ijk[T] - lo
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    corner_n, edge_n = side_normals(V, T, tri, fn)
    # the surface sampled at a third of a voxel, each point with its face's normal (at an edge or a corner: the mean there)
    edge = np.linalg.norm(tri - np.roll(tri, 1, axis=1), axis=2).max(1)
    k = np.maximum(1, np.ceil(edge * 3).astype(int))
    pts, nrm = [], []
    for n in np.unique(k):
        sel = np.nonzero(k == n)[0]
        u, w = np.meshgrid(np.arange(n + 1), np.arange(n + 1), indexing="ij")
        ok = u + w <= n
        bc = np.c_[u[ok], w[ok]] / n
        t3 = tri[sel]
        q = t3[:, None, 0] + bc[None, :, :1] * (t3[:, None, 1] - t3[:, None, 0]) + bc[None, :, 1:] * (t3[:, None, 2] - t3[:, None, 0])
        pts.append(q.reshape(-1, 3))
        nn = np.repeat(fn[sel][:, None], len(bc), axis=1)
        a, c = u[ok], w[ok]                                 # (steps from corner 0 towards corner 1 and towards corner 2)
        for on, k_e in ((c == 0, 0), (a + c == n, 1), (a == 0, 2)):
            nn[:, on] = edge_n[sel, k_e][:, None]
        for on, k_c in (((a == 0) & (c == 0), 0), (a == n, 1), (c == n, 2)):
            nn[:, on] = corner_n[sel, k_c][:, None]
        nrm.append(nn.reshape(-1, 3))
    pts, nrm = np.vstack(pts), np.vstack(nrm)
    m = np.zeros(hi - lo, bool)
    q = np.rint(pts).astype(int)
    q = q[((q >= 0) & (q < m.shape)).all(1)]
    m[tuple(q.T)] = True
    closed = watertight(V, T)
    near = ndimage.binary_dilation(m, iterations=3 if closed else 3 + int(np.ceil(SHELL_MM / STEP)))
    idx = np.argwhere(near)
    d, j = cKDTree(pts).query(idx)
    sd = ((idx - pts[j]) * nrm[j]).sum(1)                   # signed distance, voxels (positive outside)
    sd = np.where(d > 1.5, np.sign(sd) * d, sd)             # far from the nearest sample: its distance, with the side
    occ = np.zeros(m.shape, np.float32)
    if closed:
        # filled from a surface thickened by a voxel, so small gaps between samples do not let the filling leak (the
        # surface's own voxels take the soft edge below)
        occ[ndimage.binary_fill_holes(ndimage.binary_closing(ndimage.binary_dilation(m), iterations=2))] = 1.0
        occ[tuple(idx.T)] = np.clip(0.5 - sd, 0, 1)
    else:
        half = SHELL_MM / STEP / 2
        occ[tuple(idx.T)] = np.clip(0.5 + half - np.abs(sd), 0, 1)
    return occ, box


def soften(p: np.ndarray, walls: np.ndarray) -> np.ndarray:
    """The CT's bone mask as the field draws it: its own bone and its rule-drawn walls softened and rescaled."""
    return np.maximum(np.clip(ndimage.gaussian_filter(p, CT_SOFT_MM / STEP) * CT_GAIN, 0, 1),
                      np.clip(ndimage.gaussian_filter(walls.astype(np.float32), WALL_SOFT_MM / STEP) * WALL_GAIN, 0, 1))


def ct_on_grid(shape: tuple) -> tuple[np.ndarray, np.ndarray]:
    """The raw CT on the CT's grid: its HU as thin_rule_out_of_sinuses reads them (ndimage.map_coordinates, linear), and
    whether the voxel nearest a grid point is blanked (the defacing's fill: the scan's most common stored value)."""
    ct, _ = K.load_ct()
    scale = (np.array(ct.shape) - 1) / (np.array(shape) - 1)
    hu = np.empty(shape, np.float32)
    for i in range(shape[0]):       # (a plane at a time: the whole grid's coordinates at once would be 0.7 GB)
        idx = np.indices((1,) + tuple(shape[1:]), dtype=np.float32).reshape(3, -1) + np.array([[i], [0], [0]])
        hu[i] = ndimage.map_coordinates(ct, idx * scale[:, None], order=1, mode="nearest").reshape(shape[1:])
    vals, counts = np.unique(ct, return_counts=True)
    near = [np.rint(np.arange(n) * k).astype(int) for n, k in zip(shape, scale)]
    return hu, ct[np.ix_(*near)] == vals[counts.argmax()]


def soften_solid(solid: np.ndarray) -> np.ndarray:
    """Solid bone (a mask) softened as the CT's bone is (CT_SOFT_MM, CT_GAIN, clipped to 0..1)."""
    return np.clip(ndimage.gaussian_filter(solid.astype(np.float32), CT_SOFT_MM / STEP) * CT_GAIN, 0, 1)


def thin_rule_out_of_sinuses(b: np.ndarray, p: np.ndarray, walls: np.ndarray, a_f: np.ndarray) -> dict:
    """In the cavernous sinuses (THIN_SINUS, grown THIN_SINUS_GROW_MM), the voxels that only the CT's thin-bone rule made
    bone (in the mask, under BONE_HU on the CT) taken out of the softened field b (in place, on the CT's grid; the rest
    of the field as before). Returns the report."""
    from glb import read_glb_full
    f = BUILD / f"{THIN_SINUS}.glb"
    if not f.exists():
        return {"note": f"{THIN_SINUS}.glb not built: run again after skullbase_v3_cavernous.py"}
    inv_f = np.linalg.inv(a_f)
    cs = np.zeros(p.shape, bool)
    for nd in read_glb_full(f).values():
        occ, box = rasterise(nd["positions"], nd["indices"], inv_f, p.shape)
        cs[box] |= occ >= 0.5
    grow = int(round(THIN_SINUS_GROW_MM / STEP))
    nz = np.argwhere(cs)
    lo = np.maximum(nz.min(0) - grow - 12, 0)               # (a margin for the dilation and the Gaussians)
    hi = np.minimum(nz.max(0) + grow + 13, p.shape)
    box = tuple(slice(x, y) for x, y in zip(lo, hi))
    csb = ndimage.binary_dilation(cs[box], iterations=grow)
    # the CT's values on the grid, as skullbase_ct.resample puts them there (ndimage.zoom, linear, grid_mode off)
    ct, _ = K.load_ct()
    scale = (np.array(ct.shape) - 1) / (np.array(p.shape) - 1)
    idx = np.indices(hi - lo, dtype=np.float32).reshape(3, -1) + lo[:, None]
    hu = ndimage.map_coordinates(ct, idx * scale[:, None], order=1, mode="nearest").reshape(hi - lo)
    del ct, idx
    pb = p[box]
    thin = (pb >= 0.5) & (hu < K.BONE_HU) & csb
    lean = np.where(thin, 0.0, pb).astype(np.float32)
    delta = soften(lean, walls[box]) - soften(pb, walls[box])      # (the same box both ways: its edges cancel)
    b[box] += delta
    return {"sinusGrowMm": THIN_SINUS_GROW_MM, "droppedMl": round(float(thin.sum()) * STEP ** 3 / 1000, 2),
            "medianHU": round(float(np.median(hu[thin])), 0) if thin.any() else None}


def drawn(field: np.ndarray) -> np.ndarray:
    """The voxels inside the surface drawn from the field (as isosurface smooths it)."""
    return ndimage.gaussian_filter(field, 0.6) >= K.SURFACE_LEVEL


def surface_distance(field: np.ndarray) -> np.ndarray:
    """Each voxel's distance (voxels, positive outside) from the field's 0.5 surface; on its soft edge, what the field
    itself says."""
    bone = field > 0.5
    d = np.where(bone, 0.5 - ndimage.distance_transform_edt(bone).astype(np.float32),
                 ndimage.distance_transform_edt(~bone).astype(np.float32) - 0.5)
    return np.where((field > 0.02) & (field < 0.98) & (np.abs(d) <= 1), 0.5 - field, d).astype(np.float32)


def cranium_of_scan(solid: np.ndarray, face: np.ndarray, zocc: np.ndarray) -> np.ndarray:
    """The part of the scan's solid bone that is the cranium's, not the face's (which is the fitted model throughout):
    all of it outside the face's zone (face: the voxels nearest a facial bone of the fitted model); in that zone, what the
    fitted face itself (zocc) does not cover, if it lies nearer the cranium's solid bone than the scan's bone the face
    covers, or no more than SEAM_MM further."""
    mm = lambda m: ndimage.distance_transform_edt(~m) * STEP  # noqa: E731
    cranium = solid & ~face
    covered = solid & face & (zocc > 0.5)
    return cranium | (solid & face & ~covered & ((mm(cranium) - mm(covered)) < SEAM_MM))


def closes_opening(before: np.ndarray, after: np.ndarray, inside: np.ndarray) -> np.ndarray:
    """The voxels of bone in `after` and not in `before` that close an opening: within BLEND_MM of the voxel, the space not
    drawn is one in `before` and falls into two or more in `after`, each with room for a ball of CLEAR_AIR_MM radius (not a
    dent between two bumps), one of those smaller than the largest at least partly inside the scan (`inside`)."""
    r = int(round(BLEND_MM / STEP))
    k = np.arange(-r, r + 1)
    ball = (k[:, None, None] ** 2 + k[None, :, None] ** 2 + k[None, None] ** 2) <= r * r
    room = np.pad(ndimage.distance_transform_edt(~after) * STEP >= CLEAR_AIR_MM, r)
    before, after, inside = np.pad(before, r), np.pad(after, r), np.pad(inside, r)      # (air round the grid)
    out = np.zeros(before.shape, bool)
    for v in np.argwhere(after & ~before):
        box = tuple(slice(x - r, x + r + 1) for x in v)
        spaces, n = ndimage.label(~after[box] & ball)
        if n < 2:
            continue
        was, _ = ndimage.label(~before[box] & ball)
        here = (spaces > 0) & (was == was[r, r, r]) & room[box]     # (what was one space with this voxel, and has room)
        parts = np.unique(spaces[here])
        if len(parts) > 1:
            largest = parts[np.argmax(np.bincount(spaces.ravel())[parts])]
            out[tuple(v)] = (here & inside[box] & (spaces != largest)).any()
    return out[tuple(slice(r, -r) for _ in range(3))]


def open_air_cells(bone: np.ndarray, field: np.ndarray, air: np.ndarray, sinuses: np.ndarray, a_x: np.ndarray) -> np.ndarray:
    """The scan's air cells that the skull drawn so far (bone, of this field) leaves joined to the air outside it, in
    practice the mastoids': the air the CT shows (air) within the skull's outline (envelope), of its separate spaces those
    with room for a ball of CLEAR_AIR_MM radius that do not meet a sinus the fitted model draws (sinuses). So the frontal
    sinus is left out: the scan's front is blanked there and has no front wall to give, and taking its cells in drew two
    grooves on the forehead over it (tried in December 2026). A cell can be open through the ear canal as well as through
    the missing wall, so this does not say that the wall beside it is open."""
    outline = envelope(bone | K.cavity((field > 0.5).astype(np.float32), a_x, STEP), int(ENVELOPE_MM / STEP) + 4)
    air = air & outline
    del outline
    space, _ = ndimage.label(air)
    cells = np.setdiff1d(np.unique(space[ndimage.distance_transform_edt(air) * STEP >= CLEAR_AIR_MM]),
                         np.r_[0, np.unique(space[sinuses & air])])
    outside, _ = ndimage.label(~bone)
    return np.isin(space, cells) & (outside == outside[0, 0, 0])


def scan_bone(field: np.ndarray, zocc: np.ndarray, face: np.ndarray, b: np.ndarray, solid: np.ndarray, air: np.ndarray,
              sinuses: np.ndarray, inside_mm: np.ndarray, a_x: np.ndarray, sl: tuple) -> tuple[np.ndarray, dict]:
    """More of the scan's own cranial bone (cranium_of_scan) laid into the field (in place, by maximum: bone is only added),
    after the face step, in two steps:
      1. where it closes an opening of the skull drawn so far (closes_opening), with the cranium's scan bone within
         CLEAR_AIR_MM of that; fading over the last BLEND_MM inside the scan's edge as the CT does everywhere;
      2. near the scan's edge (the last BLEND_MM), beside air cells left open to the outside (open_air_cells), without that
         fade: the cranium's scan bone not drawn yet within OUTER_MM of such a cell is drawn, and the scan's bone round it
         up to a height over the surface drawn so far that falls from the height there to nothing over BLEND_MM, so that no
         rim forms. This closes openings into the cells and also thickens the wall round them where it was closed (on the
         left, seen from the side, about 180 mm2 of the one and 560 mm2 of the other, by about 1 mm, at most 2.75 mm).
    The scan's bone is laid in as the CT's own softened field where its bone is solid (as `keep` in main()). No number of its
    own: BLEND_MM, CLEAR_AIR_MM, OUTER_MM, ENVELOPE_MM and SEAM_MM are borrowed, each from the use its comment gives.
    zocc: the fitted model on the grid; face: the voxels nearest a facial bone; b: the CT's softened field, solid: its
    solid bone, air: the air it shows, inside_mm: the distance to the scan's edge (these four on the CT's grid, sl in the
    field's); sinuses: the fitted model's. Returns the scan's bone laid in (on the CT's grid, 0 where none) and the report."""
    def full(m):
        out = np.zeros(field.shape, bool)
        out[sl] = m
        return out

    def lay(m):
        return np.minimum(soften_solid(m[sl]), b)
    ml = lambda m: round(float(m.sum()) * STEP ** 3 / 1000, 3)  # noqa: E731
    cranium = cranium_of_scan(full(solid), face, zocc)
    was = drawn(field)
    # 1. away from the edge: what closes an opening
    fade = np.clip(inside_mm / BLEND_MM, 0, 1)
    tried = field.copy()
    tried[sl] = np.maximum(tried[sl], fade * lay(cranium))
    closing = closes_opening(was, drawn(tried) | was, full(True))
    del tried
    laid = np.zeros(b.shape, np.float32)
    if closing.any():
        laid = fade * lay(cranium & (ndimage.distance_transform_edt(~closing) * STEP <= CLEAR_AIR_MM))
        field[sl] = np.maximum(field[sl], laid)
    del fade, closing
    first = drawn(field)
    closed_ml = ml(first & ~was)
    del was
    # 2. near the edge: over the open air cells
    cells = open_air_cells(first, field, full(air), sinuses, a_x)
    seed = np.zeros(field.shape, bool)
    if cells.any():
        seed = cranium & ~first & full(inside_mm < BLEND_MM) & (ndimage.distance_transform_edt(~cells) * STEP <= OUTER_MM)
    del cells
    if seed.any():
        d = surface_distance(field)
        # the seeds' height over the surface (voxels), the soft edge's reach with it, and its fall with distance from them
        # (a step at a time, the neighbourhood alternating between 18 and 6 voxels: nearly round)
        top = np.where(seed, np.maximum(d + 0.5, 0) + CT_SOFT_MM / STEP, 0).astype(np.float32)
        n = int(round(BLEND_MM / STEP))
        height, spread = top.copy(), top
        for i in range(1, n):
            spread = ndimage.grey_dilation(spread, footprint=ndimage.generate_binary_structure(3, 2 if i % 2 else 1))
            np.maximum(height, spread * (1 - i / n), out=height)
        del spread
        height = np.maximum(ndimage.gaussian_filter(height, CT_SOFT_MM / STEP), top)      # (never under the seeds' own)
        upto = np.where(height > 1e-3, np.clip(0.5 - (d - height), 0, 1), 0)[sl]          # (1e-3: the Gaussian's tail)
        del d, top, height
        near_edge = np.minimum(lay(cranium), upto).astype(np.float32)
        field[sl] = np.maximum(field[sl], near_edge)
        laid = np.maximum(laid, near_edge)
    now = drawn(field)
    return laid, {"closedMl": closed_ml, "atEdgeMl": ml(now & ~first), "seedsMl": ml(seed),
                  "solidStillNotDrawnMl": ml(solid & ~now[sl])}


def courses_to_clear() -> list:
    """CLEAR_COURSES as the v3 chain last wrote them: [(id, side, points every 0.1 mm, radius + margin there)]."""
    import skullbase_v3_cavernous as CAV
    out = []
    for sid, margin in CLEAR_COURSES.items():
        f = BUILD / f"{sid}.glb"
        if not f.exists():
            continue
        for s, (C, r) in sorted(CAV.centre_lines(f).items()):
            L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
            t = np.r_[np.arange(0, L[-1], 0.1), L[-1]]
            out.append((sid, s, np.stack([np.interp(t, L, C[:, k]) for k in range(3)], 1), np.interp(t, L, r) + margin))
    return out


def inside_share(field: np.ndarray, inv: np.ndarray, sid: str, side: str) -> float:
    """The share of a course's tube surface (its file) inside the surface drawn from the field (as isosurface smooths it)."""
    from glb import read_glb_full
    V = read_glb_full(BUILD / f"{sid}.glb")[side]["positions"]
    ijk = nib.affines.apply_affine(inv, V)
    lo = np.maximum(np.floor(ijk.min(0)).astype(int) - 4, 0)
    hi = np.minimum(np.ceil(ijk.max(0)).astype(int) + 5, field.shape)
    sm = ndimage.gaussian_filter(field[tuple(slice(x, y) for x, y in zip(lo, hi))], 0.6)
    return round(float(np.mean(ndimage.map_coordinates(sm, (ijk - lo).T, order=1) >= K.SURFACE_LEVEL)), 3)


def clear_courses(field: np.ndarray, a_x: np.ndarray, ct: np.ndarray | None = None, a_ct: np.ndarray | None = None) -> dict:
    """CLEAR_COURSES carved out of the field (in place): every voxel within a course's radius and margin taken out,
    with a soft edge a voxel wide, except within CLEAR_AIR_MM of air the bone encloses (its components other than the
    one outside, and the cranial cavity joined to it) or of air the CT shows (ct: its HU, a_ct: its voxels' affine in
    the frame; below CLEAR_CT_AIR_HU). Returns the report: per course and side, the share of its tube surface inside the
    drawn bone before and after, the bone carved (ml), and the voxels kept off each kind of air."""
    inv = np.linalg.inv(a_x)
    courses = courses_to_clear()
    if not courses:
        return {"note": "the courses are not built: run again after skullbase_v3_cavernous.py"}
    before = {(sid, s): inside_share(field, inv, sid, s) for sid, s, _, _ in courses}
    # the air the bone encloses (the field as isosurface smooths it): its components but the largest (the air outside
    # the head and the cranial cavity, joined through the foramen magnum)
    air = ndimage.gaussian_filter(field, 0.6) < K.SURFACE_LEVEL
    lab, _ = ndimage.label(air)
    del air
    outside = np.bincount(lab.ravel())[1:].argmax() + 1
    # each course's cut on its own box of the grid (a voxel near two courses: the deeper cut)
    cuts, rep = {}, {}
    for sid, s, P, R in courses:
        ijk = nib.affines.apply_affine(inv, P)
        pad = int(np.ceil(R.max() / STEP)) + 3
        lo = np.maximum(np.floor(ijk.min(0)).astype(int) - pad, 0)
        hi = np.minimum(np.ceil(ijk.max(0)).astype(int) + pad + 1, field.shape)
        idx = np.indices(hi - lo).reshape(3, -1).T + lo
        d, j = cKDTree(P).query(nib.affines.apply_affine(a_x, idx), distance_upper_bound=R.max() + 2 * STEP)
        near = np.isfinite(d)
        idx, cut = idx[near], np.clip((R[j[near]] - d[near]) / STEP + 0.5, 0, 1)
        box = tuple(slice(x, y) for x, y in zip(lo, hi))
        void = (lab[box] > 0) & (lab[box] != outside)
        off = (ndimage.distance_transform_edt(~void) * STEP <= CLEAR_AIR_MM)[tuple((idx - lo).T)] if void.any() else np.zeros(len(idx), bool)
        kept = off & (cut > 0)
        # (and the air the CT shows, on the box: outside the scan none)
        if ct is not None:
            X = nib.affines.apply_affine(np.linalg.inv(a_ct) @ a_x, np.indices(hi - lo).reshape(3, -1).T + lo)
            air = (ndimage.map_coordinates(ct, X.T, order=1, mode="constant", cval=0.0) < CLEAR_CT_AIR_HU).reshape(tuple(hi - lo))
            off_ct = (ndimage.distance_transform_edt(~air) * STEP <= CLEAR_AIR_MM)[tuple((idx - lo).T)] if air.any() else np.zeros(len(idx), bool)
        else:
            off_ct = np.zeros(len(idx), bool)
        kept_ct = off_ct & ~off & (cut > 0)
        cut[kept | kept_ct] = 0
        rep.setdefault(sid, {})[s] = {"marginMm": CLEAR_COURSES[sid], "insideBefore": before[(sid, s)],
                                      "carvedMl": round(float((field[tuple(idx.T)] * cut).sum()) * STEP ** 3 / 1000, 3),
                                      "keptOffAirVoxels": int(kept.sum()), "keptOffCtAirVoxels": int(kept_ct.sum())}
        for v, c in zip(map(tuple, idx[cut > 0]), cut[cut > 0]):
            cuts[v] = max(cuts.get(v, 0.0), float(c))
    del lab
    if cuts:
        idx = np.array(list(cuts))
        field[tuple(idx.T)] *= 1 - np.array(list(cuts.values()), np.float32)
    for sid, s, _, _ in courses:
        rep[sid][s]["insideAfter"] = inside_share(field, inv, sid, s)
    return rep


MEATUS_REACH_MM = 3.0       # the internal acoustic meatus' lumen taken within this of VII's and VIII's courses in it ...
MEATUS_PAST_MM = 1.0        # ... from the porus to this far past their drawn end (their end caps)


def widen_meatus(field: np.ndarray, a_x: np.ndarray, sl: tuple, soft: np.ndarray) -> dict:
    """The internal acoustic meatus drawn as wide as the CT's bone mask leaves it (in place). The field softens the
    CT's bone mask (soften: a Gaussian of CT_SOFT_MM, rescaled by CT_GAIN so that a one-voxel plate keeps its surface),
    which moves every wall into the lumen by about a quarter of a millimetre: in the meatus, 3 to 4.5 mm across, that
    took a third of its area (the second pass of 14-15 December 2026, why_tight.log: right, 9.0 mm² of mask lumen 10 mm
    in, 5.8 drawn). Here the softening is kept out of the mask's lumen there: on the lumen's voxels (the mask's, not bone:
    the same mask the nerves' courses keep off, skullbase_v3_meatal.py) within MEATUS_REACH_MM of VII's and VIII's courses
    in the canal (skullbase_v3.py's meatal.json), the component that holds them, the field is held under the surface
    level, its edge softened over MEATUS_SOFT_VOX; the walls themselves (the mask's bone, its one-voxel plates too) keep
    the field as it was. soft: the CT's bone mask on the CT's part of the field's grid (sl), its voxel steps rounded as
    the nerves' courses read it (skullbase_v3_meatal.BoneField: a Gaussian, bone from 0.5), and lumen wherever the mask
    itself is (rounding fills the mask's concave corners a little: a nerve touching the wall there lay up to 0.28 mm in
    the bone as drawn); the cap follows it between
    voxels (2 x the surface level x soft: at the surface level where soft is a half), so the drawn wall lies where the
    rounded mask's does, not on the voxels' steps. Returns the report."""
    p = BUILD / "meatal.json"
    if not p.exists():
        return {"note": "meatal.json not built: run again after skullbase_v3.py"}
    inv = np.linalg.inv(a_x)
    rep = {}
    for side, r in json.loads(p.read_text()).items():
        o, ax, end = np.array(r["porus"]), np.array(r["axis"]), float(r["endMm"])
        pts = []
        for P in r["lines"].values():
            P = np.asarray(P, float)
            d = np.linalg.norm(np.diff(P, axis=0), axis=1)
            t = np.r_[0, np.cumsum(d)]
            q = np.array([np.interp(np.arange(0, t[-1], 0.1), t, P[:, k]) for k in range(3)]).T
            sq = (q - o) @ ax
            pts.append(q[(sq >= 0) & (sq <= end)])
        pts = np.vstack(pts)
        ijk = nib.affines.apply_affine(inv, pts)
        pad = int(np.ceil(MEATUS_REACH_MM / STEP)) + 4
        lo = np.maximum(np.floor(ijk.min(0)).astype(int) - pad, 0)
        hi = np.minimum(np.ceil(ijk.max(0)).astype(int) + pad + 1, field.shape)
        box = tuple(slice(x, y) for x, y in zip(lo, hi))
        idx = np.indices(hi - lo).reshape(3, -1).T + lo
        X = nib.affines.apply_affine(a_x, idx)
        sq = (X - o) @ ax
        near = (cKDTree(pts).query(X, distance_upper_bound=MEATUS_REACH_MM)[0] <= MEATUS_REACH_MM) & (sq >= 0) & (sq <= end + MEATUS_PAST_MM)
        # the rounded mask on this box (the CT's part of the grid; outside the scan: bone)
        sm = np.ones(tuple(hi - lo), np.float32)
        ct_lo = np.array([x.start for x in sl])
        a0 = np.maximum(lo, ct_lo)
        a1 = np.minimum(hi, ct_lo + np.array(soft.shape))
        if np.all(a1 > a0):
            sm[tuple(slice(x - l, y - l) for x, y, l in zip(a0, a1, lo))] = soft[tuple(slice(x - c, y - c) for x, y, c in zip(a0, a1, ct_lo))]
        m = sm >= 0.5
        lumen = (~m) & near.reshape(m.shape)
        lab, _ = ndimage.label(lumen)
        at = nib.affines.apply_affine(inv, pts)
        at = np.rint(at).astype(int) - lo
        ok = np.all((at >= 0) & (at < np.array(m.shape)), axis=1)
        keep = np.unique(lab[tuple(at[ok].T)])
        lumen = np.isin(lab, keep[keep > 0])
        before = field[box].copy()
        region = ndimage.binary_dilation(lumen, iterations=2) & near.reshape(m.shape)
        cap = 2 * K.SURFACE_LEVEL * sm                # at the surface level where the rounded mask is a half
        field[box] = np.minimum(field[box], np.where(region, cap, np.inf).astype(np.float32))
        rep[side] = {"lumenMl": round(float(lumen.sum()) * STEP ** 3 / 1000, 3),
                     "openedMl": round(float(((before >= K.SURFACE_LEVEL) & (field[box] < K.SURFACE_LEVEL)).sum()) * STEP ** 3 / 1000, 3),
                     "box": [lo.tolist(), hi.tolist()]}
    return rep


def clear_note(sid: str) -> str | None:
    """What a carved course's card says of it (from the last run's report), or None."""
    p = BUILD / "skull.json"
    if sid not in CLEAR_COURSES or not p.exists():
        return None
    rep = json.loads(p.read_text())["report"].get("cleared", {}).get(sid)
    if not rep or not all(s in rep for s in ("R", "L")):
        return None
    r0, l0, r1, l1 = (round(100 * rep[s][k]) for k in ("insideBefore", "insideAfter") for s in ("R", "L"))
    before = f"{r0} % of its surface on each side" if r0 == l0 else f"{r0} % of its surface on the right and {l0} % on the left"
    after = ("none of it does" if r1 == l1 == 0 else f"{r1} % on each side" if r1 == l1 else
             f"{r1} % on the right and {l1} % on the left")
    where = ("Where the bone is thick it runs in a canal of its own, where it is thin in a groove." if sid.startswith("tb_") else
             "It lies on the bone, in a shallow groove of it.")
    return (f"{CLEAR_NOTE_START} ({CLEAR_COURSES[sid]:g} mm beyond its surface; skullbase_v3_skull.py): before it was carved, "
            f"{before} lay under the bone shown; now {after}. {where}")


def covered(zocc: np.ndarray, a_x: np.ndarray) -> np.ndarray:
    """How far the fitted model covers each voxel (0 to 1, a soft edge one voxel wide): 1 between its outer surface (with
    its openings bridged: envelope) and the inner surface it gives the cranial cavity. There the CT's own bone can show
    right up to the scan's edge without coming out of the skull drawn, on either face, so its cut cannot be seen."""
    bone = zocc > 0.5
    cavity = K.cavity(zocc, a_x, STEP)
    inside = envelope(bone | cavity, int(ENVELOPE_MM / STEP) + 4) & ~cavity
    del bone, cavity
    return np.clip(ndimage.distance_transform_edt(inside).astype(np.float32) - 0.5, 0, 1)


def closed(bone: np.ndarray, r: float) -> np.ndarray:
    """The bone closed with a ball of radius r (mm): 0 to 1, with a soft edge one voxel wide (0.5 at its surface)."""
    reach = ndimage.distance_transform_edt(~bone) * STEP <= r
    return np.clip(ndimage.distance_transform_edt(reach).astype(np.float32) - r / STEP + 0.5, 0, 1)


def join_beside_block(field: np.ndarray, face: np.ndarray, solid: np.ndarray, block: np.ndarray, block_mm: np.ndarray, a_x: np.ndarray,
                      sl: tuple, names: list, tuned: dict, brow: bool) -> dict:
    """The model's bone joined to the CT's beside the blanked block (in place, by maximum: bone is only added, and none of the
    CT's is moved), by EDGE_NEAR_MM, as far as the near-edge fit pairs the model with the CT's bone:
      1. at the temples, in the scan's last BLEND_MM before the block: there the model's outer surface runs up to
         EDGE_NEAR_MM outside the CT's bone and ended as the free edge of a thin sheet, a crack above the pterion. The gap
         under the sheet is filled where a ball that just fits a gap EDGE_NEAR_MM wide cannot enter, and the step at the
         sheet's end with it, as far beside the gap as that ball's radius. Under the sheet: the line from the side has met the
         model's bone, and no bone more than EDGE_NEAR_MM + SHELL_MM further out (not the orbits, not the nose); not in the
         face's zone. (A ball twice as large, let in beside the CT's bone where no sheet covers it, left a ragged ledge on
         the left greater wing of the sphenoid. Tried with 0 to 4 mm beside the gap: no ledge with any; 2, 3 and 4 mm
         close both cracks alike, 0 and 1 mm leave a thin line.);
      2. with the brow drawn (brow), in the block itself: the steps in which the defacing cut the CT's bone stand out over the
         brow, and the corner under them is filled with a ball of radius EDGE_NEAR_MM; only in front of the first bone met
         from the front (nothing in the openings of the orbits), and only nearest the frontal bone.
    What 1 adds stands where the CT shows soft tissue (temporalis): it is a drawn join, not this person's bone."""
    lo = np.array([s.start for s in sl])
    near = np.argwhere(block_mm < BLEND_MM)
    pad = int(round(2 * EDGE_NEAR_MM / STEP)) + 2
    i0, i1 = np.maximum(near.min(0) + lo - pad, 0), np.minimum(near.max(0) + lo + pad + 1, field.shape)
    del near
    box = tuple(slice(i, j) for i, j in zip(i0, i1))
    a = a_x.copy()
    a[:3, 3] = nib.affines.apply_affine(a_x, i0)

    def cut(m, fill):
        out = np.full(field.shape, fill, m.dtype)
        out[sl] = m
        return out[box]
    mm = lambda m: ndimage.distance_transform_edt(~m) * STEP  # noqa: E731
    f, face, solid, block, block_mm = field[box].copy(), face[box], cut(solid, False), cut(block, False), cut(block_mm, np.float32(99))
    r, rep = EDGE_NEAR_MM, {}
    # the first bone met from both sides: within the sheet and the gap of it (the grid's axis nearest to left-right)
    bone = drawn(f)
    x = int(np.abs(a[0, :3]).argmax())
    mid = int(np.rint(nib.affines.apply_affine(np.linalg.inv(a), nib.affines.apply_affine(a, np.array(f.shape) / 2.0) * [0, 1, 1]))[x])
    met = np.moveaxis(bone, x, 0)
    deep = int(round((EDGE_NEAR_MM + SHELL_MM) / STEP))
    passed = np.zeros(met.shape, bool)          # (bone met more than that far outside a voxel)
    passed[deep:mid] = np.maximum.accumulate(met[:mid - deep], 0)
    passed[mid:-deep] = np.maximum.accumulate(met[:mid + deep - 1:-1], 0)[::-1]
    ct_bone = bone & (mm(solid) <= STEP)
    where = (block_mm < BLEND_MM) & ~block & ~face & ~np.moveaxis(passed, 0, x) & (mm(ct_bone) <= 2 * r) & (mm(bone & ~ct_bone) <= 2 * r)
    sheet = np.moveaxis(bone & ~ct_bone, x, 0)
    under = np.zeros(met.shape, bool)           # (the gap: the model's bone met no more than that far outside a voxel)
    for i in range(1, deep + 1):
        under[i:mid] |= sheet[:mid - i]
        under[mid:-i] |= sheet[mid + i:]
    where &= mm(np.moveaxis(under, 0, x) & ~bone & where) <= r / 2
    del met, passed, ct_bone, sheet, under
    f = np.where(where, np.maximum(f, closed(bone, r / 2)), f)
    now = drawn(f)
    rep["templesMl"] = round(float((now & ~bone).sum()) * STEP ** 3 / 1000, 3)
    if brow:
        bone = now
        y = int(np.abs(a[1, :3]).argmax())
        front = np.moveaxis(bone, y, 0)
        front = front[::-1] if a[1, y] > 0 else front       # (from the front backwards)
        top = np.zeros(front.shape, bool)
        for i in range(1, int(round(r / STEP)) + 1):
            top[:-i] |= front[i:]
        top &= ~np.maximum.accumulate(front, 0)
        top = np.moveaxis(top[::-1] if a[1, y] > 0 else top, 0, y)
        where = top & block & (mm(solid & ndimage.binary_dilation(block)) <= 2 * r)
        g = np.where(where, closed(bone, r), 0)
        q = np.argwhere(g > f)
        _, j = cKDTree(np.vstack([tuned[n][::2] for n in names])).query(nib.affines.apply_affine(a, q))
        lab = np.concatenate([np.full(len(tuned[n][::2]), n == "Frontal bone") for n in names])
        q = tuple(q[lab[j]].T)
        f[q] = g[q]
        rep["browMl"] = round(float((drawn(f) & ~bone).sum()) * STEP ** 3 / 1000, 3)
    field[box] = f
    return rep


def bone_field(tuned: dict, names: list, tris: dict, ct: dict, brow: bool = False) -> tuple[np.ndarray, np.ndarray, np.ndarray, tuple, dict]:
    """Steps 3 and 4 for the fitted model tuned (names: its bones, without the sinuses; tris: their faces) and the CT (ct:
    its softened field b, its bone mask p, its rule-drawn walls, the blanked block and the distance to it, its frame); brow: with the brow drawn.
    Returns the field, where the model contributes to it, the field's affine, the CT's part of its grid and the report."""
    b, p, walls, block_mm = ct["b"], ct["p"], ct["walls"], ct["block_mm"]
    a_f = frame_affine(ct["a"], ct["R"], ct["fossa"])
    inv_f = np.linalg.inv(a_f)
    # ---- 3. the grid extended to hold the model, and the model rasterised on it
    allt = np.vstack([tuned[n] for n in names])
    ijk = nib.affines.apply_affine(inv_f, allt)
    pad = int(np.ceil(PAD_MM / STEP))
    lo = np.minimum(np.floor(ijk.min(0)).astype(int) - pad, 0)
    hi = np.maximum(np.ceil(ijk.max(0)).astype(int) + pad + 1, b.shape)
    shape = tuple(hi - lo)
    a_x = a_f.copy()
    a_x[:3, 3] = nib.affines.apply_affine(a_f, lo)
    inv_x = np.linalg.inv(a_x)
    print("grid", b.shape, "->", shape, "offset", lo)
    zocc = np.zeros(shape, np.float32)
    turned = []
    for n in names:
        T = tris[n]
        out = orient_outward(tuned[n], T)       # (wound inside out, its edge would be drawn reversed: rasterise)
        if (out != T).any():
            turned.append(n)
        assert not (watertight(tuned[n], out) and signed_volume(tuned[n], out) < 0), f"{n} is still inside out"
        m, box = rasterise(tuned[n], out, inv_x, shape)
        zocc[box] = np.maximum(zocc[box], m)
    print("inside out in the model, turned", turned)
    sinuses = np.zeros(shape, bool)
    for n in SINUSES:    # the air sinuses are not bone (the model's frontal and sphenoid bones enclose them), but a wall
        if n in tuned:   # SHELL_MM thick is kept around them
            m, box = rasterise(tuned[n], tris[n], inv_x, shape)
            sinuses[box] |= m > 0.5
            air = ndimage.binary_erosion(m > 0.5, iterations=int(round(SHELL_MM / STEP)))
            zocc[box] = np.where(air, 0.0, zocc[box])

    # ---- 4. one bone field: the CT inside the scan, the model beyond it, blended over BLEND_MM inside the edge
    sl = tuple(slice(-x, -x + n) for x, n in zip(lo, b.shape))
    w = np.zeros(shape, np.float32)
    inside_mm = edge_grid(b.shape)
    # (the blanked block counts as outside the scan: the model stands in it, and the CT gives way to it before it)
    near_edge = np.minimum(inside_mm, block_mm) < BLEND_MM
    w[sl] = np.clip(np.minimum(inside_mm, block_mm) / BLEND_MM, 0, 1)
    # the outer surface's rule-drawn walls: the model there instead (the surface taken from the completed skull, which,
    # unlike the CT's, encloses the cranial cavity: the scan cuts the vault open)
    whole = zocc > 0.5
    whole[sl] |= b > 0.5
    cavity = K.cavity(whole.astype(np.float32), a_x, STEP)
    outer_walls = walls & outer_zone(whole, cavity)[sl]
    cavity_wall = (ndimage.distance_transform_edt(~cavity) * STEP <= EDGE_NEAR_MM)[sl]      # (the cranial cavity's own wall)
    del whole, cavity
    print("rule-drawn walls on the outer surface (ml)", round(float(outer_walls.sum()) * STEP ** 3 / 1000, 1))
    patch = ndimage.gaussian_filter((ndimage.distance_transform_edt(~outer_walls) * STEP <= PATCH_REACH_MM).astype(np.float32), PATCH_MM / STEP)
    del outer_walls
    w[sl] *= 1 - np.clip(patch * 2, 0, 1)
    field = (1 - w) * zocc
    field[sl] += w[sl] * b
    del w
    # the CT's own solid bone always shows inside the scan: the patch never takes it. The term is the CT's own softened
    # field b (as blended on the line above) wherever its bone is solid (above K.BONE_HU), faded by the scan-edge blend
    # alone: where the patch does not act the field is already at least that (w = the scan-edge blend there), so
    # nothing changes; where it acts, the CT's solid bone shows with the CT's own surface. Here, on the cranium's field
    # before the face is split off (its `near` mask is read off this field), so the face stays the model throughout and
    # the carved courses and the meatus act on the result as before (put after the face split instead, about 0.02 ml of
    # the field differs: the prototype's check of December 2026)
    hu, blanked = ct_on_grid(b.shape)
    solid = (p > 0.5) & (hu > K.BONE_HU)            # the CT's own solid bone: v2's mask without its rule-drawn walls
    ct_air = (hu < CLEAR_CT_AIR_HU) & ~blanked
    del hu, blanked
    # ... beside the blanked block, where the CT gives way to the model, its thin bone too, along the cranial cavity's wall
    # (not in the orbits: contrast in their vessels is as dense as thin bone). And up to the scan's edge, without the fade,
    # where the fitted model covers it on both faces (behind its outer surface and behind its inner one: covered())
    own = solid | ((p > 0.5) & (block_mm < BLEND_MM) & cavity_wall)
    del cavity_wall
    keep = np.maximum(np.clip(inside_mm / BLEND_MM, 0, 1), covered(zocc, a_x)[sl]) * np.minimum(soften_solid(own), b)
    del own
    ct_drawn = keep > field[sl]          # (there the surface is the CT's, not the model's: `beyond` below)
    field[sl] = np.maximum(field[sl], keep)
    del keep
    # the face: the model throughout, blended into the cranium's field across the sutures
    near = ndimage.binary_dilation((field > 0.05) | (zocc > 0.05), iterations=int(np.ceil(3 * SEAM_MM / STEP)))
    idx = np.argwhere(near)
    zp_all = np.vstack([tuned[n][::2] for n in names])
    zf_all = np.concatenate([np.full(len(tuned[n][::2]), is_face(n)) for n in names])
    face = np.zeros(shape, np.float32)
    for ch in np.array_split(np.arange(len(idx)), max(1, len(idx) // 2_000_000)):
        _, j = cKDTree(zp_all).query(nib.affines.apply_affine(a_x, idx[ch]))
        face[tuple(idx[ch].T)] = zf_all[j]
    del idx, near
    nearest_face = face > 0.5
    face = ndimage.gaussian_filter(face, SEAM_MM / STEP)
    field = face * zocc + (1 - face) * field
    beyond = np.ones(shape, bool)        # where the model contributes: beyond the scan, near its edge, and the face
    beyond[sl] = near_edge | ((patch > 0.25) & ~ct_drawn)     # (in the patch, where the CT's bone shows: the CT's)
    del patch, ct_drawn
    beyond |= face > 0.5
    del face
    # the scan's own cranial bone where the skull so drawn has an opening it closes, and beside the mastoids' air cells
    # up to the scan's edge
    pre = field[sl].copy()
    laid, laid_rep = scan_bone(field, zocc, nearest_face, b, solid, ct_air, sinuses, inside_mm, a_x, sl)
    beyond[sl] &= ~((laid > 0) & (laid >= pre))      # (its surface is the scan's)
    del pre, laid, ct_air, sinuses
    print("the scan's own bone laid in", laid_rep)

    # beside the blanked block, where the model's bone runs alongside the CT's, the two joined
    join_rep = join_beside_block(field, nearest_face, solid, ct["block"], block_mm, a_x, sl, names, tuned, brow)
    del nearest_face, solid
    print("joined beside the blanked block", join_rep)

    # the courses kept clear of it
    img = nib.load(K.CT)
    clear_rep = clear_courses(field, a_x, np.asanyarray(img.dataobj).astype(np.float32), frame_affine(img.affine, ct["R"], ct["fossa"]))
    del img
    print("courses cleared", clear_rep)
    # the internal acoustic meatus as wide as the CT's bone mask leaves it
    # (the mask as the nerves' courses read it, skullbase_v3_meatal.BoneField: its voxel steps rounded)
    import skullbase_v3_meatal as MEATAL
    raw = (np.load(CT_BUILD / "bone.npz")["b"].astype(np.float32) > K.SURFACE_LEVEL).astype(np.float32)
    # (rounding the mask's corners also fills its concave corners a little: where the mask itself is lumen, lumen)
    meatus_rep = widen_meatus(field, a_x, sl, np.minimum(ndimage.gaussian_filter(raw, MEATAL.BONE_SMOOTH_MM / STEP), raw))
    del raw
    print("meatus widened", meatus_rep)

    return field, beyond, a_x, sl, {"turned": turned, "scanBone": laid_rep, "joined": join_rep, "cleared": clear_rep, "meatus": meatus_rep}


def main() -> int:
    BUILD.mkdir(parents=True, exist_ok=True)
    ex = json.loads(ZEXPORT.read_text())
    c = np.load(CT_BUILD / "bone.npz")
    b, p, a = c["b"].astype(np.float32), c["p"].astype(np.float32), c["a"]
    # the CT's rule-drawn bone (walls around enclosed air, the orbital roofs' plates) softened; its own bone as it is
    walls = (b > 0.5) & (p < 0.5)
    b = soften(p, walls)
    fr = np.load(CT_BUILD / "frame.npz")
    R, fossa = fr["R"], fr["fossa"]
    a_f = frame_affine(a, R, fossa)
    inv_f = np.linalg.inv(a_f)
    model, fit_rep = fitted_model(ex, p, a, R, fossa)
    model0 = dict(model)                        # (the whole-skull fit, for the lines it carries)
    # (the blanked block counts as outside the scan in every fit of the skull drawn here)
    block, block_mm, block_walls = blanked_block(p, walls)
    model, fit_rep = open_fit(ex, p, a, R, fossa, block_mm)
    in_scan = lambda ijk: np.minimum(edge_distance(b.shape, ijk), ndimage.map_coordinates(      # noqa: E731
        block_mm, np.asarray(ijk, float).T, order=1, mode="nearest"))
    print("fit", fit_rep)
    names = [n for n in model if n not in SINUSES]

    # ---- 2. the face fitted again on its own, then the whole model near the scan's edge, onto the CT's bone there
    edge = ndimage.binary_erosion(b > 0.5) ^ (b > 0.5)
    e_idx = np.argwhere(edge)
    e_d = in_scan(e_idx)
    pe = ndimage.binary_erosion(p > 0.5) ^ (p > 0.5)       # the face fit: the CT's bone without the sinus walls (as v2's fit)
    pe_idx = np.argwhere(pe)
    face_pts = nib.affines.apply_affine(a_f, pe_idx[in_scan(pe_idx) > EDGE_SKIP_MM].astype(float))
    inside = lambda P: in_scan(nib.affines.apply_affine(inv_f, P)) > EDGE_SKIP_MM   # noqa: E731
    fwarp, face_rep = fit_face(model, names, face_pts, inside)
    print("face fit", face_rep)
    model = {n: fwarp(v) for n, v in model.items()}
    ct_pts = nib.affines.apply_affine(a_f, e_idx[(e_d > EDGE_SKIP_MM) & (e_d < EDGE_FIT_MM + EDGE_NEAR_MM)].astype(float))
    allv = np.vstack([model[n] for n in names])
    d_in = in_scan(nib.affines.apply_affine(inv_f, allv))
    band = allv[(d_in > EDGE_SKIP_MM) & (d_in < EDGE_FIT_MM)]
    before = cKDTree(ct_pts).query(band)[0]
    warp = K.nonrigid(band[:: max(1, len(band) // 30000)], ct_pts, sigmas=EDGE_SIGMAS, steps=6, max_d=EDGE_NEAR_MM)
    tuned = {n: warp(model[n]) for n in model}
    after = cKDTree(ct_pts).query(warp(band))[0]
    near_b, near_a = before[before < EDGE_NEAR_MM], after[before < EDGE_NEAR_MM]
    edge_rep = {"bandPoints": int(len(band)), "pairedShare": round(float(np.mean(before < EDGE_NEAR_MM)), 3),
                "medianBeforeMm": round(float(np.median(near_b)), 2), "medianAfterMm": round(float(np.median(near_a)), 2),
                "p90BeforeMm": round(float(np.percentile(near_b, 90)), 2), "p90AfterMm": round(float(np.percentile(near_a, 90)), 2)}
    print("edge fit", edge_rep)
    # (after the fits, which leave out what lies near the block) the walls v2 drew round the blanked block are not bone
    walls &= ~block_walls
    b = soften(p, walls)
    # (after the fits, which read the CT's bone as it is) the thin-bone rule out of the cavernous sinuses
    thin_rep = thin_rule_out_of_sinuses(b, p, walls, a_f)
    print("thin-bone rule out of the cavernous sinuses", thin_rep)

    # ---- 3 and 4. the bone field, and with DRAWN_BROW once more with the brow brought out on the skull so drawn
    ct = {"b": b, "p": p, "walls": walls, "block": block, "block_mm": block_mm, "a": a, "R": R, "fossa": fossa}
    tris = {n: np.array(ex["bones"][n]["tris"], int) for n in tuned}
    field, beyond, a_x, sl, field_rep = bone_field(tuned, names, tris, ct)
    brow_rep = {"drawn": False}
    if DRAWN_BROW:
        import skullbase_v3_brow as BROW
        tuned["Frontal bone"], brow_rep = BROW.draw_brow(tuned, names, tris, field, a_x, sl, p, ct_on_grid(b.shape)[0], block)
        brow_rep = {"drawn": True, **brow_rep}
        print("brow", brow_rep)
        del field, beyond
        field, beyond, a_x, sl, field_rep = bone_field(tuned, names, tris, ct, brow=True)
    inv_x, shape = np.linalg.inv(a_x), field.shape

    # ---- 5. its surface, split into bones by the nearest bone of the fitted model
    mesh = isosurface(field, a_x, K.SURFACE_LEVEL, 0.6, FACES)
    V, F = np.asarray(mesh.vertices), np.asarray(mesh.faces)
    zp = np.vstack([tuned[n][::2] for n in names])
    zl = np.concatenate([np.full(len(tuned[n][::2]), k) for k, n in enumerate(names)])
    _, j = cKDTree(zp).query(V)
    flab = np.array([np.bincount(r, minlength=len(names)).argmax() for r in zl[j][F]])
    occ = ndimage.gaussian_filter((field > 0.5).astype(np.float32), K.AO_SIGMA_MM / K.GRID_MM)
    q = nib.affines.apply_affine(inv_x, V + K.AO_OFFSET_MM * np.asarray(mesh.vertex_normals)).T
    ao = np.clip((K.AO_SHUT - ndimage.map_coordinates(occ, q, order=1, mode="nearest")) / (K.AO_SHUT - K.AO_OPEN), 0, 1)
    vij = np.rint(nib.affines.apply_affine(inv_x, V)).astype(int).clip(0, np.array(shape) - 1)
    v_beyond = beyond[tuple(vij.T)]
    bones, share = {}, {}
    for k, n in enumerate(names):
        sel = F[flab == k]
        if len(sel) < 50:
            continue
        used, inv_i = np.unique(sel, return_inverse=True)
        bones[n] = {"verts": V[used].round(3).tolist(), "tris": inv_i.reshape(-1, 3).tolist(), "ao": ao[used].round(3).tolist()}
        share[n] = round(float(v_beyond[used].mean()), 3)
    print("bones", {n: (len(bones[n]["tris"]), share[n]) for n in bones})
    report = {"fit": fit_rep, "face": face_rep, "edge": edge_rep, "faceBones": list(FACE_BONES), "seamMm": SEAM_MM, "blendMm": BLEND_MM, "edgeFitMm": EDGE_FIT_MM, "edgeSigmasMm": list(EDGE_SIGMAS),
              "beyondScanShare": share, "faces": int(len(F)), "brow": brow_rep,
              "thinRuleOutOfSinuses": thin_rep, **field_rep}
    (BUILD / "skull.json").write_text(json.dumps({"bones": bones, "lines": carry_lines(ex, model0), "report": report}))
    np.savez_compressed(BUILD / "skull_bone.npz", b=field.astype(np.float16), a=a_x)
    return 0


if __name__ == "__main__":
    sys.exit(main())
