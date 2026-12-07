"""Build the spine section's web assets from one whole-spine CT (VerSe sub-verse823, CC BY-SA 4.0).

Inputs
  pipeline/data/raw/verse/sub-verse823/   CT (0.72 x 0.72 x 0.7 mm), hand-corrected vertebra masks C1-L5, centroids
  pipeline/data/build/spine/ts/           TotalSegmentator segmentations of that CT (pipeline/spine_segment.py)
Writes
  pipeline/data/build/spine/*.glb         one GLB per structure (nodes L / R, or one node for midline structures)
  src/data/generated/spine-manifest.json  structures
  src/data/generated/spine-levels.json    vertebral levels with measured facts

Space: RAS millimetres of the CT, moved so the origin is the centre of the L5 vertebral body (VerSe's centroid). One
subject, not MNI, and not registered to the other sections.
"""
from __future__ import annotations

import json
import re
import shutil
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
from scipy import ndimage

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from build import isosurface  # noqa: E402
from glb import write_glb  # noqa: E402
import spine_geom as G  # noqa: E402
from drawn_bone import DrawnBone, PATH_STEP_MM  # noqa: E402

REPO = ROOT.parent
RAW = ROOT / "data" / "raw" / "verse" / "sub-verse823"
TS = ROOT / "data" / "build" / "spine" / "ts"
BUILD = ROOT / "data" / "build" / "spine"
GEN = REPO / "src" / "data" / "generated"
PUBLIC = REPO / "public" / "assets"
CT = RAW / "sub-verse823_dir-iso_ct.nii.gz"
MASK = RAW / "sub-verse823_dir-iso_seg-vert_msk.nii.gz"
CTD = RAW / "sub-verse823_dir-iso_seg-subreg_ctd.json"

# VerSe labels: 1-7 C1-C7, 8-19 T1-T12, 20-25 L1-L6, 28 T13
VERSE_LEVELS = {**{i: f"C{i}" for i in range(1, 8)}, **{i + 7: f"T{i}" for i in range(1, 13)},
                **{i + 19: f"L{i}" for i in range(1, 7)}, 28: "T13"}
REGION = {"C": "cervical", "T": "thoracic", "L": "lumbar", "S": "lumbar"}
# triangles per vertebra after decimation: smaller vertebrae need fewer
FACES = {"C": 9000, "T": 11000, "L": 14000}
SIGMA_VOX = 0.9   # Gaussian smoothing (voxels) of the volume the surface is taken from
BONE_HU = 200     # the bone surface: where the CT crosses this value (cortex), within reach of the vertebra's mask
MASK_REACH_MM = 2.0  # the CT surface may lie up to this far outside the hand-corrected mask (its boundary steps)
# Ambient occlusion of the vertebrae, baked into vertex colours so recesses read as recesses and faces turned from
# the light do not look cut: the share of bone (any vertebra) around each surface point, from the labels blurred
# with AO_SIGMA_MM and sampled AO_OFFSET_MM out along the normal; AO_OPEN maps to full colour, AO_SHUT to AO_FLOOR.
AO_SIGMA_MM, AO_OFFSET_MM, AO_OPEN, AO_SHUT, AO_FLOOR = 3.0, 1.5, 0.35, 0.80, 0.5


def halves(mesh, x0: float = 0.0, colors: np.ndarray | None = None) -> list[dict]:
    """Left / right nodes, split by triangle centroid at the sagittal plane x = x0, so the viewer's side toggle
    works. Vertebrae are split at their own centroid: this spine is not straight in the scan."""
    v, t, n = mesh.vertices, mesh.faces, mesh.vertex_normals
    cx = v[t].mean(axis=1)[:, 0] - x0
    out = []
    for side, sel in (("L", cx < 0), ("R", cx >= 0)):
        tt = t[sel]
        if not len(tt):
            continue
        used, inv = np.unique(tt, return_inverse=True)
        out.append({"name": side, "positions": v[used], "normals": n[used], "indices": inv.reshape(-1, 3), "mode": 4,
                    **({"colors": colors[used]} if colors is not None else {})})
    return out


def level_id(name: str) -> str:
    return "sp_" + name.lower()


def load_mask(cr: tuple | None = None) -> tuple[np.ndarray, np.ndarray]:
    """VerSe's vertebra labels; with `cr` (index slices) only that block, its affine shifted to match."""
    img = nib.load(MASK)
    if cr is None:
        return np.asanyarray(img.dataobj).astype(np.uint8), img.affine
    return read_block(MASK, cr, np.uint8), block_affine(img.affine, cr)


def read_block(path: Path, cr: tuple, dtype=None, chunk: int = 48) -> np.ndarray:
    """A block of a NIfTI volume, read a few slices at a time: slicing a gzipped file reads whole slices, and this
    CT is stored as float64 (2.5 GB whole)."""
    img = nib.load(path)
    zs = range(cr[2].start or 0, cr[2].stop if cr[2].stop is not None else img.shape[2], chunk)
    parts = []
    for z0 in zs:
        z1 = min(z0 + chunk, cr[2].stop if cr[2].stop is not None else img.shape[2])
        a = np.asanyarray(img.dataobj[cr[0], cr[1], z0:z1])
        parts.append(a.astype(dtype) if dtype is not None else a)
    return np.concatenate(parts, axis=2)


def block_affine(aff: np.ndarray, cr: tuple) -> np.ndarray:
    a = aff.copy()
    a[:3, 3] = nib.affines.apply_affine(aff, [sl.start for sl in cr])
    return a


def origin() -> np.ndarray:
    """RAS position of the centre of the L5 vertebral body (VerSe centroid file, voxel coordinates in the CT grid)."""
    img = nib.load(MASK)
    ctd = json.loads(CTD.read_text())
    l5 = next(c for c in ctd if c.get("label") == 24)
    return nib.affines.apply_affine(img.affine, [l5["X"], l5["Y"], l5["Z"]])


def bone_volume(ct: np.ndarray, sel: np.ndarray, vox_mm: float, other: np.ndarray | None = None,
                cut: np.ndarray | None = None) -> np.ndarray:
    """Volume whose BONE_HU isosurface is the vertebra: the CT inside the mask dilated by MASK_REACH_MM, with the
    mask's eroded core held above the threshold (cancellous bone can be darker than BONE_HU) and everything
    outside the dilated mask held below it (ribs). `other` is the other bones' masks on the same grid (the
    neighbouring vertebrae): the dilated mask does not reach into them, and where it and theirs meet in unlabelled
    space a voxel goes to the nearer mask (one as near to both goes to neither), so that two neighbours share no bone
    and the joint between them is their boundary. `cut`: voxels held below the threshold whatever the CT (a calcified
    disc drawn between two bodies, disc_cut)."""
    reach = max(1, int(round(MASK_REACH_MM / vox_mm)))
    near = ndimage.binary_dilation(sel, iterations=reach)
    core = ndimage.binary_erosion(sel, iterations=reach)
    if other is not None:
        other = other & ~sel
        if other.any():
            near &= ~other & (ndimage.distance_transform_edt(~sel) < ndimage.distance_transform_edt(~other))
    vol = np.where(near, ct, -1000.0).astype(np.float32)
    vol[core] = np.maximum(vol[core], BONE_HU + 400)
    if cut is not None:
        vol[cut] = -1000.0
    return vol


def drawn_solid(ct: np.ndarray, m: np.ndarray, vox_mm: float, sacrum: np.ndarray | None = None,
                aff: np.ndarray | None = None, extra: tuple = ()) -> np.ndarray:
    """The vertebrae as they are drawn, as one solid on a block of the CT: each label's surface volume (bone_volume)
    smoothed and cut at BONE_HU, exactly as vertebrae() cuts the meshes, and the sacrum's mask smoothed as its surface
    is; cavities closed in on all sides are filled. `aff` (the block's voxels to RAS mm): the bodies cut back to a
    calcified disc as vertebrae() cuts them. `extra`: labels of other bones cut the same way (the occipital bone of the
    junction's CT, spine_ccj.py)."""
    out = np.zeros(m.shape, bool)
    cut_all = disc_cut(m.shape, aff) if aff is not None else None
    for lab, box in enumerate(ndimage.find_objects(m), 1):
        if box is None or (lab not in VERSE_LEVELS and lab not in extra):
            continue
        crop = tuple(slice(max(b.start - 8, 0), min(b.stop + 8, n)) for b, n in zip(box, m.shape))
        other = m[crop] > 0
        if sacrum is not None:
            other = other | sacrum[crop]
        cut = cut_all[crop] if cut_all is not None else None
        out[crop] |= ndimage.gaussian_filter(bone_volume(ct[crop], m[crop] == lab, vox_mm, other, cut), SIGMA_VOX) > BONE_HU
    if sacrum is not None:
        out |= ndimage.gaussian_filter(sacrum.astype(np.float32), 1.0) > 0.5
    return ndimage.binary_fill_holes(out)


SHARED_DEPTH_MM = 0.5   # a vertex counts as inside its neighbour's bone from this depth (the meshes are simplified and
                        # the depth is read off a voxel grid: less is their own tolerance)


def _unshift(aff_o: np.ndarray) -> np.ndarray:
    """A block affine moved to the origin (L5's centre) back to the CT's RAS millimetres."""
    a = aff_o.copy()
    a[:3, 3] += origin()
    return a


def neighbours(ct: np.ndarray, m: np.ndarray, crops: dict, aff_o: np.ndarray, vox: float, meshes: dict) -> list[dict]:
    """Each vertebra and the next, as drawn: the bone inside both surfaces (ml), and the vertices of each that lie
    inside the other's bone (how many deeper than SHARED_DEPTH_MM, and the deepest, mm). Two vertebrae that share
    bone cannot show the joint between them, and a tool that drills one leaves the other's copy standing. (L5 and the
    sacrum are added in vertebrae(): L5's vertices in the sacrum only.)"""
    size = np.sqrt((aff_o[:3, :3] ** 2).sum(0))
    out = []
    labels = sorted(crops)
    for la, lb in zip(labels, labels[1:]):
        if lb != la + 1:
            continue
        lo, hi = np.minimum(crops[la][0], crops[lb][0]), np.maximum(crops[la][1], crops[lb][1])
        crop = tuple(slice(a, b) for a, b in zip(lo, hi))
        a2 = aff_o.copy()
        a2[:3, 3] = nib.affines.apply_affine(aff_o, lo)
        cut = disc_cut(tuple(b - a for a, b in zip(lo, hi)), _unshift(a2))
        ins = [ndimage.gaussian_filter(bone_volume(ct[crop], m[crop] == l, vox, m[crop] > 0, cut), SIGMA_VOX) > BONE_HU for l in (la, lb)]
        inv = np.linalg.inv(a2)
        count, deepest = 0, 0.0
        for own, oth in ((la, 1), (lb, 0)):
            depth = ndimage.distance_transform_edt(ins[oth], sampling=size)
            q = nib.affines.apply_affine(inv, meshes[level_id(VERSE_LEVELS[own])].vertices).T
            d = ndimage.map_coordinates(depth, q, order=1, mode="constant", cval=0.0)
            count += int((d > SHARED_DEPTH_MM).sum())
            deepest = max(deepest, float(d.max()))
        out.append({"pair": f"{VERSE_LEVELS[la]}-{VERSE_LEVELS[lb]}", "sharedMl": round(float((ins[0] & ins[1]).sum() * np.prod(size)) / 1000, 3),
                    "verticesInside": count, "deepestMm": round(deepest, 2)})
        print(out[-1])
    return out


def vertebrae(report: dict) -> list[dict]:
    m_full, aff = load_mask()
    # the CT is stored as float64 (2.5 GB whole): read only the block around the labelled vertebrae, as float32
    boxes = ndimage.find_objects(m_full)
    labels = [i + 1 for i, b in enumerate(boxes) if b is not None]
    span = tuple(slice(max(min(boxes[l - 1][k].start for l in labels) - 8, 0), max(boxes[l - 1][k].stop for l in labels) + 8)
                 for k in range(3))
    m = m_full[span]
    del m_full
    ct = read_block(CT, span, np.float32)
    aff = block_affine(aff, span)
    vox = float(np.mean(np.abs(np.diag(aff)[:3])))
    o = origin()
    aff_o = aff.copy()
    aff_o[:3, 3] -= o
    items = []
    meshes = {}
    crops = {}
    sac_l5 = None
    for lab in labels:
        name = VERSE_LEVELS[lab]
        # crop to the vertebra (plus a margin) so the smoothing and marching cubes stay cheap
        box = [slice(bx.start - sp.start, bx.stop - sp.start) for bx, sp in zip(boxes[lab - 1], span)]
        lo = np.maximum([b.start - 8 for b in box], 0)
        hi = np.minimum([b.stop + 8 for b in box], m.shape)
        crop = (slice(lo[0], hi[0]), slice(lo[1], hi[1]), slice(lo[2], hi[2]))
        crops[lab] = (lo, hi)
        sel = m[crop] == lab
        other = m[crop] > 0
        if name == "L5":   # its lower neighbour is the sacrum, which is TotalSegmentator's (the drawn sacrum's mask)
            sac_l5, _ = ts_mask("total", "sacrum+vertebrae_S1", tuple(slice(sp.start + a, sp.start + b) for sp, a, b in zip(span, lo, hi)))
            other = other | sac_l5
        a2 = aff_o.copy()
        a2[:3, 3] = nib.affines.apply_affine(aff_o, lo)
        sub = bone_volume(ct[crop], sel, vox, other, disc_cut(sel.shape, _unshift(a2)))
        mesh = isosurface(sub, a2, BONE_HU, SIGMA_VOX, FACES[name[0]])
        sid = level_id(name)
        c = mesh.centroid
        meshes[sid] = mesh
        items.append({"id": sid, "name": name, "region": REGION[name[0]], "faces": int(len(mesh.faces)),
                      "centroid": c.round(2).tolist(), "volumeMl": round(float(sel.sum() * abs(np.linalg.det(aff[:3, :3]))) / 1000, 1)})
        report[sid] = items[-1]
        print(f"{name:4s} faces {len(mesh.faces):6d} centroid {c.round(1)}")
    report["neighbours"] = neighbours(ct, m, crops, aff_o, vox, meshes)
    if sac_l5 is not None:   # L5 and the sacrum as drawn (its mask smoothed, as ts_structures takes its surface)
        lo, hi = crops[LABEL_OF["L5"]]
        crop = tuple(slice(a, b) for a, b in zip(lo, hi))
        size = np.sqrt((aff_o[:3, :3] ** 2).sum(0))
        l5 = ndimage.gaussian_filter(bone_volume(ct[crop], m[crop] == LABEL_OF["L5"], vox, (m[crop] > 0) | sac_l5), SIGMA_VOX) > BONE_HU
        sac = ndimage.gaussian_filter(sac_l5.astype(np.float32), 1.0) > 0.5
        a2 = aff_o.copy()
        a2[:3, 3] = nib.affines.apply_affine(aff_o, lo)
        d = ndimage.map_coordinates(ndimage.distance_transform_edt(sac, sampling=size),
                                    nib.affines.apply_affine(np.linalg.inv(a2), meshes["sp_l5"].vertices).T, order=1, mode="constant", cval=0.0)
        report["neighbours"].append({"pair": "L5-S1", "sharedMl": round(float((l5 & sac).sum() * np.prod(size)) / 1000, 3),
                                     "verticesInside": int((d > SHARED_DEPTH_MM).sum()), "deepestMm": round(float(d.max()), 2)})
        print(report["neighbours"][-1])
    occ = ndimage.gaussian_filter((m > 0).astype(np.float32), AO_SIGMA_MM / vox)
    inv_o = np.linalg.inv(aff_o)
    for sid, mesh in meshes.items():
        q = nib.affines.apply_affine(inv_o, mesh.vertices + AO_OFFSET_MM * mesh.vertex_normals).T
        around = ndimage.map_coordinates(occ, q, order=1, mode="nearest")
        shade = np.clip((AO_SHUT - around) / (AO_SHUT - AO_OPEN), 0, 1)
        colors = np.repeat((AO_FLOOR + (1 - AO_FLOOR) * shade)[:, None], 3, axis=1)
        write_glb(BUILD / f"{sid}.glb", halves(mesh, float(mesh.centroid[0]), colors), {"id": sid})
        report[sid]["aoPercentiles"] = np.percentile(around, [5, 50, 95]).round(3).tolist()
    return items


# TotalSegmentator classes used, by task: (structure id, name, palette token, layer, category, faces, split at midline)
TS_STRUCTURES = [
    # TotalSegmentator labels S1 on its own (vertebrae_S1) and the rest as sacrum: the drawn sacrum is both
    ("total", "sacrum+vertebrae_S1", "sp_sacrum", "Sacrum", "spBone", "nuclei", "bone", 16000, True),
    ("total", "hip_left", "sp_hip_left", "Hip bone (left)", "spBone", "nuclei", "bone", 14000, False),
    ("total", "hip_right", "sp_hip_right", "Hip bone (right)", "spBone", "nuclei", "bone", 14000, False),
    # on CT the cord, cauda equina and CSF are not separable: TotalSegmentator's spinal_cord class follows the
    # contents of the canal (measured cross-section 200-600 mm2, ending within the sacrum), so it is named for that
    ("total", "spinal_cord", "sp_dural_sac", "Dural sac (spinal canal contents)", "spCord", "tracts", "neural", 12000, True),
]


def ts_mask(task: str, cls: str, cr: tuple | None = None):
    """A TotalSegmentator mask; "a+b" is the union of two classes. With `cr` only that block (whole masks of this
    CT are 300 MB each: reading blocks keeps the build within a laptop's memory)."""
    out, aff = None, None
    for part in cls.split("+"):
        f = TS / task / f"{part}.nii.gz"
        if not f.exists():
            raise SystemExit(f"missing {f}: run pipeline/spine_segment.py")
        img = nib.load(f)
        m = (np.asanyarray(img.dataobj) if cr is None else read_block(f, cr)) > 0
        out, aff = (m if out is None else out | m), (img.affine if cr is None else block_affine(img.affine, cr))
    return out, aff


def ts_box(task: str, cls: str, margin: int = 6, chunk: int = 48) -> tuple[np.ndarray, np.ndarray]:
    """A TotalSegmentator mask ("a+b": a union) as the box around it plus `margin` voxels, and that box's affine. Read
    a few slices at a time, twice (find the box, then fill it): no whole-grid copy is ever made."""
    files = [TS / task / f"{part}.nii.gz" for part in cls.split("+")]
    for f in files:
        if not f.exists():
            raise SystemExit(f"missing {f}: run pipeline/spine_segment.py")
    imgs = [nib.load(f) for f in files]
    shape, aff = imgs[0].shape, imgs[0].affine
    lo, hi = np.array(shape), np.zeros(3, int)
    for img in imgs:
        for z0 in range(0, shape[2], chunk):
            nz = np.argwhere(np.asanyarray(img.dataobj[:, :, z0:z0 + chunk]) > 0)
            if len(nz):
                nz[:, 2] += z0
                lo, hi = np.minimum(lo, nz.min(0)), np.maximum(hi, nz.max(0) + 1)
    if (hi <= lo).any():
        raise SystemExit(f"{task}/{cls}: empty segmentation")
    box = tuple(slice(max(int(a) - margin, 0), min(int(b) + margin, shape[k])) for k, (a, b) in enumerate(zip(lo, hi)))
    sub = np.zeros(tuple(sl.stop - sl.start for sl in box), bool)
    for f in files:
        sub |= read_block(f, box) > 0
    return sub, block_affine(aff, box)


def shifted(aff: np.ndarray, o: np.ndarray) -> np.ndarray:
    a = aff.copy()
    a[:3, 3] -= o
    return a


def side_of(cls: str) -> str:
    return "L" if cls.endswith("_left") else "R"


def ts_structures(report: dict) -> list[dict]:
    o = origin()
    items = []
    for task, cls, sid, name, token, layer, cat, faces, split in TS_STRUCTURES:
        # smooth and mesh only the structure's box (plus 6 voxels): the whole CT grid as float is 1.3 GB a copy
        sel, aff = ts_box(task, cls)
        if sel.sum() < 50:
            raise SystemExit(f"{task}/{cls}: empty segmentation")
        mesh = isosurface(sel.astype(np.float32), shifted(aff, o), 0.5, 1.0, faces)
        nodes = halves(mesh, 0.0) if split else [{"name": side_of(cls), "positions": mesh.vertices, "normals": mesh.vertex_normals,
                                                  "indices": mesh.faces, "mode": 4}]
        write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
        items.append({"id": sid, "name": name, "token": token, "layer": layer, "category": cat, "faces": int(len(mesh.faces)),
                      "centroid": mesh.centroid.round(2).tolist(), "source": f"TotalSegmentator {task}: {cls.replace('+', ' and ')}"})
        report[sid] = items[-1]
        print(f"{sid:24s} faces {len(mesh.faces):6d}")
    return items


DISC_PARTIAL = 0.5    # a disc narrower than this share of its neighbours' mean width is not the whole disc
DISC_SPACE_MM = 8.0   # the CT between two bodies is read on circles of this radius across the line joining their centres

# Calcified discs. TotalSegmentator's disc class holds only a chip of the T10-T11 disc of this CT (0.12 ml, 9 mm from
# side to side, where the discs above and below are 35 and 47 mm wide: the audit's finding MC-02). Between the two
# bodies the CT shows one dense band where the neighbours show two end plates with a dark disc between them (on the
# line joining the bodies' centres it reaches 700 HU, against end plates of about 210 HU and a disc of 90 HU at
# T9-T10 and T11-T12), and across the spine the band is a lumpy dense mass in the middle of the disc, its ring round
# it. Read as a calcified disc (the user, 2026-11-15). VerSe's hand-corrected masks count the band as bone, so the two
# bodies as drawn meet there. The disc is drawn by rule instead (calcified_disc): in a frame along the line joining
# the two bodies' centres, on the bodies' footprint (TotalSegmentator's vertebral body class, where the two masks
# meet), round the dense band's centre (column by column, the CT's peak within CALC_SEARCH_MM of where the masks
# meet), as thick as the band (its width at half height above the bodies' cancellous bone, the columns of the
# footprint's middle averaged); the two bodies are cut back to it (bone_volume's `cut`). The calcification is the CT
# above CALC_HU inside that disc, more than CALC_RIM_MM inside the bodies' edge (their cortical rim is as dense), in
# pieces of at least CALC_MIN_ML.
CALCIFIED_DISCS = ("T10-T11",)
CALC_STEP_MM = 0.5          # the frame's grid
CALC_ACROSS_MM = 30.0       # the frame reaches this far from the line joining the centres, across the spine
CALC_ALONG_MM = 12.0        # ... and this far up and down from their midpoint
CALC_SEARCH_MM = 4.0
CALC_CORE_MM = 4.0          # the band's thickness is read over the footprint less this rim
CALC_HU = 500.0
CALC_RIM_MM = 3.0
CALC_MIN_ML = 0.05
_CALCIFIED: dict = {}


def calcified_disc(pair: str) -> dict:
    """A calcified disc drawn by rule (see CALCIFIED_DISCS), on a grid in its frame: `affine` (frame voxel -> RAS mm
    of the CT, not moved to the origin), `disc` and `calcification` (bool), and its measures."""
    if pair in _CALCIFIED:
        return _CALCIFIED[pair]
    up, down = pair.split("-")
    img = nib.load(MASK)
    C = centroids()
    cu, cd = C[LABEL_OF[up]], C[LABEL_OF[down]]
    f = (cu - cd) / np.linalg.norm(cu - cd)                                     # up the spine
    u = np.cross(f, [0.0, 1.0, 0.0])
    u /= np.linalg.norm(u)
    u = u if u[0] > 0 else -u                                                   # towards the patient's right
    w = np.cross(f, u)
    w = w if w[1] > 0 else -w                                                   # forwards
    mid = (cu + cd) / 2
    n_a, n_s = int(round(2 * CALC_ACROSS_MM / CALC_STEP_MM)) + 1, int(round(2 * CALC_ALONG_MM / CALC_STEP_MM)) + 1
    aff_f = np.eye(4)
    aff_f[:3, :3] = np.c_[u, w, f] * CALC_STEP_MM
    aff_f[:3, 3] = mid - CALC_ACROSS_MM * (u + w) - CALC_ALONG_MM * f
    I, J, K = np.meshgrid(np.arange(n_a), np.arange(n_a), np.arange(n_s), indexing="ij")
    P = nib.affines.apply_affine(aff_f, np.c_[I.ravel(), J.ravel(), K.ravel()])
    inv = np.linalg.inv(img.affine)
    q = nib.affines.apply_affine(inv, P)
    lo = np.maximum(np.floor(q.min(0)).astype(int) - 2, 0)
    hi = np.minimum(np.ceil(q.max(0)).astype(int) + 3, img.shape)
    cr = tuple(slice(a, b) for a, b in zip(lo, hi))
    q = (q - lo).T
    vm, _ = load_mask(cr)
    body, _ = ts_mask("vertebrae_body", "vertebrae_body", cr)
    ct = ndimage.gaussian_filter(read_block(CT, cr, np.float32), 0.7)
    lab = ndimage.map_coordinates(vm, q, order=0, mode="constant").reshape(I.shape)
    bod = ndimage.map_coordinates(body.astype(np.uint8), q, order=0, mode="constant").reshape(I.shape) > 0
    hu = ndimage.map_coordinates(ct, q, order=1, mode="nearest").reshape(I.shape)
    del vm, body, ct
    # where the two bodies' masks meet, column by column: the lower one's top and the upper one's bottom
    s = (K - (n_s - 1) / 2) * CALC_STEP_MM
    lower, upper = (lab == LABEL_OF[down]) & bod, (lab == LABEL_OF[up]) & bod
    top = np.max(np.where(lower & (s < CALC_ALONG_MM / 2), K, -1), axis=2)
    bottom = np.min(np.where(upper & (s > -CALC_ALONG_MM / 2), K, n_s), axis=2)
    both = ndimage.binary_opening((top >= 0) & (bottom < n_s) & (bottom > top - 4), iterations=2)
    lb, _ = ndimage.label(both)
    c0 = lb[n_a // 2, n_a // 2]
    if not c0:
        raise SystemExit(f"{pair}: the two bodies' masks do not meet on the line joining their centres")
    fp = lb == c0
    meet = ndimage.gaussian_filter(np.where(fp, (top + bottom) / 2, np.median(((top + bottom) / 2)[fp])), 2)
    # the band's centre: the CT (smoothed across the columns) at its densest near where the masks meet
    hs = ndimage.gaussian_filter(hu, (1.5 / CALC_STEP_MM, 1.5 / CALC_STEP_MM, 0))
    near = np.abs(K - meet[..., None]) <= CALC_SEARCH_MM / CALC_STEP_MM
    pk = np.argmax(np.where(near, hs, -1e9), axis=2).astype(float)
    base = float(np.median(hs[fp][:, :8]))
    clear = fp & (np.take_along_axis(hs, pk.astype(int)[..., None], 2)[..., 0] > base + 80)
    off = float(np.median((pk - meet)[clear]))
    cen = ndimage.gaussian_filter(np.where(clear, pk, meet + off), 2.0 / CALC_STEP_MM)
    # its thickness: width at half height above the bodies' cancellous bone, the footprint's middle averaged
    core = ndimage.binary_erosion(fp, iterations=int(round(CALC_CORE_MM / CALC_STEP_MM)))
    rel = np.arange(-8.0, 8.01, CALC_STEP_MM)
    prof = np.array([np.take_along_axis(hu, np.clip(np.round(cen + r / CALC_STEP_MM).astype(int), 0, n_s - 1)[..., None], 2)[..., 0][core].mean()
                     for r in rel])
    floor_ = float(np.mean([prof[:4].mean(), prof[-4:].mean()]))
    above = rel[prof >= floor_ + (prof.max() - floor_) / 2]
    height = float(above.max() - above.min() + CALC_STEP_MM)
    disc = fp[..., None] & (np.abs(K - cen[..., None]) * CALC_STEP_MM <= height / 2)
    inner = ndimage.distance_transform_edt(fp) * CALC_STEP_MM
    dense = disc & (hu > CALC_HU) & (inner[..., None] > CALC_RIM_MM)
    pieces, n = ndimage.label(dense)
    vox_ml = CALC_STEP_MM ** 3 / 1000
    big = 1 + np.flatnonzero(np.bincount(pieces.ravel(), minlength=n + 1)[1:] * vox_ml >= CALC_MIN_ML)
    calc = np.isin(pieces, big)
    out = {"affine": aff_f, "disc": disc, "calcification": calc, "heightMm": round(height, 1),
           "footprintMm2": round(float(fp.sum()) * CALC_STEP_MM ** 2), "discMl": round(float(disc.sum()) * vox_ml, 2),
           "calcificationMl": round(float(calc.sum()) * vox_ml, 2), "calcificationPieces": int(len(big)),
           "bandPeakHu": round(float(prof.max())), "cancellousHu": round(floor_),
           "bandAboveMasksMm": round(off * CALC_STEP_MM, 1)}
    print(f"{pair}: calcified disc drawn {({k: v for k, v in out.items() if k not in ('affine', 'disc', 'calcification')})}")
    _CALCIFIED[pair] = out
    return out


def disc_cut(shape: tuple, aff_block: np.ndarray) -> np.ndarray | None:
    """The calcified discs as drawn, on a block of the CT (`aff_block`: its voxels to RAS mm, not moved to the origin),
    or None where the block meets none: the bodies are cut back to them."""
    out = None
    for pair in CALCIFIED_DISCS:
        d = calcified_disc(pair)
        idx = np.argwhere(d["disc"])
        ras = nib.affines.apply_affine(d["affine"], idx)
        q = nib.affines.apply_affine(np.linalg.inv(aff_block), ras)
        if (q.max(0) < -1).any() or (q.min(0) > np.array(shape)).any():
            continue
        # every block voxel whose centre falls inside the disc's frame grid cells
        lo = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0)
        hi = np.minimum(np.ceil(q.max(0)).astype(int) + 2, shape)
        G_ = np.stack(np.meshgrid(*[np.arange(a, b) for a, b in zip(lo, hi)], indexing="ij"), -1).reshape(-1, 3)
        fq = nib.affines.apply_affine(np.linalg.inv(d["affine"]), nib.affines.apply_affine(aff_block, G_))
        inside = ndimage.map_coordinates(d["disc"].astype(np.uint8), fq.T, order=0, mode="constant") > 0
        if out is None:
            out = np.zeros(shape, bool)
        out[tuple(G_[inside].T)] = True
    return out


def discs(report: dict, verts: list[dict]) -> list[dict]:
    """The vertebrae_body task's intervertebral_discs mask, split by level: each disc (connected component) belongs to
    the two bones it touches most within 2 mm (VerSe vertebrae, and TotalSegmentator's sacrum with S1 as S1)."""
    full, aff0 = ts_mask("vertebrae_body", "intervertebral_discs")
    if full.shape != nib.load(MASK).shape or not np.allclose(nib.load(MASK).affine, aff0, atol=1e-3):
        raise SystemExit("segmentation and VerSe mask are not on the same grid")
    idx = np.argwhere(full)
    del full
    m = int(np.ceil(5 / float(np.mean(np.abs(np.diag(aff0)[:3])))))  # the discs and 5 mm around them
    cr = tuple(slice(max(a - m, 0), b + m + 1) for a, b in zip(idx.min(0), idx.max(0)))
    del idx
    sel, aff = ts_mask("vertebrae_body", "intervertebral_discs", cr)
    vm, _ = load_mask(cr)
    sac, _ = ts_mask("total", "sacrum+vertebrae_S1", cr)
    bones = vm.astype(np.int16)
    bones[sac & (bones == 0)] = 26  # S1 (VerSe leaves the sacrum unlabelled)
    names = {**VERSE_LEVELS, 26: "S1"}
    o = origin()
    lab, n = ndimage.label(sel)
    reach = max(1, int(round(2.0 / float(np.mean(np.abs(np.diag(aff)[:3]))))))
    items = []
    for i in range(1, n + 1):
        comp = lab == i
        if comp.sum() < 200:
            continue
        idx = np.argwhere(comp)
        lo, hi = np.maximum(idx.min(0) - reach - 1, 0), np.minimum(idx.max(0) + reach + 2, comp.shape)
        crop = (slice(lo[0], hi[0]), slice(lo[1], hi[1]), slice(lo[2], hi[2]))
        ring = ndimage.binary_dilation(comp[crop], iterations=reach) & ~comp[crop]
        labs, counts = np.unique(bones[crop][ring], return_counts=True)
        touch = sorted(((int(c), int(l)) for l, c in zip(labs, counts) if l > 0), reverse=True)[:2]
        if len(touch) < 2:
            raise SystemExit(f"disc component {i} touches fewer than two bones")
        up, down = sorted((names[l] for _, l in touch), key=lambda x: (["C", "T", "L", "S"].index(x[0]), int(x[1:])))
        lvl = f"{up}-{down}"
        sid = "sp_disc_" + lvl.lower().replace("-", "_")
        a2 = shifted(aff, o)
        a2[:3, 3] = nib.affines.apply_affine(shifted(aff, o), lo)
        mesh = isosurface(comp[crop].astype(np.float32), a2, 0.5, 1.0, 5000)
        write_glb(BUILD / f"{sid}.glb", halves(mesh, float(mesh.centroid[0])), {"id": sid})
        items.append({"id": sid, "name": f"Intervertebral disc {lvl}", "level": lvl, "token": "spDisc", "layer": "discs",
                      "category": "disc", "faces": int(len(mesh.faces)), "centroid": mesh.centroid.round(2).tolist(),
                      "region": REGION[up[0]],
                      "source": "TotalSegmentator vertebrae_body: intervertebral_discs, split by the two bones each disc touches"})
        report[sid] = {**items[-1], "volumeMl": round(float(comp.sum() * abs(np.linalg.det(aff[:3, :3]))) / 1000, 2),
                       "widthMm": round(float(np.ptp(nib.affines.apply_affine(aff, idx)[:, 0])) + float(abs(aff[0, 0])), 1)}
    ids = [x["id"] for x in items]
    if len(ids) != len(set(ids)):
        raise SystemExit(f"two disc components assigned to one level: {sorted(ids)}")
    # a disc much narrower than its neighbours is not a whole disc: the class has found a part of it (the T10-T11 disc
    # of this CT, a chip: the audit's finding MC-02). That is allowed only at a calcified disc, which is drawn by rule
    # in its place (CALCIFIED_DISCS)
    rank = lambda x: (["C", "T", "L", "S"].index(x["level"][0]), int(x["level"].split("-")[0][1:]))   # noqa: E731
    items.sort(key=rank)
    for i, it in enumerate(items):
        near = [report[items[j]["id"]]["widthMm"] for j in (i - 1, i + 1) if 0 <= j < len(items)]
        me = report[it["id"]]
        if near and me["widthMm"] < DISC_PARTIAL * float(np.mean(near)):
            if it["level"] not in CALCIFIED_DISCS:
                raise SystemExit(f"disc {it['level']}: the class holds only {me['volumeMl']} ml, {me['widthMm']} mm wide "
                                 f"(neighbours {near} mm): read the CT there (CALCIFIED_DISCS)")
            me["chip"] = {"volumeMl": me["volumeMl"], "widthMm": me["widthMm"], "neighbourWidthMm": near}
    for pair in CALCIFIED_DISCS:
        sid = "sp_disc_" + pair.lower().replace("-", "_")
        k = next(i for i, x in enumerate(items) if x["id"] == sid)
        chip = report[sid].get("chip")
        d = calcified_disc(pair)
        a2 = shifted(d["affine"], o)
        mesh = isosurface(d["disc"].astype(np.float32), a2, 0.5, 1.0, 5000)
        write_glb(BUILD / f"{sid}.glb", halves(mesh, float(mesh.centroid[0])), {"id": sid})
        up, down = pair.split("-")
        chip_note = (f" TotalSegmentator's disc class holds only a chip of it ({chip['volumeMl']:g} ml, {chip['widthMm']:.0f} mm from "
                     f"side to side; the discs above and below {' and '.join(f'{w:.0f}' for w in chip['neighbourWidthMm'])} mm)."
                     if chip else "")
        items[k] = {"id": sid, "name": f"Intervertebral disc {pair}, calcified", "level": pair, "token": "spDisc", "layer": "discs",
                    "category": "disc", "faces": int(len(mesh.faces)), "centroid": mesh.centroid.round(2).tolist(),
                    "region": REGION[up[0]], "schematic": True,
                    "source": (f"Drawn by rule: this disc is calcified on this CT (one dense band between the {up} and {down} bodies, "
                               f"{d['bandPeakHu']} HU at its densest against {d['cancellousHu']} HU in the bodies' cancellous bone, which "
                               "VerSe's masks count as bone). It is drawn in the band, as thick as the band is "
                               f"({d['heightMm']:g} mm, its width at half height), on the bodies' footprint where their masks meet "
                               f"({d['footprintMm2']} mm2), and the two bodies are cut back to it"),
                    "after": chip_note.strip()}
        report[sid] = {**items[k], "volumeMl": d["discMl"], "calcified": {**{x: d[x] for x in ("heightMm", "discMl", "calcificationMl",
                       "calcificationPieces", "bandPeakHu", "cancellousHu", "footprintMm2")}, **({"chipMl": chip["volumeMl"],
                       "chipWidthMm": chip["widthMm"], "neighbourWidthMm": chip["neighbourWidthMm"]} if chip else {})}}
        cmesh = isosurface(d["calcification"].astype(np.float32), a2, 0.5, 1.0, 3000)
        cid = f"{sid}_calcification"
        write_glb(BUILD / f"{cid}.glb", halves(cmesh, float(mesh.centroid[0])), {"id": cid})
        items.insert(k + 1, {"id": cid, "name": f"Calcification in the {pair} disc", "level": pair, "token": "spBone", "layer": "discs",
                             "category": "calcification", "faces": int(len(cmesh.faces)), "centroid": cmesh.centroid.round(2).tolist(),
                             "region": REGION[up[0]],
                             "source": f"This CT above {CALC_HU:g} HU inside the calcified disc as drawn ({d['calcificationMl']:g} ml), "
                                       f"more than {CALC_RIM_MM:g} mm inside the bodies' edge (their cortical rim is as dense), in "
                                       f"pieces of at least {CALC_MIN_ML:g} ml",
                             "derivation": "Its surface is the CT's, where it is that dense."})
        report[cid] = items[k + 1]
    print(f"discs: {len(items)} ({', '.join(x['level'] for x in items if x['category'] == 'disc')})")
    return items


# ---------------------------------------------------------------- lumbar geometry, schematic roots
LUMBAR = ["T12", "L1", "L2", "L3", "L4", "L5", "S1"]
THORACIC = ["C7"] + [f"T{i}" for i in range(1, 13)] + ["L1"]
CERVICAL = ["C2", "C3", "C4", "C5", "C6", "C7", "T1"]
# per region: the chain of levels (each pair of neighbours is a motion segment), the roots drawn, the margin of the
# block read below the lowest vertebra, whether the sacrum closes the chain, herniation positions, the roots' course
SEGMENTS = {
    "lumbar": {"chain": LUMBAR, "roots": ["L1", "L2", "L3", "L4", "L5"], "below": 110, "sacrum": True, "lesions": True,
               "course": "plexus", "close": 3.0, "report_foramen": True},
    # thoracic: a narrow cleft in the lower vertebra (between its superior articular process and pedicle) can open
    # into the foramen, so its floor is taken across it (spine_geom.foramen, floor_clefts). The foramen's size is not
    # reported here: without the rib heads, which form part of its wall, the gap the plane method finds runs on into
    # the costotransverse region; its position still places the schematic roots.
    # Where a thoracic foramen is no wider than the facet joint's line below it, nothing sets it apart in these planes,
    # and the first gap the method finds lies further out: lateral to the pedicle, between it and the transverse
    # process (the rib that fills it is not drawn), its roof above the pedicle. A gap first found more than
    # foramen_within planes out is therefore not taken (T7 left and T8 right in this CT, found 4 and 3 planes out; every
    # other within 2), and the root is aimed by the other side's foramen, mirrored (the audit's finding MC-05).
    "thoracic": {"chain": THORACIC, "roots": [f"T{i}" for i in range(1, 13)], "below": 40, "sacrum": False, "lesions": False,
                 "course": "intercostal", "close": 3.0, "floor_clefts": True, "report_foramen": False, "foramen_within": 2},
    # cervical: eight roots for seven vertebrae; each leaves above the vertebra of its number, C8 between C7 and T1
    # (root_of "lower": the root at a motion segment is named for its lower vertebra), in the lower part of the
    # foramen (Moreno 2021). C1 and C2 have no disc and no foramen of this kind: they are drawn by their own rules,
    # after the vertebral artery (upper_cervical_roots). The cervical foramina open obliquely forwards, so they are sought in planes across an
    # axis turned foramen_angle degrees forwards from lateral, and on labels taken from the CT's bone (the VerSe masks
    # step too coarsely for these small openings); their position places the roots, their size is not reported
    "cervical": {"chain": CERVICAL, "roots": ["C3", "C4", "C5", "C6", "C7", "C8"], "root_of": "lower", "below": 40,
                 "sacrum": False, "lesions": True, "course": "cervical", "close": 1.5, "report_foramen": False,
                 "foramen_angle": 30.0, "ct_labels": True},
}
LABEL_OF = {v: k for k, v in VERSE_LEVELS.items()} | {"S1": 26}
DISC_LABEL = 50
ROOT_RADIUS = 1.5     # schematic drawing sizes (mm), not measurements
ROOT_IN_MM = 1.5      # each root starts this far inside the dural sac, so it leaves its wall rather than abutting it
TAKEOFF_DEG = 55.0    # lumbar and thoracic roots leave the sac at this angle to its axis, running down and out
                      # (Silverstein 2015: 50.5-58.8 deg at L4 and L5, the largest), for TAKEOFF_LEG_MM
TAKEOFF_LEG_MM = 5.0
ROOT_CLEAR_MM = 0.4   # each root's surface kept this far out of the drawn bone (its path led round and pushed out
                      # where it ran in: the schematic paths are placed by rule and would otherwise cut through a
                      # lamina or a facet)
DRG_RADII = (3.0, 3.0, 5.0)
DRG_SEEK_MM = 2.0     # each ganglion sits where the opening is widest within this distance of its place on the root,
DRG_IN_MAX_MM = 0.3   # and is drawn smaller (in steps, down to DRG_MIN_SCALE) until none of its surface lies deeper
DRG_MIN_SCALE = 0.6   # than this in the drawn bone: a foramen as drawn can be narrower than the schematic ganglion


def mesh_nodes(parts: dict[str, tuple]) -> list[dict]:
    return [{"name": side, "positions": p, "normals": n, "indices": t, "mode": 4} for side, (p, n, t) in parts.items() if len(t)]


def side_centroids(parts: dict[str, tuple]) -> dict:
    """A paired structure's centroid, each side: the mean of that side's vertices (where a label stands). A side with no
    mesh takes the other's. The roots had one point for both sides, the right foramen's: with Side = Left the left
    root's label stood on the right, about 20 mm from it."""
    c = {side: np.asarray(p, float).mean(0).round(2).tolist() for side, (p, _, t) in parts.items() if len(t)}
    return {"L": c.get("L", c.get("R")), "R": c.get("R", c.get("L"))}


def merge(meshes: list[tuple]) -> tuple:
    ps, ns, ts, off = [], [], [], 0
    for p, n, t in meshes:
        ps.append(p); ns.append(n); ts.append(t + off); off += len(p)
    return np.vstack(ps), np.vstack(ns), np.vstack(ts)


def place_ganglion(bone: DrawnBone, o: np.ndarray, curve_ras: np.ndarray, at: np.ndarray, up_axis: np.ndarray,
                   radii: tuple = None) -> tuple[tuple, float]:
    """A root's ganglion (mesh in model coordinates, and the scale it is drawn at): on the root as pushed, nearest
    `at`, its long axis along the root there; moved up to DRG_SEEK_MM to where the opening is widest, and scaled
    down until its surface is out of the drawn bone (DRG_IN_MAX_MM), DRG_MIN_SCALE at the least. `radii`: its
    half-axes (across, across, along the root) where they are not the common schematic ones (DRG_RADII)."""
    radii = DRG_RADII if radii is None else radii
    k = int(np.argmin(np.linalg.norm(curve_ras - at, axis=1)))
    ez = curve_ras[min(k + 3, len(curve_ras) - 1)] - curve_ras[max(k - 3, 0)]
    ez /= np.linalg.norm(ez)
    ex = np.cross(ez, up_axis); ex /= np.linalg.norm(ex)
    axes = np.stack([ex, np.cross(ez, ex), ez])
    want = radii[0] + ROOT_CLEAR_MM
    g = np.arange(-DRG_SEEK_MM, DRG_SEEK_MM + 0.01, 0.5)
    off = np.array([[a, b, c] for a in g for b in g for c in g])
    off = off[np.linalg.norm(off, axis=1) <= DRG_SEEK_MM + 1e-6]
    off = off[np.argsort(np.linalg.norm(off, axis=1), kind="stable")]
    room = np.minimum(bone.dist(curve_ras[k] + off), want)
    gc = curve_ras[k] + off[int(np.argmax(room))]     # (the nearest of the roomiest: argmax takes the first)
    scale = 1.0
    while True:
        mesh = G.ellipsoid(gc - o, axes, tuple(scale * r for r in radii))
        if bone.deepest(mesh[0] + o) <= DRG_IN_MAX_MM or scale <= DRG_MIN_SCALE + 1e-9:
            return mesh, round(scale, 2)
        scale -= 0.05


def segment_geometry(report: dict, region: str) -> tuple[list[dict], list[dict]]:
    """Measured canal, foramina and disc height per level of a region, and its schematic roots, each with its ganglion (lumbar:
    L1-S1, with herniation positions per disc; thoracic: T1-T12; cervical: C3-C8, with herniation positions per disc;
    C1 and C2: upper_cervical_roots)."""
    cfg = SEGMENTS[region]
    chain = cfg["chain"]
    bottom = [x for x in chain if x != "S1"][-1]
    img = nib.load(MASK)
    aff = img.affine
    o = origin()
    ctd = json.loads(CTD.read_text())
    C = {c["label"]: nib.affines.apply_affine(aff, [c["X"], c["Y"], c["Z"]]) for c in ctd if "label" in c}
    # read only the lumbar block: whole-volume arrays of this CT are 0.3-1.3 GB each
    inv = np.linalg.inv(aff)
    # 90 mm around the spine, from below the lowest vertebra (lumbar: the sacrum and S1 roots) to 60 mm above the
    # highest; corners mapped to voxels
    corners = np.array([[x, y, z] for x in (-90, 90) for y in (-90, 90) for z in (-cfg["below"], 60)], float)
    span = np.vstack([nib.affines.apply_affine(inv, C[LABEL_OF[bottom]] + np.where(corners[:, 2:3] < 0, corners, 0)),
                      nib.affines.apply_affine(inv, C[LABEL_OF[chain[0]]] + np.where(corners[:, 2:3] > 0, corners, 0))])
    lo = np.maximum(np.floor(span.min(0)).astype(int), 0)
    hi = np.minimum(np.ceil(span.max(0)).astype(int) + 1, img.shape)
    cr = tuple(slice(a, b) for a, b in zip(lo, hi))
    vm, a2 = load_mask(cr)
    vm_drawn = vm   # VerSe's labels as read: the vertebrae are drawn from these
    if cfg.get("ct_labels"):
        # each voxel of the CT's bone surface volume takes the label of the nearest VerSe mask within MASK_REACH_MM
        vox = np.abs(np.diag(a2)[:3])
        bone = ndimage.gaussian_filter(read_block(CT, cr).astype(np.float32), SIGMA_VOX) > BONE_HU
        dist, ind = ndimage.distance_transform_edt(vm == 0, sampling=vox, return_indices=True)
        vm = np.where(bone & (dist <= MASK_REACH_MM), vm[tuple(ind)], 0).astype(vm.dtype)
        del bone, dist, ind
    disc, _ = ts_mask("vertebrae_body", "intervertebral_discs", cr)
    sacpts_mask, _ = ts_mask("total", "spinal_cord", cr)
    lab = vm.copy()
    sac = None
    if cfg["sacrum"]:
        sac, _ = ts_mask("total", "sacrum+vertebrae_S1", cr)
        lab[sac & (lab == 0)] = LABEL_OF["S1"]
    lab[disc & (lab == 0)] = DISC_LABEL
    dcut = disc_cut(disc.shape, a2)     # a calcified disc as drawn (CALCIFIED_DISCS): the bodies are cut back to it
    if dcut is not None:
        disc |= dcut
        lab[dcut] = DISC_LABEL
    grid = G.Grid(lab, a2)
    # the bone as the vertebrae and the sacrum are drawn (drawn_bone: the volume their surfaces are cut from, as one
    # solid), its signed distance (mm, positive outside): the schematic roots are kept out of it
    vox_b = np.abs(np.diag(a2)[:3])
    ct_block = read_block(CT, cr, np.float32)
    bone = DrawnBone(drawn_solid(ct_block, vm_drawn, float(np.mean(vox_b)), sac, a2), a2)
    del sac
    inv_block = np.linalg.inv(a2)

    def space_hu(cu: np.ndarray, cd: np.ndarray, F: np.ndarray) -> float:
        """The densest the CT gets between two bodies: its mean on circles of DISC_SPACE_MM radius across the line
        joining their centres, the greatest over the middle half of that line (HU). At a disc that is the brighter of
        its two end plates; where there is no disc gap, a single dense band."""
        rr = np.arange(-DISC_SPACE_MM, DISC_SPACE_MM + 0.01, 1.0)
        ring = np.array([[a, b] for a in rr for b in rr if a * a + b * b <= DISC_SPACE_MM ** 2 + 0.01])
        hh = float(np.linalg.norm(cu - cd))
        out = []
        for w in np.arange(0.25 * hh, 0.75 * hh + 0.01, 0.5):
            P = cu - w * F[2] + ring[:, :1] * F[0] + ring[:, 1:] * F[1]
            out.append(float(ndimage.map_coordinates(ct_block, nib.affines.apply_affine(inv_block, P).T, order=1, mode="nearest").mean()))
        return round(max(out))
    bone_dist = bone.dist

    def clear_of_bone(P: np.ndarray, clearance: float, fixed: int = 0) -> tuple[np.ndarray, float]:
        """A path led round the bone where its centre line runs inside it (DrawnBone.thread), then pushed out to
        `clearance` (DrawnBone.clear)."""
        P, _ = bone.thread(G.resample(P, PATH_STEP_MM), clearance)
        return bone.clear(P, clearance, fixed)
    intrusion, depth, drg_scale = {}, {}, {}

    def smaller(rname: str) -> str:
        """For a root's source line: on which sides its ganglion is drawn smaller than DRG_RADII, and by how much."""
        sc = {sd: drg_scale.get(f"{rname}{sd}", 1.0) for sd in ("L", "R")}
        if min(sc.values()) >= 1:
            return ""
        where = "on both sides" if max(sc.values()) < 1 else "on the left" if sc["L"] < 1 else "on the right"
        return f", drawn smaller {where} to fit the opening as drawn (to {round(100 * min(sc.values()))} % at the least)"

    def ganglion(curve_ras: np.ndarray, at: np.ndarray, up_axis: np.ndarray) -> tuple[tuple, float]:
        return place_ganglion(bone, o, curve_ras, at, up_axis)

    def deepest(mesh: tuple) -> float:
        """How far the deepest vertex of a mesh (model coordinates) lies inside the drawn bone (mm; 0: none inside)."""
        return bone.deepest(mesh[0] + o)

    def ras_of(mask: np.ndarray) -> np.ndarray:
        return nib.affines.apply_affine(a2, np.argwhere(mask))
    sac_pts = ras_of(sacpts_mask)
    disc_lab, nd = ndimage.label(disc)
    disc_c = [nib.affines.apply_affine(a2, x) for x in ndimage.center_of_mass(disc, disc_lab, range(1, nd + 1))]
    disc_pts = {i + 1: None for i in range(nd)}

    def disc_between(up: str, down: str) -> tuple[np.ndarray, np.ndarray]:
        """Centroid and points of the disc between two levels (the component nearest the midpoint of their bodies)."""
        mid_ = (C[LABEL_OF[up]] + C[LABEL_OF[down]]) / 2 if down != "S1" else None
        if down == "S1":  # the L5-S1 disc: the disc component below L5 nearest it
            k = int(np.argmin([np.linalg.norm(c - C[LABEL_OF["L5"]]) if c[2] < C[LABEL_OF["L5"]][2] else 1e9 for c in disc_c]))
        else:
            k = int(np.argmin([np.linalg.norm(c - mid_) for c in disc_c]))
        if disc_pts[k + 1] is None:
            disc_pts[k + 1] = ras_of(disc_lab == k + 1)
        return disc_c[k], disc_pts[k + 1]
    if cfg["sacrum"]:
        C[LABEL_OF["S1"]] = 2 * disc_between("L5", "S1")[0] - C[LABEL_OF["L5"]]  # S1 body centre: L5 mirrored across the disc

    levels, roots = [], []
    canals, space = {}, {}
    found = 0
    for up, down in zip(chain, chain[1:]):
        cu, cd = C[LABEL_OF[up]], C[LABEL_OF[down]]
        F = G.frame(cu, cd)
        h = float(np.linalg.norm(cu - cd))
        mid = (cu + cd) / 2
        # the ring closes in the plane through the body centre at most levels; where it does not (mid-thoracic, the
        # pedicles high on the body), a plane a few millimetres up or down
        for dw in (0.0, 3.0, 6.0, -3.0, 9.0):
            can = G.canal(grid, LABEL_OF[up], cu + dw * F[2], F)
            if can:
                break
        canals[up] = (can, F)
        # what the level's card reports: the canal where it is narrowest between the pedicles (the slab's hole above
        # still places the roots: its edge is the lateral recess)
        ped = can and G.canal_between_pedicles(grid, LABEL_OF[up], cu, F, can)
        fors = {}
        for sd, sg in (("L", -1), ("R", 1)):
            fo = None
            if can and down != "S1" and cfg.get("foramen_angle"):
                # planes across an axis turned forwards from lateral, out from 90% of the canal's half-width
                t = np.radians(cfg["foramen_angle"])
                d_out = sg * np.cos(t) * F[0] + np.sin(t) * F[1]
                d_fwd = np.cross(F[2], d_out)
                d_fwd = d_fwd if d_fwd @ F[1] > 0 else -d_fwd
                Fr = np.stack([d_out, d_fwd, F[2]])
                centre = mid + can["u"] * F[0] + can["v"] * F[1]
                fo = G.foramen(grid, LABEL_OF[up], LABEL_OF[down], {DISC_LABEL}, centre, Fr, 0.9 * can["halfWidth"], h,
                               cfg["close"], False, front=30.0)
                if fo:
                    fo["axis"] = d_out
            elif can and down != "S1":  # the plane method does not capture the L5-S1 foramen in this CT
                fo = G.foramen(grid, LABEL_OF[up], LABEL_OF[down], {DISC_LABEL}, mid, F,
                               (can["uMin"] - 1) if sg < 0 else (can["uMax"] + 1), h, cfg["close"],
                               cfg.get("floor_clefts", False))
                if fo and fo["planesOut"] > cfg.get("foramen_within", 99):
                    fo = None   # (lateral to the pedicle: see SEGMENTS)
            fors[sd] = fo
            found += fo is not None
        dc, dpts = disc_between(up, down)
        levels.append({"level": up, "pair": f"{up}-{down}", "bodyCentre": (cu - o).round(2).tolist(),
                       "canal": can and ({**{k: ped[k] for k in ("width", "depth", "area")}, "betweenPedicles": True} if ped
                                         else {k: can[k] for k in ("width", "depth", "area")}),
                       "foramen": {sd: fo and {k: fo[k] for k in ("height", "width", "area")} if cfg["report_foramen"] else None
                                   for sd, fo in fors.items()},
                       **({} if cfg["report_foramen"] else {"foramenMeasured": False}),
                       "discCentre": (dc - o).round(2).tolist()})
        report.setdefault(region, {})[f"{up}-{down}"] = levels[-1]

        # ---- the root that exits here: lumbar and thoracic, the upper level's root, below its pedicle; cervical, the
        # root named for the lower level (C8 at C7-T1), above that level's pedicle
        rname = up if cfg.get("root_of", "upper") == "upper" else (down if down.startswith("C") else "C8")
        cervical = cfg["course"] == "cervical"
        if rname in cfg["roots"]:
            if not cervical:
                above = chain[chain.index(up) - 1]
                dc_above, _ = disc_between(above, up)
                Fa = G.frame(C[LABEL_OF[above]], cu)
            parts, drgs, estimated = {}, {}, {}
            for sd, sg in (("L", -1), ("R", 1)):
                edge = (can["uMin"] if sg < 0 else can["uMax"]) if can else sg * 12.0
                fo = fors[sd]
                if cervical:
                    # level: from the sac where the root enters its foramen, in the foramen's lower part (Moreno 2021),
                    # then on forwards and out along the foramen's axis and the transverse process. The rootlets descend
                    # inside the sac to that point (Kong 2022: the more steeply, the lower the level) and are not drawn.
                    if fo:
                        w_low = (fo["top"] - fo["height"] + fo["w"]) / 2
                        c = np.array(fo["centre"])
                        p2 = c + (w_low - fo["w"]) * F[2] + 3 * fo["axis"]
                        p1 = c + (w_low - fo["w"]) * F[2] - 2 * fo["axis"]  # foramen entrance
                        out = fo["axis"]
                    else:
                        w_low = -0.1 * h
                        p2 = mid + (edge + sg * 6) * F[0] + (can["v"] if can else -15) * F[1] + w_low * F[2]
                        p1 = mid + (edge - sg * 1.0) * F[0] + float((p2 - mid) @ F[1]) * F[1] + w_low * F[2]
                        out = sg * F[0]
                    p3 = p2 + 10 * out + 3 * F[1] - 3 * F[2]
                    p4 = p3 + 14 * out + 4 * F[1] - 9 * F[2]
                    p0 = G.lateral_point(sac_pts, dc + float((p1 - dc) @ F[2]) * F[2], F, sg)
                    if p0 is not None:
                        p0 = p0 - sg * ROOT_IN_MM * F[0]
                    p0b = None
                    if p0 is not None and (p1 - p0) @ out < 1.0:  # the sac reaches out past the entrance: no kink back
                        p1 = None
                else:
                    other = fors["R" if sd == "L" else "L"]
                    if fo:
                        c = np.array(fo["centre"])
                        p2 = c + ((fo["top"] - fo["w"]) / 2) * F[2]  # upper part of the foramen, beneath the pedicle
                    elif other and can:
                        # not captured on this side: the other side's foramen mirrored across the canal's middle
                        q = np.array(other["centre"]) + ((other["top"] - other["w"]) / 2) * F[2]
                        p2 = q - 2 * (float((q - mid) @ F[0]) - can["u"]) * F[0]
                    else:
                        p2 = mid + (edge + sg * 6) * F[0] + ((can["v"] if can else -20)) * F[1] + 0.15 * h * F[2]
                    p0b = None
                    if cfg["course"] == "plexus":
                        p0 = G.lateral_point(sac_pts, dc_above, Fa, sg)  # take-off: lateral wall of the dural sac at the disc above
                        # leaving the sac down and out at TAKEOFF_DEG to its axis, from just inside its wall
                        if p0 is not None:
                            t = np.radians(TAKEOFF_DEG)
                            p0b = p0 + TAKEOFF_LEG_MM * (np.sin(t) * sg * Fa[0] - np.cos(t) * Fa[2])
                            p0 = p0 - sg * ROOT_IN_MM * Fa[0]
                        p1 = cu + (edge - sg * 2.5) * F[0] + ((can["v"] + 3) if can else -20) * F[1]  # lateral recess, own level
                    else:
                        # thoracic: from the sac's wall level with the upper part of its foramen, straight out beneath
                        # the pedicle (a drawing choice: the rootlets' descent inside the sac is not drawn)
                        p0 = G.lateral_point(sac_pts, dc + float((p2 - dc) @ F[2]) * F[2], F, sg)
                        if p0 is not None:
                            p0 = p0 - sg * ROOT_IN_MM * F[0]
                        p1 = None
                    if cfg["course"] == "plexus":  # on forwards and down towards the lumbar plexus
                        p3 = p2 + sg * 15 * F[0] + 8 * F[1] - 10 * F[2]
                        p4 = p3 + sg * 15 * F[0] + 10 * F[1] - 20 * F[2]
                    else:  # out along the intercostal course, a short way
                        p3 = p2 + sg * 12 * F[0] + 1 * F[1] - 4 * F[2]
                        p4 = p3 + sg * 22 * F[0] - 2 * F[1] - 6 * F[2]
                estimated[sd] = fo is None
                path = [p for p in (p0, p0b, p1, p2, p3, p4) if p is not None]
                curve_ras, left = clear_of_bone(G.catmull(path, 8), ROOT_RADIUS + ROOT_CLEAR_MM, fixed=1 if p0 is not None else 0)
                curve = curve_ras - o
                parts[sd] = G.tube(curve, ROOT_RADIUS)
                # the ganglion rides on the root as pushed, just beyond the aim point
                drgs[sd], drg_scale[f"{rname}{sd}"] = ganglion(curve_ras, p2 + 2.0 * (p3 - p2) / np.linalg.norm(p3 - p2), F[2])
                intrusion[f"{rname}{sd}"] = round(left, 2)
                depth[f"{rname}{sd}"] = {"root": deepest(parts[sd]), "ganglion": deepest(drgs[sd])}
            # the root and its dorsal root ganglion are one structure
            rid = f"sp_root_{rname.lower()}"
            whole = {sd: merge([parts[sd], drgs[sd]]) for sd in parts}
            write_glb(BUILD / f"{rid}.glb", mesh_nodes(whole), {"id": rid})
            where = "the lower part of " if cervical else ""
            exit_note = (f"exits through {where}the {up}-{down} foramen (measured position)" if not any(estimated.values())
                         else f"exits through {where}the {up}-{down} foramen, whose position is estimated on "
                              f"{' and '.join(k for k, v in estimated.items() if v)} (not captured by the measurement)")
            if cervical:
                path_note = f"leaves the lateral wall of the dural sac level with its foramen's entrance and {exit_note}, then runs a short way forwards and out along the transverse process"
            else:
                after = "" if cfg["course"] == "plexus" else ", then a short way along its intercostal course"
                path_note = (f"leaves the lateral wall of the dural sac at the {above}-{up} disc, down and out at {TAKEOFF_DEG:g} deg to the sac (Silverstein 2015), runs in the lateral recess at {up} and {exit_note}{after}"
                             if cfg["course"] == "plexus" else
                             f"leaves the lateral wall of the dural sac level with the upper part of its foramen and {exit_note}{after}")
            roots.append({"id": rid, "name": f"{rname} nerve root", "level": rname, "token": "spRoot", "layer": "tracts", "category": "root",
                          "region": region, "schematic": True, "estimated": [k for k, v in estimated.items() if v],
                          "centroid": side_centroids(whole),
                          "source": f"Schematic: {path_note}; kept out of the bone as it is drawn; drawn {2 * ROOT_RADIUS:g} mm "
                                    f"thick, with its dorsal root ganglion {'just outside' if cervical else 'in the upper part of'} "
                                    f"the foramen{smaller(rname)} (not to scale)"})

        # ---- where a herniation of each kind sits at this disc (for the lesion-to-root tool; schematic positions):
        # paracentral = posterior edge of the disc halfway between the midline and the canal edge; foraminal = in the
        # foramen at disc level (the measured foramen, else the root's exit point); far lateral = 12 mm further out
        if cfg["lesions"] and (up in cfg["roots"] or cervical):   # (cervical: every disc, C2-C3 too)
            les = {}
            for sd, sg in (("L", -1), ("R", 1)):
                edge = (can["uMin"] if sg < 0 else can["uMax"]) if can else sg * 12.0
                u_par = (can["u"] if can else 0) + 0.5 * (edge - (can["u"] if can else 0))
                ring = dpts[(np.abs((dpts - dc) @ F[2]) < 2.5) & (np.abs((dpts - dc) @ F[0] - u_par) < 2.5)]
                v_post = float(((ring - dc) @ F[1]).min()) if len(ring) else -15.0
                par = dc + u_par * F[0] + (v_post - 1.5) * F[1]
                fo = fors[sd]
                fpt = (np.array(fo["centre"]) if fo else mid + (edge + sg * 6) * F[0] + (can["v"] if can else -20) * F[1])
                fpt = fpt + float(((dc - fpt) @ F[2])) * F[2]  # down (or up) to the disc level
                far = fpt + sg * 12 * F[0] + 3 * F[1]
                les[sd] = {"paracentral": (par - o).round(2).tolist(), "foraminal": (fpt - o).round(2).tolist(),
                           "farlateral": (far - o).round(2).tolist(), "foraminalEstimated": fo is None}
            levels[-1]["lesions"] = les

        # ---- the disc's height at its centre (measured): the spread of its points along the spine within 8 mm of it;
        # not at L5-S1, whose frame (towards an estimated S1 centre) runs obliquely through this wedge-shaped disc
        core = dpts[np.abs((dpts - dc) @ F[0]) < 8]
        calc = report.get("sp_disc_" + f"{up}-{down}".lower().replace("-", "_"), {}).get("calcified")
        if down != "S1":
            space[f"{up}-{down}"] = space_hu(cu, cd, F)
        if calc:
            # a calcified disc, drawn by rule (discs()): its height is the dense band's, and what the CT shows between
            # the two bodies is given with the neighbours' for comparison (filled in below)
            levels[-1]["discCalcified"] = dict(calc)
            levels[-1]["discHeightMm"] = calc["heightMm"]
        elif len(core) and down != "S1":
            dw = (core - dc) @ F[2]
            levels[-1]["discHeightMm"] = round(float(np.percentile(dw, 95) - np.percentile(dw, 5)), 1)
    for i, lv in enumerate(levels):
        if "discCalcified" in lv:
            lv["discCalcified"]["spaceHu"] = space[lv["pair"]]
            lv["discCalcified"]["neighbourSpaceHu"] = [space[levels[j]["pair"]] for j in (i - 1, i + 1)
                                                       if 0 <= j < len(levels) and levels[j]["pair"] in space]
            print(f"{lv['pair']}: calcified disc; the CT between the bodies {lv['discCalcified']}")
    if not cfg["sacrum"]:
        print(f"{region}: {len(levels)} levels, {len(roots)} root parts; foramina found (placing the roots) {found}/{2 * len(levels)}")
        report.setdefault("rootIntrusionMm", {}).update(intrusion)
        report.setdefault("rootInBoneMm", {}).update(depth)
        report.setdefault("ganglionScale", {}).update(drg_scale)
        print(f"{region}: roots left in the bone (mm) {intrusion}")
        print(f"{region}: deepest vertex in the drawn bone (mm) {depth}")
        print(f"{region}: ganglia drawn smaller than {DRG_RADII} {({k: v for k, v in drg_scale.items() if v < 1})}")
        return levels, roots
    # ---- S1: leaves the sac at the L5-S1 disc, runs in the lateral recess of S1 and leaves through the first sacral
    # foramen, whose position the measurement does not capture (estimated); its ganglion is drawn inside the canal
    # (Hasegawa 1996: the S1 ganglion is more often intraspinal)
    cl5, cs1 = C[LABEL_OF["L5"]], C[LABEL_OF["S1"]]
    Fs = G.frame(cl5, cs1)
    dcs, _ = disc_between("L5", "S1")
    can_s = canals.get("L5", (None, None))[0]
    parts, drgs = {}, {}
    for sd, sg in (("L", -1), ("R", 1)):
        p0 = G.lateral_point(sac_pts, dcs, Fs, sg)
        edge = (can_s["uMin"] if sg < 0 else can_s["uMax"]) if can_s else sg * 15.0
        v0 = (can_s["v"] + 3) if can_s else -20
        p1 = cs1 + (edge - sg * 4) * Fs[0] + v0 * Fs[1] + 4 * Fs[2]
        p2 = cs1 + (edge - sg * 2) * Fs[0] + (v0 + 6) * Fs[1] - 10 * Fs[2]
        p3 = p2 + sg * 4 * Fs[0] + 15 * Fs[1] - 8 * Fs[2]
        p4 = p3 + sg * 6 * Fs[0] + 15 * Fs[1] - 15 * Fs[2]
        curve_ras, left = clear_of_bone(G.catmull([q for q in (p0, p1, p2, p3, p4) if q is not None], 8), ROOT_RADIUS + ROOT_CLEAR_MM,
                                        fixed=1 if p0 is not None else 0)
        parts[sd] = G.tube(curve_ras - o, ROOT_RADIUS)
        drgs[sd], drg_scale[f"S1{sd}"] = ganglion(curve_ras, (p1 + p2) / 2, Fs[1])
        intrusion[f"S1{sd}"] = round(left, 2)
        depth[f"S1{sd}"] = {"root": deepest(parts[sd]), "ganglion": deepest(drgs[sd])}
    whole = {sd: merge([parts[sd], drgs[sd]]) for sd in parts}
    write_glb(BUILD / "sp_root_s1.glb", mesh_nodes(whole), {"id": "sp_root_s1"})
    roots.append({"id": "sp_root_s1", "name": "S1 nerve root", "level": "S1", "token": "spRoot", "layer": "tracts", "category": "root",
                  "region": region, "schematic": True, "estimated": ["L", "R"], "centroid": side_centroids(whole),
                  "source": "Schematic: leaves the lateral wall of the dural sac at the L5-S1 disc, runs in the lateral recess "
                            "of S1 and leaves through the first sacral foramen, whose position is estimated (not captured by "
                            f"the measurement); kept out of the bone as it is drawn; drawn {2 * ROOT_RADIUS:g} mm thick, with its "
                            f"dorsal root ganglion inside the canal, where the S1 ganglion more often lies (Hasegawa 1996){smaller('S1')} "
                            "(not to scale)"})
    print(f"{region}: {len(levels)} levels, {len(roots)} root parts; foramina measured "
          f"{sum(1 for lv in levels for v in lv['foramen'].values() if v)}/{2 * len(levels)}")
    report.setdefault("rootIntrusionMm", {}).update(intrusion)
    report.setdefault("rootInBoneMm", {}).update(depth)
    report.setdefault("ganglionScale", {}).update(drg_scale)
    print(f"{region}: roots left in the bone (mm) {intrusion}")
    print(f"{region}: deepest vertex in the drawn bone (mm) {depth}")
    print(f"{region}: ganglia drawn smaller than {DRG_RADII} {({k: v for k, v in drg_scale.items() if v < 1})}")
    return levels, roots


# ---------------------------------------------------------------- cervical: the neck's soft tissue, the vertebral artery
# TotalSegmentator classes drawn in the cervical region (open tasks; see spine_segment.py), kept between 15 mm below
# the T1 body and 30 mm above C1: the anterior approach's neighbours. Viscera and muscles share one colour (spSoft)
CERVICAL_TS = [
    ("total", "common_carotid_artery_left", "sp_cca_left", "Common carotid artery (left)", "spArtery", "vessels", "vessel", 4000),
    ("total", "common_carotid_artery_right", "sp_cca_right", "Common carotid artery (right)", "spArtery", "vessels", "vessel", 4000),
    ("headneck_bones_vessels", "internal_carotid_artery_left", "sp_ica_left", "Internal carotid artery (left)", "spArtery", "vessels", "vessel", 3000),
    ("headneck_bones_vessels", "internal_carotid_artery_right", "sp_ica_right", "Internal carotid artery (right)", "spArtery", "vessels", "vessel", 3000),
    ("headneck_bones_vessels", "internal_jugular_vein_left", "sp_ijv_left", "Internal jugular vein (left)", "spVein", "vessels", "vessel", 4000),
    ("headneck_bones_vessels", "internal_jugular_vein_right", "sp_ijv_right", "Internal jugular vein (right)", "spVein", "vessels", "vessel", 4000),
    ("total", "trachea", "sp_trachea", "Trachea", "spSoft", "viscera", "viscera", 4000),
    ("total", "esophagus", "sp_esophagus", "Oesophagus", "spSoft", "viscera", "viscera", 4000),
    ("total", "thyroid_gland", "sp_thyroid", "Thyroid gland", "spSoft", "viscera", "viscera", 4000),
    ("headneck_bones_vessels", "thyroid_cartilage+cricoid_cartilage", "sp_larynx", "Larynx (thyroid and cricoid cartilages)", "spSoft", "viscera", "viscera", 5000),
    ("headneck_muscles", "prevertebral_left", "sp_prevertebral_left", "Prevertebral muscles (left)", "spSoft", "viscera", "muscle", 4000),
    ("headneck_muscles", "prevertebral_right", "sp_prevertebral_right", "Prevertebral muscles (right)", "spSoft", "viscera", "muscle", 4000),
    ("headneck_muscles", "sternocleidomastoid_left", "sp_scm_left", "Sternocleidomastoid (left)", "spSoft", "viscera", "muscle", 4000),
    ("headneck_muscles", "sternocleidomastoid_right", "sp_scm_right", "Sternocleidomastoid (right)", "spSoft", "viscera", "muscle", 4000),
]
VA_RADIUS = 2.0       # schematic drawing size (mm), not a measurement
VA_CLEAR_MM = 0.3     # the artery's surface kept this far out of the drawn bone: its path is led round the bone and
VA_THREAD_NEAR = 0.5  # (through a narrow foramen rather than round the transverse process: see DrawnBone.thread)
VA_MIN_RADIUS = 0.75  # pushed out of it, and where a foramen as drawn is narrower than the tube, the tube is drawn
                      # thinner there, this at the least (the audit's finding MC-08: a spline through the foramina's
                      # centres cut 3.6 mm deep through C2, whose foramen turns outwards, and was wider than C3's)
VA_THIN_MM = 1.0      # the places where it is drawn thinner than this below 2 * VA_RADIUS are named in its source line
# Over the atlas's posterior arch the artery is drawn lifted off its groove's floor, so that the C1 root can be drawn
# beneath it, between the arch below and the artery above (Janjua 2017, Lake 2018, Jhawar 2016; upper_cervical_roots):
C1_ROOT_RADIUS = 1.0  # the C1 root is drawn 2 mm thick (a drawing choice: the sources call the nerve small; the other
                      # roots are drawn 3 mm thick)
VA_KEEP_OFF_MM = 0.4  # a root's surface kept this far off the schematic artery (as ROOT_CLEAR_MM off the bone)
VA_ON_GROOVE_MM = 0.5 # the artery's surface this far above the groove's floor before a root was drawn beneath it
                      # (its centre 1.25 * VA_RADIUS above the bone): what its lift is counted from
VA_LIFT_SLACK_MM = 0.2  # ... and this much more than the root and its clearances need (the pinned point over the
                        # groove gives up to 0.15 mm when the path is smoothed): the lift comes to 2.5 mm
VA_JOIN_MM = 6.0        # the lifted course joins the unlifted one over this length above the C1 foramen's centre
# the neck's vessels where their segmentation breaks (this CT has no contrast): gaps up to this long bridged by a tube
# from one piece's end to the next's start (schematic), and each common carotid on to its internal carotid
BRIDGE_MAX_MM = 40.0
BRIDGE_ONTO = {"sp_cca_left": "sp_ica_left", "sp_cca_right": "sp_ica_right"}


def vessel_end(m, top: bool, depth: float = 3.0) -> tuple[np.ndarray, float, np.ndarray]:
    """A vessel piece's end (top or bottom): its cross-section's centre and mean radius over the last `depth` mm, and
    the direction it runs out of the piece there."""
    V = np.asarray(m.vertices)
    z0 = V[:, 2].max() if top else V[:, 2].min()
    sel = V[np.abs(V[:, 2] - z0) < depth]
    c = sel.mean(0)
    deeper = V[np.abs(V[:, 2] - (z0 - (2 * depth if top else -2 * depth))) < depth].mean(0)
    d = c - deeper
    return c, float(np.mean(np.linalg.norm((sel - c)[:, :2], axis=1))), d / max(np.linalg.norm(d), 1e-6)


def bridge(a, b) -> tuple[tuple, float] | None:
    """A tube from piece a's top to piece b's bottom (a schematic bridge), and the gap it spans (mm); none beyond
    BRIDGE_MAX_MM."""
    ca, ra, da = vessel_end(a, True)
    cb, rb, db = vessel_end(b, False)
    gap = float(np.linalg.norm(cb - ca))
    if gap < 1.0 or gap > BRIDGE_MAX_MM:
        return None
    path = G.catmull([ca - 2 * da, ca, cb, cb - 2 * db], 6)
    return G.tube(path, (ra + rb) / 2), gap
VA_FILLED = 0.6       # a foramen transversarium counts as carrying the artery at this share of the median C3-C6 area


def centroids() -> dict:
    img = nib.load(MASK)
    ctd = json.loads(CTD.read_text())
    return {c["label"]: nib.affines.apply_affine(img.affine, [c["X"], c["Y"], c["Z"]]) for c in ctd if "label" in c}


NECK_LANDMARKS = [("hyoid", "hyoid", "centroid"), ("thyroidCartilage", "thyroid_cartilage", "centroid"),
                  ("cricoidInferior", "cricoid_cartilage", "lowest")]


def neck_landmarks(levels_c: list[dict]) -> dict:
    """The level each laryngeal landmark lies at, projected perpendicularly onto the cervical spine (Alicandri-Ciufelli
    2020): the hyoid's and the thyroid cartilage's centroids, the cricoid's lower margin (its lowest point); the level is
    the vertebral body or disc whose centre lies nearest along the spine's axis there."""
    o = origin()
    marks = []
    for g in levels_c:
        marks.append((g["level"], np.array(g["bodyCentre"])))
        marks.append((g["pair"], np.array(g["discCentre"])))
    C = centroids()
    marks.append(("T1", C[LABEL_OF["T1"]] - o))
    out = {}
    for key, cls, how in NECK_LANDMARKS:
        sel, aff = ts_box("headneck_bones_vessels", cls)
        pts = nib.affines.apply_affine(shifted(aff, o), np.argwhere(sel))
        p = pts.mean(0) if how == "centroid" else pts[np.argmin(pts[:, 2])]
        # the local spine axis: through the two marks nearest the landmark's height
        near = sorted(marks, key=lambda m: abs(m[1][2] - p[2]))[:2]
        axis = near[0][1] - near[1][1]
        axis = axis / np.linalg.norm(axis) if np.linalg.norm(axis) > 0 else np.array([0, 0, 1.0])
        best = min(marks, key=lambda m: abs((m[1] - p) @ axis))
        out[key] = {"level": best[0], "point": p.round(2).tolist()}
    print("neck landmarks:", {k: v["level"] for k, v in out.items()})
    return out


def cervical_soft(report: dict) -> list[dict]:
    o = origin()
    C = centroids()
    z_lo, z_hi = C[LABEL_OF["T1"]][2] - 15, C[LABEL_OF["C1"]][2] + 30
    x_mid = float(np.mean([C[LABEL_OF[f"C{i}"]][0] for i in range(1, 8)])) - o[0]
    items = []
    built = {}
    for task, cls, sid, name, token, layer, cat, faces in CERVICAL_TS:
        sel, aff = ts_box(task, cls)
        if not np.allclose(aff[2, :2], 0):
            raise SystemExit("the CT's slices are not axial")
        z = aff[2, 2] * np.arange(sel.shape[2]) + aff[2, 3]
        sel[:, :, (z < z_lo) | (z > z_hi)] = False
        if sel.sum() < 50:
            raise SystemExit(f"{task}/{cls}: empty within the neck")
        built[sid] = (task, cls, name, token, layer, cat, isosurface(sel.astype(np.float32), shifted(aff, o), 0.5, 1.0, faces))
    for sid, (task, cls, name, token, layer, cat, mesh) in built.items():
        extra, notes = [], []
        if cat == "vessel":
            # the segmentation's breaks bridged (pieces sorted up the neck), and a common carotid on to its internal one
            pieces = sorted(mesh.split(only_watertight=False), key=lambda p: p.vertices[:, 2].min())
            pieces = [p for p in pieces if len(p.faces) > 50]
            for a, b in zip(pieces, pieces[1:]):
                br = bridge(a, b)
                if br:
                    extra.append(br[0]); notes.append(f"a break of {br[1]:.0f} mm bridged")
            if sid in BRIDGE_ONTO and pieces:
                onto = sorted(built[BRIDGE_ONTO[sid]][6].split(only_watertight=False), key=lambda p: p.vertices[:, 2].min())
                br = bridge(pieces[-1], onto[0]) if onto else None
                if br:
                    extra.append(br[0]); notes.append(f"joined to the internal carotid across {br[1]:.0f} mm")
        paired = cls.endswith(("_left", "_right"))
        if extra:
            P, N, T = merge([(np.asarray(mesh.vertices), np.asarray(mesh.vertex_normals), np.asarray(mesh.faces))] + extra)
        else:
            P, N, T = np.asarray(mesh.vertices), np.asarray(mesh.vertex_normals), np.asarray(mesh.faces)
        nodes = ([{"name": side_of(cls), "positions": P, "normals": N, "indices": T, "mode": 4}]
                 if paired else halves(mesh, x_mid))
        write_glb(BUILD / f"{sid}.glb", nodes, {"id": sid})
        items.append({"id": sid, "name": name, "token": token, "layer": layer, "category": cat, "region": "cervical",
                      "faces": int(len(T)), "centroid": mesh.centroid.round(2).tolist(),
                      "source": f"TotalSegmentator {task}: {cls.replace('+', ' and ')}, within the neck"
                                + (f" ({'; '.join(notes)}: schematic tubes where the segmentation of this CT, which has no contrast, breaks)" if notes else "")})
        report[sid] = items[-1]
        print(f"{sid:24s} faces {len(T):6d} {notes}")
    return items


def narrow_note(drawn: dict) -> str:
    """Where the vertebral artery is drawn thinner than VA_RADIUS, in words (for its source line)."""
    every = [(lv, sd, d) for sd in ("L", "R") for lv, d in drawn[sd]["diameterAt"].items()]
    thin = sorted((x for x in every if x[2] < 2 * VA_RADIUS - VA_THIN_MM), key=lambda x: (int(x[0][1:]), x[1]))
    rest = min((d for _, _, d in every if d >= 2 * VA_RADIUS - VA_THIN_MM), default=2 * VA_RADIUS)
    if not thin and rest >= 2 * VA_RADIUS - 0.05:
        return ""
    side = {"L": "left", "R": "right"}
    named = "; ".join(f"{d:g} mm at {lv} on the {side[sd]}" for lv, sd, d in thin)
    return (", thinner where the foramen as drawn leaves less room (" + (f"{rest:g} mm or more in the foramina" if rest < 2 * VA_RADIUS - 0.05 else "")
            + (f"{', except ' if rest < 2 * VA_RADIUS - 0.05 else ''}{named}" if thin else "") + ")")


def vertebral_artery(report: dict) -> tuple[list[dict], dict, dict]:
    """The vertebral artery, schematic, by side: V1 from the subclavian artery (TotalSegmentator) to the foramen
    transversarium where it enters, V2 through the foramina measured on this CT up to C1, V3 behind the lateral mass of
    the atlas and over the groove on its posterior arch (measured surface; lifted off the groove's floor so that the C1
    root can be drawn beneath it: VA_ON_GROOVE_MM, VA_LIFT_SLACK_MM), and the start of V4 towards the foramen magnum. Where it enters is inferred from the foramina's size (those that carry the artery are larger: Hong 2008,
    Bruneau 2006): the lowest whose enclosed area is at least VA_FILLED of the median at C3-C6. Also handed back: each
    side's centre line and radius as drawn and the groove point on the atlas (RAS mm of the CT), which the C1 and C2
    roots are led past (upper_cervical_roots)."""
    img = nib.load(MASK)
    aff = img.affine
    vox = np.abs(np.diag(aff)[:3])
    o = origin()
    C = centroids()
    inv = np.linalg.inv(aff)
    corners = np.array([[x, y, z] for x in (-70, 70) for y in (-70, 70) for z in (-20, 40)], float)
    span = np.vstack([nib.affines.apply_affine(inv, C[LABEL_OF["C1"]] + corners), nib.affines.apply_affine(inv, C[LABEL_OF["T1"]] + corners)])
    lo = np.maximum(np.floor(span.min(0)).astype(int), 0)
    hi = np.minimum(np.ceil(span.max(0)).astype(int) + 1, img.shape)
    cr = tuple(slice(a, b) for a, b in zip(lo, hi))
    vm, a2 = load_mask(cr)
    ct = read_block(CT, cr)
    bone = DrawnBone(drawn_solid(ct.astype(np.float32), vm, float(vox.mean()), aff=a2), a2)
    levels = [f"C{i}" for i in range(1, 8)]
    tf, tf_raw, frames, bone_pts = {}, {}, {}, {}
    for lv in levels:
        lab = LABEL_OF[lv]
        sel = vm == lab
        idx = np.argwhere(sel)
        m = np.ceil(12 / vox).astype(int)
        b0, b1 = np.maximum(idx.min(0) - m, 0), np.minimum(idx.max(0) + m + 1, sel.shape)
        crp = tuple(slice(a, b) for a, b in zip(b0, b1))
        # (the vertebra as drawn, kept out of its neighbours' masks: a foramen's ring is closed by its own bone, not by
        # the articular process of the vertebra below, as the right C5 foramen's was by C6's)
        vol = bone_volume(ct[crp].astype(np.float32), sel[crp], float(vox.mean()), vm[crp] > 0)
        inside = ndimage.gaussian_filter(vol, SIGMA_VOX) > BONE_HU
        lab_i, n = ndimage.label(inside)
        if n > 1:
            inside = lab_i == (int(np.argmax(ndimage.sum(inside, lab_i, range(1, n + 1)))) + 1)
        a3 = a2.copy()
        a3[:3, 3] = nib.affines.apply_affine(a2, b0)
        grid = G.Grid(inside.astype(np.uint8), a3)
        c = C[lab]
        up, down = C.get(lab - 1), C.get(lab + 1)
        F = G.frame(up if up is not None else c + (c - down), down)
        can = None
        for dw in (0.0, 3.0, -3.0, 6.0):
            can = G.canal(grid, 1, c + dw * F[2], F)
            if can:
                break
        tf[lv] = G.transverse_foramina(grid, 1, c, F, can["halfWidth"] + 2 if can else 14.0)
        # the same on the volume before its smoothing: the drawn surface (smoothed, cut at BONE_HU) narrows small
        # openings, so the enclosed area on the drawn bone understates a narrow foramen (C3 in this CT); given beside it
        raw = vol > BONE_HU
        lab_r, n_r = ndimage.label(raw)
        if n_r > 1:
            raw = lab_r == (int(np.argmax(ndimage.sum(raw, lab_r, range(1, n_r + 1)))) + 1)
        grid_r = G.Grid(raw.astype(np.uint8), a3)
        can_r = None
        for dw in (0.0, 3.0, -3.0, 6.0):
            can_r = G.canal(grid_r, 1, c + dw * F[2], F)
            if can_r:
                break
        tf_raw[lv] = G.transverse_foramina(grid_r, 1, c, F, can_r["halfWidth"] + 2 if can_r else 14.0)
        frames[lv] = F
        if lv == "C1":
            bone_pts[lv] = nib.affines.apply_affine(a3, np.argwhere(inside))
    del vm, ct
    entry, parts, areas, drawn, course = {}, {}, {}, {}, {}
    for sd, sg in (("L", -1), ("R", 1)):
        area = {lv: (tf[lv][sd]["area"] if tf[lv][sd] else 0.0) for lv in levels}
        areas[sd] = area
        ref = float(np.median([area[x] for x in ("C3", "C4", "C5", "C6") if area[x] > 0] or [0]))
        cand = [lv for lv in ("C7", "C6", "C5", "C4", "C3") if area[lv] >= VA_FILLED * ref and tf[lv][sd]]
        if not cand or any(tf[lv][sd] is None for lv in levels[:levels.index(cand[0]) + 1]):
            raise SystemExit(f"vertebral artery {sd}: foramina transversaria not found at every level ({area})")
        e = cand[0]
        entry[sd] = e
        v2 = [np.array(tf[lv][sd]["centre"]) for lv in reversed(levels[:levels.index(e) + 1])]  # entry level up to C1
        Fe = frames[e]
        # V1: from the subclavian artery's surface point nearest a point 30 mm below the entry, to just below the entry
        sub, sa = ts_box("total", f"subclavian_artery_{'left' if sd == 'L' else 'right'}")
        sub_pts = nib.affines.apply_affine(sa, np.argwhere(sub))
        below = v2[0] - 10 * Fe[2] + 2 * Fe[1]
        origin_pt = sub_pts[np.argmin(np.linalg.norm(sub_pts - (v2[0] - 30 * Fe[2]), axis=1))]
        # V3: up out of the C1 foramen, behind the lateral mass, over the groove on the posterior arch (the lowest point
        # of the arch's top surface 10-20 mm from the midline, behind the canal), then towards the foramen magnum
        F1 = frames["C1"]
        c1 = C[LABEL_OF["C1"]]
        rel = (bone_pts["C1"] - c1) @ F1.T
        best = atlas_groove_point(rel, sg)
        if best is None:
            raise SystemExit(f"vertebral artery {sd}: the groove on the posterior arch of C1 was not found")
        t1 = (v2[-1] - c1) @ F1.T
        q1 = c1 + t1[0] * F1[0] + (t1[1] - 2) * F1[1] + (t1[2] + 7) * F1[2]

        def led_round(up: float) -> tuple[np.ndarray, float]:
            """The artery's centre line with its surface `up` mm above the groove's floor, its course from behind the
            lateral mass to the dura raised with it (its point above the C1 foramen, q1, stays): the spline through
            its points led round the drawn bone where it runs inside it (C2 above all: its foramen turns outwards
            under the superior articular facet) and pushed clear of it. It must still pass each foramen's centre and
            the groove on the atlas: the cheapest way round a narrow foramen is otherwise past it, outside the
            transverse process."""
            rise = up - VA_ON_GROOVE_MM
            g = c1 + best @ F1 + (VA_RADIUS + up) * F1[2]
            q2 = c1 + 0.5 * (t1[0] + best[0]) * F1[0] + 0.5 * (t1[1] - 2 + best[1]) * F1[1] + (best[2] + 4 + rise) * F1[2]
            dura = c1 + sg * 10 * F1[0] + (best[1] + 4) * F1[1] + (best[2] + 8 + rise) * F1[2]
            v4 = c1 + sg * 7 * F1[0] + (best[1] + 12) * F1[1] + (best[2] + 18 + rise) * F1[2]
            spline = G.resample(G.catmull([origin_pt, below] + v2 + [q1, q2, g, dura, v4], 8), PATH_STEP_MM)
            pins = tuple(int(np.argmin(np.linalg.norm(spline - q, axis=1))) for q in v2 + [g])
            cv, led = bone.thread(spline, VA_RADIUS + VA_CLEAR_MM, pins, near=VA_THREAD_NEAR)
            cv, _ = bone.clear(cv, VA_RADIUS + VA_CLEAR_MM, fixed=1)
            return G.resample(cv, PATH_STEP_MM), led
        # As it was drawn before the C1 root lay beneath it, resting on its groove, and lifted off the groove's floor
        # by a C1 root, its two clearances and VA_LIFT_SLACK_MM. The artery drawn is the first up to the centre of the
        # C1 foramen and the second from there on (the small step between the two there is spread over the next
        # VA_JOIN_MM): below the atlas it is point for point what it was, and so are its thicknesses in the foramina
        # (a spline resampled along its whole length would shift every point a little)
        over = 2 * C1_ROOT_RADIUS + ROOT_CLEAR_MM + VA_KEEP_OFF_MM + VA_LIFT_SLACK_MM
        low, led = led_round(VA_ON_GROOVE_MM)
        high, led_high = led_round(over)
        k_low, k_high = (int(np.argmin(np.linalg.norm(x - v2[-1], axis=1))) for x in (low, high))
        tail = high[k_high + 1:].copy()
        step = low[k_low] - high[k_high]
        m = min(int(round(VA_JOIN_MM / PATH_STEP_MM)), len(tail))
        tail[:m] += np.linspace(1, 0, m, endpoint=False)[:, None] * step
        curve = np.vstack([low[:k_low + 1], tail])
        room = np.clip(bone.dist(curve) - VA_CLEAR_MM, VA_MIN_RADIUS, VA_RADIUS)
        radius = room.copy()
        for _ in range(4):   # tapering into and out of a narrow place, never wider than the room
            radius[1:-1] = np.minimum(room[1:-1], 0.5 * radius[1:-1] + 0.25 * (radius[:-2] + radius[2:]))
        g = c1 + best @ F1 + (VA_RADIUS + over) * F1[2]
        lift = over - VA_ON_GROOVE_MM
        print(f"vertebral artery {sd}: lifted {lift:g} mm over the groove; joined at the C1 foramen across {np.linalg.norm(step):.2f} mm; "
              f"led round {led} mm before the lift, {led_high} mm with it")
        parts[sd] = G.tube(curve - o, radius)
        course[sd] = {"curve": curve, "radius": radius, "groove": c1 + best @ F1, "pin": g, "liftMm": lift}
        at = {lv: int(np.argmin(np.linalg.norm(curve - np.array(tf[lv][sd]["centre"]), axis=1))) for lv in levels[:levels.index(e) + 1]}
        k_g = int(np.argmin(np.linalg.norm(curve - g, axis=1)))
        drawn[sd] = {"ledRoundMm": led, "inBoneMm": bone.deepest(parts[sd][0] + o), "liftMm": round(lift, 2),
                     # its surface above the bone over the groove point, as drawn (before the lift: VA_ON_GROOVE_MM)
                     "overGrooveMm": round(float(bone.dist(curve[k_g:k_g + 1])[0] - radius[k_g]), 2),
                     "diameterAt": {lv: round(2 * float(radius[max(k - 2, 0):k + 3].min()), 1) for lv, k in at.items()}}
    write_glb(BUILD / "sp_vertebral_artery.glb", mesh_nodes(parts), {"id": "sp_vertebral_artery"})
    c4 = [np.array(tf[lv]["L"]["centre"]) for lv in ("C3", "C4") if tf[lv]["L"]] or [C[LABEL_OF["C4"]]]
    va = {"id": "sp_vertebral_artery", "name": "Vertebral artery", "token": "spArtery", "layer": "vessels", "category": "vessel",
          "region": "cervical", "schematic": True, "centroid": (np.mean(c4, axis=0) - o).round(2).tolist(),
          "source": f"Schematic: from the subclavian artery (TotalSegmentator) into the foramen transversarium of {entry['L']} (left) "
                    f"and {entry['R']} (right), inferred from the foramina's size on this CT; up through the foramina measured "
                    f"on this CT to C1; behind the lateral mass of the atlas and over the groove on its posterior arch (measured "
                    f"surface), drawn {drawn['L']['liftMm']:g} mm higher there so that the C1 root lies beneath it; then a short way "
                    f"towards the foramen magnum; led round the bone as it is drawn. Drawn "
                    f"{2 * VA_RADIUS:g} mm thick{narrow_note(drawn)} (not to scale)"}
    report["vertebralArtery"] = {"entry": entry, "areas": areas, "drawn": drawn}
    print(f"vertebral artery: as drawn {drawn}")
    # each foramen as the bone is drawn, and as the CT's own bone at BONE_HU leaves it before the drawing's smoothing
    # (`ct`: what the cards lead with; the smoothing narrows a thin-walled foramen, C3's above all)
    data = {"entry": entry, "foramina": {lv: {sd: tf[lv][sd] and {**{k: tf[lv][sd][k] for k in ("area", "width", "depth")},
                                                                  "ct": tf_raw[lv][sd] and {k: tf_raw[lv][sd][k] for k in ("area", "width", "depth")}}
                                              for sd in ("L", "R")} for lv in levels},
            # how thick the schematic artery is drawn in each foramen it passes (2 * VA_RADIUS, or less where the
            # foramen as drawn is narrower)
            "drawnDiameter": {sd: drawn[sd]["diameterAt"] for sd in ("L", "R")}}
    # the width between the foramina's medial edges (a vertebral artery runs in each from its entry level up)
    for lv in levels:
        L_, R_ = tf[lv]["L"], tf[lv]["R"]
        if L_ and R_:
            c = C[LABEL_OF[lv]]
            uL = (np.array(L_["centre"]) - c) @ frames[lv][0]
            uR = (np.array(R_["centre"]) - c) @ frames[lv][0]
            data["foramina"][lv]["medialGap"] = round(float((uR - R_["width"] / 2) - (uL + L_["width"] / 2)), 1)
    print(f"vertebral artery: enters {entry}; foramen areas {areas}")
    return [va], data, course


# ---------------------------------------------------------------- the C1 and C2 roots (cervical region, and the junction)
# Neither has an intervertebral foramen, so segment_geometry()'s rule cannot draw them. Each is drawn by its own rule
# from features measured on the CT (upper_roots), in the cervical region after the vertebral artery
# (upper_cervical_roots): the C2 root is kept off it, and the C1 root lies beneath it in its groove (the artery is
# drawn lifted over it: vertebral_artery, VA_LIFT_*). The craniocervical junction's own CT (spine_ccj.py) has no
# artery drawn: there the same rules run without one, and the groove is found on the bone (atlas_groove).
# Published figures used (each with its source):
C2_DRG_GAP_MM = 3.65          # the C2 ganglion: its inner end this far from the dural sac, its length and its width,
C2_DRG_LENGTH_MM = 5.47       # means of 30 ganglia in 15 cadavers (Li C 2025). It is drawn at that size, round in
C2_DRG_WIDTH_MM = 4.54        # cross-section (its third dimension, which Li C 2025 does not give, taken as its width: a
                              # drawing choice), not at the other ganglia's schematic size (DRG_RADII)
C2_DRG_RADII = (C2_DRG_WIDTH_MM / 2, C2_DRG_WIDTH_MM / 2, C2_DRG_LENGTH_MM / 2)
C2_GON_FROM_CANAL_MM = 11.5   # where the greater occipital nerve turns round the inferior oblique's lower border: its
C2_GON_BELOW_ARCH_MM = 21.3   # distance from the canal, and from the upper edge of the atlas's posterior arch (Lian
                              # 2024, ten cadavers; taken here as sideways from the canal's edge and down from the arch)
# Drawing choices (no source gives them as measurements):
JOINT_NEAR_MM = 2.5           # the lateral atlantoaxial joint: the atlas's bone this near the axis's bone,
JOINT_MEDIAL_MM = 8.0         # more than this far from the midline (the dens's joint left out)
C2_SEAT_BEHIND_MM = 10.0      # the C2 ganglion's seat is sought up to this far behind the joint's posterior margin,
C2_SEAT_DOWN_MM, C2_SEAT_UP_MM = 5.0, 6.0   # and this far below and above it
C2_RAMUS_REACH_MM = 4.0       # the C2 dorsal ramus leaves its ganglion's outer end outwards, along the ganglion, and sweeps
                              # to the greater occipital nerve's turn in one quadratic curve, its control point on the
                              # same line this far beyond the outer end (or as far out as the turn lies, if that
                              # is further). A drawing choice: no source gives the ramus's course between the ganglion
                              # and the turn (the rami part "distal to the ganglion": Janjua 2017, no distance given;
                              # the ventral ramus is not drawn). Until 7 December 2026 the nerve ran on 5 mm straight
                              # out beyond the ganglion's centre and the ramus turned there, a near right-angled kink
C2_RAMUS_POINTS = 21          # the curve is given to the path as this many points
C2_GANGLION_LINE_MM = 5.0     # the C2 ganglion is placed (place_ganglion) on the line from the sac through its seat and on
                              # outwards this far before turning to O: the root's line as drawn until 7 December 2026,
                              # kept so that the ganglion's place and axis stay as they were (only the ramus changed)
ARCH_BEHIND = -12.0           # the atlas's posterior arch: its bone further back than this in its frame (mm from its
                              # centre; as vertebral_artery() reads the arch for the groove)
SAC_BAND_MM = 1.5             # the sac's wall is read within this of a plane (its segmentation ends 10 mm below the
                              # CT's upper end: a thinner band than the other roots' 3 mm keeps to whole slices)
# The artery's groove found on the atlas's bone alone (atlas_groove; where no artery is drawn):
GROOVE_GRID_MM = 0.5          # the atlas's upper surface is read on a grid this fine (in its own frame), each column
                              # 1.5 mm wide, as the artery's rule reads the arch
GROOVE_WALL_MM = 2 * C1_ROOT_RADIUS   # the groove: where the lateral mass stands at least a C1 root's thickness
                              # above the floor behind it,
GROOVE_LEVEL = (1.0, 2.0)     # the floor: where the surface behind the lateral mass's top falls less than the first
                              # over the second (mm) going back, that far below the top or more,
GROOVE_FOOT_MM = 1.0          # and the foot of the lateral mass's posterior wall: where the surface, coming down from
                              # the top, first reaches within this of the floor's lowest level
GROOVE_SMOOTH_MM = 2.0        # the root's line along the groove is averaged over this length
# what validate() holds the C1 root to: in the groove (its surface no further than this from the arch),
C1_ON_ARCH_MAX_MM = 1.5
C1_UNDER_MAX_MM = VA_RADIUS   # under the artery (its centre line no further sideways from the artery's than this),
C1_BEHIND_MAX_MM = 0.5        # no part further than this behind the arch's posterior edge,
C1_END_MAX_MM = 1.5           # and its end this near the groove's lateral end as the rule finds it


def atlas_groove_point(rel: np.ndarray, sg: int) -> np.ndarray | None:
    """The groove point of the vertebral artery on the atlas's posterior arch, one side (`sg`: -1 left, 1 right): the
    lowest point of the arch's top surface 10-20 mm from the midline, behind the canal. `rel`: the atlas's bone in its
    own frame (mm from its centre)."""
    best = None
    for u in np.arange(10, 20.01, 1.0):
        col = rel[(np.abs(rel[:, 0] - sg * u) < 0.75) & (rel[:, 1] < -12)]
        if len(col):
            top = col[np.argmax(col[:, 2])]
            if best is None or top[2] < best[2]:
                best = top
    return best


def atlas_groove(q1: np.ndarray, sg: int, u0: float) -> dict | None:
    """The vertebral artery's groove on the atlas, found on the bone alone, one side (`q1`: the atlas's bone in its own
    frame, mm from its centre; `u0`: the groove point's distance from the midline, atlas_groove_point). Used where no
    artery is drawn (the junction's CT); in the cervical region the groove's ends are read off the schematic artery.

    The groove is the hollow on the arch's upper surface behind the lateral mass (Jhawar 2016: the artery and the C1
    nerve "lie in a groove on the upper surface" of the arch's lateral part). Every GROOVE_GRID_MM from the midline the
    top of the atlas's bone behind its centre is read from front to back. Its highest point there is the lateral mass's
    top. The floor is the surface behind that top where it runs level (GROOVE_LEVEL) at least GROOVE_WALL_MM below it;
    the foot of the lateral mass's posterior wall is where the surface, coming down from the top, first reaches within
    GROOVE_FOOT_MM of the floor's lowest level. Where there is no such floor (towards the midline the arch itself is
    the highest bone and falls away to its posterior edge; beyond the lateral mass the transverse process is flat)
    there is no groove. The groove is the unbroken run of distances with a floor that holds the groove point: its
    medial end where the hollow ends towards the midline, its lateral end where the lateral mass ends and the arch
    meets the transverse process. The root's line lies on the arch's top midway between the wall's foot and the arch's
    posterior edge (the hindmost bone at that distance), averaged over GROOVE_SMOOTH_MM: the middle of the groove's
    floor, where the cervical region's root lies below its artery (on that CT the two lines agree to about 1 mm).

    Returns the distances from the midline (`u`), the wall's foot (`foot`: v), the arch's posterior edge (`rear`: v),
    the floor's lowest level (`floor`: w), how far the lateral mass stands above it (`wall`), the line (`line`:
    points in the atlas's frame, on the bone's top, from the medial end to the lateral end) and `top`, the height of
    the bone's top at a distance from the midline and a v (nan where there is no bone); None where the groove point
    has no floor."""
    back = q1[(q1[:, 1] < 0) & (sg * q1[:, 0] > 0)]
    su = sg * back[:, 0]
    us = np.arange(0.0, su.max() + GROOVE_GRID_MM, GROOVE_GRID_MM)
    v0 = float(np.floor(back[:, 1].min())) - 1.0
    vs = np.arange(v0, GROOVE_GRID_MM / 2, GROOVE_GRID_MM)
    H = np.full((len(us), len(vs)), -np.inf)
    iu = np.clip(np.rint(su / GROOVE_GRID_MM).astype(int), 0, len(us) - 1)
    jv = np.clip(np.rint((back[:, 1] - v0) / GROOVE_GRID_MM).astype(int), 0, len(vs) - 1)
    np.maximum.at(H, (iu, jv), back[:, 2])
    H = ndimage.maximum_filter(H, size=3, mode="constant", cval=-np.inf)     # (each column 1.5 mm wide)
    n = int(round(GROOVE_LEVEL[1] / GROOVE_GRID_MM))
    foot, floor, top, rear = (np.full(len(us), np.nan) for _ in range(4))
    for i, row in enumerate(H):
        fin = np.isfinite(row)
        if not fin.any():
            continue
        js = int(np.argmax(row))
        level = [j for j in range(n, js + 1) if fin[j] and fin[j - n] and row[js] - row[j] >= GROOVE_WALL_MM
                 and row[j] - row[j - n] < GROOVE_LEVEL[0]]
        if not level:
            continue
        floor[i], top[i] = min(row[j] for j in level), row[js]
        foot[i] = vs[next(j for j in range(js, -1, -1) if row[j] <= floor[i] + GROOVE_FOOT_MM)]
        rear[i] = vs[int(np.argmax(fin))]
    i0 = int(np.clip(round(u0 / GROOVE_GRID_MM), 0, len(us) - 1))
    if not np.isfinite(foot[i0]):
        return None
    a = b = i0
    while a > 0 and np.isfinite(foot[a - 1]):
        a -= 1
    while b < len(us) - 1 and np.isfinite(foot[b + 1]):
        b += 1
    k = int(round(GROOVE_SMOOTH_MM / GROOVE_GRID_MM)) + 1
    v = ndimage.uniform_filter1d(0.5 * (foot[a:b + 1] + rear[a:b + 1]), k, mode="nearest")
    w = np.array([np.interp(v[i - a], vs[np.isfinite(H[i])], H[i][np.isfinite(H[i])]) for i in range(a, b + 1)])
    w = ndimage.uniform_filter1d(w, k, mode="nearest")
    def top_at(u: float, v_: float) -> float:
        i, j = int(round(u / GROOVE_GRID_MM)), int(round((v_ - v0) / GROOVE_GRID_MM))
        return float(H[i, j]) if 0 <= i < len(us) and 0 <= j < len(vs) and np.isfinite(H[i, j]) else float("nan")
    return {"u": us[a:b + 1], "foot": foot[a:b + 1], "rear": rear[a:b + 1], "floor": floor[a:b + 1], "wall": top[a:b + 1] - floor[a:b + 1],
            "line": np.stack([sg * us[a:b + 1], v, w], 1), "top": top_at}


class UpperScene:
    """What the C1 and C2 roots are drawn from, on one CT (upper_roots): the model's origin `o` (RAS mm of the CT);
    a grid (`a2`: its affine) with the bone labelled from the CT on it (`lab`: VerSe's labels, C1 = 1, C2 = 2); the
    bone as drawn (`bone`), and that with the schematic artery's tubes (`both`: what the roots are led round and
    pushed clear of; the bone alone where no artery is drawn); the dural sac's voxel centres (`sac_pts`); the centres
    of C1, C2 and C3 (`c1`, `c2`, `c3`); the artery's course per side (`course`, from vertebral_artery()) and its
    centre line sampled finely (`fine`), or None where no artery is drawn; and, where the CT holds them, the atlas
    alone as drawn (`atlas`) and the occipital bone's voxel centres (`occiput`)."""

    def __init__(self, o, a2, lab, bone, sac_pts, c1, c2, c3, both=None, course=None, fine=None, atlas=None, occiput=None):
        self.o, self.a2, self.lab, self.bone, self.sac_pts = o, a2, lab, bone, sac_pts
        self.c1, self.c2, self.c3 = c1, c2, c3
        self.both = bone if both is None else both
        self.course, self.fine, self.atlas, self.occiput = course, fine, atlas, occiput


def upper_roots(sc: UpperScene, what: str = "") -> dict:
    """The C1 and C2 roots, schematic, each by its own rule (they have no intervertebral foramen), kept out of the
    drawn bone and, where one is drawn, off the schematic vertebral artery (`sc`: the CT's scene, UpperScene). One
    implementation for the cervical region (upper_cervical_roots) and the craniocervical junction (spine_ccj.py).

    C2: from the sac's lateral wall between the atlas's posterior arch and the axis's lamina (Janjua 2017, Vigo 2020)
    to its ganglion behind the lateral atlantoaxial joint (Li C 2025, Goel 2015), the ganglion at its measured size
    with its inner end C2_DRG_GAP_MM from the sac (Li C 2025), at the nearest place behind the joint's posterior margin
    where it has room; then its dorsal ramus from the ganglion's outer end, leaving it outwards along the ganglion,
    back and down over the axis in one sweep (a quadratic curve: C2_RAMUS_REACH_MM) to where the greater occipital
    nerve turns round the inferior oblique (Lian 2024). The ventral ramus is not drawn.
    C1: sideways along the top of the atlas's posterior arch in the artery's groove (Janjua 2017, Lake 2018, Jhawar
    2016). With an artery drawn: between the arch below and the artery above, straight below the artery's centre line
    (in the atlas's frame), on the arch, from the groove's medial end (the last place medially where the arch lies
    below the artery, which rises from there to the dura) to its lateral end (the last place laterally where the
    artery stands free over the arch, before it turns forwards round the lateral mass). Without one: on the arch
    midway between the foot of the lateral mass's posterior wall and the arch's posterior edge, from the medial to
    the lateral end of the groove as the bone shows it (atlas_groove), and from the groove's medial end straight on
    towards the midline along the arch's top for as long as the arch lies below it and the root has not reached the
    sac (as the first rule's medial end is found). Either way it leaves the sac at the wall nearest the place it
    comes onto the arch. No ganglion (present in about a tenth: Lake 2018), no rami, C1_ROOT_RADIUS thick.
    Left and right are measured separately: the atlas is turned a little on the axis in the cervical CT.

    Returns the meshes in model coordinates (`C1`, `C2`: per side), what was measured of each as drawn (`measured`),
    and against the drawn bone: what intrusion the pushes left (`intrusion`), how deep the deepest vertex lies
    (`depth`) and each ganglion's scale (`scale`), keyed like "C2L"."""
    from scipy.spatial import cKDTree
    o, a2, lab, bone, both, fine, course = sc.o, sc.a2, sc.lab, sc.bone, sc.both, sc.fine, sc.course
    c1, c2, c3 = sc.c1, sc.c2, sc.c3
    art = course is not None
    sac_pts = sc.sac_pts

    def off_artery(pts: np.ndarray, sd: str) -> float:
        """The least distance (mm) from these points (RAS) to the schematic artery's surface on that side."""
        d, i = fine[sd][0].query(pts)
        return round(float((d - fine[sd][1][i]).min()), 2)
    sac_tree = cKDTree(sac_pts)
    # the sac's segmentation ends on an axial slice: the last one that still holds half of what the slices below hold
    per = np.unique(np.round(sac_pts[:, 2], 3), return_counts=True)
    sac_top = float(per[0][per[1] >= 0.5 * np.median(per[1])].max())
    P1 = nib.affines.apply_affine(a2, np.argwhere(lab == LABEL_OF["C1"]))
    P2 = nib.affines.apply_affine(a2, np.argwhere(lab == LABEL_OF["C2"]))
    # frames as vertebral_artery() takes them: the atlas's along the line from the axis's centre to its own, the axis's
    # along the line from C3's centre to the atlas's
    F1, F2 = G.frame(c1 + (c1 - c2), c2), G.frame(c1, c3)
    can2 = None
    for dw in (0.0, 3.0, -3.0, 6.0):
        can2 = G.canal(G.Grid(lab, a2), LABEL_OF["C2"], c2 + dw * F2[2], F2)
        if can2:
            break
    if not can2:
        raise SystemExit(f"C2 root{what}: the canal at C2 was not found")
    r1, r2 = (P1 - c2) @ F2.T, (P2 - c2) @ F2.T       # the atlas's and the axis's bone in the axis's frame
    q1 = (P1 - c1) @ F1.T                              # the atlas's bone in its own frame
    arch = q1[q1[:, 1] < ARCH_BEHIND]                  # its posterior arch
    in_joint = cKDTree(P2).query(P1, distance_upper_bound=JOINT_NEAR_MM)[0] < JOINT_NEAR_MM
    axial = np.array([0.0, 0.0, 1.0])
    occ_tree = cKDTree(sc.occiput) if sc.occiput is not None else None
    on_atlas = bone if sc.atlas is None else sc.atlas

    def led(path: list[np.ndarray], clearance: float) -> tuple[np.ndarray, float]:
        """A path splined, led round the bone and the artery and pushed clear of both; its start stays in the sac."""
        Q, _ = both.thread(G.resample(G.catmull(path, 8), PATH_STEP_MM), clearance)
        return both.clear(Q, clearance, fixed=1)

    def sac_band(at: np.ndarray, up: np.ndarray, what: str) -> np.ndarray:
        """The sac's voxels in a thin band level with a point, which must hold whole slices of its segmentation."""
        w = (sac_pts - at) @ up
        here, below = np.abs(w) < SAC_BAND_MM, int((np.abs(w + 6.0) < SAC_BAND_MM).sum())
        if here.sum() < 0.5 * below or here.sum() < 100:
            raise SystemExit(f"{what}: the sac's segmentation thins out at this height ({int(here.sum())} voxels, {below} 6 mm lower)")
        return sac_pts[here]

    def leaves_sac(towards: np.ndarray, up: np.ndarray, what: str) -> tuple[np.ndarray, np.ndarray]:
        """Where a root leaves the sac for a point outside it: the sac's wall nearest that point, level with it, and
        the root's start ROOT_IN_MM inside the wall (towards the sac's middle at that height)."""
        band = sac_band(towards, up, what)
        wall = band[np.argmin(np.linalg.norm(band - towards, axis=1))]
        if np.linalg.norm(wall - towards) < 0.5:
            raise SystemExit(f"{what}: the place the root leaves the sac for lies inside the sac")
        inwards = band.mean(0) - wall
        return wall, wall + ROOT_IN_MM * inwards / np.linalg.norm(inwards)

    def length(Q: np.ndarray) -> float:
        return round(float(np.linalg.norm(np.diff(Q, axis=0), axis=1).sum()), 1)
    parts = {"C1": {}, "C2": {}}
    drg, measured = {}, {"C1": {}, "C2": {}}
    depth, intrusion, scale = {}, {}, {}
    for sd, sg in (("L", -1), ("R", 1)):
        if art:
            cv, rad, groove = course[sd]["curve"], course[sd]["radius"], course[sd]["groove"]
        else:          # the groove point as the artery's rule finds it, on the atlas's bone as labelled here
            gp = atlas_groove_point(q1, sg)
            if gp is None:
                raise SystemExit(f"C1 root {sd}{what}: the groove on the posterior arch of C1 was not found")
            groove = c1 + gp @ F1
        # ------------------------------------------------ C2
        clearance = ROOT_RADIUS + ROOT_CLEAR_MM
        # the lateral atlantoaxial joint and its posterior margin (the mean of its hindmost tenth)
        J = r1[in_joint & (sg * (r1[:, 0] - can2["u"]) > JOINT_MEDIAL_MM)]
        if len(J) < 100:
            raise SystemExit(f"C2 root {sd}{what}: the lateral atlantoaxial joint was not found ({len(J)} voxels)")
        jp = J[J[:, 1] <= np.percentile(J[:, 1], 10)].mean(0)
        # the ganglion's seat: its centre half its length beyond C2_DRG_GAP_MM lateral of the sac's wall, at the
        # nearest place behind the joint's margin where the ganglion has room (else the roomiest)
        band = sac_band(c2 + jp[2] * F2[2], F2[2], f"C2 root {sd}{what}")
        from_sac = C2_DRG_GAP_MM + C2_DRG_RADII[2]
        u_seat = sg * float((sg * ((band - c2) @ F2[0])).max()) + sg * from_sac
        V, W = np.meshgrid(np.arange(jp[1] - C2_SEAT_BEHIND_MM, jp[1] + 0.01, 0.5),
                           np.arange(jp[2] - C2_SEAT_DOWN_MM, jp[2] + C2_SEAT_UP_MM + 0.01, 0.5), indexing="ij")
        cand = c2 + u_seat * F2[0] + V.reshape(-1, 1) * F2[1] + W.reshape(-1, 1) * F2[2]
        room = bone.dist(cand)
        order = np.argsort(np.hypot(V.ravel() - jp[1], W.ravel() - jp[2]), kind="stable")
        fits = room[order] >= C2_DRG_RADII[0] + ROOT_CLEAR_MM
        seat = cand[order[int(np.argmax(fits))] if fits.any() else int(np.argmax(room))]
        wall, p0 = leaves_sac(seat, F2[2], f"C2 root {sd}{what}")
        # O, the greater occipital nerve's turn (Lian 2024), on the axis's dorsal surface: sideways from the canal's
        # edge, down from the top of the atlas's arch at the artery's groove; where no bone of the axis lies there,
        # the nearest point of its dorsal surface
        u_o = (can2["uMin"] if sg < 0 else can2["uMax"]) + sg * C2_GON_FROM_CANAL_MM
        w_o = float((groove - c2) @ F2[2]) - C2_GON_BELOW_ARCH_MM
        on = np.hypot(r2[:, 0] - u_o, r2[:, 2] - w_o)       # (the nerve lies on the surface: the hindmost bone within
        moved = max(float(on.min()) - ROOT_RADIUS, 0.0)     # a root's radius of that place, sideways and in height)
        O = c2 + np.array([u_o, r2[on <= ROOT_RADIUS + moved + 1e-6][:, 1].min(), w_o]) @ F2
        out, end = sg * F2[0], O - clearance * F2[1]        # (outwards in the axis's frame; O moved back by the clearance)
        # the ganglion, placed as before 7 December 2026 (so its place, axis and size do not move): on the line from the
        # sac through its seat, on outwards C2_GANGLION_LINE_MM, to O, led round the bone as the root is
        line, _ = led([p0, seat, seat + C2_GANGLION_LINE_MM * out, end], clearance)
        drg[sd], scale[f"C2{sd}"] = place_ganglion(bone, o, line, seat, F2[2], C2_DRG_RADII)
        gc = drg[sd][0].mean(0) + o
        # the ganglion's two ends on its long axis (the direction its vertices spread most along): the inner one
        # towards the sac, the outer one towards the artery
        along = np.linalg.svd(drg[sd][0] + o - gc, full_matrices=False)[2][0]
        along *= sg * np.sign(along @ F2[0]) * scale[f"C2{sd}"] * C2_DRG_RADII[2]
        inner, outer = gc - along, gc + along
        # the root: from the sac through the ganglion's seat to its outer end E, outwards (the ganglion lies along that
        # line: its own axis, from the line it was placed on, is within about 8 degrees of it); then the dorsal ramus,
        # leaving E outwards, to O in one quadratic curve whose control point lies on that line C2_RAMUS_REACH_MM beyond
        # E, or as far out as O lies if that is further (so the curve does not run out past O and back)
        E = seat + C2_DRG_RADII[2] * out
        ctrl = E + max(float((end - E) @ out), C2_RAMUS_REACH_MM) * out
        ts = np.linspace(0.0, 1.0, C2_RAMUS_POINTS)[:, None]
        ramus = (1 - ts) ** 2 * E + 2 * (1 - ts) * ts * ctrl + ts ** 2 * end
        curve, left = led([p0, seat] + list(ramus), clearance)
        parts["C2"][sd] = G.tube(curve - o, ROOT_RADIUS)
        intrusion[f"C2{sd}"] = round(left, 2)
        depth[f"C2{sd}"] = {"root": bone.deepest(parts["C2"][sd][0] + o), "ganglion": bone.deepest(drg[sd][0] + o)}
        measured["C2"][sd] = {
            "leavesSac": (wall - o).round(2).tolist(), "ganglionCentre": (gc - o).round(2).tolist(),
            "jointMargin": (c2 + jp @ F2 - o).round(2).tolist(),
            # the ganglion as drawn: its length and width; its inner end from the sac (the nearest voxel of its
            # segmentation) and its outer end from the schematic artery's surface, as Li C 2025 measured them; its
            # centre sideways from the sac's wall and behind the joint's posterior margin
            "ganglionSizeMm": [round(2 * scale[f"C2{sd}"] * C2_DRG_RADII[2], 2), round(2 * scale[f"C2{sd}"] * C2_DRG_RADII[0], 2)],
            "ganglionScale": scale[f"C2{sd}"],
            "innerEndToSacMm": round(float(sac_tree.query(inner)[0]), 1),
            **({"outerEndToArteryMm": off_artery(outer[None], sd)} if art else {}),
            "ganglionLateralOfSacMm": round(float(sg * ((gc - c2) @ F2[0] - u_seat)) + from_sac, 1),
            "ganglionBehindJointMm": round(float(jp[1] - (gc - c2) @ F2[1]), 1),
            # the ganglion's surface and the root's to the schematic artery's surface; the root's to the bone
            **({"ganglionToArteryMm": off_artery(drg[sd][0] + o, sd), "rootToArteryMm": off_artery(parts["C2"][sd][0] + o, sd)} if art else {}),
            "rootToBoneMm": round(float(bone.dist(curve[3:]).min()) - ROOT_RADIUS, 2),
            "gonTurn": (O - o).round(2).tolist(), "gonTurnOffBoneMm": round(moved, 1),
            # (the dorsal ramus from the ganglion's outer end as drawn on)
            "dorsalRamusMm": length(curve[int(np.argmin(np.linalg.norm(curve - outer, axis=1))):]),
            "lengthMm": length(curve)}
        # ------------------------------------------------ C1
        clearance = C1_ROOT_RADIUS + ROOT_CLEAR_MM
        if art:
            need = 2 * C1_ROOT_RADIUS + ROOT_CLEAR_MM + VA_KEEP_OFF_MM     # the gap a root lies in beneath the artery
            A = (cv - c1) @ F1.T
            gap = bone.dist(cv) - rad
            # straight below each of the artery's points (in the atlas's frame): the top of the posterior arch, if any
            below = np.full(len(cv), np.nan)
            for k in range(len(cv)):
                col = arch[(np.abs(arch[:, 0] - A[k, 0]) < 0.75) & (np.abs(arch[:, 1] - A[k, 1]) < 0.75) & (arch[:, 2] < A[k, 2])]
                if len(col):
                    below[k] = col[:, 2].max()
            under = c1 + np.stack([A[:, 0], A[:, 1], below + clearance], 1) @ F1       # the root's place below each
            k0 = int(np.argmin(np.linalg.norm(cv - course[sd]["pin"], axis=1)))        # the artery over the groove point
            if not np.isfinite(below[k0]) or gap[k0] < need:
                raise SystemExit(f"C1 root {sd}: no room beneath the artery over its groove (gap {gap[k0]:.2f} mm, {need:g} needed)")
            # the groove's lateral end: the last place, going out, where the artery stands free over the arch (beyond it
            # the artery turns forwards round the lateral mass and lies against it); its medial end: the last place,
            # going in, where the arch lies below the artery and the root has not reached the sac
            k_lat = k0
            while k_lat > 0 and np.isfinite(below[k_lat - 1]) and gap[k_lat - 1] >= need:
                k_lat -= 1
            k_med = k0
            while k_med < len(cv) - 1 and np.isfinite(below[k_med + 1]) and sac_tree.query(under[k_med + 1])[0] > clearance:
                k_med += 1
            if gap[k_lat:k_med + 1].min() < need:
                raise SystemExit(f"C1 root {sd}: the artery leaves the root {gap[k_lat:k_med + 1].min():.2f} mm of room along its groove ({need:g} needed)")
            line = under[k_med:k_lat - 1 if k_lat else None:-1]            # from the medial end out to the lateral end
            med, lat = under[k_med], under[k_lat]
            ends = (round(abs(float(A[k_med, 0])), 1), round(abs(float(A[k_lat, 0])), 1))
        else:
            # no artery is drawn: the groove as the bone shows it, and the root on the arch midway between the foot of
            # the lateral mass's posterior wall and the arch's posterior edge, from the groove's medial to its lateral end
            gr = atlas_groove(q1, sg, abs(float(gp[0])))
            if gr is None:
                raise SystemExit(f"C1 root {sd}{what}: the artery's groove was not found on the atlas's bone")
            on = c1 + (gr["line"] + np.array([0.0, 0.0, clearance])) @ F1
            # from the groove's medial end straight on towards the midline (in the atlas's frame), on the arch's top:
            # as far as the arch lies below and the root has not reached the sac (as the artery's rule finds its
            # medial end), so that the root comes off the sac sideways onto the arch
            inner, u_in = [], float(gr["u"][0])
            while u_in - GROOVE_GRID_MM > 0:
                w_in = gr["top"](u_in - GROOVE_GRID_MM, float(gr["line"][0, 1]))
                p_in = c1 + np.array([sg * (u_in - GROOVE_GRID_MM), gr["line"][0, 1], w_in + clearance]) @ F1
                if not np.isfinite(w_in) or sac_tree.query(p_in)[0] <= clearance:
                    break
                inner.append(p_in)
                u_in -= GROOVE_GRID_MM
            line = G.resample(np.vstack(inner[::-1] + [on]), PATH_STEP_MM)
            med, lat = line[0], line[-1]
            ends = (round(u_in, 1), round(float(gr["u"][-1]), 1))
        wall, start = leaves_sac(med, axial, f"C1 root {sd}{what}")
        knots = [line[i] for i in range(0, len(line) - 1, 3)] + [line[-1]]
        curve, left = led([start] + knots, clearance)
        parts["C1"][sd] = G.tube(curve - o, C1_ROOT_RADIUS)
        intrusion[f"C1{sd}"] = round(left, 2)
        depth[f"C1{sd}"] = {"root": bone.deepest(parts["C1"][sd][0] + o)}
        # as drawn, outside the sac (from the point nearest the groove's medial end on): how far its surface stands
        # off the arch at the most, how far its centre line lies sideways from the artery's, and how far any of it
        # lies behind the arch's posterior edge
        out = curve[int(np.argmin(np.linalg.norm(curve - med, axis=1))):]
        B_ = (out - c1) @ F1.T                                   # (in the atlas's frame)
        if art:
            Af = (fine[sd][2] - c1) @ F1.T                         # the artery's centre line, finely, in the atlas's frame
            flat = np.linalg.norm(B_[:, None, :2] - Af[None, :, :2], axis=2)
            flat[Af[None, :, 2] <= B_[:, None, 2]] = np.inf          # (only where it runs higher than the root)
            over_k = np.argmin(flat, axis=1)                          # for each of the root's points: the artery above it
        # (the arch's posterior edge: of the arch as the artery's rule reads it; without an artery, of the atlas's
        # bone behind its centre, since the groove is not read off ARCH_BEHIND there)
        rear = arch if art else q1[q1[:, 1] < 0]
        edge = np.array([rear[np.abs(rear[:, 0] - u) < 0.75][:, 1].min() if (np.abs(rear[:, 0] - u) < 0.75).any() else np.nan for u in B_[:, 0]])
        measured["C1"][sd] = {
            "leavesSac": (wall - o).round(2).tolist(), "medialEnd": (med - o).round(2).tolist(),
            "lateralEnd": (lat - o).round(2).tolist(),
            # the groove's two ends from the midline (the atlas's frame); the groove point of the artery's rule
            "medialEndFromMidlineMm": ends[0], "lateralEndFromMidlineMm": ends[1],
            "groovePointFromMidlineMm": round(abs(float((groove - c1) @ F1[0])), 1),
            "inGrooveMm": length(out), "lengthMm": length(curve),
            # the take-off: from the sac's wall to the groove's medial end; how far below the end of the sac's
            # segmentation; and to the artery's surface (which rises from the groove's medial end to the dura)
            "sacToGrooveMm": round(float(np.linalg.norm(wall - med)), 1),
            "belowSacEndMm": round(sac_top - float(wall[2]), 1),
            **({"sacWallToArteryMm": off_artery(wall[None], sd),
                # the gap between the artery's surface and the bone along the groove (the least), and what the root needs
                "roomUnderArteryMm": round(float(gap[k_lat:k_med + 1].min()), 2), "roomNeededMm": need,
                "rootToArteryMm": off_artery(parts["C1"][sd][0] + o, sd)} if art else {}),
            "rootToBoneMm": round(float(bone.dist(out).min()) - C1_ROOT_RADIUS, 2),
            "offArchMm": round(float(on_atlas.dist(out).max()) - C1_ROOT_RADIUS, 2),
            **({"besideArteryMm": round(float(flat[np.arange(len(out)), over_k].max()), 2),
                "arteryAboveMm": round(float((Af[over_k, 2] - B_[:, 2]).min()), 2)} if art else {}),
            "behindArchMm": round(float(np.nanmax(np.r_[edge - B_[:, 1], -99.0])), 2),
            "endToGrooveEndMm": round(float(np.linalg.norm(curve[-1] - lat)), 2),
            # without an artery: the groove's two ends as the bone shows them (from the midline; the root comes onto the
            # arch further in, at medialEnd), and how far the lateral mass stands above its floor along it (the least
            # and the most)
            **({} if art else {"grooveFromMidlineMm": [round(float(gr["u"][0]), 1), round(float(gr["u"][-1]), 1)],
                               "grooveWallMm": [round(float(gr["wall"].min()), 1), round(float(gr["wall"].max()), 1)]}),
            # where the occipital bone is in the CT: from the root's surface to it at the least, and at the take-off
            # the sac's wall to the occiput above and to the atlas below (the bone as labelled: voxel centres)
            **({} if occ_tree is None else {
                "rootToOcciputMm": round(float(occ_tree.query(curve)[0].min()) - C1_ROOT_RADIUS, 1),
                "exitToOcciputMm": round(float(occ_tree.query(wall)[0]), 1),
                "exitToAtlasMm": round(float(cKDTree(P1).query(wall)[0]), 1)})}
    whole = {sd: merge([parts["C2"][sd], drg[sd]]) for sd in parts["C2"]}
    return {"C1": parts["C1"], "C2": whole, "measured": measured, "intrusion": intrusion, "depth": depth, "scale": scale}


def upper_cervical_roots(report: dict, course: dict) -> list[dict]:
    """The cervical region's C1 and C2 roots (upper_roots), kept out of the drawn bone and off the schematic vertebral
    artery (`course`: its centre line and radius, the groove point and the point over it that the artery passes, per
    side, from vertebral_artery()): the C1 root lies beneath the artery in its groove."""
    from scipy.spatial import cKDTree
    img = nib.load(MASK)
    aff = img.affine
    o = origin()
    C = centroids()
    c1, c2, c3 = C[LABEL_OF["C1"]], C[LABEL_OF["C2"]], C[LABEL_OF["C3"]]
    inv = np.linalg.inv(aff)
    corners = np.array([[x, y, z] for x in (-50, 50) for y in (-60, 45) for z in (-50, 60)], float)
    span = nib.affines.apply_affine(inv, c1 + corners)
    lo = np.maximum(np.floor(span.min(0)).astype(int), 0)
    hi = np.minimum(np.ceil(span.max(0)).astype(int) + 1, img.shape)
    cr = tuple(slice(int(a), int(b)) for a, b in zip(lo, hi))
    vm, a2 = load_mask(cr)
    ct = read_block(CT, cr, np.float32)
    vox = np.abs(np.diag(a2)[:3])
    # the bone labelled from the CT, as the cervical foramina are measured on (segment_geometry, ct_labels)
    bright = ndimage.gaussian_filter(ct, SIGMA_VOX) > BONE_HU
    dist, ind = ndimage.distance_transform_edt(vm == 0, sampling=vox, return_indices=True)
    lab = np.where(bright & (dist <= MASK_REACH_MM), vm[tuple(ind)], 0).astype(vm.dtype)
    del bright, dist, ind
    solid = drawn_solid(ct, vm, float(vox.mean()), aff=a2)
    del ct, vm
    bone = DrawnBone(solid, a2)
    # the schematic artery's tubes on the same grid: the roots are led round and pushed off the bone and the artery
    # together (one solid, so a push away from the one cannot end in the other)
    P = nib.affines.apply_affine(a2, np.indices(solid.shape).reshape(3, -1).T)
    tube = np.zeros(len(P), bool)
    fine = {}
    for sd, cs in course.items():
        seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(cs["curve"], axis=0), axis=1))])
        t = np.arange(0, seg[-1], 0.25)
        cf = np.stack([np.interp(t, seg, cs["curve"][:, k]) for k in range(3)], 1)
        rf = np.interp(t, seg, cs["radius"])
        fine[sd] = (cKDTree(cf), rf, cf)
        d, i = fine[sd][0].query(P, distance_upper_bound=VA_RADIUS + 1.0)
        ok = np.isfinite(d)
        tube[ok] |= d[ok] < rf[i[ok]]
    both = DrawnBone(solid | tube.reshape(solid.shape), a2)
    del P, tube, solid
    sac, _ = ts_mask("total", "spinal_cord", cr)
    sac_pts = nib.affines.apply_affine(a2, np.argwhere(sac))
    del sac
    res = upper_roots(UpperScene(o, a2, lab, bone, sac_pts, c1, c2, c3, both=both, course=course, fine=fine))
    parts, whole, measured = res["C1"], res["C2"], res["measured"]
    intrusion, depth, scale = res["intrusion"], res["depth"], res["scale"]
    write_glb(BUILD / "sp_root_c1.glb", mesh_nodes(parts), {"id": "sp_root_c1"})
    write_glb(BUILD / "sp_root_c2.glb", mesh_nodes(whole), {"id": "sp_root_c2"})
    report.setdefault("rootIntrusionMm", {}).update(intrusion)
    report.setdefault("rootInBoneMm", {}).update(depth)
    report.setdefault("ganglionScale", {}).update(scale)
    report["upperCervicalRoots"] = measured
    print(f"upper cervical roots: left in the bone or the artery (mm) {intrusion}; deepest vertex in the drawn bone (mm) {depth}")
    for lv in ("C1", "C2"):
        for sd in ("L", "R"):
            print(f"  {lv} {sd}: {measured[lv][sd]}")
    m1 = measured["C1"]
    lift = course["L"]["liftMm"]
    base = {"token": "spRoot", "layer": "tracts", "category": "root", "region": "cervical", "schematic": True, "estimated": []}
    return [
        {**base, "id": "sp_root_c1", "name": "C1 nerve root", "level": "C1", "centroid": side_centroids(parts),
         "source": "Schematic: leaves the wall of the dural sac nearest the medial end of the vertebral artery's groove on the "
                   "posterior arch of the atlas and runs sideways in the groove, on the arch and straight below the schematic "
                   f"artery, to the groove's lateral end beside the lateral mass ({m1['L']['medialEndFromMidlineMm']:g} to "
                   f"{m1['L']['lateralEndFromMidlineMm']:g} mm from the midline on the left, {m1['R']['medialEndFromMidlineMm']:g} to "
                   f"{m1['R']['lateralEndFromMidlineMm']:g} mm on the right); the artery is drawn {lift:g} mm higher over the groove "
                   "to leave it room. No ganglion is drawn (one has been reported in less than a tenth of dissections: Lake "
                   "2018) and no rami. Kept out of the bone as it is drawn and off the schematic artery; drawn "
                   f"{2 * C1_ROOT_RADIUS:g} mm thick (not to scale)"},
        {**base, "id": "sp_root_c2", "name": "C2 nerve root", "level": "C2", "centroid": side_centroids(whole),
         "source": c2_root_source(scale, ". Kept out of the bone as it is drawn and off the schematic vertebral artery; "
                                  f"drawn {2 * ROOT_RADIUS:g} mm thick (not to scale). Its ventral ramus and the muscle are not drawn")},
    ]


def c2_root_source(scale: dict, end: str) -> str:
    """The C2 root's source line (the cervical region's and the junction's differ in how it ends: `end`)."""
    sc = {sd: scale[f"C2{sd}"] for sd in ("L", "R")}
    small = ("" if min(sc.values()) >= 1 else
             f", drawn smaller {'on both sides' if max(sc.values()) < 1 else 'on the left' if sc['L'] < 1 else 'on the right'} "
             f"to fit the space as drawn (to {round(100 * min(sc.values()))} % at the least)")
    return ("Schematic: leaves the lateral wall of the dural sac between the posterior arch of the atlas and the lamina of "
            "the axis; its dorsal root ganglion behind the lateral atlantoaxial joint, at its measured size "
            f"({C2_DRG_LENGTH_MM:g} mm long, {C2_DRG_WIDTH_MM:g} mm wide, drawn round in cross-section) with its inner end "
            f"{C2_DRG_GAP_MM:g} mm from the sac (Li C 2025){small}, where the space behind the joint has room for it; then its "
            "dorsal ramus back and down over the axis to where the greater occipital nerve turns round the inferior "
            f"oblique muscle (Lian 2024: {C2_GON_FROM_CANAL_MM:g} mm from the canal, {C2_GON_BELOW_ARCH_MM:g} mm below the upper "
            "edge of the atlas's arch)" + end)


PALETTE = json.loads((REPO / "src" / "data" / "palette.json").read_text())
CITES = json.loads((ROOT / "sources" / "citations.json").read_text())
DATASET = {
    "name": "VerSe whole-spine CT (sub-verse823) with TotalSegmentator segmentations",
    "licence": "CC BY-SA 4.0 (VerSe); segmentations made here with TotalSegmentator (Apache-2.0 models) from the same CT",
    "url": "https://osf.io/4skx2/",
    "cite": ["loffler2020", "liebl2021", "sekuboyina2021", "wasserthal2023"],
    "note": "One adult whole-body trauma CT from the VerSe 2020 dataset (0.72 x 0.72 x 0.7 mm), not an average and not in MNI "
            "space. Coordinates are millimetres from the centre of the L5 vertebral body. Vertebrae C1-L5: surfaces taken from the CT at "
            f"{BONE_HU} HU within reach of VerSe's hand-corrected masks, each kept out of its neighbours' masks. Sacrum, pelvis, discs and spinal canal contents: "
            "TotalSegmentator segmentations of the same CT.",
}


def colour(token: str) -> dict:
    return {"token": token, "light": PALETTE["light"][token], "dark": PALETTE["dark"][token]}


# references the spine section's cards cite (src/spine/content.ts), besides the datasets'
REF_KEYS = ("hwang2019", "merckaert2015", "hasegawa1996", "fardon2014",
            "osman2021", "luebbers2025", "downs2011", "lee2008", "isncsci2019", "rupp2021",
            "matsukawa2017", "zhao2021", "koeck2026", "jenkins2026", "gertzbein1990", "miyamoto2025", "wang2023",
            "moncadahabib2025", "nkwerem2024", "gkasdaris2016", "wangr2021", "verma2020", "avila2016", "lehman2003",
            "lehmankuklo2003", "mandelka2023", "kshettry2015", "komaitis2025", "scoscina2023", "jandial2012", "mozaffari2024",
            "epstein2023", "taterra2019", "moreno2021", "tanaka2000", "tudose2023", "hong2008", "bruneau2006", "vigo2020",
            "valenzuela2026", "tudose2026", "joaquim2018", "rathinavelu2021", "jiang2024", "joaquim2020", "singh2022",
            "kucherina2026", "jannelli2025", "hasan2025", "arumalla2021", "alicandri2020", "siribumrungwong2018",
            "kendirlioglu2026", "zhou2022", "aosurgeryref", "aosurgeryrefpedicle",
            "figa2025", "sung2018", "gonzalezvargas2026", "loganathan2023", "fidan2026", "kang2022", "zhang2020", "kong2022", "silverstein2015", "sugawara2015", "cheung2016",
            "chang2014", "dave2020", "immanuelrajan2026", "ma2025",
            "mitsunaga2012", "wang2018", "cho2026", "li2026",
            "eslami2026", "sobanski2023", "berry2019", "angileri2026",
            "bateman2025", "aduri2026", "ikuta2013", "ahn2022", "li2025", "yang2014", "botelho2013", "alves2020", "chanplakorn2014", "singh2011",
            "muthu2026", "soh2021", "arockiaraj2025", "yurtluk2025", "corazzelli2024", "hamid2023", "khan2026", "liu2017",
            "janjua2017", "lake2018", "goel2015", "lic2025", "singla2023", "lian2024", "jhawar2016")

# What a reference was checked against where that was not an open-access full text (the site audit's E-013): the note
# follows its citation on the Sources page, in the words the other sections use. Europe PMC's record on 16 November
# 2026: no open-access full text for these. Tudose 2026 is open at its publisher (CC BY 4.0) and was read there.
ABSTRACT_ONLY = "Checked against its abstract: the full text is not open access."
ACCESS_NOTES = {
    **{k: ABSTRACT_ONLY for k in ("merckaert2015", "hasegawa1996", "downs2011", "lee2008", "gertzbein1990", "lehman2003",
                                  "lehmankuklo2003", "kshettry2015", "tanaka2000", "hong2008", "bruneau2006")},
    # Europe PMC gives it a CC BY licence, but the publisher's page could not be read when this was checked
    "valenzuela2026": "Checked against its abstract.",
    # the record has no abstract; the values come from the worksheet (isncsci2019)
    "rupp2021": "Cited as the standard’s own publication: the values shown come from its worksheet. Free to read in PubMed Central.",
    # the publisher's page shows a bot check, which was not passed
    "fardon2014": "Checked against its abstract; its definitions are given as two open reviews quote them (Eslami 2026, Ahn 2022).",
}


def references() -> dict:
    return {k: {"citation": CITES[k]["citation"] + (f" {ACCESS_NOTES[k]}" if k in ACCESS_NOTES else ""), "url": CITES[k]["url"]}
            for k in REF_KEYS}


def manifest_entries(items: list[dict], junction: bool = False) -> list[dict]:
    """Manifest entries of segmented structures (and of the craniocervical junction's, from its own CT)."""
    cites = [CITES[c] for c in DATASET["cite"]]
    name = "VerSe cervical CT (sub-gl090) with TotalSegmentator segmentations" if junction else DATASET["name"]
    base = {"aliases": [], "bytes": 0, "dataset": "verse", "source": name, "licence": DATASET["licence"],
            "citation": [c["citation"] for c in cites], "citationUrls": [c["url"] for c in cites], "refIds": DATASET["cite"]}
    return [{**base, "id": t["id"], "name": t["name"], "type": "bone" if t["category"] == "bone" else "soft",
             "layer": t["layer"], "file": f"assets/spine/{t['id']}.glb", "colour": colour(t["token"]),
             "category": t["category"], **({"level": t["level"]} if "level" in t else {}),
             **({"region": t["region"]} if "region" in t else {}),
             **({"schematic": True} if t.get("schematic") else {}),
             "derivation": (t["source"] + (". " + t["derivation"] if t.get("derivation") else "." if t.get("schematic")
                                                   else ", surface of the segmentation.")
                            + (" " + t["after"] if t.get("after") else "")),
             "centroid": t["centroid"] if isinstance(t["centroid"], dict) else {"L": t["centroid"], "R": t["centroid"]}} for t in items]


def write_manifest(verts: list[dict], ts: list[dict], dsc: list[dict]) -> None:
    cites = [CITES[c] for c in DATASET["cite"]]
    base = {"aliases": [], "bytes": 0, "dataset": "verse", "source": DATASET["name"], "licence": DATASET["licence"],
            "citation": [c["citation"] for c in cites], "citationUrls": [c["url"] for c in cites], "refIds": DATASET["cite"]}
    structures = []
    for v in verts:
        cut = next((pr for pr in CALCIFIED_DISCS if v["name"] in pr.split("-")), None)
        cut_note = (f" Its {'lower' if cut.split('-')[0] == v['name'] else 'upper'} end plate is drawn at the edge of the calcified {cut} "
                    "disc, drawn by rule in the dense band that the mask counts as bone." if cut else "")
        structures.append({**base, "id": v["id"], "name": f"{v['name']} vertebra", "type": "bone", "file": f"assets/spine/{v['id']}.glb",
                           "colour": colour("spBone"), "category": "vertebra", "level": v["name"], "region": v["region"],
                           "derivation": f"CT surface at {BONE_HU} HU within {MASK_REACH_MM} mm of VerSe's hand-corrected mask for {v['name']}, kept out of "
                                         "its neighbours' masks (bone between two masks goes to the nearer one)." + cut_note,
                           "centroid": {"L": v["centroid"], "R": v["centroid"]}})
    structures += manifest_entries([t for t in ts + dsc if t.get("region") != "ccj"])
    structures += manifest_entries([t for t in ts + dsc if t.get("region") == "ccj"], junction=True)
    GEN.mkdir(parents=True, exist_ok=True)
    manifest = {
        "space": "RAS millimetres of one CT, origin at the centre of the L5 vertebral body (not MNI)",
        "references": references(),
        "generatedBy": "pipeline/spine_segment.py (TotalSegmentator) + pipeline/spine_build.py + pipeline/compress.mjs",
        "structures": structures,
        "dataset": {"name": DATASET["name"], "licence": DATASET["licence"], "url": DATASET["url"], "note": DATASET["note"],
                    "citation": [c["citation"] for c in cites], "citationUrls": [c["url"] for c in cites]},
    }
    (GEN / "spine-manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    print(f"spine: {len(structures)} structures")


PLACED_IN_MAX_MM = 0.5   # a root's tube or ganglion may reach this far into the drawn bone at most (they are placed
                         # 0.4 mm clear and 0.3 mm in at most: the rest is the grid's tolerance),
VA_IN_MAX_MM = 1.0       # and the vertebral artery this far (a foramen as drawn can be narrower than its thinnest tube)
CANAL_STEP_MAX = 1.3     # the canal's width between the pedicles changes by less than this factor between neighbours


def validate() -> int:
    m = json.loads((GEN / "spine-manifest.json").read_text())
    fails, n = [], 0

    def check(ok: bool, msg: str) -> None:
        nonlocal n
        n += 1
        if not ok:
            fails.append(msg)
    by = {s["id"]: s for s in m["structures"]}
    # vertebrae run cranio-caudally: each centroid below the one above it
    names = [f"C{i}" for i in range(1, 8)] + [f"T{i}" for i in range(1, 13)] + [f"L{i}" for i in range(1, 6)]
    for a, b in zip(names, names[1:]):
        check(by[level_id(a)]["centroid"]["R"][2] > by[level_id(b)]["centroid"]["R"][2], f"{a} not above {b}")
    # neighbouring vertebrae share no bone (bone_volume's `other`): nothing inside both surfaces, no vertex of one deep
    # in the other (L5 against the sacrum: the sacrum's surface is its mask's, smoothed, so a little more is its own
    # tolerance)
    nb = {r["pair"]: r for r in json.loads((GEN / "spine-levels.json").read_text()).get("neighbours", [])}
    for a, b in list(zip(names, names[1:])) + [("L5", "S1")]:
        r = nb.get(f"{a}-{b}")
        check(r is not None, f"{a}-{b}: no neighbour check")
        if r:
            check(r["sharedMl"] <= 0.01, f"{a}-{b}: {r['sharedMl']} ml of bone inside both")
            check(r["deepestMm"] <= (1.0 if b == "S1" else SHARED_DEPTH_MM) and r["verticesInside"] <= (5 if b == "S1" else 0),
                  f"{a}-{b}: {r['verticesInside']} vertices inside the neighbour, the deepest {r['deepestMm']} mm")
    # the structures placed by rule lie outside the bone as drawn (the audit's findings MC-05 and MC-08: six roots ran
    # 4 to 5 mm deep through a pedicle and the vertebral artery 3.6 mm deep through C2, while the build's own report
    # called them clear): every root's tube and ganglion, and the artery, measured on the same solid the vertebrae
    # are cut from
    levels_json = json.loads((GEN / "spine-levels.json").read_text())
    placed = levels_json.get("placed")
    check(placed is not None, "no record of the placed structures against the drawn bone")
    if placed:
        roots = [f"{r}{sd}" for r in [f"C{i}" for i in range(1, 9)] + [f"T{i}" for i in range(1, 13)] + [f"L{i}" for i in range(1, 6)] + ["S1"]
                 for sd in ("L", "R")]
        for r in roots:
            d = placed["rootInBoneMm"].get(r)
            check(d is not None, f"root {r}: not measured against the drawn bone")
            if d:
                check(d["root"] <= PLACED_IN_MAX_MM, f"root {r}: its tube {d['root']} mm inside the drawn bone")
            if r.startswith("C1"):     # no ganglion is drawn on the C1 root
                check(d is None or "ganglion" not in d, f"root {r}: a ganglion measured where none is drawn")
                check(r not in placed["ganglionScale"], f"root {r}: a ganglion scale where no ganglion is drawn")
                continue
            if d:
                check(d["ganglion"] <= PLACED_IN_MAX_MM, f"root {r}: its ganglion {d['ganglion']} mm inside the drawn bone")
            check(DRG_MIN_SCALE - 1e-6 <= placed["ganglionScale"].get(r, 0) <= 1, f"root {r}: ganglion scale {placed['ganglionScale'].get(r)}")
        # the C1 and C2 roots (upper_cervical_roots): also off the schematic artery. The C1 root lies in the artery's
        # groove: on the arch, beneath the artery (which is lifted over it and leaves it its room), ending at the
        # groove's lateral end, with nothing of it behind the arch. The C2 ganglion sits behind the joint, at its
        # measured size or smaller. Its two distances that Li C 2025 measured are set beside his ranges and reported,
        # not forced: the artery is schematic too
        def upper_checks(up: dict, where: str, artery: bool) -> None:
            """The C1 and C2 roots of one CT as drawn (upper_roots), each side; `artery`: a schematic artery is
            drawn beside them."""
            for sd in ("L", "R"):
                u1, u2 = up["C1"][sd], up["C2"][sd]
                if artery:
                    for lv, u in (("C1", u1), ("C2", u2)):
                        check(u["rootToArteryMm"] >= 0, f"{where}root {lv}{sd}: {-u['rootToArteryMm']} mm inside the schematic artery")
                    check(u1["roomUnderArteryMm"] >= u1["roomNeededMm"], f"{where}root C1{sd}: {u1['roomUnderArteryMm']} mm of room beneath the artery, {u1['roomNeededMm']} needed")
                check(u1["offArchMm"] <= C1_ON_ARCH_MAX_MM, f"{where}root C1{sd}: stands {u1['offArchMm']} mm off the arch (not in the groove)")
                if artery:
                    check(u1["besideArteryMm"] <= C1_UNDER_MAX_MM and u1["arteryAboveMm"] > 0,
                          f"{where}root C1{sd}: not beneath the artery ({u1['besideArteryMm']} mm to its side, the artery {u1['arteryAboveMm']} mm above)")
                check(u1["behindArchMm"] <= C1_BEHIND_MAX_MM, f"{where}root C1{sd}: {u1['behindArchMm']} mm behind the arch's posterior edge")
                check(u1["endToGrooveEndMm"] <= C1_END_MAX_MM, f"{where}root C1{sd}: ends {u1['endToGrooveEndMm']} mm from the groove's lateral end")
                check(u1["lateralEndFromMidlineMm"] > u1["medialEndFromMidlineMm"] + 5, f"{where}root C1{sd}: runs from {u1['medialEndFromMidlineMm']} to {u1['lateralEndFromMidlineMm']} mm from the midline (not sideways)")
                check(u1["belowSacEndMm"] >= 0, f"{where}root C1{sd}: leaves the sac {-u1['belowSacEndMm']} mm above the end of its segmentation")
                if artery:
                    check(u2["ganglionToArteryMm"] >= 0, f"{where}root C2{sd}: its ganglion {-u2['ganglionToArteryMm']} mm inside the schematic artery")
                else:
                    # the groove found on the bone alone (atlas_groove): it holds the groove point, and the lateral
                    # mass stands a root's thickness above its floor all along it; where the occipital bone is in the
                    # CT the root lies clear of it, and leaves the sac between it and the atlas
                    gm = u1["grooveFromMidlineMm"]
                    check(u1["medialEndFromMidlineMm"] <= gm[0] <= u1["groovePointFromMidlineMm"] <= gm[1] == u1["lateralEndFromMidlineMm"],
                          f"{where}root C1{sd}: the groove ({gm[0]} to {gm[1]} mm) does not hold its groove point ({u1['groovePointFromMidlineMm']} mm), or the root ({u1['medialEndFromMidlineMm']} to {u1['lateralEndFromMidlineMm']} mm) does not run through it")
                    check(u1["grooveWallMm"][0] >= GROOVE_WALL_MM, f"{where}root C1{sd}: the lateral mass stands {u1['grooveWallMm'][0]} mm above the groove's floor at the least")
                    if "rootToOcciputMm" in u1:
                        check(u1["rootToOcciputMm"] > 0 and u1["exitToOcciputMm"] > 0 and u1["exitToAtlasMm"] > 0,
                              f"{where}root C1{sd}: not clear of the occipital bone ({u1['rootToOcciputMm']} mm) or not between it and the atlas at the sac")
                check(u2["ganglionBehindJointMm"] > 0, f"{where}root C2{sd}: its ganglion {-u2['ganglionBehindJointMm']} mm in front of the joint's posterior margin")
                near, far = u2["innerEndToSacMm"], u2.get("outerEndToArteryMm")
                print(f"{where}C2 ganglion {sd}: drawn {u2['ganglionSizeMm'][0]} x {u2['ganglionSizeMm'][1]} mm (Li C 2025: {C2_DRG_LENGTH_MM} x {C2_DRG_WIDTH_MM}); "
                      f"its inner end {near} mm from the sac (Li C 2025: {C2_DRG_GAP_MM} mm, 1.9 to 5.8)"
                      + ("; no artery drawn" if far is None else f"; its outer end {far} mm from the "
                         f"schematic artery (Li C 2025: 8.41 mm, 6.1 to 12.2; Singla 2023: 5 to 14.5)")
                      + ("" if 1.9 <= near <= 5.8 and (far is None or 5.0 <= far <= 14.5) else " NOTE: outside the published ranges"))
        up = placed.get("upperCervicalRoots")
        check(up is not None, "C1 and C2 roots: not measured")
        if up:
            upper_checks(up, "", True)
        for sd in ("L", "R"):
            a = placed["vertebralArtery"][sd]
            check(a["inBoneMm"] <= VA_IN_MAX_MM, f"vertebral artery {sd}: {a['inBoneMm']} mm inside the drawn bone")
            # lifted over the C1 root: its surface over the groove point as far above the bone as the root needs
            check(a.get("overGrooveMm", 0) >= 2 * C1_ROOT_RADIUS + ROOT_CLEAR_MM + VA_KEEP_OFF_MM,
                  f"vertebral artery {sd}: {a.get('overGrooveMm')} mm above its groove (no room for the C1 root beneath it)")
            check(all(2 * VA_MIN_RADIUS - 0.05 <= d <= 2 * VA_RADIUS + 0.05 for d in a["diameterAt"].values()),
                  f"vertebral artery {sd}: drawn diameters {a['diameterAt']}")
        # each foramen transversarium also measured on the CT's own bone, which the cards lead with (decision 8)
        for lv, fo in levels_json["vertebralArtery"]["foramina"].items():
            for sd in ("L", "R"):
                if fo[sd]:
                    check(fo[sd].get("ct") is not None, f"foramen transversarium {lv} {sd}: not measured on the CT's own bone")
    # the canal's width does not jump between neighbours (L5's was given as 38.0 mm beside L4's 26.5: the hole
    # measured ran out into the lateral recesses, MC-06), and a calcified disc is drawn whole, says so, and has its
    # calcification (MC-02)
    for region in ("cervical", "thoracic", "lumbar"):
        lv = levels_json[region]
        for a, b in zip(lv, lv[1:]):
            if a["canal"] and b["canal"]:
                r = b["canal"]["width"] / a["canal"]["width"]
                check(1 / CANAL_STEP_MAX <= r <= CANAL_STEP_MAX, f"canal width {a['level']} {a['canal']['width']} mm, {b['level']} {b['canal']['width']} mm")
        for g in lv:
            if "discCalcified" in g:
                sid = "sp_disc_" + g["pair"].lower().replace("-", "_")
                c = g["discCalcified"]
                check(g["pair"] in CALCIFIED_DISCS, f"{g['pair']}: calcified, and not in CALCIFIED_DISCS")
                check(1.5 <= g.get("discHeightMm", 0) <= 6.0, f"{g['pair']}: calcified disc {g.get('discHeightMm')} mm high")
                check(by.get(sid, {}).get("schematic") is True and "calcified" in by.get(sid, {}).get("derivation", ""),
                      f"{sid}: calcified, and its card does not say it is drawn by rule")
                check(by.get(sid + "_calcification", {}).get("category") == "calcification" and c["calcificationMl"] >= CALC_MIN_ML,
                      f"{sid}: its calcification is missing ({c['calcificationMl']} ml)")
                check(c["footprintMm2"] > 600, f"{sid}: drawn on {c['footprintMm2']} mm2")
                check(c["spaceHu"] > 2 * max(c["neighbourSpaceHu"]), f"{sid}: the CT between the bodies {c['spaceHu']} HU, "
                      f"neighbours {c['neighbourSpaceHu']}: not a dense band")
        for pair in CALCIFIED_DISCS:
            if pair.split("-")[0] in [g["level"] for g in lv]:
                check(any(g["pair"] == pair and "discCalcified" in g for g in lv), f"{pair}: listed as calcified, not drawn so")
    # the origin is VerSe's L5 centroid, the centre of the vertebral body: the whole vertebra's centroid (with its
    # posterior arch) lies close to the midline and level with it, some 10-20 mm behind it
    c5 = by["sp_l5"]["centroid"]["R"]
    check(abs(c5[0]) < 3 and abs(c5[2]) < 6 and -25 < c5[1] < -8, f"origin: L5 vertebra centroid at {c5}")
    # anatomy relative to the spine: the dural sac behind the L3 body, the hip bones either side
    l3 = np.array(by["sp_l3"]["centroid"]["R"])
    check(by["sp_dural_sac"]["centroid"]["R"][1] < l3[1], "dural sac should lie behind the vertebral bodies")
    check(by["sp_hip_left"]["centroid"]["R"][0] < 0 < by["sp_hip_right"]["centroid"]["R"][0], "hip bone sides")
    check(by["sp_sacrum"]["centroid"]["R"][2] < by["sp_l5"]["centroid"]["R"][2], "sacrum below L5")
    for lv in ("l1_l2", "l2_l3", "l3_l4", "l4_l5"):
        check(f"sp_disc_{lv}" in by, f"disc {lv} missing")
    # thoracic: discs C7-T1 to T12-L1, roots T1-T12
    for a, b in zip(THORACIC, THORACIC[1:]):
        check(f"sp_disc_{a.lower()}_{b.lower()}" in by, f"disc {a}-{b} missing")
    for i in range(1, 13):
        check(f"sp_root_t{i}" in by, f"root T{i} missing")
    # cervical: discs C2-C3 to C7-T1, roots C1-C8, the vertebral artery; the neck's soft tissue on the right sides and in
    # the right order from front to back (trachea, oesophagus, vertebral bodies), the carotids beside the trachea
    for a, b in zip(CERVICAL, CERVICAL[1:]):
        check(f"sp_disc_{a.lower()}_{b.lower()}" in by, f"disc {a}-{b} missing")
    for i in range(1, 9):
        check(f"sp_root_c{i}" in by, f"root C{i} missing")
    for i in (1, 2):     # each side's part of the C1 and C2 roots on its own side
        c = by.get(f"sp_root_c{i}", {}).get("centroid")
        check(c is not None and c["L"][0] < c["R"][0], f"root C{i}: its sides are not left and right")
    check(by.get("sp_vertebral_artery", {}).get("schematic") is True, "vertebral artery missing or not flagged schematic")
    for _, cls, sid, *_ in CERVICAL_TS:
        check(sid in by, f"{sid} missing")
    for left in [x for x in by if x.endswith("_left") and by[x].get("region") == "cervical"]:
        right = left.replace("_left", "_right")
        check(right in by and by[left]["centroid"]["R"][0] < by[right]["centroid"]["R"][0], f"{left}: not left of its right partner")
    if all(k in by for k in ("sp_trachea", "sp_esophagus", "sp_c6", "sp_cca_left", "sp_cca_right")):
        y = {k: by[k]["centroid"]["R"][1] for k in ("sp_trachea", "sp_esophagus", "sp_c6")}
        check(y["sp_trachea"] > y["sp_esophagus"] > y["sp_c6"], f"front-to-back order trachea, oesophagus, C6: {y}")
        xt = by["sp_trachea"]["centroid"]["R"][0]
        check(by["sp_cca_left"]["centroid"]["R"][0] < xt < by["sp_cca_right"]["centroid"]["R"][0], "carotids either side of the trachea")
    # the craniocervical junction (its own CT): its structures, and every measurement within the range Fidan 2026 found
    # in 500 adults (the landmarks are found automatically: a value outside it more likely means a misplaced landmark)
    for sid in ("sp_ccj_occiput", "sp_ccj_c1", "sp_ccj_c2", "sp_ccj_c3", "sp_ccj_dural_sac", "sp_ccj_root_c1", "sp_ccj_root_c2"):
        check(sid in by and by[sid].get("region") == "ccj", f"{sid} missing")
    lv = json.loads((GEN / "spine-levels.json").read_text()).get("ccj")
    check(lv is not None, "ccj measurements missing")
    # the junction's C1 and C2 roots (spine_ccj.roots: the cervical region's rules without an artery): schematic, each
    # side's part on its own side, out of the bone as drawn there (the occipital bone with it), the C1 root without a
    # ganglion and in the groove found on the bone, the C2 ganglion behind the joint
    for i in (1, 2):
        c = by.get(f"sp_ccj_root_c{i}", {})
        check(c.get("schematic") is True and c.get("category") == "root", f"sp_ccj_root_c{i}: not a schematic root")
        check("centroid" in c and c["centroid"]["L"][0] < c["centroid"]["R"][0], f"sp_ccj_root_c{i}: its sides are not left and right")
    pj = (lv or {}).get("placed")
    check(pj is not None, "ccj: no record of its roots against the drawn bone")
    if pj:
        for r in ("C1L", "C1R", "C2L", "C2R"):
            d = pj["rootInBoneMm"].get(r)
            check(d is not None and d["root"] <= PLACED_IN_MAX_MM, f"junction root {r}: its tube {d and d['root']} mm inside the drawn bone")
            if r.startswith("C1"):
                check(d is None or "ganglion" not in d, f"junction root {r}: a ganglion measured where none is drawn")
                check(r not in pj["ganglionScale"], f"junction root {r}: a ganglion scale where no ganglion is drawn")
                continue
            check(d is not None and d["ganglion"] <= PLACED_IN_MAX_MM, f"junction root {r}: its ganglion {d and d['ganglion']} mm inside the drawn bone")
            check(DRG_MIN_SCALE - 1e-6 <= pj["ganglionScale"].get(r, 0) <= 1, f"junction root {r}: ganglion scale {pj['ganglionScale'].get(r)}")
        upper_checks(pj["upperCervicalRoots"], "junction ", False)
        check(all("rootToOcciputMm" in pj["upperCervicalRoots"]["C1"][sd] for sd in ("L", "R")), "junction root C1: not measured against the occipital bone")
    if lv:
        mm, L = lv["measurements"], lv["landmarks"]
        for k, (lo, hi) in {"adi": (0.36, 2.92), "padi": (13.11, 26.81), "mcrae": (28.53, 43.11), "bdi": (1.66, 9.34),
                            "bai": (2.54, 11.34), "cca": (116.03, 179.62)}.items():
            check(lo <= mm[k] <= hi, f"ccj {k} {mm[k]} outside {lo}-{hi}")
        check(mm["densBelowMcRae"] > 0, "ccj: the dens tip above McRae's line")
        check(L["basion"][1] > L["opisthion"][1] and L["basion"][2] > L["densTip"][2], "ccj: basion not in front of the opisthion and above the dens")
        check(lv["axialPoints"] >= 8 and lv["clivusMm"] >= 10, "ccj: too little of the C2 body or the clivus for its lines")
    # a centroid is where a structure's label stands: no further from its mesh, each side, than a quarter of the mesh's
    # extent (3 mm for a small one)
    from glb import read_glb_full
    for it in m["structures"]:
        f = BUILD / Path(it["file"]).name
        if not f.exists():
            continue
        for side, nd in read_glb_full(f).items():
            P = np.asarray(nd["positions"], float).reshape(-1, 3)
            off = float(np.linalg.norm(P - np.asarray(it["centroid"][side], float), axis=1).min())
            check(off <= max(3.0, 0.25 * float(np.linalg.norm(P.max(0) - P.min(0)))), f"{it['id']} {side}: its centroid lies {off:.1f} mm from its mesh")
    print(f"spine validation: {n - len(fails)}/{n} checks passed")
    for f in fails:
        print("FAIL", f)
    return 1 if fails else 0


def finalize() -> None:
    p = GEN / "spine-manifest.json"
    m = json.loads(p.read_text())
    keep = {Path(it["file"]).name for it in m["structures"]}
    for f in (PUBLIC / "spine").glob("*.glb"):
        if f.name not in keep:
            f.unlink()
    for it in m["structures"]:
        it["bytes"] = (REPO / "public" / it["file"]).stat().st_size
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    shutil.copy(p, PUBLIC / "spine-manifest.json")


def main() -> int:
    BUILD.mkdir(parents=True, exist_ok=True)
    for old in BUILD.glob("*.glb"):
        old.unlink()
    report: dict = {}
    verts = vertebrae(report)
    ts = ts_structures(report)
    dsc = discs(report, verts)
    levels, roots = segment_geometry(report, "lumbar")
    levels_t, roots_t = segment_geometry(report, "thoracic")
    levels_c, roots_c = segment_geometry(report, "cervical")
    soft = cervical_soft(report)
    va, va_data, va_course = vertebral_artery(report)
    roots_u = upper_cervical_roots(report, va_course)    # (after the artery: C1 and C2 are kept off it)
    landmarks = neck_landmarks(levels_c)
    import spine_ccj
    ccj, ccj_data, _ = spine_ccj.build(report)
    (BUILD / "report.json").write_text(json.dumps(report, indent=1, default=float))
    write_manifest(verts, ts, dsc + roots + roots_t + roots_u + roots_c + soft + va + ccj)
    # the structures placed by rule, against the bone as drawn: how deep each root's tube and ganglion and the
    # vertebral artery still reach into it, and the scale each ganglion is drawn at (validate() holds them to limits)
    placed = {"rootInBoneMm": report["rootInBoneMm"], "ganglionScale": report["ganglionScale"],
              "vertebralArtery": report["vertebralArtery"]["drawn"], "upperCervicalRoots": report["upperCervicalRoots"]}
    (GEN / "spine-levels.json").write_text(json.dumps({"lumbar": levels, "thoracic": levels_t, "cervical": levels_c,
                                                       "vertebralArtery": va_data, "neckLandmarks": landmarks, "ccj": ccj_data,
                                                       "neighbours": report["neighbours"], "placed": placed},
                                                      indent=1, default=float))
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["finalize"]:
        finalize()
        sys.exit(validate())
    if sys.argv[1:] == ["refs"]:  # after editing REF_KEYS: refresh the manifest's references without rebuilding
        mp = GEN / "spine-manifest.json"
        man = json.loads(mp.read_text())
        man["references"] = references()
        mp.write_text(json.dumps(man, indent=1, ensure_ascii=False))
        # (and the copy the site serves, as finalize makes it: refs alone had left it behind, the audit's check of 2026-11-19)
        shutil.copy(mp, PUBLIC / "spine-manifest.json")
        sys.exit(0)
    sys.exit(main())
