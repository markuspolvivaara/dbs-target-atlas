"""Skull base v3: craniotomies cut out of the CT's bone for the surgical views: the right pterional, the right lateral
supraorbital (LSO), the right parasagittal one of the interhemispheric approach, the midline suboccipital and right
retrosigmoid ones, the right orbitozygomatic (the pterional flap and a second, orbitozygomatic piece: Yilmaz 2025) and the
right far lateral craniectomy (Pai 2018, Bruneau 2008).

  pipeline/.venv/bin/python -I -W ignore pipeline/skullbase_v3_approach.py      (then skullbase_v3.py takes its items)

The bone is v3's skull (pipeline/skullbase_v3_skull.py: the CT's own bone where the scan reaches, the fitted Z-Anatomy
model beyond it; skull_bone.npz on the CT's 0.5 mm grid, the surface the model draws), or without it Skull base v2's mask
(pipeline/data/build/skullbase-ct/bone.npz). The flap is drawn as an outline through burr holes on this skull, seen along the outward direction at
the pterion: the bone it removes is, along each line of sight through the outline, the first run of bone from outside
(the skull's thickness there; gaps under FLAP_GAP_MM, the diploe and air cells, bridged, but never across the cranial
cavity, so the floor beyond it stays; the run lying on the cavity when there are more, so a thin shell outside the skull is
passed over), where that run starts near the outer surface (not more than FLAP_DEEPER_MM deeper
than the flap's median). The pterional then has the lateral two-thirds of the sphenoid ridge drilled and,
on v3, the side wall down to the middle fossa floor (squama_to_floor()). Its
burr holes follow Yilmaz 2025 and Sevgi 2026; the LSO's single burr hole and basal drilling follow Cha 2012 and
Choque-Velasquez 2018, its outline placed by hand on this skull (cited on the page, src/skullbase/approaches.ts); where the
sources give no number the drawing says so ("illustrative"). The landmarks are the Z-Anatomy model's fitted onto this CT
(Skull base v2).

A bone the cut touches keeps its own mesh (v3's skull, else v2's) except within BAND_MM of the cut; there it takes the
surface of the cut mask, meshed as that skull was meshed (same level, smoothing, face density and baked shading), each
new face going to the bone of the nearest of its faces. So the cut bone meets its untouched neighbours exactly as in v2,
with no gap or overlap; only the cut's walls and the band around them are new.
Writes pipeline/data/build/skullbase-v3/approach.json (the cut bones, the bone removed, how it was drawn).
"""
from __future__ import annotations

import gc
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

REPO = ROOT.parent
OVER_SSC_NAME = "Bone over the superior semicircular canal"   # (skullbase_v3.OVER_SSC: the arcuate eminence on the canal)
from build import isosurface  # noqa: E402

# the model the craniotomies are cut on: v3 (this CT, the default) or v1 (the Z-Anatomy model, SB_PROFILE=v1: its own bones
# rasterised by skullbase_v1_skull.py, its own landmarks, its own sinuses; its skull's sutures leave gaps the 5 mm seal of
# the cranial cavity does not close, so the cavity is found with V1_CAVITY_SEAL_MM)
import os  # noqa: E402
PROFILE = os.environ.get("SB_PROFILE", "v3")
V1_CAVITY_SEAL_MM = 7.0
EAR_OWN = "Z-Anatomy's ear" if PROFILE == "v1" else "the registered ear"
SINUSES_OWN = "Z-Anatomy's own (its centre lines and radii)" if PROFILE == "v1" else "this CT's own (traced through its lumen)"
SINUSES_OWN_PL = "Z-Anatomy's own sinuses (their centre lines and radii)" if PROFILE == "v1" else "this CT's own sinuses (traced through their lumen)"
V1_FLAP_RUN_MM = 14.0     # (Skull.flap on v1: a flap's run along a line of sight at most this deep)
V1_FLOOR_COS = 0.85       # (... and lies within about 32 degrees of flat, its nearest cavity that near straight up)
V1_FLOOR_BELOW_MM = 15.0  # (Skull.keep_floor on v1: a floor has no cranial cavity this near straight below it)
if PROFILE == "v1":
    CT_BUILD = ROOT / "data" / "build" / "skullbase"
    BUILD = CT_BUILD
    K.CAVITY_SEAL_MM = V1_CAVITY_SEAL_MM
    GEN_PREFIX = "sb"
else:
    CT_BUILD = ROOT / "data" / "build" / "skullbase-ct"
    BUILD = ROOT / "data" / "build" / "skullbase-v3"
    GEN_PREFIX = "sbv3"
SKULL = BUILD / "skull_bone.npz"        # the model's skull (skullbase_v3_skull.py, skullbase_v1_skull.py), when built
STEP = 0.5
FLAP_GAP_MM = 8.0       # bridged within a run: the diploe and air cells (the cranial cavity behind is wider)
FLAP_DEEPER_MM = 10.0
OUT_MM = 40.0           # lines of sight start this far outside the outline's centre
SUTURE_MM = 0.5         # (cut_bones: by a suture, a new face this close to a whole bone's face is that bone's; else a cut bone's)
BAND_MM = 3.0           # a cut bone keeps v2's mesh farther than this from the cut
FLOOR_REACH_MM = 12.0   # a flap keeps the cranial floor's level this far in front of / beside the cavity
FLOOR_NEAR_MM = 6.0     # bone is floor when its nearest cavity, within this, lies mostly straight above it
SLOT_MM = 1.5           # a slot or pocket narrower than about twice this, left by a flap in the bone it keeps, is not cut
SEAL_APART_MM = 1.5     # (a pinhole: open to the outside this far or more from the opening)
SEAL_MM = 2.0           # a pinhole the smoothed cut edge would wear through thin bone beside a flap: the bone this far round it kept
HALF_TAKEN_DEEP_MM = 1.5    # (half_taken(), the model check's measure: bone of the cut this far from kept bone is not its edge)
RIDGE_RADIUS_MM = 6.0   # the lateral sphenoid ridge is drilled this far around its line (illustrative)
EDGE_SHARE = 0.5        # basal drilling: the opening's edge where the ridge starts taken back towards the cavity, over this
                        # share of the ridge drilling's reach from the pterion (the residual sphenoid wing and temporal squama:
                        # Yilmaz 2025) ...
EDGE_FROM_OPENING_MM = 6.0   # ... the bone within this of the opening ...
EDGE_FROM_CAVITY_MM = 6.0    # ... and of the cranial cavity ...
EDGE_FROM_LINE_MM = 14.0     # ... and of the drilling's line (illustrative) ...
EDGE_KEEP_MM = 1.5           # ... keeping this much bone over the orbit (and anything else outside but the opening)
CLINOID_TIP_MM = 5.0    # the clinoidectomy (a switch in the pterional and orbitozygomatic views): the bone within this of the
                        # anterior clinoid process's tip ...
CLINOID_PAST_MM = 2.0   # ... and the rest of the ridge between the fossae, from where the drilling stops to this past the tip
RIDGE_SHARE = 2 / 3     # ... its lateral two-thirds, from the pterion towards the anterior clinoid process's tip (Yasargil's
                        # modification removed two-thirds of the sphenoid wing: Yilmaz 2025)
PT_BULGE = (0.03, 0.15, 0.15, 0.15)   # the pterional flap: a smooth curve through its burr holes (frontal, keyhole, root,
                        # posterior), each side bowed out by this share of its length at its middle (an oval, as a
                        # craniotome cuts it; illustrative)
PT_ROUND_MM = 2.5       # the corners the floor's rule leaves in it rounded over this (a Gaussian of the cut, within the flap)
PT_SOFT_MM = 1.0        # its edge smoothed as the LSO's (illustrative)
PT_EDGE_MM = 5.0        # within this of its outline its smoothed edge never takes bone outside the cut (Skull.soft)
LSO_MEAN_AREA = 1275.4  # mm2: the mean LSO craniotomy in Cha 2012 (61 patients; the flap "about 3 x 4 cm")
# the LSO outline, placed by hand on this skull (hand placement is allowed in v3, and labelled): offsets in mm from the
# fitted landmarks (right side), drawn wider than the mean on purpose, to show the anatomy, but not much taller
# (illustrative)
LSO_OUTLINE = [
    ("(Supra-orbital notch)", (12.0, -2.0, 4.0)),               # basal, medial: at the orbital roof's level, behind the field of view's edge
    ("Zygomatic process of frontal bone", (0.0, -2.0, 5.0)),    # basal: just above the frontozygomatic suture, at the floor's level
    ("Sphenoidal angle of parietal bone", (0.0, 4.0, 3.0)),     # basal, lateral: at the pterion (the sphenoid ridge's end)
    ("Sphenoidal angle of parietal bone", (0.0, -12.0, 16.0)),  # the burr hole: posteriorly, just below the temporal line
    ("Sphenoidal angle of parietal bone", (-5.0, -8.0, 36.0)),  # upper, posterior (in front of the coronal suture)
    ("Zygomatic process of frontal bone", (-7.0, -3.0, 40.0)),  # upper, anterior
    ("(Supra-orbital notch)", (12.0, -7.0, 30.0)),              # upper, medial
]
LSO_BURR_HOLE = 3
LSO_SOFT_MM = 1.0       # the LSO's cut edge smoothed over this (Gaussian), its outline rounded through the points above and the
                        # depth of the cut smoothed between neighbouring lines of sight, so the rim is not jagged (illustrative)
SMOOTH_DEPTH_MM = 1.5   # (that depth smoothing's width)
FLAKE_MM2 = 30.0        # with a smoothed edge, loose pieces of bone smaller than this left at the cut are dropped
IH_FRONT_MM = 40.0      # the interhemispheric craniotomy: from this far in front of bregma ...
IH_BACK_MM = 20.0       # ... to this far behind it (illustrative; "precoronal parasagittal", Nair 2016) ...
IH_WIDTH_MM = 40.0      # ... and this wide, from the midline to the right (illustrative)
RS_FLAP_MM = (28.0, 35.0)   # the retrosigmoid flap's edges: back along the transverse sinus, down along the sigmoid (larger
                            # than Jian 2021's keyhole of 18-20 x 20-25 mm; Tang 2025: craniotomies a mean 3.8 cm across)
RS_CORNER_CUTS = 3          # its corners rounded by this many rounds of corner cutting (Chaikin)
RS_SINUS_GAP_MM = 0.0       # ... this far off the sinuses' margins (Jian 2021: the window's margins against them)
RS_DRILL_BEHIND_MM = 3.5    # its burr hole this far behind and below the keypoint (Jian 2021: the keypoint 3-4 mm
                            # anterosuperior to the drilling point)
RS_SOFT_MM = 1.0            # its edge smoothed as the LSO's
SO_BELOW_IOP_MM = 10.0  # the suboccipital craniotomy: its upper edge this far below the internal occipital protuberance
                        # (the confluence of the sinuses) ...
SO_HALF_WIDTH_MM = 25.0  # ... this far to each side of the midline (illustrative) ...
SO_RIM_HALF_MM = 12.0   # ... down to the foramen magnum, its posterior rim taken this far to each side of the midline ...
SO_PAST_RIM_MM = 4.0    # ... the outline's lower edge this far inside the opening, so the rim goes with the flap
SO_DEEPER_MM = 25.0     # the squama curves from upright to nearly flat over the flap: its outer surface lies up to this much
                        # deeper than the median along the line of sight (the clivus, seen through the foramen, lies deeper)

OZ_NOTCH_LATERAL_MM = 4.0   # the orbitozygomatic bar: from this far lateral to the supraorbital notch (Yilmaz 2025: the
#                             first orbital cut lateral to the supraorbital ridge) ...
OZ_PAST_FZ_MM = 5.0         # ... to this far lateral to the frontozygomatic suture (the last cut "just lateral" to it) ...
OZ_ROOF_MM = 25.0           # ... with the orbital roof this far back from the rim (towards the superior orbital fissure; illustrative)
OZ_RIM_ABOVE_MM = 8.0       # (the rim's bone from this far above the higher of the two points read (Skull.own_lm) for the
#                             supraorbital notch and the zygomatic process of the frontal bone. On v3's right they are the
#                             right's own, located by right_points(): a point near the notch (on the orbital roof's
#                             under-surface, a few mm behind the margin) and the upper end of the frontozygomatic suture,
#                             which lies below the fitted model's label on the process (3.5 mm on the left). On v1 they
#                             are Z-Anatomy's points as Skull.lm gives them, x made positive ...
OZ_RIM_BELOW_MM = 8.0       # ... down to this far below the point for the process: v1 (Z-Anatomy's point on the process) ...
OZ_RIM_BELOW_OWN_MM = 0.0   # ... and on v3's right down to the suture's upper end itself (the owner's choice, December 2026:
#                             8 mm below it took most of the drilled sphenoid ridge into the orbital piece); illustrative)
OZ_ARCH_FRONT_MM = 8.0      # the zygomatic arch: from this far in front of the zygomatic bone's back end ...
OZ_ARCH_ROOT_Y = 0.0        # ... back to its root in front of the articular tubercle (y in the frame; illustrative) ...
OZ_ARCH_HALF_MM = 7.0       # ... the arch's bone this far above and below its line, lateral of OZ_ARCH_LATERAL_MM
OZ_ARCH_LATERAL_MM = 50.0
OZ_ZYGOMA_BELOW_MM = 5.0    # the zygoma's body taken down to this far below the arch's level (about 1 cm below its processes'
#                             junction; illustrative) ...
OZ_ZYGOMA_LATERAL_MM = 33.0 # ... lateral of this (the infraorbital rim's medial part, the maxillary process, kept; illustrative)
FL_TRANSVERSE_MM = 30.0     # the far lateral craniectomy: its upper edge along the transverse sinus' lower margin for
#                             this far from the junction (illustrative) ...
FL_SIGMOID_MM = 35.0        # ... its lateral edge along the sigmoid sinus' posterior margin for this far down it (towards
#                             the jugular bulb, beside the condyle; illustrative) ...
FL_RIM_MM = (3.0, 16.0)     # ... and below, the foramen magnum's posterior rim taken from x = 3 to 16 mm (to the
#                             condyle), the outline SO_PAST_RIM_MM inside the opening so the rim goes with it
FL_CORNER_CUTS = 3          # its corners rounded by this many rounds of corner cutting (Chaikin)
FL_BOW = 0.22               # its medial edge bowed outwards by this share of its length (illustrative)
FL_CONDYLE_SHARE = 1 / 3    # the occipital condyle's posterior third drilled (Pai 2018: the posterior 30-40 %)
FL_CONDYLE_MM = 11.0        # (the condyle's bone within this of its landmark)

KW_FLAP_MM = (40.0, 32.0)   # the Kawase approach's temporal flap: this long (front to back) and high (illustrative; about the
#                             1272 mm2 Signoretti 2025 measured) ...
KW_FRONT_SHARE = 2 / 3      # ... two thirds of it in front of the external auditory canal (Flores-Justa 2021)
KW_KEEP_MM = {              # the petrous apex drilled within the rhomboid, down to the inferior petrosal sinus, kept this far
    "Internal carotid artery (petrous and lacerum parts)": 1.5,      # off what must not be entered (illustrative margins)
    "Scala tympani": 1.5, "Scala vestibuli, vestibule and semicircular canals": 1.5,
    "Vestibulocochlear nerve (VIII)": 1.0, "Facial nerve (VII)": 1.5,     # (the nerves of the meatus, drawn through it)
    "Mandibular nerve (V3)": 1.0, "Trigeminal ganglion": 1.0, "Greater petrosal nerve": 0.5, "Abducens nerve (VI)": 1.0,
}
if PROFILE == "v1":         # (v1's names for them: Z-Anatomy draws the carotid whole, the labyrinth as its cochlea and
    KW_KEEP_MM = {          # vestibule, the nerves of the meatus as VIII, the trigeminal ganglion with its nerve)
        "Internal carotid artery": 1.5, "Cochlea": 1.5, "Vestibule and semicircular canals": 1.5,
        "Vestibulocochlear nerve (VIII)": 1.0, "Facial nerve (VII)": 1.5, "Mandibular nerve (V3)": 1.0, "Trigeminal nerve (V)": 1.0,
        "Greater petrosal nerve": 0.5, "Abducens nerve (VI)": 1.0,
        # (the right cochlear nerve was mirrored in after the cut was made, and the drilling ran through it: the site
        # audit's check of 2026-11-19; the vestibular nerve beside it)
        "Cochlear nerve": 1.0, "Vestibular nerve": 1.0,
    }
KW_V1_SOFT_MM = 1.0
ST_FLAP_MM = (50.0, 50.0)   # the subtemporal approach's temporal flap: this long (front to back) and high, centred front to
#                             back over the zygomatic arch's root (Nakov 2017: 5 x 5 cm, centred above the root of the zygoma)
ST_WALL_MM = 12.0           # ... of the bone that lies on the cranial cavity (within this of it, straight inwards): the
#                             lateral wall of the orbit, in front of the middle fossa, stays
ST_BONES = ("Temporal bone", "Sphenoid bone", "Parietal bone")   # ... and of these bones only: the zygoma and its arch stay
# the zygomatic arch's root, found on the skull from the side: going back from the front, the arch is a bar of bone at
# least ARCH_BAR_MM high (within ARCH_BAND_MM below and above the middle fossa floor's level), ARCH_THICK_MM thick,
# standing ARCH_GAP_MM or more off the skull's wall; its root is where that bar ends, joined to the squama
ARCH_BAR_MM = 3.0 if PROFILE == "v1" else 4.0
#                             (v1, Z-Anatomy's skull: 3 mm. Its bar is 3 to 5 levels high where it stands free, and with
#                             its bone field 0.7 mm fatter than its meshes, as until November 2026, 4 mm found the root
#                             by the squama's levels beside it; the root comes out at the same place, y = 1.0 mm)
ARCH_BAND_MM = (12.0, 4.0)
ARCH_THICK_MM = (1.5, 14.0)
ARCH_GAP_MM = 3.0
ARCH_Y_MM = (30.0, -10.0)   # looked for from this far in front of the frame's origin back to this (y; the arch lies between)
ARCH_MIN_MM = 5.0           # a bar shorter than this, front to back, is not the arch
KW_ABOVE_MM = 1.0           # (the rhomboid's prism reaches this far above its highest corner)
KW_WALL_MM = 12.0           # the pyramid behind the apex-eminence line drilled through to the posterior fossa, up to this far
KW_APEX_MEDIAL_MM = 1.0     # ... but not more than this medial to the petrous apex (the clivus stays)
# the right side's own points. The fitted model has one point per name, and four the pterional craniotomy (and the
# orbitozygomatic, which is drawn on it) reads lie on the left: Skull.lm reflects them (abs(x)), so until December 2026 the
# right pterional's burr holes and its ridge drilling stood on the left's points reflected (found by the dissection module,
# milestone 4). On v3 the right takes its own (Skull.own_lm): this CT's own right landmarks where v3 has them, else located
# on this skull by rule (right_points()). The lateral supraorbital outline, placed by hand on the points as Skull.lm gives
# them, is left as it was.
RIGHT_FROM_V3 = ("Foramen spinosum", "Anterior clinoid process")     # src/data/generated/sbv3-landmarks.json, side R
RIGHT_LOCATED = ("Zygomatic process of frontal bone", "(Supra-orbital notch)")
RIGHT_OWN = RIGHT_FROM_V3 + RIGHT_LOCATED
FZ_CONTACT_MM = 1.0     # the frontozygomatic suture: the frontal bone's surface points this near the zygomatic bone's (as v3's
                        # skull is divided into bones by the fitted model; the pterion's rule in skullbase_v3_dissection.py) ...
FZ_TOP_MM = 1.0         # ... its upper end: those within this of the highest, their middle, carried out to the outer surface
# the pterional's burr holes on its flap (v3; the owner's choice, December 2026): each lies within HOLE_REACH_MM of the
# bone the flap removes as drawn. A hole placed as the sources describe that the flap does not reach is moved by rule
# (hole_onto_flap()): on this CT the keyhole, placed from the frontozygomatic suture, lands on the thin lateral orbital
# wall below the orbital roof's level, with the orbit's soft tissue a few millimetres behind it, where the flap stops at
# the cranial floor's level (keep_floor) and keeps no pocket under bone it leaves (no_slots). "The flap" here is its
# largest connected part only (flap_part(); the owner's choice, 18 December 2026): a fragment detached from the piece
# never counts
HOLE_REACH_MM = 2.0    # (the owner's bound, December 2026: a burr hole within this of the bone removed)
HOLE_ORBIT_MM = EDGE_KEEP_MM    # (the bone under a moved hole kept this far off the orbit: the basal drilling's margin)
HOLE_SEARCH_MM = 25.0   # (how far from its placement a hole is looked for: a search bound, not a drawing choice; nothing
                        # found within it stops the build)
# the hole as a disc (v3; the owner's choice, December 2026): a hole stays where it is placed when it is on the flap and
# every line of sight within HOLE_DISC_MM of its own, through the bone's full depth (beyond the flap's outline too: the
# burr drills the whole disc), keeps HOLE_ORBIT_MM off the orbit; otherwise it is moved by rule (hole_onto_flap)
HOLE_DISC_MM = 5.0      # a burr hole's radius: illustrative. No source gives a burr-hole size; the repo's only drill sizes
                        # are drill heads (the spine's 4 and 5 mm burrs, the endonasal 3 mm one)
HOLE_SAY_MM = 0.5       # (a hole moved less than this is not said to have moved)
# "the orbit" the hole rule keeps clear of is the real one, its soft tissue on the raw CT (v3; the owner's choice,
# December 2026, after the raw-CT check of 17 December: what the rule had read as the orbit was mostly raw bone missing
# from v3's bone field and intracranial tissue between that field and the cranial cavity mask). real_orbit():
ORBIT_SOFT_HU = (-200.0, 150.0)   # soft tissue: above air's partial volume, not above bone's partial volume or the
                                  # contrast (a classification band, the check's; its rim at the walls is taken up to
                                  # K.BONE_HU)
ORBIT_CAVITY_MM = 2.0   # (soft tissue reachable from the cranial cavity within this, crossing no bone, is not the orbit:
                        # the band runs through a one-voxel bridge into intracranial tissue behind the greater wing)
DEFACE_BLOCK = 100      # (the CT is defaced in front of the orbits: the fill is the scan's most common stored value, in
                        # 26-connected blocks of at least this many voxels; real air holds that value in scattered voxels)
CT_RAW = ROOT / "data" / "raw" / "topbrain" / "topcow_ct_011_0000.nii.gz"     # (the raw CT: skullbase_v3.CT_PATH)


def unit(v) -> np.ndarray:
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def fmt(p) -> str:
    return "(" + ", ".join(f"{x:.0f}" for x in p) + ") mm"


def rounded(poly: np.ndarray, per: int = 16) -> np.ndarray:
    """A closed outline (2-D points in order) as a smooth curve through them: a centripetal Catmull-Rom spline, which
    does not overshoot between unevenly spaced points (a craniotome cuts curves, not corners)."""
    n, out = len(poly), []
    for i in range(n):
        p0, p1, p2, p3 = poly[i - 1], poly[i], poly[(i + 1) % n], poly[(i + 2) % n]
        t0 = 0.0
        t1 = t0 + np.linalg.norm(p1 - p0) ** 0.5
        t2 = t1 + np.linalg.norm(p2 - p1) ** 0.5
        t3 = t2 + np.linalg.norm(p3 - p2) ** 0.5
        for t in np.linspace(t1, t2, per, endpoint=False):
            a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
            a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
            b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
            out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    return np.array(out)


def smooth_depth(depth: np.ndarray, inside: np.ndarray) -> np.ndarray:
    """A cut's depth per line of sight (NaN: none) made even: inside the outline, lines without one take their nearest
    neighbour's, then a Gaussian of SMOOTH_DEPTH_MM over the outline (normalised by the lines inside it), so single lines
    that kept or lost bone do not leave spikes on the rim."""
    ok = inside & ~np.isnan(depth)
    if not ok.any():
        return depth
    _, near = ndimage.distance_transform_edt(~ok, return_indices=True)
    filled = depth[tuple(near)]
    w = ndimage.gaussian_filter(inside.astype(float), SMOOTH_DEPTH_MM / STEP)
    sm = ndimage.gaussian_filter(np.where(inside, filled, 0.0), SMOOTH_DEPTH_MM / STEP) / np.maximum(w, 1e-6)
    return np.where(inside, sm, np.nan)


def in_polygon(pts: np.ndarray, poly: np.ndarray) -> np.ndarray:
    """Even-odd test of 2-D points against a polygon (its vertices in order)."""
    x, y = pts[:, 0], pts[:, 1]
    inside = np.zeros(len(pts), bool)
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi, xj, yj = poly[i, 0], poly[i, 1], poly[j, 0], poly[j, 1]
        inside ^= ((yi > y) != (yj > y)) & (x < (xj - xi) * (y - yi) / np.where(yj - yi == 0, 1e-12, yj - yi) + xi)
        j = i
    return inside


class Skull:
    """The CT's bone on v2's grid in the frame, its named bone surfaces and the fitted landmarks."""

    def __init__(self):
        self.ex = json.loads((CT_BUILD / "export.json").read_text())
        if SKULL.exists():      # v3's skull, already in the frame
            import skullbase_v3_skull as SK
            c = np.load(SKULL)
            self.a, self.b = c["a"], c["b"].astype(np.float32)
            self.bones = json.loads((BUILD / "skull.json").read_text())["bones"]
            self.faces = SK.FACES
        else:
            c = np.load(CT_BUILD / "bone.npz")
            f = np.load(CT_BUILD / "frame.npz")
            a, R, fossa = c["a"], f["R"], f["fossa"]
            self.a = a.copy()
            self.a[:3, :3] = R.T @ a[:3, :3]
            self.a[:3, 3] = (a[:3, 3] - fossa) @ R
            self.b = c["b"].astype(np.float32)
            self.bones = self.ex["bones"]
            self.faces = K.BONE_FACES
        self.inv = np.linalg.inv(self.a)
        self.znames = list(self.bones)
        pts = [np.array(self.bones[n]["verts"], float)[::2] for n in self.znames]
        self.zp = np.vstack(pts)
        self.zl = np.concatenate([np.full(len(p), k) for k, p in enumerate(pts)])
        self.lms = {}
        for lm in self.ex["landmarks"]:
            self.lms.setdefault(lm["name"], np.array(lm["ras"], float))
        bone = np.argwhere(self.b > 0.5)
        self.centre = nib.affines.apply_affine(self.a, bone[:: max(1, len(bone) // 20000)]).mean(0)
        self.cavity = self._cavity()
        # the side the makers cut: the right. The dissection module (skullbase_v3_dissection.py) cuts the left too, on
        # this grid seen in a frame reflected left to right (mirror): its own left landmarks, sinuses and nerves are read
        # for side "L" and brought into that frame by own(), so the same makers cut the left's own anatomy
        self.side = "R"
        self.mirror = False

    def own(self, p) -> np.ndarray:
        """This side's data (points in the model's frame) in the frame the makers cut in: as it is, or on the left with
        x negated (mirror)."""
        p = np.array(p, float)
        if self.mirror:
            p[..., 0] = -p[..., 0]
        return p

    def _cavity(self) -> np.ndarray:
        """The cranial cavity on the bone grid (skullbase_ct.cavity: the foramina closed, grown back to the inner table)."""
        return K.cavity(self.b, self.a, STEP)

    def cavity_at(self, p: np.ndarray) -> np.ndarray:
        ijk = np.rint(nib.affines.apply_affine(self.inv, np.atleast_2d(p))).astype(int)
        ok = (ijk >= 0).all(1) & (ijk < np.array(self.cavity.shape)).all(1)
        out = np.zeros(len(ijk), bool)
        out[ok] = self.cavity[tuple(ijk[ok].T)]
        return out

    def bone_at(self, p: np.ndarray) -> np.ndarray:
        ijk = nib.affines.apply_affine(self.inv, np.atleast_2d(p)).T
        return ndimage.map_coordinates(self.b, ijk, order=1, mode="constant") > K.SURFACE_LEVEL

    def lm(self, name: str) -> np.ndarray:
        """The fitted model's point for a name, on the right (x taken positive). The fitted model has one point per name,
        on one side: for a name it has on the left only, this is the left's point reflected (own_lm())."""
        p = self.lms[name].copy()
        p[0] = abs(p[0])          # the right side
        return p

    def own_lm(self, name: str) -> np.ndarray:
        """This side's own point: as lm(), except on v3's right for the names in RIGHT_OWN, which the fitted model has on
        the left only (lm() would give the left's point reflected): there the right's own (right_points())."""
        if PROFILE == "v3" and self.side == "R" and not self.mirror and name in RIGHT_OWN:
            return self.right_points()[name]["ras"].copy()
        return self.lm(name)

    def right_points(self) -> dict:
        """The right's own points for RIGHT_OWN (computed once): {name: {"ras", "how", "reflected"}}."""
        if getattr(self, "_right_points", None) is None:
            self._right_points = right_points(self)
        return self._right_points

    def surface(self, p: np.ndarray, n: np.ndarray, reach: float = OUT_MM) -> np.ndarray:
        """The first bone met coming from p + reach*n towards p (and on past it, up to reach)."""
        t = np.arange(reach, -reach, -0.25)
        q = p + t[:, None] * n
        hit = self.bone_at(q)
        if not hit.any():
            raise SystemExit(f"no bone along the line through {p.round(1)}")
        return q[int(np.argmax(hit))]

    def outward(self, p: np.ndarray) -> np.ndarray:
        return unit(p - self.centre)

    def bone_names(self, mask: np.ndarray) -> list[str]:
        pts = nib.affines.apply_affine(self.a, np.argwhere(mask))
        _, j = cKDTree(self.zp).query(pts[:: max(1, len(pts) // 20000)])
        lab, cnt = np.unique(self.zl[j], return_counts=True)
        return [self.znames[k] for k, c in zip(lab, cnt) if c >= 20]

    def _grid_box(self, corners: np.ndarray):
        ijk = nib.affines.apply_affine(self.inv, corners)
        lo = np.maximum(np.floor(ijk.min(0)).astype(int), 0)
        hi = np.minimum(np.ceil(ijk.max(0)).astype(int) + 1, self.b.shape)
        idx = np.stack(np.meshgrid(*[np.arange(lo[k], hi[k]) for k in range(3)], indexing="ij"), -1).reshape(-1, 3)
        return idx, nib.affines.apply_affine(self.a, idx)

    def flap(self, outline: np.ndarray, n: np.ndarray, floor: bool = True, deeper: float = FLAP_DEEPER_MM, smooth: bool = False) -> np.ndarray:
        """Grid mask of the bone a flap removes: outline (points in the frame, in order) seen along n (outward); along each
        line of sight inside it, the first run of bone from outside; with floor, the cranial floor kept (keep_floor). With
        smooth, the outline is rounded (rounded) and the cut's depth made even between lines of sight (smooth_depth)."""
        n = unit(n)
        c = outline.mean(0)
        e1 = unit(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < 0.9 else np.cross(n, [1.0, 0, 0]))
        e2 = np.cross(n, e1)
        poly = np.c_[(outline - c) @ e1, (outline - c) @ e2]
        if smooth:
            poly = rounded(poly)
        us = np.arange(poly[:, 0].min() - 1, poly[:, 0].max() + 1, STEP)
        vs = np.arange(poly[:, 1].min() - 1, poly[:, 1].max() + 1, STEP)
        U, V = np.meshgrid(us, vs, indexing="ij")
        inside = in_polygon(np.c_[U.ravel(), V.ravel()], poly).reshape(U.shape)
        ws = np.arange(OUT_MM, -OUT_MM, -STEP)
        start = np.full(U.shape, np.nan)
        end = np.full(U.shape, np.nan)
        gap = int(round(FLAP_GAP_MM / STEP))
        for i in range(len(us)):
            if not inside[i].any():
                continue
            P = c + U[i][:, None, None] * e1 + V[i][:, None, None] * e2 + ws[None, :, None] * n
            hit = self.bone_at(P.reshape(-1, 3)).reshape(len(vs), len(ws))
            cav = self.cavity_at(P.reshape(-1, 3)).reshape(len(vs), len(ws))
            for j in np.nonzero(inside[i])[0]:
                h = np.nonzero(hit[j])[0]
                if not len(h):
                    continue
                # runs of bone from outside (split at a wide gap or the cavity); the one lying on the cavity is the skull's
                # wall (a thin shell outside it, such as the CT's headrest, is passed over); else the first
                runs, k0 = [], h[0]
                k1 = k0
                for k in list(h[1:]) + [None]:
                    if k is None or k - k1 > gap + 1 or cav[j, k1 + 1:k].any():
                        runs.append((k0, k1))
                        if k is None or cav[j, k1 + 1:k].any():
                            break
                        k0 = k
                    k1 = k if k is not None else k1
                walls = [r for r in runs if cav[j, r[1] + 1:r[1] + gap + 2].any()]
                k0, k1 = walls[0] if walls else runs[0]
                if PROFILE == "v1":
                    # (a line of sight grazing a shelf of bone, as the sphenoid ridge under a pterional flap, runs along it:
                    # the flap takes at most a wall's thickness, the ridge is drilled separately)
                    k1 = min(k1, k0 + int(round(V1_FLAP_RUN_MM / STEP)))
                start[i, j], end[i, j] = ws[k0] + STEP, ws[k1] - STEP
        # lines of sight that pass under the skull's edge meet deeper bone first: keep only runs that start near the outer
        # surface (within FLAP_DEEPER_MM of the median start)
        deep = start < np.nanmedian(start) - deeper
        start[deep], end[deep] = np.nan, np.nan
        if smooth:
            start, end = smooth_depth(start, inside), smooth_depth(end, inside)
        corners = np.array([c + u * e1 + v * e2 + w * n for u in (us[0], us[-1]) for v in (vs[0], vs[-1]) for w in (OUT_MM, -OUT_MM)])
        ijk, P = self._grid_box(corners)
        P = P - c
        iu = np.rint((P @ e1 - us[0]) / STEP).astype(int)
        iv = np.rint((P @ e2 - vs[0]) / STEP).astype(int)
        w = P @ n
        ok = (iu >= 0) & (iu < len(us)) & (iv >= 0) & (iv < len(vs))
        sel = np.zeros(len(ijk), bool)
        k = np.nonzero(ok)[0]
        s_, e_ = start[iu[k], iv[k]], end[iu[k], iv[k]]
        sel[k] = inside[iu[k], iv[k]] & ~np.isnan(s_) & (w[k] <= s_) & (w[k] >= e_)
        mask = np.zeros(self.b.shape, bool)
        mask[tuple(ijk[sel].T)] = True
        mask &= self.b > K.SURFACE_LEVEL
        return self.keep_floor(mask) if floor else mask

    def outside(self) -> np.ndarray:
        """What lies outside the skull: neither bone nor the cranial cavity, and joined to the grid's border (the orbits
        and the infratemporal fossae with it). Found once, so ask for it with the whole bone in place."""
        if not hasattr(self, "_outside"):
            air, _ = ndimage.label(~(self.b > K.SURFACE_LEVEL) & ~self.cavity)
            edge = np.unique(np.r_[air[[0, -1]].ravel(), air[:, [0, -1]].ravel(), air[:, :, [0, -1]].ravel()])
            self._outside = np.isin(air, edge[edge > 0])
        return self._outside

    def side_wall(self, P: np.ndarray, n: np.ndarray) -> np.ndarray:
        """Which points of bone are the skull's side wall: their line of sight, followed inwards (against n), comes out in
        the cranial cavity before it comes out outside the skull (the orbit, the infratemporal fossa)."""
        out, n = self.outside(), unit(n)
        wall = np.zeros(len(P), bool)
        live = np.arange(len(P))
        for t in np.arange(STEP, 2 * OUT_MM, STEP):
            if not len(live):
                break
            ijk = np.rint(nib.affines.apply_affine(self.inv, P[live] - t * n)).astype(int)
            ok = ((ijk >= 0) & (ijk < np.array(self.b.shape))).all(1)
            live, ijk = live[ok], tuple(ijk[ok].T)
            cav = self.cavity[ijk]
            wall[live[cav]] = True
            live = live[~cav & ~out[ijk]]
        return wall

    def keep_floor(self, mask: np.ndarray, n: np.ndarray | None = None) -> np.ndarray:
        """A flap stops at the cranial floor. Floor is bone whose nearest cranial cavity lies mostly straight above it (within
        FLOOR_NEAR_MM): the orbital roofs and the fossae's floors, not the side walls. A flap keeps it, and in front of or
        beside the cavity (within FLOOR_REACH_MM of floor, where no cavity lies above) it keeps everything below the floor's
        level there, so a basal edge "drilled flush" leaves the orbital rim and roof whole.

        With n (the flap's direction: v3's pterional) the second step is for bone outside the cavity, such as the orbital
        rim, and leaves the skull's side wall to the flap: bone whose line of sight, followed inwards, comes out in the
        cranial cavity before it comes out in the orbit or the infratemporal fossa (side_wall()). On this skull that frees
        nearly all the second step alone had kept: left all 12,842 voxels (1.6 ml), right 2,116 of 2,148 (0.26 ml). On
        the left a small ledge of the inner wall counts as floor, and the level read off it had kept a pillar of side wall
        standing in the middle of the opening (December 2026). Yilmaz 2025 joins the burr holes with osteotomies, then
        lists the residual temporal squama and the sphenoid wing under basal drilling; Sevgi 2026 drills the sphenoid wing
        until the anterior and middle fossae are nearly one plane. Neither says that this bone belongs to the flap: that is
        this rule's reading."""
        idx = np.argwhere(mask)
        if not len(idx):
            return mask
        pad = int(np.ceil((FLOOR_REACH_MM + FLOOR_NEAR_MM) / STEP))
        lo = np.maximum(idx.min(0) - pad, 0)
        hi = np.minimum(idx.max(0) + pad + 1, self.b.shape)
        box = tuple(slice(a, b) for a, b in zip(lo, hi))
        cav = self.cavity[box]
        bone = self.b[box] > K.SURFACE_LEVEL
        _, near = ndimage.distance_transform_edt(~cav, return_indices=True)
        grid = np.indices(cav.shape)
        vec = np.einsum("ij,jxyz->ixyz", self.a[:3, :3], (near - grid).astype(np.float32))    # to the nearest cavity, mm
        del near, grid
        d = np.linalg.norm(vec, axis=0)
        floor = bone & (d <= FLOOR_NEAR_MM) & (vec[2] >= 0.7 * np.maximum(d, 1e-6))
        if PROFILE == "v1":
            # (Z-Anatomy's wall slopes at about 45 degrees by the pterion, and has ledges with the cavity over them: floor
            # only flatter than V1_FLOOR_COS, with the cavity straight above it within FLOOR_NEAR_MM and none straight
            # below it within V1_FLOOR_BELOW_MM, as the orbital roofs and the fossae's floors have the orbit and the
            # infratemporal fossa below them)
            above = np.zeros_like(cav)
            below = np.zeros_like(cav)
            for k in range(1, int(round(FLOOR_NEAR_MM / STEP)) + 1):
                above[:, :, :-k] |= cav[:, :, k:]
            for k in range(1, int(round(V1_FLOOR_BELOW_MM / STEP)) + 1):
                below[:, :, k:] |= cav[:, :, :-k]
            floor &= above & ~below & (vec[2] >= V1_FLOOR_COS * np.maximum(d, 1e-6))
        # the floor's level, per column of the frame (1 mm), where the floor is
        fi = np.argwhere(floor)
        F = nib.affines.apply_affine(self.a, fi + lo)
        top = {}
        for (x, y), z in zip(np.round(F[:, :2]).astype(int).tolist(), F[:, 2]):
            top[(x, y)] = max(top.get((x, y), -np.inf), z)
        local = idx - lo
        P = nib.affines.apply_affine(self.a, idx)
        drop = floor[tuple(local.T)]
        # columns with no cavity above the voxel (in front of or beside it): the nearest floor column's level
        has_cav = np.zeros(len(P), bool)
        for dz in np.arange(1.0, 40.0, 1.0):
            has_cav |= self.cavity_at(P + [0.0, 0.0, dz])
        if top:
            keys = np.array(list(top.keys()), float)
            dd, j = cKDTree(keys).query(P[:, :2])
            level = np.array(list(top.values()))[j]
            low = ~has_cav & (dd <= FLOOR_REACH_MM) & (P[:, 2] < level + 0.5) & ~drop
            if n is not None:
                k = np.nonzero(low)[0]
                low[k[self.side_wall(P[k], n)]] = False
            drop |= low
        mask[tuple(idx[drop].T)] = False
        return mask

    def keep_below_cavity(self, mask: np.ndarray) -> np.ndarray:
        """For a flap over the anterior fossa: keep every voxel below the lowest point of the cranial cavity in its column
        of the frame (the sloping orbital roof under the flap's basal edge stays whole). Not for flaps on the side wall,
        where a vertical column can graze the cavity above the wall."""
        idx = np.argwhere(mask)
        if not len(idx):
            return mask
        P = nib.affines.apply_affine(self.a, idx)
        key = np.round(P[:, :2] * 2) / 2
        zs = np.arange(-20.0, 110.0, 0.5)
        low = {}
        for c in np.unique(key, axis=0):
            cv = self.cavity_at(np.c_[np.full(len(zs), c[0]), np.full(len(zs), c[1]), zs])
            low[(c[0], c[1])] = zs[np.argmax(cv)] if cv.any() else -np.inf
        # columns with no cavity (in front of it, over the orbital rim): the nearest column's, within FLOOR_REACH_MM
        known = np.array([k for k, v in low.items() if np.isfinite(v)])
        if len(known):
            d, j = cKDTree(known).query(np.array(list(low.keys())))
            for (k, v), dd, jj in zip(list(low.items()), d, j):
                if not np.isfinite(v) and dd <= FLOOR_REACH_MM:
                    low[k] = low[tuple(known[jj])]
        zf = np.array([low[(a, b)] for a, b in key])
        mask[tuple(idx[P[:, 2] < zf - 0.5].T)] = False
        return mask

    def soft(self, cut: np.ndarray, soft_mm: float, guard: np.ndarray | None = None, keep: np.ndarray | None = None,
             in_parts: bool = False) -> np.ndarray:
        """soft_cut, sealed: in `keep` (the bones the cut leaves whole), nothing is taken; in `guard` (by a flap's
        outline), bone outside the cut is eased but never taken; and where
        the smoothed edge would wear through thin bone (the orbit's walls), making a pinhole apart from the opening
        (SEAL_APART_MM), the bone there is left whole (SEAL_MM round it). The opening is the largest part worn through; with
        `in_parts`, for a piece that opens in more than one place (v3's pterional ridge, with the side wall under it:
        squama_to_floor()), every part that holds some of the cut and bone worn beyond it is an opening too."""
        if PROFILE == "v1" and soft_mm > 0:
            # (the smoothing averages the cut with what lies round it: where the cut meets air or the cavity, rather
            # than bone it keeps, those count as cut, or a crust of the bone's surface stays half taken there)
            k = int(np.ceil(2 * soft_mm / STEP))
            cut = cut | (ndimage.binary_dilation(cut, iterations=k) & (self.b <= K.SURFACE_LEVEL))
        g = soft_cut(cut, soft_mm)
        if soft_mm <= 0:
            return g
        bone = self.b > K.SURFACE_LEVEL
        if keep is not None:
            g[keep & ~cut] = 0.0
        if guard is not None:   # (weak bone, as by the frontal sinus, not worn below the surface level)
            floor = K.SURFACE_LEVEL + 0.05
            out = guard & ~cut & (self.b > 0)
            g[out] = np.minimum(g[out], np.maximum(0.0, 1.0 - floor / self.b[out]))
        near_out = ndimage.binary_dilation(self.outside())
        for _ in range(4):
            open_ = bone & ~(self.b * (1.0 - g) > K.SURFACE_LEVEL) & near_out
            lab, n = ndimage.label(open_, np.ones((3, 3, 3)))
            if n < 2:
                break
            size = np.bincount(lab.ravel(), minlength=n + 1)
            main = lab == np.argmax(size[1:]) + 1
            if in_parts:
                # (against the largest alone, the ridge's edge by the pterion was put back as a pinhole once the side wall
                # below it had become the larger opening: pits up to 2 mm deep in the drilled piece, December 2026)
                in_cut = np.bincount(lab[cut], minlength=n + 1)
                in_cut[0] = 0
                main |= np.isin(lab, np.nonzero((in_cut > 0) & (in_cut < size))[0])
            holes = (lab > 0) & ~main & ~ndimage.binary_dilation(main, iterations=int(round(SEAL_APART_MM / STEP)))
            if not holes.any():
                break
            holes = np.isin(lab, np.unique(lab[holes]))
            # (a pinhole is bone outside the cut worn through: a part of the cut itself that opens to the outside apart
            # from the rest, as a drilled ridge, is not put back. On v3 too since December 2026: putting it back had left
            # a thin needle of the bone the cut takes by the optic nerve at the orbital apex; the seal round such holes
            # had also kept 0.03 to 0.06 ml of bone per cut round the apex and the optic canal, which now goes)
            holes &= ~cut
            if not holes.any():
                break
            seal = ndimage.binary_dilation(holes, iterations=int(round(SEAL_MM / STEP))) & ~cut
            g[seal | holes] = 0.0
        return g

    def near_bones(self, cut: np.ndarray, cutb: set[str]) -> set[str]:
        """The bones (other than cutb) with a face within BAND_MM of the cut."""
        dist = (ndimage.distance_transform_edt(~cut) * STEP).astype(np.float32)
        out = set()
        for n, b in self.bones.items():
            if n in cutb:
                continue
            v = np.array(b["verts"], float)
            ijk = nib.affines.apply_affine(self.inv, v)
            inb = (ijk >= 0).all(1) & (ijk < np.array(cut.shape) - 1).all(1)
            if inb.any() and (ndimage.map_coordinates(dist, ijk[inb].T, order=1) <= BAND_MM).any():
                out.add(n)
        return out

    def whole_bones(self, cut: np.ndarray, touched: set[str]) -> np.ndarray:
        """The bone near a cut (within BAND_MM) that belongs to a bone the cut leaves whole (by the nearest of the model's
        bone surfaces): its mesh is kept as it is, so a smoothed edge must not wear it."""
        near = (ndimage.distance_transform_edt(~cut) * STEP <= BAND_MM) & (self.b > 0.05) & ~cut
        idx = np.argwhere(near)
        _, j = cKDTree(self.zp).query(nib.affines.apply_affine(self.a, idx))
        other = ~np.isin(np.array(self.znames)[self.zl[j]], list(touched))
        out = np.zeros(cut.shape, bool)
        out[tuple(idx[other].T)] = True
        return out

    def space(self, pred, centre: np.ndarray, radius: float) -> np.ndarray:
        """Grid mask of the space within radius of centre where pred(points in the frame) holds, air included."""
        corners = np.array([centre - radius, centre + radius])
        ijk, P = self._grid_box(np.array([[x, y, z] for x in corners[:, 0] for y in corners[:, 1] for z in corners[:, 2]]))
        sel = (np.linalg.norm(P - centre, axis=1) <= radius) & pred(P)
        mask = np.zeros(self.b.shape, bool)
        mask[tuple(ijk[sel].T)] = True
        return mask

    def region(self, pred, centre: np.ndarray, radius: float) -> np.ndarray:
        """Grid mask of the bone within radius of centre where pred(points in the frame) holds."""
        return self.space(pred, centre, radius) & (self.b > K.SURFACE_LEVEL)

    def cut_bones(self, cut: np.ndarray, only: set[str], soft_mm: float = 0.0, guard: np.ndarray | None = None,
                  keep: np.ndarray | None = None, air: np.ndarray | None = None) -> dict:
        """The bones in `only`, cut: v2's mesh away from the cut, the cut mask's surface within BAND_MM of it (each new face
        given to the bone of the nearest v2 face); with soft_mm, the cut's edge smoothed (soft_cut), read off the cut and
        `air` (the air of the pieces drawn as regions of space: soft_edge()). {bone name: {verts, tris, ao}}"""
        new = self.mesh_bones(self.b * (1.0 - self.soft(soft_edge(cut, air), soft_mm, guard, keep)), only=None, split=False)
        dist = (ndimage.distance_transform_edt(~cut) * STEP).astype(np.float32)

        def dist_at(P):
            return ndimage.map_coordinates(dist, nib.affines.apply_affine(self.inv, P).T, order=1, mode="nearest")
        orig = {n: (np.array(b["verts"], float), np.array(b["tris"], int), np.array(b["ao"], float)) for n, b in self.bones.items()}
        names = list(orig)
        cent = np.vstack([v[t].mean(1) for v, t, _ in orig.values()])
        lab = np.concatenate([np.full(len(t), k) for k, (_, t, _) in enumerate(orig.values())])
        NV, NF, NA = new["verts"], new["tris"], new["ao"]
        _, j = cKDTree(cent).query(NV[NF].mean(1))
        new_lab = lab[j]
        new_d = dist_at(NV[NF].mean(1))
        if soft_mm > 0:      # (the cut surface's loose pieces, judged on it whole: split into bones, a piece is not loose)
            loose = flakes(NV, NF, new_d <= BAND_MM)
            new_lab = np.where(loose, -1, new_lab)
        # by a suture with a bone the cut leaves whole, the new surface can lie nearer that bone's faces than the cut
        # bone's: where that bone's own surface is not there (farther than SUTURE_MM: the cut's wall), or where it lies
        # over a cut bone's faces taken away (within SUTURE_MM), the nearest cut bone takes it, or it would be left open
        ids = [names.index(o) for o in only]
        orphan_to = np.full(len(NF), -1)
        cand = np.nonzero((new_lab >= 0) & ~np.isin(new_lab, ids) & (new_d <= BAND_MM + 0.5))[0]
        if len(cand):
            C = NV[NF[cand]].mean(1)
            uncut = cKDTree(cent[~np.isin(lab, ids)])       # (the whole bones' faces, by their centres)
            gone_c = []
            for o in only:
                vo, to_, _ = orig[o]
                go = (dist_at(vo) <= BAND_MM)[to_].any(1)
                gone_c.append(vo[to_[go]].mean(1))
            over = cKDTree(np.vstack(gone_c)).query(C)[0] <= SUTURE_MM
            take = (uncut.query(C)[0] > SUTURE_MM) | over
            tc = cKDTree(cent[np.isin(lab, ids)])
            _, k = tc.query(C[take])
            orphan_to[cand[take]] = lab[np.isin(lab, ids)][k]
        taken = {}
        for n in sorted(only):
            v, t, _ = orig[n]
            dv = dist_at(v)
            gone = (dv <= BAND_MM)[t].any(1)
            taken[n] = (gone, float(dv[t[gone]].max()) + 0.5 if gone.any() else BAND_MM)    # the patch covers every face taken away
        # by a suture, the new surface over one bone's faces taken away can go to its neighbour (the bone of the nearest
        # face), whose own reach may end short of them: a long thin face taken away was then covered by neither, a pinhole
        # in the kept bone (the orbitozygomatic's frontal bone by the coronal suture, December 2026). And a new face over the
        # far corner of a large face taken away can have its centre past every bone's reach (the dissection's left
        # clinoidectomy, the frontal bone above the brow: 7.79 mm from the cut, the farthest reach 7.69). So a new face lying
        # on a face taken away (within SUTURE_MM of it) is in its bone's patch however far its centre is from the cut. (v3
        # only: v1's meshes are not rebuilt with it.)
        whose = np.where(orphan_to >= 0, orphan_to, new_lab)
        cand = np.nonzero(np.isin(whose, ids))[0] if PROFILE == "v3" else np.zeros(0, int)
        on_taken = np.zeros(len(NF), bool)
        if len(cand):
            pts = np.vstack([on_faces(orig[n][0], orig[n][1][g], STEP) for n, (g, _) in taken.items()])
            if len(pts):        # (its centre or a corner on one: a face across the edge of the faces taken away is in too)
                Q = np.concatenate([NV[NF[cand]], NV[NF[cand]].mean(1)[:, None]], axis=1)
                on_taken[cand] = (cKDTree(pts).query(Q.reshape(-1, 3))[0] <= SUTURE_MM).reshape(-1, 4).any(1)
        out, added = {}, 0
        for n in sorted(only):
            v, t, ao = orig[n]
            gone, reach = taken[n]
            keep = t[~gone]
            mine = (new_lab == names.index(n)) | (orphan_to == names.index(n))
            own = mine & ((new_d <= reach) | on_taken)
            added += int((own & (new_d > reach)).sum())
            patch = NF[own]
            used_o, inv_o = np.unique(keep, return_inverse=True)
            used_p, inv_p = np.unique(patch, return_inverse=True)
            V2, T2, A2 = np.vstack([v[used_o], NV[used_p]]), np.vstack([inv_o.reshape(-1, 3), inv_p.reshape(-1, 3) + len(used_o)]), np.r_[ao[used_o], NA[used_p]]
            out[n] = {"verts": V2.round(3).tolist(), "tris": T2.tolist(), "ao": A2.round(3).tolist()}
        if added:
            print(f"  (cut bones: {added} new faces on faces taken away, past their own bone's reach, put in its patch)")
        return out

    def mesh_bones(self, b: np.ndarray, only: set[str] | None, split: bool = True) -> dict:
        """The bone surface of a mask, meshed as skullbase_ct.py meshes v2's skull (level, smoothing, face density, baked
        shading), split into bones by the nearest of v2's bone surfaces: {bone name: {verts, tris, ao}} for `only`."""
        mesh = isosurface(b, self.a, K.SURFACE_LEVEL, 0.6, self.faces)
        V, F = np.asarray(mesh.vertices), np.asarray(mesh.faces)
        if not split:
            occ = ndimage.gaussian_filter((b > 0.5).astype(np.float32), K.AO_SIGMA_MM / K.GRID_MM)
            q = nib.affines.apply_affine(self.inv, V + K.AO_OFFSET_MM * np.asarray(mesh.vertex_normals)).T
            around = ndimage.map_coordinates(occ, q, order=1, mode="nearest")
            return {"verts": V, "tris": F, "ao": np.clip((K.AO_SHUT - around) / (K.AO_SHUT - K.AO_OPEN), 0, 1)}
        _, j = cKDTree(self.zp).query(V)
        vlab = self.zl[j]
        flab = np.array([np.bincount(r, minlength=len(self.znames)).argmax() for r in vlab[F]])
        occ = ndimage.gaussian_filter((b > 0.5).astype(np.float32), K.AO_SIGMA_MM / K.GRID_MM)
        q = nib.affines.apply_affine(self.inv, V + K.AO_OFFSET_MM * np.asarray(mesh.vertex_normals)).T
        around = ndimage.map_coordinates(occ, q, order=1, mode="nearest")
        ao = np.clip((K.AO_SHUT - around) / (K.AO_SHUT - K.AO_OPEN), 0, 1)
        out = {}
        for k, n in enumerate(self.znames):
            sel = F[flab == k]
            if n not in only or len(sel) < 50:
                continue
            used, inv_i = np.unique(sel, return_inverse=True)
            out[n] = {"verts": V[used].round(3).tolist(), "tris": inv_i.reshape(-1, 3).tolist(), "ao": ao[used].round(3).tolist()}
        return out


def on_faces(V: np.ndarray, T: np.ndarray, step: float) -> np.ndarray:
    """Points on each triangle, about `step` apart or closer (each edge cut into equal parts no longer than step)."""
    if not len(T):
        return np.zeros((0, 3))
    P = V[T]
    n = np.maximum(1, np.ceil(np.linalg.norm(P - np.roll(P, 1, axis=1), axis=2).max(1) / step).astype(int))
    out = []
    for k in np.unique(n):
        ij = np.array([(i, j) for i in range(k + 1) for j in range(k + 1 - i)], float) / k
        out.append(np.einsum("pk,fkd->fpd", np.c_[1 - ij.sum(1), ij], P[n == k]).reshape(-1, 3))
    return np.vstack(out)


def flakes(V: np.ndarray, T: np.ndarray, near: np.ndarray) -> np.ndarray:
    """The faces of the loose pieces a smoothed cut edge leaves where the bone is thin: connected pieces of the cut
    surface (all bones together) under FLAKE_MM2 with a face near the cut (the CT's own small pieces elsewhere stay)."""
    import trimesh
    m = trimesh.Trimesh(V, T, process=False)
    lab = trimesh.graph.connected_component_labels(m.face_adjacency, node_count=len(T))
    area = np.bincount(lab, weights=m.area_faces)
    close = np.bincount(lab, weights=near.astype(float)) > 0
    return (close & (area < FLAKE_MM2))[lab]


def soft_edge(mask: np.ndarray, air: np.ndarray | None) -> np.ndarray:
    """What a cut's smoothed edge is read off (Skull.soft): the mask, and where a piece of it is drawn as a region of
    space (the orbitozygomatic's orbital box, arch box and zygoma piece), that region's air too, so the region is read
    whole: g then depends only on where a voxel lies against the region, not on how thick its bone is. Read off the
    bone alone, the Gaussian is diluted by the air on both faces of a plate about 1 mm thick (g about 0.52 where it
    should be 1), and the thin bone inside the cut stays half taken and is drawn as one strip per voxel layer (the comb
    of strips at the orbital roof's cut edge, December 2026). The cut mask itself, and all read off it, is unchanged."""
    return mask if air is None else mask | air


def soft_surface(S: "Skull", field: np.ndarray, faces: int):
    """A smoothed cut's piece, meshed (isosurface of min(b, g) at the surface level). On v3, where the default
    reduction leaves the piece open (an edge not shared by exactly two faces: a plate about 1 mm thick folded flat, as
    audit MA-17 found), it is reduced gently instead (config.LEVEL_DECIMATION_AGGRESSION, as build.level_surface
    reduces thin plates): it may keep more faces than `faces`."""
    m = isosurface(field, S.a, K.SURFACE_LEVEL, 0.6, faces)
    if PROFILE == "v3" and not m.is_watertight:
        import config as C
        g = isosurface(field, S.a, K.SURFACE_LEVEL, 0.6, faces, aggression=C.LEVEL_DECIMATION_AGGRESSION)
        if g.is_watertight:
            print(f"  (a piece open at the default reduction, {len(m.faces)} faces: reduced gently, {len(g.faces)} faces, closed)")
            return g
    return m


def half_taken(S: "Skull", cut: np.ndarray, g: np.ndarray, solid: np.ndarray) -> int:
    """The model check's measure (skullbase_v3.py validate): bone the cut takes that the kept bones' mesh still draws,
    inside the regions of space a cut's pieces are drawn as: voxels of the cut where the kept field b x (1 - g), after the
    mesher's smoothing (the 0.6-voxel Gaussian of mesh_bones), lies above the surface level, farther than
    HALF_TAKEN_DEEP_MM from any bone the cut keeps (the normal smoothed edge reaches about 0.5 mm into the cut), within
    `solid`. The largest 26-connected group, in voxels. (A check's measure, not anatomy.)"""
    idx = np.argwhere(solid)
    pad = int(np.ceil(HALF_TAKEN_DEEP_MM / STEP)) + 8
    lo, hi = np.maximum(idx.min(0) - pad, 0), np.minimum(idx.max(0) + pad + 1, S.b.shape)
    box = tuple(slice(a, b) for a, b in zip(lo, hi))
    Fs = ndimage.gaussian_filter(S.b[box] * (1.0 - g[box]), 0.6)
    kept = (S.b[box] > K.SURFACE_LEVEL) & ~cut[box]
    fire = cut[box] & solid[box] & (Fs > K.SURFACE_LEVEL) & (ndimage.distance_transform_edt(~kept) * STEP > HALF_TAKEN_DEEP_MM)
    lab, n = ndimage.label(fire, np.ones((3, 3, 3)))
    return int(np.bincount(lab.ravel())[1:].max()) if n else 0


def soft_cut(cut: np.ndarray, soft_mm: float) -> np.ndarray:
    """How much of the bone a cut removes, 0..1: the mask itself, or with soft_mm a Gaussian of it, so the cut's edge (where
    the bone left falls to the surface level) is a smooth curve rather than the grid's steps."""
    return ndimage.gaussian_filter(cut.astype(np.float32), soft_mm / STEP) if soft_mm > 0 else cut.astype(np.float32)


def pterional_frame(S: Skull) -> dict:
    """The pterional's burr holes as the sources place them (frontal, keyhole, root, posterior: the order its outline
    runs), the outline through them, the flap's direction (n) and the zygomatic bone its lines of sight pass through."""
    lat = np.array([1.0, 0, 0])
    pter = S.own_lm("Sphenoidal angle of parietal bone")
    n_p = S.outward(pter)
    zyg = S.own_lm("Zygomatic process of frontal bone")
    # (the keyhole's target goes onto the bone along the flap's line of sight n_p, the direction the flap is cut along and
    # hole_onto_flap reads the outer surface along, not along the line from the skull's centre: at the frontozygomatic
    # region that line runs nearly straight forward and, with the CT's own lateral orbital rim drawn (skullbase_v3_skull.py,
    # step 4), meets the rim's front crest first, 6 mm in front of the suture on the right (December 2026). The keyhole
    # only: its target is the one hole built by an offset from a landmark at the skull's front-lateral corner; the other
    # holes keep the radial line (sent along n_p as well, they move by millimetres and the card's guard stops the build,
    # measured). v1 keeps the radial line: its model has no restored rim, and v1 is not rebuilt with this rule.)
    keyhole = S.surface(zyg + np.array([0, -3.0, 6.0]), S.outward(zyg) if PROFILE == "v1" else n_p)
    so = S.own_lm("(Supra-orbital notch)")
    frontal = S.surface(so + np.array([10.0, -8.0, 20.0]), S.outward(so))
    fs = S.own_lm("Foramen spinosum")
    root = S.surface(np.array([0, fs[1], fs[2] + 14.0]) + lat * 30, lat)
    post = S.surface(pter + np.array([0, -30.0, 18.0]), S.outward(pter + np.array([0, -30.0, 18.0])))
    placed = np.array([frontal, keyhole, root, post])     # as the sources describe (the order the outline runs)
    outline = oval(placed, n_p)
    return {"pter": pter, "n": n_p, "zyg": zyg, "so": so, "placed": placed, "outline": outline,
            "zygMask": zygomatic(S, outline)}


def side_orbit(S: Skull) -> tuple[np.ndarray, dict]:
    """The real orbit on the side the makers cut (v3; real_orbit()), as the pterional's hole rule reads it (its flap's
    direction, the zygomatic bone its lines of sight pass through, the box round its keyhole as the sources place it);
    computed once per side. Only the soft tissue the CT shows counts: the space the defacing blanked in front of it does
    not. Behind the rim drawn from the fitted model part of that space is neither the orbit nor readable, and counted as
    orbit it had pushed the left keyhole of the dissection up by more than 12 mm on this skull."""
    cache = S.__dict__.setdefault("_orbits", {})
    key = (S.side, S.mirror)
    if key not in cache:
        fr = pterional_frame(S)
        cache[key] = real_orbit(S, fr["n"], fr["zygMask"], fr["placed"][1], PT_SOFT_MM, defaced=False)
        print(f"real orbit ({S.side}): {cache[key][1]}", flush=True)
    return cache[key]


def disc_run(S: Skull, p: np.ndarray, n: np.ndarray) -> np.ndarray:
    """The bone a burr hole at p drills, for a craniotomy whose holes the rule does not move: along every line of sight
    within HOLE_DISC_MM of its own (seen along n), the skull's thickness there (Skull.flap through the disc's circle, a
    step wider, no floor kept)."""
    n = unit(n)
    e1 = unit(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < 0.9 else np.cross(n, [1.0, 0, 0]))
    e2 = np.cross(n, e1)
    t = np.linspace(0, 2 * np.pi, 64, endpoint=False)
    return S.flap(p + (HOLE_DISC_MM + STEP) * (np.cos(t)[:, None] * e1 + np.sin(t)[:, None] * e2), n, floor=False)


def holes_orbit_mm(S: Skull, holes, n: np.ndarray) -> list | None:
    """v3: for a craniotomy whose burr holes the rule does not move, how near the real orbit comes to the bone each
    hole's disc drills (mm; skullbase_v3.py validate() wants HOLE_ORBIT_MM or more)."""
    if PROFILE != "v3" or not len(holes):
        return None
    orbit, _ = side_orbit(S)
    out = [round(hole_disc_orbit_mm(S, np.asarray(h, float), n, disc_run(S, np.asarray(h, float), n), orbit), 2) for h in holes]
    if not np.all(np.isfinite(out)):
        raise SystemExit(f"a burr hole's disc has no bone under it, or there is no orbit: {out}")
    return out


def pterional(S: Skull) -> dict:
    """Four burr holes joined (Yilmaz 2025; three in Sevgi 2026), and the lateral two-thirds of the sphenoid ridge drilled;
    on v3 the side wall below the opening too, down to the middle fossa floor (squama_to_floor())."""
    fr = pterional_frame(S)
    pter, n_p, zyg, so, placed, outline, zyg_m = (fr[k] for k in ("pter", "n", "zyg", "so", "placed", "outline", "zygMask"))
    # (the flap lies behind the zygomatic bone, which stays: its lines of sight pass through it to the squama and the
    # greater wing behind, and it is not cut)
    # (v3: the real orbit and what lies outside the skull found first, with the zygomatic bone in place)
    orbit = side_orbit(S)[0] if PROFILE == "v3" else None
    if PROFILE == "v3":
        S.outside()
    b0 = S.b
    S.b = np.where(zyg_m, 0.0, b0).astype(np.float32)
    try:
        whole = S.flap(outline, n_p, smooth=True, floor=False)
        m = S.keep_floor(whole.copy(), n_p if PROFILE == "v3" else None)
        # (v3: the run of bone beyond the outline too, as far as a hole on the flap's edge drills: the outline grown by
        # HOLE_DISC_MM + HOLE_REACH_MM, for the disc of hole_onto_flap)
        beyond = S.flap(grown(outline, n_p, HOLE_DISC_MM + HOLE_REACH_MM), n_p, smooth=True, floor=False) if PROFILE == "v3" else None
    finally:
        S.b = b0
    # (the corners the floor's rule leaves, rounded: the flap's outline seen face on smoothed)
    m = round_footprint(S, whole, m, n_p, PT_ROUND_MM)
    free = inside_outline(S, whole, n_p, PT_EDGE_MM)
    m = no_slots(S, whole, m, n_p, SLOT_MM) | (m & free)
    # (v3: the flap keeps HOLE_ORBIT_MM of bone over the orbit, as its burr holes do. Applied here, before the scrap
    # main_ridge() drops joins the flap further down: that scrap is not tested against the orbit again. Here the unreadable
    # blanked space next to the orbit counts too: behind the drawn rim it is a hollow, which the flap would open; the holes
    # read the soft tissue alone, side_orbit())
    if PROFILE == "v3":
        orbit_ = orbit | real_orbit(S, fr["n"], fr["zygMask"], fr["placed"][1], PT_SOFT_MM)[0]
        asked = m
        m = m & (ndimage.distance_transform_edt(~orbit_) * STEP >= HOLE_ORBIT_MM)
        del orbit_
    # (v3: each burr hole on the flap as drawn (its largest connected part only: flap_part()), within HOLE_REACH_MM of
    # it, with the bone its disc drills HOLE_ORBIT_MM or more from the real orbit; a hole that is not is moved by rule
    # (hole_onto_flap), a hole that is stays. The flap is not cut again: the outline stays the oval through the holes as
    # the sources place them, and a moved hole lies on the flap's edge where the bone is taken)
    holes = placed.copy()
    orbit_mm = None
    if PROFILE == "v3":
        run = whole | beyond
        part = flap_part(S, m, PT_SOFT_MM)
        for k in range(len(holes)):
            reach_k = hole_reach(S, m, holes[k], PT_SOFT_MM, part)
            orbit_k = hole_disc_orbit_mm(S, holes[k], n_p, run, orbit)
            if reach_k > HOLE_REACH_MM or orbit_k < HOLE_ORBIT_MM:
                holes[k] = hole_onto_flap(S, placed[k], n_p, m, whole, run, zyg_m, orbit, PT_SOFT_MM, part)
                print(f"pterional ({S.side}): burr hole {k} ({reach_k:.2f} mm from the flap, the orbit {orbit_k:.2f} mm from "
                      f"its disc) moved, {placed[k].round(1).tolist()} -> {holes[k].round(1).tolist()}", flush=True)
        orbit_mm = [hole_disc_orbit_mm(S, h, n_p, run, orbit) for h in holes]
        if not np.all(np.isfinite(orbit_mm)):
            raise SystemExit(f"pterional ({S.side}): a burr hole's disc has no bone under it, or there is no orbit: {orbit_mm}")
        del run, beyond, part
    # (v3: the leaf of bone over the hollow behind the drawn rim. The hollow whole, with its rim that is not blanked
    # (real_orbit(), rim), and the bone within HOLE_ORBIT_MM of it: neither the flap nor the drilled ridge takes it, and where
    # that holds either back the smoothed edge takes nothing of it ("protect", Skull.soft's keep). The leaf is two or three
    # voxels thick: with the margin above alone the smoothing wore it through, and at the hollow's rim the flap itself
    # reached the hollow, a slit beside the left keyhole up to about 2.4 mm wide (29 December 2026). Taken from the flap
    # after its burr holes are placed: they are read on the flap as the margin above leaves it, and the leaf is 0.02 ml of it)
    hollow = leaf = None
    held = False
    if PROFILE == "v3":
        hollow = real_orbit(S, fr["n"], fr["zygMask"], fr["placed"][1], PT_SOFT_MM, rim=True)[0] & ~orbit
        leaf = (ndimage.distance_transform_edt(~hollow) * STEP < HOLE_ORBIT_MM) & (S.b > 0)
        held = bool((asked & leaf).any())
        m &= ~leaf
        del asked
    frontal, keyhole, root, post = holes
    moved = np.linalg.norm(holes - placed, axis=1)
    acp = S.own_lm("Anterior clinoid process")
    ridge0 = S.surface(pter, n_p)
    reach = RIDGE_SHARE * np.linalg.norm(acp - ridge0)
    stop = ridge0 + reach * unit(acp - ridge0)
    seg = stop - ridge0

    def near_ridge(P):
        t = np.clip(((P - ridge0) @ seg) / (seg @ seg), 0, 1)
        return np.linalg.norm(P - (ridge0 + t[:, None] * seg), axis=1) <= RIDGE_RADIUS_MM
    line = S.region(near_ridge, (ridge0 + stop) / 2, np.linalg.norm(seg) / 2 + RIDGE_RADIUS_MM + 1)
    # (the ridge itself rarely lies on that line, on this CT nor on Z-Anatomy's skull: it is found from the skull too)
    found = ridge_between_fossae(S, whole | line, n_p, ridge0, acp, reach)

    def drilling(ridge):
        d = line | ridge
        # basal drilling where the ridge starts: the flap's edge there, the thick base of the sphenoid wing and the residual
        # temporal squama, taken back towards the cavity (a thick wedge, neither on the line nor a ridge between the fossae)
        d |= basal_edge(S, m | d, ridge0, acp, reach)
        air = S.b <= K.SURFACE_LEVEL
        if PROFILE == "v3":     # (the hollow behind the drawn rim: neither its wall nor its air is drilled)
            d &= ~leaf
            air &= ~hollow
        # (a thin shelf of bone with the cavity or air on both sides: the smoothed cut averages the drilled bone with what
        # lies round it, so the air and cavity next to it count as drilled too, or the smoothing would leave the shelf
        # standing, as v1's cuts do throughout: Skull.soft)
        return d | (ndimage.binary_dilation(d, iterations=int(np.ceil(2 * PT_SOFT_MM / STEP))) & air)
    # (v3: only the ridge itself is drilled, not the scraps of the inner table found with it: main_ridge(). The search for
    # the clinoid process below still leaves out all that was found, so its piece neither takes those scraps nor changes)
    ridge_parts = None
    if PROFILE == "v3":
        ridge_only, ridge_parts = main_ridge(S, found)
        # (a dropped scrap seen through the flap's opening goes with the flap: kept, it stands in the opening as a sliver)
        m |= found & ~ridge_only & ~leaf & in_opening(S, m, n_p)
        drill, searched = drilling(ridge_only), drilling(found)
        held |= bool(((line | ridge_only) & leaf).any())
    else:
        drill = searched = drilling(found)
    # (v3: with it, the side wall down to the middle fossa floor: squama_to_floor(); the clinoid's search is not touched.
    # The leaf over the hollow behind the drawn rim holds for it as for the ridge)
    squama = None
    if PROFILE == "v3":
        low, squama = squama_to_floor(S, m | drill, float(root[1]), orbit, leaf)
        held |= squama.pop("leafHeld")
        drill = drill | low | (ndimage.binary_dilation(low, iterations=int(np.ceil(2 * PT_SOFT_MM / STEP))) & (S.b <= K.SURFACE_LEVEL) & ~hollow)
        print(f"pterional ({S.side}): the squama taken to the middle fossa floor {squama}", flush=True)
    # the anterior clinoid process, for the view's clinoidectomy (a switch: a piece of its own, drawn as bone until it is
    # taken): the rest of the ridge between the fossae, from where the drilling stops to the process's tip, and the bone
    # round the tip (on v3 the tip as found on this CT); the air beside it as the drilling's
    tip = clinoid_tip(S, acp)
    rest = ridge_between_fossae(S, whole | searched, n_p, ridge0, acp, np.linalg.norm(acp - ridge0) + CLINOID_PAST_MM)
    clinoid = (rest | S.region(lambda P: np.ones(len(P), bool), tip, CLINOID_TIP_MM)) & ~(m | searched)
    clinoid |= ndimage.binary_dilation(clinoid, iterations=int(np.ceil(2 * PT_SOFT_MM / STEP))) & (S.b <= K.SURFACE_LEVEL) & ~(m | searched)
    # (what the card says of the holes and of the ridge is measured: each hole is put onto the bone's surface after its
    # offsets, and how near the bone removed comes to the clinoid process is read off the removed piece: Removed)
    # (on v3's right the points named are this side's own: right_points(); the card says so)
    own = PROFILE == "v3" and S.side == "R" and not S.mirror
    # (a hole moved onto the flap by rule says so, and how far, measured: hole_onto_flap(); the rule said once, at the
    # first hole moved, the keyhole's clause first)
    first = next((k for k in (1, 0, 2, 3) if moved[k] >= HOLE_SAY_MM), None)

    def mv(k):
        if not own or moved[k] < HOLE_SAY_MM:
            return ""
        # (the owner has approved words for the keyhole's move only: any other hole moved on this card stops the build
        # rather than print a clause no one has approved, December 2026)
        if k != 1:
            raise SystemExit(f"pterional ({S.side}): burr hole {k} moved {moved[k]:.2f} mm by rule, and the card has no "
                             "approved words for this hole moving")
        return (f"; then moved by rule {moved[k]:.0f} mm onto the flap" + (
            ", to the nearest point of the outer surface where the flap takes the bone and all the bone under it "
            f"(a hole of {HOLE_DISC_MM:g} mm radius, illustrative) lies {HOLE_ORBIT_MM:g} mm or more from the orbit"
            if k == first else ""))
    how = ("A flap through the skull joining four burr holes on this skull: the keyhole just above the frontozygomatic suture "
           "(Yilmaz 2025, Sevgi 2026; placed from "
           + ("the suture's upper end as located on this skull" if own else "the model's zygomatic process of the frontal bone")
           + ", 6 mm up and 3 mm back, then "
           f"onto the bone's surface: {np.linalg.norm(placed[1] - zyg):.0f} mm from that landmark" + mv(1) + "); a frontal hole near the "
           "superior orbital rim (Yilmaz 2025; placed 20 mm above, 10 mm lateral to and 8 mm behind "
           # (on v3's right the point the rule finds lies on the orbital roof's under-surface, a few mm behind the margin:
           # right_points(); the owner's wording, December 2026)
           + ("a point near the supraorbital notch, a few mm behind the margin (as located on this skull)" if own else
              "the supraorbital notch") + ", then "
           f"onto the bone's surface: {np.linalg.norm(placed[0] - so):.0f} mm from " + ("that point" if own else "the notch") + ", "
           f"{np.linalg.norm(frontal - keyhole):.0f} mm from the keyhole" + mv(0) + "); a temporal hole on the squama near the zygomatic root "
           "(Sevgi 2026; here 14 mm above the level of the foramen spinosum" + mv(2) + "); and a posterior hole below the superior temporal "
           "line (Yilmaz 2025: near the coronal suture; here 30 mm behind and 18 mm above the pterion, illustrative" + mv(3) + "). Then the "
           "lateral two-thirds of the sphenoid ridge drilled, as in Yasargil's modification (Yilmaz 2025): the ridge between the "
           f"anterior and middle fossae as found on this skull, and the bone within {RIDGE_RADIUS_MM:.0f} mm of a line from the "
           "pterion towards the anterior clinoid process, each to two-thirds of the way from the pterion to the process's tip "
           f"({reach:.0f} of {np.linalg.norm(acp - ridge0):.0f} mm); and, over the first half of that, the opening's edge where "
           "the ridge starts taken back towards the cavity, as the basal drilling takes the residual sphenoid wing and temporal "
           f"squama (Yilmaz 2025; here the sphenoid, frontal and temporal bone within {EDGE_FROM_OPENING_MM:.0f} mm of both the "
           f"opening and the cavity and {EDGE_FROM_LINE_MM:.0f} mm of the line, illustrative, keeping {EDGE_KEEP_MM:g} mm of bone over "
           "the orbit). "
           # (v3: squama_to_floor(); the owner's wording, 29 December 2026)
           + ("The side wall below the opening is taken with it, down to the middle fossa floor (Brazdzionis 2023, Li 2020: flush "
              "with the floor, after the flap); where the zygomatic arch’s root stands, down to the root’s upper surface only "
              "(illustrative). " if PROFILE == "v3" else "") +
           "As cut, the bone removed ends <<clinoid>> mm from the process "
           "(Yilmaz 2025 limits this resection at the meningo-orbital artery, at the superior orbital fissure's superolateral "
           "corner, which the model does not show). The drilled bone is a piece of its own: with the switch for the ridge off it "
           "is drawn back, the ridge " + ("and the side wall " if PROFILE == "v3" else "") + "intact (<<ridgeMl>> ml). With the anterior clinoidectomy switched on, the anterior clinoid process "
           "is taken too (<<clinoidMl>> ml, drawn by rule): the rest of the ridge between the fossae, from where the drilling "
           f"stops to the process's tip, and the bone within {CLINOID_TIP_MM:.0f} mm of the tip"
           + (" as found on this CT" if PROFILE == "v3" else "") + "; the optic canal's roof and the optic strut, which are "
           "drilled to free it, are not drawn taken. "
           f"The flap is the oval round the four holes (seen face on, they lie on its margin), a smooth curve as a craniotome "
           f"cuts it, behind the zygomatic bone (which stays), leaving no slot under bone it keeps narrower than "
           f"{2 * SLOT_MM:g} mm, the "
           f"corners where the cranial floor is kept rounded over {PT_ROUND_MM:g} mm and its edge smoothed over {PT_SOFT_MM:.0f} mm (illustrative). "
           f"Burr holes: {fmt(keyhole)}, {fmt(frontal)}, {fmt(root)}, {fmt(post)}."
           # (the owner's sentence, verbatim, December 2026)
           + (" The points it is placed from are this side's own: the foramen spinosum and the anterior clinoid process's tip "
              "as found on this CT; the pterion, the frontozygomatic suture's upper end and the supraorbital notch from the "
              "fitted model, the last two located by rule and approximate." if own else ""))
    landmarks = {n_: {"ras": S.own_lm(n_).round(2).tolist(), "how": S.right_points()[n_]["how"],
                      "reflectedWas": S.lm(n_).round(2).tolist()} for n_ in RIGHT_OWN} if own else None
    return {"id": "pterional", "name": "Pterional (frontotemporal) craniotomy", "cut": m | drill, "drill": drill, "clinoid": clinoid,
            # (the ridge's piece opens in two places, by the pterion and at the side wall under it: Skull.soft(), in_parts. Not
            # handed on to the orbitozygomatic, whose own ridge piece the wall leaves as it was)
            "ridge": drill & ~m, "ridgeInParts": PROFILE == "v3", **({"ridgeParts": ridge_parts} if ridge_parts else {}),
            "how": how, "softMm": PT_SOFT_MM, "guard": ~free,
            # (v3, where the hollow's margin held the flap or the ridge back: the leaf of bone over it, which the smoothing keeps)
            **({"protect": leaf} if PROFILE == "v3" and held else {}),
            "burrHoles": [keyhole.round(1).tolist(), frontal.round(1).tolist(), root.round(1).tolist(), post.round(1).tolist()],
            # (v3: where the sources place them, before any was moved onto the flap, and how far each moved; the same order)
            **({"burrHolesPlaced": [placed[k].round(1).tolist() for k in (1, 0, 2, 3)],
                "burrHolesMovedMm": [round(float(moved[k]), 1) for k in (1, 0, 2, 3)],
                # (how near the real orbit comes to the bone each hole's disc drills: validate() wants HOLE_ORBIT_MM or more)
                "burrHolesOrbitMm": [round(float(orbit_mm[k]), 2) for k in (1, 0, 2, 3)]} if PROFILE == "v3" else {}),
            "measured": {"keyholeFromLandmarkMm": round(float(np.linalg.norm(placed[1] - zyg)), 1),
                         "frontalHoleFromNotchMm": round(float(np.linalg.norm(placed[0] - so)), 1),
                         **({"keyholeMovedMm": round(float(moved[1]), 1)} if PROFILE == "v3" else {})},
            "measure": lambda M: {"<<clinoid>>": f"{M.nearest(acp):.0f}", "removedToClinoidMm": round(M.nearest(acp), 1)},
            **({"landmarks": landmarks} if landmarks else {})}


def squama_to_floor(S: "Skull", cut: np.ndarray, back_y: float, orbit: np.ndarray, leaf: np.ndarray) -> tuple[np.ndarray, dict]:
    """v3's pterional: the side wall left standing between the opening's lower edge and the middle fossa floor, taken with
    the basal drilling (the ridge's piece, not the flap). From the temporal burr hole's middle (back_y) forwards, along each
    line straight in from the side, below the opening's lower edge and down without a break: the line's bone, from the
    outside to the cranial cavity, goes when it is a wall (ST_WALL_MM thick or less, the subtemporal flap's bound) and not
    mostly floor (keep_floor()'s own test). Where the zygomatic arch's root stands out from the wall (ARCH_GAP_MM or more
    beyond the wall's narrowest place above it) the wall goes down to the root's upper surface only (its middle level over
    the root's length, the same for all of it), so the root, the joint under it and the air cells in it are left alone.
    The temporal and sphenoid bones only, the largest connected part, its outline from the side rounded over PT_ROUND_MM,
    EDGE_KEEP_MM off the real orbit, and not the leaf of bone over the hollow behind the drawn rim (leaf, pterional()).
    No new anatomical limit; the drawing's own values are here only: single lines missed or found alone are closed and
    opened over two grid steps (1 mm), and the wall is looked for in a window that holds it with room to spare (y to 60 mm
    in front of the hole, z -30 to 40, x 25 to 95).

    Sources (the passages, in open full text): the squama goes after the flap, flush with the middle fossa floor (Li 2020,
    Brazdzionis 2023, Giammattei 2022); the residual squama is part of basal drilling (Yilmaz 2025). Others cut the
    craniotomy itself that low (Luzzi 2026, Erickson 2025, Parikh 2025). None gives a distance; none says how to treat the
    arch's root in a pterional, and stopping above it is this rule's reading (Flores-Justa 2021, for the Kawase approach:
    the base just above the root)."""
    def read(mask, P):
        ijk = np.rint(nib.affines.apply_affine(S.inv, P)).astype(int)
        ok = ((ijk >= 0) & (ijk < np.array(S.b.shape))).all(1)
        out = np.zeros(len(P), bool)
        out[ok] = mask[tuple(ijk[ok].T)]
        return out
    bone, outside = S.b > K.SURFACE_LEVEL, S.outside()
    xs = np.arange(95.0, 25.0, -STEP / 2)
    ys = np.arange(back_y, back_y + 60.0, STEP)
    zs = np.arange(-30.0, 40.0, STEP)
    inner = np.full((len(ys), len(zs)), np.nan)     # each line's wall (x): the bone between the outside and the cavity
    outer, stands = inner.copy(), np.zeros(inner.shape, bool)
    for i, y in enumerate(ys):
        P = np.stack(np.broadcast_arrays(xs[None, :], y, zs[:, None]), -1).reshape(-1, 3)
        cav, out_, bn, gone = (read(m_, P).reshape(len(zs), len(xs)) for m_ in (S.cavity, outside, bone, cut))
        for j in np.nonzero(cav.any(1))[0]:
            k1 = int(np.argmax(cav[j]))
            before = np.nonzero(out_[j, :k1])[0]
            k0 = int(before[-1]) + 1 if len(before) else 0
            wall = np.nonzero(bn[j, k0:k1])[0]
            if len(wall):
                outer[i, j], inner[i, j] = xs[k0 + wall[0]], xs[k0 + wall[-1]]
                stands[i, j] = (bn[j, k0:k1] & ~gone[j, k0:k1]).any()
    seen = ~np.isnan(inner)
    clear = seen & ~stands
    # the walls' own voxels, by line, and which of them are floor
    idx = np.argwhere(bone)
    P = nib.affines.apply_affine(S.a, idx)
    iy, iz = np.rint((P[:, 1] - ys[0]) / STEP).astype(int), np.rint((P[:, 2] - zs[0]) / STEP).astype(int)
    k = np.nonzero((iy >= 0) & (iy < len(ys)) & (iz >= 0) & (iz < len(zs)))[0]
    k = k[(P[k, 0] >= inner[iy[k], iz[k]] - STEP) & (P[k, 0] <= outer[iy[k], iz[k]] + STEP)]
    idx, P, iy, iz = idx[k], P[k], iy[k], iz[k]
    pad = int(np.ceil(2 * FLOOR_NEAR_MM / STEP))
    lo, hi = np.maximum(idx.min(0) - pad, 0), np.minimum(idx.max(0) + pad + 1, S.b.shape)
    near = ndimage.distance_transform_edt(~S.cavity[tuple(slice(u, v) for u, v in zip(lo, hi))], return_distances=False, return_indices=True)
    vec = (near[(slice(None), *(idx - lo).T)].T - (idx - lo)) @ S.a[:3, :3].T
    d = np.linalg.norm(vec, axis=1)
    n_all, n_floor = np.zeros(seen.shape), np.zeros(seen.shape)
    np.add.at(n_all, (iy, iz), 1)
    np.add.at(n_floor, (iy, iz), (d <= FLOOR_NEAR_MM) & (vec[:, 2] >= 0.7 * np.maximum(d, 1e-6)))
    take = seen & stands & (outer - inner <= ST_WALL_MM) & (n_floor <= 0.5 * np.maximum(n_all, 1))
    # (single lines the tests miss inside the wall go with their neighbours, or they would stand as slivers)
    take |= ndimage.binary_closing(np.pad(take | clear, 3), iterations=2)[3:-3, 3:-3] & seen & stands
    # the opening's lower edge at each y, and the level where, going down from it, the arch's root first stands out
    solid = ndimage.binary_opening(clear, iterations=2)
    edge = {i: int(np.argmax(solid[i])) for i in np.nonzero(solid.any(1))[0]}
    tops = {}
    for i, j in edge.items():
        least = np.inf
        while j >= 0 and seen[i, j]:
            least = min(least, outer[i, j])
            if outer[i, j] >= least + ARCH_GAP_MM:
                tops[i] = zs[j]
                break
            j -= 1
    root = None
    if tops:
        root = {"y": round(float(ys[max(tops)]), 1), "topZ": round(float(np.median(list(tops.values()))) + STEP / 2, 2)}
        take &= ~((ys[:, None] <= root["y"]) & (zs[None, :] < root["topZ"]))
    foot = np.zeros(seen.shape, bool)
    below = np.zeros(seen.shape, bool)
    for i, j in edge.items():
        below[i, :j] = True
        j -= 1
        while j >= 0 and (take[i, j] or clear[i, j]):
            foot[i, j] = take[i, j]
            j -= 1
    r = int(np.ceil(4 * PT_ROUND_MM / STEP))
    even = ndimage.gaussian_filter(np.pad(clear | foot, r, mode="edge").astype(np.float32), PT_ROUND_MM / STEP)[r:-r, r:-r] > 0.5
    foot = even & take & below
    _, near_v = cKDTree(S.zp).query(P)
    names = np.array([n_[:-2] if n_.endswith((".r", ".l")) else n_ for n_ in S.znames])[S.zl[near_v]]
    sel = foot[iy, iz] & np.isin(names, ("Temporal bone", "Sphenoid bone"))
    out = np.zeros(S.b.shape, bool)
    out[tuple(idx[sel].T)] = True
    out &= ~cut & (ndimage.distance_transform_edt(~orbit) * STEP >= EDGE_KEEP_MM)
    held = bool((out & leaf).any())
    out &= ~leaf
    lab, n = ndimage.label(out, np.ones((3, 3, 3)))
    if n:
        out = lab == np.bincount(lab.ravel())[1:].argmax() + 1
    return out, {"ml": round(float(out.sum()) * STEP ** 3 / 1000, 2), "archRoot": root, "leafHeld": held}


def basal_edge(S: "Skull", opening: np.ndarray, start: np.ndarray, acp: np.ndarray, reach: float) -> np.ndarray:
    """The opening's edge where the sphenoid ridge starts, taken back towards the cavity: bone within EDGE_FROM_OPENING_MM
    of the opening and EDGE_FROM_CAVITY_MM of the cranial cavity, within EDGE_FROM_LINE_MM of the line from `start` (the
    pterion) towards the anterior clinoid process, over its first EDGE_SHARE of `reach`, and not within EDGE_KEEP_MM of
    anything outside the skull but the opening (the orbit); of the sphenoid, frontal and temporal bones only (each voxel's
    bone: its nearest model vertex's), so the zygoma and the parietal bone stay."""
    ax = unit(acp - start)
    span = EDGE_SHARE * reach
    c = start + ax * span / 2
    ijk = np.rint(nib.affines.apply_affine(S.inv, c)).astype(int)
    r = int(np.ceil((span / 2 + EDGE_FROM_LINE_MM + EDGE_FROM_OPENING_MM + 2) / STEP))
    lo = np.maximum(ijk - r, 0)
    hi = np.minimum(ijk + r + 1, S.b.shape)
    box = tuple(slice(a, b) for a, b in zip(lo, hi))
    bone = (S.b[box] > K.SURFACE_LEVEL) & ~opening[box]
    near_opening = ndimage.distance_transform_edt(~opening[box]) * STEP <= EDGE_FROM_OPENING_MM
    near_cavity = ndimage.distance_transform_edt(~S.cavity[box]) * STEP <= EDGE_FROM_CAVITY_MM
    # (a shell kept over what lies outside the skull other than the opening: the orbit's periorbita is not opened)
    outside = (S.b[box] <= K.SURFACE_LEVEL) & ~S.cavity[box] & ~ndimage.binary_dilation(opening[box], iterations=int(round(3.0 / STEP)))
    clear_of_outside = ndimage.distance_transform_edt(~outside) * STEP >= EDGE_KEEP_MM
    sel = bone & near_opening & near_cavity & clear_of_outside
    idx = np.argwhere(sel)
    P = nib.affines.apply_affine(S.a, idx + lo)
    t = (P - start) @ ax
    perp = np.linalg.norm(P - (start + np.clip(t, 0, span)[:, None] * ax), axis=1)
    keep = (t >= -EDGE_FROM_OPENING_MM) & (t <= span) & (perp <= EDGE_FROM_LINE_MM)
    out = np.zeros(S.b.shape, bool)
    out[tuple((idx[keep] + lo).T)] = True
    # (the sphenoid wing, the frontal bone where the ridge starts at the pterion, and the temporal squama, as basal
    # drilling takes them; the zygomatic and parietal bones stay)
    idx = np.argwhere(out)
    if len(idx):
        _, j = cKDTree(S.zp).query(nib.affines.apply_affine(S.a, idx))
        names = np.array(S.znames)[S.zl[j]].astype(str)
        other = ~(np.char.startswith(names, "Sphenoid bone") | np.char.startswith(names, "Temporal bone") | np.char.startswith(names, "Frontal bone"))
        out[tuple(idx[other].T)] = False
    return out


def side_verts(S: "Skull", base: str, side: str) -> np.ndarray:
    """A bone's vertices on the model's skull (v3: divided into bones by the fitted model) on one side of the midline."""
    sx = 1 if side == "R" else -1
    names = [n for n in S.bones if n == base or n == f"{base}.{side.lower()}"]
    V = np.vstack([np.array(S.bones[n]["verts"], float) for n in names])
    return V[V[:, 0] * sx > 0]


FZ_HOW = ("Located on this skull by rule: the upper end of the frontozygomatic suture, where the frontal bone meets the "
          "zygomatic bone as the fitted model divides this skull into bones (the frontal bone's surface points within "
          f"{FZ_CONTACT_MM:g} mm of the zygomatic bone's, those within {FZ_TOP_MM:g} mm of the highest, their middle), on the "
          "outer surface.")


def frontozygomatic_top(S: "Skull", side: str) -> np.ndarray:
    """The upper end of the frontozygomatic suture on one side (in the model's frame: the right's in right_points(), the
    left's in skullbase_v3_dissection.located_frontozygomatic()). Called with the grid in the model's frame only, never
    under the dissection's reflected frame (on_side): there the grid's affine is reflected, the bone meshes it reads are not."""
    F, Z = side_verts(S, "Frontal bone", side), side_verts(S, "Zygomatic bone", side)
    c = F[cKDTree(Z).query(F)[0] <= FZ_CONTACT_MM]
    m = c[c[:, 2] >= c[:, 2].max() - FZ_TOP_MM].mean(0)
    return S.surface(m, S.outward(m))


NOTCH_HOW = ("Located on this skull by rule: the frontal bone's surface point nearest the supraorbital nerve as the fitted "
             "model draws it (nearest the nerve's most forward-and-downward point). It lies on the orbital roof's "
             "under-surface near the notch, a few mm behind the margin.")


def supraorbital_notch(S: "Skull", side: str) -> np.ndarray:
    """A point near the supraorbital notch on one side, located by rule (in the model's frame: the right's in
    right_points(), the left's in skullbase_v3_dissection.located_notch()): read off the supraorbital nerve as the fitted
    model draws it, not a notch seen on the CT (TODO(verify)). Called with the grid in the model's frame only, never under
    the dissection's reflected frame (on_side), like frontozygomatic_top(): the nerve and the bone meshes it reads are not
    reflected there."""
    runs = [np.array(r, float)[:, :3] for r in S.ex["lines"][f"Ophthalmic nerve.{side.lower()}"]["runs"]]
    P = max(runs, key=lambda r: r[:, 1].max())
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.arange(0, s[-1], 0.25)
    P = np.c_[[np.interp(t, s, P[:, k]) for k in range(3)]].T
    turn = P[np.argmax(P[:, 1] - P[:, 2])]
    # (the nearest point ON the frontal bone's surface, its triangles, not its nearest vertex: the skull is re-meshed
    # whenever its field changes, and the nearest vertex moved 1.7 mm with one re-mesh, the frontal burr hole with it,
    # December 2026)
    import trimesh
    sx = 1 if side == "R" else -1
    T = []
    for n in (n for n in S.bones if n == "Frontal bone" or n == f"Frontal bone.{side.lower()}"):
        V = np.array(S.bones[n]["verts"], float)
        t = np.array(S.bones[n]["tris"], int)
        T.append(V[t[(V[t][:, :, 0] * sx > 0).all(1)]])      # (its triangles on this side, as side_verts keeps its vertices)
    T = np.vstack(T)
    q = trimesh.triangles.closest_point(T, np.repeat(turn[None], len(T), 0))
    return q[int(np.argmin(np.linalg.norm(q - turn, axis=1)))]


def right_points(S: "Skull") -> dict:
    """The right's own points for the names the fitted model has on the left only (RIGHT_OWN), in the model's frame:
    {name: {"ras", "how", "reflected" (what Skull.lm gives: the left's point reflected)}}. v3's own right landmarks for
    RIGHT_FROM_V3; the other two located by rule on this skull, which there (the CT is defaced in front of the orbits) is
    the fitted model (skullbase_v3_skull.py):
      the zygomatic process of the frontal bone: the upper end of the frontozygomatic suture, where the frontal bone meets
        the zygomatic bone as v3's skull is divided into bones (the frontal bone's surface points within FZ_CONTACT_MM of
        the zygomatic bone's, those within FZ_TOP_MM of the highest, their middle), carried out to the outer surface;
      the supraorbital notch: the frontal bone's surface point nearest the supraorbital nerve (of the ophthalmic nerve's
        branches as the fitted model draws them, the one reaching furthest forward) at the nerve's most forward-and-
        downward point (the largest y - z: a drawing choice). The point found lies on the orbital roof's under-surface
        near the notch, a few mm behind the margin (as the fitted model's left label does): the cards say "a point near
        the supraorbital notch".
    The same rules on the left come 4.7 and 4.3 mm from the fitted model's left points (REPORT, December 2026; 5.6 and
    5.2 mm on the skull as rebuilt on 22 December, 9.1 and 6.1 mm with the face fitted again on 29 December: the model's left
    points are still carried by v2's own fit). The dissection module's left keyhole and left frontal burr hole are
    placed from these rules' points on the left too (located_frontozygomatic(), located_notch())."""
    out = {}
    v3 = {l["name"]: l for l in json.loads((REPO / "src" / "data" / "generated" / "sbv3-landmarks.json").read_text())
          if l.get("side") == "R"}
    for name in RIGHT_FROM_V3:
        out[name] = {"ras": np.array(v3[name]["ras"], float), "how": "This CT's own right landmark (sbv3-landmarks.json): "
                     + (v3[name].get("how") or v3[name].get("placed"))}
    out["Zygomatic process of frontal bone"] = {"ras": frontozygomatic_top(S, "R"), "how": FZ_HOW}
    out["(Supra-orbital notch)"] = {
        "ras": supraorbital_notch(S, "R"), "how": NOTCH_HOW}
    for name, v in out.items():
        v["reflected"] = S.lm(name)
    return out


def clinoid_tip(S: "Skull", acp: np.ndarray) -> np.ndarray:
    """The anterior clinoid process's tip: on v3 as found on this CT (sbv3-landmarks.json: the furthest-back bone of the
    lesser wing's process), elsewhere the model's landmark."""
    p = REPO / "src" / "data" / "generated" / "sbv3-landmarks.json"
    if PROFILE == "v3" and p.exists():
        for lm in json.loads(p.read_text()):
            if lm["name"] == "Anterior clinoid process" and lm.get("side") == S.side:
                return S.own(lm["ras"])
    return acp


def ridge_between_fossae(S: "Skull", opened: np.ndarray, n: np.ndarray, start: np.ndarray, acp: np.ndarray,
                         reach: float) -> np.ndarray:
    """The lateral sphenoid ridge under a pterional opening, found from the skull: bone within RIDGE_REACH_MM of the
    opening's cut, whose column (straight up and down) has the cranial cavity both above and below it within RIDGE_THIN_MM
    (a ridge between the anterior and middle fossae, not a fossa's floor, which has the orbit or the infratemporal fossa
    below it), no further along the line from `start` (the pterion) towards the anterior clinoid process than `reach` mm."""
    near_cut = ndimage.distance_transform_edt(~opened) * STEP <= RIDGE_REACH_MM
    bone = (S.b > K.SURFACE_LEVEL) & near_cut & ~opened
    k = int(round(RIDGE_THIN_MM / STEP))
    cav = S.cavity
    up = np.zeros_like(cav)
    down = np.zeros_like(cav)
    for d in range(1, k + 1):
        up[:, :, :-d] |= cav[:, :, d:]
        down[:, :, d:] |= cav[:, :, :-d]
    ridge = bone & up & down
    idx = np.argwhere(ridge)
    P = nib.affines.apply_affine(S.a, idx)
    far = (P - start) @ unit(acp - start) <= reach
    out = np.zeros_like(ridge)
    out[tuple(idx[far].T)] = True
    return out


RIDGE_REACH_MM = 22.0   # the ridge's bone this near the opening's cut ...
RIDGE_THIN_MM = 8.0     # ... with the cavity this near above and below it


def main_ridge(S: "Skull", found: np.ndarray) -> tuple[np.ndarray, dict]:
    """v3: what ridge_between_fossae() finds for the drilling, less the scraps that are not the ridge: its largest
    connected part (26 neighbours) and every part that comes within 2 x PT_SOFT_MM of it. The search asks only that bone has
    the cavity above and below it near the cut, never that it belongs to the ridge, so thin skin of the skull's inner table
    passes too, in the forehead and in the temporal squama; drilled, it left a false pocket inside the left forehead and
    worn patches on the squama's inner side (December 2026). The 2 mm is borrowed from the smoothing margin (the same
    2 x PT_SOFT_MM by which the drilling spreads into the air beside it); it comes from no source, and nothing here measures
    that the largest part is the ridge: that was looked at, on both sides. Returns the bone kept, and for the build's report
    the parts: size in voxels, the nearest distance to the largest part between voxel centres (mm), and the middle (the
    model's frame)."""
    lab, n = ndimage.label(found, np.ones((3, 3, 3)))
    if not n:
        return found, {}
    size = np.bincount(lab.ravel())
    size[0] = 0
    main = int(size.argmax())
    idx = np.argwhere(found)
    part = lab[tuple(idx.T)]
    P = nib.affines.apply_affine(S.a, idx)
    d = cKDTree(P[part == main]).query(P)[0]
    parts = [{"voxels": int(size[i]), "fromMainMm": round(float(d[part == i].min()), 2),
              "at": S.own(P[part == i].mean(0)).round(1).tolist(), "kept": bool(d[part == i].min() <= 2 * PT_SOFT_MM)}
             for i in np.argsort(-size, kind="stable")[:n]]
    keep = np.unique(part[d <= 2 * PT_SOFT_MM])
    return np.isin(lab, keep), {"main": parts[0], "keptBeside": [p for p in parts[1:] if p["kept"]],
                                "dropped": [p for p in parts if not p["kept"]]}


def thin_by_cut(S: "Skull", cut: np.ndarray, kept: np.ndarray | None = None) -> np.ndarray:
    """v1 (and v3's orbitozygomatic): the thin bone a cut leaves beside it (thinner than about 2 x V1_THIN_MM: bone a
    ball of that radius does not fit in), within V1_THIN_REACH_MM of the cut and not the cranial floor (as the orbital
    roofs). Z-Anatomy's sphenoid has sheets this thin by the pterion, and the flap's smoothed depth leaves a crust of the
    outer table a voxel thick where the surface curves: a smoothed cut edge would leave them as lace, so they go with the
    cut. `kept`: the bone the cut leaves, when it is not the grid's bone outside the cut (the orbitozygomatic's check:
    the bone left after the thin bone was taken)."""
    idx = np.argwhere(cut)
    if not len(idx):
        return cut
    pad = int(np.ceil((V1_THIN_REACH_MM + 2 * V1_THIN_MM) / STEP)) + 2
    lo = np.maximum(idx.min(0) - pad, 0)
    hi = np.minimum(idx.max(0) + pad + 1, S.b.shape)
    box = tuple(slice(a, b) for a, b in zip(lo, hi))
    rem = ((S.b[box] > K.SURFACE_LEVEL) & ~cut[box]) if kept is None else kept[box]
    r = int(round(V1_THIN_MM / STEP))
    ball = np.linalg.norm(np.mgrid[-r:r + 1, -r:r + 1, -r:r + 1], axis=0) <= r
    near = ndimage.distance_transform_edt(~cut[box]) * STEP <= V1_THIN_REACH_MM
    thin = rem & near & ~ndimage.binary_opening(np.pad(rem, r), ball)[r:-r, r:-r, r:-r]
    # (the cranial floor kept: thin bone with the cavity straight above it within FLOOR_NEAR_MM and none straight below
    # within V1_FLOOR_BELOW_MM, as the orbital roofs)
    cav = S.cavity[box]
    above = np.zeros_like(cav)
    below = np.zeros_like(cav)
    for k in range(1, int(round(FLOOR_NEAR_MM / STEP)) + 1):
        above[:, :, :-k] |= cav[:, :, k:]
    for k in range(1, int(round(V1_FLOOR_BELOW_MM / STEP)) + 1):
        below[:, :, k:] |= cav[:, :, :-k]
    out = np.zeros_like(cut)
    out[box] = thin & ~(above & ~below)
    return out


V1_THIN_MM = 1.0
V1_THIN_REACH_MM = 2.0



def zygomatic(S: "Skull", near: np.ndarray, reach_mm: float = 45.0) -> np.ndarray:
    """The zygomatic bone's voxels on the bone grid (bone whose nearest model vertex is the zygomatic bone's), within
    reach_mm of the points `near`."""
    out = np.zeros(S.b.shape, bool)
    c = near.mean(0)
    ijk = np.argwhere(S.b > 0.3)
    P = nib.affines.apply_affine(S.a, ijk)
    close = np.linalg.norm(P - c, axis=1) < reach_mm
    _, j = cKDTree(S.zp).query(P[close])
    zyg = np.char.startswith(np.array(S.znames)[S.zl[j]].astype(str), "Zygomatic bone")
    out[tuple(ijk[close][zyg].T)] = True
    return out


def inside_outline(S: "Skull", whole: np.ndarray, n: np.ndarray, mm: float) -> np.ndarray:
    """The voxels of a flap's run (whole) whose line of sight (n) lies more than mm inside its outline, seen face on."""
    n = unit(n)
    e1 = unit(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < 0.9 else np.cross(n, [1.0, 0, 0]))
    e2 = np.cross(n, e1)
    iw = np.argwhere(whole)
    P = nib.affines.apply_affine(S.a, iw)
    uv = np.c_[P @ e1, P @ e2]
    lo = uv.min(0) - 2 * mm
    ij = np.rint((uv - lo) / STEP).astype(int)
    F = np.zeros(tuple(ij.max(0) + int(2 * mm / STEP) + 2), bool)
    F[tuple(ij.T)] = True
    F = ndimage.binary_closing(F, iterations=2)
    deep = (ndimage.distance_transform_edt(F) * STEP)[tuple(ij.T)] > mm
    out = np.zeros_like(whole)
    out[tuple(iw[deep].T)] = True
    return out


def in_opening(S: "Skull", cut: np.ndarray, n: np.ndarray) -> np.ndarray:
    """The voxels whose line of sight (n) runs through a flap's opening seen face on: the footprint of its cut."""
    n = unit(n)
    e1 = unit(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < 0.9 else np.cross(n, [1.0, 0, 0]))
    e2 = np.cross(n, e1)
    P = nib.affines.apply_affine(S.a, np.argwhere(cut))
    uv = np.rint(np.c_[P @ e1, P @ e2] / STEP).astype(int)
    lo = uv.min(0) - 3
    F = np.zeros(tuple(uv.max(0) - lo + 4), bool)
    F[tuple((uv - lo).T)] = True
    F = ndimage.binary_closing(F, iterations=2)
    idx = np.argwhere(S.b > K.SURFACE_LEVEL)
    Q = nib.affines.apply_affine(S.a, idx)
    ij = np.rint(np.c_[Q @ e1, Q @ e2] / STEP).astype(int) - lo
    # (this side of the head only: no deeper than 15 mm beyond the flap's deepest bone)
    k = np.nonzero(((ij >= 0) & (ij < np.array(F.shape))).all(1) & (Q @ n > (P @ n).min() - 15.0))[0]
    out = np.zeros(S.b.shape, bool)
    out[tuple(idx[k[F[tuple(ij[k].T)]]].T)] = True
    return out


def no_slots(S: "Skull", whole: np.ndarray, cut: np.ndarray, n: np.ndarray, mm: float) -> np.ndarray:
    """A cut that leaves no pocket narrower than about 2 x mm under bone it keeps (as under a thin layer the floor's
    rule keeps, by the outline): where the bone left, closed with a ball of radius mm, would fill the cut, and that lies
    behind a voxel kept (in whole, not in cut) along its line of sight (n, outward), it is not cut."""
    lo = np.maximum(np.argwhere(cut).min(0) - 10, 0)
    hi = np.argwhere(cut).max(0) + 11
    box = tuple(slice(l, h) for l, h in zip(lo, hi))
    r = int(round(mm / STEP))
    ball = np.linalg.norm(np.mgrid[-r:r + 1, -r:r + 1, -r:r + 1], axis=0) <= r
    left = (S.b[box] > K.SURFACE_LEVEL) & ~cut[box]
    shut = ndimage.binary_closing(np.pad(left, r), ball)[r:-r, r:-r, r:-r]
    fill = np.zeros_like(cut)
    fill[box] = shut & cut[box]
    n = unit(n)
    e1 = unit(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < 0.9 else np.cross(n, [1.0, 0, 0]))
    e2 = np.cross(n, e1)
    iw = np.argwhere(whole)
    P = nib.affines.apply_affine(S.a, iw)
    _, key = np.unique(np.rint(np.c_[P @ e1, P @ e2] / STEP).astype(np.int64), axis=0, return_inverse=True)
    w = P @ n
    kept = ~cut[tuple(iw.T)]
    top_kept = np.full(key.max() + 1, -np.inf)
    np.maximum.at(top_kept, key[kept], w[kept])
    behind = np.zeros_like(cut)
    behind[tuple(iw[w < top_kept[key]].T)] = True
    out = cut.copy()
    out[fill & behind] = False
    return out


def round_footprint(S: "Skull", whole: np.ndarray, cut: np.ndarray, n: np.ndarray, sigma_mm: float) -> np.ndarray:
    """A flap's cut with its outline, seen along n, smoothed (a Gaussian of sigma_mm on its footprint, at half): along
    lines of sight inside both the cut keeps what it was; where the smoothed outline fills a corner it takes the whole
    run of the flap there; where it trims one, nothing. Never outside the flap (whole)."""
    n = unit(n)
    e1 = unit(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < 0.9 else np.cross(n, [1.0, 0, 0]))
    e2 = np.cross(n, e1)
    iw = np.argwhere(whole)
    Pw = nib.affines.apply_affine(S.a, iw)
    uv = np.c_[Pw @ e1, Pw @ e2]
    lo = uv.min(0) - 3 * sigma_mm
    ij = np.rint((uv - lo) / STEP).astype(int)
    shape = tuple(ij.max(0) + int(3 * sigma_mm / STEP) + 2)
    in_cut = cut[tuple(iw.T)]
    F = np.zeros(shape, bool)
    F[tuple(ij[in_cut].T)] = True
    F = ndimage.binary_closing(F, iterations=2)
    Fs = ndimage.gaussian_filter(F.astype(np.float32), sigma_mm / STEP) > 0.5
    col_f, col_s = F[tuple(ij.T)], Fs[tuple(ij.T)]
    keep = (col_f & col_s & in_cut) | (~col_f & col_s)
    out = np.zeros_like(cut)
    out[tuple(iw[keep].T)] = True
    return out


def grid_crop(S: "Skull", centre: np.ndarray, radius: float):
    """A box of the bone grid round a point: its slices, and the affine of the box (index -> frame)."""
    ijk = np.rint(nib.affines.apply_affine(S.inv, centre)).astype(int)
    r = int(np.ceil(radius / STEP))
    lo = np.maximum(ijk - r, 0)
    hi = np.minimum(ijk + r + 1, S.b.shape)
    a = S.a.copy()
    a[:3, 3] = nib.affines.apply_affine(S.a, lo)
    return tuple(slice(x, y) for x, y in zip(lo, hi)), a


def drawn_flap(S: "Skull", cut: np.ndarray, box, soft_mm: float, part: np.ndarray | None = None) -> np.ndarray:
    """The bone a flap's cut removes as it is drawn, on a box of the grid: the bone where the cut, smoothed as soft_cut
    smooths it, takes it (min of the two; the removed piece is where this lies above the surface level). Only the box's
    inside counts: the smoothing reads 4 sigma round each voxel. With part (flap_part()), its loose fragments left out:
    each voxel above the surface level that is not in part is set to 0; the field of the part, and the field below the
    surface level round it, stay as they are (the owner's choice, 18 December 2026). The parts are 26-connected, so a
    fragment's voxel never shares a cell of the grid (2 x 2 x 2 voxels) with a voxel of the part above the surface
    level: the surface read between voxels round the part (hole_reach) is the one the removed piece's mesh is drawn on.
    This holds exactly on the whole flap's box (flap_part's). On a smaller box (hole_reach, hole_onto_flap) the smoothing
    reflects at the box's faces, so a few voxels within 2.5 mm of a face read above the surface level there though they
    are not in part, and are zeroed too (11 to 248 per call on this CT). They lie 24.8 mm or more from the point the box
    is centred on, beyond the rule's search radius and every reach it reads, so no hole changes by them.
    The flap read here is the pterional's, smoothed off its own cut alone: exactly as the pterional's removed piece is
    drawn. The orbitozygomatic's removed piece, drawn on the same flap, reads its region-drawn pieces' air too
    (soft_edge()); its holes are the pterional's, unchanged by that, and lie 0.0, 0.97, 1.58 and 0.28 mm from it as
    drawn (0.0, 0.97, 1.56 and 0.29 before the region rule, December 2026)."""
    f = np.minimum(S.b[box], soft_cut(cut[box], soft_mm))
    return f if part is None else np.where((f > K.SURFACE_LEVEL) & ~part[box], 0.0, f).astype(np.float32)


def flap_part(S: "Skull", cut: np.ndarray, soft_mm: float) -> np.ndarray:
    """The flap as the hole rule reads it (v3; the owner's choice, 18 December 2026): the bone its cut removes as drawn
    (drawn_flap, above the surface level), its largest connected part only (26-connected, read on the whole flap): a
    fragment detached from the piece never counts as the flap (on this CT the mesher's smoothing erases such a fragment,
    so a hole on it would lie off the piece drawn). drawn_flap(..., part) leaves out only the fragments' voxels above the
    surface level; the rest of the field is kept."""
    ijk = np.argwhere(cut)
    pad = int(np.ceil(4 * soft_mm / STEP)) + 2
    lo = np.maximum(ijk.min(0) - pad, 0)
    hi = np.minimum(ijk.max(0) + pad + 1, S.b.shape)
    box = tuple(slice(int(x), int(y)) for x, y in zip(lo, hi))
    lab, n = ndimage.label(drawn_flap(S, cut, box, soft_mm) > K.SURFACE_LEVEL, np.ones((3, 3, 3)))
    out = np.zeros(S.b.shape, bool)
    if n:
        size = np.bincount(lab.ravel())
        size[0] = 0
        out[box] = lab == size.argmax()
    return out


def hole_reach(S: "Skull", cut: np.ndarray, p: np.ndarray, soft_mm: float, part: np.ndarray) -> float:
    """How far a burr hole lies from the bone its flap removes as drawn (drawn_flap with its loose fragments left out:
    its largest part, flap_part(); 0 inside it), in mm: to the nearest voxel of it, then, when that is near, to the
    surface between voxels (the field read every 0.1 mm, as the removed piece's mesh is drawn on it: round the largest
    part the field is the full one, so this is the same surface)."""
    box, a = grid_crop(S, p, HOLE_SEARCH_MM + 4 * soft_mm + 1)
    f = drawn_flap(S, cut, box, soft_mm, part)
    on = np.argwhere(f > K.SURFACE_LEVEL)
    if not len(on):
        return float("inf")
    d0 = float(np.linalg.norm(nib.affines.apply_affine(a, on) - p, axis=1).min())
    if d0 > 2 * HOLE_REACH_MM:
        return d0
    t = np.arange(-d0, d0 + 1e-6, 0.1)
    G = np.stack(np.meshgrid(t, t, t, indexing="ij"), -1).reshape(-1, 3)
    G = np.vstack([[0.0, 0.0, 0.0], G[np.linalg.norm(G, axis=1) <= d0]]) + p
    hit = ndimage.map_coordinates(f, nib.affines.apply_affine(np.linalg.inv(a), G).T, order=1, mode="constant") > K.SURFACE_LEVEL
    return float(np.linalg.norm(G[hit] - p, axis=1).min()) if hit.any() else d0


def view_columns(S: "Skull", box, a: np.ndarray, n: np.ndarray):
    """The lines of sight along n through a box of the grid (a: its affine), STEP apart seen face on: each voxel's
    position (P), the columns' face-on positions (ucols, in STEP), each voxel's column (key) and its height along n (w)."""
    n = unit(n)
    e1 = unit(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < 0.9 else np.cross(n, [1.0, 0, 0]))
    e2 = np.cross(n, e1)
    shape = tuple(s_.stop - s_.start for s_ in box)
    P = nib.affines.apply_affine(a, np.indices(shape).reshape(3, -1).T)
    ucols, key = np.unique(np.rint(np.c_[P @ e1, P @ e2] / STEP).astype(np.int64), axis=0, return_inverse=True)
    return P.reshape(shape + (3,)), ucols, key.reshape(shape), (P @ n).reshape(shape)


def column_top(key: np.ndarray, w: np.ndarray, mask: np.ndarray, nk: int) -> np.ndarray:
    """Per column, the highest voxel of mask along n (-inf where it has none)."""
    t_ = np.full(nk, -np.inf)
    np.maximum.at(t_, key[mask], w[mask])
    return t_


def disc_barred(ucols: np.ndarray, flag: np.ndarray, mm: float) -> np.ndarray:
    """The columns within mm of a flagged column, seen face on (a disc round each)."""
    c = ucols - ucols.min(0)
    img = np.zeros(tuple(c.max(0) + 1), bool)
    img[tuple(c[flag].T)] = True
    r = mm / STEP
    k = int(np.ceil(r))
    yy, xx = np.mgrid[-k:k + 1, -k:k + 1]
    return ndimage.binary_dilation(img, (yy ** 2 + xx ** 2) <= r * r + 1e-9)[tuple(c.T)]


_RAW: dict = {}


def raw_ct() -> dict:
    """The raw CT (v3), read once: its HU, the defacing fill (1 where defaced: DEFACE_BLOCK) and the affine from the
    model's frame to its voxels (the frame as skullbase_v3.CT has it)."""
    if not _RAW:
        img = nib.load(str(CT_RAW))
        stored = np.asanyarray(img.dataobj.get_unscaled())
        vals, cnts = np.unique(stored, return_counts=True)
        lab, _ = ndimage.label(stored == vals[np.argmax(cnts)], np.ones((3, 3, 3)))
        del stored
        size = np.bincount(lab.ravel())
        size[0] = 0
        defaced = (size >= DEFACE_BLOCK)[lab].astype(np.float32)
        del lab
        f = np.load(CT_BUILD / "frame.npz")
        F = np.eye(4)
        F[:3, :3] = f["R"].T
        F[:3, 3] = -f["R"].T @ f["fossa"]
        _RAW.update(hu=np.asanyarray(img.dataobj).astype(np.float32), defaced=defaced, inv=np.linalg.inv(F @ img.affine))
    return _RAW


def raw_hu(S: "Skull", P: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The raw CT's HU at points in the frame the makers cut in (trilinear; NaN outside the scan), and whether each is
    unreadable there (outside the scan, or touching the defacing fill)."""
    ct = raw_ct()
    shape = P.shape[:-1]
    q = nib.affines.apply_affine(ct["inv"], S.own(P.reshape(-1, 3))).T
    inside = ((q >= 0) & (q <= np.array(ct["hu"].shape)[:, None] - 1)).all(0)
    hu = ndimage.map_coordinates(ct["hu"], q, order=1, mode="nearest").astype(np.float32)
    hu[~inside] = np.nan
    fill = ndimage.map_coordinates(ct["defaced"], q, order=1, mode="constant", cval=0.0) > 0
    return hu.reshape(shape), (~inside | fill).reshape(shape)


def optic_nerve(S: "Skull") -> np.ndarray:
    """v3's optic nerve on this side as it is routed through the CT (the shipped tube's centre line), in the frame the
    makers cut in, every 0.25 mm."""
    import skullbase_v3_cavernous as CAV
    man = json.loads((REPO / "src" / "data" / "generated" / f"{GEN_PREFIX}-manifest.json").read_text())
    it = next(i for i in man["structures"] if i["name"] == "Optic nerve (II)" and not any(
        i.get(k) for k in ("pushedFrom", "approach", "forView", "tumourView", "herniationView")))
    C = S.own(np.asarray(CAV.centre_lines(BUILD / Path(it["file"]).name)[S.side][0], float))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    t = np.arange(0, s[-1], 0.25)
    return np.c_[[np.interp(t, s, C[:, k]) for k in range(3)]].T


def real_orbit(S: "Skull", n: np.ndarray, zyg: np.ndarray, centre: np.ndarray, soft_mm: float,
               soft_hu: tuple = ORBIT_SOFT_HU, defaced: bool = True, rim: bool = False) -> tuple[np.ndarray, dict]:
    """The orbit the hole rule keeps clear of (v3; the owner's choice, December 2026): its soft tissue on the raw CT (the
    raw-CT check's S1, its intracranial leak cut off). On the box the rule reads round the keyhole as the sources place it
    (centre; the box hole_onto_flap read before the disc: a larger one lets the soft-tissue band run on medially past the
    orbit's apex), among the voxels the rule can call the orbit (not bone as the flap sees it, the zygomatic bone (zyg)
    passed through; not the cranial cavity; bone outward of them along the flap's line of sight, n):
      - the soft tissue (soft_hu, readable) in one piece: of the pieces, the one holding most of the soft tissue joined
        to v3's optic nerve (optic_nerve(); the nerve itself lies in none of them: in the orbit's middle the line of
        sight leaves through the orbit's opening);
      - with one voxel of its rim at the walls (above soft_hu, up to K.BONE_HU);
      - less what can be reached from the cranial cavity within ORBIT_CAVITY_MM crossing no bone (field bone, or the raw
        CT above soft_hu): of what is left, the piece holding most of the first;
      - with defaced, the unreadable voxels the rule can call the orbit, in blocks within two voxels of it, joined (the
        conservative choice: the HU there is the defacing fill's, not the anatomy's);
      - with rim as well, the rest of the space not bone that the rule can call the orbit and that is joined to those
        blocks: on the left a thin rim of readable scan between them and the bone, part of the same hollow as drawn (345
        voxels, 0.04 ml); on the right 1,998 voxels (0.25 ml), mostly air, with no effect on that side's opening.
    Returns the mask on the grid and its numbers."""
    box, a = grid_crop(S, centre, HOLE_SEARCH_MM + HOLE_ORBIT_MM + 4 * soft_mm + 2)
    P, ucols, key, w = view_columns(S, box, a, n)
    nk = len(ucols)
    bone = S.b[box] > K.SURFACE_LEVEL
    seen = bone & ~zyg[box]
    cav = S.cavity[box]
    may = ~seen & ~cav & (w < column_top(key, w, seen, nk)[key])
    hu, unread = raw_hu(S, P)
    h = np.where(unread, np.nan, hu)
    with np.errstate(invalid="ignore"):
        soft = (h > soft_hu[0]) & (h <= soft_hu[1])
        hard = bone | (h > soft_hu[1])
        rim_hu = (h > soft_hu[1]) & (h <= K.BONE_HU)
    lab, _ = ndimage.label(soft & ~bone & ~cav)
    ij = np.rint(nib.affines.apply_affine(np.linalg.inv(a), optic_nerve(S))).astype(int)
    ij = ij[((ij >= 0) & (ij < np.array(lab.shape))).all(1)]
    on = lab[tuple(ij.T)]
    if not (on > 0).any():
        raise SystemExit(f"real_orbit ({S.side}): the optic nerve meets no soft tissue in the box round {centre.round(1)}")
    joined = lab == np.bincount(on[on > 0]).argmax()
    del lab
    pieces, _ = ndimage.label(may & soft)
    held = np.bincount(pieces[joined & (pieces > 0)], minlength=2)
    held[0] = 0
    core = pieces == held.argmax()
    del pieces
    orbit = core | (ndimage.binary_dilation(core) & may & rim_hu)
    cranial = ndimage.binary_dilation(cav, structure=np.ones((3, 3, 3)), iterations=int(round(ORBIT_CAVITY_MM / STEP)),
                                      mask=~hard)
    left, _ = ndimage.label(orbit & ~cranial)
    kept = np.bincount(left[core & (left > 0)], minlength=2)
    kept[0] = 0
    cut = left == kept.argmax()
    del left
    out = cut.copy()
    if defaced:
        blocks, _ = ndimage.label(may & unread)
        touch = np.unique(blocks[ndimage.binary_dilation(cut, iterations=2) & (blocks > 0)])
        blank = np.isin(blocks, touch[touch > 0])
        out |= blank
        if rim:
            pocket, _ = ndimage.label((may & ~bone & ~cut) | blank)
            whole = np.unique(pocket[blank])
            out |= np.isin(pocket, whole[whole > 0])
            del pocket
        del blocks, blank
    near_cav = ndimage.distance_transform_edt(~cav) * STEP <= 1.0
    info = {"voxels": int(cut.sum()), "ml": round(float(cut.sum()) * STEP ** 3 / 1000, 2),
            "medianHU": round(float(np.nanmedian(h[cut])), 1), "within1mmOfCavity": int((cut & near_cav).sum()),
            "beforeCut": int(orbit.sum()), "cranialSide": int((orbit & cranial).sum()), "defacedJoined": int((out & ~cut).sum()),
            "nerveSoftPiece": int(joined.sum()), "heldByPiece": int(held.max()), "box": [[int(s_.start), int(s_.stop)] for s_ in box]}
    full = np.zeros(S.b.shape, bool)
    full[box] = out
    return full, info


def hole_disc_orbit_mm(S: "Skull", p: np.ndarray, n: np.ndarray, run: np.ndarray, orbit: np.ndarray) -> float:
    """How near the orbit comes to the bone a burr hole at p drills (mm, between voxel centres): the run of bone (run: the
    flap's, and beyond its outline) along every line of sight within HOLE_DISC_MM of the hole's own, seen along n, as
    hole_onto_flap reads it; inf where the disc has no run or there is no orbit."""
    n = unit(n)
    e1 = unit(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < 0.9 else np.cross(n, [1.0, 0, 0]))
    e2 = np.cross(n, e1)
    P = nib.affines.apply_affine(S.a, np.argwhere(run))
    uv = np.rint(np.c_[P @ e1, P @ e2] / STEP).astype(np.int64)
    up = np.rint(np.array([p @ e1, p @ e2]) / STEP).astype(np.int64)
    r = HOLE_DISC_MM / STEP
    sel = ((uv - up) ** 2).sum(1) <= r * r + 1e-9
    O = np.argwhere(orbit)
    if not sel.any() or not len(O):
        return float("inf")
    return float(cKDTree(nib.affines.apply_affine(S.a, O)).query(P[sel])[0].min())


def hole_onto_flap(S: "Skull", start: np.ndarray, n: np.ndarray, cut: np.ndarray, whole: np.ndarray, run: np.ndarray,
                   zyg: np.ndarray, orbit: np.ndarray, soft_mm: float, part: np.ndarray) -> np.ndarray:
    """A burr hole the flap does not reach, or whose disc comes too near the orbit, moved by rule (v3; the owner's
    choices, December 2026). From its placement as the sources describe (start), the nearest point of the bone's outer
    surface, seen along the flap's lines of sight (n), that is not the zygomatic bone (zyg), where the flap as drawn takes
    the bone at the surface (drawn_flap with its loose fragments left out: the voxels of its largest part, part,
    flap_part(), above the surface level), with the flap's run of bone under it
    (whole), and where every line of sight
    within HOLE_DISC_MM of its own has its run of bone (run: the flap's, and beyond its outline, as far as the burr
    drills) HOLE_ORBIT_MM or more from the orbit (orbit: real_orbit(), the orbit's soft tissue on the raw CT)."""
    box, a = grid_crop(S, start, HOLE_SEARCH_MM + HOLE_DISC_MM + HOLE_ORBIT_MM + 4 * soft_mm + 2)
    P, ucols, key, w = view_columns(S, box, a, n)
    nk = len(ucols)
    bone = S.b[box] > K.SURFACE_LEVEL
    orb = orbit[box]
    clear = ndimage.distance_transform_edt(~orb) * STEP if orb.any() else np.full(bone.shape, np.inf)
    near = np.zeros(nk, bool)
    near[key[run[box] & (clear < HOLE_ORBIT_MM)]] = True
    barred = disc_barred(ucols, near, HOLE_DISC_MM)
    under = np.zeros(nk, bool)
    under[key[whole[box]]] = True
    surf = bone & (w >= column_top(key, w, bone, nk)[key])
    taken = drawn_flap(S, cut, box, soft_mm, part) > K.SURFACE_LEVEL
    ok = surf & ~zyg[box] & taken & under[key] & ~barred[key]
    Q = P[ok]
    d = np.linalg.norm(Q - start, axis=1) if len(Q) else np.array([np.inf])
    if d.min() > HOLE_SEARCH_MM:
        raise SystemExit(f"burr hole at {start.round(1)}: no point within {HOLE_SEARCH_MM:g} mm that the flap reaches with "
                         f"{HOLE_ORBIT_MM:g} mm kept over the orbit under a disc of {HOLE_DISC_MM:g} mm")
    return S.surface(Q[int(np.argmin(d))], n, 2.0)


def grown(outline: np.ndarray, n: np.ndarray, mm: float) -> np.ndarray:
    """An outline grown by mm seen along n: each point moved that far out from the outline's centre."""
    n = unit(n)
    c = outline.mean(0)
    d = outline - c
    d = d - np.outer(d @ n, n)
    return outline + mm * d / np.linalg.norm(d, axis=1, keepdims=True)


def oval(points: np.ndarray, n: np.ndarray) -> np.ndarray:
    """A rounded outline through points (in order, seen along n): each side's middle bowed outward from their centre by
    PT_BULGE of the side's length (the front side, from the frontal hole to the keyhole, hardly: it would reach the
    zygomatic bone), the points and the bows to be joined by a smooth curve (flap(smooth=True))."""
    n = unit(n)
    c = points.mean(0)
    out = []
    for i in range(len(points)):
        p, q = points[i], points[(i + 1) % len(points)]
        mid = (p + q) / 2
        away = mid - c
        away = unit(away - (away @ n) * n)
        out += [p, mid + away * PT_BULGE[i] * np.linalg.norm(q - p)]
    return np.array(out)


def outline_area(outline: np.ndarray, n: np.ndarray) -> float:
    """Area (mm2) of an outline seen along n."""
    n = unit(n)
    e1 = unit(np.cross(n, [0, 0, 1.0]))
    e2 = np.cross(n, e1)
    c = outline.mean(0)
    x, y = (outline - c) @ e1, (outline - c) @ e2
    return float(0.5 * abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))))


class Removed:
    """The bone a craniotomy removes, as it is drawn (the removed piece's mesh), measured: what its card says of the
    opening is read off this, after the cut, not off the outline or the rule's parameters it was drawn with. The two
    differ where the outline reaches past the bone, the cut keeps to one bone or stops at the floor, or the smoothed
    edge and the meshing drop a small piece (the audit's findings AP-04, AP-05 and AP-09: an LSO flap given as 1482 mm2
    "larger than the published mean" that measures less than it; a sphenoid ridge "drilled to 12 mm from the anterior
    clinoid process" whose drilled bone ends 38 mm from it). A maker writes tokens (<<...>>) into its description and
    gives `measure`, which turns this into their values."""

    def __init__(self, V: np.ndarray, T: np.ndarray):
        self.V, self.T = np.asarray(V, float), np.asarray(T, int)
        c = self.V.mean(0)
        # its own axis: the direction it is thinnest along (a flap is a shell), pointing outwards from the head's middle
        _, _, vt = np.linalg.svd(self.V - c, full_matrices=False)
        self.axis = vt[2] if vt[2] @ c > 0 else -vt[2]
        self.area = self.seen(self.axis)
        self.ml = mesh_ml(self.V, self.T)

    def seen(self, n: np.ndarray, part: np.ndarray | None = None) -> float:
        """The area (mm2) the piece covers seen along n: its surface (vertices, edge midpoints, face centres) projected
        onto the plane across n on a 0.5 mm grid, pinholes closed. `part`: only the faces all of whose vertices it
        marks (a flap without the drilling that goes with it)."""
        n = unit(n)
        e1 = unit(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < 0.95 else np.cross(n, [0, 1.0, 0]))
        e2 = np.cross(n, e1)
        T = self.T if part is None else self.T[part[self.T].all(1)]
        a, b, c = self.V[T[:, 0]], self.V[T[:, 1]], self.V[T[:, 2]]
        P = np.vstack([a, b, c, (a + b) / 2, (b + c) / 2, (c + a) / 2, (a + b + c) / 3])
        if not len(P):
            return 0.0
        u, v = P @ e1, P @ e2
        i, j = np.floor((u - u.min()) / 0.5).astype(int), np.floor((v - v.min()) / 0.5).astype(int)
        img = np.zeros((i.max() + 5, j.max() + 5), bool)
        img[i + 2, j + 2] = True
        img = ndimage.binary_fill_holes(ndimage.binary_closing(img, iterations=1))
        # (a cell is marked by any point in it, so the outline's cells count whole: the mean with the same picture
        # one cell smaller takes them as half)
        return float((img.sum() + ndimage.binary_erosion(img).sum()) / 2 * 0.25)

    def nearest(self, p: np.ndarray) -> float:
        """How near the piece comes to a point (mm)."""
        return float(np.linalg.norm(self.V - p, axis=1).min())

    def off(self, path: np.ndarray, rad: np.ndarray) -> float:
        """How near the piece comes to a tube (its centre line and radii): mm from its wall."""
        d, j = cKDTree(path).query(self.V)
        return max(float((d - rad[j]).min()), 0.0)

    def below_horizontal(self) -> float:
        return float(np.degrees(np.arcsin(np.clip(-self.axis[2], -1, 1))))


def mesh_ml(V: np.ndarray, T: np.ndarray) -> float:
    """A closed surface's volume (ml)."""
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    return round(abs(float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum())) / 6000, 1)


def measured_how(ap: dict, M: Removed) -> None:
    """A maker's description with its tokens filled from the removed piece as drawn, and its measured numbers kept."""
    vals = ap["measure"](M) if "measure" in ap else {}
    for k, v in vals.items():
        if isinstance(v, str):
            assert k in ap["how"], f"{ap['id']}: token {k} not in its description"
            ap["how"] = ap["how"].replace(k, v)
    assert "<<" not in ap["how"], f"{ap['id']}: a token is left in its description"
    ap["measured"] = {**ap.get("measured", {}), "faceOnMm2": round(M.area), **{k: v for k, v in vals.items() if not isinstance(v, str)}}


def beside_sinuses(t: float, g: float) -> str:
    """How near the bone removed comes to the transverse and the sigmoid sinus (mm from their walls as drawn), in words."""
    if t < 0.05 and g < 0.05:
        return "meets the transverse and the sigmoid sinus as they are drawn"
    if t < 0.05 or g < 0.05:
        return (f"meets the {'transverse' if t < 0.05 else 'sigmoid'} sinus as it is drawn and comes within {max(t, g):.1f} mm of the "
                f"{'sigmoid' if t < 0.05 else 'transverse sinus'}")
    return f"comes within {t:.1f} mm of the transverse sinus and {g:.1f} mm of the sigmoid"


def against_mean(area: float, mean: float) -> str:
    """A measured area beside a published mean, in words (given the two as the card states them, rounded, so that the
    words agree with the numbers beside them: 1179.6 against 1275.4 mm2 is 7.5 % smaller, 1180 against 1275 7.45 %)."""
    r = area / mean
    return "about the size of" if abs(r - 1) < 0.05 else f"{abs(100 * (r - 1)):.0f} % {'smaller' if r < 1 else 'larger'} than"


def lateral_supraorbital(S: Skull) -> dict:
    """One burr hole posteriorly below the temporal line, a frontolateral flap over the orbital roof down to the anterior
    fossa floor (Cha 2012, Choque-Velasquez 2018); no sphenoid ridge drilling (that is the pterional's)."""
    pts = [S.lm(name) + np.array(off) for name, off in LSO_OUTLINE]
    centre = np.mean(pts, axis=0)
    n = S.outward(centre)
    outline = np.array([S.surface(p, S.outward(p)) for p in pts])
    m = S.keep_below_cavity(S.flap(outline, n, smooth=True))       # the basal part drilled flush with the floor, the roof kept
    # a frontal craniotomy: the cut keeps to the frontal bone (the outline's corner reaches the coronal suture)
    idx = np.argwhere(m)
    _, j = cKDTree(S.zp).query(nib.affines.apply_affine(S.a, idx))
    off = np.array(S.znames)[S.zl[j]] != "Frontal bone"
    m[tuple(idx[off].T)] = False
    area = outline_area(outline, n)
    how = ("A frontolateral flap over the orbital roof, with one burr hole posteriorly just below the temporal line (Cha 2012, "
           "Choque-Velasquez 2018), cut down to the anterior fossa floor (the basal part drilled off, Cha 2012); the sphenoid "
           f"ridge is not drilled. Its outline is placed by hand on this skull ({area:.0f} mm² seen face on as drawn), its basal "
           "edge at the level of the orbital roof; the cut keeps to the frontal bone and stops at the floor, and the bone removed "
           "covers about <<flap>> mm² seen face on, <<against>> the mean LSO craniotomy of "
           f"{LSO_MEAN_AREA:.0f} mm² (Cha 2012) (illustrative). The outline is a smooth curve through those points and the cut's edge is smoothed over "
           f"{LSO_SOFT_MM:.0f} mm (illustrative). Burr hole: {fmt(outline[LSO_BURR_HOLE])}.")
    return {"id": "lso", "name": "Lateral supraorbital craniotomy", "cut": m, "how": how, "burrHoles": [outline[LSO_BURR_HOLE].round(1).tolist()],
            **({"burrHolesOrbitMm": holes_orbit_mm(S, [outline[LSO_BURR_HOLE]], n)} if PROFILE == "v3" else {}),
            "outline": outline.round(1).tolist(), "areaMm2": round(area), "softMm": LSO_SOFT_MM, "measured": {"outlineMm2": round(area)},
            "measure": lambda M: {"<<flap>>": f"{M.area:.0f}", "<<against>>": against_mean(round(M.area), round(LSO_MEAN_AREA))}}


def retrosigmoid(S: Skull) -> dict:
    """A right retrosigmoid craniotomy, its upper edge along the transverse sinus' lower margin and its front edge along the
    sigmoid sinus' posterior margin (Jian 2021: the window's upper and front margins against them), here this CT's own
    sinuses (traced through its lumen, skullbase_v3.py: sinuses.json), RS_SINUS_GAP_MM off their margins. The keypoint is
    where the two margins meet (Jian 2021, 2022, 2024). The edges run RS_FLAP_MM along the sinuses (back along the
    transverse, down along the sigmoid); straight edges behind and below close the flap and its corners are rounded (a
    shape drawn by hand, larger than a keyhole to show the anatomy). Everything is drawn on the inner table and carried
    out through the bone. The burr hole RS_DRILL_BEHIND_MM behind and below the keypoint."""
    sin = json.loads((BUILD / "sinuses.json").read_text())
    sig = S.own(sin["sigmoid"][S.side]["path"])[::-1]     # from the junction down to the jugular bulb
    trn = S.own(sin["transverse"][S.side]["path"])        # from the junction back to the torcular
    r_s = np.array(sin["sigmoid"][S.side]["radius"])[::-1]
    r_t = np.array(sin["transverse"][S.side]["radius"])
    J = trn[0]
    n = S.outward(J)
    flat = lambda v: v - (v @ n) * n                      # noqa: E731  in the plane of the skull's surface there
    e_back = unit(flat(trn[min(len(trn) - 1, 12)] - J))
    e_down = unit(flat(sig[min(len(sig) - 1, 12)] - J) - (flat(sig[min(len(sig) - 1, 12)] - J) @ e_back) * e_back)

    def margin(path, rad, length, towards):
        """The sinus' margin on the flap's side: its centre line (to `length` mm along it) moved by its radius plus the
        gap, square to it in the surface's plane, towards the flap."""
        arc = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        keep = arc <= length
        P, R = path[keep], rad[keep]
        T = np.gradient(P, axis=0)
        out = []
        for p_, t_, r_ in zip(P, T, R):
            side = flat(towards) - (flat(towards) @ unit(flat(t_))) * unit(flat(t_))
            out.append(p_ + (r_ + RS_SINUS_GAP_MM) * unit(side))
        return np.array(out)
    upper = margin(trn, r_t, RS_FLAP_MM[0], e_down)       # under the transverse sinus, from the junction back
    front = margin(sig, r_s, RS_FLAP_MM[1], e_back)       # behind the sigmoid sinus, from the junction down
    # the keypoint: where the two margins meet (their nearest points near the junction)
    i, j = np.unravel_index(np.argmin(np.linalg.norm(upper[:8, None] - front[None, :8], axis=2)), (min(8, len(upper)), min(8, len(front))))
    inner_key = (upper[i] + front[j]) / 2
    upper, front = np.vstack([inner_key, upper[i + 1:]]), np.vstack([inner_key, front[j + 1:]])
    # closed behind and below by straight edges (a back edge as long as the front one, parallel to it), the corners then
    # rounded by corner cutting: the long straight edges' corners round most, the edges along the sinuses keep their course
    K, U, F = inner_key, upper[-1], front[-1]
    B = U + (F - K)
    inner = np.vstack([upper, B[None], front[::-1][:-1]])
    for _ in range(RS_CORNER_CUTS):
        nxt = np.roll(inner, -1, axis=0)
        inner = np.vstack([np.c_[0.75 * inner + 0.25 * nxt, 0.25 * inner + 0.75 * nxt].reshape(-1, 3)])
    outline = np.array([S.surface(p_, n) for p_ in inner])
    key = S.surface(inner_key, n)
    drill = S.surface(inner_key + RS_DRILL_BEHIND_MM / np.sqrt(2) * (e_back + e_down), n)
    m = S.flap(outline, n, floor=False, smooth=True)
    area = outline_area(outline, n)
    how = (f"A right retrosigmoid craniotomy: its upper edge along the transverse sinus' lower margin for {RS_FLAP_MM[0]:.0f} mm and its "
           f"front edge along the sigmoid sinus' posterior margin for {RS_FLAP_MM[1]:.0f} mm (Jian 2021: the window's upper and front margins "
           "against the two sinuses), closed behind and below by straight edges, its corners rounded; larger than Jian 2021's keyhole "
           "(18-20 x 20-25 mm), about the size of the craniotomies in Tang 2025 (a mean 3.8 cm across), the shape drawn by hand "
           "(illustrative). The sinuses are " + SINUSES_OWN + ", the edges drawn on their margins on the inner table and carried out "
           "through the bone; as cut, the bone removed <<sinuses>>. "
           "The keypoint is where the two margins meet (Jian 2021, 2022, 2024); the burr hole "
           f"{RS_DRILL_BEHIND_MM} mm behind and below it (Jian 2021). The bone removed covers about <<flap>> mm² seen face on; its edge smoothed over "
           f"{RS_SOFT_MM:.0f} mm (illustrative). Keypoint: {fmt(key)}; burr hole: {fmt(drill)}.")
    return {"id": "retrosigmoid", "name": "Retrosigmoid craniotomy", "cut": m, "how": how, "burrHoles": [drill.round(1).tolist()],
            **({"burrHolesOrbitMm": holes_orbit_mm(S, [drill], n)} if PROFILE == "v3" else {}),
            "keypoint": key.round(1).tolist(), "outline": outline.round(1).tolist(), "areaMm2": round(area), "softMm": RS_SOFT_MM,
            "measure": lambda M: {"<<flap>>": f"{M.area:.0f}", "<<sinuses>>": beside_sinuses(M.off(trn, r_t), M.off(sig, r_s)),
                                  "toTransverseSinusMm": round(M.off(trn, r_t), 1), "toSigmoidSinusMm": round(M.off(sig, r_s), 1)}}


def bregma(S: Skull) -> np.ndarray:
    """Where the coronal suture meets the midline, on this skull: midway between the rearmost frontal-bone point and the
    foremost parietal-bone point near the midline at the vertex (the two bones' labels overlap there by about a
    centimetre), on the outer surface."""
    F = np.array(S.bones["Frontal bone"]["verts"], float)
    P = np.vstack([np.array(S.bones[n]["verts"], float) for n in ("Parietal bone.r", "Parietal bone.l")])
    f = F[(np.abs(F[:, 0]) < 3) & (F[:, 2] > F[:, 2].max() - 25)]
    p = P[(np.abs(P[:, 0]) < 3) & (P[:, 2] > F[:, 2].max() - 25)]
    y = 0.5 * (f[:, 1].min() + p[:, 1].max())
    return S.surface(np.array([0.0, y, 80.0]), np.array([0.0, 0.0, 1.0]))


def interhemispheric(S: Skull) -> dict:
    """A right parasagittal craniotomy at the coronal suture, its medial edge on the midline over the superior sagittal
    sinus (Nair 2016: right precoronal parasagittal; Symss 2014: right frontoparietal midline)."""
    b = bregma(S)
    up = np.array([0.0, 0.0, 1.0])
    pts = []
    for y in np.linspace(b[1] - IH_BACK_MM, b[1] + IH_FRONT_MM, 9):         # the medial edge, on the midline
        pts.append(np.array([0.0, y, b[2]]))
    for y in np.linspace(b[1] + IH_FRONT_MM, b[1] - IH_BACK_MM, 9):         # the lateral edge
        pts.append(np.array([IH_WIDTH_MM, y, b[2] - 15.0]))
    outline = np.array([S.surface(p, S.outward(p) if p[0] > 0 else up) for p in pts])
    n = S.outward(outline.mean(0))
    m = S.flap(outline, n)
    idx = np.argwhere(m)                                   # the right side only: the medial edge stops at the midline
    m[tuple(idx[nib.affines.apply_affine(S.a, idx)[:, 0] < -1.0].T)] = False
    area = outline_area(outline, n)
    how = (f"A right parasagittal flap at the coronal suture, its medial edge on the midline (over the superior sagittal sinus): "
           f"from {IH_FRONT_MM:.0f} mm in front of bregma to {IH_BACK_MM:.0f} mm behind it and {IH_WIDTH_MM:.0f} mm wide; the bone removed covers about "
           "<<flap>> mm² seen face on (illustrative: the sources describe a right precoronal parasagittal or frontoparietal "
           f"midline craniotomy without giving its size). Bregma here: {fmt(b)}, where this skull's frontal and parietal bones meet at the midline.")
    return {"id": "interhemispheric", "name": "Right parasagittal craniotomy", "cut": m, "how": how, "burrHoles": [b.round(1).tolist()],
            **({"burrHolesOrbitMm": holes_orbit_mm(S, [b], n)} if PROFILE == "v3" else {}),
            "bregma": b.round(1).tolist(), "span": [round(float(b[1]) - IH_BACK_MM, 1), round(float(b[1]) + IH_FRONT_MM, 1)],
            "areaMm2": round(area), "measure": lambda M: {"<<flap>>": f"{M.area:.0f}"}}


def foramen_rim(S: Skull, x: float) -> np.ndarray:
    """The posterior rim of the foramen magnum at x: going back from the foramen's centre (the fitted landmark) within a
    few millimetres of its height, the foremost bone met (the rim's inner edge)."""
    fm = S.lms["Foramen magnum"]
    best = None
    for dz in np.arange(-8.0, 8.01, 1.0):
        P = np.array([fm[0] + x, fm[1], fm[2] + dz]) - np.arange(0, 40, 0.25)[:, None] * np.array([0.0, 1.0, 0.0])
        hit = S.bone_at(P)
        if hit.any() and not hit[0]:
            q = P[int(np.argmax(hit))]
            if best is None or q[1] > best[1]:
                best = q
    if best is None:
        raise SystemExit(f"no rim of the foramen magnum behind its centre at x = {x}")
    return best


def suboccipital(S: Skull) -> dict:
    """A midline suboccipital craniotomy for the telovelar approach: from below the confluence of the sinuses down to the
    foramen magnum, its posterior rim taken with the flap, the posterior arch of C1 left (Cho 2024: not removed in 39 of
    40 children)."""
    iop, fm = S.lms["Internal occipital protuberance"], S.lms["Foramen magnum"]
    z_top, z_bot = iop[2] - SO_BELOW_IOP_MM, fm[2] + 2.0
    y_at = lambda z: iop[1] + (fm[1] - 20.0 - iop[1]) * (z - iop[2]) / (fm[2] - iop[2])   # noqa: E731  roughly on the squama
    w = SO_HALF_WIDTH_MM
    right = [(0, z_top), (0.6 * w, z_top - 1), (w, z_top - 5), (1.1 * w, 0.5 * (z_top + z_bot))]
    left = [(-1.1 * w, 0.5 * (z_top + z_bot)), (-w, z_top - 5), (-0.6 * w, z_top - 1)]
    upper = lambda xz: [S.surface(np.array([x, y_at(z), z]), S.outward(np.array([x, y_at(z), z]))) for x, z in xz]   # noqa: E731
    # the lower edge: the foramen's posterior rim, right to left, carried SO_PAST_RIM_MM into the opening
    rim = []
    for x in np.linspace(SO_RIM_HALF_MM, -SO_RIM_HALF_MM, 5):
        q = foramen_rim(S, x)
        rim.append(q + SO_PAST_RIM_MM * unit(np.array([fm[0] - q[0], fm[1] - q[1], 0.0])))
    outline = np.array(upper(right) + rim + upper(left))
    n = S.outward(outline.mean(0))
    m = S.flap(outline, n, floor=False, deeper=SO_DEEPER_MM)
    area = outline_area(outline, n)
    how = (f"A midline suboccipital flap from {SO_BELOW_IOP_MM:.0f} mm below the internal occipital protuberance (the confluence of "
           f"the sinuses) down to the foramen magnum, its posterior rim taken {SO_RIM_HALF_MM:.0f} mm to each side of the midline; "
           "above, it reaches <<left>> mm to the left and <<right>> mm to the right of the midline at its widest. The bone "
           "removed covers about <<flap>> mm² seen face on (the flap faces <<below>>° below the horizontal here) (illustrative: "
           "the sources describe a median suboccipital craniotomy or "
           "craniectomy without one size; a keyhole of about 2 cm in Wang 2023). The posterior arch of C1 is left (Cho 2024).")
    return {"id": "suboccipital", "name": "Midline suboccipital craniotomy", "side": "M", "cut": m, "how": how, "burrHoles": [], "areaMm2": round(area),
            "measure": lambda M: {"<<flap>>": f"{M.area:.0f}", "<<left>>": f"{-M.V[:, 0].min():.0f}", "<<right>>": f"{M.V[:, 0].max():.0f}",
                                  "<<below>>": f"{M.below_horizontal():.0f}", "leftMm": round(float(-M.V[:, 0].min()), 1),
                                  "rightMm": round(float(M.V[:, 0].max()), 1), "facesBelowHorizontalDeg": round(M.below_horizontal())}}


def orbitozygomatic(S: Skull) -> dict:
    """The two-piece orbitozygomatic craniotomy (Yilmaz 2025): the pterional flap as drawn here, then a second piece, the
    superolateral orbital rim with the orbital roof behind it, from lateral to the supraorbital notch to just lateral to the
    frontozygomatic suture, and the zygomatic arch from in front of its root to the zygomatic bone (its anterior and
    posterior cuts)."""
    pt = pterional(S)
    own = PROFILE == "v3" and S.side == "R" and not S.mirror     # (the right's own points: right_points(), as pterional())
    notch, fz = S.own_lm("(Supra-orbital notch)"), S.own_lm("Zygomatic process of frontal bone")
    x0, x1 = notch[0] + OZ_NOTCH_LATERAL_MM, fz[0] + OZ_PAST_FZ_MM
    rim_y = min(notch[1], fz[1])
    z_lo, z_hi = fz[2] - (OZ_RIM_BELOW_OWN_MM if own else OZ_RIM_BELOW_MM), max(notch[2], fz[2]) + OZ_RIM_ABOVE_MM

    def bar(P):     # the rim and the roof behind it: above the orbit, below the anterior fossa's floor level at the rim
        return (P[:, 0] >= x0) & (P[:, 0] <= x1) & (P[:, 1] >= rim_y - OZ_ROOF_MM) & (P[:, 2] >= z_lo) & (P[:, 2] <= z_hi)
    c = np.array([(x0 + x1) / 2, rim_y - OZ_ROOF_MM / 2, (z_lo + z_hi) / 2])
    # (each piece is drawn as a region of space: its bone the piece, the region whole read by the smoothed edge, soft_edge())
    box = S.space(bar, c, np.linalg.norm([x1 - x0, OZ_ROOF_MM + 15, z_hi - z_lo]) / 2 + 5)
    orbit = box & (S.b > K.SURFACE_LEVEL)
    Z = np.array(S.bones["Zygomatic bone.r"]["verts"], float)
    back = Z[np.argmin(Z[:, 1])]
    y_front = back[1] + OZ_ARCH_FRONT_MM

    def arch(P):
        return (P[:, 0] >= OZ_ARCH_LATERAL_MM) & (P[:, 1] <= y_front) & (P[:, 1] >= OZ_ARCH_ROOT_Y) & (np.abs(P[:, 2] - back[2]) <= OZ_ARCH_HALF_MM)
    space = S.space(arch, np.array([back[0], (y_front + OZ_ARCH_ROOT_Y) / 2, back[2]]), 25.0)
    # the zygoma itself: its frontal process and its body above the lower cut (Yilmaz 2025: from the zygomatic body to the
    # inferior orbital fissure, about 1 cm below its frontal and temporal processes), lateral to the infraorbital rim
    zi = S.znames.index("Zygomatic bone.r")
    ztree = cKDTree(S.zp)

    def zygoma(P):
        return (S.zl[ztree.query(P)[1]] == zi) & (P[:, 2] >= back[2] - OZ_ZYGOMA_BELOW_MM) & (P[:, 0] >= OZ_ZYGOMA_LATERAL_MM)
    space |= S.space(zygoma, Z.mean(0), float(np.linalg.norm(np.ptp(Z, 0)) / 2 + 2))
    zyg = space & (S.b > K.SURFACE_LEVEL)
    # (each piece with the faint bone at its surface, so no skin of it is left)
    orbit, zyg = (ndimage.binary_dilation(x, iterations=2) & (S.b > 0.05) for x in (orbit, zyg))
    # the pieces as drawn in space, for the smoothed edge (v3: soft_edge()): each region whole and its drawn shell
    solid = (box | space | orbit | zyg) if PROFILE == "v3" else None
    del box, space
    cut = pt["cut"] | orbit | zyg
    clinoid = pt["clinoid"] & ~(orbit | zyg)
    ridge = pt["ridge"] & ~(orbit | zyg)
    thin_ml = left_ml = None
    if PROFILE == "v3":
        # (v3: the thin bone left beside the cut taken with it, as v1 takes it beside every cut (thin_by_cut, its
        # numbers): the orbital box leaves thin plates of the orbit's walls at the orbital apex beside the drilled ridge,
        # which the smoothed cut edge wore into a lattice of strips (the owner's choice, December 2026). The clinoid
        # process stays a piece of its own; what lies beside the drilled ridge is that piece's, so its switch puts it
        # back with the ridge.)
        cut0 = cut.copy()
        thin = thin_by_cut(S, cut0) & ~clinoid
        idx = np.argwhere(thin)
        if len(idx):
            pad = int(np.ceil(V1_THIN_REACH_MM / STEP)) + 2
            lo = np.maximum(idx.min(0) - pad, 0)
            hi = np.minimum(idx.max(0) + pad + 1, S.b.shape)
            box = tuple(slice(a, b) for a, b in zip(lo, hi))
            by_ridge = ndimage.distance_transform_edt(~ridge[box]) * STEP <= V1_THIN_REACH_MM
            ridge[box] |= thin[box] & by_ridge
        cut |= thin
        thin_ml = round(float(thin.sum()) * STEP ** 3 / 1000, 2)
        # (the check, skullbase_v3.py validate: none of the bone left beside the cut is thin by the rule, the cranial floor
        # and the clinoid process's own piece apart, as the rule leaves them)
        left = thin_by_cut(S, cut0, (S.b > K.SURFACE_LEVEL) & ~cut) & ~clinoid
        left_ml = round(float(left.sum()) * STEP ** 3 / 1000, 3)
        del cut0, thin, left
    how = (pt["how"].replace(" behind the zygomatic bone (which stays),", " behind the zygomatic bone,") + " Then the orbitozygomatic piece (the two-piece craniotomy, Yilmaz 2025): the superolateral orbital rim from "
           f"{OZ_NOTCH_LATERAL_MM:g} mm lateral to " + ("the point near the supraorbital notch" if own else "the supraorbital notch")
           + f" to {OZ_PAST_FZ_MM:g} mm lateral to the frontozygomatic suture "
           + ("(its upper end as located on this skull)" if own else "(the model's zygomatic process of the frontal bone)")
           # (on v3's right the box's floor is that upper end: OZ_RIM_BELOW_OWN_MM; the owner's wording, December 2026)
           + f", with the orbital roof {OZ_ROOF_MM:g} mm back from the rim"
           + (", both down to the level of that upper end" if own else "") + " (illustrative), "
           f"the zygoma's frontal process and its body down to {OZ_ZYGOMA_BELOW_MM:g} mm below the arch's level (Yilmaz 2025: the cut from the "
           "zygomatic body to the inferior orbital fissure about 1 cm below its frontal and temporal processes; its medial part with "
           f"the infraorbital rim, medial of x = {OZ_ZYGOMA_LATERAL_MM:g} mm, kept; illustrative), and the zygomatic arch from "
           f"{OZ_ARCH_FRONT_MM:g} mm in front of the zygomatic bone's back end back to its root in front of the articular tubercle "
           f"(y = {OZ_ARCH_ROOT_Y:g} mm here; illustrative)."
           + (f" Thin bone the cut leaves beside it (thinner than {2 * V1_THIN_MM:g} mm, within {V1_THIN_REACH_MM:g} mm of the "
              "cut, not the cranial floor) is taken with it, as a smoothed edge would wear it into strips (illustrative)."
              if PROFILE == "v3" else ""))
    return {"id": "orbitozygomatic", "name": "Orbitozygomatic craniotomy", "cut": cut, "how": how,
            "softMm": pt["softMm"], "guard": pt["guard"] & ~orbit & ~zyg, "burrHoles": pt["burrHoles"],
            "measured": {**pt["measured"], **({"thinTakenMl": thin_ml, "thinLeftMl": left_ml} if thin_ml is not None else {})},
            "measure": pt["measure"], "clinoid": clinoid, "ridge": ridge, **({"solid": solid} if solid is not None else {}),
            **{k: pt[k] for k in ("landmarks", "burrHolesPlaced", "burrHolesMovedMm", "burrHolesOrbitMm", "ridgeParts") if k in pt}}


def far_lateral(S: Skull) -> dict:
    """A right far lateral (lateral suboccipital) craniectomy: from under the transverse sinus and behind the sigmoid sinus
    down through the foramen magnum's posterior rim, opening into the foramen, the occipital condyle's posterior third
    drilled (Pai 2018: a lateral suboccipital craniectomy reaching the sigmoid sinus and taking the foramen magnum's rim,
    a C1 hemilaminectomy, the posterior 30-40 % of the condyle drilled; Bruneau 2008). The atlas is not part of this
    model. The outline follows this CT's own sinuses (traced through its lumen, sinuses.json) as the retrosigmoid's does,
    its corners rounded."""
    sin = json.loads((BUILD / "sinuses.json").read_text())
    sig = S.own(sin["sigmoid"][S.side]["path"])[::-1]     # from the junction down to the jugular bulb
    trn = S.own(sin["transverse"][S.side]["path"])        # from the junction back to the torcular
    r_s = np.array(sin["sigmoid"][S.side]["radius"])[::-1]
    r_t = np.array(sin["transverse"][S.side]["radius"])
    J = trn[0]
    fm = S.lms["Foramen magnum"]
    rim = []
    for x in np.linspace(FL_RIM_MM[1], FL_RIM_MM[0], 5):  # the rim, lateral to medial, carried into the opening
        q = foramen_rim(S, x)
        rim.append(q + SO_PAST_RIM_MM * unit(np.array([fm[0] - q[0], fm[1] - q[1], 0.0])))
    rim = np.array(rim)
    n = S.outward(np.vstack([J, rim]).mean(0))
    flat = lambda v: v - (v @ n) * n                      # noqa: E731

    def margin(path, rad, length, towards):
        """A sinus' margin on the opening's side (its centre line moved by its radius, square to it, towards the
        opening), to `length` mm along it."""
        arc = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        keep = arc <= length
        out = []
        for p_, t_, r_ in zip(path[keep], np.gradient(path[keep], axis=0), rad[keep]):
            side = flat(towards(p_)) - (flat(towards(p_)) @ unit(flat(t_))) * unit(flat(t_))
            out.append(p_ + (r_ + RS_SINUS_GAP_MM) * unit(side))
        return np.array(out)
    centre = (J + rim.mean(0)) / 2
    upper = margin(trn, r_t, FL_TRANSVERSE_MM, lambda p_: centre - p_)      # under the transverse sinus, from the junction back
    lateral = margin(sig, r_s, FL_SIGMOID_MM, lambda p_: centre - p_)       # behind the sigmoid sinus, from the junction down
    # round the outline: down the sigmoid's margin, across to the rim beside the condyle, along the rim to the midline
    # side, up to the transverse sinus' margin and back along it to the junction
    # the medial edge, from the rim up to the transverse sinus' margin, bowed outwards (a rounded window, not a straight cut)
    a_, b_ = rim[-1], upper[-1]
    mid = (a_ + b_) / 2
    away = unit(flat(mid - np.vstack([lateral, rim, upper]).mean(0)))
    chord = np.linalg.norm(flat(b_ - a_))
    bow = [a_ + t * (b_ - a_) + FL_BOW * chord * np.sin(np.pi * t) * away for t in (0.25, 0.5, 0.75)]
    inner = np.vstack([lateral[1:], rim, bow, upper[::-1][:-1]])
    for _ in range(FL_CORNER_CUTS):
        nxt = np.roll(inner, -1, axis=0)
        inner = np.c_[0.75 * inner + 0.25 * nxt, 0.25 * inner + 0.75 * nxt].reshape(-1, 3)
    outline = inner           # (seen along n: where its points lie along the line of sight does not matter)
    m = S.flap(outline, n, floor=False, deeper=SO_DEEPER_MM, smooth=True)
    # the condyle's posterior third (drilled, extradural)
    cond = S.lm("Occipital condyle")
    near = S.region(lambda P: np.ones(len(P), bool), cond, FL_CONDYLE_MM)
    P = nib.affines.apply_affine(S.a, np.argwhere(near))
    y_cut = P[:, 1].min() + FL_CONDYLE_SHARE * (P[:, 1].max() - P[:, 1].min())
    drill = S.region(lambda Q: Q[:, 1] <= y_cut, cond, FL_CONDYLE_MM)
    area = outline_area(outline, n)
    how = (f"A right lateral suboccipital craniectomy (Pai 2018: lateral suboccipital, reaching the sigmoid sinus, the foramen "
           f"magnum's rim taken), its outline following " + SINUSES_OWN_PL + ": its upper edge along the "
           f"transverse sinus' lower margin for {FL_TRANSVERSE_MM:g} mm from the junction, its lateral edge along the sigmoid sinus' "
           f"posterior margin for {FL_SIGMOID_MM:g} mm down towards the jugular bulb, and below, the foramen magnum's posterior rim taken "
           f"from x = {FL_RIM_MM[0]:g} to {FL_RIM_MM[1]:g} mm, so that the opening runs into the foramen; its medial edge bowed outwards "
           "and its corners rounded (the extents and shape illustrative); the bone removed, the condyle's part with it, covers about <<flap>> mm² seen face on. Then the posterior third of the right occipital condyle drilled "
           f"(Pai 2018: the posterior 30-40 %; here the third of the condyle's bone within {FL_CONDYLE_MM:g} mm of its fitted landmark "
           "that lies furthest back). The hemilaminectomy of C1 that goes with it is not shown: the atlas is not part of this model.")
    return {"id": "far_lateral", "name": "Far lateral craniectomy", "cut": m | drill, "how": how, "burrHoles": [], "areaMm2": round(area),
            "measure": lambda M: {"<<flap>>": f"{M.area:.0f}"},
            "flap": m, "outline": outline}       # (the craniectomy without the condyle, for the dissection module's stages)


def structure_points(names, side: str = "R", step: float = 0.4) -> dict:
    """Surface points of v3's structures (the files the viewer shows), by name: the meshes' vertices and points sampled
    on their faces, for distances."""
    import trimesh as _tm
    from glb import read_glb_full
    man = json.loads((REPO / "src" / "data" / "generated" / f"{GEN_PREFIX}-manifest.json").read_text())["structures"]
    out = {}
    for it in man:
        if it["name"] in names and not it.get("pushedFrom") and it["name"] not in out:
            nd = read_glb_full(ROOT / "data" / "build" / it["file"].replace("assets/", "")).get(side)
            if nd is None:
                continue
            m = _tm.Trimesh(nd["positions"], nd["indices"], process=False)
            # (seeded: the same points on every run, so the cut kept off them is the same cut)
            out[it["name"]] = np.vstack([nd["positions"], m.sample(max(1, int(m.area / (step * step))), seed=0)])
    return out


def kawase(S: Skull) -> dict:
    """The anterior petrosectomy (Kawase approach), right: a temporal flap flush with the middle fossa floor, two thirds of
    it in front of the external auditory canal (Flores-Justa 2021), then the petrous apex drilled within the rhomboid of
    four landmarks (Signoretti 2025: the petrous apex, where the greater petrosal nerve meets V3, the geniculate ganglion
    and the arcuate eminence) down to the inferior petrosal sinus, kept off the structures that limit it (KW_KEEP_MM)."""
    import skullbase_v3_cavernous as CAV
    gen = REPO / "src" / "data" / "generated"
    lms = {l["name"]: S.own(l["ras"]) for l in json.loads((gen / f"{GEN_PREFIX}-landmarks.json").read_text()) if l.get("side") == S.side}
    man = {it["name"]: it for it in json.loads((gen / f"{GEN_PREFIX}-manifest.json").read_text())["structures"] if not it.get("pushedFrom")}
    # the flap: on the temporal squama, its base at the middle fossa floor's level (the tegmen), centred on the external
    # auditory canal two thirds forwards (the canal's line: the tympanic membrane's, from the registered ear)
    eac_y = man["Tympanic membrane"]["centroid"][S.side][1]
    z0 = lms["Tegmen tympani"][2]
    L, H = KW_FLAP_MM
    y_back, y_front = eac_y - L * (1 - KW_FRONT_SHARE), eac_y + L * KW_FRONT_SHARE
    lat = np.array([1.0, 0.0, 0.0])
    corners = [(y_back, z0), (y_front, z0), (y_front, z0 + H), (y_back, z0 + H)]
    outline = []
    for (ya, za), (yb, zb) in zip(corners, corners[1:] + corners[:1]):
        for t in np.linspace(0, 1, 6, endpoint=False):
            outline.append(np.array([70.0, ya + t * (yb - ya), za + t * (zb - za)]))
    outline = np.array([S.surface(p_, lat) for p_ in outline])
    m = S.flap(outline, lat, floor=True, smooth=True)
    # the rhomboid: its corners on this model
    apex, gg, ae = lms["Apex of petrous part"], lms["Geniculate ganglion"], lms[OVER_SSC_NAME]
    gspn = S.own(CAV.centre_lines(ROOT / "data" / "build" / man["Greater petrosal nerve"]["file"].replace("assets/", ""))[S.side][0])
    v3 = S.own(CAV.centre_lines(ROOT / "data" / "build" / man["Mandibular nerve (V3)"]["file"].replace("assets/", ""))[S.side][0])
    d2 = np.linalg.norm(gspn[:, None, :2] - v3[None, :, :2], axis=2)
    i, _ = np.unravel_index(np.argmin(d2), d2.shape)
    meet = gspn[i]
    quad = np.array([apex, meet, gg, ae])
    # the rhomboid as seen from above, on the middle fossa floor; the bone under it drilled straight down
    c = quad.mean(0)
    up = np.array([0.0, 0.0, 1.0])
    e1, e2 = np.array([1.0, 0.0, 0.0]), np.array([0.0, 1.0, 0.0])
    poly = np.c_[(quad - c) @ e1, (quad - c) @ e2]
    top = max(float(q_[2]) for q_ in quad) + KW_ABOVE_MM
    keep_pts = {n_: S.own(p_) for n_, p_ in structure_points(set(KW_KEEP_MM) | {"Inferior petrosal sinus"}, side=S.side).items()}
    trees = {n: cKDTree(p_) for n, p_ in keep_pts.items()}

    # behind the line from the apex to the eminence lies the rest of the pyramid, up to the posterior fossa's dura: the
    # drilling goes through it (the ridge itself taken), up to KW_WALL_MM behind that line, not medial to the apex
    ra, rb = apex[:2], ae[:2]
    nrm = np.array([-(rb - ra)[1], (rb - ra)[0]])
    nrm = nrm / np.linalg.norm(nrm)
    if (meet[:2] - ra) @ nrm < 0:
        nrm = -nrm                      # (towards the rhomboid's inside)

    # the depth: the inferior petrosal sinus's height at the same place along the ridge (it runs behind the ridge, in the
    # petroclival fissure, descending from the cavernous sinus at the apex; its surface's lowest point at each step)
    ips = keep_pts["Inferior petrosal sinus"]
    it_ = ((ips[:, :2] - ra) @ (rb - ra)) / ((rb - ra) @ (rb - ra))
    behind = ((ips[:, :2] - ra) @ nrm) < 1.0
    ips_t, ips_z = [], []
    for t0 in np.arange(-0.1, 1.25, 0.05):
        sel = behind & (np.abs(it_ - t0) < 0.04)
        if sel.any():
            ips_t.append(t0)
            ips_z.append(float(ips[sel, 2].min()))
    ips_t, ips_z = np.array(ips_t), np.minimum.accumulate(np.array(ips_z))     # (never rising towards the back)
    # (only medial to the porus: the internal acoustic canal is the posterior limit, the bone behind it stays)
    t_porus = float(((lms["Internal acoustic meatus"][:2] - ra) @ (rb - ra)) / ((rb - ra) @ (rb - ra)))

    def drill_pred(P):
        q = P - c
        t_ = ((P[:, :2] - ra) @ (rb - ra)) / ((rb - ra) @ (rb - ra))
        sd_ = (P[:, :2] - ra) @ nrm
        wall = (t_ >= 0) & (t_ <= t_porus) & (sd_ < 0) & (sd_ >= -KW_WALL_MM) & (P[:, 0] >= apex[0] - KW_APEX_MEDIAL_MM)
        # (only the bone between the line and the posterior fossa: none beyond the cavity it opens into)
        iw = np.nonzero(wall)[0]
        for st in np.arange(STEP, KW_WALL_MM + STEP, STEP):
            if not len(iw):
                break
            ahead = st <= -sd_[iw]
            hit = np.zeros(len(iw), bool)
            hit[ahead] = S.cavity_at(P[iw[ahead]] + st * np.r_[nrm, 0.0])
            wall[iw[hit]] = False
            iw = iw[~hit]
        inside = (in_polygon(np.c_[q @ e1, q @ e2], poly) | wall) & (P[:, 2] <= top)
        inside &= P[:, 2] >= np.interp(t_, ips_t, ips_z)                  # down to the inferior petrosal sinus's level
        for n_, mm in KW_KEEP_MM.items():
            if n_ in trees and inside.any():
                idx = np.nonzero(inside)[0]
                inside[idx[trees[n_].query(P[idx])[0] < mm]] = False
        return inside
    radius = float(np.linalg.norm(quad - c, axis=1).max()) + 25.0
    drill = S.region(drill_pred, c, radius)
    # on v1 the cut's edge is smoothed after the margins were kept, and the smoothing took them (0.04 to 0.4 mm left of
    # 1 to 1.5: the site audit's AP-06): the bone within each margin is protected from the smoothing and from the
    # thin-bone pass (main: `protect`)
    def near_kept(P):
        near = np.zeros(len(P), bool)
        for n_, mm in KW_KEEP_MM.items():
            if n_ in trees:
                near |= trees[n_].query(P)[0] < mm
        return near
    protect = S.region(near_kept, c, radius) if PROFILE == "v1" else None
    area = outline_area(outline, lat)
    dist = lambda a_, b_: float(np.linalg.norm(a_ - b_))   # noqa: E731
    measured = {"aeToGgMm": round(dist(ae, gg), 1), "ggToMeetMm": round(dist(gg, meet), 1), "meetToApexMm": round(dist(meet, apex), 1),
                "apexToAeMm": round(dist(apex, ae), 1), "drilledMl": round(float(drill.sum()) * STEP ** 3 / 1000, 2), "flapMm2": round(area)}
    how = (f"A right temporal flap drawn {L:g} × {H:g} mm ({area:.0f} mm² seen from the side as drawn; Signoretti 2025 measured a mean 1272 mm²; "
           "the bone removed, the drilled apex with it, covers about <<side>> mm² seen from the side), its base "
           "at the middle fossa floor's level (the tegmen, as located on this " + ("model" if PROFILE == "v1" else "CT") + "), two thirds of it in front of the external auditory canal "
           "and one third behind (Flores-Justa 2021; the canal's line taken from " + EAR_OWN + "'s tympanic membrane), cut down flush "
           "with the floor. Then the petrous apex drilled within the rhomboid of four landmarks (Signoretti 2025): the petrous apex, "
           "where the greater petrosal nerve meets V3 (seen from above), the geniculate ganglion and the arcuate eminence (the bone over "
           "the superior semicircular canal, from " + EAR_OWN + "), seen from above and drilled straight down to the level of the "
           "inferior petrosal sinus, the ridge and the pyramid behind it taken through to the posterior fossa's dura (up to "
           f"{KW_WALL_MM:g} mm behind the line from the apex to the eminence, from the apex to the porus: not medial to the apex, "
           "not behind the internal acoustic canal), kept "
           + ", ".join(f"{mm:g} mm off the {n_[0].lower() + n_[1:]}" for n_, mm in KW_KEEP_MM.items())
           + f" (the margins illustrative): {measured['drilledMl']} ml (Signoretti 2025: 2.83 ± 0.28 cm³). On this model the arcuate eminence "
           f"lies {measured['aeToGgMm']} mm from the geniculate ganglion, that {measured['ggToMeetMm']} mm from the nerves' meeting, that "
           f"{measured['meetToApexMm']} mm from the petrous apex, and the apex {measured['apexToAeMm']} mm (straight) from the eminence.")
    # the rhomboid's outline on the bone (drawn on the floor as a guide)
    edge = []
    for a_, b_ in zip(quad, np.roll(quad, -1, axis=0)):
        for t in np.linspace(0, 1, 10, endpoint=False):
            p_ = a_ + t * (b_ - a_)
            edge.append(S.surface(p_, up, reach=12.0) + 0.6 * up)
    if PROFILE == "v1":       # (on v1 the drilled edge smoothed as the flaps' are: unsmoothed it shows the grid's steps)
        how += f" The cut's edge smoothed over {KW_V1_SOFT_MM:g} mm (illustrative)."
    return {"id": "kawase", "name": "Anterior petrosectomy (Kawase)", "cut": m | drill, "how": how, "burrHoles": [],
            "flap": m, "drill": drill,      # (the two apart, for the dissection module's stages)
            **({"softMm": KW_V1_SOFT_MM, "protect": protect} if PROFILE == "v1" else {}),
            "areaMm2": round(area), "measured": measured,
            "measure": lambda M: {"<<side>>": f"{M.seen(lat):.0f}", "sideMm2": round(M.seen(lat))},
            "corners": np.round(quad, 2).tolist(),
            "guide": {"name": "Kawase rhomboid", "points": np.round(np.array(edge + edge[:1]), 2).tolist()}}


def zygomatic_root(S: Skull, floor_z: float) -> dict:
    """The zygomatic arch's root on the right, found on the skull from the side (ARCH_BAR_MM and the constants with it):
    where, going back, the arch last stands free of the squama (y), and the arch's upper surface there (z)."""
    xs = np.arange(100.0, 25.0, -STEP / 2)
    zs = np.arange(floor_z - ARCH_BAND_MM[0], floor_z + ARCH_BAND_MM[1] + 0.5, 1.0)

    def bar(y: float) -> tuple[float, float]:
        """The tallest run of levels at which a free bar of bone is met from the side: its height and its top (mm)."""
        free = []
        for z in zs:
            hit = S.bone_at(np.c_[xs, np.full(len(xs), y), np.full(len(xs), z)])
            ok = False
            if hit.any():
                i0 = int(np.argmax(hit))
                if (~hit[i0:]).any():
                    j = i0 + int(np.argmax(~hit[i0:]))
                    if hit[j:].any():
                        k = j + int(np.argmax(hit[j:]))
                        ok = ARCH_THICK_MM[0] <= xs[i0] - xs[j] <= ARCH_THICK_MM[1] and xs[j] - xs[k] >= ARCH_GAP_MM
            free.append(ok)
        best, top, run = 0, float("nan"), 0
        for z, ok in zip(zs, free):
            run = run + 1 if ok else 0
            if run and run >= best:      # (of two bars as tall, the upper: the root's upper surface is what is asked)
                best, top = run, float(z)
        return float(best), top
    ys = np.arange(ARCH_Y_MM[0], ARCH_Y_MM[1] - 0.25, -0.5)
    bars = [bar(float(y)) for y in ys]
    is_arch = np.array([h >= ARCH_BAR_MM for h, _ in bars])
    i, root = 0, None
    while i < len(ys):      # the last stretch of it, coming from the front, that is long enough to be the arch
                            # (the first can be a stretch of the cheekbone's front, which is not the arch)
        if is_arch[i]:
            j = i
            while j + 1 < len(ys) and is_arch[j + 1]:
                j += 1
            if ys[i] - ys[j] >= ARCH_MIN_MM:
                tops = [t for (_, t) in bars[max(i, j - 4):j + 1]]      # (its upper surface over its last 2 mm)
                root = {"y": float(ys[j]), "topZ": round(float(np.median(tops)) + 0.5, 1), "frontY": float(ys[i])}
            i = j
        i += 1
    if root:
        return root
    raise SystemExit("subtemporal: no zygomatic arch found on the skull's right side")


def subtemporal(S: Skull) -> dict:
    """The subtemporal approach, right: a temporal flap of ST_FLAP_MM centred front to back over the zygomatic arch's root
    and taken down flush with the middle fossa floor (Nakov 2017). Nothing is drilled: the petrous apex stays (the anterior
    petrosectomy, kawase(), is the view that drills it)."""
    gen = REPO / "src" / "data" / "generated"
    lms = {l["name"]: np.array(l["ras"]) for l in json.loads((gen / f"{GEN_PREFIX}-landmarks.json").read_text()) if l.get("side") == "R"}
    z0 = float(lms["Tegmen tympani"][2])            # the middle fossa floor's level, as the Kawase flap takes it
    root = zygomatic_root(S, z0)
    L, H = ST_FLAP_MM
    y_back, y_front = root["y"] - L / 2, root["y"] + L / 2
    lat = np.array([1.0, 0.0, 0.0])
    corners = [(y_back, z0), (y_front, z0), (y_front, z0 + H), (y_back, z0 + H)]
    outline = []
    for (ya, za), (yb, zb) in zip(corners, corners[1:] + corners[:1]):
        for t in np.linspace(0, 1, 6, endpoint=False):
            outline.append(np.array([70.0, ya + t * (yb - ya), za + t * (zb - za)]))
    outline = np.array([S.surface(p_, lat, reach=60.0) for p_ in outline])
    m = S.flap(outline, lat, floor=True, smooth=True)
    # only the wall of the cranial cavity, and of the temporal, sphenoid and parietal bones: in front of the middle fossa a
    # line of sight meets the orbit's lateral wall, and outside the squama the zygoma and its arch
    idx = np.argwhere(m)
    P = nib.affines.apply_affine(S.a, idx)
    on_cavity = np.zeros(len(idx), bool)
    for t in np.arange(STEP, ST_WALL_MM + STEP, STEP):
        todo = ~on_cavity
        if not todo.any():
            break
        on_cavity[todo] = S.cavity_at(P[todo] - t * lat)
    _, j = cKDTree(S.zp).query(P)
    names = np.array([n[:-2] if n.endswith((".r", ".l")) else n for n in S.znames])[S.zl[j]]    # (a bone's name without its side)
    keep = on_cavity & np.isin(names, ST_BONES)
    m = np.zeros(S.b.shape, bool)
    m[tuple(idx[keep].T)] = True
    area = outline_area(outline, lat)
    measured = {"archRootY": root["y"], "archTopZ": root["topZ"], "floorZ": round(z0, 1), "flapMm2": round(area)}
    own = "model" if PROFILE == "v1" else "CT"
    how = (f"A right temporal flap drawn {L:g} × {H:g} mm ({area:.0f} mm² seen from the side as drawn; Nakov 2017: 5 × 5 cm, "
           "below the superior temporal line and centred above the root of the zygoma; the bone removed covers about <<side>> mm² "
           "seen from the side), centred front to back over the zygomatic arch's root as found on this skull (where, going "
           f"back, the arch last stands free of the squama: {abs(root['y']):.1f} mm {'behind' if root['y'] < 0 else 'in front of'} the "
           f"frame's origin; its upper surface there lies {abs(root['topZ'] - z0):.1f} mm {'above' if root['topZ'] > z0 else 'below'} "
           f"the level of the middle fossa floor, taken at the tegmen as located on this {own}; Nakov 2017: the floor is level with "
           "the root's upper surface), its base at that level, cut down flush with the floor. Only the wall of the cranial cavity "
           "is taken, of the temporal, sphenoid and parietal bones: the zygoma, its arch and the orbit's lateral wall stay. "
           "The petrous apex is not drilled.")
    if PROFILE == "v1":     # (main() adds thin_by_cut's bone to a v1 cut: here 0.4 ml, 0.17 ml of it the frontal bone's)
        how += (" On this model the thin bone the flap leaves beside it goes with it, as at its other flaps: a rim of the frontal "
                f"bone at the pterion among it. The cut's edge smoothed over {KW_V1_SOFT_MM:g} mm (illustrative).")
    return {"id": "subtemporal", "name": "Subtemporal craniotomy", "cut": m, "how": how, "burrHoles": [],
            **({"softMm": KW_V1_SOFT_MM} if PROFILE == "v1" else {}),
            "areaMm2": round(area), "measured": measured,
            "measure": lambda M: {"<<side>>": f"{M.seen(lat):.0f}", "sideMm2": round(M.seen(lat))},
            # where the temporal lobe is lifted from (skullbase_v3.py: temporal_lobe_shape): the floor under the flap's middle
            "root": [round(float(outline[:, 0].mean()), 2), root["y"], round(z0, 2)]}


def preview(path: str) -> int:
    """The cuts only (no meshing): each approach's removed voxels in the frame, for checking (npz)."""
    S = Skull()
    arrs = {}
    for ap in (pterional(S), lateral_supraorbital(S), interhemispheric(S), suboccipital(S), retrosigmoid(S)):
        pts = nib.affines.apply_affine(S.a, np.argwhere(ap["cut"]))
        arrs[ap["id"]] = pts
        print(ap["id"], f"{len(pts) * STEP ** 3 / 1000:.1f} ml", sorted(S.bone_names(ap["cut"])), ap.get("areaMm2", ""))
    np.savez(path, **arrs)
    return 0


MAKERS = {"pterional": pterional, "lso": lateral_supraorbital, "interhemispheric": interhemispheric,
          "suboccipital": suboccipital, "retrosigmoid": retrosigmoid, "orbitozygomatic": orbitozygomatic, "far_lateral": far_lateral,
          "kawase": kawase, "subtemporal": subtemporal}


def remeasure() -> int:
    """The cuts' descriptions and measured numbers written again without meshing anything: the makers cut again (the
    same cuts: nothing they read has changed, or `only` is run for the one whose input has), and `how`, `measured` and
    the removed bone's volume go into approach.json and, with the same words skullbase_v3.py and skullbase_v1.py use,
    into <prefix>-approaches.json and the removed bones' entries in the manifest."""
    S = Skull()
    res = json.loads((BUILD / "approach.json").read_text())
    gen = REPO / "src" / "data" / "generated"
    summary = json.loads((gen / f"{GEN_PREFIX}-approaches.json").read_text())
    mp = gen / f"{GEN_PREFIX}-manifest.json"
    man = json.loads(mp.read_text())
    items = {it["id"]: it for it in man["structures"]}
    for k, mk in MAKERS.items():
        ap = mk(S)
        r = res[k]
        M = Removed(np.array(r["removed"]["verts"], float), np.array(r["removed"]["tris"], int))
        for piece, token in (("clinoid", "<<clinoidMl>>"), ("ridge", "<<ridgeMl>>")):    # (the switches' pieces, as main() meshed them)
            if piece in r:
                ap["how"] = ap["how"].replace(token, f"{r[piece]['ml']:.1f}")
        # (the model check's measure is read off the smoothed field main() meshed, not off the cut: kept as main() wrote it,
        # like the meshes, so that validate() still finds it)
        if "halfTakenInSolidVox" in r.get("measured", {}):
            ap.setdefault("measured", {})["halfTakenInSolidVox"] = r["measured"]["halfTakenInSolidVox"]
        measured_how(ap, M)
        r["how"], r["measured"], r["removedMl"] = ap["how"], ap["measured"], M.ml
        summary[k]["how"], summary[k]["measured"], summary[k]["removedMl"] = r["how"], r["measured"], r["removedMl"]
        it = items[summary[k]["removed"]]
        it["derivation"] = f"The bone the {r['name'].lower()} removes: {r['removedMl']} ml. {r['how']}"
        print(k, r["removedMl"], "ml;", r["measured"])
    (BUILD / "approach.json").write_text(json.dumps(res))
    (gen / f"{GEN_PREFIX}-approaches.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False))
    mp.write_text(json.dumps(man, indent=1, ensure_ascii=False))
    return 0


def main(only: list[str] | None = None) -> int:
    """All the approaches, or (only) those named, the others' entries in approach.json kept as they are."""
    S = Skull()
    # (the others' entries kept as their JSON text, read one at a time: all of them held as lists, with the cuts on top,
    # ran past the desktop's 6 GB cap)
    res = approach_entries((BUILD / "approach.json").read_text()) if only and (BUILD / "approach.json").exists() else {}
    makers = MAKERS
    for ap in (makers[k](S) for k in makers if not only or k in only):
        cut, soft, guard = ap["cut"], ap.get("softMm", 0.0), ap.get("guard")
        protect = ap.get("protect")
        if PROFILE == "v1":
            cut = cut | thin_by_cut(S, cut)
            if protect is not None:
                cut &= ~protect
            ap["cut"] = cut
        # (a view with a clinoidectomy switch: its bones are cut round the clinoid process too, which is a piece of its own)
        cl = ap.get("clinoid")
        cut_all = cut | cl if cl is not None else cut
        cutb = set(S.bone_names(cut_all))
        # a whole bone whose surface lies within BAND_MM of the cut (across a suture) is remeshed with it, so the two
        # meet on one surface rather than at a seam between two meshings
        touched = cutb | S.near_bones(cut_all, cutb)
        keep = S.whole_bones(cut_all, cutb) if soft else None
        if protect is not None and keep is not None:
            keep = keep | protect      # (the smoothing takes nothing within a margin: soft())
        # (a cut whose pieces are drawn as regions of space: its smoothed edge reads each region whole, soft_edge())
        solid = ap.get("solid") if soft else None
        air = solid & (S.b <= K.SURFACE_LEVEL) if solid is not None else None
        bones = S.cut_bones(cut_all, only=touched, soft_mm=soft, guard=guard, keep=keep, air=air)
        if solid is not None:       # (the model check's measure: half-taken bone inside the regions, half_taken())
            ap["measured"]["halfTakenInSolidVox"] = half_taken(S, cut_all, S.soft(soft_edge(cut_all, air), soft, guard, keep), solid)
        del solid
        # the bone removed: where the cut takes more than half of the bone (its smoothed edge, as the cut bones have it)
        removed = (soft_surface(S, np.minimum(S.b, S.soft(soft_edge(cut, air), soft, guard, keep)), 60_000) if soft
                   else isosurface(cut.astype(np.float32), S.a, 0.5, 0.6, 60_000))
        res[ap["id"]] = {"name": ap["name"], "side": ap.get("side", "R"), "bones": bones, "cutBones": sorted(cutb),
                         "burrHoles": ap["burrHoles"],
                         "removed": {"verts": np.asarray(removed.vertices).round(3).tolist(), "tris": np.asarray(removed.faces).tolist()}}
        # what the card says of the opening: measured on the removed piece as drawn (its volume too: the cut's voxels
        # count the bone its smoothed edge leaves standing)
        M = Removed(np.asarray(removed.vertices).round(3), np.asarray(removed.faces))
        if cl is not None:      # the clinoid process: the bone the switch takes, as the cut bones leave it
            piece = (soft_surface(S, np.minimum(S.b, S.soft(cl, soft, guard, keep)), 30_000) if soft
                     else isosurface(cl.astype(np.float32), S.a, 0.5, 0.6, 30_000))
            Mc = Removed(np.asarray(piece.vertices).round(3), np.asarray(piece.faces))
            res[ap["id"]]["clinoid"] = {"verts": np.asarray(piece.vertices).round(3).tolist(), "tris": np.asarray(piece.faces).tolist(),
                                        "ml": Mc.ml}
            ap["how"] = ap["how"].replace("<<clinoidMl>>", f"{Mc.ml:.1f}")
        rg = ap.get("ridge")
        if rg is not None:      # the drilled ridge: the bone the ridge switch puts back
            piece = (soft_surface(S, np.minimum(S.b, S.soft(rg, soft, guard, keep, in_parts=ap.get("ridgeInParts", False))), 40_000) if soft
                     else isosurface(rg.astype(np.float32), S.a, 0.5, 0.6, 40_000))
            Mr = Removed(np.asarray(piece.vertices).round(3), np.asarray(piece.faces))
            res[ap["id"]]["ridge"] = {"verts": np.asarray(piece.vertices).round(3).tolist(), "tris": np.asarray(piece.faces).tolist(),
                                      "ml": Mr.ml}
            ap["how"] = ap["how"].replace("<<ridgeMl>>", f"{Mr.ml:.1f}")
        measured_how(ap, M)
        res[ap["id"]].update({"how": ap["how"], "removedMl": M.ml,
                              **{k: ap[k] for k in ("bregma", "span", "keypoint", "measured", "corners", "guide", "root", "landmarks",
                                       "burrHolesPlaced", "burrHolesMovedMm", "burrHolesOrbitMm", "ridgeParts") if k in ap}})
        print(ap["id"], ": bones", sorted(cutb), "remeshed with them", sorted(touched - cutb), "removed", res[ap["id"]]["removedMl"], "ml")
        # (each approach kept as its JSON text from here: all of them held as lists ran past the desktop's 6 GB cap; the
        # file is written as json.dumps(res) would write it)
        res[ap["id"]] = json.dumps(res[ap["id"]])
        del bones, removed, M, ap
        gc.collect()
    BUILD.mkdir(parents=True, exist_ok=True)
    (BUILD / "approach.json").write_text(approach_text(res))
    return 0


def approach_entries(text: str) -> dict:
    """approach.json's entries, each as its JSON text exactly as written (approach_text), parsed one at a time to find
    where it ends."""
    dec = json.JSONDecoder()
    out = {}
    i = text.index("{") + 1
    while True:
        while text[i] in " \t\r\n,":
            i += 1
        if text[i] == "}":
            return out
        key, i = dec.raw_decode(text, i)
        while text[i] in " \t\r\n:":
            i += 1
        start = i
        _, i = dec.raw_decode(text, i)
        out[key] = text[start:i]


def approach_text(res: dict) -> str:
    """json.dumps(res), with entries already turned into JSON text taken as they are."""
    return "{" + ", ".join(f"{json.dumps(k)}: {v if isinstance(v, str) else json.dumps(v)}" for k, v in res.items()) + "}"


if __name__ == "__main__":
    sys.exit(preview(sys.argv[2]) if sys.argv[1:2] == ["preview"] else remeasure() if sys.argv[1:2] == ["measure"]
             else main(sys.argv[2:]) if sys.argv[1:2] == ["only"] else main())
