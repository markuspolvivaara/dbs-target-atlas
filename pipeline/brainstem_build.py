"""Build the brainstem section's structures in MNI space (ICBM 2009b).

  pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py
  node pipeline/compress.mjs brainstem
  pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py finalize

Inputs
  pipeline/data/build/brainstem/export.json   the Z-Anatomy export (brainstem_export.py, in Blender)
  pipeline/data/raw/t2.nii                    the ICBM 2009b T2 template (the fit's target: brainstem_fit.py)
  pipeline/data/raw/aan/                      Harvard Ascending Arousal Network atlas 2.0 (CC0)
  pipeline/data/raw/hcp842/tracks/            four tracts of the HCP-YA tractography atlas (Yeh 2018): its streamline
                                              files (CC BY-SA 4.0; fetch_sources.py), checked against HCP_TRK_MD5
  pipeline/sources/brainstem-positions.json   the tables the moved tracts, nuclei and nerve courses are drawn from
  pipeline/data/build/wm-atlas/wm_cst.glb     the corticospinal tract as the HCP-1065 atlas has it (build.py wm): an
                                              independent check of the fit
  pipeline/data/raw/hcp842/                   the same tracts' volumes (NIfTI files, Zenodo 10.5281/zenodo.3627772,
                                              checked against HCP_MD5): what the streamline files are checked against
Writes
  pipeline/data/build/brainstem/*.glb         uncompressed GLBs (compress.mjs -> public/assets/brainstem/)
  src/data/generated/bs-manifest.json         structures (the section also shows DBS nuclei and HCP-1065 tracts)
  src/data/generated/bs-zones.json            safe entry zones: how each was drawn, with the model's measurements
  src/data/generated/bs-lesions.json          the syndromes' lesions: size, and what each takes of every structure
  src/data/generated/bs-definitions.json      Wikipedia-derived definitions shipped with Z-Anatomy (CC BY-SA 3.0)

What comes from where
  - The brainstem's surface, its surface features, the ventricles around it, the cranial nerve nuclei, the cranial
    nerves III-XII and the arteries around it: the Z-Anatomy model (one adult), fitted into MNI space by
    brainstem_fit.py. Positions are approximate; internal nuclei most of all (the model's are simple shapes).
  - The ascending arousal network nuclei: surfaces of the AAN 2.0 labels (MNI152, 1 mm), which are MNI-native.
  - The medial longitudinal fasciculus, the central tegmental tract, the spinothalamic tract and the lateral
    lemniscus (the audit's D-008, November 2026): the streamlines of the HCP-YA tractography atlas (ICBM-152 space as
    FSL's FA template has it), drawn as the white-matter section draws its tracts. Neither Z-Anatomy nor the HCP-1065
    atlas has them. Above z = -13 mm they are drawn where the atlas has them; below that they are led to where
    anatomical atlases have the tracts (brainstem_positions.py). tract_fit measures each, as the atlas has it and as
    drawn, against the fitted brainstem and the T2 template, and the cards state what it found. The atlas's grid ends
    at z = -50.5 mm, and its streamlines with it (the spinothalamic tract's run 2 mm on). The streamline files give their points from
    the centre of the grid's first voxel, not from its corner as the TrackVis format has it: hcp_streamlines moves
    them by half a voxel and checks them against the atlas's own volumes of the same tracts.
  - The positions put right in December 2026 (brainstem_positions.py, its numbers in sources/brainstem-positions.json):
    the four tracts above in the pons and medulla; the abducens, facial, vestibular, cochlear, salivatory, ambiguus and
    solitary nuclei; the courses of nerves V to XI inside the brainstem; the oculomotor nerve from its nucleus to the
    cistern; and one new shape, the spinal trigeminal tract and nucleus. From two anatomical atlases, NextBrain (Casamitjana 2025, CC0) and Rushmore 2020 (CC BY 4.0), and by
    rule where they are silent.
  - Safe entry zones: drawn by rule on the fitted surface from the published definitions (src/brainstem/content.ts
    carries the claims and their sources); each zone's construction is stated in bs-zones.json.
  - The lesions of four brainstem syndromes (brainstem_lesions.py): drawn by rule inside the fitted brainstem, last, and
    measured against everything else the section shows; the cards are in src/brainstem/syndromes.ts.
"""
from __future__ import annotations

import functools
import gzip
import hashlib
import io
import json
import re
import shutil
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from brainstem_fit import EXPORT, PARTS, Fitted, vertex_normals  # noqa: E402
from build import isosurface, resample  # noqa: E402
from glb import LINES, TRIANGLES, write_glb  # noqa: E402
from skullbase_build import TUBE_MIN_RADIUS_MM, definition, mesh_split, tube  # noqa: E402
from meshcheck import is_closed, signed_volume  # noqa: E402
import brainstem_lesions as BL  # noqa: E402
import brainstem_positions as BP  # noqa: E402
import vessel_route as VR  # noqa: E402

REPO = ROOT.parent
KIND = "brainstem"
BUILD = ROOT / "data" / "build" / KIND
GEN = REPO / "src" / "data" / "generated"
PUBLIC = REPO / "public" / "assets"
PALETTE = json.loads((REPO / "src" / "data" / "palette.json").read_text())
CITES = json.loads((ROOT / "sources" / "citations.json").read_text())
AAN_DIR = ROOT / "data" / "raw" / "aan"
AAN_FILE = AAN_DIR / "AAN_Brainstem_MNI152_1mm_v2p0.nii"

ZA = {"name": "Z-Anatomy (based on BodyParts3D), fitted into MNI space",
      "licence": "CC BY-SA 4.0 (Z-Anatomy); BodyParts3D CC BY-SA 2.1 Japan; definitions from Wikipedia, CC BY-SA 3.0",
      "cite": ["mitsuhashi2009", "fonov2011"]}
AAN = {"name": "Harvard Ascending Arousal Network Atlas 2.0", "licence": "CC0 1.0", "cite": ["edlow2023aan", "olchanyi2025"]}
HCP_DIR = ROOT / "data" / "raw" / "hcp842"
HCP = {"name": "HCP-YA tractography atlas (Yeh 2018)",
       "licence": "CC BY-SA 4.0 (brain.labsolver.org/hcp_trk_atlas.html; the volumes: Zenodo record 10.5281/zenodo.3627772); "
                  "derived from Human Connectome Project data, so also subject to the WU-Minn HCP Open Access Data Use Terms",
       "cite": ["yeh2018hcpyatrk", "yeh2018hcpya", "yeh2018"]}
DATASETS = {
    "zanatomy": {"name": ZA["name"], "licence": ZA["licence"], "url": "https://github.com/Z-Anatomy/Models-of-human-anatomy",
                 "attribution": ["BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan",
                                 "Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0",
                                 "Definitions: Wikipedia - CC-BY-SA 3.0 (the source page is linked on each definition)"],
                 "cite": ZA["cite"],
                 "note": "One adult model (BodyParts3D), fitted onto the ICBM 2009b template's brainstem: a similarity transform, "
                         "then a smooth deformation, to the boundary between brainstem tissue and fluid on the T2 template. The "
                         "surface follows the template closely; nerves, arteries and the nuclei inside are carried along, so their "
                         "positions are approximate (the model's nuclei are simple shapes). In the pons and medulla some nuclei "
                         "and the inner courses of cranial nerves V to XI were then put where two anatomical atlases have them, "
                         "and the oculomotor nerve was drawn anew from its nucleus to the cistern."},
    "aan": {"name": AAN["name"], "licence": AAN["licence"], "url": "https://doi.org/10.5061/dryad.zw3r228d2",
            "attribution": ["Edlow BL, Kinney HC (2023). Harvard Ascending Arousal Network Atlas - Version 2.0. Dryad. CC0 1.0"],
            "cite": AAN["cite"],
            "note": "Ten brainstem nuclei of the ascending arousal network, annotated on ex vivo MRI with histology, in MNI152 space at 1 mm."},
    "hcp842": {"name": HCP["name"], "licence": HCP["licence"], "url": "https://brain.labsolver.org/hcp_trk_atlas.html",
               "attribution": ["Yeh FC (2018). HCP-YA (HCP842) tractography atlas: streamline files, brain.labsolver.org/hcp_trk_atlas.html. CC BY-SA 4.0",
                               "Yeh FC (2018). HCP-YA Tractography Atlas (NIFTI Files). Zenodo. CC BY-SA 4.0"],
               "cite": HCP["cite"],
               "note": "The atlas's streamlines of each tract and side, from tractography on the averaged diffusion MRI of 842 "
                       "Human Connectome Project participants, labelled by neuroanatomists. Space: ICBM-152 as FSL's "
                       "fractional anisotropy template has it (Yeh 2018), not the ICBM 2009b template this section is drawn on; "
                       "the streamlines are drawn where the atlas has them down to z = -13 mm; below that they are led, by "
                       "z = -34 mm in full, to where two anatomical atlases have the tracts (NextBrain and Rushmore 2020), and "
                       "each tract's card states how they sit in the fitted brainstem and on the T2 template. The atlas's grid "
                       "ends at z = -50.5 mm, about where this model's pons meets its medulla; of the four only the "
                       "spinothalamic tract is drawn on through the medulla, by rule. The streamline files were "
                       "checked against the atlas's volumes of the same tracts (NIfTI files, Zenodo)."},
    "nextbrain": {"name": "NextBrain, a probabilistic histological atlas of the human brain (Casamitjana 2025)",
                  "licence": "CC0 1.0 (the atlas files, UCL Research Data Repository)",
                  "url": "https://doi.org/10.5522/04/24243835.v1",
                  "attribution": ["Casamitjana A et al. (2025). NextBrain, a probabilistic histological atlas of the human brain. Files: "
                                  "Iglesias Gonzalez E et al. (2023), UCL Research Data Repository. CC0 1.0"],
                  "cite": ["casamitjana2025", "iglesias2023nextbrain"],
                  "note": "Made from the histology of five human hemispheres, anchored on the MNI template; the file of hard labels was used, one "
                          "side. Read from it, level by level: the places of tracts and nuclei of the pons and medulla, the "
                          "height at which the oculomotor nerve leaves the midbrain, and the shape of the vestibular nuclei and of the "
                          "upper part of the spinal trigeminal tract and nucleus. Its "
                          "own midline was put on x = 0; the shapes were laid into this section's fitted brainstem and mirrored "
                          "to the right side."},
    "rushmore2020": {"name": "3D exploration of the brainstem in 50-micron resolution MRI (Rushmore 2020)",
                     "licence": "CC BY 4.0", "url": "https://doi.org/10.3389/fnana.2020.00040",
                     "attribution": ["Rushmore RJ et al. (2020). 3D Exploration of the Brainstem in 50-Micron Resolution MRI. Front Neuroanat 14:40. CC BY 4.0"],
                     "cite": ["rushmore2020"],
                     "note": "One ex vivo human brainstem on MRI, with labelled plates. Distances from the midline and from the "
                             "floor of the fourth ventricle were measured on the plates and used to place tracts, nuclei and "
                             "nerve courses in the midbrain, pons and medulla. No picture of it is shown."},
    "rule": {"name": "Drawn by rule for this atlas", "licence": ZA["licence"], "url": "https://github.com/Z-Anatomy/Models-of-human-anatomy",
             "attribution": ["Shapes drawn by rule for the Open Neuroanatomy Atlas, cut to the surface of the fitted Z-Anatomy brainstem - CC-BY-SA 4.0"],
             "cite": [],
             "note": "The lesions of four brainstem syndromes: illustrations drawn by rule, not patients' lesions. Each is laid out so that "
                     "it cuts what the syndrome's card names, then cut to the inside of the fitted brainstem."},
}

GENERATED_BY = ("pipeline/brainstem_export.py (Blender) + pipeline/brainstem_fit.py + pipeline/brainstem_build.py (with "
                "pipeline/brainstem_positions.py and pipeline/brainstem_lesions.py) + pipeline/compress.mjs")

# ---------------------------------------------------------------- what is built
SURFACE = {"Midbrain": "bs_midbrain", "Pons": "bs_pons", "Medulla oblongata": "bs_medulla"}
FEATURES = {"Olive": "bs_olive", "Pyramid of medulla oblongata": "bs_pyramid", "Superior colliculus": "bs_superior_colliculus",
            "Inferior colliculus": "bs_inferior_colliculus", "Base of peduncle": "bs_crus", "Medial geniculate body": "bs_mgb"}
CSF = {"Fourth ventricle": "bs_fourth_ventricle", "Aqueduct of midbrain": "bs_aqueduct"}
# cranial nerve nuclei: (Z-Anatomy name, id, cranial nerve)
CN_NUCLEI = [
    ("Nucleus of oculomotor nerve", "bs_n_oculomotor", 3),
    ("Accessory nucleus of oculomotor nerve", "bs_n_edinger_westphal", 3),
    ("Nucleus of trochlear nerve", "bs_n_trochlear", 4),
    ("Nucleus of abducens nerve", "bs_n_abducens", 6),
    ("Motor nucleus of facial nerve", "bs_n_facial", 7),
    ("Superior salivatory nucleus", "bs_n_sup_salivatory", 7),
    ("Anterior cochlear nucleus", "bs_n_cochlear_ant", 8),
    ("Posterior cochlear nucleus", "bs_n_cochlear_post", 8),
    ("Vestibular nuclei", "bs_n_vestibular", 8),
    ("Inferior salivatory nucleus", "bs_n_inf_salivatory", 9),
    ("Nucleus ambiguus", "bs_n_ambiguus", 10),
    ("Posterior nucleus of vagus nerve", "bs_n_dorsal_vagal", 10),
    ("Nucleus of solitary tract", "bs_n_solitary", 10),
    ("Nucleus of accessory nerve", "bs_n_accessory", 11),
    ("Nucleus of hypoglossal nerve", "bs_n_hypoglossal", 12),
]
# The oculomotor nuclei and the trochlear nucleus lie one collicular level low in Z-Anatomy's model itself (the site
# audit's D-028): along its aqueduct, from the aqueduct's middle, the superior colliculus lies at -0.1 mm, the inferior
# at -4.4, the oculomotor nucleus at -4.9 and the trochlear nucleus at -10.6, where the aqueduct ends (-10.8), in the
# pons as drawn. The oculomotor complex lies at the level of the superior colliculus and the trochlear nucleus at that
# of the inferior, in front of the aqueduct (Ruchalski and Hathout 2012, PMC3366251, full text). The three are moved
# together up along the model's aqueduct, before the fit, by what brings the oculomotor nucleus's centre level with the
# superior colliculus's (nuclei_rise): they keep their places relative to one another and to the aqueduct.
RAISED_NUCLEI = ("Nucleus of oculomotor nerve", "Accessory nucleus of oculomotor nerve", "Nucleus of trochlear nerve")
RAISED_NOTE = (" Moved {mm:g} mm up along the model's aqueduct before the fit, with the other nuclei of the third and fourth "
               "nerves: Z-Anatomy draws them one collicular level low (the oculomotor nucleus at the inferior colliculus, the "
               "trochlear nucleus where the aqueduct ends); so moved, the oculomotor nucleus's centre is level with the superior "
               "colliculus's (brainstem_build.py nuclei_rise).")
# The nuclei put where two anatomical atlases have them (December 2026; brainstem_positions.py, BP.NUCLEI), and how the
# card says so: what was done, by how much the middle moved ({mm}), from what
MOVED_NOTE = " Moved {mm:g} mm after the fit (its middle), to where {where} (brainstem_positions.py)."
REDRAWN_NOTE = "Drawn anew in place of the Z-Anatomy model's nucleus, its middle {mm:g} mm from that one's: {where}; approximate (brainstem_positions.py)."
NB_RUSH, NB, RUSH = ["nextbrain", "rushmore2020"], ["nextbrain"], ["rushmore2020"]
MOVED_NUCLEI = {   # id -> (moved or drawn anew, from what, the datasets)
    "bs_n_abducens": (MOVED_NOTE, "NextBrain and Rushmore 2020 have it", NB_RUSH),
    "bs_n_facial": (REDRAWN_NOTE, "a column 1.8 mm thick through places from NextBrain and Rushmore 2020, which differ on its height; "
                                  "the thickness is illustrative", NB_RUSH),
    "bs_n_sup_salivatory": (MOVED_NOTE, "a textbook describes it, beside the upper end of the facial nucleus; no atlas used here shows it: illustrative", []),
    "bs_n_inf_salivatory": (MOVED_NOTE, "a textbook describes it, just above the solitary nucleus; no atlas used here shows it: illustrative", []),
    "bs_n_cochlear_ant": (MOVED_NOTE, "it fits under the surface outside the inferior cerebellar peduncle, near NextBrain's and Rushmore 2020's: approximate", NB_RUSH),
    "bs_n_cochlear_post": (MOVED_NOTE, "it fits under the surface outside the inferior cerebellar peduncle, near NextBrain's and Rushmore 2020's: approximate", NB_RUSH),
    "bs_n_vestibular": (REDRAWN_NOTE, "one shape from the four vestibular nuclei of NextBrain, laid under this model's floor at the depth it has "
                                      "there and levelled to 136.4 mm³ a side, the Paxinos atlas's figure as given by Singh 2020", NB),
    "bs_n_ambiguus": (REDRAWN_NOTE, "a column 1 mm thick through distances measured on Rushmore 2020's plates; the thickness is illustrative", RUSH),
    "bs_n_solitary": (REDRAWN_NOTE, "a column 1.2 mm thick through places from Rushmore 2020 and NextBrain; the thickness is illustrative", NB_RUSH),
}
VESTIBULAR = "bs_n_vestibular"                    # drawn anew, and its shape too is NextBrain's (its dataset), not only its place
SPINAL_TRIGEMINAL = "bs_n_spinal_trigeminal"      # the one new nucleus: the model has none for the fifth nerve
SPINAL_TRIGEMINAL_DERIVATION = (
    "One shape for the tract and the nucleus together, as a stack of ellipses: from NextBrain's labels of both down to z = -54 mm, "
    "below that by rule under the side surface of the fitted medulla, so its depth there is approximate. Kept 0.3 mm inside the "
    "surface and clear of the fourth ventricle, the olive, the facial nerve and the spinothalamic tract; built on the left and "
    "mirrored (brainstem_positions.py).")
# the nerves whose course inside the brainstem is laid anew (BP.NERVES), and what the card says of it
NERVE_NOTE = {
    "trigeminal": "its inner end led to the spinal trigeminal nucleus; the model's motor and sensory roots, bodies inside the pons and medulla that lie too far forward, are left out",
    "abducens": "a smooth line from the moved nucleus to the exit, near the root on Rushmore 2020's plates",
    "facial": "from the nucleus back towards the floor, round the back of the abducens nucleus and out to the exit, a smooth line through places read from NextBrain and Rushmore 2020",
    "vestibulocochlear": "its two inner branches led to the moved cochlear nuclei",
    "glossopharyngeal": "the inner ends of its rootlets led to the moved nuclei",
    "vagus": "the inner ends of its rootlets led to the moved nucleus ambiguus",
    "accessory": "the inner end of its cranial rootlet led to the moved nucleus ambiguus",
}
NERVE_FROM = {"abducens": RUSH, "facial": NB_RUSH, BP.THIRD: NB_RUSH}
# the one nerve drawn anew outside the brainstem too (BP.THIRD), and what its card says of it
THIRD_NOTE = (
    "Drawn anew from its nucleus to the cistern, as smooth lines by rule: three strands and a short branch from the Edinger-Westphal "
    "nucleus, one exit in the interpeduncular fossa, and a trunk that joins the model's own nerve about 21 mm further on. Distances "
    "from the midline: Rushmore 2020's plates, read by eye; the exit's height: NextBrain's label of the nerve's root, a few "
    "voxels on one side; approximate (brainstem_positions.py).")
# nuclei that serve more than one cranial nerve (the audit's D-008): every nerve, in order. The sources are with the
# claims in src/brainstem/content.ts (SHARED_NUCLEI); `cranialNerve` above stays the one the list is sorted by
SHARED_NUCLEI = {"bs_n_ambiguus": [9, 10, 11], "bs_n_solitary": [7, 9, 10], SPINAL_TRIGEMINAL: [5, 7, 9, 10]}
# tracts of the HCP-YA tractography atlas: (id, name, abbreviation, the volume files' stem, colour token); the streamline
# files are named by the abbreviation
HCP_TRACTS = [
    ("bs_t_mlf", "Medial longitudinal fasciculus", "MLF", "Medial_Longitudinal_Fasciculus", "bsMlf"),
    ("bs_t_ctt", "Central tegmental tract", "CTT", "Central_Tegmental_Tract", "bsCtt"),
    ("bs_t_stt", "Spinothalamic tract", "STT", "Spinothalamic_Tract", "bsStt"),
    ("bs_t_ll", "Lateral lemniscus", "LL", "Lateral_Lemniscus", "bsLl"),
]
HCP_STEP_MM = 1.0         # the streamlines are resampled to this step (the files' own steps are 0.5 to 2 mm)
HCP_MIN_LENGTH_MM = 10.0  # a streamline shorter than this is left out (the files hold a few of one point or a millimetre)
# md5 of each streamline file as downloaded on 18 November 2026 (its folder lists no checksums)
HCP_TRK_MD5 = {
    "MLF_L": "48a2f794403457e7d4ebc7f5f93aacd6", "MLF_R": "68f0e17427291e519af13db235e11d87",
    "CTT_L": "7708e9956f37d9793e6e152d4753af0d", "CTT_R": "c6a8f240d803f8654d7d30a6d3f81c55",
    "STT_L": "bfae216317ae985c4f23991aa22fd448", "STT_R": "21de05d61a5f302f3f0af8aaa869254a",
    "LL_L": "bac48ee213d7fe6e112a26f1780f5742", "LL_R": "a34aefe441f8a57f035ebe1ab942c500",
}
# md5 of each volume file, as the Zenodo record lists it
HCP_MD5 = {
    "Medial_Longitudinal_Fasciculus_L": "e72cd27fc0f1d2e0bcb6bb62ee9d7f02", "Medial_Longitudinal_Fasciculus_R": "96174fa252a7bba2ceacab993152f4ed",
    "Central_Tegmental_Tract_L": "b6399ce5733a7cf15d02713f608cbf45", "Central_Tegmental_Tract_R": "64a3c25541efce93d4406e6725c64327",
    "Spinothalamic_Tract_L": "3def58e4028e3fc81531247fea1b74d8", "Spinothalamic_Tract_R": "78097a51f56a8bae36e60909856cf148",
    "Lateral_Lemniscus_L": "65c5825c93933fbb8b91398724c60cbc", "Lateral_Lemniscus_R": "897d5b4b4c013175cc507bba99f7c4ac",
}
NERVES = {"Oculomotor nerve (III)": 3, "Trochlear nerve (IV)": 4, "Trigeminal nerve (V)": 5, "Abducens nerve (VI)": 6,
          "Facial nerve (VII)": 7, "Vestibulocochlear nerve (VIII)": 8, "Glossopharyngeal nerve (IX)": 9, "Vagus nerve (X)": 10,
          "Accessory nerve (XI)": 11, "Hypoglossal nerve (XII)": 12}
ARTERIES = ["Basilar artery", "Vertebral artery", "Posterior cerebral artery", "Superior cerebellar artery",
            "Anterior inferior cerebellar artery", "Posterior inferior cerebellar artery", "Posterior communicating artery"]
NERVE_REACH_MM = 20.0     # nerves are kept to this far outside the brainstem (their cisternal course)
ARTERY_REACH_MM = 12.0    # arteries: their course next to the brainstem
ROUTED_ARTERIES = ("Posterior cerebral artery",)   # moved out of the brainstem's solids where they run into them
                          # (route_runs: the skull base's clearance, vessel_route.PATH_MM, and its net's Gaussian moves)
SOLIDS = ("Midbrain", "Base of peduncle", "Pons", "Medulla oblongata")   # what the arteries are kept out of and checked against
SOLID_GRID_MM = 0.25      # the solids' signed distance on this grid (SolidField) ...
SOLID_MARGIN_MM = 8.0     # ... over their box grown by this
SEAM_MM = 1.0             # (the lesions) the solids' gaps closed over this, each way ...
SULCUS_MM = 0.5           # ... but not within this of an artery
LIFT_CAP_MM = 3.0         # (lift_clear) a centre point moved at most this far in all (vessel_route's net: NET_CAP_MM 1.0), ...
LIFT_ROUNDS = 200         # ... in at most this many rounds
ARTERY_IN_MM = {"Posterior cerebral artery": 0.1}   # the build check: no tube vertex of a routed artery inside a solid
                          # (0.1 mm for the 0.25 mm grid's reading: the centre line is cleared by the radius plus
                          # PATH_MM, and a ring's corner on a bend can still read a few hundredths in), ...
ARTERY_IN_OTHER_MM = 1.25  # ... of any other artery deeper than this (December 2026, unrouted: the anterior inferior
                          # cerebellar artery 1.04 mm into the pons, the superior cerebellar 0.72; the PCA was 1.67 in the crus)
# the build checks of the oculomotor nerve drawn anew (third_nerve_fit): where its centre line may leave the brainstem (mm
# from the midline, y, z: the inner wall of the interpeduncular fossa; Rushmore 2020's plates have 1.1 to 2.6 mm), how far
# before that its strands and after it its trunk are read (nearer, the tube is passing the surface), the arteries it must keep
# clear of and by how much (its tube to theirs), and the least room between it and the brainstem and the peduncle
THIRD_EXIT_MM = ((2.0, 3.0), (-17.0, -14.5), (-19.5, -17.5))
THIRD_BEFORE_MM, THIRD_AFTER_MM = 1.6, 1.2
THIRD_ARTERIES = ("Posterior cerebral artery", "Superior cerebellar artery", "Posterior communicating artery")
THIRD_ARTERY_MM, THIRD_CLEAR_MM = 0.2, 0.02
THIRD_KEPT = (43, 66)     # vertices and triangles of the model's rings 39 to 44 and their end cap, 6 corners a ring
ZONE_HELD_MM = 0.05       # a zone held (BP.P["zonesHeld"]) lies this near its place
NERVE_NEW_OUT_MM = 0.02   # the build check: no new vertex of a nerve's inner course further outside it than this (the grid's reading)
# AAN 2.0 labels (README): midline nuclei, then the paired ones (left 73xx, right 74xx)
AAN_MIDLINE = {7201: ("Dorsal raphe", "DR"), 7202: ("Median raphe", "MnR"), 7203: ("Periaqueductal grey", "PAG"),
               7204: ("Ventral tegmental area", "VTA")}
AAN_PAIRED = {1: ("Locus coeruleus", "LC"), 2: ("Laterodorsal tegmental nucleus", "LDTg"), 3: ("Mesencephalic reticular formation", "mRt"),
              4: ("Parabrachial complex", "PBC"), 5: ("Pontine reticular formation (pontis oralis)", "PnO"),
              6: ("Pedunculotegmental nucleus", "PTg")}
AAN_STEP_MM = 0.5         # the 1 mm labels are resampled (linearly) to this grid before their surface is taken
# every AAN 2.0 label is mirror-symmetric about x = +0.5 mm, its midline nuclei and its paired ones alike (measured:
# the mean x of each midline label and the midpoint of each pair's mean x are +0.50 mm): the atlas lies half a voxel off
# the template's midline, so the midline nuclei cut at x = 0 had unequal halves (the median raphe 33 against 111 mm³).
# It is moved back by this (the site audit's MA-12).
AAN_X_SHIFT_MM = -0.5
# a surface must hold at least this share of its label's volume: the thin labels lost most of it to the smoothing (the
# laterodorsal tegmental nucleus 0.1 of 17 mm³); they are surfaced with less smoothing instead, and the build fails if
# even that loses them
AAN_MIN_VOLUME_SHARE = 0.7

# fourth-ventricle floor (Erginoglu 2026, 40 cadavers): the sulcus limitans 3.09 mm (right) and 3.03 mm (left) from
# the median sulcus; the aqueduct-to-facial-colliculus and facial-colliculus-to-obex segments 43.57 % and 43.34 % of
# the floor's length, so the colliculus itself takes the remaining 13.09 %
SULCUS_LIMITANS_MM = {"R": 3.09, "L": 3.03}
FC_ROSTRAL, FC_CAUDAL = 0.4357, 0.4334
FLOOR_MLF_MM = 0.5        # the zones' medial edge: just off the median sulcus (the medial longitudinal fasciculus)
SEZ_OFFSET_MM = 0.3       # zone patches float this far off the surface
SEZ_WIDTH_MM = 1.2        # half-width of a zone drawn along a line (an incision)
FLOOR_REACH_MM = 2.5      # a floor zone's points lie at most this far from the model's fourth ventricle (on the floor)
ZONE_OFF_SURFACE_MM = 1.0  # the build check: every zone vertex within this of the brainstem's outer surface
ZONE_FLOOR_FAR_MM = 3.0   # the build check: no floor-zone vertex further than this from the fourth ventricle


def colour(token: str) -> dict:
    return {"token": token, "light": PALETTE["light"][token], "dark": PALETTE["dark"][token]}


def cite(keys: list[str]) -> tuple[list[str], list[str]]:
    return [CITES[k]["citation"] for k in keys], [CITES[k]["url"] for k in keys]


def tri_normals(v: np.ndarray, t: np.ndarray) -> np.ndarray:
    return vertex_normals(v, t)


def orient(v: np.ndarray, t: np.ndarray) -> np.ndarray:
    """Faces wound outward (positive enclosed volume)."""
    c = v.mean(0)
    vol = np.einsum("ij,ij->i", v[t[:, 0]] - c, np.cross(v[t[:, 1]] - c, v[t[:, 2]] - c)).sum()
    return t if vol >= 0 else t[:, ::-1]


def orient_tube(v: np.ndarray, t: np.ndarray, k: int = 40) -> tuple[np.ndarray, np.ndarray]:
    """Faces and normals of a tube-like mesh (the model's aqueduct, whose source mesh has some triangles folded
    inwards), both taken to point away from the tube's local centre (the mean of the k nearest vertices)."""
    tree = cKDTree(v)
    _, nb = tree.query(v, k=min(k, len(v)))
    n = v - v[nb].mean(1)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    t = np.where((np.einsum("ij,ij->i", fn, n[t].sum(1)) < 0)[:, None], t[:, ::-1], t)
    return t, n


def node(side: str, v: np.ndarray, t: np.ndarray, n: np.ndarray | None = None) -> dict:
    return {"name": side, "positions": v, "normals": tri_normals(v, t) if n is None else n, "indices": t, "mode": TRIANGLES}


def split_nodes(v: np.ndarray, t: np.ndarray, n: np.ndarray | None = None) -> list[dict]:
    """A midline mesh cut at x = 0 into left and right nodes, lit with the whole mesh's normals (a thin half's own
    normals fold at the cut)."""
    n = tri_normals(v, t) if n is None else n
    halves = mesh_split(v, t, np.arange(len(v), dtype=float))
    return [node(sd, hv, ht, n[idx.astype(int)]) for sd, (hv, ht, idx) in sorted(halves.items())]


# ---------------------------------------------------------------- the fitted surface and rules on it
def facing(v: np.ndarray, t: np.ndarray, n: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """A patch on the surface, each triangle wound to face the way the surface does (its vertices' normals n), lit
    with those normals."""
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    back = np.einsum("ij,ij->i", fn, n[t].sum(1)) < 0
    t = np.where(back[:, None], t[:, ::-1], t)
    return v, t, n


class Surface:
    """The fitted brainstem surface (six halves). Snapping and casting use the outer surface only (not the midline
    faces where the halves meet)."""

    def __init__(self, parts: dict[str, tuple[np.ndarray, np.ndarray]]):
        vs, ts, ns, owner, off = [], [], [], [], 0
        for name, (v, t) in parts.items():
            vs.append(v); ts.append(t + off); ns.append(tri_normals(v, t)); owner += [name] * len(v)
            off += len(v)
        self.V, self.T, self.N = np.vstack(vs), np.vstack(ts), np.vstack(ns)
        self.owner = np.array(owner)
        self.outer = ~((np.abs(self.V[:, 0]) < 0.6) & (np.abs(self.N[:, 0]) > 0.8))
        self.oi = np.nonzero(self.outer)[0]
        self.tree = cKDTree(self.V[self.oi])
        self._meshes: dict = {}
        self._solid: tuple[np.ndarray, np.ndarray, float] | None = None
        self._outside: np.ndarray | None = None
        self._depth: np.ndarray | None = None

    def nearest(self, p: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        d, j = self.tree.query(np.atleast_2d(p))
        return d, self.oi[j]

    def inside(self, p: np.ndarray) -> np.ndarray:
        """Whether points lie inside the brainstem (the union of its closed parts), from a 0.5 mm solid mask."""
        if self._solid is None:
            self._solid = self._solid_mask()
        mask, lo, step = self._solid
        ijk = np.rint((np.atleast_2d(p) - lo) / step).astype(int)
        ok = np.all((ijk >= 0) & (ijk < mask.shape), axis=1)
        out = np.zeros(len(ijk), bool)
        out[ok] = mask[ijk[ok, 0], ijk[ok, 1], ijk[ok, 2]]
        return out

    def outside_mm(self, p: np.ndarray) -> np.ndarray:
        """How far outside the brainstem points lie (mm; 0 inside it), from the same 0.5 mm solid mask."""
        if self._solid is None:
            self._solid = self._solid_mask()
        mask, lo, step = self._solid
        if self._outside is None:
            self._outside = ndimage.distance_transform_edt(~mask) * step
        ijk = np.rint((np.atleast_2d(p) - lo) / step).astype(int)
        ijk = np.clip(ijk, 0, np.array(mask.shape) - 1)      # (a point beyond the grid: as far as the grid's edge is)
        return self._outside[ijk[:, 0], ijk[:, 1], ijk[:, 2]]

    def inside_mm(self, p: np.ndarray) -> np.ndarray:
        """How deep inside the brainstem points lie (mm; 0 outside it), from the same 0.5 mm solid mask."""
        if self._solid is None:
            self._solid = self._solid_mask()
        mask, lo, step = self._solid
        if self._depth is None:
            self._depth = ndimage.distance_transform_edt(mask) * step
        ijk = np.rint((np.atleast_2d(p) - lo) / step).astype(int)
        ok = np.all((ijk >= 0) & (ijk < mask.shape), axis=1)
        out = np.zeros(len(ijk))
        out[ok] = self._depth[ijk[ok, 0], ijk[ok, 1], ijk[ok, 2]]
        return out

    def _solid_mask(self, step: float = 0.5) -> tuple[np.ndarray, np.ndarray, float]:
        """Scanline fill: for each closed part, every grid line along x is filled between successive crossings of the
        part's triangles (parity); the brainstem is the union of its parts. (Testing against the nearest surface
        vertex fails near the faces where the parts meet inside the brainstem.)"""
        lo = self.V.min(0) - 2 * step
        hi = self.V.max(0) + 2 * step
        # a grid symmetric about x = 0, so the two sides are filled alike
        xm = np.ceil(np.abs(self.V[:, 0]).max() / step + 2) * step
        lo[0], hi[0] = -xm, xm
        shape = np.ceil((hi - lo) / step).astype(int) + 1
        mask = np.zeros(shape, bool)
        xs = lo[0] + step * np.arange(shape[0])
        for part in np.unique(self.owner):
            vi = np.nonzero(self.owner == part)[0]
            tri = self.T[np.isin(self.T, vi).all(1)]
            hits: dict[tuple[int, int], list[float]] = {}
            for a, b, c in self.V[tri]:
                ys, zs = np.array([a[1], b[1], c[1]]), np.array([a[2], b[2], c[2]])
                j0, j1 = int(np.ceil((ys.min() - lo[1]) / step)), int(np.floor((ys.max() - lo[1]) / step))
                k0, k1 = int(np.ceil((zs.min() - lo[2]) / step)), int(np.floor((zs.max() - lo[2]) / step))
                if j1 < j0 or k1 < k0:
                    continue
                det = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])
                if abs(det) < 1e-12:
                    continue
                J, K = np.meshgrid(np.arange(j0, j1 + 1), np.arange(k0, k1 + 1), indexing="ij")
                y, z = lo[1] + step * J.ravel(), lo[2] + step * K.ravel()
                u = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / det
                v = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / det
                inn = (u >= 0) & (v >= 0) & (u + v < 1)
                x = a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0])
                for jj, kk, xx in zip(J.ravel()[inn], K.ravel()[inn], x[inn]):
                    hits.setdefault((int(jj), int(kk)), []).append(float(xx))
            for (jj, kk), xl in hits.items():
                xl = sorted(xl)
                for x0, x1 in zip(xl[0::2], xl[1::2]):
                    mask[(xs >= x0) & (xs <= x1), jj, kk] = True
        return mask, lo, step

    def _mesh(self, sel: np.ndarray | None, every: bool = False) -> dict:
        """Outer faces of the selected vertices: triangle corners, normals and a centroid tree (cached per selection).
        every: all their faces, the midline ones included (the outer filter also takes out the median sulcus's walls)."""
        key = (None if sel is None else sel.tobytes(), every)
        if key not in self._meshes:
            base = np.ones(len(self.V), bool) if every else self.outer
            ok = base if sel is None else (sel & base)
            f = self.T[ok[self.T].all(1)]
            tri = self.V[f]
            n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
            self._meshes[key] = {"tri": tri, "n": n, "tree": cKDTree(tri.mean(1))}
        return self._meshes[key]

    @staticmethod
    def _rays(tri: np.ndarray, o: np.ndarray, d: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Möller-Trumbore, every ray against every triangle: (distance along each ray to its first hit or inf, face)."""
        e1, e2 = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
        best_t = np.full(len(o), np.inf)
        best_f = np.full(len(o), -1)
        for k0 in range(0, len(o), 64):
            O, D = o[k0:k0 + 64, None, :], d[k0:k0 + 64, None, :]
            pv = np.cross(D, e2[None])
            det = np.einsum("rfk,fk->rf", pv, e1)
            inv = 1.0 / np.where(np.abs(det) < 1e-12, np.nan, det)
            tv = O - tri[None, :, 0]
            u = np.einsum("rfk,rfk->rf", tv, pv) * inv
            qv = np.cross(tv, e1[None])
            v = np.einsum("rfk,rk->rf", qv, D[:, 0]) * inv
            t = np.einsum("rfk,fk->rf", qv, e2) * inv
            hit = (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)
            t = np.where(hit, t, np.inf)
            f = np.argmin(t, axis=1)
            best_t[k0:k0 + 64] = t[np.arange(len(f)), f]
            best_f[k0:k0 + 64] = f
        return best_t, best_f

    @staticmethod
    def _closest_on_tri(p: np.ndarray, a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
        """Closest points on triangles (a, b, c) to points p (Ericson, Real-Time Collision Detection 5.1.5), vectorised."""
        ab, ac, ap = b - a, c - a, p - a
        d1, d2 = (ab * ap).sum(1), (ac * ap).sum(1)
        bp = p - b
        d3, d4 = (ab * bp).sum(1), (ac * bp).sum(1)
        cp = p - c
        d5, d6 = (ab * cp).sum(1), (ac * cp).sum(1)
        va, vb, vc = d3 * d6 - d5 * d4, d5 * d2 - d1 * d6, d1 * d4 - d3 * d2
        den = 1.0 / np.where(va + vb + vc == 0, 1e-12, va + vb + vc)
        out = a + ab * (vb * den)[:, None] + ac * (vc * den)[:, None]
        with np.errstate(divide="ignore", invalid="ignore"):
            cases = [
                ((d1 <= 0) & (d2 <= 0), a),
                ((d3 >= 0) & (d4 <= d3), b),
                ((d6 >= 0) & (d5 <= d6), c),
                ((vc <= 0) & (d1 >= 0) & (d3 <= 0), a + ab * np.nan_to_num(d1 / (d1 - d3))[:, None]),
                ((vb <= 0) & (d2 >= 0) & (d6 <= 0), a + ac * np.nan_to_num(d2 / (d2 - d6))[:, None]),
                ((va <= 0) & ((d4 - d3) >= 0) & ((d5 - d6) >= 0),
                 b + (c - b) * np.nan_to_num((d4 - d3) / ((d4 - d3) + (d5 - d6)))[:, None]),
            ]
        for m, q in reversed(cases):
            out = np.where(m[:, None], q, out)
        return out

    def closest(self, P: np.ndarray, sel=None, every: bool = False) -> tuple[np.ndarray, np.ndarray]:
        """Closest points on the selected outer surface (every: on all its faces), and the face normals there."""
        m = self._mesh(sel, every)
        P = np.atleast_2d(P)
        _, cand = m["tree"].query(P, k=min(12, len(m["tri"])))
        best = np.full(len(P), np.inf)
        bq, bn = np.zeros_like(P), np.zeros_like(P)
        for k in range(cand.shape[1]):
            f = cand[:, k]
            t = m["tri"][f]
            q = self._closest_on_tri(P, t[:, 0], t[:, 1], t[:, 2])
            d = np.linalg.norm(q - P, axis=1)
            better = d < best
            best[better], bq[better], bn[better] = d[better], q[better], m["n"][f][better]
        return bq, bn

    def cast(self, p: np.ndarray, d: np.ndarray, sel: np.ndarray | None = None, reach: float = 25.0,
             every: bool = False) -> tuple[np.ndarray, np.ndarray]:
        """The surface point (and its face normal) first met coming from p + reach*d towards p (d: the outward
        direction), on the selected part of the outer surface; past its edge, the nearest point of it. every: cast
        against all the selected faces (the midline ones are parallel to a ray with no sideways part, so it meets the
        first surface it comes to, the median sulcus's walls included)."""
        P, Nn = self.cast_many(np.atleast_2d(p), d, sel, reach, every=every)
        return P[0], Nn[0]

    def cast_many(self, ps: np.ndarray, d: np.ndarray, sel=None, reach: float = 25.0, fallback: bool = True, every: bool = False):
        m = self._mesh(sel, every)
        d = d / np.linalg.norm(d)
        o = ps + reach * d
        t, f = self._rays(m["tri"], o, np.repeat(-d[None], len(ps), 0))
        P = o - t[:, None] * d
        Nn = m["n"][np.maximum(f, 0)]
        miss = ~np.isfinite(t)
        if miss.any():
            if fallback:
                P[miss], Nn[miss] = self.closest(ps[miss], sel, every)
            else:
                P[miss] = np.nan
        return P, Nn

    def line(self, pts: list[np.ndarray], d: np.ndarray | list[np.ndarray], sel=None, step: float = 0.4) -> tuple[np.ndarray, np.ndarray]:
        """A polyline through pts, densified, cast onto the surface along the outward direction(s) d, smoothed and put
        back on the surface. Returns the points and the surface normals there."""
        out = []
        for k in range(len(pts) - 1):
            a, b = np.asarray(pts[k], float), np.asarray(pts[k + 1], float)
            n = max(2, int(np.linalg.norm(b - a) / step))
            for u in np.linspace(0, 1, n, endpoint=k == len(pts) - 2):
                dd = d if isinstance(d, np.ndarray) else (1 - u) * d[k] + u * d[k + 1]
                out.append(self.cast(a + u * (b - a), dd, sel)[0])
        P = np.array(out)
        # smooth (casting picks up the surface's facets), drop near-duplicates, smooth again
        for _ in range(8):
            if len(P) > 4:
                P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        keep = [0]
        for i in range(1, len(P)):
            if np.linalg.norm(P[i] - P[keep[-1]]) >= 0.3 or i == len(P) - 1:
                keep.append(i)
        P = P[keep]
        Q, Nn = self.closest(P, sel)
        for _ in range(4):
            if len(Q) > 4:
                Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
        return self.closest(Q, sel)

    @staticmethod
    def ribbon(P: np.ndarray, Nrm: np.ndarray, width: float = SEZ_WIDTH_MM) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """A band of the given half-width along a surface line, lifted off the surface and facing outwards."""
        T = np.gradient(P, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
        B = np.cross(Nrm, T)
        B /= np.linalg.norm(B, axis=1, keepdims=True) + 1e-12
        lift = P + SEZ_OFFSET_MM * Nrm
        v = np.vstack([lift - width * B, lift + width * B])
        nv = np.vstack([Nrm, Nrm])
        n = len(P)
        t = []
        for i in range(n - 1):
            t += [[i, i + 1, n + i], [i + 1, n + i + 1, n + i]]
        return facing(v, np.array(t), nv)

    def area(self, origin: np.ndarray, du: np.ndarray, dv: np.ndarray, us: np.ndarray, vs: np.ndarray, inside, d: np.ndarray,
             sel=None, every: bool = False) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """A patch: a grid origin + u*du + v*dv cast onto the surface along the outward direction d (every: against
        all the selected faces); grid cells whose four corners satisfy inside(u, v, point) are kept. Lifted off the
        surface and facing outwards."""
        G = origin + us[:, None, None] * du + vs[None, :, None] * dv
        flat = G.reshape(-1, 3)
        P, Nn = self.cast_many(flat, d, sel, fallback=False, every=every)
        U, Vv = np.meshgrid(us, vs, indexing="ij")
        ok = ~np.isnan(P[:, 0]) & np.array([inside(u, v, q) if not np.isnan(q[0]) else False
                                              for u, v, q in zip(U.ravel(), Vv.ravel(), P)])
        ok = ok.reshape(U.shape)
        idx = np.arange(ok.size).reshape(ok.shape)
        t = []
        for i in range(ok.shape[0] - 1):
            for j in range(ok.shape[1] - 1):
                if ok[i, j] and ok[i + 1, j] and ok[i, j + 1] and ok[i + 1, j + 1]:
                    a, b, c, e = idx[i, j], idx[i + 1, j], idx[i, j + 1], idx[i + 1, j + 1]
                    t += [[a, b, e], [a, e, c]]
        if not t:
            return np.zeros((0, 3)), np.zeros((0, 3), int), np.zeros((0, 3))
        t = np.array(t)
        used, inv = np.unique(t, return_inverse=True)
        v = P[used] + SEZ_OFFSET_MM * Nn[used]
        return facing(v, inv.reshape(-1, 3), Nn[used])


class SolidField:
    """The brainstem's solids (SOLIDS, both halves: each closed piece filled on its own, the fills OR-ed,
    skullbase_v3_clearance.fill_pieces) as a signed distance on one grid (mm, positive inside): what the arteries are
    routed round (router) and checked against (depth: trilinear, so a vertex reads between the grid's points).

    `closed` (the syndromes' lesions only): the solids joined over the gaps between them. The midbrain and the base of the
    peduncle do not touch everywhere, and the halves are cut at the midline: gaps up to SEAM_MM either way are closed
    (binary closing), the fluid spaces given in closed["fluid"] taken out again, and the surroundings (SULCUS_MM) of the
    arteries in closed["arteries"] left open, so that a sulcus with its artery in it is not filled."""

    def __init__(self, meshes: list[tuple[np.ndarray, np.ndarray]], step: float = SOLID_GRID_MM, margin: float = SOLID_MARGIN_MM,
                 closed: dict[str, list[tuple[np.ndarray, np.ndarray]]] | None = None):
        import skullbase_v3_clearance as CL
        allv = np.vstack([v for v, _ in meshes])
        self.lo, self.step = allv.min(0) - margin, step
        shape = tuple(np.ceil((allv.max(0) + margin - self.lo) / step).astype(int) + 1)
        inside = np.zeros(shape, bool)
        for v, t in meshes:
            inside |= CL.fill_pieces(v, t, self.lo, shape, step)
        if closed:
            joined = ndimage.binary_closing(inside, iterations=round(SEAM_MM / step))
            for v, t in closed["fluid"]:
                joined &= ~CL.fill_pieces(v, t, self.lo, shape, step)
            # (the arteries run past the grid: filled with room for the whole of them, on the same points)
            v = np.vstack([v for v, _ in closed["arteries"]])
            a = np.maximum(np.ceil((self.lo - v.min(0)) / step).astype(int) + 2, 0)
            b = np.maximum(np.ceil((v.max(0) - self.lo) / step).astype(int) + 3 - shape, 0)
            vessels = np.zeros(tuple(a + shape + b), bool)
            for v, t in closed["arteries"]:
                vessels |= CL.fill_pieces(v, t, self.lo - a * step, vessels.shape, step)
            vessels = vessels[tuple(slice(i, i + n) for i, n in zip(a, shape))]
            inside |= joined & ~ndimage.binary_dilation(vessels, iterations=round(SULCUS_MM / step))
        self.sd = VR.signed_distance(inside, step).astype(np.float32)

    def depth(self, P: np.ndarray) -> np.ndarray:
        """mm inside the solids (negative: outside; beyond the grid: as at its edge, which is outside)."""
        return ndimage.map_coordinates(self.sd, ((np.atleast_2d(P) - self.lo) / self.step).T, order=1, mode="nearest")

    def router(self) -> "VR.Router":
        """vessel_route's router against the solids alone (no bone in this view)."""
        return VR.Router(self.sd, np.full(self.sd.shape, -1e3, np.float32), self.lo, self.step)


def mesh_distance(P: np.ndarray, v: np.ndarray, t: np.ndarray, reach: float = 3.0) -> np.ndarray:
    """Signed distance (mm, negative inside) from points to a closed mesh, on its own triangles: the nearest point of each
    and the winding number. Where no triangle is within `reach`, `reach` (the sign still true)."""
    P, tri = np.atleast_2d(np.asarray(P, float)), np.asarray(v, float)[t]
    lo, hi = tri.min(1) - reach, tri.max(1) + reach
    out, turns = np.full(len(P), reach), np.zeros(len(P))
    for i in range(0, len(P), 100):
        p = P[i:i + 100]
        near = tri[((lo < p.max(0)) & (hi > p.min(0))).all(1)]
        if len(near):
            a, b, c = (np.tile(near[:, k], (len(p), 1)) for k in range(3))
            q = np.repeat(p, len(near), 0)
            out[i:i + 100] = np.minimum(reach, np.linalg.norm(Surface._closest_on_tri(q, a, b, c) - q, axis=1).reshape(len(p), -1).min(1))
        a, b, c = (tri[None, :, k] - p[:, None] for k in range(3))
        la, lb, lc = (np.linalg.norm(x, axis=2) for x in (a, b, c))
        den = la * lb * lc + (a * b).sum(2) * lc + (b * c).sum(2) * la + (c * a).sum(2) * lb
        turns[i:i + 100] = np.arctan2((a * np.cross(b, c)).sum(2), den).sum(1) / (2 * np.pi)
    return np.where(np.abs(turns) > 0.5, -out, out)


def dense(line: np.ndarray, *values: np.ndarray, step: float = 0.1) -> list[np.ndarray]:
    """A centre line read every `step` mm: its points, how far along each lies, and the values given at its own points."""
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    u = np.linspace(0, d[-1], int(d[-1] / step) + 2)
    return [np.stack([np.interp(u, d, line[:, i]) for i in range(3)], -1), u, *(np.interp(u, d, x) for x in values)]


def route_runs(runs: list[np.ndarray], router: "VR.Router") -> list[np.ndarray]:
    """An artery's fitted runs (x, y, z, r) kept out of the solids by the skull base's clearance (vessel_route: the tube's
    surface PATH_MM off them, so its centre line r + PATH_MM off), by moving the centre line, not the tube's surface
    (lift_clear). Each run's first point stays where it is (the basilar tip, the junction with the posterior
    communicating artery, or a branch's start on its parent). A run that starts on an earlier one (a branch: its start's
    nearest point on the earlier, unmoved runs) is first carried with that point's move, the move fading along it
    (vessel_route._fade)."""
    out: list[np.ndarray] = []
    for i, run in enumerate(runs):
        P, rad = run[:, :3], run[:, 3]
        if i:
            best = min((cKDTree(runs[k][:, :3]).query(P[0]) + (k,) for k in range(i)), key=lambda b: b[0])
            _, j, k = best
            shift = out[k][j, :3] - runs[k][j, :3]
            if np.linalg.norm(shift) > 1e-9:
                P = VR._fade(P, shift)
        out.append(np.c_[lift_clear(P, np.maximum(rad, TUBE_MIN_RADIUS_MM), router), rad])
    return out


def lift_clear(P: np.ndarray, R: np.ndarray, router: "VR.Router") -> np.ndarray:
    """One centre line (radii R) out of router's solids to R + PATH_MM, its first point held: each round every point
    still nearer than that is pushed out along the field's gradient by what it lacks (plus 0.05 mm), the push spread
    along the line with a Gaussian (vessel_route.NET_SIGMA_MM; where several points push, their weighted mean), at most
    vessel_route.NET_STEP_MM a round, as vessel_route.push_stations moves a tube's cross-sections; so the line moves
    as a whole near where it lacked room and stays as smooth as it was. Up to LIFT_ROUNDS rounds, a point moved at most
    LIFT_CAP_MM. Elsewhere the line stays exactly where it was (a displacement under 1e-3 mm is dropped). (Router.clear, which re-draws such
    a stretch along a path on its grid, left the posterior cerebral artery's stretches round the crus kinked: 21
    degrees per mm at the median where the model's line bends 4, its smoothing stopping at the clearance.)"""
    D = np.zeros_like(P)
    h = router.step
    sig = VR.NET_SIGMA_MM / max(float(np.median(np.linalg.norm(np.diff(P, axis=0), axis=1))), 1e-6)
    for _ in range(LIFT_ROUNDS):
        X = P + D
        need = router.at(router.sd_h, X) + R + VR.PATH_MM
        bad = np.nonzero(need > 0)[0]
        bad = bad[bad > 0]
        if not len(bad):
            break
        g = np.stack([router.at(router.sd_h, X[bad] + h * e) - router.at(router.sd_h, X[bad] - h * e) for e in np.eye(3)], 1)
        g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
        spike, mask = np.zeros_like(P), np.zeros(len(P))
        spike[bad] = -g * (need[bad, None] + 0.05)
        mask[bad] = 1.0
        # the pushes spread along the line (a Gaussian; where several points push, their weighted mean), at most
        # NET_STEP_MM a round
        peak = 1.0 / (np.sqrt(2 * np.pi) * sig)
        inc = ndimage.gaussian_filter1d(spike, sig, axis=0, mode="constant") / np.maximum(
            ndimage.gaussian_filter1d(mask, sig, mode="constant"), peak)[:, None]
        ln = np.linalg.norm(inc, axis=1, keepdims=True)
        D += inc * np.minimum(1.0, VR.NET_STEP_MM / np.maximum(ln, 1e-12))
        D[0] = 0.0
        ln = np.linalg.norm(D, axis=1, keepdims=True)
        D *= np.minimum(1.0, LIFT_CAP_MM / np.maximum(ln, 1e-12))
    D[np.linalg.norm(D, axis=1) < 1e-3] = 0.0
    return P + D


def exits(runs: list[np.ndarray], surf: Surface, min_out: float = 8.0) -> list[np.ndarray]:
    """Where a nerve's centre lines leave the brainstem: crossings of the surface after which the line stays outside
    for at least min_out mm (loops near the fourth ventricle's floor are skipped)."""
    found = []
    for r in runs:
        p = r[:, :3]
        if len(p) < 2:
            continue
        ins = surf.inside(p)
        seg = np.r_[0.0, np.linalg.norm(np.diff(p, axis=0), axis=1)]
        for i in np.nonzero(ins[:-1] != ins[1:])[0]:
            # the outside side of the crossing and how far the line stays out
            if ins[i]:
                j, step = i + 1, 1
            else:
                j, step = i, -1
            run_len = 0.0
            k = j
            while 0 <= k < len(p) and not ins[k]:
                run_len += seg[k] if step > 0 else seg[k + 1] if k + 1 < len(p) else 0
                k += step
            if run_len >= min_out:
                found.append((p[i] + p[i + 1]) / 2)
    return found


# ---------------------------------------------------------------- AAN
def aan_affine(img) -> np.ndarray:
    """The AAN 2.0 file's affine, moved by AAN_X_SHIFT_MM along x."""
    a = np.array(img.affine, float)
    a[0, 3] += AAN_X_SHIFT_MM
    return a


def label_surface(mask: np.ndarray, aff: np.ndarray, faces: int = 3000):
    """Surface of a 1 mm label, resampled linearly to AAN_STEP_MM first (small nuclei keep their shape), smoothed
    lightly; a thin label that the smoothing would shrink below AAN_MIN_VOLUME_SHARE of its volume is surfaced
    unsmoothed, or at a lower level, and the build stops if it is lost even so."""
    ijk = np.argwhere(mask)
    lo = nib.affines.apply_affine(aff, ijk.min(0) - 2)
    hi = nib.affines.apply_affine(aff, ijk.max(0) + 2)
    lo, hi = np.minimum(lo, hi), np.maximum(lo, hi)
    ax = [np.arange(lo[k], hi[k] + 1e-6, AAN_STEP_MM) for k in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing="ij"), -1)
    src = nib.affines.apply_affine(np.linalg.inv(aff), G.reshape(-1, 3)).T
    vol = ndimage.map_coordinates(mask.astype(np.float32), src, order=1).reshape(G.shape[:3])
    a2 = np.diag([AAN_STEP_MM] * 3 + [1.0])
    a2[:3, 3] = lo
    want = len(ijk) * abs(float(np.linalg.det(aff[:3, :3])))
    for sigma, level in ((0.8, 0.5), (0.0, 0.5), (0.0, 0.35)):
        m = isosurface(vol, a2, level, sigma, faces)
        if abs(float(m.volume)) >= AAN_MIN_VOLUME_SHARE * want:
            break
    else:
        raise SystemExit(f"AAN label of {want:.0f} mm³: its surface holds {abs(float(m.volume)):.1f} mm³ at best")
    return np.asarray(m.vertices), np.asarray(m.faces)


# ---------------------------------------------------------------- a structure's file and manifest entry
def structure(sid: str, name: str, mtype: str, token: str, nodes: list[dict], derivation: str, *, dataset="zanatomy", **extra) -> dict:
    """Write a structure's GLB into the build folder and return its manifest entry."""
    nodes = [n for n in nodes if len(n["indices"])]
    if not nodes:
        raise SystemExit(f"{sid}: no geometry")
    write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
    cent = {n["name"]: np.asarray(n["positions"]).mean(0).round(2).tolist() for n in nodes}
    for sd in ("L", "R"):
        cent.setdefault(sd, cent.get("R" if sd == "L" else "L"))
    placed = extra.pop("placed_from", [])      # the datasets its place was taken from, besides its own
    cits, urls = cite([k for d in [dataset, *placed] for k in DATASETS[d]["cite"]])
    if placed:
        extra["placedFrom"] = placed
    return {"id": sid, "name": name, "aliases": extra.pop("aliases", []), "type": mtype,
            "file": f"assets/{KIND}/{sid}.glb", "bytes": 0, "colour": colour(token), "dataset": dataset,
            "source": DATASETS[dataset]["name"], "licence": DATASETS[dataset]["licence"],
            "citation": cits, "citationUrls": urls, "refIds": [], "derivation": derivation,
            "centroid": {"L": cent["L"], "R": cent["R"]}, **extra}


def dataset_infos() -> dict:
    """The manifest's record of each dataset."""
    return {k: {"name": d["name"], "licence": d["licence"], "url": d["url"], "note": d["note"], "attribution": d["attribution"],
                "citation": cite(d["cite"])[0], "citationUrls": cite(d["cite"])[1]} for k, d in DATASETS.items()}


# ---------------------------------------------------------------- tracts of the HCP-YA atlas
HCP_DERIVATION = ("The streamlines of the atlas's bundle for this tract ({L} on the left, {R} on the right: all but those "
                  "shorter than 10 mm), resampled to 1 mm. Down to z = -13 mm they are drawn where the atlas has them, in its own "
                  "ICBM-152 space, without a shift onto this section's ICBM 2009b template. Below that they are led, by z = -34 mm in "
                  "full, to where {where}, each keeping its place in the bundle (brainstem_positions.py). {end} On-screen "
                  "density is the atlas's count of streamlines, not a measure of the tract's size.")
HCP_ENDS = "They end where the atlas's grid does, near z = -50 mm, so the tract is not drawn through the medulla."
HCP_PLACED = {   # id -> (where, how it ends, the datasets its place is from)
    "bs_t_mlf": ("Rushmore 2020 has the tract", HCP_ENDS, RUSH),
    "bs_t_ctt": ("NextBrain and Rushmore 2020 have the tract", HCP_ENDS, NB_RUSH),
    "bs_t_stt": ("NextBrain has the tract; in the medulla they are laid by rule under the side surface, behind the olive: approximate",
                 "The atlas's grid ends near z = -50 mm, and {short} end above z = {near:g} mm: below its own end each streamline's course is "
                 "drawn, not tracked, down to z = -62 to -65 mm.", NB_RUSH),
    "bs_t_ll": ("NextBrain and Rushmore 2020 have the tract", "Those that run on to the atlas's grid's end, near z = -50 mm, are cut at "
                "z = -42.5 to -45.5 mm, where Rushmore 2020's plates last outline the tract: {cut}. {own}", NB_RUSH),
}


def ends_said(sides: dict) -> dict[str, str | float]:
    """What a moved tract's lower ends (BP.lower_ends, both sides) give its derivation: how many of the atlas's
    streamlines stop short of its lower edge, how many are cut, and those that end where the atlas has them."""
    short, cut, own = [], [], []
    for sd, side in (("L", "left"), ("R", "right")):
        e, n = sides[sd]["lowerEnds"], sides[sd]["streamlines"]
        short.append(f"{e['atlasShort']} of its {n} streamlines on the {side}")
        c = e.get("cut", {"streamlines": 0})["streamlines"]
        cut.append(f"all {n} on the {side}" if c == n else f"{c} of the {n} on the {side}")
        if "own" in e:
            lo, hi = e["own"]["zMm"]
            own.append(f"The other {e['own']['streamlines']} on the {side} end at z = {hi:g} to {lo:g} mm, as in the atlas.")
    return {"near": BP.ATLAS_END_Z, "short": " and ".join(short), "cut": " and ".join(cut), "own": " ".join(own)}


def hcp_volume(stem: str, sd: str) -> tuple[np.ndarray, np.ndarray]:
    """One tract's volume of the HCP-YA atlas (a side): its voxels and the affine; the file checked against the md5
    the Zenodo record lists."""
    f = HCP_DIR / f"{stem}_{sd}.nii.gz"
    if not f.exists():
        raise SystemExit(f"{f} missing: the HCP-YA tractography atlas's NIfTI files, https://doi.org/10.5281/zenodo.3627772")
    if hashlib.md5(f.read_bytes()).hexdigest() != HCP_MD5[f"{stem}_{sd}"]:
        raise SystemExit(f"{f}: not the file the Zenodo record lists (md5)")
    img = nib.load(f)
    # the atlas's grid: 1 mm, its lowest layer of voxels centred on z = -50 mm (so the grid ends at z = -50.5 mm)
    if not (np.allclose(np.abs(np.diag(img.affine)[:3]), 1.0) and np.isclose(img.affine[2, 3], -50.0)):
        raise SystemExit(f"{f}: not on the atlas's grid ({img.affine.tolist()})")
    return np.asarray(img.dataobj) > 0, img.affine


def hcp_streamlines(abbr: str, sd: str, grid: tuple[int, ...]) -> tuple[list[np.ndarray], int, np.ndarray]:
    """One tract's streamlines of the HCP-YA atlas (a side), in the atlas's millimetres, how many the file holds, and
    the half voxel (mm) they were moved by.

    The file is a TrackVis one written by DSI Studio on the atlas's grid (the volumes' grid: checked). nibabel reads a
    TrackVis file's points as measured from the corner of the first voxel, as the format has it; these files give
    them from that voxel's centre, so every point is moved by half a voxel. Read that way, every point that lies in
    the atlas's grid lies in the atlas's own volume of the tract (tract_fit's inOwnVolumeShare, held to 0.99 by
    validate); as nibabel reads them, 68 to 94 % did (cornerReadShare). Streamlines of a single point or shorter than
    HCP_MIN_LENGTH_MM are left out."""
    f = HCP_DIR / "tracks" / f"{abbr}_{sd}.trk.gz"
    if not f.exists():
        raise SystemExit(f"{f} missing: the HCP-YA tractography atlas's streamline files (fetch_sources.py; https://brain.labsolver.org/hcp_trk_atlas.html)")
    raw = f.read_bytes()
    if hashlib.md5(raw).hexdigest() != HCP_TRK_MD5[f"{abbr}_{sd}"]:
        raise SystemExit(f"{f}: not the file downloaded on 18 November 2026 (md5)")
    trk = nib.streamlines.TrkFile.load(io.BytesIO(gzip.decompress(raw)), lazy_load=False)
    hd = trk.header
    if tuple(int(d) for d in hd["dimensions"]) != tuple(grid) or not np.allclose(hd["voxel_sizes"], 1.0) or bytes(hd["voxel_order"]).strip(b"\x00") != b"LPS":
        raise SystemExit(f"{f}: not on the atlas's grid ({hd['dimensions']}, {hd['voxel_sizes']}, {hd['voxel_order']})")
    half = np.asarray(hd["voxel_to_rasmm"], float)[:3, :3] @ np.full(3, 0.5)
    sls = [np.asarray(sl, float) + half for sl in trk.streamlines]
    keep = [sl for sl in sls if len(sl) >= 2 and np.linalg.norm(np.diff(sl, axis=0), axis=1).sum() >= HCP_MIN_LENGTH_MM]
    return keep, len(sls), half


def tract_sits(lines: list[np.ndarray], surf: Surface, csf: Surface, t2) -> dict:
    """How streamlines (a point per HCP_STEP_MM, so a share of points is a share of length) sit on this section's
    template: their number, extent along z and lengths (the shortest, the median and the longest); how many points lie
    at the fitted brainstem's levels (below its upper end; the tracts run on into the diencephalon), the share of those
    inside the fitted brainstem, the share more than 1 mm outside it and the farthest (mm), the share inside the model's
    fourth ventricle or aqueduct; and, against the T2 template itself (independent of the fit), the share of all points
    that are fluid there."""
    from brainstem_fit import FLUID_LEVEL
    P = np.vstack(lines)
    length = np.array([np.linalg.norm(np.diff(sl, axis=0), axis=1).sum() for sl in lines])
    at = P[P[:, 2] <= surf.V[:, 2].max()]
    out = surf.outside_mm(at)
    return {
        "streamlines": int(len(lines)), "points": int(len(P)),
        "zMm": [round(float(P[:, 2].min()), 1), round(float(P[:, 2].max()), 1)],
        "lengthMm": [round(float(length.min()), 1), round(float(np.median(length)), 1), round(float(length.max()), 1)],
        "atBrainstemLevels": int(len(at)),
        "insideShare": round(float(surf.inside(at).mean()), 3),
        "outsideOver1mmShare": round(float((out > 1).mean()), 3), "outsideMaxMm": round(float(out.max()), 1),
        "inVentricleShare": round(float(csf.inside(at).mean()), 3),
        "fluidShare": round(float((t2(P) >= FLUID_LEVEL).mean()), 3),
    }


def tract_fit(lines: list[np.ndarray], drawn: list[np.ndarray], held: int, half: np.ndarray, mask: np.ndarray, aff: np.ndarray,
              surf: Surface, csf: Surface, t2, solids: "BP.Solids") -> dict:
    """How one side of an HCP-YA tract sits on this section's template (tract_sits): as drawn, and under "asAtlas" as the
    atlas has it, in ICBM-152 space as FSL's FA template has it, before brainstem_positions.py moved it. Of the drawn
    streamlines also their lower ends against the atlas's ("lowerEnds": BP.lower_ends) and what lies where the move is complete ("moved": below BP.Z_TARGET, on the 0.25 mm grid the move is
    made on, how far outside the brainstem the outermost point lies (mm, negative: inside it), the distance of the
    nearest point from the ventricle, the lowest and highest lower end). And the check of the file's coordinates, on
    the atlas's own streamlines: how many the file holds, the share of the points inside the atlas's grid that lie in
    the atlas's own volume of the tract, the same share had the points been read from the voxel's corner (without
    hcp_streamlines' half voxel), and the share below the grid."""
    P = np.vstack(lines)

    def own(Q: np.ndarray) -> tuple[np.ndarray, float]:
        ijk = np.rint(nib.affines.apply_affine(np.linalg.inv(aff), Q)).astype(int)
        ok = np.all((ijk >= 0) & (ijk < mask.shape), axis=1)
        return ijk, float(mask[tuple(ijk[ok].T)].mean())
    ijk, in_own = own(P)
    even = [resample(sl, HCP_STEP_MM) for sl in drawn]
    low = np.vstack(even)
    low = low[low[:, 2] < BP.Z_TARGET]
    ends = [float(sl[:, 2].min()) for sl in drawn]
    return {
        **tract_sits(even, surf, csf, t2), "sourceStreamlines": int(held),
        "moved": {"belowZMm": BP.Z_TARGET, "points": int(len(low)), "outsideMaxMm": round(float(solids.outside_mm(low).max()), 2),
                  "ventricleNearestMm": round(float(BP.sample(solids.ventricle, low).min()), 2),
                  "lowerEndZMm": [round(min(ends), 1), round(max(ends), 1)]},
        "lowerEnds": BP.lower_ends(lines, drawn),
        "asAtlas": tract_sits(lines, surf, csf, t2),
        "inOwnVolumeShare": round(in_own, 3), "cornerReadShare": round(own(P - half)[1], 3),
        "belowGridShare": round(float((ijk[:, 2] < 0).mean()), 3),
    }


def line_node(side: str, lines: list[np.ndarray], held: int) -> dict:
    """Streamlines as one glTF node of line segments (as build.py's line_nodes writes the white-matter tracts)."""
    idx, off = [], 0
    for sl in lines:
        k = len(sl)
        idx.append(np.column_stack([np.arange(off, off + k - 1), np.arange(off + 1, off + k)]))
        off += k
    return {"name": side, "positions": np.vstack(lines), "normals": None, "indices": np.vstack(idx), "mode": LINES,
            "extras": {"streamlines": len(lines), "sourceStreamlines": held}}


def tract_surface(parts: dict[str, tuple[np.ndarray, np.ndarray]], crus: dict[str, tuple[np.ndarray, np.ndarray]]) -> Surface:
    """The brainstem the HCP-YA tracts are measured against (tract_fit): the six halves and, PROVISIONALLY (December
    2026, for the owner to confirm), the crus, which is drawn as part of the brainstem. Once the crus was fitted, the
    midbrain's face under it moved in and the spinothalamic tract's top (right) lay 5.5 mm outside the six halves
    alone (limit 5.0), 4.8 mm outside them with the crus. To go back: return Surface(parts)."""
    return Surface({**parts, **crus})


def hcp_tracts(surf: Surface, csf_meshes: dict[str, tuple[np.ndarray, np.ndarray]], solids: "BP.Solids") -> tuple[list[dict], dict]:
    """The four tracts of the HCP-YA atlas: each side's streamlines, moved below the midbrain to where anatomical atlases
    have the tracts (BP.move_tract; written to the build folder as line segments), their manifest entries, and how each
    side sits on this template (tract_fit)."""
    t2 = template_t2()
    csf = Surface(csf_meshes)
    items, report = [], {}
    for sid, name, abbr, stem, token in HCP_TRACTS:
        nodes, sides = [], {}
        for sd in ("L", "R"):
            mask, aff = hcp_volume(stem, sd)
            raw, held, half = hcp_streamlines(abbr, sd, mask.shape)
            lines = [resample(sl, HCP_STEP_MM) for sl in raw]
            if (np.vstack(lines)[:, 0].mean() < 0) != (sd == "L"):
                raise SystemExit(f"{abbr}_{sd}: on the other side of the midline")
            drawn = BP.move_tract(sid, lines, sd, solids)
            nodes.append(line_node(sd, drawn, held))
            sides[sd] = tract_fit(lines, drawn, held, half, mask, aff, surf, csf, t2, solids)
        report[sid] = sides
        n = {sd: sides[sd]["streamlines"] for sd in sides}
        where, end, placed = HCP_PLACED[sid]
        items.append(structure(sid, name, "tract", token, nodes, HCP_DERIVATION.format(**n, where=where, end=end.format(**ends_said(sides))), dataset="hcp842",
                               placed_from=placed, category="tract", abbr=abbr,
                               aliases=[abbr], role="tract", streamlines=n, sourceStreamlines={sd: sides[sd]["sourceStreamlines"] for sd in sides}))
    return items, report


def aan_structures() -> list[tuple[tuple, dict]]:
    """The arousal network's nuclei (AAN 2.0) as arguments for structure(): surfaces of its labels, moved by
    AAN_X_SHIFT_MM, the midline ones cut at x = 0."""
    img = nib.load(AAN_FILE)
    lab = np.asarray(img.dataobj).astype(int)
    aff = aan_affine(img)
    aan_d = ("Surface of the AAN 2.0 label (MNI152, 1 mm), resampled linearly to 0.5 mm and smoothed lightly (sigma 0.4 mm; "
             f"a thin label less, so that its surface keeps at least {AAN_MIN_VOLUME_SHARE:.0%} of its volume), moved "
             f"{abs(AAN_X_SHIFT_MM):g} mm to the {'left' if AAN_X_SHIFT_MM < 0 else 'right'}: every label of the atlas is "
             "mirror-symmetric about x = +0.5 mm, half a voxel off the template's midline.")
    out = []
    for code, (name, abbr) in AAN_MIDLINE.items():
        v, t = label_surface(lab == code, aff)
        out.append(((f"bs_aan_{abbr.lower()}", name, "nucleus", "bsAan", split_nodes(v, t),
                     "Cut at the midline (x = 0) into left and right halves. " + aan_d),
                    {"dataset": "aan", "category": "aan", "abbr": abbr, "aliases": [abbr], "layer": "nuclei"}))
    for k, (name, abbr) in AAN_PAIRED.items():
        nodes = [node(sd, *label_surface(lab == code, aff)) for sd, code in (("L", 7300 + k), ("R", 7400 + k))]
        out.append(((f"bs_aan_{abbr.lower()}", name, "nucleus", "bsAan", nodes, aan_d),
                    {"dataset": "aan", "category": "aan", "abbr": abbr, "aliases": [abbr], "layer": "nuclei"}))
    return out


def aan_in_ventricle(ventricle: tuple[np.ndarray, np.ndarray]) -> dict:
    """How much of each arousal network nucleus (placed as aan_affine places it) lies inside the model's fourth
    ventricle: the largest share and whose."""
    vent = Surface({"Fourth ventricle": ventricle})
    vmask, vlo, vstep = vent._solid_mask()
    vent._solid = (vmask, vlo, vstep)
    aimg = nib.load(AAN_FILE)
    lab = np.asarray(aimg.dataobj).astype(int)
    aff = aan_affine(aimg)
    in_vent = {}
    for abbr, codes in [(a, [c]) for c, (_, a) in AAN_MIDLINE.items()] + [(a, [7300 + k, 7400 + k]) for k, (_, a) in AAN_PAIRED.items()]:
        P = nib.affines.apply_affine(aff, np.argwhere(np.isin(lab, codes)))
        in_vent[abbr] = round(float(vent.inside(P).mean()), 3) if len(P) else 0.0
    worst = max(in_vent, key=lambda k: in_vent[k])
    return {"aanInVentricleMaxShare": in_vent[worst], "aanInVentricleWorst": worst}


def aqueduct_axis(ex: dict) -> tuple[np.ndarray, np.ndarray]:
    """The model's aqueduct, in its own coordinates: its middle and its long axis (pointing up)."""
    A = np.array(ex["meshes"]["Aqueduct of midbrain"]["verts"], float)
    c = A.mean(0)
    ax = np.linalg.svd(A - c, full_matrices=False)[2][0]
    return c, (ax if ax[2] > 0 else -ax)


def nuclei_rise(ex: dict) -> np.ndarray:
    """How far RAISED_NUCLEI are moved, in the model's own coordinates: along its aqueduct, by what brings the oculomotor
    nucleus's centre level with the superior colliculus's (both sides' meshes together)."""
    _, ax = aqueduct_axis(ex)
    centre = lambda base: np.vstack([np.array(ex["meshes"][base + suf]["verts"], float) for suf in (".l", ".r")]).mean(0)
    return float((centre("Superior colliculus") - centre("Nucleus of oculomotor nerve")) @ ax) * ax


def cn_nucleus(ex: dict, F, base: str, sid: str, cn: int) -> tuple[dict, dict]:
    """A cranial nerve nucleus's item (its file written) and its vertices as drawn, by mesh name: the model's, fitted, or
    for those of BP.NUCLEI the one moved or drawn anew (the left built, the right its mirror image)."""
    rise = nuclei_rise(ex) if base in RAISED_NUCLEI else None
    nodes, fitted = [], {}
    for sd, suf in (("L", ".l"), ("R", ".r")):
        m = ex["meshes"][base + suf]
        v = F(np.array(m["verts"], float) + rise) if rise is not None else F(m["verts"])
        fitted[base + suf] = v
        t = orient(v, np.array(m["tris"]))
        if len(t) < 4:
            continue
        nodes.append(node(sd, v, t))
    shared = {"cranialNerves": SHARED_NUCLEI[sid]} if sid in SHARED_NUCLEI else {}
    note = RAISED_NOTE.format(mm=round(float(np.linalg.norm(rise)), 1)) if rise is not None else ""
    derivation = ("The Z-Anatomy model's nucleus (a simple shape standing for its position and extent), fitted into MNI space "
                  "with the brainstem: approximate." + note)
    moved, placed, dataset = (float(np.linalg.norm(rise)) if rise is not None else None), [], "zanatomy"
    if sid in BP.NUCLEI:
        (v, t), moved = BP.nucleus(sid, (fitted[base + ".l"], np.array(ex["meshes"][base + ".l"]["tris"])))
        fitted = {base + ".l": v, base + ".r": v * BP.MIRROR}
        nodes = both_sides(v, t)
        text, where, placed = MOVED_NUCLEI[sid]
        said = text.format(mm=round(moved, 1), where=where)
        derivation = said if text is REDRAWN_NOTE else derivation + said      # (nothing of the model's shape is left in one drawn anew)
        if sid == VESTIBULAR:
            dataset, placed = placed[0], placed[1:]      # the shape itself is made from the atlas's labels
    return structure(sid, base, "nucleus", "bsNucleus", nodes, derivation, dataset=dataset, category="cnNucleus", cranialNerve=cn,
                     fitted=True, layer="nuclei", placed_from=placed, **({"movedMm": round(moved, 1)} if moved is not None else {}), **shared), fitted


def both_sides(v: np.ndarray, t: np.ndarray) -> list[dict]:
    """A left mesh and its mirror image."""
    return [node("L", v, t), node("R", v * BP.MIRROR, t[:, ::-1])]


def spinal_trigeminal(facial_nerve: dict, solids: "BP.Solids") -> dict:
    """The spinal trigeminal tract and nucleus's item (BP.spinal_trigeminal), clear of the facial nerve as drawn (its
    left node)."""
    v, t = BP.spinal_trigeminal(solids, (facial_nerve["positions"], facial_nerve["indices"]))
    return structure(SPINAL_TRIGEMINAL, "Spinal trigeminal tract and nucleus", "nucleus", "bsNucleus", both_sides(v, t),
                     SPINAL_TRIGEMINAL_DERIVATION, dataset="nextbrain", category="cnNucleus", cranialNerve=5,
                     cranialNerves=SHARED_NUCLEI[SPINAL_TRIGEMINAL], layer="nuclei")


# ---------------------------------------------------------------- nerves and arteries: tubes
def fitted_runs(ex: dict, F, surf: Surface, names: list[str], reach: float) -> dict[str, list[np.ndarray]]:
    """The fitted centre lines (x, y, z, radius) of the model's lines of these names, by side, kept to `reach` mm outside
    the brainstem: the contiguous pieces within it."""
    per: dict[str, list[np.ndarray]] = {"L": [], "R": []}
    for n in names:
        ln = ex["lines"].get(n)
        if ln is None:
            continue
        for r in ln["runs"]:
            r = np.array(r, float)
            p = F(r[:, :3])
            d, _ = surf.nearest(p)
            keep = surf.inside(p) | (d <= reach)
            rad = r[:, 3] * F.s
            # contiguous pieces within reach
            start = None
            for i in range(len(p) + 1):
                if i < len(p) and keep[i]:
                    start = i if start is None else start
                elif start is not None:
                    if i - start >= 2:
                        piece = np.c_[p[start:i], rad[start:i]]
                        side = "L" if piece[:, 0].mean() < 0 else "R"
                        per[side].append(piece)
                    start = None
    return per


def tube_nodes(per: dict[str, list[np.ndarray]]) -> list[dict]:
    """Each side's runs as tubes in one node; `tubes`: where each lies in it (its first vertex, rings and corners a ring:
    skullbase_build.tube writes the rings, then the two end caps)."""
    out = []
    for sd, runs in per.items():
        vs, ns, ts, tubes, off = [], [], [], [], 0
        for r in runs:
            v_, n_, t_ = tube(r)
            if not len(t_):
                continue
            sides = (len(v_) - 2 - len(t_) // 2) // 2      # (rings x sides + 2 x (sides + 1) vertices, 2 x rings x sides triangles)
            vs.append(v_); ns.append(n_); ts.append(t_ + off)
            tubes.append((off, len(t_) // (2 * sides), sides))
            off += len(v_)
        if ts:
            out.append({"name": sd, "positions": np.vstack(vs), "normals": np.vstack(ns), "indices": np.vstack(ts), "mode": TRIANGLES, "tubes": tubes})
    return out


def artery_runs(ex: dict, F, surf: Surface, base: str, field: SolidField) -> dict[str, list[np.ndarray]]:
    """An artery's fitted centre lines (x, y, z, radius) by side, as drawn: those of ROUTED_ARTERIES kept out of the
    brainstem's solids; the basilar artery, one midline vessel, with the right side."""
    names = [base] if base == "Basilar artery" else [base + ".l", base + ".r"]
    per = fitted_runs(ex, F, surf, names, ARTERY_REACH_MM)
    if base == "Basilar artery":
        per = {"R": per["L"] + per["R"], "L": []}
    if base in ROUTED_ARTERIES:
        router = field.router()
        per = {sd: route_runs(runs, router) for sd, runs in per.items()}
    return per


def third_nerve_fit(per: dict[str, list[np.ndarray]], nodes: dict[str, dict], bodies: dict[str, tuple[np.ndarray, np.ndarray]],
                    arteries: dict[str, dict[str, list[np.ndarray]]]) -> dict:
    """The oculomotor nerve as drawn anew (`nodes`), per side, against the model's own (`per`, its fitted runs), the
    brainstem's solids (`bodies`: fitted meshes by their Z-Anatomy names; exact distances, mesh_distance, not BP.Solids,
    whose grid ends below this nerve) and the arteries as drawn (their runs):
      keptVertices, keptTriangles   of the model's rings from the joint outwards and their end cap, those in the new node
                                    with the very same numbers (vertices: position and normal); ofVertices, ofTriangles: how many there are
      exitMm           where the middle strand's centre line leaves the brainstem
      crossings        how often each centre line passes the surface (middle strand and trunk, rostral, caudal, twig)
      insideMm         how long each runs inside
      underSurfaceMm   the least depth of a strand's or the twig's outer side under the surface, until THIRD_BEFORE_MM before it leaves
      clearMm          the least room between the trunk and the brainstem, from THIRD_AFTER_MM beyond the exit
      peduncleMm       the least distance of any of its vertices from the peduncle (negative: inside it)
      midlineMm        the least distance of any of its vertices from the midline
      arteriesMm       the least room between it and each artery, tube to tube, from the exit outwards"""
    out = {}
    for model in tube_nodes(per):
        sd, nd = model["name"], nodes[model["name"]]
        sg = -1 if sd == "L" else 1
        tubes = BP.tubes_of(model, sg)
        changes, _ = BP.third_nerve(tubes)
        # what the join keeps of the model's first tube
        rows = lambda n: [r.tobytes() for r in np.c_[n["positions"], n["normals"]]]  # noqa: E731
        a, b = rows(model), rows(nd)
        ids = np.r_[tubes[0].ids[changes[0]["ring"]:].ravel(), tubes[0].caps[-1]]
        outer = tubes[0].t[np.isin(tubes[0].t, ids).all(1)]
        have, faces = set(b), {tuple(sorted((b[i], b[j], b[k]))) for i, j, k in nd["indices"]}
        # its centre lines, each from the nucleus outwards
        flip = np.array([-sg, 1.0, 1.0])
        lines = [(changes[0]["path"][::-1] * flip, changes[0]["r"][::-1])]
        lines += [(c["path"] * flip, np.full(len(c["path"]), c["r"])) for c in changes if "tube" not in c]
        own = [m for n, m in bodies.items() if n.rsplit(".", 1)[0] in SOLIDS and n.endswith("." + sd.lower())]
        crossings, inside, under = [], [], []
        for i, (line, r) in enumerate(lines):
            p, u, r = dense(line, r)
            d = np.min([mesh_distance(p, *m) for m in own], 0)
            at = np.nonzero((d[:-1] < 0) != (d[1:] < 0))[0]
            crossings.append(len(at))
            inside.append(round(float((d < 0).sum() * u[1]), 1))
            left = u[at[0]] if len(at) else np.inf
            under.append((-d - r)[u < left - THIRD_BEFORE_MM].min())
            if i == 0:
                if not len(at):
                    raise SystemExit(f"oculomotor nerve {sd}: its trunk never leaves the brainstem")
                k = at[0]
                leaves = p[k] + d[k] / (d[k] - d[k + 1]) * (p[k + 1] - p[k])
                clear = (d - r)[u > left + THIRD_AFTER_MM].min()
                trunk, tr = np.vstack([p[u > left], tubes[0].c[changes[0]["ring"]:] * flip]), np.r_[r[u > left], tubes[0].r[changes[0]["ring"]:]]
        near = {}
        for name in THIRD_ARTERIES:
            c, r = (np.concatenate(x) for x in zip(*(dense(q[:, :3], np.maximum(q[:, 3], TUBE_MIN_RADIUS_MM))[::2] for q in arteries[name][sd])))
            near[name] = round(float((np.linalg.norm(trunk[:, None] - c[None], axis=2) - r[None] - tr[:, None]).min()), 2)
        out[sd] = {
            "keptVertices": sum(a[i] in have for i in ids), "ofVertices": len(ids),
            "keptTriangles": sum(tuple(sorted((a[i], a[j], a[k]))) in faces for i, j, k in outer), "ofTriangles": len(outer),
            "exitMm": np.round(leaves, 1).tolist(), "crossings": crossings, "insideMm": inside,
            "underSurfaceMm": round(float(min(under)), 2), "clearMm": round(float(clear), 2),
            "peduncleMm": round(float(mesh_distance(nd["positions"], *bodies["Base of peduncle." + sd.lower()]).min()), 2),
            "midlineMm": round(float((sg * nd["positions"][:, 0]).min()), 2), "arteriesMm": near}
    return out


def source_entry(found: list[np.ndarray]) -> np.ndarray:
    """Where the source model's oculomotor nerve leaves the front of the midbrain's mesh, of its exits (exits()) on one side.
    That mesh is without the cerebral peduncle, and the nerve enters the peduncle there: it comes out of the peduncle's
    front 5.1 mm further on, 7.4 mm from the midline."""
    front = [p for p in found if p[1] > -22]
    if not front:
        raise SystemExit("Oculomotor nerve (III): no exit point")
    return np.array(front[0])


def nerve_item(base: str, cn: int, per: dict[str, list[np.ndarray]], solids: "BP.Solids") -> tuple[dict, dict, dict]:
    """A cranial nerve's item (its file written), its nodes by side, and for the nerves of BP.NERVES, whose course inside
    the brainstem is laid anew, what became of the model's tubes (nerve_kept). (BP.THIRD, drawn anew outside it too, is
    measured on its own: third_nerve_fit.)"""
    nodes, kept, short = tube_nodes(per), {}, base.lower().split(" nerve")[0]
    note = "Its course inside the brainstem is the model's: approximate."
    if short in BP.NERVES:
        model, nodes = nodes, BP.move_nerve(short, nodes, solids)
        kept = {a["name"]: nerve_kept(a, b, solids) for a, b in zip(model, nodes)}
        note = (f"Its course inside the brainstem is laid anew: {NERVE_NOTE[short]}; approximate. Outside the brainstem it is "
                "unchanged (brainstem_positions.py).")
    if short == BP.THIRD:
        nodes, note = BP.move_nerve(short, nodes, solids), THIRD_NOTE
    item = structure("bs_cn_" + re.sub(r"[^a-z]+", "_", base.lower().split(" (")[0]).strip("_"), base, "tube", "sbNerve", nodes,
                     "Tube around the Z-Anatomy nerve's centre line (radius as the model draws it, at least "
                     f"{TUBE_MIN_RADIUS_MM} mm), fitted into MNI space with the brainstem; kept to {NERVE_REACH_MM:.0f} mm outside the "
                     "brainstem. " + note, category="nerve", cranialNerve=cn, fitted=True, placed_from=NERVE_FROM.get(short, []))
    return item, {n["name"]: n for n in nodes}, kept


def nerve_kept(model: dict, nd: dict, solids: "BP.Solids") -> dict:
    """A nerve's node with its inner course laid anew against the model's tubes: how many of the model's vertices and
    triangles lie outside the brainstem (BP.Solids.outside_mm), how many of those are in the new node with the very same numbers
    (position and normal), and how many vertices are new and the farthest any lies outside the brainstem (mm)."""
    def rows(n: dict) -> list[bytes]:
        return [r.tobytes() for r in np.c_[n["positions"], n["normals"]]]
    a, b = rows(model), rows(nd)
    out = solids.outside_mm(model["positions"]) > 0
    have, had = set(b), set(a)
    faces = {tuple(sorted((b[i], b[j], b[k]))) for i, j, k in nd["indices"]}
    outer = model["indices"][out[model["indices"]].all(1)]
    new = np.array([r not in had for r in b])
    return {"outsideVertices": int(out.sum()), "outsideVerticesKept": sum(a[i] in have for i in np.nonzero(out)[0]),
            "outsideTriangles": int(len(outer)), "outsideTrianglesKept": sum(tuple(sorted((a[i], a[j], a[k]))) in faces for i, j, k in outer),
            "newVertices": int(new.sum()), "newOutsideMm": round(max(0.0, float(solids.outside_mm(nd["positions"][new]).max())), 2)}


def nuclei_only() -> int:
    """Redo the nuclei of the third and fourth nerves (RAISED_NUCLEI) in the manifest as built, leaving every other
    structure and file as it is (a full build rewrites other surfaces with small differences).

      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py nuclei
      node pipeline/compress.mjs brainstem bs_n_oculomotor.glb bs_n_edinger_westphal.glb bs_n_trochlear.glb
      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py finalize
    """
    ex = json.loads(EXPORT.read_text())
    F = Fitted(ex)
    BUILD.mkdir(parents=True, exist_ok=True)
    built = {}
    for base, sid, cn in CN_NUCLEI:
        if base in RAISED_NUCLEI:
            built[sid], _ = cn_nucleus(ex, F, base, sid, cn)
    p = GEN / "bs-manifest.json"
    m = json.loads(p.read_text())
    n = 0
    for i, it in enumerate(m["structures"]):
        if it["id"] in built:
            m["structures"][i] = built[it["id"]]
            n += 1
    if n != len(built):
        raise SystemExit(f"nuclei: {n} of {len(built)} found in the manifest")
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    print(f"brainstem: {n} nuclei redone, moved {np.round(nuclei_rise(ex), 2).tolist()} mm in the model's own frame")
    return 0


def aan_only() -> int:
    """Redo the arousal network's nuclei (aan_structures) and their share in the fourth ventricle in the manifest as
    built, leaving every other structure and file as it is (a full build rewrites other surfaces with small differences).

      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py aan
      node pipeline/compress.mjs brainstem bs_aan_dr.glb bs_aan_mnr.glb bs_aan_pag.glb bs_aan_vta.glb bs_aan_lc.glb \
        bs_aan_ldtg.glb bs_aan_mrt.glb bs_aan_pbc.glb bs_aan_pno.glb bs_aan_ptg.glb
      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py finalize
    """
    ex = json.loads(EXPORT.read_text())
    F = Fitted(ex)
    BUILD.mkdir(parents=True, exist_ok=True)
    built = {}
    for args, kw in aan_structures():
        it = structure(*args, **kw)
        built[it["id"]] = it
    p = GEN / "bs-manifest.json"
    m = json.loads(p.read_text())
    n = 0
    for i, it in enumerate(m["structures"]):
        if it["id"] in built:
            m["structures"][i] = built[it["id"]]
            n += 1
    if n != len(built):
        raise SystemExit(f"aan: {n} of {len(built)} nuclei found in the manifest")
    vm = ex["meshes"]["Fourth ventricle"]
    v = F(vm["verts"])
    m["fit"].update(aan_in_ventricle((v, orient(v, np.array(vm["tris"])))))
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    print(f"brainstem: {n} arousal network nuclei redone; in the fourth ventricle at most {m['fit']['aanInVentricleMaxShare']} ({m['fit']['aanInVentricleWorst']})")
    return 0


def tracts_only() -> int:
    """Add (or redo) the HCP-YA tracts and the shared nuclei's lists of nerves in the manifest as built, leaving every
    other structure and file as it is: what a full build would write for them, without redoing the rest (a full build
    rewrites the arousal network's surfaces with small differences).

      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py tracts
      node pipeline/compress.mjs brainstem bs_t_mlf.glb bs_t_ctt.glb bs_t_stt.glb bs_t_ll.glb
      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py finalize
    """
    ex = json.loads(EXPORT.read_text())
    F = Fitted(ex)
    BUILD.mkdir(parents=True, exist_ok=True)

    def fitted(name: str) -> tuple[np.ndarray, np.ndarray]:
        m = ex["meshes"][name]
        return F(m["verts"]), np.array(m["tris"])
    parts = {}
    for base in SURFACE:
        for suf in (".l", ".r"):
            v, t = fitted(base + suf)
            parts[base + suf] = (v, orient(v, t))
    crus = {}
    for suf in (".l", ".r"):
        v, t = fitted("Base of peduncle" + suf)
        crus["Base of peduncle" + suf] = (v, orient(v, t))
    tract_items, tract_report = hcp_tracts(tract_surface(parts, crus), {b: fitted(b) for b in CSF}, BP.Solids(fitted))
    p = GEN / "bs-manifest.json"
    m = json.loads(p.read_text())
    rest = [it for it in m["structures"] if it["dataset"] != "hcp842"]
    after = max(i for i, it in enumerate(rest) if it.get("category") == "aan") + 1     # where a full build puts them
    for it in rest:
        if it["id"] in SHARED_NUCLEI:
            it["cranialNerves"] = SHARED_NUCLEI[it["id"]]
    m["structures"] = rest[:after] + tract_items + rest[after:]
    m["fit"]["tracts"] = tract_report
    m["datasets"] = dataset_infos()
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    (BUILD / "tracts-report.json").write_text(json.dumps(tract_report, indent=1))
    print(f"brainstem tracts: {len(tract_items)} tracts of the HCP-YA atlas; {json.dumps(tract_report)}")
    return 0


def positions_only() -> int:
    """Redo what brainstem_positions.py moves (its nuclei, nerves III and V to XI, the HCP-YA tracts, the spinal trigeminal shape)
    in the manifest as built, leaving every other structure and file as it is: what a full build would write for them (a
    full build rewrites the other tracts' and the arousal network's files with small differences of order). The two safe
    entry zones placed from the model's oculomotor nerve are not redrawn (ZONES_FROM_SOURCE_NERVE); only what their cards say
    of it is written again.

      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py positions
      node pipeline/compress.mjs brainstem <the files it names>
      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py finalize
    """
    ex = json.loads(EXPORT.read_text())
    F = Fitted(ex)
    BUILD.mkdir(parents=True, exist_ok=True)

    @functools.cache                     # (the warp of a mesh takes seconds, and several steps ask for the same ones)
    def fitted(name: str) -> tuple[np.ndarray, np.ndarray]:
        v = F(ex["meshes"][name]["verts"])
        return v, orient(v, np.array(ex["meshes"][name]["tris"]))
    parts = {base + suf: fitted(base + suf) for base in SURFACE for suf in (".l", ".r")}
    crus = {"Base of peduncle" + suf: fitted("Base of peduncle" + suf) for suf in (".l", ".r")}
    surf, solids = Surface(parts), BP.Solids(fitted)
    built, drawn = [], {}
    for base, sid, cn in CN_NUCLEI:
        if sid in BP.NUCLEI:
            it, v = cn_nucleus(ex, F, base, sid, cn)
            built.append(it)
            drawn.update(v)
    tract_items, tract_report = hcp_tracts(tract_surface(parts, crus), {b: fitted(b) for b in CSF}, solids)
    built += tract_items
    nerves, facial = {}, None
    for base, cn in NERVES.items():
        short = base.lower().split(" nerve")[0]
        if short not in (*BP.NERVES, BP.THIRD):
            continue
        per = fitted_runs(ex, F, surf, [base + ".l", base + ".r"], NERVE_REACH_MM)
        it, nodes, kept = nerve_item(base, cn, per, solids)
        built.append(it)
        if short == BP.THIRD:
            bodies = {**parts, **crus}
            field = SolidField([m for n, m in bodies.items() if n.rsplit(".", 1)[0] in SOLIDS])
            third = third_nerve_fit(per, nodes, bodies, {a: artery_runs(ex, F, surf, a, field) for a in THIRD_ARTERIES})
            source_at = {sd: source_entry(exits(per[sd], surf)) for sd in ("L", "R")}
            continue
        nerves[it["id"]] = kept
        facial = nodes["L"] if cn == 7 else facial
    new = spinal_trigeminal(facial, solids)
    p, pz = GEN / "bs-manifest.json", GEN / "bs-zones.json"
    m, z = json.loads(p.read_text()), json.loads(pz.read_text())
    by_id = {it["id"]: it for it in built}
    rest = [by_id.pop(it["id"], it) for it in m["structures"] if it["id"] != SPINAL_TRIGEMINAL]
    if by_id:
        raise SystemExit(f"positions: not in the manifest: {sorted(by_id)}")
    rest.insert(1 + max(i for i, it in enumerate(rest) if it.get("category") == "cnNucleus"), new)
    m["structures"] = rest
    m["fit"]["tracts"] = tract_report
    m["fit"]["nerves"], m["fit"]["thirdNerve"] = nerves, third
    m["fit"].update(tract_check(surf))
    m["datasets"], m["generatedBy"] = dataset_infos(), GENERATED_BY
    m["dataset"] = m["datasets"]["zanatomy"]
    for sd in ("L", "R"):
        z["measured"][f"abducensNucleusZ{sd}"] = round(float(drawn[f"Nucleus of abducens nerve.{sd.lower()}"].mean(0)[2]), 1)
        z["measured"].update(third_exits(sd, third, source_at[sd]))
    for zz in z["zones"]:
        if zz["id"] in ZONES_FROM_SOURCE_NERVE:
            zz["construction"] = next(it for it in m["structures"] if it["id"] == zz["id"])["derivation"] = ZONES_FROM_SOURCE_NERVE[zz["id"]]
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    pz.write_text(json.dumps(z, indent=1, ensure_ascii=False))
    (BUILD / "tracts-report.json").write_text(json.dumps(tract_report, indent=1))
    print(f"brainstem: {len(built) + 1} structures put where the atlases have them; to compress: "
          + " ".join(sorted(it["id"] + ".glb" for it in [*built, new])))
    return 0


# what the lesions are measured against from the other sections: the ids src/brainstem/index.ts shows from them
DBS_NUCLEI = ("rn", "snr", "snc", "stn", "thal", "dentate")
WM_TRACTS = ("wm_cst", "wm_cbt", "wm_ml", "wm_scp", "wm_mcp", "wm_icp", "wm_rst", "wm_drtt")


def lesion_items(items: list[dict], bodies: list[tuple[np.ndarray, np.ndarray]], fluid: list[tuple[np.ndarray, np.ndarray]]) -> list[dict]:
    """The syndromes' lesions (brainstem_lesions.py): their files and manifest entries, and bs-lesions.json: what each takes of
    every structure in `items` (this section's, from its built files) and of the other sections' shown here (from their
    shipped files). `bodies`: the brainstem's solids; `fluid`: the fourth ventricle and the aqueduct."""
    own = {it["id"]: (it["category"], BL.read_own(BUILD / Path(it["file"]).name)) for it in items if it["category"] not in ("surface", "sez")}
    arteries = [(q["P"], q["I"].reshape(-1, 3)) for c, prims in own.values() if c == "artery" for q in prims]
    body = SolidField(bodies, closed={"fluid": fluid, "arteries": arteries})
    targets = [BL.Target(sid, c, prims, body) for sid, (c, prims) in own.items() if c not in BL.LEFT_OUT and sid != BL.PEDUNCLE]
    ids = [*DBS_NUCLEI, *WM_TRACTS]
    files = [f"meshes/{i}.glb" for i in DBS_NUCLEI] + [f"wm/{i}.glb" for i in WM_TRACTS]
    targets += [BL.Target(sid, "context", prims, body) for sid, prims in zip(ids, BL.shipped(files))]
    out, found = [], {}
    for lid, rule in BL.RULES.items():
        mid = bool(rule.get("midline"))
        v, t = BL.shape_mesh(rule, body)
        nodes = [node("R", v, t)] if mid else [node("L", v, t), node("R", v * [-1, 1, 1], t[:, ::-1])]
        out.append(structure(f"bs_lesion_{lid}", BL.NAMES[lid], "nucleus", "bsLesion", nodes, BL.rule_text(lid), dataset="rule",
                             category="lesion", layer="lesion", schematic=True))
        takes, other = BL.measure_shape(v, t, mid, targets)
        tri = v[t]
        found[lid] = {
            "id": f"bs_lesion_{lid}", "midline": mid, "vertices": len(v), "triangles": len(t),
            "volumeMm3": round(float(np.einsum("ij,ij->i", tri[:, 0], np.cross(tri[:, 1], tri[:, 2])).sum() / 6), 1),
            "loMm": v.min(0).round(1).tolist(), "hiMm": v.max(0).round(1).tolist(), "sizeMm": (v.max(0) - v.min(0)).round(1).tolist(),
            "underSurfaceMm": round(float(body.depth(v).min()), 2), "otherSideShare": other, "structures": takes}
        said = {st: [f"{k} {x['share']['L']}/{x['share']['R']}" + (f" {x['strands']}" if "strands" in x else "") for k, x in takes.items() if x["status"] == st] for st in ("taken", "part")}
        touched = [f"{k} {x['share']['L']}/{x['share']['R']}" for k, x in takes.items() if x["status"] == "spared" and max(x["share"].values()) > 0]
        print(f"  lesion {lid}: " + json.dumps({k: q for k, q in found[lid].items() if k != "structures"}) + f"\n    taken {said['taken']}\n    in part {said['part']}\n    touched, spared {touched}")
    (GEN / "bs-lesions.json").write_text(json.dumps({"generatedBy": "pipeline/brainstem_build.py (with pipeline/brainstem_lesions.py)", "lesions": found}, indent=1, ensure_ascii=False))
    return out


def lesions_only() -> int:
    """Draw and measure the syndromes' lesions again on the section as built, leaving every other structure and file as it
    is: to run after any change of a tract, a nucleus or a nerve this section shows.

      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py lesions
      node pipeline/compress.mjs brainstem bs_lesion_weber.glb bs_lesion_benedikt.glb bs_lesion_millard_gubler.glb bs_lesion_locked_in.glb
      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py finalize
    """
    ex = json.loads(EXPORT.read_text())
    F = Fitted(ex)

    def fitted(name: str) -> tuple[np.ndarray, np.ndarray]:
        v = F(ex["meshes"][name]["verts"])
        return v, orient(v, np.array(ex["meshes"][name]["tris"]))
    p = GEN / "bs-manifest.json"
    m = json.loads(p.read_text())
    rest = [it for it in m["structures"] if it.get("category") != "lesion"]
    m["structures"] = rest + lesion_items(rest, [fitted(b + suf) for b in SOLIDS for suf in (".l", ".r")], [fitted(b) for b in CSF])
    m["datasets"], m["generatedBy"] = dataset_infos(), GENERATED_BY
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    return 0


def cst_only() -> int:
    """Take tract_check again (the atlas's corticospinal tract inside the fitted pons and medulla) after the
    white-matter section's tracts were rebuilt, leaving every structure and file as it is.

      pipeline/.venv/bin/python -I -W ignore pipeline/build.py wm
      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py cst
      pipeline/.venv/bin/python -I -W ignore pipeline/brainstem_build.py finalize
    """
    ex = json.loads(EXPORT.read_text())
    F = Fitted(ex)
    parts = {}
    for base in SURFACE:
        for suf in (".l", ".r"):
            m = ex["meshes"][base + suf]
            v = F(m["verts"])
            parts[base + suf] = (v, orient(v, np.array(m["tris"])))
    found = tract_check(Surface(parts))
    if not found:
        raise SystemExit(f"{CST_GLB} missing: pipeline/build.py wm")
    p = GEN / "bs-manifest.json"
    m = json.loads(p.read_text())
    was = m["fit"].get("cstInsideShare")
    m["fit"].update(found)
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    print(f"brainstem: corticospinal tract inside the fitted pons and medulla {found['cstInsideShare']} (was {was})")
    return 0


# ---------------------------------------------------------------- main
def main() -> int:
    ex = json.loads(EXPORT.read_text())
    F = Fitted(ex)
    BUILD.mkdir(parents=True, exist_ok=True)
    for old in BUILD.glob("*.glb"):
        old.unlink()
    items: list[dict] = []
    fitted_meshes: dict[str, np.ndarray] = {}

    def mesh_of(name: str) -> tuple[np.ndarray, np.ndarray]:
        m = ex["meshes"][name]
        v = F(m["verts"])
        fitted_meshes[name] = v
        return v, orient(v, np.array(m["tris"]))

    def add(sid: str, name: str, mtype: str, token: str, nodes: list[dict], derivation: str, *, dataset="zanatomy", **extra):
        items.append(structure(sid, name, mtype, token, nodes, derivation, dataset=dataset, **extra))

    fit_note = "Z-Anatomy mesh fitted into MNI space (brainstem_fit.py: similarity, then smooth deformation, to the T2 template's tissue-fluid boundary)."
    # the brainstem and its surface features
    parts = {}
    for base, sid in SURFACE.items():
        sides = {}
        for sd, suf in (("L", ".l"), ("R", ".r")):
            v, t = mesh_of(base + suf)
            sides[sd] = (v, t)
            parts[base + suf] = (v, t)
        add(sid, base, "soft", "bsSurface", [node(sd, v, t) for sd, (v, t) in sides.items()], fit_note,
            category="surface", fitted=True, layer="cortex")
    surf = Surface(parts)
    for base, sid in FEATURES.items():
        nodes = [node(sd, *mesh_of(base + suf)) for sd, suf in (("L", ".l"), ("R", ".r"))]
        add(sid, base, "soft", "bsFeature", nodes, fit_note, category="feature", fitted=True, layer="cortex")
    for base, sid in CSF.items():
        v, t = mesh_of(base)
        t, n = orient_tube(v, t) if base == "Aqueduct of midbrain" else (t, None)
        add(sid, base, "soft", "bsCsf", split_nodes(v, t, n),
            "Cut at the midline (x = 0) into left and right halves. " + fit_note, category="csf", fitted=True, layer="cortex")
    # what the moved structures are kept clear of
    solids = BP.Solids(lambda n: (fitted_meshes[n], np.array(ex["meshes"][n]["tris"])))
    # cranial nerve nuclei
    for base, sid, cn in CN_NUCLEI:
        it, fitted = cn_nucleus(ex, F, base, sid, cn)
        fitted_meshes.update(fitted)
        items.append(it)
    # ascending arousal network (AAN 2.0)
    for args, kw in aan_structures():
        add(*args, **kw)
    # four tracts of the HCP-YA tractography atlas
    crus = {"Base of peduncle" + suf: mesh_of("Base of peduncle" + suf) for suf in (".l", ".r")}
    tract_items, tract_report = hcp_tracts(tract_surface(parts, crus), {b: (fitted_meshes[b], np.array(ex["meshes"][b]["tris"])) for b in CSF}, solids)
    items += tract_items

    # nerves and arteries: tubes around the fitted centre lines, kept near the brainstem
    nerve_exits: dict[str, dict[str, list[np.ndarray]]] = {}
    nerve_nodes, nerve_report = {}, {}
    for base, cn in NERVES.items():
        per = fitted_runs(ex, F, surf, [base + ".l", base + ".r"], NERVE_REACH_MM)
        # rootlets (hypoglossal) are short before they join: a shorter stretch outside counts
        # rootlets (hypoglossal) are short before they join, and the trochlear nerve hugs the midbrain: a shorter
        # stretch outside counts for them
        nerve_exits[base] = {sd: exits(per[sd], surf, 2.0 if cn == 12 else 8.0) for sd in ("L", "R")}
        if cn == 4:
            # the model's trochlear nerve hugs the midbrain (after the fit it runs just under the surface), so it has no
            # crossing: it leaves the back of the brainstem, so take where it runs furthest back
            nerve_exits[base] = {sd: [np.vstack([r[:, :3] for r in per[sd]])[np.argmin(np.vstack([r[:, :3] for r in per[sd]])[:, 1])]]
                                 for sd in ("L", "R")}
        it, nodes, kept = nerve_item(base, cn, per, solids)
        items.append(it)
        nerve_nodes[base] = nodes
        if base.lower().split(" nerve")[0] == BP.THIRD:
            third_runs = per
        if kept:
            nerve_report[it["id"]] = kept
    # the spinal trigeminal tract and nucleus, clear of the facial nerve as drawn: listed after the model's nuclei
    items.insert(1 + max(i for i, it in enumerate(items) if it.get("category") == "cnNucleus"),
                 spinal_trigeminal(nerve_nodes["Facial nerve (VII)"]["L"], solids))
    # the brainstem's solids (the six halves and the crus): the routed arteries are kept out of them, every artery checked
    field = SolidField([m for n, m in {**parts, **crus}.items() if n.rsplit(".", 1)[0] in SOLIDS])
    artery_check: list[dict] = []
    art_runs = {base: artery_runs(ex, F, surf, base, field) for base in ARTERIES}
    for base in ARTERIES:
        art_nodes = tube_nodes(art_runs[base])
        for nd in art_nodes:
            d = field.depth(nd["positions"])
            artery_check.append({"artery": base, "side": nd["name"], "routed": base in ROUTED_ARTERIES, "vertices": int(len(d)),
                                 "inside": int((d > 0).sum()), "deepestMm": round(float(d.max()), 2)})
        add("bs_a_" + re.sub(r"[^a-z]+", "_", base.lower()).strip("_"), base, "tube", "sbArtery", art_nodes,
            "Tube around the Z-Anatomy artery's centre line (radius as the model draws it), fitted into MNI space with the brainstem "
            f"and kept to its course within {ARTERY_REACH_MM:.0f} mm of the brainstem: approximate, and arteries vary between people.",
            category="artery", fitted=True)

    zones, measured, zone_check = safe_entry_zones(ex, F, surf, fitted_meshes, nerve_exits, add)
    # the syndromes' lesions, last: drawn in the finished section and measured against it
    items += lesion_items(items, [m for n, m in {**parts, **crus}.items() if n.rsplit(".", 1)[0] in SOLIDS],
                          [(fitted_meshes[b], np.array(ex["meshes"][b]["tris"])) for b in CSF])
    report = dict(F.report)
    report.update(tract_check(surf))
    drawn = list(parts.values()) + [(fitted_meshes[b + suf], np.array(ex["meshes"][b + suf]["tris"])) for b in FEATURES for suf in (".l", ".r")]
    report.update(wall_check(surf, (fitted_meshes["Fourth ventricle"], orient(fitted_meshes["Fourth ventricle"], np.array(ex["meshes"]["Fourth ventricle"]["tris"]))), drawn))
    report["tracts"] = tract_report
    report["nerves"] = nerve_report
    report["thirdNerve"] = third_nerve_fit(third_runs, nerve_nodes["Oculomotor nerve (III)"], {**parts, **crus}, art_runs)
    for sd in ("L", "R"):
        measured.update(third_exits(sd, report["thirdNerve"], source_entry(nerve_exits["Oculomotor nerve (III)"][sd])))
    report["arteriesInSolids"] = artery_check

    # definitions (Z-Anatomy's Wikipedia texts) for the structures shown
    names = {it["name"] for it in items}
    defs = {}
    for n, raw in ex["texts"].items():
        d = definition(raw)
        if d and n in names:
            defs[n] = d
    manifest = {
        "space": "MNI ICBM 2009b nonlinear asymmetric, RAS millimetres",
        "generatedBy": GENERATED_BY,
        "structures": items,
        "fit": report,
        "datasets": dataset_infos(),
        "dataset": dataset_infos()["zanatomy"],
    }
    GEN.mkdir(parents=True, exist_ok=True)
    (GEN / "bs-manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    (GEN / "bs-zones.json").write_text(json.dumps({"zones": zones, "measured": measured, "surfaceCheck": zone_check}, indent=1, ensure_ascii=False))
    (GEN / "bs-definitions.json").write_text(json.dumps(defs, indent=1, ensure_ascii=False))
    (BUILD / "report.json").write_text(json.dumps({"fit": report, "measured": measured,
                                                    "nerveExits": {k: {s: [p.round(1).tolist() for p in v] for s, v in d.items()} for k, d in nerve_exits.items()}}, indent=1))
    print(f"brainstem: {len(items)} structures, {len(zones)} safe entry zones, {len(defs)} definitions; fit {report}")
    return 0


# ---------------------------------------------------------------- an independent check of the fit
# the corticospinal tract as the HCP-1065 atlas has it (build.py wm), not the white-matter section's file: that one's last
# centimetre is drawn into this model's own pyramid (brainstem_positions.py), which would make the check circular
CST_GLB = ROOT / "data" / "build" / "wm-atlas" / "wm_cst.glb"
CST_LEVELS = (-55.0, -30.0)                               # MNI z: from the pyramids up through the basis pontis


def tract_check(surf: Surface) -> dict:
    """Share of the HCP-1065 corticospinal tract's points (MNI-native, as the atlas has them, so built independently)
    that lie inside the fitted pons and medulla between CST_LEVELS. Above them the tract runs in the crus, a separate mesh in the model."""
    import struct
    if not CST_GLB.exists():
        return {}
    b = CST_GLB.read_bytes()
    jl = struct.unpack("<I", b[12:16])[0]
    js = json.loads(b[20:20 + jl])
    blob = b[20 + jl + 8:]
    pts = []
    for nd in js["nodes"]:
        acc = js["accessors"][js["meshes"][nd["mesh"]]["primitives"][0]["attributes"]["POSITION"]]
        bv = js["bufferViews"][acc["bufferView"]]
        pts.append(np.frombuffer(blob, np.float32, acc["count"] * 3, bv.get("byteOffset", 0) + acc.get("byteOffset", 0)).reshape(-1, 3))
    P = np.vstack(pts)
    P = P[(P[:, 2] >= CST_LEVELS[0]) & (P[:, 2] < CST_LEVELS[1])]
    return {"cstInsideShare": round(float(surf.inside(P).mean()), 3), "cstLevels": list(CST_LEVELS)}


# ---------------------------------------------------------------- which wall the fitted surface lies on
WALL_REACH_MM, WALL_STEP_MM = 5.0, 0.25
# MNI z of the six halves' cross-sections: the pons twice, the open medulla. (The midbrain at z -14 was one of them
# until December 2026; once the crus was fitted, the six halves no longer hold the midbrain's outline there, and the
# drawn outline below replaces it.)
WIDTH_LEVELS = (("pons", -30.0), ("pons", -38.0), ("medulla", -55.0))
# the midbrain through the cerebral peduncles as drawn (the six halves with the surface features: the crus, which the
# six halves cannot see; it was 51-54 mm wide here, against the template's 38-43, before the crus was fitted)
DRAWN_WIDTH_LEVELS = (("midbrain with the base of the peduncle", -12.0), ("midbrain with the base of the peduncle", -14.0),
                      ("midbrain with the base of the peduncle", -16.0))


def template_t2():
    """The ICBM 2009b T2 template around the brainstem, smoothed a little (0.5 mm): a function of MNI points (mm)."""
    from brainstem_fit import T2
    img = nib.load(T2)
    aff = img.affine
    vox = float(np.sqrt((aff[:3, :3] ** 2).sum(0)).mean())
    lo = np.floor(nib.affines.apply_affine(np.linalg.inv(aff), np.array([-45.0, -80.0, -72.0]))).astype(int)
    hi = np.ceil(nib.affines.apply_affine(np.linalg.inv(aff), np.array([45.0, 20.0, 15.0]))).astype(int)
    lo, hi = np.minimum(lo, hi), np.maximum(lo, hi)
    sm = ndimage.gaussian_filter(np.asarray(img.dataobj[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]], np.float32), 0.5 / vox)
    inv = np.linalg.inv(aff)

    def t2(p: np.ndarray) -> np.ndarray:
        return ndimage.map_coordinates(sm, (nib.affines.apply_affine(inv, np.atleast_2d(p)) - lo).T, order=1, mode="nearest")
    return t2


WIDTH_ROW_SEARCH_MM = (0.0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.0, -2.0)   # rows tried, nearest the section's middle first


def section_segments(V: np.ndarray, T: np.ndarray, z: float) -> np.ndarray:
    """A surface's section at MNI z as segments (n, 2, 3): where each triangle that crosses the plane meets it, from
    one crossing edge to the other."""
    tv = V[T]
    ends, cross = [], []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        pa, pb = tv[:, a], tv[:, b]
        cr = (pa[:, 2] - z) * (pb[:, 2] - z) < 0
        w = np.where(cr, (z - pa[:, 2]) / np.where(cr, pb[:, 2] - pa[:, 2], 1.0), 0.0)
        ends.append(pa + w[:, None] * (pb - pa))
        cross.append(cr)
    E, C = np.stack(ends, 1), np.stack(cross, 1)
    two = C.sum(1) == 2
    E, C = E[two], C[two]
    first = np.argmax(C, 1)
    second = 2 - np.argmax(C[:, ::-1], 1)
    r = np.arange(len(E))
    return np.stack([E[r, first], E[r, second]], 1)


def row_width(seg: np.ndarray, y: float) -> float:
    """The width (mm, along x) of a section across the line y: from the segments that cross it (true intersections,
    interpolated between each segment's two ends). Until December 2026 the width was read from the section's points
    within 0.6 mm of the line, which a coarse face (few, long segments) can leave empty: 0.1 mm for the refitted
    midbrain at z -14."""
    ya, yb = seg[:, 0, 1], seg[:, 1, 1]
    cr = ((ya - y) * (yb - y) <= 0) & (ya != yb)
    x = seg[cr, 0, 0] + (y - ya[cr]) / (yb[cr] - ya[cr]) * (seg[cr, 1, 0] - seg[cr, 0, 0])
    return float(x.max() - x.min()) if len(x) else 0.0


def template_width(t2, cy: float, z: float) -> float | None:
    """The template's tissue across the line (y = cy, z): from the midline out to the first fluid on each side. None
    unless the midline is tissue and fluid is found on both sides within x -40..40 (a line through the tissue that
    joins the brainstem to the temporal lobe has no width to compare)."""
    from brainstem_fit import FLUID_LEVEL
    xs = np.arange(-40.0, 40.01, 0.25)
    tis = t2(np.stack([xs, np.full_like(xs, cy), np.full_like(xs, z)], 1)) < FLUID_LEVEL
    c = len(xs) // 2
    a = b = c
    while a > 0 and tis[a - 1]:
        a -= 1
    while b < len(xs) - 1 and tis[b + 1]:
        b += 1
    return round(float(xs[b] - xs[a]), 1) if tis[c] and a > 0 and b < len(xs) - 1 else None


def width_at(V: np.ndarray, T: np.ndarray, t2, part: str, z: float) -> dict:
    """The model's width against the template tissue's at MNI z, on one row: the line through the section's middle in
    y, or, where the template has no fluid on both sides there, the nearest row within 2 mm that has (both measured on
    that row). templateMm None: no such row (validate() fails it)."""
    seg = section_segments(V, T, z)
    ys = seg[:, :, 1]
    cy = (ys.min() + ys.max()) / 2
    for off in WIDTH_ROW_SEARCH_MM:
        tm = template_width(t2, cy + off, z)
        if tm is not None:
            return {"part": part, "z": z, "yMm": round(float(cy + off), 2), "modelMm": round(row_width(seg, cy + off), 1), "templateMm": tm}
    return {"part": part, "z": z, "yMm": round(float(cy), 2), "modelMm": round(row_width(seg, cy), 1), "templateMm": None}


def wall_check(surf: Surface, ventricle: tuple[np.ndarray, np.ndarray], drawn: list[tuple[np.ndarray, np.ndarray]]) -> dict:
    """A two-sided check of the fit against the T2 template itself, not against the fit's own target. Along the
    outward normal of every vertex of the fitted outer surface: the nearest place where the template goes from tissue
    to fluid (the brainstem's own surface) and the nearest where it goes from fluid to tissue (the far wall of the
    cistern: the clivus, the cerebellum, the temporal lobe). A surface fitted to the wrong wall lies on the second
    and millimetres outside the first, which a one-sided check (the tract inside the model) cannot see. Also: the
    share of the fitted solid that is fluid on the template, the six halves' width against the template tissue's at
    WIDTH_LEVELS, and of the outline as drawn (`drawn`: the six halves and the surface features, the crus among them)
    at DRAWN_WIDTH_LEVELS, how much of the model's fourth ventricle is fluid on the template, and how much of any
    arousal network nucleus (AAN 2.0: MNI-native labels, placed independently of the fit) falls inside that ventricle."""
    from brainstem_fit import FLUID_LEVEL
    t2 = template_t2()

    keep = surf.outer & (surf.V[:, 2] > -70)          # not the faces where the halves meet; inside the template's volume
    V, N = surf.V[keep], surf.N[keep]
    ts = np.arange(-WALL_REACH_MM, WALL_REACH_MM + 1e-6, WALL_STEP_MM)
    prof = np.stack([t2(V + t * N) for t in ts], 1)

    def nearest(cross: np.ndarray) -> np.ndarray:
        step = prof[:, 1:] - prof[:, :-1]
        tc = np.where(cross, ts[:-1] + (FLUID_LEVEL - prof[:, :-1]) / np.where(np.abs(step) < 1e-6, 1e-6, step) * WALL_STEP_MM, np.nan)
        j = np.argmin(np.where(np.isnan(tc), 1e9, np.abs(tc)), axis=1)
        return tc[np.arange(len(V)), j]
    own = nearest((prof[:, :-1] < FLUID_LEVEL) & (prof[:, 1:] >= FLUID_LEVEL))
    far = nearest((prof[:, :-1] >= FLUID_LEVEL) & (prof[:, 1:] < FLUID_LEVEL))
    has_own = ~np.isnan(own)
    mask, mlo, mstep = surf._solid if surf._solid is not None else surf._solid_mask()
    surf._solid = (mask, mlo, mstep)
    cells = np.argwhere(mask)
    solid = mlo + mstep * cells
    solid = solid[solid[:, 2] > -70]
    def widths_of(V: np.ndarray, T: np.ndarray, levels) -> list[dict]:
        return [width_at(V, T, t2, part, z) for part, z in levels]
    widths = widths_of(surf.V, surf.T, WIDTH_LEVELS)
    dv, dt, off = [], [], 0
    for v, t in drawn:
        dv.append(v); dt.append(t + off); off += len(v)
    drawn_widths = widths_of(np.vstack(dv), np.vstack(dt), DRAWN_WIDTH_LEVELS)
    vent = Surface({"Fourth ventricle": ventricle})
    vmask, vlo, vstep = vent._solid_mask()
    vent._solid = (vmask, vlo, vstep)
    vcells = vlo + vstep * np.argwhere(vmask)
    return {
        "ventricleFluidShare": round(float((t2(vcells) >= FLUID_LEVEL).mean()), 3),
        **aan_in_ventricle(ventricle),
        "ownWallWithin1mmShare": round(float((np.abs(own[has_own]) <= 1).sum() / len(V)), 3),
        "farWallWithin1mmShare": round(float((np.abs(far[~np.isnan(far)]) <= 1).sum() / len(V)), 3),
        "ownWallSignedMedianMm": round(float(np.median(own[has_own])), 2),
        "surfaceInFluidShare": round(float((t2(V) >= FLUID_LEVEL).mean()), 3),
        "solidFluidShare": round(float((t2(solid) >= FLUID_LEVEL).mean()), 3),
        "widths": widths,
        "drawnWidths": drawn_widths,
    }


# ---------------------------------------------------------------- safe entry zones
# The two zones placed from the oculomotor nerve, and how (the text on their cards). They are held where they are, on
# purpose: placed from the SOURCE MODEL's nerve (where it enters the peduncle, source_entry), not from the nerve as drawn,
# whose course was corrected in December 2026 (BP.THIRD). BP.P["zonesHeld"] has their places and why; validate() holds
# them there.
# TODO: a design of their own.
ZONES_FROM_SOURCE_NERVE = {
    "sez_perioculomotor": "A vertical line 6 mm long at the front of the midbrain, inside the peduncle for now, 2 mm lateral to where the source model's oculomotor nerve "
                          "enters the cerebral peduncle (both values illustrative) (an incision parallel and lateral to the nerve, medial to the "
                          "corticospinal fibres of the crus).",
    "sez_supratrigeminal": "A vertical line 4 mm long on the front of the pons, starting just below the pontomesencephalic sulcus (the top of the "
                           "model's pons there), in the sagittal plane where the source model's oculomotor nerve enters the cerebral peduncle.",
}


def third_exits(sd: str, third: dict, source: np.ndarray) -> dict[str, list[float]]:
    """bs-zones.json's two places of one side: `oculomotorExit`, where the nerve as drawn leaves the midbrain, and
    `oculomotorSourceModelEntersPeduncle`, where the source model's enters the cerebral peduncle, which
    ZONES_FROM_SOURCE_NERVE are placed from."""
    return {f"oculomotorExit{sd}": third[sd]["exitMm"], f"oculomotorSourceModelEntersPeduncle{sd}": source.round(1).tolist()}


def safe_entry_zones(ex, F, surf: Surface, fm: dict[str, np.ndarray], nerve_exits, add) -> tuple[list[dict], dict]:
    """Each zone drawn by rule on the fitted surface, per side (sg = -1 left, +1 right). Returns the zone list for
    bs-zones.json and the model's measurements used."""
    zones: list[dict] = []
    measured: dict = {}
    drawn: dict[str, tuple[str, list[tuple[np.ndarray, np.ndarray]]]] = {}
    up, ant = np.array([0, 0, 1.0]), np.array([0, 1.0, 0])
    owner = surf.owner
    pons = np.isin(owner, ["Pons.l", "Pons.r"])
    medulla = np.isin(owner, ["Medulla oblongata.l", "Medulla oblongata.r"])
    midbrain = np.isin(owner, ["Midbrain.l", "Midbrain.r"])
    V, N = surf.V, surf.N
    lm = {x["name"]: F([x["ras"]])[0] for x in ex["landmarks"]}   # right side in the model
    sides = {"L": -1, "R": 1}

    def mirror_side(p: np.ndarray, sg: int) -> np.ndarray:
        q = p.copy()
        q[0] = sg * abs(q[0])
        return q

    def pick_exit(base: str, sd: str, pred) -> np.ndarray:
        cand = [p for p in nerve_exits[base][sd] if pred(p)]
        if not cand:
            raise SystemExit(f"{base} {sd}: no exit point")
        return np.array(cand[0])

    def zone(zid, name, region, per_side: dict, how: str, kind: str):
        nodes, anchors = [], {}
        for sd, geom in per_side.items():
            v, t, n = geom["patch"]
            nodes.append(node(sd, v, t, n))
            anchors[sd] = np.asarray(geom["anchor"]).round(2).tolist()
            drawn.setdefault(zid, (region, []))[1].append((v, n))
        add(zid, name, "target", "bsSez", nodes, how, category="sez", schematic=True, layer="targets", bsRegion=region)
        zones.append({"id": zid, "name": name, "region": region, "kind": kind, "construction": how, "anchor": anchors})

    def line_zone(pts, d, sel, width=SEZ_WIDTH_MM):
        P, Nn = surf.line(pts, d, sel)
        return {"patch": Surface.ribbon(P, Nn, width), "anchor": P[len(P) // 2], "length": float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum())}

    # ---- midbrain
    per = {}
    for sd, sg in sides.items():
        e3 = source_entry(nerve_exits["Oculomotor nerve (III)"][sd])      # (the source model's, not the drawn nerve's)
        lat = np.array([sg, 0, 0.0])
        p = e3 + 2.0 * lat
        per[sd] = line_zone([p + 3 * up, p - 3 * up], ant + 0.6 * lat, midbrain)
    zone("sez_perioculomotor", "Perioculomotor zone (anterior mesencephalic zone)", "midbrain", per, ZONES_FROM_SOURCE_NERVE["sez_perioculomotor"], "line")

    per = {}
    crus = {"L": fm["Base of peduncle.l"], "R": fm["Base of peduncle.r"]}
    for sd, sg in sides.items():
        mg = fm[f"Medial geniculate body.{sd.lower()}"]
        top = mg[:, 2].min()
        side_pons = V[pons & (np.sign(V[:, 0]) == sg)]
        bottom = side_pons[np.abs(side_pons[:, 0]) > np.percentile(np.abs(side_pons[:, 0]), 80), 2].max()
        cr = crus[sd]
        pts = []
        for z in np.arange(top, bottom, -1.0):
            b = cr[np.abs(cr[:, 2] - z) < 0.75]
            if len(b) < 5:
                continue
            outer = b[np.abs(b[:, 0]) >= np.percentile(np.abs(b[:, 0]), 70)]
            pts.append(outer[np.argmin(outer[:, 1])])
        per[sd] = line_zone(pts, np.array([sg, -0.3, 0.0]), midbrain, 1.0)
        measured[f"lmsLength{sd}"] = round(per[sd]["length"], 1)
    zone("sez_lateral_mesencephalic_sulcus", "Lateral mesencephalic sulcus", "midbrain", per,
         "The groove on the side of the midbrain between the crus (in front) and the tegmentum (behind): the posterior edge of "
         "the model's crus on its lateral surface, from below the medial geniculate body down to the pons.", "line")

    for zid, name, col, how in (
        ("sez_supracollicular", "Supracollicular zone", "Superior colliculus",
         "A transverse line just above the upper edge of the model's superior colliculus, from the midline 5 mm to each side (the "
         "length is illustrative; the incision's depth is limited by the aqueduct)."),
        ("sez_infracollicular", "Infracollicular zone", "Inferior colliculus",
         "A transverse line midway between the lower edge of the model's inferior colliculus and its trochlear nerve where that "
         "runs furthest back (leaving the back of the midbrain), from the midline 5 mm to each side (the length is illustrative)."),
    ):
        per = {}
        for sd, sg in sides.items():
            c = fm[f"{col}.{sd.lower()}"]
            near = c[np.abs(c[:, 0]) < 6]
            if col == "Superior colliculus":
                z = near[:, 2].max() + 0.75
            else:
                # where the trochlear nerve runs furthest back (it leaves the back of the midbrain)
                e4 = nerve_exits["Trochlear nerve (IV)"][sd][0]
                z = (near[:, 2].min() + e4[2]) / 2
                measured[f"trochlearExit{sd}"] = np.round(e4, 1).tolist()
            y = near[:, 1].min()
            per[sd] = line_zone([np.array([sg * 0.6, y, z]), np.array([sg * 5.0, y, z])], np.array([0, -1.0, 0.25]), midbrain, 1.0)
        zone(zid, name, "midbrain", per, how, "line")

    # ---- ventral pons
    per = {}
    for sd, sg in sides.items():
        x = source_entry(nerve_exits["Oculomotor nerve (III)"][sd])[0]      # (the source model's, not the drawn nerve's)
        ventral = pons & (np.abs(V[:, 0] - x) < 0.75) & (N[:, 1] > 0.3)
        z_top = V[ventral, 2].max()
        y = V[ventral][np.argmax(V[ventral, 2]), 1]
        per[sd] = line_zone([np.array([x, y, z_top - 0.5]), np.array([x, y, z_top - 4.5])], ant, pons, 1.0)
        measured[f"pontomesencephalicSulcusZ{sd}"] = round(float(z_top), 1)
    zone("sez_supratrigeminal", "Supratrigeminal zone (Cavalheiro 2015)", "pons", per, ZONES_FROM_SOURCE_NERVE["sez_supratrigeminal"], "line")

    per = {}
    for sd, sg in sides.items():
        e5 = pick_exit("Trigeminal nerve (V)", sd, lambda p: p[1] > -25)
        e7 = pick_exit("Facial nerve (VII)", sd, lambda p: abs(p[0]) > 9) if nerve_exits["Facial nerve (VII)"][sd] else None
        z_lo = (e5[2] + e7[2]) / 2 if e7 is not None else e5[2] - 6
        p = e5 + np.array([-sg * 3.5, 0, 0])
        per[sd] = line_zone([p, np.array([p[0], p[1], z_lo])], np.array([sg * 0.6, 1.0, 0]), pons, 1.2)
        measured[f"trigeminalEntry{sd}"] = e5.round(1).tolist()
        if e7 is not None:
            measured[f"facialExit{sd}"] = e7.round(1).tolist()
    zone("sez_peritrigeminal", "Peritrigeminal zone", "pons", per,
         "A vertical line on the anterolateral pons, 3.5 mm medial to where the model's trigeminal nerve enters it (illustrative), from that "
         "level halfway down towards the facial nerve's exit (between the nerve and the corticospinal fibres).", "line")

    # ---- floor of the fourth ventricle
    v4 = fm["Fourth ventricle"]
    mid = v4[np.abs(v4[:, 0]) < 2]
    z_aq, z_obex = mid[:, 2].max(), mid[:, 2].min()
    floor_len = z_aq - z_obex
    measured["floorLengthMm"] = round(float(floor_len), 1)
    # the facial colliculus by the published proportions of the floor (the model's abducens nucleus is a rough shape)
    fc_top, fc_bot = z_aq - FC_ROSTRAL * floor_len, z_obex + FC_CAUDAL * floor_len
    measured["facialColliculus"] = {"rostralMarginZ": round(float(fc_top), 1), "caudalMarginZ": round(float(fc_bot), 1)}
    floor_sel = pons | medulla
    back = np.array([0, -1.0, 0.15])
    floor_y = float(mid[:, 1].mean())
    # The floor zones are cast against every face of the pons and medulla (every=True): the outer filter, meant for the
    # faces where the halves meet, also takes out the median sulcus's walls, and rays cast just off the midline then
    # went through the floor onto the pons-medulla interface or the front of the pons. A point kept must also lie on the
    # floor: within FLOOR_REACH_MM of the model's fourth ventricle.
    v4_surf = Surface({"Fourth ventricle": (v4, np.array(ex["meshes"]["Fourth ventricle"]["tris"]))})

    def on_floor(q: np.ndarray) -> bool:
        return bool(q[1] > floor_y - 12 and np.linalg.norm(v4_surf.closest(q, every=True)[0][0] - q) <= FLOOR_REACH_MM)
    zones_floor = {"sup": {}, "inf": {}, "med": {}}
    for sd, sg in sides.items():
        ab = fm[f"Nucleus of abducens nerve.{sd.lower()}"].mean(0)
        xii_top = fm[f"Nucleus of hypoglossal nerve.{sd.lower()}"][:, 2].max()
        sl = SULCUS_LIMITANS_MM[sd]
        measured[f"abducensNucleusZ{sd}"] = round(float(ab[2]), 1)
        measured[f"hypoglossalTrigoneTopZ{sd}"] = round(float(xii_top), 1)
        us = np.arange(0.0, sl + 0.26, 0.25)
        origin = np.array([0, floor_y, 0.0])
        du, dv = np.array([sg * 1.0, 0, 0]), np.array([0, 0, 1.0])

        def tri(z_base, z_apex):
            def inside(u, v, q):
                h = (v - z_base) / (z_apex - z_base)
                return 0 <= h <= 1 and FLOOR_MLF_MM <= u <= FLOOR_MLF_MM + (sl - FLOOR_MLF_MM) * (1 - h) + 1e-9 and on_floor(q)
            return inside

        for key, z0, z1 in (("sup", fc_top, z_aq - 1.0), ("inf", fc_bot, xii_top)):
            vs = np.arange(min(z0, z1), max(z0, z1) + 0.26, 0.25)
            patch = surf.area(origin, du, dv, us, vs, tri(z0, z1), back, floor_sel, every=True)
            anchor = np.array([sg * (FLOOR_MLF_MM + sl) / 3, floor_y, z0 + (z1 - z0) / 3])
            zones_floor[key][sd] = {"patch": patch, "anchor": surf.cast(anchor, back, floor_sel, every=True)[0]}
        vs = np.arange(fc_top, z_aq - 1.0 + 0.26, 0.25)
        patch = surf.area(origin, du, dv, np.arange(0.0, 0.81, 0.2), vs, lambda u, v, q: on_floor(q), back, floor_sel, every=True)
        zones_floor["med"][sd] = {"patch": patch, "anchor": surf.cast(np.array([sg * 0.4, floor_y, (fc_top + z_aq) / 2]), back, floor_sel,
                                                                      every=True)[0]}
    zone("sez_suprafacial", "Suprafacial triangle", "floor", zones_floor["sup"],
         "On the floor of the fourth ventricle: a triangle with its base on the rostral margin of the facial colliculus, from "
         f"{FLOOR_MLF_MM} mm off the median sulcus (the medial longitudinal fasciculus; the {FLOOR_MLF_MM} mm is illustrative) to the sulcus limitans, and its apex at the "
         "top of the floor. The facial colliculus is placed by the proportions measured in 40 cadavers (Erginoglu 2026): its "
         "rostral margin 43.6 % of the floor's length below the aqueduct, its caudal margin 43.3 % above the obex; the sulcus "
         "limitans 3.1 mm (right) and 3.0 mm (left) from the median sulcus (the same study).", "area")
    zone("sez_infrafacial", "Infrafacial triangle", "floor", zones_floor["inf"],
         "On the floor of the fourth ventricle: a triangle with its base on the caudal margin of the facial colliculus (median "
         "sulcus to sulcus limitans, placed as for the suprafacial triangle) and its apex next to the median sulcus at the top "
         "of the model's hypoglossal nucleus (the hypoglossal trigone).", "area")
    zone("sez_median_sulcus", "Median sulcus above the facial colliculus", "floor", zones_floor["med"],
         "On the floor of the fourth ventricle: a strip 0.8 mm to each side of the median sulcus (illustrative), from the rostral margin of the "
         "facial colliculus to the top of the floor.", "area")

    # ---- medulla
    per = {}
    bottom = V[medulla, 2].min()
    for sd, sg in sides.items():
        xii = [p for p in nerve_exits["Hypoglossal nerve (XII)"][sd] if abs(p[0]) > 6]
        if len(xii) < 2:
            raise SystemExit(f"hypoglossal rootlets {sd}: {len(xii)} exits")
        xii = np.array(sorted(xii, key=lambda p: -p[2]))
        a = xii[-1]
        dvec = xii[-1] - xii[0]
        dvec /= np.linalg.norm(dvec)
        steps = max(1.0, (a[2] - bottom - 1.0) / max(-dvec[2], 0.3))
        per[sd] = line_zone([a, a + steps * dvec], np.array([sg * 0.7, 1.0, 0]), medulla, 1.0)
        measured[f"hypoglossalRootlets{sd}"] = len(xii)
    zone("sez_anterolateral_sulcus", "Anterolateral (preolivary) sulcus", "medulla", per,
         "The groove in front of the olive along which the model's hypoglossal rootlets leave the medulla, drawn from the lowest "
         "rootlet down to the lower end of the model's medulla (where the first cervical rootlets begin).", "line")

    per = {}
    for sd, sg in sides.items():
        ol = fm[f"Olive.{sd.lower()}"]
        otree = cKDTree(ol)
        c = ol.mean(0)
        lat = np.array([sg * 1.0, 0, 0])
        us = np.arange(-8, 8.01, 0.3)
        vs = np.arange(-9, 9.01, 0.3)
        patch = surf.area(np.array([0, c[1], c[2]]), np.array([0, 1.0, 0]), np.array([0, 0, 1.0]), us, vs,
                          lambda u, v_, q: otree.query(q)[0] < 1.5, lat, medulla)
        per[sd] = {"patch": patch, "anchor": surf.cast(c, lat, medulla)[0]}
    zone("sez_olivary", "Olivary zone", "medulla", per,
         "The surface of the medulla over the model's olive, between the preolivary sulcus in front and the postolivary sulcus behind.", "area")

    per = {}
    for sd, sg in sides.items():
        ol = fm[f"Olive.{sd.lower()}"]
        pts = []
        for z in np.arange(ol[:, 2].max() - 0.5, ol[:, 2].min() + 0.5, -1.0):
            b = ol[np.abs(ol[:, 2] - z) < 0.6]
            if len(b) > 3:
                pts.append(b[np.argmin(b[:, 1])])
        per[sd] = line_zone(pts, np.array([sg * 1.0, -0.5, 0]), medulla, 1.0)
    zone("sez_postolivary_sulcus", "Postolivary (retro-olivary) sulcus", "medulla", per,
         "The groove behind the model's olive: its posterior edge on the surface of the medulla, from its upper to its lower end.", "line")

    dorsal = medulla & (N[:, 1] < -0.2)
    z_top = z_obex - 0.5
    gr, cu, tg = lm["Gracile tubercle"], lm["Cuneate tubercle"], lm["Trigeminal tubercle"]
    for zid, name, xs, how in (
        ("sez_posterior_median_sulcus", "Posterior median sulcus (below the obex)", 0.4,
         "The midline groove on the back of the medulla, from just below the obex (the lower tip of the model's fourth ventricle) "
         "to the lower end of its medulla."),
        ("sez_posterior_intermediate_sulcus", "Posterior intermediate sulcus", (abs(gr[0]) + abs(cu[0])) / 2,
         "The groove between the gracile and cuneate fasciculi on the back of the medulla, midway between the model's gracile and "
         "cuneate tubercles, from below the obex to the lower end of its medulla."),
        ("sez_posterolateral_sulcus", "Posterolateral sulcus", (abs(cu[0]) + abs(tg[0])) / 2,
         "The groove between the cuneate fasciculus and the spinal trigeminal tract, midway between the model's cuneate and "
         "trigeminal tubercles, from below the obex to the lower end of its medulla. In this model the spinal trigeminal shape "
         "is drawn just inside this groove, not outside it; its depth in the medulla is approximate."),
    ):
        per = {}
        for sd, sg in sides.items():
            pts = []
            for z in np.arange(z_top, bottom + 1.0, -1.0):
                b = V[dorsal & (np.abs(V[:, 2] - z) < 0.6) & (np.abs(sg * V[:, 0] - xs) < 1.0) & (sg * V[:, 0] > 0)]
                if len(b):
                    pts.append(np.array([sg * xs, b[:, 1].min(), z]))
            per[sd] = line_zone(pts, np.array([0, -1.0, 0]) + (0 if xs < 1 else 0.5) * np.array([sg, 0, 0]), medulla,
                                0.4 if xs < 1 else 1.0)
        zone(zid, name, "medulla", per, how, "line")
    measured["obexZ"] = round(float(z_obex), 1)
    measured["aqueductOpeningZ"] = round(float(z_aq), 1)
    return zones, measured, zone_surface_check(surf, v4_surf, drawn)


ZONE_PARTS = {"midbrain": ("Midbrain",), "pons": ("Pons",), "floor": ("Pons", "Medulla oblongata"), "medulla": ("Medulla oblongata",)}


def zone_surface_check(surf: Surface, v4_surf: Surface, drawn: dict) -> dict:
    """Whether each zone lies on the surface it is drawn on (validate() checks the figures). For each zone, the share
    of its vertices more than ZONE_OFF_SURFACE_MM from the outer surface of the parts it is drawn on (ZONE_PARTS, both
    halves): further than that from any of their faces, or that deep inside them (from their 0.5 mm solid mask: a face
    inside them, such as where the pons meets the medulla, is not outer surface). For the floor zones also the share
    more than ZONE_FLOOR_FAR_MM from the model's fourth ventricle, and the share facing forwards (on the front of the
    brainstem). (Where another part overlaps a zone's own, as the pons does the midbrain below the inferior colliculus,
    the zone is still on its own part's surface: that is not counted here.)"""
    own: dict[str, Surface] = {}
    for region, bases in ZONE_PARTS.items():
        names = [b + suf for b in bases for suf in (".l", ".r")]
        sub = {}
        for n in names:
            vi = np.nonzero(surf.owner == n)[0]
            remap = np.full(len(surf.V), -1)
            remap[vi] = np.arange(len(vi))
            sub[n] = (surf.V[vi], remap[surf.T[np.isin(surf.T, vi).all(1)]])
        own[region] = Surface(sub)
    out = {}
    for zid, (region, sides) in drawn.items():
        s = own[region]
        v = np.vstack([a for a, _ in sides])
        n = np.vstack([b for _, b in sides])
        q, _ = s.closest(v, every=True)
        off = np.maximum(np.linalg.norm(q - v, axis=1), s.inside_mm(v))
        rec = {"vertices": len(v), "offSurfaceShare": round(float((off > ZONE_OFF_SURFACE_MM).mean()), 4),
               "offSurfaceMaxMm": round(float(off.max()), 2)}
        if region == "floor":
            q4, _ = v4_surf.closest(v, every=True)
            far = np.linalg.norm(q4 - v, axis=1)
            rec.update({"farFromFloorShare": round(float((far > ZONE_FLOOR_FAR_MM).mean()), 4),
                        "farFromFloorMaxMm": round(float(far.max()), 2),
                        "facingForwardShare": round(float((n[:, 1] > 0.3).mean()), 4)})
        out[zid] = rec
    return out


# ---------------------------------------------------------------- validation and finalize
def validate() -> int:
    m = json.loads((GEN / "bs-manifest.json").read_text())
    z = json.loads((GEN / "bs-zones.json").read_text())
    fails, n = [], 0

    def check(ok: bool, msg: str) -> None:
        nonlocal n
        n += 1
        if not ok:
            fails.append(msg)
    for it in m["structures"]:
        c = it["centroid"]
        if c["L"] != c["R"] and abs(c["L"][0] - c["R"][0]) > 1:
            check(c["L"][0] < c["R"][0], f"{it['id']}: left centroid x {c['L'][0]} not left of right {c['R'][0]}")
        check((REPO / "public" / it["file"]).exists(), f"{it['id']}: {it['file']} missing")
        # everything lies in the brainstem's neighbourhood of MNI space
        check(-80 < c["R"][2] < 15 and -75 < c["R"][1] < 15, f"{it['id']}: centroid {c['R']} outside the brainstem region")
    fit = m["fit"]
    check(fit["warpedMedianMm"] < 1.0, f"fit median {fit['warpedMedianMm']} mm")
    # not too small: the corticospinal tract (built separately) runs inside the fitted pons and medulla
    check(fit.get("cstInsideShare", 0) > 0.9, f"corticospinal tract inside the fitted pons and medulla: {fit.get('cstInsideShare')}")
    # not too large, and on the right wall (wall_check, against the T2 template itself): a model fitted to the far wall
    # of the cisterns passed the two checks above and failed every one of these
    check(fit.get("ownWallWithin1mmShare", 0) >= 0.4, f"surface within 1 mm of the brainstem's own tissue-fluid boundary: {fit.get('ownWallWithin1mmShare')}")
    check(fit.get("farWallWithin1mmShare", 1) <= 0.15, f"surface within 1 mm of the cistern's far wall: {fit.get('farWallWithin1mmShare')}")
    check(abs(fit.get("ownWallSignedMedianMm", 9)) <= 1.0, f"surface to its own boundary, signed median: {fit.get('ownWallSignedMedianMm')} mm")
    check(fit.get("solidFluidShare", 1) <= 0.12, f"share of the fitted solid that is fluid on the template: {fit.get('solidFluidShare')}")
    check(fit.get("ventricleFluidShare", 0) >= 0.7, f"share of the model's fourth ventricle that is fluid on the template: {fit.get('ventricleFluidShare')}")
    check(fit.get("aanInVentricleMaxShare", 1) <= 0.15,
          f"arousal nucleus inside the model's fourth ventricle: {fit.get('aanInVentricleWorst')} {fit.get('aanInVentricleMaxShare')}")
    for w in fit.get("widths", []):
        check(w["templateMm"] is not None and 0.8 <= w["modelMm"] / w["templateMm"] <= 1.25,
              f"{w['part']} at z {w['z']}: model {w['modelMm']} mm wide, template tissue {w['templateMm']} mm"
              + ("" if w["templateMm"] is not None else " (template has no fluid here, within 2 mm of the section's middle)"))
    check(len(fit.get("widths", [])) == len(WIDTH_LEVELS), f"the widths at {len(WIDTH_LEVELS)} levels")
    # the outline as drawn, the crus with it (the six halves' widths above cannot see it), by the same bounds
    for w in fit.get("drawnWidths", []):
        check(w["templateMm"] is not None and 0.8 <= w["modelMm"] / w["templateMm"] <= 1.25,
              f"{w['part']} (as drawn) at z {w['z']}: model {w['modelMm']} mm wide, template tissue {w['templateMm']} mm"
              + ("" if w["templateMm"] is not None else " (template has no fluid here, within 2 mm of the section's middle)"))
    check(len(fit.get("drawnWidths", [])) == len(DRAWN_WIDTH_LEVELS), "the drawn outline's widths at three levels")
    check(0.85 < fit["scale"] < 1.2, f"fit scale {fit['scale']}")
    check(len(z["zones"]) >= 14, f"{len(z['zones'])} zones")
    for zz in z["zones"]:
        check(set(zz["anchor"]) == {"L", "R"}, f"{zz['id']}: both sides")
        # drawn on the surface: no vertex off it, and the floor's zones on the floor (not through it onto the front)
        sc = z.get("surfaceCheck", {}).get(zz["id"])
        check(sc is not None, f"{zz['id']}: not checked against the surface")
        if sc is None:
            continue
        check(sc["offSurfaceShare"] == 0, f"{zz['id']}: {sc['offSurfaceShare']} of its vertices more than {ZONE_OFF_SURFACE_MM} mm off the "
              f"outer surface it is drawn on (at most {sc['offSurfaceMaxMm']} mm)")
        if zz["region"] == "floor":
            check(sc.get("farFromFloorShare", 1) == 0 and sc.get("facingForwardShare", 1) == 0,
                  f"{zz['id']}: {sc.get('farFromFloorShare')} of its vertices more than {ZONE_FLOOR_FAR_MM} mm from the fourth ventricle "
                  f"(at most {sc.get('farFromFloorMaxMm')} mm), {sc.get('facingForwardShare')} facing forwards")
    ids = {it["id"] for it in m["structures"]}
    check(all(x["id"] in ids for x in z["zones"]), "every zone has a structure")
    # the HCP-YA tracts: each drawn on both sides, measured, and read where the atlas has it (these bounds are what the
    # build measured in November 2026, with room: a change of space or of file would break them)
    by_id = {it["id"]: it for it in m["structures"]}
    for sid, name, _, _, _ in HCP_TRACTS:
        check(sid in by_id and by_id[sid]["dataset"] == "hcp842", f"{sid}: the tract of the HCP-YA atlas")
        for sd in ("L", "R"):
            f = fit.get("tracts", {}).get(sid, {}).get(sd)
            check(f is not None, f"{sid} {sd}: not measured")
            if f is None:
                continue
            check(by_id[sid]["type"] == "tract" and by_id[sid]["streamlines"][sd] == f["streamlines"] >= 5, f"{sid} {sd}: {f['streamlines']} streamlines")
            for what, a in (("as the atlas has it", f["asAtlas"]), ("as drawn", f)):
                if what == "as the atlas has it":
                    check(-53.5 <= a["zMm"][0] <= -50.0, f"{sid} {sd} {what}: lower end at z {a['zMm'][0]} mm")
                check(-10 <= a["zMm"][1] <= 5, f"{sid} {sd} {what}: upper end at z {a['zMm'][1]} mm")
                check(a["insideShare"] >= 0.5, f"{sid} {sd} {what}: {a['insideShare']} of its points inside the fitted brainstem")
                check(a["outsideMaxMm"] <= 5.0, f"{sid} {sd} {what}: {a['outsideMaxMm']} mm outside the fitted brainstem")
                check(a["inVentricleShare"] <= 0.1, f"{sid} {sd} {what}: {a['inVentricleShare']} of its points in the model's ventricle or aqueduct")
                check(a["fluidShare"] <= 0.55, f"{sid} {sd} {what}: {a['fluidShare']} of its points fluid on the T2 template")
            # moved (brainstem_positions.py): every streamline drawn, its top left where the atlas has it, wholly inside the
            # brainstem and out of the ventricle where the move is complete, its lower end where the tables put it
            check(f["streamlines"] == f["asAtlas"]["streamlines"] and abs(f["zMm"][1] - f["asAtlas"]["zMm"][1]) <= 0.1, f"{sid} {sd}: moved at its upper end")
            check(f["moved"]["points"] > 0 and f["moved"]["outsideMaxMm"] < 0 < f["moved"]["ventricleNearestMm"],
                  f"{sid} {sd}: below z {f['moved']['belowZMm']} its outermost point {f['moved']['outsideMaxMm']} mm outside the brainstem, the nearest {f['moved']['ventricleNearestMm']} mm from the ventricle")
            t = BP.P["tracts"][BP.HCP_YA_MOVED[sid]]
            lo, hi = f["moved"]["lowerEndZMm"]
            if "lowerEndZ" in t:
                check(abs(lo - t["lowerEndZ"]) <= t["lowerEndSpreadMm"] + 0.05 and abs(hi - t["lowerEndZ"]) <= t["lowerEndSpreadMm"] + 0.05,
                      f"{sid} {sd}: lower ends at z {lo} to {hi} mm, not {t['lowerEndZ']} +- {t['lowerEndSpreadMm']}")
            elif "cutZ" in t:
                check(abs(lo - t["cutZ"]) <= t["lowerEndSpreadMm"] + 0.05, f"{sid} {sd}: lowest end at z {lo} mm, not cut at {t['cutZ']} +- {t['lowerEndSpreadMm']}")
                # every streamline ends at the cut or, where the atlas's own ends above it, there
                e = f["lowerEnds"]
                cut, own = (e.get(k, {"streamlines": 0, "zMm": [t["cutZ"]] * 2}) for k in ("cut", "own"))
                check(cut["streamlines"] + own["streamlines"] == f["streamlines"] and "drawnOn" not in e,
                      f"{sid} {sd}: {cut['streamlines']} cut and {own['streamlines']} ending as in the atlas, of {f['streamlines']}")
                check(all(abs(z - t["cutZ"]) <= t["lowerEndSpreadMm"] + 0.05 for z in cut["zMm"]), f"{sid} {sd}: cut at z {cut['zMm']}, not {t['cutZ']} +- {t['lowerEndSpreadMm']}")
                check(own["zMm"][0] >= t["cutZ"] - t["lowerEndSpreadMm"], f"{sid} {sd}: ends as in the atlas at z {own['zMm']}, below the cut")
                print(f"  {sid} {sd}: {cut['streamlines']} streamlines cut at z {cut['zMm']}, {own['streamlines']} end as in the atlas" + (f" at z {own['zMm']}" if own["streamlines"] else ""))
            else:
                check(-53.5 <= lo <= -50.0, f"{sid} {sd}: lowest end at z {lo} mm")
            # the streamline file read in the atlas's own coordinates: its points lie in the atlas's volume of the tract
            check(f["inOwnVolumeShare"] >= 0.99, f"{sid} {sd}: {f['inOwnVolumeShare']} of its points in the atlas's own volume of the tract")
            check(f["belowGridShare"] <= 0.03, f"{sid} {sd}: {f['belowGridShare']} of its points below the atlas's grid")
    # the nuclei moved or drawn anew are the ones the data file lists, and say from what
    for sid in BP.NUCLEI:
        check(by_id.get(sid, {}).get("movedMm", 0) > 0, f"{sid}: not marked as moved")
        it = by_id.get(sid, {})
        check(([it.get("dataset")] if it.get("dataset") != "zanatomy" else []) + it.get("placedFrom", []) == MOVED_NUCLEI[sid][2],
              f"{sid}: from {it.get('dataset')}, placed from {it.get('placedFrom')}")
    # nerves V to XI: outside the brainstem every vertex and triangle as the model has it, what is new inside them
    check(set(fit.get("nerves", {})) == {f"bs_cn_{n}_nerve" for n in BP.NERVES}, f"the nerves laid anew inside the brainstem: {sorted(fit.get('nerves', {}))}")
    for sid, sides in fit.get("nerves", {}).items():
        for sd in ("L", "R"):
            k = sides.get(sd, {})
            check(k.get("outsideVertices", 0) > 0 and k["outsideVertices"] == k["outsideVerticesKept"] and k["outsideTriangles"] == k["outsideTrianglesKept"],
                  f"{sid} {sd}: changed outside the brainstem: {k}")
            check(k.get("newVertices", 0) > 0 and k["newOutsideMm"] <= NERVE_NEW_OUT_MM, f"{sid} {sd}: its new course up to {k.get('newOutsideMm')} mm outside the brainstem")
    # the oculomotor nerve drawn anew (third_nerve_fit): from the ring it joins every vertex and triangle as the model has
    # it; it leaves the brainstem once, between the peduncles; its strands under the surface, its trunk outside it, none of
    # it in the peduncle or over the midline, and clear of the three arteries it passes
    third = fit.get("thirdNerve", {})
    check(set(third) == {"L", "R"}, f"the oculomotor nerve measured on both sides: {sorted(third)}")
    for sd, k in third.items():
        w = f"oculomotor nerve {sd}"
        check((k["keptVertices"], k["keptTriangles"]) == (k["ofVertices"], k["ofTriangles"]) == THIRD_KEPT, f"{w}: changed beyond the ring it joins: {k}")
        e = k["exitMm"]
        side = -1 if sd == "L" else 1
        check(all(lo <= q <= hi for q, (lo, hi) in zip((side * e[0], e[1], e[2]), THIRD_EXIT_MM)), f"{w}: leaves the brainstem at {e}, not between the peduncles")
        check(k["crossings"] == [1, 1, 1, 0], f"{w}: its lines pass the surface {k['crossings']} times")
        check(k["underSurfaceMm"] > 0, f"{w}: a strand {-k['underSurfaceMm']} mm out of the brainstem before the exit")
        check(k["clearMm"] >= THIRD_CLEAR_MM, f"{w}: its trunk {k['clearMm']} mm from the brainstem")
        check(k["peduncleMm"] >= THIRD_CLEAR_MM, f"{w}: {k['peduncleMm']} mm from the peduncle (negative: inside it)")
        check(k["midlineMm"] > 0, f"{w}: over the midline: {k['midlineMm']} mm")
        check(set(k["arteriesMm"]) == set(THIRD_ARTERIES), f"{w}: measured against {sorted(k['arteriesMm'])}")
        for a, gap in k["arteriesMm"].items():
            check(gap >= THIRD_ARTERY_MM, f"{w}: {gap} mm from the {a}")
        check(z["measured"].get(f"oculomotorExit{sd}") == e, f"{w}: its exit on the cards {z['measured'].get(f'oculomotorExit{sd}')}, not {e}")
    # the two zones placed from the source model's nerve: held where they were, both sides, and marked as placed from it
    check(set(BP.P["zonesHeld"]["anchors"]) == set(ZONES_FROM_SOURCE_NERVE), f"the zones held: {sorted(BP.P['zonesHeld']['anchors'])}")
    for zid, at in BP.P["zonesHeld"]["anchors"].items():
        zz = next((x for x in z["zones"] if x["id"] == zid), {"anchor": {}, "construction": ""})
        for sd, side in (("L", -1), ("R", 1)):
            off = np.abs(np.array(zz["anchor"].get(sd, [99, 99, 99])) - np.array(at) * [side, 1, 1]).max()
            check(off <= ZONE_HELD_MM, f"{zid} {sd}: moved from where it is held: {zz['anchor'].get(sd)}, not {at}")
        check(zz["construction"] == ZONES_FROM_SOURCE_NERVE[zid] == by_id.get(zid, {}).get("derivation"), f"{zid}: how it is drawn: {zz['construction']}")
    # the arteries against the brainstem's solids (SolidField: midbrain, crus, pons, medulla): a routed artery's tube
    # wholly outside them, any other no deeper than ARTERY_IN_OTHER_MM (before December 2026 the posterior cerebral
    # artery ran 1.67 mm into the crus where it rounds the peduncle)
    arts = fit.get("arteriesInSolids", [])
    check({a["artery"] for a in arts} == set(ARTERIES), f"the arteries measured against the brainstem's solids: {sorted({a['artery'] for a in arts})}")
    for a in arts:
        bound = ARTERY_IN_MM.get(a["artery"], ARTERY_IN_OTHER_MM)
        check(a["deepestMm"] <= bound, f"{a['artery']} {a['side']}: its tube {a['deepestMm']} mm inside the brainstem's solids "
              f"({a['inside']} of {a['vertices']} vertices; at most {bound} mm)")
    # a nucleus that serves several nerves lists them, the one it is sorted by among them
    for sid, cns in SHARED_NUCLEI.items():
        it = by_id.get(sid, {})
        check(it.get("cranialNerves") == cns and it.get("cranialNerve") in cns, f"{sid}: serves {cns}")
    # the syndromes' lesions: closed shapes wholly under the brainstem's surface, the right one the left one's mirror image,
    # nothing touched on the other side, and every structure of the section measured but the kinds left out
    les = json.loads((GEN / "bs-lesions.json").read_text())["lesions"]
    check(set(les) == set(BL.RULES) and {it["id"] for it in m["structures"] if it.get("category") == "lesion"} == {f"bs_lesion_{k}" for k in BL.RULES},
          f"the syndromes' lesions: {sorted(les)}")
    wanted = {it["id"] for it in m["structures"] if it["category"] not in (*BL.LEFT_OUT, "lesion")} - {BL.PEDUNCLE} | {*DBS_NUCLEI, *WM_TRACTS}
    for lid, x in les.items():
        w = f"lesion {lid}"
        check(set(x["structures"]) == wanted, f"{w}: measured against {len(x['structures'])} structures, not the section's {len(wanted)}: {sorted(set(x['structures']) ^ wanted)}")
        check(x["underSurfaceMm"] > 0, f"{w}: its nearest vertex {x['underSurfaceMm']} mm under the brainstem's surface (negative: outside it)")
        check(x["otherSideShare"] == 0, f"{w}: takes {x['otherSideShare']} of a structure on the other side")
        nodes = {q["name"]: q for q in BL.read_own(BUILD / f"bs_lesion_{lid}.glb")}
        check(set(nodes) == ({"R"} if x["midline"] else {"L", "R"}), f"{w}: its nodes {sorted(nodes)}")
        for sd, q in nodes.items():
            t = q["I"].reshape(-1, 3)
            check(is_closed(t, 0) and signed_volume(q["P"], t) > 0, f"{w} {sd}: closed and wound outwards")
        if not x["midline"]:
            check(np.array_equal(nodes["L"]["P"] * [-1, 1, 1], nodes["R"]["P"]), f"{w}: the right one is not the left one's mirror image")
        for sid, k in x["structures"].items():
            lo, hi = min(k["share"].values()), max(k["share"].values())
            cut = "strands" in k and hi > 0 and all(c[0] == c[1] > 0 for c in k["strands"].values())
            want = "taken" if (cut if "strands" in k else lo >= BL.TAKEN) else "spared" if hi <= BL.SPARED else "part"
            check(k["status"] == want, f"{w}: {sid} {k}, not {want}")
    print(f"brainstem validation: {n - len(fails)}/{n} checks passed")
    for f in fails:
        print("FAIL", f)
    return 1 if fails else 0


def finalize() -> None:
    """After compress.mjs: drop compressed files of structures that no longer exist, fill in file sizes and
    copy the manifest next to the assets."""
    p = GEN / "bs-manifest.json"
    m = json.loads(p.read_text())
    keep = {Path(it["file"]).name for it in m["structures"]}
    for f in (PUBLIC / KIND).glob("*.glb"):
        if f.name not in keep:
            f.unlink()
    for it in m["structures"]:
        it["bytes"] = (REPO / "public" / it["file"]).stat().st_size
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    shutil.copy(p, PUBLIC / "bs-manifest.json")


if __name__ == "__main__":
    if sys.argv[1:] == ["finalize"]:
        finalize()
        sys.exit(validate())
    if sys.argv[1:] == ["tracts"]:
        sys.exit(tracts_only())
    if sys.argv[1:] == ["nuclei"]:
        sys.exit(nuclei_only())
    if sys.argv[1:] == ["aan"]:
        sys.exit(aan_only())
    if sys.argv[1:] == ["positions"]:
        sys.exit(positions_only())
    if sys.argv[1:] == ["lesions"]:
        sys.exit(lesions_only())
    if sys.argv[1:] == ["cst"]:
        sys.exit(cst_only())
    sys.exit(main())
