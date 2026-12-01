"""Skull base v3: the cerebellum, brainstem and fourth ventricle fitted into this CT's posterior fossa, and the cerebellar
tonsils drawn apart (the telovelar view).

  pipeline/.venv/bin/python -I -W ignore pipeline/skullbase_pfossa.py      (after skullbase_ct.py; then skullbase_v3.py)

A CT angiogram shows neither the cerebellum nor the brainstem well enough to segment them, so they are the Z-Anatomy
model's (one adult, BodyParts3D): the cerebellum by lobule, the brainstem and the fourth ventricle, exported by
skullbase_pfossa_export.py and carried onto this CT by Skull base v2's fit of the Z-Anatomy model (skullbase_ct.py writes
them to pfossa.json). That fit follows the bones, not the brain: it leaves this patient's basilar and vertebral arteries
inside the brainstem. So the contents are fitted again, by a smooth deformation (brain_deform: an affine map, then
Gaussian radial basis functions; phi: frame -> the carried model), found by minimising together (weights in STAGES):
  the posterior fossa: the contents' hull TABLE_GAP_MM inside the CT's cavity behind the petrous bones (the suboccipital
  surface, where the cerebellum lies against the bone; a modelling choice for the meninges), at least TABLE_MIN_MM inside
  it everywhere and as far under the tentorium, and never within BONE_GAP_MM of bone; after the affine stage the hull
  is also drawn up to TABLE_GAP_MM under the tentorium (the cerebellum's tentorial surface lies against it), except in
  front, beside the pons and within TENT_BAND_X_MM of the midline (TENT_BAND_*), where the cisterns with the trigeminal
  nerve and the superior cerebellar artery lie under the free edge;
  this patient's arteries (TopBrain's labels as centre lines with their radius: basilar, vertebral, posterior cerebral
  P1-P2 and P3-P4, superior and posterior inferior cerebellar) and great cerebral vein (of Galen) outside the brainstem
  and cerebellum, and the vertebral arteries
  within VA_NEAR_MM of the medulla where they ascend on it (VA_NEAR_Z), and VA_LOW_MM lower down (to VA_LOW_Z): the
  medulla's only hold in the foramen magnum;
  this CT's cisterns (the fluid it shows within CISTERN_WALL_MM of the posterior fossa's bone, darker than CISTERN_HU)
  outside them too;
  this CT's fourth ventricle (the fluid it shows deep in the fossa, further than CISTERN_WALL_MM from bone, within
  V4_NEAR_MM of the carried model's fourth ventricle: its upper part, which is all this CT resolves) inside the model's
  fourth ventricle: without it the fit had the pons where the CT shows that fluid (the site audit's MB-07: the fitted
  ventricle held a quarter of it), and the ventricles section drew a fourth ventricle of its own;
  the tentorium over the cerebellum: this CT's own (the surface through its transverse sinuses, straight sinus and
  petrous ridges, and its free edge drawn by rule round the midbrain: skullbase_v3_tentorium.py), its points with the
  wall's;
  a penalty wherever the local volume would shrink below JAC_MIN of the overall scale, so that it never folds.
The model's meshes are carried through it (GridPhi inversion).

The telovelar shape (morph target "telovelar", a slider) draws both tonsils apart and lifts the inferior vermis, as the
approach's retraction holds them: each tonsil moved TV_MM laterally and a little up (TV_UP), the rest of its hemisphere
following with a weight that falls from 1 at the tonsil to 0 TV_REACH_MM from it; and the nodule and uvula moved
TV_VERMIS_MM up and back (TV_VERMIS_BACK: back by this share of up), off the roof of the fourth ventricle, the rest of
the cerebellum following with a weight falling to 0 TV_VERMIS_REACH_MM from them. The brainstem and the fourth ventricle
stay. Each displacement changes by at most its size over its reach per mm, so the two together by at most
TV_MM / TV_REACH_MM + TV_VERMIS_MM / TV_VERMIS_REACH_MM; below 1 they cannot fold the cerebellum. The arteries stay where
the CT shows them. A shape, not a simulation of the tissue.

The retrosigmoid shape (morph target "retrosigmoid") draws the right cerebellar hemisphere back from the petrous bone,
opening the cerebellopontine angle as gentle retraction and the release of cerebrospinal fluid let it fall away. The
corridor runs from the right internal acoustic meatus (the registered ear's, Skull base v3's landmark) out through the
retrosigmoid craniotomy just inside its keypoint, the opening's corner at the junction of the transverse and sigmoid sinuses
(skullbase_v3_approach.py), along the back of the petrous bone; a second runs from the same point to where the trigeminal nerve leaves the pons (the upper
neurovascular complex, with the superior cerebellar artery). Each point of the right hemisphere and tonsil is moved away
from each corridor, square to it and towards the hemisphere's centre, by RS_MM times a weight falling from 1 on the
corridor to 0 RS_REACH_MM from it; where both apply the two are averaged (never more than RS_MM). The displacement changes
by at most 2 RS_MM / RS_REACH_MM per mm (below 1: it cannot fold); then kept off bone and the arteries as the telovelar
shape is.

The far lateral shape (morph target "farLateral") lifts the right tonsil and biventral lobule off the lateral medullary
cistern, as the approach's retraction holds them up and towards the midline (Sriamornrattanakul 2023: the ipsilateral
hemisphere and tonsil retracted superomedially to expose the vertebral artery's intradural segment, the proximal PICA and
the lower cranial nerves; Luzzi 2022: the tonsil retracted upwards): each of their points moved FL_MM up and FL_MEDIAL of
that towards the midline, the rest of the right hemisphere following with a weight that falls from 1 at them to 0
FL_REACH_MM from them (it changes by at most its size over FL_REACH_MM per mm, below 1: it cannot fold); then kept off bone and
the arteries as the telovelar shape is. The vermis, the left side, the brainstem and the fourth ventricle stay. A second
shape (morph target "farLateralBack") draws them and the inferior semilunar lobule (the hemisphere's lower outer corner,
which the view otherwise looks past) FLB_MM straight back (posteriorly), the rest of the right hemisphere following as in
the lift: a view aid the owner asked for, not a step a source describes, and with the lift
on too it can hold the cerebellum where no retractor would (each is kept clear of bone and arteries on its own, and
together they still cannot fold it).

The fit also moves the model's brainstem away from where Skull base v2's fit left the Z-Anatomy model, from which the
cranial nerves' and the anterior inferior cerebellar artery's courses come (it widens the brainstem to fill this
patient's fossa). So that they still leave the brainstem where it is drawn, the same deformation is saved for them
(pfossa_carry.npz: its displacement on a CARRY_STEP_MM grid, in full except near bone, fading to none within
CARRY_BONE_MM of it, so at the skull base the nerves keep their way through the CT's own foramina);
skullbase_v3.py carries their courses by it before routing them.

Writes pipeline/data/build/skullbase-v3/pf_*.glb, pfossa_carry.npz and pfossa.json (the items for the manifest and the fit report).
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
from pathlib import Path

import nibabel as nib
import numpy as np
import trimesh
import scipy.sparse as sp
from scipy import ndimage
from scipy.optimize import minimize
from scipy.spatial import cKDTree
from skimage.morphology import skeletonize

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import brain_deform as BD  # noqa: E402
from glb import TRIANGLES, write_glb  # noqa: E402
from meshcheck import signed_volume  # noqa: E402
from skullbase_brain import ball, fill, sdf  # noqa: E402
import skullbase_v3_tentorium as TENT  # noqa: E402

KIND = "skullbase-v3"
BUILD = ROOT / "data" / "build" / KIND
CT_BUILD = ROOT / "data" / "build" / "skullbase-ct"
CT_PATH = ROOT / "data" / "raw" / "topbrain" / "topcow_ct_011_0000.nii.gz"
LABELS = ROOT / "data" / "raw" / "topbrain" / "topcow_ct_011.nii.gz"

GRID_LO, GRID_HI = np.array([-75.0, -120.0, -80.0]), np.array([75.0, 20.0, 45.0])   # the posterior fossa (frame mm)
TABLE_GAP_MM = 1.5         # the hull's distance inside the cavity behind the petrous bones (meninges, CSF): a modelling choice
TABLE_MIN_MM = 1.0         # ... and its least distance inside it anywhere
TENTORIAL_WALL_MM = 1.0    # the tentorium's points taken with the wall's: this far apart (as dense as the inner table's)
TENT_BAND_X_MM = 19.0      # ... but the hull is not drawn up to the sheet ("tent", STAGES) in front of the midbrain's back and
TENT_BAND_Y_MM = -38.0     # within this of the midline (|x| under this, y over that; frame mm, a choice): the cisterns there hold
#                            the trigeminal nerve (at |x| 15-17 where it crosses the ridge) and the superior cerebellar artery under
#                            the tentorium's free edge, not the cerebellum. The sheet stays a wall there ("wall", "dura" and the
#                            roof). (28, out to beyond the internal acoustic meatuses at |x| 19-20, until 30 November 2026: freed
#                            from the sheet, the left hemisphere's anterosuperior part fell up to 9.8 mm, and the space it left,
#                            11 mm deep under the sheet, is tissue on the CT: median 46-51 HU)
BONE_GAP_MM = 1.0          # never within this of bone
SUBOCCIPITAL_BEHIND_MM = 20.0   # "behind the petrous bones": this far behind the internal acoustic meatuses
CAVITY_SEAL_MM = 5         # the bone dilated this much to close the foramina when the cavity is found
FM_SHUT_MM = 6.0           # ... and shut below this far above the foramen magnum's centre
FM_RIM_MM = 2              # (below that plane the cavity's edge counts as inner table only within this of bone: the rim;
#                            Fossa.__init__ says why. The floor fix: kept, the owner's decision of 30 November 2026, evening)
VESSEL_MARGIN_MM = 0.3
VESSEL_CODES = {1: "Basilar artery", 2: "P1-P2 R", 3: "P1-P2 L", 23: "Vertebral artery R", 24: "Vertebral artery L",
                25: "Superior cerebellar artery R", 26: "Superior cerebellar artery L",
                29: "Posterior inferior cerebellar artery R", 30: "Posterior inferior cerebellar artery L",
                21: "P3-P4 R", 22: "P3-P4 L", 35: "Great cerebral vein (of Galen)"}
#                            (P3-P4 and the vein of Galen from 30 November 2026: they run in the ambient and quadrigeminal
#                            cisterns over the cerebellum and the tectum, and the refitted hemisphere held 40 % of P3-P4)
CLEAR_SIGMA_MM = 2.5       # the clearance: each push spread over the parts around it with a Gaussian this wide ...
VESSEL_SIGMA_MM = 1.0      # ... an artery's push this wide
VESSEL_SLACK_MM = 0.6      # an artery cleared by this much more than its margin: half the vertices' spacing
CONTAIN_MAX_MM = 3.0       # a part's surface pushed in past a centre line inside it by at most this
CLEAR_ROUNDS = 12          # ... in this many rounds
DRAWN_VESSELS = ["Basilar artery", "Vertebral artery", "Superior cerebellar artery", "Posterior inferior cerebellar artery",
                 "Posterior cerebral artery (P1–P2)", "Posterior cerebral artery (P3–P4)", "Great cerebral vein (of Galen)"]
DENT_MARGIN_MM = 0.6       # then a groove in the back of the medulla where an artery's drawn surface (v2's meshes of the
DENT_SIGMA_MM = 1.5        # labels) still lies in it: its surface moved forward by the artery's depth plus this, falling off
DENT_ROUNDS = 40           # as a Gaussian this wide, in up to this many rounds (the best kept) ...
DENT_STEP_MM = 0.6         # ... each moving it at most this (dent)
CISTERN_HU = 27.0          # this CT's cerebrospinal fluid: below this once smoothed (ventricles_build.CSF_HU: the fluid reads
                           # about 5-20 HU, the brain about 44)
CISTERN_SMOOTH_MM = 1.0    # (the CT smoothed this much first)
CISTERN_WALL_MM = 8.0      # the cisterns: fluid within this of the posterior fossa's bone (the cerebellopontine angles, the
                           # prepontine cistern, the cisterna magna); the fourth ventricle, deep in the model, is not among them
CISTERN_MIN_MM3 = 30       # a patch of fluid smaller than this is taken for noise
CISTERN_MARGIN_MM = 0.3    # the model keeps this far out of a point of fluid
V4_NEAR_MM = 8.0           # this CT's fourth ventricle: its fluid within this of the carried model's fourth ventricle ...
V4_MIN_MM3 = 100           # ... in patches of at least this size (the ventricle's own body; smaller ones are noise)
V4_MARGIN_MM = 0.3         # the model's fourth ventricle holds each point of that fluid by this much
VA_NEAR_MM = 1.5          # this CT's vertebral arteries (TopBrain's labels) on the medulla: where they ascend on its front and
VA_NEAR_Z = (-33.0, -16.0)  # sides from the foramen magnum to the basilar artery (frame z), each centre-line point held within
#                            its radius and this of the hindbrain's surface ("near", STAGES; not in the affine stage; a choice:
#                            the cistern between them is thin, and the fits before November 29 left them 0.8 to 1 mm off the
#                            medulla here). The fit has no other hold on the medulla's place in the foramen magnum (the cavity is
#                            shut above it, and its hull is the same with the medulla anywhere inside it): refitted round the
#                            tentorium's free edge, its lower end swung 11 mm back, off both arteries, behind the foramen's middle
#                            (this hold: the owner's decision of 29 November 2026)
VA_LOW_Z = -45.0           # ... and below VA_NEAR_Z, down to this (the foramen magnum, where they pierce the dura and turn up
VA_LOW_MM = 3.0            # beside it), within their radius and this (30 November 2026, a choice: with the tentorium's second
#                            round the medulla's lower end swung back again, 10 to 13 mm at z -56 to -40, the arteries 6 to 9.5 mm
#                            off it from z -48 to -39; the round before left them 1.7 to 2.6 mm off there, main 1 to 6 mm)
VA_LOW_X_MM = 15.0         # ... and there only where they run inside the foramen magnum: within this of its centre from side to
#                            side (x; the "Foramen magnum" landmark's). The right artery runs up beside the medulla 10 to 12 mm
#                            out; the left one reaches it only at z -40 (12 mm out) and below that runs outside the dura round
#                            the atlas, 20 to 28 mm out. Held to the hindbrain there too (30 November 2026, the first version of
#                            this hold), its 13 to 16 mm drew the lower medulla 1.6 mm to the left (10 mm with nothing else
#                            changed) and turned the tonsils to the right, onto the foramen's posterolateral rim. (Kept at
#                            this: the owner's decision of 30 November 2026, evening.)
JAC_MIN = 0.45
JAC_WEIGHT = 20.0
HULL_CLOSE_MM = 3
STAGES = [  # (control grid spacing = Gaussian width in mm, or 'affine'; ridge; term weights)
    # ("csf": the model out of this CT's cisterns, as "out" keeps it out of the arteries.)
    # ("tent": the hull TABLE_GAP_MM under the tentorium, from both sides, as "table" is for the inner table. Not in the
    # affine stage: there it sent the whole model 10 mm from where the bones' fit had carried it; the affine stage has
    # the tentorium as a wall only, and the stages after it draw the cerebellum's tentorial surface up to it)
    # ("v4": this CT's fourth-ventricle fluid inside the model's fourth ventricle. Not in the affine stage: there it moved
    # the whole model to seat one small cavity (the midbrain 6 mm, the culmen 7 mm; the nerves' courses carried with it
    # folded); the stages after it open the ventricle where it lies)
    ("affine", 0, dict(table=1.0, wall=1.0, bone=0.5, out=1.0, dura=0.2, tent=0.0, csf=0.5, v4=0.0, near=0.0)),
    (14.0, 1e-4, dict(table=1.0, wall=1.0, bone=1.0, out=2.0, dura=0.5, tent=1.0, csf=1.0, v4=1.0, near=1.0)),
    (9.0, 1e-4, dict(table=1.0, wall=2.0, bone=2.0, out=4.0, dura=0.5, tent=1.0, csf=2.0, v4=2.0, near=2.0)),
    (6.0, 3e-4, dict(table=1.0, wall=2.0, bone=2.0, out=4.0, dura=0.5, tent=1.0, csf=2.0, v4=2.0, near=2.0)),
    (4.0, 1e-3, dict(table=1.0, wall=2.0, bone=2.0, out=8.0, dura=0.5, tent=1.0, csf=2.0, v4=2.0, near=2.0)),
]
TV_MM = 6.0                # illustrative: how far each tonsil is drawn aside
TV_UP = 0.4                # ... laterally, and up by this share of it
TV_REACH_MM = 15.0         # the rest of the hemisphere follows, none this far from the tonsil
TV_VERMIS_MM = 5.0         # illustrative: how far the nodule and uvula are lifted
TV_VERMIS_BACK = 1.0       # ... up, and back by this share of it (away from the fourth ventricle's roof)
TV_VERMIS_REACH_MM = 15.0  # the rest of the cerebellum follows, none this far from them
INFERIOR_VERMIS = ["Nodule of vermis", "Uvula of vermis"]
assert TV_MM / TV_REACH_MM + TV_VERMIS_MM / TV_VERMIS_REACH_MM < 1, "the telovelar shape could fold the cerebellum"
RS_MM = 12.0               # illustrative: how far the right hemisphere is drawn back at the internal acoustic meatus
RS_REACH_MM = 40.0         # ... none this far from it
assert 2 * RS_MM / RS_REACH_MM < 1, "the retrosigmoid shape could fold the cerebellum"
FL_PARTS = ["Tonsil of cerebellum", "Biventral lobule"]   # lifted in the far lateral shape (the right ones)
FL_MM = 8.0                # illustrative: how far they are lifted ...
FL_MEDIAL = 0.5            # ... and moved towards the midline this share as far (superomedially)
FL_REACH_MM = 20.0         # the rest of the right hemisphere follows, none this far from them
assert FL_MM * np.hypot(1, FL_MEDIAL) / FL_REACH_MM < 1, "the far lateral shape could fold the cerebellum"
FLB_PARTS = FL_PARTS + ["Inferior semilunar lobule"]   # drawn back in its second shape (the right ones): with the
                           # inferior semilunar lobule, the hemisphere's lower outer corner the view looks past (the owner)
FLB_MM = 8.0               # illustrative: how far the far lateral view's second shape draws them straight back ...
FLB_SMOOTH = 20            # ... each point's move cut short where it would reach bone or the tentorium, the cut spread
                           # over the surface by this many rounds of neighbour minima-of-means (never past the cut)
assert (FL_MM * np.hypot(1, FL_MEDIAL) + FLB_MM) / FL_REACH_MM < 1, "the two far lateral shapes together could fold the cerebellum"
GEN = ROOT.parent / "src" / "data" / "generated"
CARRY_STEP_MM = 2.0        # the deformation saved for the nerves' courses on this grid, in full ...
CARRY_BONE_MM = 6.0        # ... except within this of bone, where it fades to none
CARRY_RESIDUAL_MM = 0.5    # a grid point whose inversion misses by more than this takes its neighbour's move
CARRY_MAX_RATIO = 2.0      # ... nor one that would move more than this times the model's own largest move

STEM = ["Midbrain", "Pons", "Medulla oblongata", "Fourth ventricle", "Superior cerebellar peduncle"]
HEMISPHERE = ["Anterior quadrangular lobule", "Posterior quadrangular lobule", "Superior semilunar lobule", "Inferior semilunar lobule",
              "Gracile lobule", "Biventral lobule", "Flocculus", "Peduncle of flocculus", "Wing of central lobule"]
VERMIS = ["Lingula of cerebellum", "Central lobule", "Culmen", "Declive", "Folium of vermis", "Tuber of vermis", "Pyramis of vermis",
          "Uvula of vermis", "Nodule of vermis"]
PIECES = [  # (id, name, Z-Anatomy parts, token, category, moves in the surgical shapes)
    ("pf_cerebellar_hemisphere", "Cerebellar hemisphere", HEMISPHERE, "sbBrain", "hindbrain", True),
    ("pf_tonsil", "Tonsil of cerebellum", ["Tonsil of cerebellum"], "sbTonsil", "hindbrain", True),
    ("pf_vermis", "Vermis", VERMIS, "sbBrain", "hindbrain", True),
    ("pf_superior_cerebellar_peduncle", "Superior cerebellar peduncle", ["Superior cerebellar peduncle"], "sbBrainstem", "hindbrain", False),
    ("pf_midbrain", "Midbrain", ["Midbrain"], "sbBrainstem", "hindbrain", False),
    ("pf_pons", "Pons", ["Pons"], "sbBrainstem", "hindbrain", False),
    ("pf_medulla", "Medulla oblongata", ["Medulla oblongata"], "sbBrainstem", "hindbrain", False),
    ("pf_fourth_ventricle", "Fourth ventricle", ["Fourth ventricle"], "sbCsf", "ventricle", False),
]


def side_of(name: str, verts: np.ndarray) -> np.ndarray:
    """'R'/'L' per vertex: a paired part's own side (Z-Anatomy .r/.l), a midline part's by x."""
    if name.endswith(".r"):
        return np.full(len(verts), "R")
    if name.endswith(".l"):
        return np.full(len(verts), "L")
    return np.where(verts[:, 0] >= 0, "R", "L")


# ---------------------------------------------------------------- the patient's posterior fossa
class Fossa:
    """The CT's posterior fossa on a 1 mm grid of the frame: the cavity below this CT's tentorium and above the foramen
    magnum, its wall (the inner table, and the bone just outside it), and TopBrain's arteries there as centre lines."""

    def __init__(self, ex2: dict):
        c = np.load(CT_BUILD / "bone.npz")
        f = np.load(CT_BUILD / "frame.npz")
        R, fossa = f["R"], f["fossa"]
        b, a = c["b"].astype(np.float32) > 0.4, c["a"]
        st = 1.0
        ax = [np.arange(GRID_LO[k], GRID_HI[k] + 1e-6, st) for k in range(3)]
        G = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
        q = nib.affines.apply_affine(np.linalg.inv(a), G @ R.T + fossa).T
        B = ndimage.map_coordinates(b.astype(np.float32), q, order=1, mode="constant").reshape(tuple(len(x) for x in ax)) > 0.5
        del G, q
        lm = {l["name"]: np.array(l["ras"], float) for l in ex2["landmarks"]}
        self.fm = lm["Foramen magnum"]
        iam_y = np.mean([l["ras"][1] for l in ex2["landmarks"] if l["name"] == "Internal acoustic meatus"] or [-20.0])
        Bd = ndimage.binary_dilation(B, ball(CAVITY_SEAL_MM))
        # shut a little above the foramen magnum's centre: its plane tilts (the front of its rim is higher), and below it
        # the cavity would run out to the neck
        Bd[:, :, : int(round((self.fm[2] + FM_SHUT_MM - GRID_LO[2]) / st))] = True
        Bd[[0, -1]] = True
        Bd[:, [0, -1]] = True
        Bd[:, :, -1] = True
        lab, _ = ndimage.label(~Bd)
        seed = np.rint((np.array([0.0, -10.0, 35.0]) - GRID_LO) / st).astype(int)     # in the cerebrum: the cavity is one space
        cav = lab == lab[tuple(seed)]
        cav = ndimage.binary_fill_holes(ndimage.binary_dilation(cav, ball(CAVITY_SEAL_MM)) & ~B)
        self.cavity = BD.Field(-sdf(cav, st), GRID_LO, st, -30.0)       # positive inside
        self.bone = BD.Field(sdf(B, st), GRID_LO, st, 30.0)              # positive outside bone
        edge = cav & ~ndimage.binary_erosion(cav)
        # (not the plane the cavity is shut with: below it the cavity's edge is that plane's opening rounded off by the
        # seal's radius, across the foramen magnum, where the medulla passes; only its voxels next to bone are inner table.
        # Until 30 November 2026 they were taken with the rest: 380 of the 8000 "wall" points and 70 of the "table" points
        # lay across the foramen at z -45 to -44, so the hull was pushed off the opening it has to pass through and drawn to
        # lie 1.5 mm over its back part: the medulla's place there was the balance of the two, and it swung 10 to 13 mm
        # back, the tonsils with it, whenever something changed elsewhere in the fossa)
        made = np.zeros_like(edge)
        made[:, :, : int(round((self.fm[2] + FM_SHUT_MM - GRID_LO[2]) / st)) + 1] = True
        edge &= ~(made & ~ndimage.binary_dilation(B, ball(FM_RIM_MM)))
        shell = ndimage.binary_dilation(cav, ball(2)) & ~cav & B
        # the tentorium: this CT's own (skullbase_v3_tentorium.py: through the traced transverse sinuses, the straight
        # sinus and the petrous ridges). To the cerebellum it is a wall as the bone is: everything over its sheet, and
        # the inside of the sinuses in it (roof). The brainstem passes through the incisura and has the bone alone.
        self.tent = TENT.Tentorium(ex2)
        self.roof = BD.Field(sdf(B | self.tent.walls(GRID_LO, B.shape, st, "below"), st), GRID_LO, st, 30.0)   # positive outside

        def infratentorial(P):
            return self.tent.below(P, 1.0) & (P[:, 2] > self.fm[2]) & (P[:, 1] < -5)
        rng = np.random.default_rng(0)
        T = GRID_LO + np.argwhere(edge) * st
        T = T[infratentorial(T)]
        S = GRID_LO + np.argwhere(shell) * st
        S = S[infratentorial(S)]
        behind = T[:, 1] < iam_y - SUBOCCIPITAL_BEHIND_MM
        self.table = T[behind][rng.choice(behind.sum(), min(8000, behind.sum()), replace=False)]
        # the walls the hull keeps TABLE_MIN_MM inside of: the inner table, and the tentorium over the cerebellum (the
        # sheet's points in the cavity, as dense as the table's); the same points serve the "tent" term (STAGES)
        over = self.tent.sheet_points(TENTORIAL_WALL_MM)
        over = over[self.cavity(over, grad=False) > 0]
        wall = np.vstack([T, over])
        self.wall = wall[rng.choice(len(wall), min(8000, len(wall)), replace=False)]
        pull = over[~((np.abs(over[:, 0]) < TENT_BAND_X_MM) & (over[:, 1] > TENT_BAND_Y_MM))]
        self.under = pull[rng.choice(len(pull), min(4000, len(pull)), replace=False)]    # (the "tent" term's points)
        self.shell = S[rng.choice(len(S), min(8000, len(S)), replace=False)]
        sheet = self.tent.sheet_points(2.0)
        self.dura = sheet[rng.choice(len(sheet), min(2000, len(sheet)), replace=False)]
        # this CT's cisterns: the fluid it shows against the posterior fossa's bone (dark bands along the petrous
        # bones, the clivus and the occipital squama). The fit had no evidence of where the brainstem's and the
        # cerebellum's surfaces lie except the bone and the arteries, and put the pons 3 to 4 mm from the internal
        # acoustic meatus, in the cerebellopontine angle's cistern
        img = nib.load(CT_PATH)
        vox = float(np.sqrt((img.affine[:3, :3] ** 2).sum(0)).mean())
        ct = ndimage.gaussian_filter(np.asanyarray(img.dataobj).astype(np.float32), CISTERN_SMOOTH_MM / vox)
        G = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
        hu = ndimage.map_coordinates(ct, nib.affines.apply_affine(np.linalg.inv(img.affine), G @ R.T + fossa).T, order=1, cval=-1000.0).reshape(B.shape)
        del ct, G
        fluid = cav & (hu < CISTERN_HU) & (hu > -200) & (ndimage.distance_transform_edt(~B) * st <= CISTERN_WALL_MM)
        idx = np.argwhere(fluid)
        keep = infratentorial(GRID_LO + idx * st)
        fluid[tuple(idx[~keep].T)] = False
        lab, n = ndimage.label(fluid)
        if n:
            size = ndimage.sum(fluid, lab, np.arange(1, n + 1))
            fluid &= np.isin(lab, 1 + np.nonzero(size * st ** 3 >= CISTERN_MIN_MM3)[0])
        C = GRID_LO + np.argwhere(fluid) * st
        self.cistern_ml = float(fluid.sum() * st ** 3 / 1000)
        self.cistern = C[rng.choice(len(C), min(6000, len(C)), replace=False)]
        # this CT's fourth ventricle: the fluid it shows deep in the fossa (not against the bone: those are the cisterns),
        # near where v2's fit carried the model's fourth ventricle. Its upper part is all this CT resolves
        v4m = np.array(json.loads((CT_BUILD / "pfossa.json").read_text())["meshes"]["Fourth ventricle"]["verts"], float)
        near = np.ones(B.shape, bool)
        near[tuple(np.clip(np.rint((v4m - GRID_LO) / st).astype(int), 0, np.array(B.shape) - 1).T)] = False
        deep = cav & (hu < CISTERN_HU) & (hu > -200) & (ndimage.distance_transform_edt(~B) * st > CISTERN_WALL_MM) \
            & (ndimage.distance_transform_edt(near) * st <= V4_NEAR_MM)
        idx = np.argwhere(deep)
        keep = infratentorial(GRID_LO + idx * st)
        deep[tuple(idx[~keep].T)] = False
        lab, n = ndimage.label(deep)
        if n:
            size = ndimage.sum(deep, lab, np.arange(1, n + 1))
            deep &= np.isin(lab, 1 + np.nonzero(size * st ** 3 >= V4_MIN_MM3)[0])
        self.v4 = GRID_LO + np.argwhere(deep) * st
        self.v4_ml = float(deep.sum() * st ** 3 / 1000)
        if not len(self.v4):
            raise SystemExit("the CT shows no fluid near the model's fourth ventricle")
        # TopBrain's arteries around the brainstem and cerebellum, as centre lines with radius
        img = nib.load(LABELS)
        L = np.asarray(img.dataobj)
        vox = float(np.sqrt((img.affine[:3, :3] ** 2).sum(0)).mean())
        self.lines = {}
        for code in VESSEL_CODES:
            m = L == code
            if not m.any():
                continue
            sl = ndimage.find_objects(m.astype(np.uint8))[0]
            sl = tuple(slice(max(s_.start - 2, 0), s_.stop + 2) for s_ in sl)
            sub = m[sl]
            sk = skeletonize(sub)
            r = ndimage.distance_transform_edt(sub)[sk] * vox
            P = (nib.affines.apply_affine(img.affine, np.argwhere(sk) + np.array([s_.start for s_ in sl])) - fossa) @ R
            self.lines[code] = np.c_[P, r]
        # the vessel surfaces the model draws (v2's), for the clearance
        vs = [(np.array(m["verts"], float), np.array(m["tris"], int)) for n, m in ex2["meshes"].items() if n.split(".")[0] in DRAWN_VESSELS]
        self.vessel_pts = np.vstack([v for v, _ in vs])
        self.vessel_nrm = np.vstack([trimesh.Trimesh(v, t, process=False).vertex_normals for v, t in vs])
        self.vessel_tree = cKDTree(self.vessel_pts)

    def vessel_sdf(self, P: np.ndarray):
        """Signed distance off the nearest drawn vessel surface (along its normal), and that normal."""
        d, j = self.vessel_tree.query(P)
        s = ((P - self.vessel_pts[j]) * self.vessel_nrm[j]).sum(1)
        return np.where(d < 3.0, s, d), self.vessel_nrm[j]


# ---------------------------------------------------------------- the model carried by v2's fit
class Model:
    """The Z-Anatomy posterior fossa as v2's fit placed it (pfossa.json), and its distance fields."""

    def __init__(self):
        pf = json.loads((CT_BUILD / "pfossa.json").read_text())
        # each part wound outward: Z-Anatomy's mirrored halves come inside out (by their signed volume; some parts are
        # not quite closed, but each encloses a clear volume)
        self.meshes = {}
        for n, m in pf["meshes"].items():
            v, t = np.array(m["verts"], float), np.array(m["tris"], int)
            self.meshes[n] = (v, t[:, ::-1].copy() if signed_volume(v, t) < 0 else t)
        self.texts = pf["texts"]
        allv = np.vstack([v for v, _ in self.meshes.values()])
        self.lo = allv.min(0) - 12
        st = 0.5
        shape = tuple(np.ceil((allv.max(0) + 12 - self.lo) / st).astype(int) + 1)
        solid = np.zeros(shape, bool)
        for v, t in self.meshes.values():
            solid |= fill(v, t, self.lo, shape, st)
        self.solid = BD.Field(sdf(solid, st), self.lo, st, 30.0)
        vent = np.zeros(shape, bool)
        for n, (v, t) in self.meshes.items():
            if n.startswith("Fourth ventricle"):
                vent |= fill(v, t, self.lo, shape, st)
        self.vent = BD.Field(sdf(vent, st), self.lo, st, 30.0)       # the fourth ventricle alone: negative inside
        r = int(round(HULL_CLOSE_MM / st))
        pad = r + 2
        hull = ndimage.binary_fill_holes(ndimage.binary_closing(np.pad(solid, pad), ball(r))[pad:-pad, pad:-pad, pad:-pad])
        self.hull = BD.Field(sdf(hull, st), self.lo, st, 30.0)
        self.solid_ml = float(solid.sum() * st ** 3 / 1000)


def fit(md: Model, fs: Fossa, cache: Path) -> tuple:
    if cache.exists():
        z = np.load(cache)
        rbfs = [BD.RBF(z["lo"], z["hi"], h, h) for h in z["specs"]]
        return z["A"], z["b"], rbfs, [z[f"W{i}"] for i in range(len(rbfs))], json.loads(str(z["report"]))
    OUT = np.vstack(list(fs.lines.values()))
    r_out = np.maximum(OUT[:, 3], fs.vessel_tree.query(OUT[:, :3])[0])     # the drawn surface's radius there
    if not all(c in fs.lines for c in (23, 24)):
        raise RuntimeError("the vertebral arteries' labels (TopBrain 23, 24) are missing: VA_NEAR has nothing to hold")
    VA = np.vstack([fs.lines[c] for c in (23, 24)])      # (VESSEL_CODES: the vertebral arteries)
    VA = VA[(VA[:, 2] >= VA_LOW_Z) & (VA[:, 2] <= VA_NEAR_Z[1])]
    VA = VA[(VA[:, 2] >= VA_NEAR_Z[0]) | (np.abs(VA[:, 0] - fs.fm[0]) <= VA_LOW_X_MM)]     # (lower down, only inside the foramen)
    if not len(VA) or not (VA[:, 2] >= VA_NEAR_Z[0]).any():
        raise RuntimeError(f"no vertebral artery centre-line point within VA_NEAR_Z {VA_NEAR_Z}")
    va_tol = np.where(VA[:, 2] >= VA_NEAR_Z[0], VA_NEAR_MM, VA_LOW_MM)     # (lower down, in the foramen magnum, VA_LOW_MM)
    groups = {"table": fs.table, "wall": fs.wall, "shell": fs.shell, "out": OUT[:, :3], "dura": fs.dura, "tent": fs.under, "csf": fs.cistern,
              "v4": fs.v4, "near": VA[:, :3]}
    wts = dict(STAGES[-1][2])

    def energy(Q):
        E, G, rep = 0.0, {}, {}

        def add(key, e, g):
            nonlocal E
            E += e
            G[key] = G.get(key, 0) + g
        s, gs = md.hull(Q["table"])
        e, de = BD.huber(s - TABLE_GAP_MM, 3.0)
        n = len(s)
        add("table", wts["table"] * e.mean(), wts["table"] * (de / n)[:, None] * gs)
        rep["tableMedianMm"] = float(np.median(np.abs(s - TABLE_GAP_MM)))
        s, gs = md.hull(Q["wall"])
        v = np.maximum(0, TABLE_MIN_MM - s)
        add("wall", wts["wall"] * (v ** 2).mean(), wts["wall"] * (-2 * v / len(s))[:, None] * gs)
        rep["wallWithinMinShare"] = float((s < TABLE_MIN_MM).mean())
        s, gs = md.hull(Q["shell"])
        v = np.maximum(0, BONE_GAP_MM - s)
        add("shell", wts["bone"] * (v ** 2).mean(), wts["bone"] * (-2 * v / len(s))[:, None] * gs)
        rep["boneInsideHullShare"] = float((s < 0).mean())
        s, gs = md.solid(Q["out"])
        v = np.maximum(0, r_out + VESSEL_MARGIN_MM - s)
        add("out", wts["out"] * (v ** 2).mean(), wts["out"] * (-2 * v / len(s))[:, None] * gs)
        rep["vesselInsideShare"] = float((s < 0).mean())
        s, gs = md.solid(Q["dura"])
        v = np.maximum(0, 0.5 - s)
        add("dura", wts["dura"] * (v ** 2).mean(), wts["dura"] * (-2 * v / len(s))[:, None] * gs)
        rep["tentoriumInsideShare"] = float((s < 0).mean())
        s, gs = md.hull(Q["tent"])
        e, de = BD.huber(s - TABLE_GAP_MM, 3.0)
        add("tent", wts["tent"] * e.mean(), wts["tent"] * (de / len(s))[:, None] * gs)
        rep["tentoriumMedianMm"] = float(np.median(np.abs(s - TABLE_GAP_MM)))
        s, gs = md.solid(Q["csf"])
        v = np.maximum(0, CISTERN_MARGIN_MM - s)
        add("csf", wts["csf"] * (v ** 2).mean(), wts["csf"] * (-2 * v / len(s))[:, None] * gs)
        rep["cisternInsideShare"] = float((s < 0).mean())
        s, gs = md.vent(Q["v4"])
        v = np.maximum(0, s + V4_MARGIN_MM)
        add("v4", wts["v4"] * (v ** 2).mean(), wts["v4"] * (2 * v / len(s))[:, None] * gs)
        rep["ventricleFluidOutsideShare"] = float((s > 0).mean())
        rep["ventricleFluidOutsideMaxMm"] = float(max(s.max(), 0.0))
        s, gs = md.solid(Q["near"])
        v = np.maximum(0, s - VA[:, 3] - va_tol)
        add("near", wts["near"] * (v ** 2).mean(), wts["near"] * (2 * v / len(s))[:, None] * gs)
        rep["vertebralOffMedullaMaxMm"] = float(max((s - VA[:, 3]).max(), 0.0))
        return E, G, rep

    _, _, rep0 = energy(groups)
    allP = np.vstack(list(groups.values()))
    lo, hi = allP.min(0) - 5, allP.max(0) + 5
    A, b = np.eye(3), np.zeros(3)
    rbfs, W = [], []
    t0 = time.time()
    JP_all = np.vstack([fs.wall, fs.table])
    for h, lam, w in STAGES:
        wts.update(w)
        base = {k: BD.phi(A, b, rbfs, W, P) for k, P in groups.items()}
        if h == "affine":
            def f(x):
                A_, b_ = x[:9].reshape(3, 3), x[9:]
                E, G, _ = energy({k: P @ A_.T + b_ for k, P in groups.items()})
                E += 10.0 * ((A_ - np.eye(3)) ** 2).sum()      # near the carried model's size and orientation
                g = np.r_[(sum(G[k].T @ groups[k] for k in groups) + 20.0 * (A_ - np.eye(3))).ravel(), sum(G[k].sum(0) for k in groups)]
                return E, g
            res = minimize(f, np.r_[A.ravel(), b], jac=True, method="L-BFGS-B", options={"maxiter": 300})
            A, b = res.x[:9].reshape(3, 3), res.x[9:]
            print("  affine", np.linalg.svd(A)[1].round(3), b.round(2), round(time.time() - t0), "s", flush=True)
            continue
        r = BD.RBF(lo, hi, h, h)
        Bs = {k: r.B(P) for k, P in groups.items()}
        ax = [np.arange(JP_all[:, k].min(), JP_all[:, k].max(), h / 2) for k in range(3)]
        JP = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
        JP = JP[fs.cavity(JP, grad=False) > 0]
        J0 = BD.jacobian(A, b, rbfs, W, JP)
        Bd = r.Bgrad(JP)
        det_ref = np.linalg.det(A)
        K = len(r.C)

        def f(x):
            w_ = x.reshape(K, 3)
            E, G, _ = energy({k: base[k] + Bs[k] @ w_ for k in groups})
            g = sum(Bs[k].T @ G[k] for k in groups)
            J = J0.copy()
            for d in range(3):
                J[:, :, d] += Bd[d] @ w_
            det = np.linalg.det(J) / det_ref
            v = np.maximum(0, JAC_MIN - det)
            E += JAC_WEIGHT * (v ** 2).sum()
            dJ = (JAC_WEIGHT * -2 * v / det_ref)[:, None, None] * BD.cofactor(J)
            for d in range(3):
                g += Bd[d].T @ dJ[:, :, d]
            return E + lam * (w_ ** 2).sum(), (g + 2 * lam * w_).ravel()
        res = minimize(f, np.zeros(K * 3), jac=True, method="L-BFGS-B", options={"maxiter": 500})
        rbfs.append(r)
        W.append(res.x.reshape(K, 3))
        print(f"  rbf {h:g} mm: {res.nit} iterations", round(time.time() - t0), "s", flush=True)
    wts.update(STAGES[-1][2])
    _, _, rep = energy({k: BD.phi(A, b, rbfs, W, P) for k, P in groups.items()})
    ax = [np.arange(JP_all[:, k].min(), JP_all[:, k].max(), 2.0) for k in range(3)]
    JP = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
    JP = JP[fs.cavity(JP, grad=False) > 0]
    det = np.linalg.det(BD.jacobian(A, b, rbfs, W, JP)) / np.linalg.det(A)
    rep = {**rep, "before": {k: round(v, 3) for k, v in rep0.items()}, "affineScale": [round(float(x), 3) for x in np.linalg.svd(A)[1]],
           "minRelativeVolume": float(det.min())}
    rep = {k: (round(v, 3) if isinstance(v, float) else v) for k, v in rep.items()}
    np.savez(cache, A=A, b=b, lo=lo, hi=hi, specs=np.array([r.h for r in rbfs]), report=json.dumps(rep), **{f"W{i}": w for i, w in enumerate(W)})
    return A, b, rbfs, W, rep


def clear(parts: dict, fs: Fossa) -> dict:
    """What the fit leaves inside an artery or within BONE_GAP_MM of bone pushed out. An artery is its centre line with
    the radius of the surface the model draws for it there, plus VESSEL_MARGIN_MM and VESSEL_SLACK_MM (half the spacing
    of the vertices: a thin artery can pass between them). Each push is spread over the parts around it of the same group
    (the brainstem with the fourth ventricle; the cerebellum) with a normalised Gaussian, so that an isolated push keeps
    its size: a bone push widely (CLEAR_SIGMA_MM: the parts move together), an artery's narrowly (VESSEL_SIGMA_MM: a dent
    where it lies, so the banks of a sulcus it runs in part instead of their pushes cancelling). Where the centre line runs
    inside a closed part, that part's surface around it is pushed in past it (along its inward normals). CLEAR_ROUNDS
    rounds."""
    names = list(parts)
    X = np.vstack([parts[n][0] for n in names])
    cut = np.cumsum([0] + [len(parts[n][0]) for n in names])
    group = np.concatenate([np.full(len(parts[n][0]), n.split(".")[0] in STEM) for n in names])
    OUT = np.vstack(list(fs.lines.values()))
    r_drawn = np.maximum(OUT[:, 3], fs.vessel_tree.query(OUT[:, :3])[0])      # the drawn surface's radius there
    reach = r_drawn + VESSEL_MARGIN_MM + VESSEL_SLACK_MM
    tree = cKDTree(OUT[:, :3])
    closed = [trimesh.Trimesh(parts[n][0], parts[n][1], process=False).is_watertight for n in names]

    def contained(X):
        """Pushes for centre lines inside a closed part: its surface around them, in past them (at most CONTAIN_MAX_MM)."""
        Dv = np.zeros_like(X)
        for k, n in enumerate(names):
            if not closed[k]:
                continue
            Xk, T = X[cut[k]:cut[k + 1]], parts[n][1]
            lo_, hi_ = Xk.min(0) - 1, Xk.max(0) + 1
            near = np.nonzero(np.all((OUT[:, :3] > lo_) & (OUT[:, :3] < hi_), 1))[0]
            if not len(near):
                continue
            shape = tuple(np.ceil((hi_ - lo_) / 0.5).astype(int) + 1)
            vol = fill(Xk, T, lo_, shape, 0.5)
            ijk = np.clip(np.rint((OUT[near, :3] - lo_) / 0.5).astype(int), 0, np.array(shape) - 1)
            inside = near[vol[tuple(ijk.T)]]
            if not len(inside):
                continue
            m = trimesh.Trimesh(Xk, T, process=False)
            nrm = m.vertex_normals * (1 if m.volume > 0 else -1)
            tk = cKDTree(Xk)
            depth = tk.query(OUT[inside, :3])[0]
            for q, dq in zip(inside, depth):
                for jj in tk.query_ball_point(OUT[q, :3], dq + reach[q]):
                    p_ = -min(dq + reach[q] + 0.1, CONTAIN_MAX_MM) * nrm[jj]
                    if (p_ ** 2).sum() > (Dv[cut[k] + jj] ** 2).sum():
                        Dv[cut[k] + jj] = p_
        return Dv

    def pushes(X):
        d, j = tree.query(X)
        need_v = reach[j] - d
        Dv = np.where((need_v > 0)[:, None], (need_v + 0.1)[:, None] * (X - OUT[j, :3]) / np.maximum(d, 1e-6)[:, None], 0.0)
        sb, gb = fs.bone(X)
        sr, gr = fs.roof(X)        # (the cerebellum: the tentorium and its sinuses are walls to it as the bone is)
        sb, gb = np.where(group, sb, sr), np.where(group[:, None], gb, gr)
        need_b = BONE_GAP_MM - sb
        gbn = gb / np.maximum(np.linalg.norm(gb, axis=1, keepdims=True), 1e-9)
        Db = np.where((need_b > 0)[:, None], (need_b + 0.1)[:, None] * gbn, 0.0)
        return Dv, Db, int((need_v > 0).sum()), int((sb < 0).sum())

    def spread(X, D, sigma):
        out = np.zeros_like(X)
        for g in (True, False):
            idx = np.nonzero(group == g)[0]
            src = idx[np.abs(D[idx]).sum(1) > 0]
            if not len(src):
                continue
            nb = cKDTree(X[src]).query_ball_point(X[idx], 3 * sigma)
            rows = np.repeat(np.arange(len(idx)), [len(n) for n in nb])
            cols = np.concatenate([np.asarray(n, int) for n in nb])
            w = np.exp(-((X[idx][rows] - X[src][cols]) ** 2).sum(1) / (2 * sigma ** 2))
            num = np.zeros((len(idx), 3))
            np.add.at(num, rows, w[:, None] * D[src][cols])
            out[idx] = num / np.maximum(np.bincount(rows, w, len(idx)), 1.0)[:, None]
        return out
    Dc = contained(X)
    n_contained = int((np.abs(Dc).sum(1) > 0).sum())
    step = spread(X, Dc, VESSEL_SIGMA_MM)
    X = X + step
    moved = np.linalg.norm(step, axis=1)
    Dv, Db, nv0, nb0 = pushes(X)
    nv, nb_ = nv0, nb0
    for _ in range(CLEAR_ROUNDS):
        if not (nv or (np.abs(Db).sum(1) > 0).any()):
            break
        step = spread(X, Dv, VESSEL_SIGMA_MM) + spread(X, Db, CLEAR_SIGMA_MM)
        X = X + step
        moved += np.linalg.norm(step, axis=1)
        Dv, Db, nv, nb_ = pushes(X)
    for k, n in enumerate(names):
        parts[n] = (X[cut[k]:cut[k + 1]], parts[n][1], parts[n][2])
    return {"containedPushed": n_contained, "inVesselBefore": nv0, "inBoneBefore": nb0, "inVesselAfter": nv, "inBoneAfter": nb_,
            "maxMovedMm": round(float(moved.max()), 2)}


def dent(parts: dict, fs: Fossa) -> dict:
    """A groove in the back of the medulla where an artery's drawn surface (v2's meshes) lies in it (the PICA's loops
    on the dorsal medulla; the centre lines' clearance leaves a flattened artery dipping in): the medulla's triangles
    halved first (a coarse face can span a thin artery), then each artery point inside it (each part rasterised on its
    own at 0.25 mm) moves the backward-facing vertices around it forward (into the brainstem) by its depth plus
    DENT_MARGIN_MM, falling off as a Gaussian of their distance (DENT_SIGMA_MM; the largest such move kept per vertex);
    repeated up to DENT_ROUNDS times while it helps."""
    names = [n for n in parts if n.split(".")[0] == "Medulla oblongata"]
    for n in names:
        v, f = trimesh.remesh.subdivide(parts[n][0], parts[n][1])
        parts[n] = (v, f, side_of(n, v))
    cut = np.cumsum([0] + [len(parts[n][0]) for n in names])
    X = np.vstack([parts[n][0] for n in names])
    T = np.vstack([parts[n][1] + cut[i] for i, n in enumerate(names)])
    Q, st = fs.vessel_pts, 0.25

    def depth_of(X):
        lo = X.min(0) - 2
        shape = tuple(np.ceil((X.max(0) + 2 - lo) / st).astype(int) + 1)
        solid = np.zeros(shape, bool)
        for i, n in enumerate(names):
            solid |= fill(X[cut[i]:cut[i + 1]], parts[n][1], lo, shape, st)
        dep = ndimage.distance_transform_edt(solid) * st
        ijk = np.rint((Q - lo) / st).astype(int)
        ok = (ijk >= 0).all(1) & (ijk < np.array(shape)).all(1)
        dq = np.zeros(len(Q))
        dq[ok] = dep[tuple(ijk[ok].T)]
        return dq
    dq = depth_of(X)
    before = best_n = int((dq > 0).sum())
    best = X.copy()
    fwd = np.array([0.0, 1.0, 0.0])
    for _ in range(DENT_ROUNDS):
        ins = np.nonzero(dq > 0)[0]
        if not len(ins):
            break
        nrm = np.vstack([trimesh.Trimesh(X[cut[i]:cut[i + 1]], parts[n][1], process=False).vertex_normals for i, n in enumerate(names)])
        back = nrm @ fwd < -0.2                                   # the backward-facing surface
        need = np.zeros(len(X))
        tq = cKDTree(Q[ins])
        for j, near in enumerate(tq.query_ball_point(X, 3 * DENT_SIGMA_MM)):
            if not near or not back[j]:
                continue
            d = np.linalg.norm(Q[ins][near] - X[j], axis=1)
            need[j] = float(((dq[ins][near] + DENT_MARGIN_MM) * np.exp(-d ** 2 / (2 * DENT_SIGMA_MM ** 2))).max())
        X = X + np.minimum(need, DENT_STEP_MM)[:, None] * fwd
        dq = depth_of(X)
        if int((dq > 0).sum()) < best_n:
            best_n, best = int((dq > 0).sum()), X.copy()
    X = best
    for i, n in enumerate(names):
        parts[n] = (X[cut[i]:cut[i + 1]], parts[n][1], parts[n][2])
    _ = T
    return {"arteryPointsInsideBefore": before, "arteryPointsInsideAfter": best_n}


def telovelar(parts: dict, fs: Fossa) -> dict:
    """Each part's displacement for the telovelar shape: the tonsils TV_MM laterally (and TV_UP of that up), the
    cerebellar hemisphere following with a weight falling to 0 TV_REACH_MM from its tonsil; the nodule and uvula
    TV_VERMIS_MM up and back, the cerebellum following with a weight falling to 0 TV_VERMIS_REACH_MM from them; the
    brainstem and fourth ventricle still. The few points it would carry within BONE_GAP_MM of bone, or into an artery the
    model draws, are moved back off it."""
    tons = {s: np.vstack([v[side == s] for n, (v, _, side) in parts.items() if n.startswith("Tonsil of cerebellum")]) for s in "RL"}
    trees = {s: cKDTree(tons[s]) for s in "RL"}
    inferior = cKDTree(np.vstack([parts[n][0] for n in INFERIOR_VERMIS]))
    lift = np.array([0.0, -TV_VERMIS_BACK, 1.0]) / np.hypot(1.0, TV_VERMIS_BACK)
    out = {}
    for n, (v, _, side) in parts.items():
        D = np.zeros_like(v)
        if n.startswith("Tonsil of cerebellum") or any(n.startswith(h) for h in HEMISPHERE):
            for s, sgn in (("R", 1.0), ("L", -1.0)):
                m = side == s
                if not m.any():
                    continue
                d = trees[s].query(v[m])[0]
                w = np.clip(1 - d / TV_REACH_MM, 0, 1)
                dirn = np.array([sgn, 0.0, TV_UP]) / np.hypot(1.0, TV_UP)
                D[m] = TV_MM * w[:, None] * dirn
        if n.startswith("Tonsil of cerebellum") or any(n.startswith(h) for h in HEMISPHERE + VERMIS):
            w = np.clip(1 - inferior.query(v)[0] / TV_VERMIS_REACH_MM, 0, 1)
            D += TV_VERMIS_MM * w[:, None] * lift
        moved = np.abs(D).sum(1) > 0
        if moved.any():
            sb, gb = fs.roof(v[moved] + D[moved])     # (cerebellar parts only: the bone and the tentorium)
            near = sb < BONE_GAP_MM
            gbn = gb / np.maximum(np.linalg.norm(gb, axis=1, keepdims=True), 1e-9)
            D[np.nonzero(moved)[0][near]] += (BONE_GAP_MM + 0.1 - sb[near])[:, None] * gbn[near]
            sv, nv = fs.vessel_sdf(v[moved] + D[moved])
            hit = sv < VESSEL_MARGIN_MM
            D[np.nonzero(moved)[0][hit]] += (VESSEL_MARGIN_MM + 0.1 - sv[hit])[:, None] * nv[hit]
        out[n] = D
    return out


def unit(v) -> np.ndarray:
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def meatus_r() -> np.ndarray:
    """The right internal acoustic meatus (the registered ear's porus: Skull base v3's landmark, sbv3-landmarks.json)."""
    return np.array(next(lm["ras"] for lm in json.loads((GEN / "sbv3-landmarks.json").read_text())
                         if lm["name"] == "Internal acoustic meatus" and lm.get("side") == "R"), float)


RS_INTO_OPENING = 0.15     # the corridor ends this share of the way from the keypoint to the opening's centre
def corridor() -> tuple[np.ndarray, np.ndarray]:
    """The retrosigmoid corridor: from the right internal acoustic meatus out through the craniotomy, just inside it from
    its keypoint (the opening's front upper corner, at the sinuses' junction: approach.json)."""
    ap = json.loads((BUILD / "approach.json").read_text())["retrosigmoid"]
    key, c = np.array(ap["keypoint"], float), np.array(ap["removed"]["verts"], float).mean(0)
    return meatus_r(), key + RS_INTO_OPENING * (c - key)


def to_corridor(P: np.ndarray, a: np.ndarray, b: np.ndarray) -> np.ndarray:
    t = np.clip(((P - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * (b - a)), axis=1)


def trigeminal_root(ex2: dict, gp, parts: dict, side: str = "R") -> np.ndarray:
    """Where the trigeminal nerve leaves the pons: its fitted course (Skull base v2's, carried by this fit), followed
    from the pons outwards, at the end of its first stretch within 2 mm of the fitted pons (skullbase_v3_base.py starts
    the nerve there). (Not the last point of the whole course that near: on its way forwards the course can pass the
    front of the pons again, and the root then started there, 9 mm forwards and 4 mm from the midline.)"""
    V, _ = gp.invert(np.array(ex2["lines"][f"Trigeminal nerve (V).{side.lower()}"]["runs"][0], float)[:, :3])
    pons = np.vstack([parts[n][0] for n in parts if n.startswith("Pons")])
    c = pons.mean(0)
    if np.linalg.norm(V[0] - c) > np.linalg.norm(V[-1] - c):
        V = V[::-1]
    d = cKDTree(pons).query(V)[0]
    near = d <= 2.0
    if not near.any():
        return V[int(np.argmin(d))]
    j = int(np.argmax(near))
    while j + 1 < len(V) and near[j + 1]:
        j += 1
    return V[j]


def corridors(root: np.ndarray) -> list:
    """The retrosigmoid view's corridors: from the meatus, and from the trigeminal root, out to the opening."""
    iam, end = corridor()
    return [(iam, end), (root, end)]


def retrosigmoid(parts: dict, fs: Fossa, root: np.ndarray) -> dict:
    """Each part's displacement for the retrosigmoid shape: the right hemisphere and tonsil drawn away from each corridor
    (corridors()), square to it towards the hemisphere's centre, RS_MM times a weight falling to 0 RS_REACH_MM from it,
    the two averaged where both apply; then kept off bone and the arteries (as telovelar)."""
    cs = corridors(root)
    right = [n for n in parts if n.startswith("Tonsil of cerebellum") or any(n.startswith(h) for h in HEMISPHERE)]
    centre = np.vstack([parts[n][0][parts[n][2] == "R"] for n in right]).mean(0)
    dirs = []
    for a, b in cs:
        ax = unit(b - a)
        c_ = centre - a
        dirs.append(unit(c_ - (c_ @ ax) * ax))
    out = {}
    for n, (v, _, side) in parts.items():
        D = np.zeros_like(v)
        if n in right:
            m = side == "R"
            ws = [np.clip(1 - to_corridor(v[m], a, b) / RS_REACH_MM, 0, 1) for a, b in cs]
            num = sum(w[:, None] * d_ for w, d_ in zip(ws, dirs))
            D[m] = RS_MM * num / np.maximum(1.0, sum(ws))[:, None]
            moved = np.abs(D).sum(1) > 0
            if moved.any():
                sb, gb = fs.roof(v[moved] + D[moved])     # (the right hemisphere: the bone and the tentorium)
                near = sb < BONE_GAP_MM
                gbn = gb / np.maximum(np.linalg.norm(gb, axis=1, keepdims=True), 1e-9)
                D[np.nonzero(moved)[0][near]] += (BONE_GAP_MM + 0.1 - sb[near])[:, None] * gbn[near]
                sv, nv = fs.vessel_sdf(v[moved] + D[moved])
                hit = sv < VESSEL_MARGIN_MM
                D[np.nonzero(moved)[0][hit]] += (VESSEL_MARGIN_MM + 0.1 - sv[hit])[:, None] * nv[hit]
        out[n] = D
    return out


def far_lateral(parts: dict, fs) -> dict:
    """Each part's displacement for the far lateral shape: the right tonsil and biventral lobule (FL_PARTS) lifted FL_MM
    up and FL_MEDIAL of that towards the midline, the rest of the right hemisphere following with a weight falling to 0
    FL_REACH_MM from them; the vermis, the left side, the brainstem and the fourth ventricle still. The few points it
    would carry within BONE_GAP_MM of bone, or into an artery the model draws, are moved back off it (as telovelar)."""
    def lifted(n: str) -> bool:
        return any(n == p or n.startswith(p + ".") for p in FL_PARTS)
    tree = cKDTree(np.vstack([v[side == "R"] for n, (v, _, side) in parts.items() if lifted(n)]))
    dirn = np.array([-FL_MEDIAL, 0.0, 1.0])   # (x: the patient's right; z: up): FL_MM up, FL_MEDIAL of that inwards
    out = {}
    for n, (v, _, side) in parts.items():
        D = np.zeros_like(v)
        if n.startswith("Tonsil of cerebellum") or any(n.startswith(h) for h in HEMISPHERE):
            m = side == "R"
            if m.any():
                w = np.clip(1 - tree.query(v[m])[0] / FL_REACH_MM, 0, 1)
                D[m] = FL_MM * w[:, None] * dirn
            moved = np.abs(D).sum(1) > 0
            # (further passes where one left a point in bone: 8 from 1 December 2026, round 2c, the owner's choice (3 before):
            # a right-hemisphere vertex between two bone faces about 1 mm apart bounced between them, still in bone after 3
            # to 5 passes and 0.57 mm clear after 8)
            for _ in range(8 if moved.any() else 0):
                sb, gb = fs.roof(v[moved] + D[moved])     # (the bone and the tentorium)
                near = sb < BONE_GAP_MM
                gbn = gb / np.maximum(np.linalg.norm(gb, axis=1, keepdims=True), 1e-9)
                D[np.nonzero(moved)[0][near]] += (BONE_GAP_MM + 0.1 - sb[near])[:, None] * gbn[near]
                sv, nv = fs.vessel_sdf(v[moved] + D[moved])
                hit = sv < VESSEL_MARGIN_MM
                D[np.nonzero(moved)[0][hit]] += (VESSEL_MARGIN_MM + 0.1 - sv[hit])[:, None] * nv[hit]
                if not (near.any() or hit.any()):
                    break
        out[n] = D
    return out


def far_lateral_back(parts: dict, fs) -> dict:
    """Each part's displacement for the far lateral view's second shape: the right tonsil, biventral lobule and inferior
    semilunar lobule (FLB_PARTS) drawn FLB_MM straight back, the rest of the right hemisphere following as in the lift.
    Straight back the hemisphere meets the occipital bone, too deep for the other shapes' push off it: each point's move
    is cut short instead, to the share of it (found by bisection) that keeps the point BONE_GAP_MM off bone and the
    tentorium, and the cut spread over the part's surface (FLB_SMOOTH rounds, each point taking the lesser of its own
    share and its neighbours' mean) so that neighbours move alike; then kept off the arteries as the other shapes are."""
    def drawn(n: str) -> bool:
        return any(n == p or n.startswith(p + ".") for p in FLB_PARTS)
    tree = cKDTree(np.vstack([v[side == "R"] for n, (v, _, side) in parts.items() if drawn(n)]))
    dirn = np.array([0.0, -1.0, 0.0])
    out = {}
    for n, (v, tri, side) in parts.items():
        D = np.zeros_like(v)
        if n.startswith("Tonsil of cerebellum") or any(n.startswith(h) for h in HEMISPHERE):
            m = side == "R"
            if m.any():
                w = np.clip(1 - tree.query(v[m])[0] / FL_REACH_MM, 0, 1)
                D[m] = FLB_MM * w[:, None] * dirn
            moved = np.nonzero(np.abs(D).sum(1) > 0)[0]
            if len(moved):
                share = np.ones(len(v))
                clear = lambda t: fs.roof(v[moved] + t[:, None] * D[moved], grad=False) >= BONE_GAP_MM   # noqa: E731
                bad = ~clear(np.ones(len(moved)))
                lo, hi = np.zeros(len(moved)), np.ones(len(moved))
                for _ in range(12):
                    mid = (lo + hi) / 2
                    ok = clear(mid)
                    lo = np.where(ok, mid, lo)
                    hi = np.where(ok, hi, mid)
                share[moved] = np.where(bad, lo, 1.0)
                A = BD.adjacency(np.asarray(tri, int), len(v))
                deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
                cut = share.copy()
                for _ in range(FLB_SMOOTH):
                    share = np.minimum(cut, (A @ share + share) / (deg + 1))
                D *= share[:, None]
                mv = np.abs(D).sum(1) > 0
                if mv.any():
                    sv, nv = fs.vessel_sdf(v[mv] + D[mv])
                    hit = sv < VESSEL_MARGIN_MM
                    D[np.nonzero(mv)[0][hit]] += (VESSEL_MARGIN_MM + 0.1 - sv[hit])[:, None] * nv[hit]
        out[n] = D
    return out


def far_lateral_back_report(parts: dict, moves: dict, fs) -> dict:
    """How far the second far lateral shape moves the right hemisphere, whether it stays clear, how far back the front
    of the right tonsil goes, and how far the drawn-back parts are from the medulla (and this CT's right vertebral
    artery, where the fossa has it) at rest and drawn back."""
    mv = np.vstack([moves[n] for n in parts])
    Xm = np.vstack([parts[n][0] + moves[n] for n in parts])
    moved = np.linalg.norm(mv, axis=1) > 0.1
    tons = [n for n in parts if n.startswith("Tonsil of cerebellum") and (parts[n][2] == "R").any()]
    front = lambda f: round(float(max(f(n)[parts[n][2] == "R", 1].max() for n in tons)), 1)   # noqa: E731
    lift = [n for n in parts if any(n == p or n.startswith(p + ".") for p in FL_PARTS) and (parts[n][2] == "R").any()]
    medulla = cKDTree(np.vstack([parts[n][0] for n in parts if n.startswith("Medulla oblongata")]))
    def to_medulla(f):
        return round(float(medulla.query(np.vstack([f(n)[parts[n][2] == "R"] for n in lift]))[0].min()), 1)
    out = {"maxMovedMm": round(float(np.linalg.norm(mv, axis=1).max()), 2), "moved": int(moved.sum()),
           "inBoneAfter": int((fs.bone(Xm[moved], grad=False) < 0).sum()),
           "inVesselAfter": int((fs.vessel_sdf(Xm[moved])[0] < 0).sum()),
           "tonsilFrontYMm": {"rest": front(lambda n: parts[n][0]), "back": front(lambda n: parts[n][0] + moves[n])},
           "medullaGapMm": {"rest": to_medulla(lambda n: parts[n][0]), "back": to_medulla(lambda n: parts[n][0] + moves[n])}}
    va = getattr(fs, "lines", {}).get(23)
    if va is not None:
        tree = cKDTree(va[:, :3])
        def gap(f):
            P = np.vstack([f(n)[parts[n][2] == "R"] for n in lift])
            d, j = tree.query(P)
            return round(float((d - va[j, 3]).min()), 1)
        out["vertebralGapMm"] = {"rest": gap(lambda n: parts[n][0]), "back": gap(lambda n: parts[n][0] + moves[n])}
    return out


def far_lateral_report(parts: dict, moves: dict, fs) -> dict:
    """How far the far lateral shape moves the right hemisphere, whether it stays clear, how far the right tonsil's
    lowest point rises, and (where the fossa has this CT's arteries) how far the lifted parts are from the right
    vertebral artery's surface at rest and lifted."""
    mv = np.vstack([moves[n] for n in parts])
    Xm = np.vstack([parts[n][0] + moves[n] for n in parts])
    moved = np.linalg.norm(mv, axis=1) > 0.1
    tons = [n for n in parts if n.startswith("Tonsil of cerebellum") and (parts[n][2] == "R").any()]
    low = lambda f: round(float(min(f(n)[parts[n][2] == "R", 2].min() for n in tons)), 1)   # noqa: E731
    out = {"maxMovedMm": round(float(np.linalg.norm(mv, axis=1).max()), 2), "moved": int(moved.sum()),
           "inBoneAfter": int((fs.bone(Xm[moved], grad=False) < 0).sum()),
           "inVesselAfter": int((fs.vessel_sdf(Xm[moved])[0] < 0).sum()),
           "tonsilLowestZMm": {"rest": low(lambda n: parts[n][0]), "lifted": low(lambda n: parts[n][0] + moves[n])}}
    va = getattr(fs, "lines", {}).get(23)       # (TopBrain's right vertebral artery: centre line and radius)
    if va is not None:
        tree = cKDTree(va[:, :3])
        lift = [n for n in parts if any(n == p or n.startswith(p + ".") for p in FL_PARTS) and (parts[n][2] == "R").any()]
        def gap(f):
            P = np.vstack([f(n)[parts[n][2] == "R"] for n in lift])
            d, j = tree.query(P)
            return round(float((d - va[j, 3]).min()), 1)
        out["vertebralGapMm"] = {"rest": gap(lambda n: parts[n][0]), "lifted": gap(lambda n: parts[n][0] + moves[n])}
    return out


def inside_ventricle(parts: dict):
    """Whether points lie inside the fourth ventricle's surface (by the normal at its nearest vertex, within 4 mm)."""
    X, t, _ = parts["Fourth ventricle"]
    m = trimesh.Trimesh(X, t, process=True)
    if m.volume < 0:
        m.invert()
    tree, vn = cKDTree(m.vertices), m.vertex_normals

    def f(P):
        d, j = tree.query(P)
        return (d < 4.0) & (((P - m.vertices[j]) * vn[j]).sum(1) < 0)
    return f


def params_hash() -> str:
    keys = {k: v for k, v in globals().items() if k.isupper() and isinstance(v, (int, float, str, list, dict, tuple)) and not k.startswith(("TV_", "RS_", "DENT_", "FL_", "FLB_"))}
    keys["inputs"] = [hashlib.sha1(p.read_bytes()).hexdigest() for p in (CT_BUILD / "bone.npz", CT_BUILD / "pfossa.json")]
    keys["tentorium"] = TENT.Tentorium().content_hash()
    return hashlib.sha1(json.dumps(keys, sort_keys=True, default=str).encode()).hexdigest()[:16]


def normals(v, t):
    return trimesh.Trimesh(v, t, process=False).vertex_normals.copy()


def save_carry(md, gp, allv: np.ndarray, fs: Fossa) -> dict:
    """The fit's deformation, for the courses that come from Skull base v2's fit of the Z-Anatomy model (in its space):
    on a CARRY_STEP_MM grid, in full except within CARRY_BONE_MM of the CT's bone, where it fades to none. Saved as
    pfossa_carry.npz (lo, step, field: the weighted displacement)."""
    lo, hi = allv.min(0) - 15, allv.max(0) + 15
    ax = [np.arange(lo[k], hi[k] + 1e-6, CARRY_STEP_MM) for k in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
    d = np.clip(fs.bone(G, grad=False), 0, None)
    w = np.clip(d / CARRY_BONE_MM, 0, 1)
    D = np.zeros_like(G)
    near = w > 0
    X, res = gp.invert(G[near])
    # where the deformation could not be inverted (points the inversion carries out of the fit's grid, or to a fold of
    # the deformation far from the hindbrain: a move of more than CARRY_MAX_RATIO times the largest move of the model's
    # own surface), the nearest inverted point's move is taken
    Xv, _ = gp.invert(allv)
    bound = CARRY_MAX_RATIO * float(np.linalg.norm(Xv - allv, axis=1).max())
    lost = (res > CARRY_RESIDUAL_MM) | (np.linalg.norm(X - G[near], axis=1) > bound)
    if lost.any() and not lost.all():      # (such a point moves as the nearest point that was inverted does)
        Gn = G[near]
        j = cKDTree(Gn[~lost]).query(Gn[lost])[1]
        X[lost] = Gn[lost] + (X[~lost][j] - Gn[~lost][j])
    D[near] = (X - G[near]) * w[near, None]
    np.savez(BUILD / "pfossa_carry.npz", lo=lo, step=CARRY_STEP_MM, field=D.reshape(*[len(a) for a in ax], 3).astype(np.float32))
    mag = np.linalg.norm(X - G[near], axis=1)
    out = {"medianMm": round(float(np.median(mag)), 2), "maxMm": round(float(mag.max()), 2), "notInverted": int(lost.sum()),
           "boundMm": round(bound, 1)}
    if lost.any():
        out["notInvertedNearestMm"] = round(float(cKDTree(allv).query(G[near][lost])[0].min()), 1)
    return out


def retro_report(parts: dict, moves: dict, fs: Fossa, root: np.ndarray) -> dict:
    """How far the retrosigmoid shape moves the hemisphere, whether it stays clear, and how far the cerebellum is from the
    internal acoustic meatus at rest and drawn back."""
    (iam, key), (_, _) = corridors(root)
    mv = np.vstack([moves[n] for n in parts])
    Xm = np.vstack([parts[n][0] + moves[n] for n in parts])
    moved = np.linalg.norm(mv, axis=1) > 0.1
    cereb = [n for n in parts if not any(n.startswith(m) for m in STEM)]
    gap = lambda f: round(float(min(np.linalg.norm(f(n), axis=1).min() for n in cereb)), 2)   # noqa: E731
    return {"maxMovedMm": round(float(np.linalg.norm(mv, axis=1).max()), 2), "moved": int(moved.sum()),
            "inBoneAfter": int((fs.bone(Xm[moved], grad=False) < 0).sum()),
            "inVesselAfter": int((fs.vessel_sdf(Xm[moved])[0] < 0).sum()),
            "meatusToCerebellumMm": {"rest": gap(lambda n: parts[n][0] - iam), "moved": gap(lambda n: parts[n][0] + moves[n] - iam)},
            # the cerebellum's points within 4 mm of the corridor (the meatus to where it meets the bone: four fifths of the way)
            "inCorridor": {k: int(sum(sum((to_corridor(parts[n][0] + (moves[n] if k == "moved" else 0), a, a + 0.8 * (b - a)) < 4).sum()
                                          for a, b in corridors(root)) for n in cereb)) for k in ("rest", "moved")},
            "trigeminalRoot": root.round(1).tolist()}


def main() -> int:
    t0 = time.time()
    BUILD.mkdir(parents=True, exist_ok=True)
    ex2 = json.loads((CT_BUILD / "export.json").read_text())
    md, fs = Model(), Fossa(ex2)
    print("model and fossa", round(time.time() - t0), "s; model", round(md.solid_ml), "ml", flush=True)
    A, b, rbfs, W, rep = fit(md, fs, BUILD / f"pfossa_fit_{params_hash()}.npz")
    print("fit", rep, round(time.time() - t0), "s", flush=True)
    allv = np.vstack([v for v, _ in md.meshes.values()])
    gp = BD.GridPhi(A, b, rbfs, W, allv.min(0) - 20, allv.max(0) + 20, step=1.0)
    parts, residual = {}, 0.0
    for n, (v, t) in md.meshes.items():
        X, res = gp.invert(v)
        residual = max(residual, float(res.max()))
        parts[n] = (X, t, side_of(n, v))
    rc = clear(parts, fs)
    rc["dent"] = dent(parts, fs)
    print("cleared", rc, flush=True)
    moves = telovelar(parts, fs)
    root = trigeminal_root(ex2, gp, parts)
    rs_moves = retrosigmoid(parts, fs, root)
    fl_moves = far_lateral(parts, fs)
    flb_moves = far_lateral_back(parts, fs)
    carry_rep = save_carry(md, gp, allv, fs)
    print("carry", carry_rep, flush=True)
    # GLBs: each piece as L and R nodes
    items = []
    for pid, name, members, tok, cat, moving in PIECES:
        nodes, cent = [], {}
        for s in ("L", "R"):
            Vs, Ts, Ds, off = [], [], [], 0
            for n, (X, t, side) in parts.items():
                if not any(n == m or n.startswith(m + ".") for m in members):
                    continue
                fsel = (side[t] == s).sum(1) >= 2
                if not fsel.any():
                    continue
                used, inv = np.unique(t[fsel], return_inverse=True)
                Vs.append(X[used])
                Ds.append(np.c_[moves[n][used], rs_moves[n][used], fl_moves[n][used], flb_moves[n][used]])
                Ts.append(inv.reshape(-1, 3) + off)
                off += len(used)
            if not Vs:
                continue
            v, tt, DD = np.vstack(Vs), np.vstack(Ts), np.vstack(Ds)
            D, DR, DF, DB = DD[:, :3], DD[:, 3:6], DD[:, 6:9], DD[:, 9:]
            node = {"name": s, "positions": v, "normals": normals(v, tt), "indices": tt, "mode": TRIANGLES}
            if moving:
                node["targets"] = [{"name": "telovelar", "positions": D, "normals": normals(v + D, tt) - node["normals"]},
                                   {"name": "retrosigmoid", "positions": DR, "normals": normals(v + DR, tt) - node["normals"]},
                                   {"name": "farLateral", "positions": DF, "normals": normals(v + DF, tt) - node["normals"]},
                                   {"name": "farLateralBack", "positions": DB, "normals": normals(v + DB, tt) - node["normals"]}]
            nodes.append(node)
            cent[s] = v.mean(0).round(2).tolist()
        write_glb(BUILD / f"{pid}.glb", nodes, {"id": pid})
        items.append({"id": pid, "name": name, "token": tok, "category": cat, "morph": moving, "centroid": cent,
                      "parts": members})
    # the telovelar shape: how far it moves the tonsils, whether it stays in the cavity and clear of the brainstem
    mv = np.vstack([moves[n] for n in parts])
    Xm = np.vstack([parts[n][0] + moves[n] for n in parts])
    moved = np.linalg.norm(mv, axis=1) > 0.1
    medulla = cKDTree(np.vstack([parts[n][0] for n in parts if n.startswith("Medulla oblongata")]))
    tons = [n for n in parts if n.startswith("Tonsil of cerebellum")]
    cereb = [n for n in parts if not any(n.startswith(m) for m in STEM)]
    in4 = inside_ventricle(parts)
    inferior = [n for n in parts if n in INFERIOR_VERMIS]
    report = {"fit": rep, "inverseResidualMm": round(residual, 4), "carry": carry_rep, "clear": rc,
              "modelMl": round(md.solid_ml, 1), "cisternMl": round(fs.cistern_ml, 1),
              "ventricleFluidMl": round(fs.v4_ml, 2),
              "telovelar": {"maxMovedMm": round(float(np.linalg.norm(mv, axis=1).max()), 2), "moved": int(moved.sum()),
                            "inBoneAfter": int((fs.bone(Xm[moved], grad=False) < 0).sum()),
                            "inVesselAfter": int((fs.vessel_sdf(Xm[moved])[0] < 0).sum()),
                            "tonsilToMedullaMm": {"rest": round(float(min(medulla.query(parts[n][0])[0].min() for n in tons)), 2),
                                                  "moved": round(float(min(medulla.query(parts[n][0] + moves[n])[0].min() for n in tons)), 2)},
                            "vermisLiftMm": round(float(min(np.linalg.norm(moves[n], axis=1).min() for n in inferior)), 2),
                            "uvulaToMedullaMm": {"rest": round(float(min(medulla.query(parts[n][0])[0].min() for n in inferior)), 2),
                                                 "moved": round(float(min(medulla.query(parts[n][0] + moves[n])[0].min() for n in inferior)), 2)},
                            "inVentricle": {"rest": int(sum(in4(parts[n][0]).sum() for n in cereb)),
                                            "moved": int(sum(in4(parts[n][0] + moves[n]).sum() for n in cereb))}},
              "retrosigmoid": retro_report(parts, rs_moves, fs, root),
              "farLateral": far_lateral_report(parts, fl_moves, fs),
              "farLateralBack": far_lateral_back_report(parts, flb_moves, fs),
              "trigeminalRoots": {s: trigeminal_root(ex2, gp, parts, s).round(2).tolist() for s in "RL"},
              "params": {"rsMm": RS_MM, "rsReachMm": RS_REACH_MM, "flMm": FL_MM, "flMedial": FL_MEDIAL, "flReachMm": FL_REACH_MM, "flBackMm": FLB_MM, "tableGapMm": TABLE_GAP_MM, "tableMinMm": TABLE_MIN_MM, "boneGapMm": BONE_GAP_MM, "tvMm": TV_MM, "tvUp": TV_UP,
                         "tvReachMm": TV_REACH_MM, "tvVermisMm": TV_VERMIS_MM, "tvVermisBack": TV_VERMIS_BACK,
                         "tvVermisReachMm": TV_VERMIS_REACH_MM, "jacMin": JAC_MIN}}
    (BUILD / "pfossa.json").write_text(json.dumps({"items": items, "texts": md.texts, "report": report}, indent=1))
    print("posterior fossa done", report["telovelar"], report["retrosigmoid"], report["farLateral"], report["farLateralBack"], round(time.time() - t0), "s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
