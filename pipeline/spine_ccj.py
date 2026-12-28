"""The spine section's craniocervical junction (region 'ccj') from its own CT: VerSe sub-gl090 (CC BY-SA 4.0), a
cervical scan that reaches the clivus (the whole-spine CT the other regions use stops 8 mm above C1).

  pipeline/.venv/bin/python -I -W ignore pipeline/spine_ccj.py      (after spine_build.py, which also runs it; then
  node pipeline/compress.mjs spine and spine_build.py finalize, as after spine_build.py)

Inputs
  pipeline/data/raw/verse/sub-gl090/      CT (0.27 x 0.27 x 1.25 mm), hand-corrected vertebra masks C1-T3, centroids
  pipeline/data/build/spine/ccj/ts/       TotalSegmentator segmentations of it (spine_segment.py --ccj): skull, canal
Writes
  pipeline/data/build/spine/sp_ccj_*.glb  the occipital bone around the foramen magnum, C1, C2, C3, the dural sac; the
                                          C1 and C2 nerve roots, schematic (roots(): the cervical region's rules,
                                          spine_build.upper_roots, without a vertebral artery, which is not drawn here)
  public/assets/spine/ccj_midsag.png      the midsagittal CT the measurements are drawn on in the card
  the 'ccj' structures of src/data/generated/spine-manifest.json and the 'ccj' entry of spine-levels.json: the
  landmarks and measurements of the junction in its midsagittal plane (Fidan 2026's definitions), and `placed`: the two
  roots against the bone as drawn and what was measured of each (as spine-levels.json's own `placed` for the others)

With --artery (the skull base dissection module's far lateral steps 1 and 2; v3_artery() below), only
  pipeline/data/build/spine/sp_ccj_vertebral_artery.glb   the V3 segment of the vertebral artery, drawn by rule
  src/data/generated/dissection-ccj.json                  its entry and what was found on this CT, and copies of the
                                                          junction's manifest entries
  then `node pipeline/compress.mjs spine sp_ccj_vertebral_artery.glb` and `--artery-bytes`.

Space: RAS millimetres of this CT, moved so the origin is the tip of the dens. A second subject: not registered to the
whole-spine CT, and shown on its own.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
from scipy import ndimage

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from build import isosurface  # noqa: E402
from glb import write_glb  # noqa: E402
import spine_build as B  # noqa: E402
import spine_geom as G  # noqa: E402
from drawn_bone import DrawnBone  # noqa: E402

SUBJECT = "sub-gl090"
RAW = ROOT / "data" / "raw" / "verse" / SUBJECT
CT = RAW / f"{SUBJECT}_dir-ax_ct.nii.gz"
MASK = RAW / f"{SUBJECT}_dir-ax_seg-vert_msk.nii.gz"
CTD = RAW / f"{SUBJECT}_dir-ax_seg-subreg_ctd.json"
TS = ROOT / "data" / "build" / "spine" / "ccj" / "ts"
STEP = 0.5            # mm: the thick-sliced CT is resampled to this grid before its surfaces are taken
SLAB = 1.5            # mm either side of the midsagittal plane: the measurements' landmarks lie within it
PLANE_SHIFTS = (-1.0, -0.5, 0.5, 1.0)  # mm: the plane moved this far sideways, for each measurement's range
OCCIPUT_REACH = 50.0  # mm around the middle of the foramen magnum: the part of the skull drawn
# the card's midsagittal image: this box (scene y anterior, z cranial; mm), PX px per mm, a slab IMAGE_SLAB mm thick
# averaged, bone window
IMAGE_BOX = ((-55.0, 30.0), (-50.0, 28.0))
PX = 5
IMAGE_SLAB = 2.0
WINDOW = (-200.0, 1400.0)   # HU at black and at white
VERTEBRAE = {1: "C1", 2: "C2", 3: "C3"}
OCCIPUT = 40          # the occipital bone's label beside VerSe's vertebra labels, on the grid the roots are drawn on
DATASET = {
    "name": "VerSe cervical CT (sub-gl090) with TotalSegmentator segmentations",
    "licence": B.DATASET["licence"],
    "note": "The craniocervical junction comes from a second adult CT of the VerSe dataset (a cervical scan, 0.27 x 0.27 "
            "x 1.25 mm), not the whole-spine CT of the other regions, whose field of view ends just above C1. "
            "Coordinates are millimetres from the tip of the dens. C1-C3: CT surfaces within reach of VerSe's "
            "hand-corrected masks; the occipital bone (cut 50 mm around the foramen magnum) and the canal contents: "
            "TotalSegmentator segmentations of the same CT. The C1 and C2 nerve roots are schematic, drawn by the "
            "cervical region's rules on this CT's bone; no vertebral artery is drawn in this view.",
}


def iso(vol: np.ndarray, aff: np.ndarray, order: int) -> tuple[np.ndarray, np.ndarray]:
    """Resample a block to STEP mm voxels (its corner voxels kept in place) and give the new grid's affine."""
    zooms = np.sqrt((aff[:3, :3] ** 2).sum(0))
    shape = np.maximum(np.round((np.array(vol.shape) - 1) * zooms / STEP).astype(int) + 1, 2)
    out = ndimage.zoom(vol, (shape - 1) / (np.array(vol.shape) - 1), order=order, mode="nearest", grid_mode=False)
    a = aff.copy()
    a[:3, :3] = aff[:3, :3] * ((np.array(vol.shape) - 1) / (np.array(out.shape) - 1))
    return out, a


def block(arr: np.ndarray, sel: np.ndarray, margin: int) -> tuple:
    idx = np.argwhere(sel)
    lo, hi = np.maximum(idx.min(0) - margin, 0), np.minimum(idx.max(0) + margin + 1, arr.shape)
    return tuple(slice(a, b) for a, b in zip(lo, hi))


def mesh_of(ct: np.ndarray, sel: np.ndarray, aff: np.ndarray, faces: int, bone: bool, other: np.ndarray | None = None):
    """A surface from a mask: for bone the CT's BONE_HU surface within reach of the mask (as the vertebrae of the
    whole-spine CT, and as there kept out of the other bones' masks, `other`), otherwise the mask's own; on the
    resampled grid."""
    cr = block(sel, sel, 6)
    a = aff.copy()
    a[:3, 3] = nib.affines.apply_affine(aff, [s.start for s in cr])
    m, a2 = iso(sel[cr].astype(np.float32), a, 1)
    if bone:
        c, _ = iso(ct[cr], a, 1)
        vol = B.bone_volume(c, m > 0.5, STEP, None if other is None else iso(other[cr].astype(np.float32), a, 1)[0] > 0.5)
        return isosurface(vol, a2, B.BONE_HU, B.SIGMA_VOX, faces)
    return isosurface(m, a2, 0.5, 1.5, faces)


def slab_points(sel: np.ndarray, aff: np.ndarray, o: np.ndarray) -> np.ndarray:
    """A mask's voxel centres within SLAB mm of the midsagittal plane (x = 0 here), in the scene's millimetres."""
    p = nib.affines.apply_affine(aff, np.argwhere(sel)) - o
    return p[np.abs(p[:, 0]) <= SLAB]


def nearest(a: np.ndarray, b: np.ndarray) -> tuple[float, np.ndarray, np.ndarray]:
    """The closest pair between two point sets (sagittal y, z only: the slab's thickness is not part of a distance
    measured on a midsagittal image)."""
    from scipy.spatial import cKDTree
    t = cKDTree(b[:, 1:])
    d, j = t.query(a[:, 1:])
    i = int(np.argmin(d))
    return float(d[i]), a[i], b[j[i]]


def line_fit(p: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """A line through sagittal points (y, z): its centre and unit direction, pointing cranially."""
    q = p[:, 1:]
    c = q.mean(0)
    d = np.linalg.svd(q - c, full_matrices=False)[2][0]
    return c, (d if d[1] > 0 else -d)


def measure(ct: np.ndarray, m: np.ndarray, skull: np.ndarray, aff: np.ndarray, o: np.ndarray) -> dict:
    """The junction's landmarks and measurements in its midsagittal plane, by Fidan 2026's definitions: ADI (the
    anterior arch of C1 to the closest point of the dens), PADI (the dens's posterior border to the closest point of
    the C1 posterior arch), McRae's line (basion to opisthion) and the dens tip's distance below it, BDI (basion to
    the tip of the dens), BAI (basion to the rostral extension of the posterior axial line, the line along the back of
    the C2 body) and the clivus-canal angle (Wackenheim: the clivus's posterior surface against the posterior axial
    line). Bone of the skull: the CT above BONE_HU within reach of TotalSegmentator's skull."""
    c1, c2 = slab_points(m == 1, aff, o), slab_points(m == 2, aff, o)
    bone = ct > B.BONE_HU
    # (the vertebrae's own bone, and a voxel around it, is never the skull's: the dens tip lies close under the basion)
    # TotalSegmentator's skull is coarse: its bone is the CT's within about 1 mm in-plane and one 1.25 mm slice of it
    flat = np.zeros((3, 3, 3), bool)
    flat[:, :, 1] = ndimage.generate_binary_structure(2, 1)
    reach = ndimage.binary_dilation(ndimage.binary_dilation(skull, flat, iterations=4))
    sk = slab_points(bone & reach & ~ndimage.binary_dilation(m > 0), aff, o)
    tip = c2[c2[:, 2] > c2[:, 2].max() - 0.01].mean(0)    # the centre of C2's top slice here (the origin)
    # C1's arches: in front of and behind the dens
    ant, post = c1[c1[:, 1] > tip[1]], c1[c1[:, 1] < tip[1] - 5]
    dens = c2[c2[:, 2] > ant[:, 2].min() - 5]
    adi, a1, a2 = nearest(ant, dens)
    padi, p1, p2 = nearest(dens, post)
    # the basion: the clivus's lowest point (skull bone near the dens, short of the face); the opisthion: the point of
    # the foramen magnum's posterior margin closest to it
    clivus = sk[(sk[:, 1] > tip[1] - 8) & (sk[:, 1] < tip[1] + 20) & (sk[:, 2] > tip[2] - 5)]
    basion = clivus[np.argmin(clivus[:, 2])]
    back = sk[(sk[:, 1] < post[:, 1].max()) & (sk[:, 2] > basion[2] - 10)]
    opisthion = back[np.argmin(np.linalg.norm(back[:, 1:] - basion[1:], axis=1))]
    mcrae = float(np.linalg.norm(basion[1:] - opisthion[1:]))
    u = (basion[1:] - opisthion[1:]) / mcrae
    nrm = np.array([-u[1], u[0]]) if u[0] > 0 else np.array([u[1], -u[0]])
    nrm = nrm if nrm[1] > 0 else -nrm                     # pointing cranially
    below = float(-(tip[1:] - opisthion[1:]) @ nrm)       # the dens tip's distance below the line (positive: below)
    bdi = float(np.linalg.norm(basion[1:] - tip[1:]))
    # the posterior axial line: the back of the C2 body, slice by slice the most posterior point of the axis's front
    # part (in front of the canal), from its lower endplate to the base of the dens
    z0, z1 = c2[:, 2].min() + 2, tip[2] - 18
    border = []
    zr = np.round(c2[:, 2], 1)
    for z in np.unique(zr):
        if not z0 <= z <= z1:
            continue
        q = c2[zr == z]
        front = q[q[:, 1] > tip[1] - 14]                  # the body (the arch lies well behind the canal)
        if len(front):
            border.append(front[np.argmin(front[:, 1])])
    border = np.array(border)
    pc, pd = line_fit(border)
    rel = basion[1:] - pc
    bai = float(rel[0] * pd[1] - rel[1] * pd[0])          # signed: positive when the basion lies in front of the line
    bai = bai if pd[1] > 0 else -bai
    t_top = float(rel @ pd)
    # the clivus's posterior surface: per slice above the basion, its most posterior bone
    cl = []
    zr = np.round(clivus[:, 2], 1)
    for z in np.unique(zr):
        if z < basion[2] + 2:
            continue
        q = clivus[zr == z]
        cl.append(q[np.argmin(q[:, 1])])
    cl = np.array(cl)
    cc, cd = line_fit(cl)
    cca = float(np.degrees(np.arccos(np.clip(cd @ -pd, -1, 1))))   # clivus upwards against the axial line downwards
    v3 = lambda q: [0.0, round(float(q[0]), 2), round(float(q[1]), 2)] if len(q) == 2 else [round(float(x), 2) for x in q]  # noqa: E731
    lo = pc + pd * float(((border[:, 1:] - pc) @ pd).min())
    return {
        "slab": SLAB,
        "landmarks": {"densTip": v3(tip), "basion": v3(basion), "opisthion": v3(opisthion),
                      "adi": [v3(a1), v3(a2)], "padi": [v3(p1), v3(p2)],
                      "axialLine": [v3(lo), v3(pc + pd * t_top)],
                      "clivusLine": [v3(cc + cd * float(min((cl[:, 1:] - cc) @ cd))), v3(cc + cd * float(max((cl[:, 1:] - cc) @ cd)))]},
        "measurements": {"adi": round(adi, 1), "padi": round(padi, 1), "mcrae": round(mcrae, 1), "densBelowMcRae": round(below, 1),
                         "bdi": round(bdi, 1), "bai": round(bai, 1), "cca": round(cca, 0)},
        "clivusMm": round(float(np.ptp(cl[:, 2])), 1), "axialPoints": int(len(border)),
    }


def midsagittal_image(ct: np.ndarray, aff: np.ndarray, o: np.ndarray) -> dict:
    """The junction's midsagittal plane as an image (anterior on the left, as seen from the patient's left), for the
    card: the CT averaged over IMAGE_SLAB mm across the plane, in a bone window."""
    from PIL import Image
    (y0, y1), (z0, z1) = IMAGE_BOX
    ys = np.arange(y1, y0, -1 / PX)                    # left to right: anterior to posterior
    zs = np.arange(z1, z0, -1 / PX)                    # top to bottom
    inv = np.linalg.inv(aff)
    acc = np.zeros((len(zs), len(ys)), np.float32)
    xs = np.linspace(-IMAGE_SLAB / 2, IMAGE_SLAB / 2, 5)
    Z, Y = np.meshgrid(zs, ys, indexing="ij")
    for x in xs:
        p = np.stack([np.full(Y.size, x), Y.ravel(), Z.ravel()], 1) + o
        acc += ndimage.map_coordinates(ct, nib.affines.apply_affine(inv, p).T, order=1, mode="nearest").reshape(Y.shape)
    img = np.clip((acc / len(xs) - WINDOW[0]) / (WINDOW[1] - WINDOW[0]), 0, 1)
    out = B.PUBLIC / "spine" / "ccj_midsag.png"
    Image.fromarray((img * 255).astype(np.uint8)).save(out, optimize=True)
    return {"file": "assets/spine/ccj_midsag.png", "width": len(ys), "height": len(zs), "pxPerMm": PX, "left": y1, "top": z1,
            "slab": IMAGE_SLAB}


def root_scene(ct: np.ndarray, m: np.ndarray, occ: np.ndarray, cord: np.ndarray, aff: np.ndarray, o: np.ndarray) -> B.UpperScene:
    """What the C1 and C2 roots are drawn from on this CT (spine_build.UpperScene): a block round the atlas (as the
    cervical region's), resampled to STEP mm as the bones' surfaces are, with VerSe's labels and the occipital bone
    (OCCIPUT) on it; the bone labelled from the CT; the bones as they are drawn, as one solid (each cut as mesh_of()
    cuts it: the CT within reach of its mask, kept out of the others', smoothed, at BONE_HU), and the atlas alone; the
    dural sac; the centres of C1, C2 and C3 from VerSe's centroid file. No vertebral artery: none is drawn here."""
    C = {c["label"]: nib.affines.apply_affine(aff, [c["X"], c["Y"], c["Z"]]) for c in json.loads(CTD.read_text()) if "label" in c}
    corners = np.array([[x, y, z] for x in (-50, 50) for y in (-60, 45) for z in (-50, 60)], float)
    span = nib.affines.apply_affine(np.linalg.inv(aff), C[1] + corners)
    lo = np.maximum(np.floor(span.min(0)).astype(int), 0)
    hi = np.minimum(np.ceil(span.max(0)).astype(int) + 1, ct.shape)
    cr = tuple(slice(int(a), int(b)) for a, b in zip(lo, hi))
    a = B.block_affine(aff, cr)
    ct_i, a2 = iso(ct[cr], a, 1)
    vm = np.zeros(ct_i.shape, np.uint8)
    vm[iso(occ[cr].astype(np.float32), a, 1)[0] > 0.5] = OCCIPUT
    for lab in np.unique(m[cr]):
        if lab:
            vm[iso((m[cr] == lab).astype(np.float32), a, 1)[0] > 0.5] = lab
    vox = np.abs(np.diag(a2)[:3])
    # the bone labelled from the CT (as upper_cervical_roots labels it): the occipital bone has its own label, so the
    # condyles, which lie within reach of the atlas's mask, are not read as the atlas
    bright = ndimage.gaussian_filter(ct_i, B.SIGMA_VOX) > B.BONE_HU
    dist, ind = ndimage.distance_transform_edt(vm == 0, sampling=vox, return_indices=True)
    lab = np.where(bright & (dist <= B.MASK_REACH_MM), vm[tuple(ind)], 0).astype(vm.dtype)
    solid = B.drawn_solid(ct_i, vm, STEP, extra=(OCCIPUT,))
    atlas = ndimage.binary_fill_holes(ndimage.gaussian_filter(B.bone_volume(ct_i, vm == 1, STEP, vm > 0), B.SIGMA_VOX) > B.BONE_HU)
    sac_pts = nib.affines.apply_affine(a2, np.argwhere(iso(cord[cr].astype(np.float32), a, 1)[0] > 0.5))
    return B.UpperScene(o, a2, lab, DrawnBone(solid, a2), sac_pts, C[1], C[2], C[3], atlas=DrawnBone(atlas, a2),
                        occiput=nib.affines.apply_affine(a2, np.argwhere(lab == OCCIPUT)))


def roots(report: dict, sc: B.UpperScene) -> tuple[list[dict], dict]:
    """The junction's C1 and C2 roots, schematic: the cervical region's rules (spine_build.upper_roots) on this CT,
    without a vertebral artery. The C2 root as there. The C1 root sideways on the arch from the sac into the artery's
    groove as the bone shows it (spine_build.atlas_groove) and along it, midway across the arch behind the lateral
    mass; this CT holds the occipital bone, so its exit from the sac between the occiput and the atlas is drawn. Returns the manifest's items and what was
    measured of the roots as drawn (`placed`, as spine-levels.json's `placed` holds the other roots')."""
    res = B.upper_roots(sc, " (junction)")
    m1 = res["measured"]["C1"]
    base = {"token": "spRoot", "layer": "tracts", "category": "root", "region": "ccj", "schematic": True}
    items = [
        {**base, "id": "sp_ccj_root_c1", "name": "C1 nerve root (junction CT)", "centroid": B.side_centroids(res["C1"]),
         "source": "Schematic: leaves the wall of the dural sac between the occipital bone above and the posterior arch of the "
                   "atlas below and runs sideways on the top of the arch, into the vertebral artery's groove and along it, "
                   "midway between the foot of the lateral mass's posterior wall and the arch's posterior edge, to the groove's "
                   "lateral end beside the lateral mass (on the arch from "
                   f"{m1['L']['medialEndFromMidlineMm']:g} to {m1['L']['lateralEndFromMidlineMm']:g} mm from the midline on the left, "
                   f"{m1['R']['medialEndFromMidlineMm']:g} to {m1['R']['lateralEndFromMidlineMm']:g} mm on the right). The groove is "
                   f"found on the bone alone: where the lateral mass stands at least {B.GROOVE_WALL_MM:g} mm above the level floor "
                   f"behind it ({m1['L']['grooveFromMidlineMm'][0]:g} to {m1['L']['grooveFromMidlineMm'][1]:g} mm from the midline on "
                   f"the left, {m1['R']['grooveFromMidlineMm'][0]:g} to {m1['R']['grooveFromMidlineMm'][1]:g} mm on the right). The vertebral artery, which lies over the nerve in the groove, is not drawn in "
                   "this view. No ganglion is drawn (one has been reported in less than a tenth of dissections: Lake 2018) and no "
                   f"rami. Kept out of the bone as it is drawn; drawn {2 * B.C1_ROOT_RADIUS:g} mm thick (not to scale)"},
        {**base, "id": "sp_ccj_root_c2", "name": "C2 nerve root (junction CT)", "centroid": B.side_centroids(res["C2"]),
         "source": B.c2_root_source(res["scale"], ". Kept out of the bone as it is drawn; drawn "
                                    f"{2 * B.ROOT_RADIUS:g} mm thick (not to scale). Its ventral ramus, the muscle and the "
                                    "vertebral artery are not drawn")},
    ]
    for it, lv in zip(items, ("C1", "C2")):
        write_glb(B.BUILD / f"{it['id']}.glb", B.mesh_nodes(res[lv]), {"id": it["id"]})
        report[it["id"]] = it
    placed = {"rootInBoneMm": res["depth"], "ganglionScale": res["scale"], "upperCervicalRoots": res["measured"]}
    print(f"junction roots: left in the bone (mm) {res['intrusion']}; deepest vertex in the drawn bone (mm) {res['depth']}")
    for lv in ("C1", "C2"):
        for sd in ("L", "R"):
            print(f"  {lv} {sd}: {res['measured'][lv][sd]}")
    return items, placed


def load() -> tuple:
    """The CT, VerSe's vertebra masks, TotalSegmentator's skull and canal contents, the CT's affine, and the origin
    (RAS mm of the CT): the tip of the dens (the centre of C2's highest slice near the midline)."""
    img = nib.load(CT)
    ct = np.asanyarray(img.dataobj).astype(np.float32)
    aff = img.affine
    m = np.asanyarray(nib.load(MASK).dataobj).astype(np.int16)
    skull = np.asanyarray(nib.load(TS / "craniofacial_structures" / "skull.nii.gz").dataobj) > 0
    cord = np.asanyarray(nib.load(TS / "total" / "spinal_cord.nii.gz").dataobj) > 0
    c2 = nib.affines.apply_affine(aff, np.argwhere(m == 2))
    mid = np.median(c2[:, 0])
    near = c2[np.abs(c2[:, 0] - mid) < SLAB]
    o = near[near[:, 2] > near[:, 2].max() - 0.01].mean(0)
    return ct, m, skull, cord, aff, o


def occiput_of(skull: np.ndarray, aff: np.ndarray, o: np.ndarray, meas: dict) -> np.ndarray:
    """The skull drawn: OCCIPUT_REACH mm around the middle of the foramen magnum (basion to opisthion)."""
    a_o = aff.copy()
    a_o[:3, 3] -= o
    fm = (np.array(meas["landmarks"]["basion"]) + np.array(meas["landmarks"]["opisthion"])) / 2
    idx = np.argwhere(skull)
    keep = np.linalg.norm(nib.affines.apply_affine(a_o, idx) - fm, axis=1) < OCCIPUT_REACH
    occ = np.zeros_like(skull)
    occ[tuple(idx[keep].T)] = True
    return occ


def build(report: dict) -> tuple[list[dict], dict, dict]:
    """The junction's structures (for the manifest), its measurements, and the dataset note."""
    ct, m, skull, cord, aff, o = load()
    meas = measure(ct, m, skull, aff, o)
    # how much each value depends on where exactly the midsagittal plane is: its range with the plane moved sideways
    alt = [measure(ct, m, skull, aff, o + [dx, 0, 0])["measurements"] for dx in PLANE_SHIFTS]
    meas["range"] = {k: [min([v] + [a[k] for a in alt]), max([v] + [a[k] for a in alt])] for k, v in meas["measurements"].items()}
    meas["note"] = DATASET["note"]
    meas["image"] = midsagittal_image(ct, aff, o)
    a_o = aff.copy()
    a_o[:3, 3] -= o
    occ = occiput_of(skull, aff, o, meas)
    cord[:, :, :np.argwhere(m == 3)[:, 2].min()] = False   # the canal's contents from C3 up
    parts = [("sp_ccj_occiput", "Occipital bone (around the foramen magnum)", "spBone", "nuclei", "bone", occ, 30000, True,
              "TotalSegmentator craniofacial_structures: skull, within 50 mm of the middle of the foramen magnum, its CT surface")]
    for lab, name in VERTEBRAE.items():
        parts.append((f"sp_ccj_{name.lower()}", f"{name} (junction CT)", "spBone", "nuclei", "bone", m == lab, 9000, True,
                      f"CT surface at {B.BONE_HU} HU within reach of VerSe's hand-corrected mask for {name}, kept out of the other bones' masks"))
    parts.append(("sp_ccj_dural_sac", "Dural sac (spinal canal contents, junction CT)", "spCord", "tracts", "neural",
                  cord, 6000, True, "TotalSegmentator total: spinal_cord"))
    items = []
    for sid, name, token, layer, cat, sel, faces, bone, src in parts:
        if sel.sum() < 50:
            raise SystemExit(f"{sid}: empty")
        # (each bone kept out of the others' masks: the skull and the three vertebrae share no bone)
        mesh = mesh_of(ct, sel, a_o, faces, bone and cat == "bone", (occ | (m > 0)) & ~sel if cat == "bone" else None)
        write_glb(B.BUILD / f"{sid}.glb", B.halves(mesh, 0.0), {"id": sid})
        items.append({"id": sid, "name": name, "token": token, "layer": layer, "category": cat, "region": "ccj",
                      "faces": int(len(mesh.faces)), "centroid": mesh.centroid.round(2).tolist(), "source": src})
        report[sid] = items[-1]
        print(f"{sid:20s} faces {len(mesh.faces):6d} centroid {mesh.centroid.round(1)}")
    # the C1 and C2 roots, schematic, against the bones as drawn above
    root_items, meas["placed"] = roots(report, root_scene(ct, m, occ, cord, aff, o))
    return items + root_items, meas, DATASET


# ---------------------------------------------------------------- the V3 segment of the vertebral artery, by rule
# For the skull base dissection module's far lateral steps 1 and 2, which show this junction on its own (the Spine
# module's 'ccj' region draws no artery, and this leaves its files alone: `--artery` writes only the artery's GLB and
# src/data/generated/dissection-ccj.json). Its course is the cervical region's rule (spine_build.vertebral_artery) from
# C2 up, on this CT's bone: through the transverse foramina of C2 and C1 as found on this CT
# (spine_geom.transverse_foramina), up out of the C1 foramen, behind the lateral mass and over the groove on the
# posterior arch (the lowest point of the arch's top 10-20 mm from the midline: spine_build.atlas_groove_point), lifted
# off the groove's floor as there so that the C1 root lies beneath it, to the dural sac (where it would pierce the
# dura: the sac's point nearest the cervical rule's dura point).
V3_ID = "sp_ccj_vertebral_artery"
V3_JSON = B.GEN / "dissection-ccj.json"
# TODO(verify): a drawing width, not a measurement: none of the ten papers the dissection module rests on gives the
# artery's calibre here, so it is drawn as thick as the cervical region's schematic artery (spine_build.VA_RADIUS)
V3_RADIUS = B.VA_RADIUS
V3_NAME = "V3 segment of the vertebral artery (junction CT, drawn by rule)"


def v3_artery(sc: B.UpperScene, c1_root: dict) -> tuple[dict, dict]:
    """The V3 segment, both sides, drawn by rule (see above). `c1_root`: the C1 root's meshes as drawn (model
    coordinates, per side), which the artery is measured against. Returns the meshes (model coordinates, per side) and
    what was found and measured on this CT (model coordinates, mm)."""
    from scipy.spatial import cKDTree
    o, a2, lab, bone = sc.o, sc.a2, sc.lab, sc.bone
    c1, c2, c3 = sc.c1, sc.c2, sc.c3
    grid = G.Grid(lab, a2)
    F1, F2 = G.frame(c1 + (c1 - c2), c2), G.frame(c1, c3)     # the frames vertebral_artery() and upper_roots() take
    tf = {}
    for lv, c, F in (("C1", c1, F1), ("C2", c2, F2)):
        can = None
        for dw in (0.0, 3.0, -3.0, 6.0):
            can = G.canal(grid, B.LABEL_OF[lv], c + dw * F[2], F)
            if can:
                break
        tf[lv] = G.transverse_foramina(grid, B.LABEL_OF[lv], c, F, can["halfWidth"] + 2 if can else 14.0)
    P1 = nib.affines.apply_affine(a2, np.argwhere(lab == B.LABEL_OF["C1"]))
    rel = (P1 - c1) @ F1.T                                   # the atlas's bone in its own frame
    occ_tree = cKDTree(sc.occiput)
    # what the artery is kept out of: the bone as drawn and the C1 root as drawn (the root lies beneath it in the
    # groove: the voxels within the root's radius of its surface's vertices are the root's)
    solid = bone.sd <= 0
    verts = np.vstack([np.asarray(c1_root[sd][0]) + o for sd in ("L", "R")])
    lo = np.maximum(np.floor(nib.affines.apply_affine(np.linalg.inv(a2), verts).min(0) - 4).astype(int), 0)
    hi = np.minimum(np.ceil(nib.affines.apply_affine(np.linalg.inv(a2), verts).max(0) + 4).astype(int), solid.shape)
    ijk = np.stack(np.meshgrid(*[np.arange(a, b) for a, b in zip(lo, hi)], indexing="ij"), -1).reshape(-1, 3)
    near_root = cKDTree(verts).query(nib.affines.apply_affine(a2, ijk), distance_upper_bound=B.C1_ROOT_RADIUS)[0] <= B.C1_ROOT_RADIUS
    solid[tuple(ijk[near_root].T)] = True
    both = DrawnBone(solid, a2)
    clear_mm = max(B.VA_CLEAR_MM, B.VA_KEEP_OFF_MM)
    over = 2 * B.C1_ROOT_RADIUS + B.ROOT_CLEAR_MM + B.VA_KEEP_OFF_MM + B.VA_LIFT_SLACK_MM
    rise = over - B.VA_ON_GROOVE_MM
    parts, found = {}, {}
    for sd, sg in (("L", -1), ("R", 1)):
        if tf["C1"][sd] is None or tf["C2"][sd] is None:
            raise SystemExit(f"V3 {sd}: the transverse foramen of C1 or C2 was not found ({tf})")
        f2, f1 = np.array(tf["C2"][sd]["centre"]), np.array(tf["C1"][sd]["centre"])
        best = B.atlas_groove_point(rel, sg)
        if best is None:
            raise SystemExit(f"V3 {sd}: the groove on the posterior arch of C1 was not found")
        gr = B.atlas_groove(rel, sg, abs(float(best[0])))
        t1 = (f1 - c1) @ F1.T
        # the cervical rule's points: above the C1 foramen, behind the lateral mass, over the groove, at the dura
        q1 = c1 + t1[0] * F1[0] + (t1[1] - 2) * F1[1] + (t1[2] + 7) * F1[2]
        q2 = c1 + 0.5 * (t1[0] + best[0]) * F1[0] + 0.5 * (t1[1] - 2 + best[1]) * F1[1] + (best[2] + 4 + rise) * F1[2]
        g = c1 + best @ F1 + (V3_RADIUS + over) * F1[2]
        dura0 = c1 + sg * 10 * F1[0] + (best[1] + 4) * F1[1] + (best[2] + 8 + rise) * F1[2]
        # the dura on this CT: the point of the dural sac as segmented nearest that point (the segmentation ends below
        # the foramen magnum, so this is on its upper edge where the point lies above it)
        wall = sc.sac_pts[np.argmin(np.linalg.norm(sc.sac_pts - dura0, axis=1))]
        spline = G.resample(G.catmull([f2, f1, q1, q2, g, wall], 8), B.PATH_STEP_MM)
        pins = tuple(int(np.argmin(np.linalg.norm(spline - q, axis=1))) for q in (f2, f1, g))
        cv, led = both.thread(spline, V3_RADIUS + clear_mm, pins, near=B.VA_THREAD_NEAR)
        cv, left = both.clear(cv, V3_RADIUS + clear_mm, fixed=1)
        cv = G.resample(cv, B.PATH_STEP_MM)
        room = np.clip(both.dist(cv) - clear_mm, B.VA_MIN_RADIUS, V3_RADIUS)
        radius = room.copy()
        for _ in range(4):   # tapering into and out of a narrow place, never wider than the room (as the cervical rule)
            radius[1:-1] = np.minimum(room[1:-1], 0.5 * radius[1:-1] + 0.25 * (radius[:-2] + radius[2:]))
        parts[sd] = G.tube(cv - o, radius)
        k_g = int(np.argmin(np.linalg.norm(cv - g, axis=1)))
        root = cKDTree(np.asarray(c1_root[sd][0]) + o)
        gap_root = root.query(cv)[0] - radius
        surf = np.asarray(parts[sd][0]) + o
        mm = lambda x: (np.asarray(x) - o).round(2).tolist()   # noqa: E731
        found[sd] = {
            "c2Foramen": {**{k: tf["C2"][sd][k] for k in ("area", "width", "depth")}, "centre": mm(f2)},
            "c1Foramen": {**{k: tf["C1"][sd][k] for k in ("area", "width", "depth")}, "centre": mm(f1)},
            "groovePoint": mm(c1 + best @ F1), "groovePointFromMidlineMm": round(abs(float(best[0])), 1),
            "grooveFromMidlineMm": [round(float(gr["u"][0]), 1), round(float(gr["u"][-1]), 1)] if gr else None,
            "duraPoint": mm(wall), "duraPointRuleMm": round(float(np.linalg.norm(wall - dura0)), 1),
            "duraPointBelowSacTopMm": round(float(sc.sac_pts[:, 2].max() - wall[2]), 1), "liftMm": round(rise, 2),
            "lengthMm": round(float(np.linalg.norm(np.diff(cv, axis=0), axis=1).sum()), 1),
            "ledRoundMm": led, "intrusionLeftMm": round(left, 2), "inBoneMm": bone.deepest(surf),
            "thinnestDiameterMm": round(2 * float(radius.min()), 2),
            "overGrooveMm": round(float(bone.dist(cv[k_g:k_g + 1])[0] - radius[k_g]), 2),
            "toC1RootMm": round(float(gap_root.min()), 2),
            # (for comparison with Payman 2022's figures, not shown on a card: the horizontal part's medial edge from
            # the midline, and its upper edge's distance to the occipital bone over the groove point)
            "medialEdgeFromMidlineMm": round(float(np.abs((surf - c1) @ F1[0])[((surf - c1) @ F1[1]) < -12].min()), 1),
            "upperEdgeToOcciputMm": round(float(occ_tree.query(cv[k_g] + radius[k_g] * F1[2])[0]), 1),
        }
        print(f"V3 {sd}: {found[sd]}")
    return parts, found


def artery_main() -> int:
    """Rebuild only the V3 segment: its GLB (pipeline/data/build/spine/, then `node pipeline/compress.mjs spine
    sp_ccj_vertebral_artery` and `--artery-bytes`) and src/data/generated/dissection-ccj.json, which also carries
    copies of the junction's own manifest entries (the dissection page reads that file, not the spine's manifest).
    The junction's own GLBs, manifest entries and spine-levels.json are not written."""
    ct, m, skull, cord, aff, o = load()
    meas = measure(ct, m, skull, aff, o)
    occ = occiput_of(skull, aff, o, meas)
    cord[:, :, :np.argwhere(m == 3)[:, 2].min()] = False
    sc = root_scene(ct, m, occ, cord, aff, o)
    del ct, m, skull, cord
    res = B.upper_roots(sc, " (junction)")
    parts, found = v3_artery(sc, res["C1"])
    write_glb(B.BUILD / f"{V3_ID}.glb", B.mesh_nodes(parts), {"id": V3_ID})
    L, R = found["L"], found["R"]
    item = {
        "id": V3_ID, "name": V3_NAME, "token": "spArtery", "layer": "vessels", "category": "vessel", "region": "ccj",
        "schematic": True, "centroid": {sd: (np.asarray(parts[sd][0]).mean(0)).round(2).tolist() for sd in ("L", "R")},
        "source": "Drawn by rule, not segmented (no artery is labelled on this CT): from the transverse foramen of C2 to "
                  "that of C1, both found on this CT's bone (their centres "
                  f"{abs(L['c2Foramen']['centre'][0]):g} and {abs(L['c1Foramen']['centre'][0]):g} mm from the midline on the left, "
                  f"{abs(R['c2Foramen']['centre'][0]):g} and {abs(R['c1Foramen']['centre'][0]):g} mm on the right); up out of the "
                  "C1 foramen and behind the lateral mass; over the groove on the upper surface of the posterior arch (found "
                  "on the bone: the lowest point of the arch's top 10 to 20 mm from the midline, "
                  f"{L['groovePointFromMidlineMm']:g} mm on the left, {R['groovePointFromMidlineMm']:g} mm on the right), "
                  f"drawn {L['liftMm']:g} mm higher there so that the C1 root lies beneath it; to the dural sac, where it "
                  "would pierce the dura; led round the bone as it is drawn (the cervical region's rule). Drawn "
                  f"{2 * V3_RADIUS:g} mm thick, thinner where the bone leaves less room, not to scale"}
    man = json.loads((B.GEN / "spine-manifest.json").read_text())
    ccj = [x for x in man["structures"] if x.get("region") == "ccj"]
    # (provenance: drawn by rule, as the skull base model's rule-drawn structures say it; the bone it is drawn on is
    # the junction CT's, whose licence and citations it keeps)
    art = {**B.manifest_entries([item], junction=True)[0], "dataset": "rule", "source": "Drawn by rule"}
    old = json.loads(V3_JSON.read_text()) if V3_JSON.exists() else {}
    art["bytes"] = next((x["bytes"] for x in old.get("structures", []) if x["id"] == V3_ID), 0)
    out = {"generatedBy": "pipeline/spine_ccj.py --artery", "note": DATASET["note"], "structures": ccj + [art],
           "artery": {"radiusMm": V3_RADIUS, "found": found}}
    V3_JSON.write_text(json.dumps(out, indent=1, ensure_ascii=False, default=float))
    return 0


def artery_bytes() -> int:
    """After compress.mjs: the artery's shipped size into dissection-ccj.json."""
    d = json.loads(V3_JSON.read_text())
    for x in d["structures"]:
        if x["id"] == V3_ID:
            x["bytes"] = (B.REPO / "public" / x["file"]).stat().st_size
    V3_JSON.write_text(json.dumps(d, indent=1, ensure_ascii=False, default=float))
    return 0


def main() -> int:
    """Rebuild only the junction: its GLBs, its manifest entries and its spine-levels.json entry."""
    report: dict = {}
    items, meas, _ = build(report)
    mp = B.GEN / "spine-manifest.json"
    man = json.loads(mp.read_text())
    keep = [s for s in man["structures"] if s.get("region") != "ccj"]
    man["structures"] = keep + B.manifest_entries(items, junction=True)
    mp.write_text(json.dumps(man, indent=1, ensure_ascii=False))
    lp = B.GEN / "spine-levels.json"
    lv = json.loads(lp.read_text())
    lv["ccj"] = meas
    lp.write_text(json.dumps(lv, indent=1, default=float))
    print(json.dumps(meas["measurements"]), "clivus", meas["clivusMm"], "mm, axial line from", meas["axialPoints"], "slices")
    return 0


if __name__ == "__main__":
    sys.exit(artery_main() if "--artery" in sys.argv else artery_bytes() if "--artery-bytes" in sys.argv else main())
