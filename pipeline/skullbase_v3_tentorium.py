"""Skull base v3: the tentorium cerebelli as a surface anchored on this CT: the boundary that the cerebrum's fit
(skullbase_brain.py) and the hindbrain's (skullbase_pfossa.py) share.

  pipeline/.venv/bin/python -I -W ignore pipeline/skullbase_v3_tentorium.py      (prints its report; the two fits build it themselves)

A CT angiogram shows the tentorium itself only faintly, but it shows what the tentorium is attached to and what runs in
it. The surface is drawn through three of this CT's own structures:
  the transverse sinuses, traced through this CT's enhanced lumen (skullbase_v3_base.traced_sinuses): they lie in the
  tentorium's posterior attachment;
  the straight sinus (TopBrain's label, skeletonised): it runs where the falx meets the tentorium, the tentorium's
  ridge in the midline;
  the petrous ridges, on this CT's bone: the crest of the cranial floor seen from above, sought RIDGE_SEARCH_MM to
  either side of the fitted superior petrosal sinus (v2's Z-Anatomy fit, used only as a guide to where to look, its
  lateral end moved onto this CT's sigmoid-transverse junction): the tentorium's anterolateral attachment.
It is the thin-plate spline through them: its height over the frame's horizontal plane (SMOOTHING lets it pass an
anchor by a fraction of a millimetre). That is a modelling choice: between the ridge in the midline and its attachments
the tentorium is taken to be the smoothest sheet.

A CT does not show the free edge either, so it is drawn by rule (free_edge()) and anchors the sheet too: seen from above,
a U EDGE_GAP_MM round the fitted midbrain's section at the edge's height (MIDBRAIN_OUTLINE, centred on the line from the
apex to the dorsum's base), its apex where the vein of Galen ends at the straight sinus, round that vein, carried forward
to the anterior clinoid processes, to which the free margin adheres after crossing the attached border
(Rai 2018, PMC6168052; the edge drawn to their tips, and over the attached border, are this module's choices); its height beside the midbrain on Young 2018's incisural plane (PMC5866870: from the Galenic
venous confluence to the base of the dorsum sellae, their best estimate of the free edges on MRI, the midbrain roughly half
above it), level from side to side. The spline rises from the ridges to it; there are no edge anchors within EDGE_CLEAR_MM
of an attachment's, so where the edge crosses above the ridge (in front) the sheet follows the ridge. Inside the notch
the sheet carried on is Young's plane itself (anchors on it: what lies below it there is infratentorial). Two more
rules (choices made in the refit of 29 and 30 November 2026): this CT's posterior cerebral arteries (P1-P2, P3-P4), basal
veins and vein of Galen run in the crural, ambient and quadrigeminal cisterns above the tentorium, so where they lie over
the sheet it passes VESSEL_GAP_MM under them: within EDGE_BOUND_REACH_MM of the free edge its anchors are lowered (its
height the lower of Young's plane and that bound), further out the sheet has anchors of their own under them; and the
trigeminal nerve passes under the attached margin into the porus trigeminus, so the crest's anchors within PORUS_HALF_MM
of where it crosses the ridge (PORUS) are raised PORUS_GAP_MM over its top.

The sheet covers the footprint of the Z-Anatomy model's tentorium as fitted onto this CT in Skull base v2 (its own notch
filled), as far out as this CT's own attachments (the outline of their anchors), and is open inside the drawn notch.
Inside the incisura there is no sheet and nothing is held back.

What it replaces: until November 2026 both fits took that fitted model's tentorium itself, as a soft term. Against
this CT it lies 12 mm (right) and 10 mm (left) above the traced transverse sinuses at its rim and 6 mm (up to 15 mm)
below the straight sinus's centre line in the midline (report()); the cerebellum was fitted up to it, the cerebrum
was not held by it, and the two overlapped by 21 ml on a 1 mm grid, with the transverse sinuses inside both (the
audit of November 2026, finding MB-03).

Both fits now treat it as a wall: the cerebrum's cavity ends on it from above, the cerebellum's from below, and both
keep off the traced transverse sinuses and the labelled straight sinus by their radius, and off the superior petrosal
sinuses on the ridges (walls()).
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
from scipy import ndimage
from scipy.interpolate import RBFInterpolator
from scipy.spatial import ConvexHull, Delaunay, cKDTree

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
BUILD = ROOT / "data" / "build" / "skullbase-v3"
CT_BUILD = ROOT / "data" / "build" / "skullbase-ct"
LABELS = ROOT / "data" / "raw" / "topbrain" / "topcow_ct_011.nii.gz"
STRAIGHT_SINUS = 36          # TopBrain's label "StS"
RIDGE_SEARCH_MM = 12.0       # the petrous ridge's crest is sought this far to either side of its guide ...
RIDGE_STEP_MM = 1.5          # ... every this far along it
RIDGE_Z_MM = 8.0             # ... and within this of its height
ANCHOR_CELL_MM = 1.5         # one anchor per cell of this size (the spline's system stays well posed)
SMOOTHING = 2.0              # the thin-plate spline's smoothing
FLOOR_LO, FLOOR_HI, FLOOR_STEP = (-85.0, -130.0, -70.0), (85.0, 85.0, 120.0), 1.0   # the grid the cranial floor is read on (frame mm)
CAVITY_SEAL_MM = 5           # as skullbase_brain.py: the bone dilated this much to close the foramina
CAVITY_FLOOR_Z = -40.0
FOOT_STEP_MM = 1.0           # the sheet's footprint, rasterised this finely
FOOT_MARGIN_MM = 2.0         # ... and kept to within this of the outline of the surface's anchors
NOTCH_FILL_MAX_CM2 = 12.0    # (the fitted model's own notch, filled: at most this large, the step fails otherwise; on this CT
#                              8.5 cm2)
SINUS_MIN_MM = 1.0           # a sinus's radius as a wall: at least this
PETROSAL_MM = 1.2            # the superior petrosal sinus on the ridge's crest, as a wall: a tube of this radius (its own and a gap)
FOSSA_MARGIN_MM = 8.0        # the posterior fossa's outline reaches this far beyond the transverse sinuses (the bone behind them)

# ---- the free edge (the tentorial incisura), drawn by rule (free_edge())
GALEN = 35                   # TopBrain's label "the great cerebral vein (of Galen)": its front end is the Galenic venous
#                              confluence (where the internal cerebral and basal veins join it), its hind end the notch's apex
#                              (where it ends at the straight sinus)
EDGE_GAP_MM = 2.0            # the free edge runs this far outside the midbrain, seen from above (the uncal view's rule; a
#                              modelling choice: the ambient cistern between them is not measured on this CT)
EDGE_STEP_MM = 3.0           # anchors this far apart along the free edge (a choice: as the ridge's, every other RIDGE_STEP_MM)
EDGE_CLEAR_MM = 5.0          # ... none nearer than this to an attachment's anchor, seen from above (a choice: in front the edge
#                              crosses the petrous ridge (Rai 2018), on this CT about 11 mm above it; nearer, the height field would
#                              have to stand vertical between them and the spline rings)
MIDLINE_MM = 1.0             # the dorsum sellae's base is sought within this of the midline
DORSUM_CORNER_DROP_MM = 1.5  # the dorsum's superoposterior corner (the notch's length as Adler measures it): the hindmost
#                              midline bone within this of the dorsum's top (a choice)
BONE_STEP_MM = 0.5           # (the bone sampled this finely for the clinoids and the dorsum)
CLINOID_BOX = ((9.5, 19.0), (-6.0, 12.0), (7.0, 15.5))   # the anterior clinoid sought in this box (|x|, y, z; frame mm) ...
CLINOID_STEP_MM = 0.5        # ... read back from its front in slices this thick: its tip is the furthest-back bone of the
#                              clinoid's own run of slices, or where a bony bridge joins it to the bone behind (an interclinoid
#                              bridge, as on this CT's right), the centre of the bridge's thinnest slice. The tip may not lie on
#                              the box's faces (the step fails). (Until 30 November 2026 the furthest-back bone in
#                              ((10.5, 18), (0, 12), (8.5, 15)), skullbase_v3_cavernous.landmarks's box: on the right it took the
#                              box's corner, (11.0, 0.0, 8.5), the bridge running on behind it to y -2 at its thinnest)
OUTLINE_BAND_MM = 2.0        # the midbrain's outline (outline()) is its section within this of Young's plane, the free edge's
#                              height beside it: a vertex further above or below the edge than EDGE_GAP_MM keeps that gap from it
#                              whatever its place seen from above (until 30 November 2026 the whole midbrain: its widest part,
#                              the peduncles' top at z 21, inside the cerebrum, set the notch 4 mm right of the midline)
# The fitted midbrain seen from above (frame mm): outline() of the hindbrain fit's midbrain (pf_midbrain.glb): the
# convex hull of its section within OUTLINE_BAND_MM of Young's plane, mirrored about the line from the notch's apex to the
# dorsum's base and joined to itself, so that the notch is centred and both sides clear the midbrain ("skullbase_v3_
# tentorium.py outline <glb>" prints it). The free edge is drawn round it. It is not read from the build: the hindbrain fit
# that makes the midbrain has this sheet as a wall, and the two would depend on each other; skullbase_v3.py's validation
# checks that the midbrain as fitted keeps EDGE_GAP_MIN_MM off the edge. Taken in rounds (30 November 2026): round 1 from
# the midbrain of the first refit (the section's half-widths left 8.62, right 15.78 mm); refrozen late on 30 November 2026
# (round 2c, the owner's decision) from round 2b's built midbrain (pf_midbrain.glb; left 9.94, right 14.09 mm, 1439 of 6098
# vertices in the band), which had come to lie 3.2 mm inside the edge seen from above, where EDGE_GAP_MM aims for 2.
# Round 2c's first rebuild on that outline brought the right half back to 15.79 mm (left 9.54), 0.05 mm from the edge and
# 2 vertices outside the notch; refrozen once more from that midbrain (the last time, the owner's limit).
MIDBRAIN_OUTLINE = (
    (-9.38, -18.34), (-13.77, -21.35), (-14.29, -21.97), (-14.71, -22.97), (-14.83, -23.39), (-15.27, -26.07),
    (-15.70, -28.82), (-15.72, -29.01), (-15.63, -29.43), (-15.30, -30.11), (-7.24, -39.65), (-7.06, -39.83),
    (-6.91, -39.96), (-6.67, -40.14), (-6.28, -40.41), (-5.95, -40.59), (-5.32, -40.90), (-4.83, -41.04),
    (-4.34, -41.16), (-2.33, -41.51), (-1.59, -41.58), (1.80, -41.57), (2.55, -41.50), (4.55, -41.13), (5.04, -41.01),
    (5.53, -40.87), (6.16, -40.55), (6.48, -40.38), (6.88, -40.10), (7.12, -39.92), (7.27, -39.79), (7.44, -39.60),
    (15.45, -30.02), (15.77, -29.33), (15.86, -28.92), (15.84, -28.72), (15.39, -25.98), (14.94, -23.30),
    (14.81, -22.88), (14.39, -21.89), (13.86, -21.27), (9.45, -18.28), (8.07, -17.68), (6.79, -17.41), (4.60, -17.15),
    (4.52, -17.15), (-4.45, -17.18), (-4.53, -17.18), (-6.72, -17.45), (-8.00, -17.73))
EDGE_GAP_MIN_MM = 1.0        # (the check: the midbrain as fitted at least this far from the free edge, seen from above)
PLANE_STEP_MM = 4.0          # inside the notch, Young's plane anchored every this far (a choice), EDGE_CLEAR_MM in from the edge
ABOVE_MESHES = ("sb_posterior_cerebral_artery_p1_p2", "sb_basal_vein_of_rosenthal", "sb_posterior_cerebral_artery_p3_p4",
                "sb_great_cerebral_vein_of_galen")   # what the sheet passes under: this CT's posterior cerebral arteries
#                              (P1-P2, P3-P4), basal veins (of Rosenthal) and great cerebral vein (of Galen) as Skull base v2 draws
#                              them from TopBrain's labels (skullbase-ct): they run in the crural, ambient and quadrigeminal
#                              cisterns above the tentorium (P3-P4 and the vein of Galen from 30 November 2026: before, 40 % of
#                              P3-P4 lay inside the cerebellar hemisphere and the vein's last 5 mm up to 6.7 mm under the sheet)
VESSEL_GAP_MM = 0.5          # ... by this much under their drawn surfaces (a choice)
EDGE_BOUND_REACH_MM = 6.0    # (the free edge lowered for them: each of its anchors within this, seen from above, a choice ...)
EDGE_BOUND_ROUNDS = 60       # (... in at most this many rounds, until the sheet passes under all of them within EDGE_BOUND_TOL_MM)
EDGE_BOUND_TOL_MM = 0.05
# The porus trigeminus: where the trigeminal nerve crosses the petrous ridge's crest seen from above (the mean of its
# vertices within 1 mm of the crest) and its top there (the highest of those vertices: the nerve's section at the crossing)
# (frame mm; "skullbase_v3_tentorium.py porus" prints them from the build's file). Frozen as the midbrain is: the nerve is
# routed from the hindbrain's fit, which has this sheet as a wall; skullbase_v3.py's validation checks the nerve as routed
# against it. Taken from the nerve as routed in the round before (30 November 2026; until then from the nerve shipped at
# main cdedcf0, its top the highest vertex within PORUS_HALF_MM, which took in the nerve rising towards the pons: the left
# crest was raised 4.4 mm too far)
PORUS = {"R": (18.0, -13.47, 0.07), "L": (-15.93, -11.96, 3.08)}   # (round 2; round 1 R (17.41, -12.99, 0.39), L (-15.72, -11.81,
#                              0.17); until 30 November 2026 R (17.43, -12.98, -0.01), L (-15.38, -11.34, 3.94))
PORUS_HALF_MM = 3.0          # the crest's anchors this far from the crossing bridge over the nerve (a choice: the nerve here
#                              about 1 mm across, the porus a few millimetres wide)
PORUS_GAP_MM = 1.0           # ... this far over its top (a choice)


def _ball(r: int) -> np.ndarray:
    g = np.mgrid[-r:r + 1, -r:r + 1, -r:r + 1]
    return (g ** 2).sum(0) <= r * r


def cranial_floor() -> tuple[np.ndarray, np.ndarray]:
    """The cranial floor seen from above, on a FLOOR_STEP grid of the frame: each column's lowest point of the
    intracranial cavity (nan where the column holds none), and the cavity itself (as skullbase_brain.Patient finds it)."""
    c = np.load(CT_BUILD / "bone.npz")
    f = np.load(CT_BUILD / "frame.npz")
    b, a = c["b"].astype(np.float32) > 0.4, c["a"]
    lo, st = np.array(FLOOR_LO), FLOOR_STEP
    ax = [np.arange(lo[k], FLOOR_HI[k] + 1e-6, st) for k in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
    q = nib.affines.apply_affine(np.linalg.inv(a), G @ f["R"].T + f["fossa"]).T
    B = ndimage.map_coordinates(b.astype(np.float32), q, order=1, mode="constant").reshape(tuple(len(x) for x in ax)) > 0.5
    del b, G, q
    Bd = ndimage.binary_dilation(B, _ball(CAVITY_SEAL_MM))
    Bd[:, :, : int(round((CAVITY_FLOOR_Z - lo[2]) / st))] = True
    Bd[[0, -1]] = True
    Bd[:, [0, -1]] = True
    Bd[:, :, -1] = True
    lab, _ = ndimage.label(~Bd)
    cav = lab == lab[tuple(np.rint((np.array([0.0, -10.0, 35.0]) - lo) / st).astype(int))]
    cav = ndimage.binary_fill_holes(ndimage.binary_dilation(cav, _ball(CAVITY_SEAL_MM)) & ~B)
    return np.where(cav.any(2), lo[2] + np.argmax(cav, axis=2) * st, np.nan), cav


def label_line(code: int) -> np.ndarray:
    """A TopBrain label's centre line with its radius, in the frame: (n, 4), sorted from back to front."""
    from skimage.morphology import skeletonize
    f = np.load(CT_BUILD / "frame.npz")
    img = nib.load(LABELS)
    m = np.asarray(img.dataobj) == code
    vox = float(np.sqrt((img.affine[:3, :3] ** 2).sum(0)).mean())
    sl = tuple(slice(max(s.start - 2, 0), s.stop + 2) for s in ndimage.find_objects(m.astype(np.uint8))[0])
    sub = m[sl]
    sk = skeletonize(sub)
    r = ndimage.distance_transform_edt(sub)[sk] * vox
    P = (nib.affines.apply_affine(img.affine, np.argwhere(sk) + np.array([s.start for s in sl])) - f["fossa"]) @ f["R"]
    o = np.argsort(P[:, 1])
    return np.c_[P, r][o]


def ridge_guide(fitted: np.ndarray, junction: np.ndarray) -> np.ndarray:
    """Where to look for a petrous ridge: the fitted superior petrosal sinus, its lateral end moved onto this CT's own
    sigmoid-transverse junction (the traced transverse sinus's lateral end, where the sinus on the ridge drains), the
    move fading to none at the petrous apex. The fitted model's junction lies about 10 mm outside and above this CT's,
    on the cranial wall, where there is no ridge to find."""
    g = fitted if np.linalg.norm(fitted[0] - junction) < np.linalg.norm(fitted[-1] - junction) else fitted[::-1]
    arc = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=1))]
    return g + (1 - arc / arc[-1])[:, None] * (junction - g[0])


def ridge_crest(guide: np.ndarray, floor: np.ndarray) -> np.ndarray:
    """A petrous ridge's crest: along the guide (points, frame mm), every RIDGE_STEP_MM, the cranial floor's local
    summit nearest the guide within RIDGE_SEARCH_MM across it (horizontally) and RIDGE_Z_MM of its height; a summit has
    floor on both sides (the cranial wall, where the floor's map ends, is none). Smoothed along the ridge."""
    lo, st = np.array(FLOOR_LO), FLOOR_STEP
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(guide[:, :2], axis=0), axis=1))]
    u = np.arange(0, d[-1], RIDGE_STEP_MM)
    gx = np.stack([np.interp(u, d, guide[:, k]) for k in range(2)], 1)
    gz = np.interp(u, d, guide[:, 2])
    t = np.gradient(gx, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    n = np.c_[-t[:, 1], t[:, 0]]
    ss = np.arange(-RIDGE_SEARCH_MM, RIDGE_SEARCH_MM + 0.01, 0.5)
    pts = []
    for i in range(len(gx)):
        xy = gx[i] + ss[:, None] * n[i]
        ij = np.rint((xy - lo[:2]) / st).astype(int)
        ok = (ij >= 0).all(1) & (ij < np.array(floor.shape)).all(1)
        h = np.full(len(xy), np.nan)
        h[ok] = floor[tuple(ij[ok].T)]
        if not np.isfinite(h).any():
            continue
        hs = ndimage.gaussian_filter1d(np.where(np.isfinite(h), h, np.nanmin(h)), 2)
        peaks = [k for k in range(1, len(ss) - 1) if hs[k] >= hs[k - 1] and hs[k] >= hs[k + 1]
                 and np.isfinite(h[k - 1:k + 2]).all() and abs(h[k] - gz[i]) <= RIDGE_Z_MM]
        if peaks:
            k = min(peaks, key=lambda k: abs(ss[k]))
            pts.append([*xy[k], h[k]])
    return ndimage.gaussian_filter1d(np.array(pts), 2, axis=0, mode="nearest")


def _bone_box(box: tuple, step: float = BONE_STEP_MM) -> tuple[np.ndarray, np.ndarray]:
    """This CT's bone (as the model draws it: skullbase_nerves.SURFACE_LEVEL) on a grid of the frame over box
    ((lo, hi) per axis): the points (nx, ny, nz, 3) and the mask."""
    c = np.load(CT_BUILD / "bone.npz")
    f = np.load(CT_BUILD / "frame.npz")
    ax = [np.arange(lo, hi + 1e-6, step) for lo, hi in box]
    G = np.stack(np.meshgrid(*ax, indexing="ij"), -1)
    q = nib.affines.apply_affine(np.linalg.inv(c["a"]), G.reshape(-1, 3) @ f["R"].T + f["fossa"]).T
    b = ndimage.map_coordinates(c["b"].astype(np.float32), q, order=1, mode="constant").reshape(G.shape[:3]) > 0.4
    return G, b


def anterior_clinoids() -> dict:
    """Each side's anterior clinoid tip on this CT: CLINOID_BOX read back from its front in CLINOID_STEP_MM slices of y.
    The clinoid is the run of slices with bone from the box's front; where it thins to the run's end, the tip is the
    furthest-back bone of its last slice (as skullbase_v3_cavernous.landmarks takes it); where it thickens again behind
    its thinnest slice (a bridge of bone to the posterior clinoid), the centre of that slice. Fails if the tip lies on one
    of the box's faces (the box would be cutting the clinoid off)."""
    out = {}
    (x0, x1), (y0, y1), (z0, z1) = CLINOID_BOX
    for side, s in (("R", 1.0), ("L", -1.0)):
        xb = tuple(sorted((s * x0, s * x1)))
        G, b = _bone_box((xb, (y0, y1), (z0, z1)), CLINOID_STEP_MM)
        area = b.sum((0, 2))
        j = len(area) - 1
        if not area[j]:
            raise SystemExit(f"{side}: no bone at the front of the anterior clinoid's box {CLINOID_BOX}")
        while j > 0 and area[j - 1]:
            j -= 1
        k = j + int(np.argmin(area[j:]))                     # (the run's thinnest slice)
        if k == j:                                           # (the clinoid thins to its end: its own tip)
            p = G[:, j][b[:, j]]
            tip = p[np.argmin(p[:, 1])]
        else:                                                # (it thickens again behind: a bridge, at its waist)
            tip = G[:, k][b[:, k]].mean(0)
        faces = [abs(tip[0] - xb[0]), abs(tip[0] - xb[1]), abs(tip[1] - y0), abs(tip[1] - y1), abs(tip[2] - z0), abs(tip[2] - z1)]
        if min(faces) < CLINOID_STEP_MM / 2:
            raise SystemExit(f"{side}: the anterior clinoid's tip {tip.round(2)} lies on the face of its box {CLINOID_BOX}: widen it")
        out[side] = tip
    return out


def dorsum_base(ex2: dict) -> tuple[np.ndarray, np.ndarray]:
    """The base of the dorsum sellae (Young 2018's incisural line ends there), on this CT: the hindmost bone in the midline
    (within MIDLINE_MM) at the height of the hypophysial fossa's floor, the floor being the lowest top of the bone between
    the dorsum sellae and the tuberculum sellae (v2's fitted landmarks, seen from above). Returns it and the floor's
    deepest point."""
    lm = {l["name"]: np.array(l["ras"], float) for l in ex2["landmarks"]}
    ds, ts = lm["Dorsum sellae"], lm["Tuberculum sellae"]
    G, b = _bone_box(((-MIDLINE_MM, MIDLINE_MM), (ds[1] - 12.0, ts[1]), (ds[2] - 15.0, max(ds[2], ts[2]))))
    tops = []
    for j in range(G.shape[1]):
        y = G[0, j, 0, 1]
        col = b[:, j, :].any(0)          # (the midline slab's bone at each height, from below)
        if ds[1] + 1.0 < y < ts[1] - 1.0 and col.any() and not col[-1]:
            tops.append((G[0, j, np.nonzero(col)[0].max(), 2], y))     # the bone's top in this column
    zf, yf = min(tops)
    k = int(np.argmin(np.abs(G[0, 0, :, 2] - zf)))
    sl = b[:, :, k].any(0) & (G[0, :, 0, 1] < yf)
    j = int(np.argmax(sl))                               # (the hindmost bone at that height)
    return np.array([0.0, G[0, j, 0, 1], zf]), np.array([0.0, yf, zf])


def label_points(code: int) -> np.ndarray:
    """A TopBrain label's voxels, in the frame (n, 3)."""
    f = np.load(CT_BUILD / "frame.npz")
    img = nib.load(LABELS)
    m = np.asarray(img.dataobj) == code
    return (nib.affines.apply_affine(img.affine, np.argwhere(m)) - f["fossa"]) @ f["R"]


def dorsum_corner(ex2: dict) -> np.ndarray:
    """The dorsum sellae's superoposterior corner, where Adler measures the notch's length from: in the midline (within
    MIDLINE_MM), behind the hypophysial fossa's floor, the hindmost bone within DORSUM_CORNER_DROP_MM of the dorsum's top."""
    lm = {l["name"]: np.array(l["ras"], float) for l in ex2["landmarks"]}
    ds, ts = lm["Dorsum sellae"], lm["Tuberculum sellae"]
    _, floor = dorsum_base(ex2)
    G, b = _bone_box(((-MIDLINE_MM, MIDLINE_MM), (ds[1] - 12.0, ts[1]), (ds[2] - 15.0, max(ds[2], ts[2]) + 10.0)), 0.25)
    p = G[b]
    p = p[p[:, 1] < floor[1]]
    top = p[np.argmax(p[:, 2])]
    q = p[p[:, 2] >= top[2] - DORSUM_CORNER_DROP_MM]
    return q[np.argmin(q[:, 1])]


def notch_polygon(apex: np.ndarray, clinoids: dict, galen: np.ndarray | None = None) -> np.ndarray:
    """The notch seen from above (counter-clockwise): the convex hull of the midbrain's outline widened by EDGE_GAP_MM, the
    apex, the two anterior clinoid tips, and the vein of Galen (its label's outline, points (n, 2+)) widened by
    VESSEL_GAP_MM: it lies in the notch's apex, the posterior incisural space, and joins the straight sinus there (from 30
    November 2026: before, the notch tapered to a point at its hind end, and the vein's last 5 mm lay under the sheet)."""
    ang = np.linspace(0.0, 2.0 * np.pi, 32, endpoint=False)
    ring = np.c_[np.cos(ang), np.sin(ang)]
    M = np.array(MIDBRAIN_OUTLINE)
    P = [(M[:, None] + EDGE_GAP_MM * ring[None]).reshape(-1, 2), apex[None, :2], clinoids["R"][None, :2], clinoids["L"][None, :2]]
    if galen is not None:
        g = galen[ConvexHull(galen[:, :2]).vertices, :2]
        P.append((g[:, None] + VESSEL_GAP_MM * ring[None]).reshape(-1, 2))
    P = np.vstack(P)
    return P[ConvexHull(P).vertices]


def inside_polygon(poly: np.ndarray, xy: np.ndarray) -> np.ndarray:
    """Points (x, y) inside a convex polygon (counter-clockwise)."""
    xy = np.asarray(xy, float)[:, :2]
    out = np.ones(len(xy), bool)
    for k in range(len(poly)):
        a, b = poly[k], poly[(k + 1) % len(poly)]
        out &= (b[0] - a[0]) * (xy[:, 1] - a[1]) - (b[1] - a[1]) * (xy[:, 0] - a[0]) >= 0
    return out


def free_edge(ex2: dict, sts: np.ndarray) -> dict:
    """The free edge (the incisura's rim), drawn by rule. Seen from above: the notch polygon's outline (notch_polygon), from
    the right anterior clinoid round the apex to the left one: a U EDGE_GAP_MM round the midbrain, its apex at the vein of
    Galen's hind end (where it ends at the straight sinus), and on in front to the anterior clinoid processes, to which
    the free margin adheres (Rai 2018). Its height: beside the midbrain, Young 2018's incisural plane, level from side to
    side, through the Galenic venous confluence (the vein of Galen's front end) and the base of the dorsum sellae, which
    Young takes for the best estimate of the free edges (the midbrain roughly half above it); in front of the midbrain, a
    straight run up (or down) to the anterior clinoid tip; behind it, a straight run to the straight sinus's front end."""
    pl = incisural(ex2)
    apex, conf, base, slope = pl["apex"], pl["confluence"], pl["dorsumBase"], pl["slope"]   # (slope: the plane's height along y; level along x)
    _, floor = dorsum_base(ex2)
    acp = anterior_clinoids()
    poly = notch_polygon(apex, acp, label_points(GALEN))
    plane = lambda y: base[2] + (y - base[1]) * slope          # noqa: E731
    M = np.array(MIDBRAIN_OUTLINE)
    y0, y1 = M[:, 1].min(), M[:, 1].max()
    top = sts[np.argmax(sts[:, 1]), :3]                        # (the straight sinus's front end)
    if top[1] >= y0:
        raise SystemExit(f"the straight sinus's front end (y {top[1]:.1f}) does not lie behind the midbrain's outline (y {y0:.1f})")
    # the polygon's outline from the right clinoid round the back (clockwise) to the left one
    n = len(poly)
    i_r = int(np.argmin(np.linalg.norm(poly - acp["R"][:2], axis=1)))
    i_l = int(np.argmin(np.linalg.norm(poly - acp["L"][:2], axis=1)))
    ring = [poly[(i_r - k) % n] for k in range(((i_r - i_l) % n) + 1)]
    pts = []
    for a, b in zip(ring[:-1], ring[1:]):
        m = max(int(np.ceil(np.linalg.norm(b - a) / 0.25)), 1)
        pts.append(a + np.linspace(0, 1, m, endpoint=False)[:, None] * (b - a))
    xy = np.vstack(pts + [ring[-1][None]])
    side = np.where(xy[:, 0] >= apex[0], "R", "L")
    z = np.empty(len(xy))
    for i, (p, s) in enumerate(zip(xy, side)):
        if p[1] > y1:                                          # in front of the midbrain: on to the clinoid's tip
            c = acp[s]
            z[i] = plane(y1) + (p[1] - y1) / (c[1] - y1) * (c[2] - plane(y1))
        elif p[1] < y0:                                        # behind it: on to the straight sinus's front end
            z[i] = plane(y0) + (y0 - p[1]) / (y0 - top[1]) * (top[2] - plane(y0))
        else:
            z[i] = plane(p[1])
    E = np.c_[xy, z]
    d = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(E[:, :2], axis=0), axis=1))]
    return {"edge": E, "arc": d, "notch": poly, "apex": apex, "confluence": conf, "dorsumBase": base, "fossaFloor": floor,
            "dorsumCorner": dorsum_corner(ex2), "clinoidR": acp["R"], "clinoidL": acp["L"], "planeSlope": np.array(slope)}


def _source_key() -> str:
    """What the anchors depend on: the CT's bone and labels, v2's fitted model, and the code that reads them."""
    h = hashlib.sha1()
    for p in (CT_BUILD / "bone.npz", CT_BUILD / "frame.npz", CT_BUILD / "export.json", LABELS, Path(__file__),
              ROOT / "skullbase_v3_base.py", ROOT / "skullbase_nerves.py", *[CT_BUILD / f"{m}.glb" for m in ABOVE_MESHES]):
        h.update(hashlib.sha1(p.read_bytes()).digest())
    return h.hexdigest()[:16]


class Tentorium:
    """The surface, its footprint and the sinuses in it. Built once per set of inputs (tentorium.npz)."""

    def __init__(self, ex2: dict | None = None):
        cache = BUILD / "tentorium.npz"
        key = _source_key()
        if cache.exists():
            z = np.load(cache, allow_pickle=False)
            if str(z["key"]) == key:
                self._take({k: z[k] for k in z.files})
                return
        ex2 = ex2 or json.loads((CT_BUILD / "export.json").read_text())
        d = self._build(ex2)
        BUILD.mkdir(parents=True, exist_ok=True)
        np.savez(cache, key=key, **d)
        self._take(d)

    # ------------------------------------------------------------ construction
    @staticmethod
    def _build(ex2: dict) -> dict:
        import skullbase_v3_base as BASE
        f = np.load(CT_BUILD / "frame.npz")
        sin = BASE.traced_sinuses(ex2, f["fossa"], f["R"])
        tr = {s: np.c_[sin[s]["transverse"][0], sin[s]["transverse"][1]] for s in ("R", "L")}
        sts = label_line(STRAIGHT_SINUS)
        floor, _ = cranial_floor()
        ridge = {s: ridge_crest(ridge_guide(np.array(ex2["lines"][f"Superior petrosal sinus.{s.lower()}"]["runs"][0])[:, :3], tr[s][0, :3]), floor)
                 for s in ("R", "L")}
        A = np.vstack([tr["R"][::4, :3], tr["L"][::4, :3], sts[::3, :3], ridge["R"][::2], ridge["L"][::2]])
        kind = np.concatenate([np.full(len(tr["R"][::4]), 0), np.full(len(tr["L"][::4]), 0), np.full(len(sts[::3]), 1),
                               np.full(len(ridge["R"][::2]), 2), np.full(len(ridge["L"][::2]), 2)])
        _, keep = np.unique(np.rint(A[:, :2] / ANCHOR_CELL_MM).astype(int), axis=0, return_index=True)
        keep = np.sort(keep)
        A, kind = A[keep], kind[keep]
        att = A.copy()                                     # (the attachments' anchors: the outline of the sheet's footprint)
        # the porus trigeminus: where the trigeminal nerve crosses the ridge, the attached margin bridges over it, so the
        # crest's anchors within PORUS_HALF_MM of the crossing are raised to the nerve's top and PORUS_GAP_MM more
        raised = {}
        for sd, (px, py, top) in PORUS.items():
            m = (kind == 2) & (np.hypot(A[:, 0] - px, A[:, 1] - py) <= PORUS_HALF_MM)
            raised[sd] = A[m, 2].copy()
            A[m, 2] = np.maximum(A[m, 2], top + PORUS_GAP_MM)
        # the free edge (free_edge()): anchors every EDGE_STEP_MM along it, none within EDGE_CLEAR_MM of an attachment's
        # anchor seen from above, nor in a cell an attachment's anchor holds
        fe = free_edge(ex2, sts)
        E, arc = fe["edge"], fe["arc"]
        sa = np.arange(0.0, arc[-1] + 1e-6, EDGE_STEP_MM)
        Ea = np.stack([np.interp(sa, arc, E[:, k]) for k in range(3)], 1)
        cells = {tuple(c) for c in np.rint(att[:, :2] / ANCHOR_CELL_MM).astype(int)}
        ok = (cKDTree(att[:, :2]).query(Ea[:, :2])[0] >= EDGE_CLEAR_MM) \
            & np.array([tuple(c) not in cells for c in np.rint(Ea[:, :2] / ANCHOR_CELL_MM).astype(int)])
        Ea, sa = Ea[ok], sa[ok]
        # inside the notch, Young's plane itself (the incisural plane is what the notch's inside is measured against):
        # anchors every PLANE_STEP_MM, EDGE_CLEAR_MM inside the free edge, from the midbrain's back to the dorsum's base
        M = np.array(MIDBRAIN_OUTLINE)
        g = np.stack(np.meshgrid(np.arange(-40.0, 40.0 + 1e-6, PLANE_STEP_MM), np.arange(-60.0, 0.0 + 1e-6, PLANE_STEP_MM), indexing="ij"), -1).reshape(-1, 2)
        g = g[inside_polygon(fe["notch"], g) & (cKDTree(E[:, :2]).query(g)[0] >= EDGE_CLEAR_MM)
              & (cKDTree(att[:, :2]).query(g)[0] >= EDGE_CLEAR_MM)          # (as the edge's: clear of the attachments)
              & (g[:, 1] >= M[:, 1].min()) & (g[:, 1] <= fe["dorsumBase"][1])]
        Pa = np.c_[g, fe["dorsumBase"][2] + (g[:, 1] - fe["dorsumBase"][1]) * float(fe["planeSlope"])]
        A = np.vstack([A, Ea, Pa])
        kind = np.r_[kind, np.full(len(Ea), 3), np.full(len(Pa), 4)]
        # the sheet's footprint: where the fitted model's tentorium lies, seen from above
        V = [np.array(ex2["soft"][f"Tentorium cerebelli.{s}"]["verts"], float) for s in "rl"]
        T = [np.array(ex2["soft"][f"Tentorium cerebelli.{s}"]["tris"], int) for s in "rl"]
        allv = np.vstack(V)
        lo = np.floor(allv[:, :2].min(0)) - 3
        shape = tuple(np.ceil((allv[:, :2].max(0) + 3 - lo) / FOOT_STEP_MM).astype(int) + 1)
        W = np.zeros(shape, bool)
        for v, t in zip(V, T):
            for tri in v[t][:, :, :2]:
                mn = np.floor((tri.min(0) - lo) / FOOT_STEP_MM).astype(int)
                mx = np.ceil((tri.max(0) - lo) / FOOT_STEP_MM).astype(int)
                ii, jj = np.meshgrid(np.arange(mn[0], mx[0] + 1), np.arange(mn[1], mx[1] + 1), indexing="ij")
                p = lo + np.c_[ii.ravel(), jj.ravel()] * FOOT_STEP_MM
                a0, b0, c0 = tri
                den = (b0[1] - c0[1]) * (a0[0] - c0[0]) + (c0[0] - b0[0]) * (a0[1] - c0[1])
                if abs(den) < 1e-9:
                    continue
                w1 = ((b0[1] - c0[1]) * (p[:, 0] - c0[0]) + (c0[0] - b0[0]) * (p[:, 1] - c0[1])) / den
                w2 = ((c0[1] - a0[1]) * (p[:, 0] - c0[0]) + (a0[0] - c0[0]) * (p[:, 1] - c0[1])) / den
                ins = (w1 >= -0.05) & (w2 >= -0.05) & (w1 + w2 <= 1.05)
                W[ii.ravel()[ins], jj.ravel()[ins]] = True
        W = ndimage.binary_closing(W, iterations=2)
        # ... as far as this CT's own attachments: the fitted model's rim lies a few millimetres outside the traced
        # sinuses and the ridges' crests, over bone and over the middle fossa in front of the ridges, where the surface
        # carried on past its anchors would shut the temporal lobes off from the floor they lie on
        gx = lo + np.stack(np.meshgrid(np.arange(shape[0]), np.arange(shape[1]), indexing="ij"), -1).reshape(-1, 2) * FOOT_STEP_MM
        inside = ((Delaunay(att[:, :2]).find_simplex(gx) >= 0) | (cKDTree(att[:, :2]).query(gx)[0] <= FOOT_MARGIN_MM)).reshape(shape)
        # ... and open inside the free edge: the fitted model's own notch (inside the attachments' outline) filled, and the
        # notch drawn by rule taken out
        lab, _ = ndimage.label(inside & ~W)
        si = np.rint((np.array([0.0, -30.0]) - lo) / FOOT_STEP_MM).astype(int)
        if not ((si >= 0).all() and (si < np.array(shape)).all()):
            raise SystemExit(f"the notch's seed (0, -30) lies outside the footprint's raster {lo} + {shape}")
        seed = lab[tuple(si)]
        if seed:
            fill = lab == seed
            # (the fitted model's notch only: the hole it leaves inside the attachments' outline, not reaching the raster's
            # border, and no larger than NOTCH_FILL_MAX_CM2: a gap in the fitted footprint would let it spread past it)
            if fill[[0, -1]].any() or fill[:, [0, -1]].any() or fill.sum() * FOOT_STEP_MM ** 2 / 100 > NOTCH_FILL_MAX_CM2:
                raise SystemExit(f"the fitted model's notch, filled, spreads past it ({fill.sum() * FOOT_STEP_MM ** 2 / 100:.1f} cm2)")
            W |= fill
            notch_fill_cm2 = fill.sum() * FOOT_STEP_MM ** 2 / 100
        else:
            notch_fill_cm2 = 0.0
        W &= inside & ~inside_polygon(fe["notch"], gx).reshape(shape)
        # the posterior cerebral artery and the basal vein run in the crural and ambient cisterns above the tentorium:
        # where this CT's own (ABOVE_MESHES) lie over the sheet, it passes under them by VESSEL_GAP_MM. The free edge
        # beside the midbrain is lowered where it must be (its height the lower of Young's plane and that bound): in rounds,
        # each anchor of the edge within EDGE_BOUND_REACH_MM of a point the sheet passes too high under lowered by as much,
        # less with distance
        from glb import read_glb_full
        Vp = np.vstack([nd["positions"] for m in ABOVE_MESHES for nd in read_glb_full(CT_BUILD / f"{m}.glb").values()])
        ij = np.rint((Vp[:, :2] - lo) / FOOT_STEP_MM).astype(int)
        okv = (ij >= 0).all(1) & (ij < np.array(shape)).all(1)
        cov = np.zeros(len(Vp), bool)
        cov[okv] = W[tuple(ij[okv].T)]
        Vp = Vp[cov]
        ie = np.nonzero(kind == 3)[0]
        low = np.zeros(len(ie))
        te = cKDTree(A[ie, :2])
        ta = cKDTree(att[:, :2])
        va: dict = {}                                        # (the vessels' own anchors: cell -> [x, y, z, round last lowered])
        rounds, over = 0, 0.0
        for rounds in range(1, EDGE_BOUND_ROUNDS + 1):
            Az = A[:, 2].copy()
            Az[ie] -= low
            Va = np.array([v[:3] for v in va.values()]).reshape(-1, 3)
            e = RBFInterpolator(np.r_[A[:, :2], Va[:, :2]], np.r_[Az, Va[:, 2]], kernel="thin_plate_spline",
                                smoothing=SMOOTHING)(Vp[:, :2]) - (Vp[:, 2] - VESSEL_GAP_MM)
            bad = e > EDGE_BOUND_TOL_MM
            over = float(e.max(initial=0.0))
            if not bad.any():
                break
            # (near the free edge, its anchors lowered; further out (P3-P4 over the cerebellum), an anchor of the
            # vessel's own under it, one per ANCHOR_CELL_MM cell, lowered by as much each round)
            near = bad & (te.query(Vp[:, :2])[0] <= EDGE_BOUND_REACH_MM)
            if near.any():
                d = np.linalg.norm(A[ie, None, :2] - Vp[None, near, :2], axis=2)
                low += (np.clip(1.0 - d / EDGE_BOUND_REACH_MM, 0.0, None) * e[near][None]).max(1)
            far = np.nonzero(bad & ~near & (ta.query(Vp[:, :2])[0] >= EDGE_CLEAR_MM))[0]
            for i in far[np.argsort(-e[far])]:
                c = tuple(np.rint(Vp[i, :2] / ANCHOR_CELL_MM).astype(int))
                if c in va:
                    if va[c][3] == rounds:
                        continue
                    va[c] = [*va[c][:2], va[c][2] - e[i], rounds]
                elif c not in cells:
                    va[c] = [Vp[i, 0], Vp[i, 1], Vp[i, 2] - VESSEL_GAP_MM - EDGE_BOUND_TOL_MM, rounds]
        A[ie, 2] -= low
        Va = np.array([v[:3] for v in va.values()]).reshape(-1, 3)
        A = np.vstack([A, Va])
        kind = np.r_[kind, np.full(len(Va), 5)]
        # (the drawn edge lowered alike, between its anchors; past the last anchors, on the front runs, tapering to none at
        # the clinoid tips, which are bone)
        dz = np.interp(fe["arc"], np.r_[0.0, sa, fe["arc"][-1]], np.r_[0.0, low, 0.0])
        fe["edge"] = np.c_[fe["edge"][:, :2], fe["edge"][:, 2] - dz]
        fe["edgeLowered"] = dz
        fe["boundRounds"], fe["boundOverMm"] = np.array(rounds), np.array(over)
        fe["notchFillCm2"] = np.array(notch_fill_cm2)
        for sd in ("R", "L"):
            fe[f"porusRaised{sd}"] = raised[sd]
        return {"anchors": A, "kind": kind, "foot": W, "foot_lo": lo, "fitted": allv[::3],
                "tr_R": tr["R"], "tr_L": tr["L"], "sts": sts, "ridge_R": ridge["R"], "ridge_L": ridge["L"],
                **{f"fe_{k}": v for k, v in fe.items()}}

    def _take(self, d: dict) -> None:
        self.anchors, self.kind = np.asarray(d["anchors"], float), np.asarray(d["kind"], int)
        self.foot, self.foot_lo = np.asarray(d["foot"], bool), np.asarray(d["foot_lo"], float)
        self.fitted = np.asarray(d["fitted"], float)
        self.transverse = {"R": np.asarray(d["tr_R"], float), "L": np.asarray(d["tr_L"], float)}
        self.straight = np.asarray(d["sts"], float)
        self.ridge = {"R": np.asarray(d["ridge_R"], float), "L": np.asarray(d["ridge_L"], float)}
        self.free = {k[3:]: np.asarray(d[k], float) for k in d if k.startswith("fe_")}     # (free_edge())
        self._rbf = RBFInterpolator(self.anchors[:, :2], self.anchors[:, 2], kernel="thin_plate_spline", smoothing=SMOOTHING)
        self._hull = Delaunay(self.anchors[self.kind <= 2, :2])     # (the attachments' outline: not the free edge's anchors)
        self._back = cKDTree(self.anchors[self.kind == 0, :2])
        # the sinuses in it, as points with a radius (for walls()): the traced transverse sinuses, the labelled straight
        # sinus, and the superior petrosal sinuses, which run on the petrous ridges in the sheet's attached margin
        # (skullbase_v3_petrosal.py draws them resting on the crest: here a tube of PETROSAL_MM radius lying on it)
        crest = []
        for sd in ("R", "L"):
            C = self.ridge[sd]
            d = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
            u = np.arange(0.0, d[-1], 0.5)
            C = np.stack([np.interp(u, d, C[:, k]) for k in range(3)], 1)
            crest.append(np.c_[C[:, :2], C[:, 2] + PETROSAL_MM, np.full(len(C), PETROSAL_MM)])
        S = np.vstack([self.transverse["R"], self.transverse["L"], self.straight, *crest])
        self._sinus_tree, self._sinus_r = cKDTree(S[:, :3]), np.maximum(S[:, 3], SINUS_MIN_MM)

    # ------------------------------------------------------------ queries
    def height(self, xy: np.ndarray) -> np.ndarray:
        """The surface's height (frame z) over points (x, y)."""
        return self._rbf(np.asarray(xy, float)[:, :2])

    def covers(self, xy: np.ndarray) -> np.ndarray:
        """Whether the sheet lies over (x, y): inside its footprint."""
        ij = np.rint((np.asarray(xy, float)[:, :2] - self.foot_lo) / FOOT_STEP_MM).astype(int)
        ok = (ij >= 0).all(1) & (ij < np.array(self.foot.shape)).all(1)
        out = np.zeros(len(ij), bool)
        out[ok] = self.foot[tuple(ij[ok].T)]
        return out

    def fossa(self, xy: np.ndarray) -> np.ndarray:
        """Whether (x, y) lies over the posterior fossa: within the outline of the surface's attachments (the incisura
        included), under the sheet, or within FOSSA_MARGIN_MM of a transverse sinus (the occipital bone behind it)."""
        xy = np.asarray(xy, float)[:, :2]
        back = self._back.query(xy)[0] < FOSSA_MARGIN_MM
        return (self._hull.find_simplex(xy) >= 0) | self.covers(xy) | back

    def below(self, P: np.ndarray, by: float = 0.0) -> np.ndarray:
        """Points over the posterior fossa more than `by` mm below the surface (the surface carried on smoothly across
        the incisura): the infratentorial space."""
        P = np.asarray(P, float)
        out = np.zeros(len(P), bool)
        f = self.fossa(P)
        out[f] = P[f, 2] < self.height(P[f]) - by
        return out

    def sinus_depth(self, P: np.ndarray) -> np.ndarray:
        """How far inside a traced transverse sinus, the labelled straight sinus or a superior petrosal sinus's place on
        its ridge each point lies (positive inside), mm."""
        d, j = self._sinus_tree.query(np.asarray(P, float)[:, :3])
        return self._sinus_r[j] - d

    def walls(self, lo: np.ndarray, shape: tuple, step: float, side: str) -> np.ndarray:
        """On a grid of the frame, what the tentorium shuts off for the tissue on one side of it: for the cerebrum
        (side "above") everything under the sheet, for the cerebellum (side "below") everything over it; for both, the
        inside of the transverse and straight sinuses."""
        ax = [lo[k] + np.arange(shape[k]) * step for k in range(3)]
        XY = np.stack(np.meshgrid(ax[0], ax[1], indexing="ij"), -1).reshape(-1, 2)
        cov = self.covers(XY)
        h = np.full(len(XY), np.nan)
        h[cov] = self.height(XY[cov])
        h = h.reshape(shape[:2])[:, :, None]
        z = ax[2][None, None, :]
        with np.errstate(invalid="ignore"):
            wall = (z <= h) if side == "above" else (z >= h)
        # the sinuses: only near them
        S = self._sinus_tree.data
        rmax = float(self._sinus_r.max())
        i0 = np.maximum(np.floor((S.min(0) - rmax - lo) / step).astype(int), 0)
        i1 = np.minimum(np.ceil((S.max(0) + rmax - lo) / step).astype(int) + 1, np.array(shape))
        if (i1 > i0).all():
            sub = np.stack(np.meshgrid(*[ax[k][i0[k]:i1[k]] for k in range(3)], indexing="ij"), -1).reshape(-1, 3)
            ins = (self.sinus_depth(sub) > 0).reshape(tuple(i1 - i0))
            wall[i0[0]:i1[0], i0[1]:i1[1], i0[2]:i1[2]] |= ins
        return wall

    def sheet_points(self, step: float = 2.0) -> np.ndarray:
        """Points on the sheet, every `step` mm (for the fits' dura terms)."""
        n = np.ceil(np.array(self.foot.shape) * FOOT_STEP_MM / step).astype(int)
        xy = self.foot_lo + np.stack(np.meshgrid(np.arange(n[0]), np.arange(n[1]), indexing="ij"), -1).reshape(-1, 2) * step
        xy = xy[self.covers(xy)]
        return np.c_[xy, self.height(xy)]

    def content_hash(self) -> str:
        """What the two fits depend on (their caches are keyed by it)."""
        h = hashlib.sha1()
        for a in (self.anchors.round(3), self.kind, self.foot, self.foot_lo, self._sinus_tree.data.round(3), self._sinus_r.round(3)):
            h.update(np.ascontiguousarray(a).tobytes())
        h.update(json.dumps([SMOOTHING, FOOT_STEP_MM, SINUS_MIN_MM, FOSSA_MARGIN_MM, PETROSAL_MM]).encode())
        return h.hexdigest()[:16]

    def report(self) -> dict:
        """For the fit reports and the Methods text: the anchors, how closely the surface passes them, and how far the
        fitted model's tentorium lies from it."""
        res = self.height(self.anchors) - self.anchors[:, 2]
        fz = self.fitted[self.covers(self.fitted)]
        off = fz[:, 2] - self.height(fz)
        names = {0: "transverseSinus", 1: "straightSinus", 2: "petrousRidge", 3: "freeEdge", 4: "incisuralPlane", 5: "underVessels"}
        at = {}
        for s in ("R", "L"):
            P = self.transverse[s][:, :3]
            d = self.fitted[cKDTree(self.fitted[:, :2]).query(P[:, :2])[1], 2] - P[:, 2]
            at[f"fittedAboveTransverseSinus{s}Mm"] = round(float(np.median(d)), 1)
        d = self.fitted[cKDTree(self.fitted[:, :2]).query(self.straight[:, :2])[1], 2] - self.straight[:, 2]
        return {"anchors": {names[k]: int((self.kind == k).sum()) for k in names},
                "anchorMissMm": {"median": round(float(np.median(np.abs(res))), 2), "max": round(float(np.abs(res).max()), 2)},
                "footprintCm2": round(float(self.foot.sum() * FOOT_STEP_MM ** 2 / 100), 1),
                "fittedModelMinusSurfaceMm": {"median": round(float(np.median(off)), 1), "p5": round(float(np.percentile(off, 5)), 1),
                                              "p95": round(float(np.percentile(off, 95)), 1)},
                **at, "fittedBelowStraightSinusMm": {"median": round(float(np.median(-d)), 1), "max": round(float((-d).max()), 1)},
                "straightSinusRadiusMm": round(float(np.median(self.straight[:, 3])), 1),
                "transverseSinusRadiusMm": round(float(np.median(np.r_[self.transverse["R"][:, 3], self.transverse["L"][:, 3]])), 1),
                **({"freeEdge": self.edge_summary()} if self.free else {})}

    def edge_summary(self) -> dict:
        """The free edge drawn by rule: its landmarks, Young's plane, how far it was lowered under the posterior cerebral
        arteries and basal veins, the notch's size, and the porus."""
        fe, r2 = self.free, (lambda v: [round(float(x), 2) for x in v])
        E, dz = fe["edge"], fe["edgeLowered"]
        side = np.where(E[:, 0] >= fe["apex"][0], "R", "L")
        P = fe["notch"]
        w = []
        for y in np.arange(np.ceil(P[:, 1].min()), P[:, 1].max(), 0.5):
            xs = [a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) for a, b in zip(P, np.roll(P, -1, 0)) if (a[1] - y) * (b[1] - y) <= 0 and b[1] != a[1]]
            if len(xs) >= 2:
                w.append((max(xs) - min(xs), y))
        wmax, wy = max(w)
        out = {"gapMm": EDGE_GAP_MM, "apex": r2(fe["apex"]), "confluence": r2(fe["confluence"]), "dorsumBase": r2(fe["dorsumBase"]),
               "anteriorClinoids": {"R": r2(fe["clinoidR"]), "L": r2(fe["clinoidL"])}, "planeSlope": round(float(fe["planeSlope"]), 3),
               "notchWidestMm": round(float(wmax), 1), "notchWidestAtY": round(float(wy), 1),
               "notchLengthMm": round(float(fe["dorsumBase"][1] - fe["apex"][1]), 1),       # (seen from above, along y, from the dorsum's base)
               "dorsumCorner": r2(fe["dorsumCorner"]),
               "notchLengthAdlerMm": round(float(np.linalg.norm(fe["dorsumCorner"] - fe["apex"])), 1),   # (3D, from its superoposterior corner)
               "notchFillCm2": round(float(fe.get("notchFillCm2", np.nan)), 1),
               "belowPlaneMaxMm": {s: round(float(dz[side == s].max(initial=0.0)), 1) for s in ("R", "L")},
               "vesselBoundRounds": int(fe["boundRounds"]), "vesselBoundMissMm": round(float(fe["boundOverMm"]), 2),
               "porus": {s: {"crossing": list(PORUS[s][:2]), "nerveTopMm": PORUS[s][2], "crestRaisedFromMm": r2(fe[f"porusRaised{s}"]),
                             "toMm": round(PORUS[s][2] + PORUS_GAP_MM, 2)} for s in ("R", "L")}}
        return out


CEREBRUM = ("br_frontal_lobe", "br_parietal_lobe", "br_temporal_lobe", "br_occipital_lobe", "br_insula", "br_cingulate_gyrus", "br_medial_wall")
CEREBELLUM = ("pf_cerebellar_hemisphere", "pf_vermis", "pf_tonsil")
BETWEEN_LO, BETWEEN_HI = (-80.0, -115.0, -60.0), (80.0, 10.0, 50.0)   # the grid the two are compared on (frame mm)
OVERLAP_MAX_ML = 1.0         # the cerebrum and the cerebellum may share at most this much space
SINUS_MAX_SHARE = 0.05       # ... and at most this share of the lumen of the sinuses in the tentorium (walls()) may lie in either
EDGE_NEAR_MM = 3.0           # (between()'s report: what lies on the wrong side of the sheet this near the free edge, seen from above)


def between(build: Path = BUILD, step: float = 1.0) -> dict:
    """The cerebrum and the cerebellum as built (at rest), against each other, the sheet and the sinuses in it, on a
    grid: the space they share (each hemisphere is the closed surface its pieces make together; each cerebellar piece
    is closed on its own), how much of each lies on the other's side of the sheet, and the share of the transverse
    and straight sinuses' lumen that lies inside either."""
    from glb import read_glb_full
    from skullbase_brain import fill
    t = Tentorium()
    lo = np.array(BETWEEN_LO)
    shape = tuple(np.ceil((np.array(BETWEEN_HI) - lo) / step).astype(int) + 1)
    cer = np.zeros(shape, bool)
    sides: dict = {}
    for f in CEREBRUM:
        for name, nd in read_glb_full(build / f"{f}.glb").items():
            sides.setdefault(name, []).append((nd["positions"], nd["indices"]))
    for parts in sides.values():
        off = np.cumsum([0] + [len(P) for P, _ in parts])
        cer |= fill(np.vstack([P for P, _ in parts]), np.vstack([T + o for (_, T), o in zip(parts, off)]), lo, shape, step)
    cb = np.zeros(shape, bool)
    for f in CEREBELLUM:
        for nd in read_glb_full(build / f"{f}.glb").values():
            cb |= fill(nd["positions"], nd["indices"], lo, shape, step)
    ax = [lo[k] + np.arange(shape[k]) * step for k in range(3)]
    XY = np.stack(np.meshgrid(ax[0], ax[1], indexing="ij"), -1).reshape(-1, 2)
    cov = t.covers(XY)
    h = np.full(len(XY), np.nan)
    h[cov] = t.height(XY[cov])
    h = h.reshape(shape[:2])[:, :, None]
    z = ax[2][None, None, :]
    with np.errstate(invalid="ignore"):
        under, over = cer & (z < h), cb & (z > h)
        deep = float(np.max(np.where(under, h - z, 0.0), initial=0.0))
        high = float(np.max(np.where(over, z - h, 0.0), initial=0.0))
    G = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
    lumen = (t.sinus_depth(G) > 0).reshape(shape)
    ml = step ** 3 / 1000
    # (what lies on the wrong side within EDGE_NEAR_MM of the free edge, seen from above: a part whose surface lies in the
    # notch on one side of the edge and over the sheet on the other passes under the edge's lip between its vertices;
    # a vertex test finds none of it)
    if t.free:
        near = (cKDTree(t.free["edge"][:, :2]).query(XY)[0] <= EDGE_NEAR_MM).reshape(shape[:2])[:, :, None]
    else:
        near = np.zeros(shape[:2] + (1,), bool)
    return {"gridMm": step, "cerebrumMl": round(float(cer.sum() * ml), 1), "cerebellumMl": round(float(cb.sum() * ml), 1),
            "overlapMl": round(float((cer & cb).sum() * ml), 2),
            "cerebrumUnderSheetMl": round(float(under.sum() * ml), 2), "cerebrumDeepestUnderMm": round(deep, 1),
            "cerebrumUnderSheetNearEdgeMl": round(float((under & near).sum() * ml), 2),
            "cerebellumOverSheetMl": round(float(over.sum() * ml), 2), "cerebellumHighestOverMm": round(high, 1),
            "cerebellumOverSheetNearEdgeMl": round(float((over & near).sum() * ml), 2),
            "sinusLumenMl": round(float(lumen.sum() * ml), 2),
            "sinusInCerebrumShare": round(float((lumen & cer).sum() / max(lumen.sum(), 1)), 3),
            "sinusInCerebellumShare": round(float((lumen & cb).sum() / max(lumen.sum(), 1)), 3)}


def check(b: dict) -> list[tuple[bool, str]]:
    """For skullbase_v3.py's validation, on between()'s report."""
    return [(b["overlapMl"] <= OVERLAP_MAX_ML, f"cerebrum and cerebellum share {b['overlapMl']} ml"),
            (b["sinusInCerebrumShare"] <= SINUS_MAX_SHARE, f"{100 * b['sinusInCerebrumShare']:.0f} % of the tentorium's sinuses' lumen inside the cerebrum"),
            (b["sinusInCerebellumShare"] <= SINUS_MAX_SHARE, f"{100 * b['sinusInCerebellumShare']:.0f} % of the tentorium's sinuses' lumen inside the cerebellum")]


def incisural(ex2: dict) -> dict:
    """Young's incisural plane on this CT (free_edge()'s, from the CT alone): the notch's apex (the vein of Galen's hind end),
    the Galenic confluence (its front end), the dorsum's base, and the plane's height along y."""
    G = label_points(GALEN)
    apex = G[G[:, 1] <= G[:, 1].min() + 1.0].mean(0)
    conf = G[G[:, 1] >= G[:, 1].max() - 1.0].mean(0)
    base, _ = dorsum_base(ex2)
    slope = (conf[2] - base[2]) / (conf[1] - base[1])
    return {"apex": apex, "confluence": conf, "dorsumBase": base, "slope": slope}


def mirrored(xy: np.ndarray, a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Points (x, y) mirrored about the line through a and b (seen from above)."""
    u = (b[:2] - a[:2]) / np.linalg.norm(b[:2] - a[:2])
    d = xy[:, :2] - a[:2]
    return a[:2] + 2 * (d @ u)[:, None] * u - d


def outline_points(V: np.ndarray, pl: dict) -> np.ndarray:
    """The midbrain's section in the band (within OUTLINE_BAND_MM of Young's plane), mirrored about the apex-dorsum line and
    joined to itself, seen from above: the convex hull's corners."""
    h = pl["dorsumBase"][2] + (V[:, 1] - pl["dorsumBase"][1]) * pl["slope"]
    S = V[np.abs(V[:, 2] - h) <= OUTLINE_BAND_MM, :2]
    P = np.vstack([S, mirrored(S, pl["apex"], pl["dorsumBase"])])
    return P[ConvexHull(P).vertices]


def outline(path: Path = BUILD / "pf_midbrain.glb") -> str:
    """MIDBRAIN_OUTLINE's text from a midbrain GLB as write_glb writes it (outline_points: its section within
    OUTLINE_BAND_MM of Young's plane, mirrored and joined, seen from above, frame mm), and its half-widths either side of
    the apex-dorsum line (as a comment)."""
    from glb import read_glb_full
    V = np.vstack([nd["positions"] for nd in read_glb_full(path).values()])
    pl = incisural(json.loads((CT_BUILD / "export.json").read_text()))
    H = outline_points(V, pl)
    h = pl["dorsumBase"][2] + (V[:, 1] - pl["dorsumBase"][1]) * pl["slope"]
    S = V[np.abs(V[:, 2] - h) <= OUTLINE_BAND_MM]
    u = (pl["dorsumBase"][:2] - pl["apex"][:2]) / np.linalg.norm(pl["dorsumBase"][:2] - pl["apex"][:2])
    d = S[:, :2] - pl["apex"][:2]
    side = u[0] * d[:, 1] - u[1] * d[:, 0]                 # (positive: left of the line looking forward)
    return (", ".join(f"({x:.2f}, {y:.2f})" for x, y in H)
            + f"\n# the section's half-widths: left {side.max():.2f}, right {-side.min():.2f} mm; {len(S)} of {len(V)} vertices")


def porus(path: Path = BUILD / "tb_trigeminal_nerve_v.cleared.glb") -> dict:
    """PORUS from a trigeminal nerve GLB as write_glb writes it: per side, the mean of its vertices within 1 mm of the
    crest seen from above (its section where it crosses the crest), and the highest of those (the crest read from the
    cache, whatever its key: the crest does not depend on the free edge)."""
    from glb import read_glb_full
    z = np.load(BUILD / "tentorium.npz", allow_pickle=False)
    out = {}
    for sd, nd in sorted(read_glb_full(path).items()):
        V = np.asarray(nd["positions"], float)
        X = V[cKDTree(z[f"ridge_{sd}"][:, :2]).query(V[:, :2])[0] < 1.0]
        c = X.mean(0)
        out[sd] = (round(float(c[0]), 2), round(float(c[1]), 2), round(float(X[:, 2].max()), 2))
    return out


def edge_report(t: "Tentorium", meshes: dict) -> dict:
    """The fitted meshes against the free edge and the sheet, for skullbase_v3.py's validation. meshes: id -> {side:
    vertices}. The midbrain: its section in the outline's band (within OUTLINE_BAND_MM of Young's plane) inside the notch
    and its gap to the drawn edge seen from above; every vertex's distance from the drawn edge (3D); its vertices over
    the footprint within EDGE_GAP_MIN_MM of the sheet (through it); the trigeminal nerve: its vertices over the footprint
    above the sheet, its crossing of the crest against PORUS, and its gap under the sheet there (within PORUS_HALF_MM of
    the crossing); the vessels the sheet passes under (ABOVE_MESHES): their vertices over the footprint under it."""
    out = {}
    fe = t.free
    E = fe["edge"]
    M = np.vstack(list(meshes["pf_midbrain"].values()))
    h = fe["dorsumBase"][2] + (M[:, 1] - fe["dorsumBase"][1]) * float(fe["planeSlope"])
    band = np.abs(M[:, 2] - h) <= OUTLINE_BAND_MM
    inside = inside_polygon(fe["notch"], M[band])
    gap = cKDTree(E[:, :2]).query(M[band, :2])[0]
    cov = t.covers(M)
    hs = np.full(len(M), np.nan)
    hs[cov] = t.height(M[cov])
    through = cov & (np.abs(M[:, 2] - hs) < EDGE_GAP_MIN_MM)
    out["midbrain"] = {"bandVertices": int(band.sum()), "outsideNotch": int((~inside).sum()), "edgeGapMinMm": round(float(gap.min()), 2),
                       "edge3dMinMm": round(float(cKDTree(E).query(M)[0].min()), 2), "throughSheet": int(through.sum()),
                       "overSheet": int((cov & (M[:, 2] > hs)).sum()), "underSheet": int((cov & (M[:, 2] < hs)).sum())}
    out["trigeminal"] = {}
    for sd, V in meshes["tb_trigeminal_nerve_v"].items():
        c = t.covers(V)
        hv = np.full(len(V), np.nan)
        hv[c] = t.height(V[c])
        above = c & (V[:, 2] > hv)
        cr = V[cKDTree(t.ridge[sd][:, :2]).query(V[:, :2])[0] < 1.0]
        near = c & (np.hypot(V[:, 0] - PORUS[sd][0], V[:, 1] - PORUS[sd][1]) <= PORUS_HALF_MM)
        out["trigeminal"][sd] = {"aboveSheet": int(above.sum()), "aboveSheetMaxMm": round(float((V[above, 2] - hv[above]).max(initial=0.0)), 2),
                                 "crossingFromPorusMm": round(float(np.hypot(*(cr[:, :2].mean(0) - np.array(PORUS[sd][:2])))), 2) if len(cr) else None,
                                 "porusGapMm": round(float((hv[near] - V[near, 2]).min()), 2) if near.any() else None}
    out["above"] = {}
    for sid in ABOVE_MESHES:
        for sd, V in meshes[sid].items():
            c = t.covers(V)
            under = c & (V[:, 2] < t.height(V))
            out["above"][f"{sid} {sd}"] = {"underSheet": int(under.sum()), "underSheetMaxMm": round(float((t.height(V[under]) - V[under, 2]).max(initial=0.0)), 2)}
    return out


def main() -> int:
    if sys.argv[1:2] == ["outline"]:
        print(outline(Path(sys.argv[2]) if len(sys.argv) > 2 else BUILD / "pf_midbrain.glb"))
        return 0
    if sys.argv[1:2] == ["porus"]:
        print(porus(Path(sys.argv[2]) if len(sys.argv) > 2 else BUILD / "tb_trigeminal_nerve_v.cleared.glb"))
        return 0
    t = Tentorium()
    print(json.dumps(t.report(), indent=1))
    print("content", t.content_hash())
    b = between()
    print(json.dumps(b, indent=1))
    for ok, msg in check(b):
        print("ok  " if ok else "FAIL", msg)
    return 0


if __name__ == "__main__":
    sys.exit(main())
