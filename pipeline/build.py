"""Convert source atlases into web assets.

Steps
  1. nuclei / sweet spots: label volume -> Gaussian pre-smooth -> marching
     cubes -> affine to MNI mm -> Taubin smoothing -> quadric decimation
  2. cortex: Lead-DBS template surface -> decimation -> parcel labels
     (HMAT volume, Desikan-Killiany annotation) -> one sub-mesh per parcel
  3. tracts: streamlines -> filter -> resample to 2 mm -> fixed-seed subsample
     (also the white-matter section: HCP-1065 tracts and their cortical connections; the medial lemniscus and the
     two motor tracts are then moved in the brainstem, brainstem_positions.py, which needs brainstem_export.py's output)
  4. T1: 0.5 mm template -> 1 mm whole brain + 0.5 mm subcortical crop (uint8)
  5. coordinates.json (centroids, sweet-spot peaks) and build/report.json

Uncompressed GLBs go to pipeline/data/build/; compress.mjs writes the
meshopt-compressed copies the app ships. Run validate.py afterwards.

Usage:  python pipeline/build.py
"""
from __future__ import annotations

import gzip
import io
import json
import sys
import zlib
from pathlib import Path

import h5py
import nibabel as nib
import numpy as np
import scipy.io as sio
import trimesh
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage import measure

sys.path.insert(0, str(Path(__file__).resolve().parent))
import brainstem_positions as BP  # noqa: E402
import config as C  # noqa: E402
from glb import LINES, TRIANGLES, write_glb  # noqa: E402

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
RAW = ROOT / "data" / "raw"
BUILD = ROOT / "data" / "build"
PUBLIC = REPO / "public" / "assets"
GENERATED = REPO / "src" / "data" / "generated"


# ---------------------------------------------------------------- volumes
def load_volume(rel: str) -> tuple[np.ndarray, np.ndarray]:
    img = nib.load(RAW / rel)
    data = np.asanyarray(img.dataobj).astype(np.float64)
    data[~np.isfinite(data)] = 0.0
    return data, img.affine


def world_x(shape: tuple, affine: np.ndarray) -> np.ndarray:
    """World x (mm) of each voxel, broadcastable to the volume."""
    ijk = np.indices(shape, dtype=np.float32)
    return affine[0, 0] * ijk[0] + affine[0, 1] * ijk[1] + affine[0, 2] * ijk[2] + affine[0, 3]


def union_volumes(paths: list[str]) -> tuple[np.ndarray, np.ndarray]:
    """Max of several label volumes with equal voxel size, on a grid covering all of them."""
    from nibabel.processing import resample_from_to
    imgs = [nib.load(RAW / p) for p in paths]
    base = imgs[0].affine
    inv = np.linalg.inv(base)
    corners = []
    for im in imgs:
        s = np.array(im.shape[:3]) - 1
        for c in np.array(np.meshgrid([0, s[0]], [0, s[1]], [0, s[2]])).T.reshape(-1, 3):
            corners.append(nib.affines.apply_affine(inv, nib.affines.apply_affine(im.affine, c)))
    corners = np.array(corners)
    lo, hi = np.floor(corners.min(0)).astype(int), np.ceil(corners.max(0)).astype(int)
    aff = base.copy()
    aff[:3, 3] = nib.affines.apply_affine(base, lo)
    shape = tuple((hi - lo + 1).tolist())
    out = np.zeros(shape)
    for im in imgs:
        d = np.nan_to_num(np.asanyarray(im.dataobj).astype(np.float64))
        r = resample_from_to(nib.Nifti1Image(d, im.affine), (shape, aff), order=1)
        out = np.maximum(out, np.asanyarray(r.dataobj))
    return out, aff


def volume_for(v: C.Volume, side: str) -> tuple[np.ndarray, np.ndarray]:
    if v.union:
        return union_volumes([v.files[side]] + [u[side] for u in v.union])
    if side in v.files:
        data, aff = load_volume(v.files[side])
    else:
        data, aff = load_volume(v.files["mixed"])
    if v.label is not None:
        data = (np.rint(data) == v.label[side]).astype(np.float64)
    elif "mixed" in v.files:
        x = world_x(data.shape, aff)
        data = data * ((x < 0) if side == "L" else (x > 0))
    return data, aff


def source_centroid(mask: np.ndarray, aff: np.ndarray, weights: np.ndarray | None = None) -> list[float]:
    ijk = np.argwhere(mask)
    w = None if weights is None else weights[mask]
    c = np.average(ijk, axis=0, weights=w)
    return nib.affines.apply_affine(aff, c).round(3).tolist()


def isosurface(data: np.ndarray, aff: np.ndarray, level: float, sigma: float, faces: int,
               keep_point: np.ndarray | None = None, min_area_frac: float = 0.03,
               aggression: int | None = None) -> trimesh.Trimesh:
    vol = ndimage.gaussian_filter(data, sigma) if sigma > 0 else data
    vol = np.pad(vol, 2)
    verts, tris, _, _ = measure.marching_cubes(vol, level=level)
    verts = nib.affines.apply_affine(aff, verts - 2.0)
    if np.linalg.det(aff[:3, :3]) < 0:
        tris = tris[:, ::-1]
    m = trimesh.Trimesh(verts, tris, process=True)
    parts = m.split(only_watertight=False)
    if keep_point is not None and len(parts) > 1:
        d = [np.min(np.linalg.norm(p.vertices - keep_point, axis=1)) for p in parts]
        m = parts[int(np.argmin(d))]
    elif len(parts) > 1:
        total = sum(p.area for p in parts)
        m = trimesh.util.concatenate([p for p in parts if p.area >= min_area_frac * total])
    return finish_surface(m, faces, aggression)


def level_surface(data: np.ndarray, keep: np.ndarray, aff: np.ndarray, level: float, faces: int) -> trimesh.Trimesh:
    """The surface on which a published map itself equals `level`, round the regions in `keep` (voxels at or above the
    level): the pieces of the map's own level surface that lie on those regions. The map is not smoothed first and
    not cut to the regions first: a Gaussian lowers a small peak, and zeros outside the regions pull the surface in to
    the regions' outermost voxel centres, and the two together left the sweet-spot meshes with about half the volume
    of the regions they stand for (the site audit's MA-16: 0.36 to 0.67; drawn this way 0.67 to 0.97, the coarse
    tremor map the least). Each piece is smoothed (Taubin) and reduced towards its share of `faces` on its own, gently
    (LEVEL_DECIMATION_AGGRESSION): a thin plate of the map reduced further folds flat and leaves edges shared by more
    than two triangles (MA-17), so a piece keeps more triangles than its share where it needs them. Pinholes inside a
    piece (closed pockets where the map dips under the level, under 0.03 mm3 in all) are not drawn."""
    vol = np.pad(data, 2)
    verts, tris, _, _ = measure.marching_cubes(vol, level=level)
    if np.linalg.det(aff[:3, :3]) < 0:
        tris = tris[:, ::-1]
    m = trimesh.Trimesh(nib.affines.apply_affine(aff, verts - 2.0), tris, process=True)
    near = ndimage.binary_dilation(keep)
    inv, top = np.linalg.inv(aff), np.array(data.shape) - 1
    parts = []
    for part in m.split(only_watertight=False):
        ijk = np.clip(np.rint(nib.affines.apply_affine(inv, part.vertices)).astype(int), 0, top)
        if near[ijk[:, 0], ijk[:, 1], ijk[:, 2]].mean() > 0.5:
            parts.append(part)
    # (marching cubes winds every piece alike, so the largest one tells which way is out; a piece wound the other way
    # is a pocket inside one)
    out_sign = np.sign(max((part.volume for part in parts), key=abs))
    parts = [part for part in parts if part.volume * out_sign > 0]
    total = sum(part.area for part in parts)
    done = []
    for part in parts:
        trimesh.smoothing.filter_taubin(part, lamb=0.5, nu=0.53, iterations=12)
        want = max(C.LEVEL_MIN_FACES, int(round(faces * part.area / total)))
        if len(part.faces) > want:
            part = part.simplify_quadric_decimation(face_count=want, aggression=C.LEVEL_DECIMATION_AGGRESSION)
        done.append(part)
    m = trimesh.util.concatenate(done) if len(done) > 1 else done[0]
    m.fix_normals()
    return wound_outward(m)


def finish_surface(m: trimesh.Trimesh, faces: int, aggression: int | None = None) -> trimesh.Trimesh:
    """A marching-cubes surface smoothed (Taubin), reduced to `faces` triangles and wound outward. With `aggression`
    (config.LEVEL_DECIMATION_AGGRESSION), reduced gently: it may stop short of `faces` (MA-17: level_surface)."""
    trimesh.smoothing.filter_taubin(m, lamb=0.5, nu=0.53, iterations=12)
    if len(m.faces) > faces:
        m = (m.simplify_quadric_decimation(face_count=faces) if aggression is None
             else m.simplify_quadric_decimation(face_count=faces, aggression=aggression))
    m.fix_normals()
    return wound_outward(m)


def wound_outward(m: trimesh.Trimesh) -> trimesh.Trimesh:
    """fix_normals orients only a watertight mesh, and decimation can leave a few non-manifold edges: orient each
    connected piece by the volume it encloses as well, or the viewer draws the far wall of an inside-out surface
    instead of the near one."""
    labels = trimesh.graph.connected_component_labels(m.face_adjacency, node_count=len(m.faces))
    faces = m.faces.copy()
    for k in np.unique(labels):
        sel = labels == k
        tri = m.vertices[faces[sel]] - m.vertices[faces[sel]].reshape(-1, 3).mean(0)
        if np.einsum("ij,ij->i", tri[:, 0], np.cross(tri[:, 1], tri[:, 2])).sum() < 0:
            faces[sel] = faces[sel][:, ::-1]
    if not np.array_equal(faces, m.faces):
        m.faces = faces
    return m


def mesh_node(m: trimesh.Trimesh, side: str, extras: dict | None = None) -> dict:
    return {"name": side, "positions": m.vertices, "normals": m.vertex_normals,
            "indices": m.faces, "mode": TRIANGLES, "extras": extras or {}}


def build_nuclei(report: dict, coords: dict) -> None:
    for v in C.NUCLEI:
        nodes, rep = [], {}
        for side in ("L", "R"):
            data, aff = volume_for(v, side)
            mask = data >= v.threshold
            if not mask.any():
                raise SystemExit(f"{v.id}/{side}: empty mask at threshold {v.threshold}")
            m = isosurface(data, aff, v.threshold, v.sigma, v.faces)
            vox_ml = mask.sum() * abs(np.linalg.det(aff[:3, :3])) / 1000.0
            rep[side] = {
                "sourceCentroid": source_centroid(mask, aff),
                "meshCentroid": (m.center_mass if m.is_watertight else m.centroid).round(3).tolist(),
                "surfaceCentroid": m.centroid.round(3).tolist(),
                "sourceVolumeMl": round(float(vox_ml), 4),
                "meshVolumeMl": round(float(abs(m.volume)) / 1000.0, 4) if m.is_watertight else None,
                "faces": int(len(m.faces)), "watertight": bool(m.is_watertight),
            }
            nodes.append(mesh_node(m, side))
        write_glb(BUILD / "meshes" / f"{v.id}.glb", nodes, {"id": v.id})
        report[v.id] = rep
        coords[f"atlas:{v.id}"] = {
            "L": rep["L"]["sourceCentroid"], "R": rep["R"]["sourceCentroid"],
            "method": f"Centroid of {C.DATASETS[v.dataset]['name']} label '{v.name}' (voxels >= {v.threshold}).",
            "dataset": v.dataset,
        }
        print(f"nucleus {v.id:10s} L{rep['L']['sourceCentroid']} R{rep['R']['sourceCentroid']} faces {rep['L']['faces']}/{rep['R']['faces']}")
    ant_mtt_junction(coords)


def ant_mtt_junction(coords: dict) -> None:
    """Centroid of ANT voxels within ANT_MTT_JUNCTION_MM of the MTT label (both Morel, same grid)."""
    ant = next(v for v in C.NUCLEI if v.id == "ant")
    mtt = next(v for v in C.NUCLEI if v.id == "mtt")
    out = {}
    for side in ("L", "R"):
        # common grid covering ANT and MTT, then each mask resampled onto it
        from nibabel.processing import resample_from_to
        d, aff = union_volumes([ant.files[side]] + [u[side] for u in ant.union] + [mtt.files[side]])
        def on_grid(paths):
            m = np.zeros(d.shape)
            for p in paths:
                im = nib.load(RAW / p)
                r = resample_from_to(nib.Nifti1Image(np.nan_to_num(np.asanyarray(im.dataobj).astype(float)), im.affine), (d.shape, aff), order=1)
                m = np.maximum(m, np.asanyarray(r.dataobj))
            return m >= 0.5
        ant_m = on_grid([ant.files[side]] + [u[side] for u in ant.union])
        mtt_m = on_grid([mtt.files[side]])
        dist = ndimage.distance_transform_edt(~mtt_m, sampling=np.abs(np.diag(aff)[:3]))
        j = ant_m & (dist <= C.ANT_MTT_JUNCTION_MM)
        if not j.any():
            raise SystemExit(f"ANT-MTT junction empty on {side}")
        out[side] = source_centroid(j, aff)
    coords["atlas:ant_mtt"] = {
        "L": out["L"], "R": out["R"], "dataset": "morel",
        "method": (f"Centroid of Morel ANT (AV/AM/AD) voxels within {C.ANT_MTT_JUNCTION_MM:g} mm of the Morel "
                   "mammillothalamic tract label: an atlas-derived ANT-MTT junction, not a published sweet spot."),
    }
    print(f"junction ant_mtt L{out['L']} R{out['R']}")


def build_sweetspots(report: dict, coords: dict) -> None:
    for v in C.SWEETSPOTS:
        nodes, rep = [], {}
        for side in ("L", "R"):
            data, aff = volume_for(v, side)
            pos = np.clip(data, 0, None)
            peak = pos.max()
            level = C.SWEETSPOT_FRACTION * peak
            # Connected regions >= level. The marker is the value-weighted centroid of the region
            # with the largest summed value (not the region around the single highest voxel: in the
            # Hollunder PD map that is an isolated 2-voxel blip above the STN). The mesh shows every
            # region holding >= 1% of the supra-threshold mass, i.e. the published map as a whole.
            lab, n = ndimage.label(pos >= level)
            sums = ndimage.sum(pos, lab, index=np.arange(1, n + 1))
            order = np.argsort(sums)[::-1]
            region = lab == (int(order[0]) + 1)
            keep = np.isin(lab, [int(i) + 1 for i in order if sums[i] >= 0.01 * sums.sum()])
            pidx = np.unravel_index(np.argmax(np.where(region, pos, 0)), pos.shape)
            peak_mm = nib.affines.apply_affine(aff, np.array(pidx, float))
            m = level_surface(pos, keep, aff, level, v.faces)
            rep[side] = {
                "sourceCentroid": source_centroid(region, aff, pos),
                "mapCentroid": source_centroid(keep, aff, pos),
                "peak": peak_mm.round(3).tolist(), "peakValue": round(float(peak), 4),
                "meshCentroid": m.centroid.round(3).tolist(), "surfaceCentroid": m.centroid.round(3).tolist(),
                "faces": int(len(m.faces)), "regionVoxels": int(region.sum()),
                # (what the mesh encloses over the voxels it stands for, each counted as a whole voxel)
                "meshOverRegions": round(float(abs(m.volume) / (keep.sum() * abs(np.linalg.det(aff[:3, :3])))), 2),
                "regions": int(n), "regionsShown": int(len(np.unique(lab[keep]))),
                "dominantFraction": round(float(sums[order[0]] / sums.sum()), 3),
            }
            nodes.append(mesh_node(m, side))
        write_glb(BUILD / "meshes" / f"{v.id}.glb", nodes, {"id": v.id})
        report[v.id] = rep
        coords[v.id] = {
            "L": rep["L"]["sourceCentroid"], "R": rep["R"]["sourceCentroid"],
            "method": (f"Value-weighted centroid of the largest connected region >= {int(C.SWEETSPOT_FRACTION * 100)}% "
                       f"of the positive maximum in the published map ({C.DATASETS[v.dataset]['name']}). "
                       f"That region holds {rep['L']['dominantFraction']:.0%} (left) / {rep['R']['dominantFraction']:.0%} (right) "
                       f"of the supra-threshold map; the 3D volume shows all regions."),
            "dataset": v.dataset,
        }
        print(f"sweetspot {v.id:10s} L{rep['L']['sourceCentroid']} R{rep['R']['sourceCentroid']}")


# ---------------------------------------------------------------- cortex
def hmat_lookup():
    img = nib.load(RAW / "labeling/HMAT (Mayka 2005).nii")
    lab = np.asanyarray(img.dataobj).astype(int)
    dist, idx = ndimage.distance_transform_edt(lab == 0, return_indices=True)
    inv = np.linalg.inv(img.affine)
    # voxel size is 1 mm, so EDT distances are in mm

    def f(pts: np.ndarray) -> np.ndarray:
        ijk = np.clip(np.rint(nib.affines.apply_affine(inv, pts)).astype(int), 0, np.array(lab.shape) - 1)
        t = tuple(ijk.T)
        near = lab[tuple(i[t] for i in idx)]
        return np.where(dist[t] <= C.HMAT_MAX_DIST_MM, near, 0)
    return f


def build_cortex(report: dict) -> None:
    surf = sio.loadmat(RAW / "cortex/CortexHiRes.mat", simplify_cells=True)
    annot = sio.loadmat(RAW / "cortex/annot_DKT.mat", simplify_cells=True)["annot"]
    by_hemi = {}
    for a in annot:
        hemi = "R" if "rh." in str(a["filename"]) else "L"
        names = [str(s) for s in a["colortable"]["struct_names"]]
        table = a["colortable"]["table"][:, 4]
        lut = {int(t): n for t, n in zip(table, names)}
        by_hemi[hemi] = np.array([lut.get(int(x), "unknown") for x in np.ravel(a["label"])])
    hmat = hmat_lookup()
    base_nodes = []
    parcel_nodes: dict[str, list] = {p.id: [] for p in C.CORTEX_PARCELS}
    for side, key in (("L", "lh"), ("R", "rh")):
        V = np.asarray(surf[f"Vertices_{key}"], float)
        F = np.asarray(surf[f"Faces_{key}"], int) - 1
        dk_hi = by_hemi[side]
        assert len(dk_hi) == len(V), "annotation / surface vertex mismatch"
        m = trimesh.Trimesh(V, F, process=False)
        m = m.simplify_quadric_decimation(face_count=C.CORTEX_FACES)
        m.fix_normals()
        _, near = cKDTree(V).query(m.vertices)
        dk = dk_hi[near]
        hm = hmat(m.vertices)
        # HMAT: odd labels are right hemisphere, even labels left
        hm = np.where((hm % 2 == 1) == (side == "R"), hm, 0)
        base_nodes.append(mesh_node(m, side))
        normals = m.vertex_normals
        rep = {}
        for p in C.CORTEX_PARCELS:
            vm = np.isin(hm, p.hmat) if p.hmat else np.isin(dk, p.dk)
            fm = vm[m.faces].all(axis=1)
            if not fm.any():
                raise SystemExit(f"cortex parcel {p.id}/{side} is empty")
            sub = trimesh.Trimesh(m.vertices + 0.25 * normals, m.faces[fm], process=False)
            sub.remove_unreferenced_vertices()
            parcel_nodes[p.id].append(mesh_node(sub, side))
            rep[p.id] = {"meshCentroid": sub.centroid.round(3).tolist(), "surfaceCentroid": sub.centroid.round(3).tolist(), "faces": int(fm.sum())}
        report.setdefault("cortex", {})[side] = {"faces": int(len(m.faces)), "bbox": [m.bounds[0].round(1).tolist(), m.bounds[1].round(1).tolist()]}
        for pid, r in rep.items():
            report.setdefault(pid, {})[side] = r
    write_glb(BUILD / "meshes" / "cortex.glb", base_nodes, {"id": "cortex"})
    for pid, nodes in parcel_nodes.items():
        write_glb(BUILD / "meshes" / f"{pid}.glb", nodes, {"id": pid})
        print(f"cortex parcel {pid:7s} faces L{report[pid]['L']['faces']} R{report[pid]['R']['faces']}")


# ---------------------------------------------------------------- tracts
def read_mat(path: Path):
    try:
        return sio.loadmat(path, simplify_cells=True), None
    except NotImplementedError:
        return None, h5py.File(path, "r")


def fibers_format(path: Path) -> list[np.ndarray]:
    d, h = read_mat(path)
    if d is not None:
        F, n = np.asarray(d["fibers"], float), np.ravel(d["idx"]).astype(int)
    else:
        F, n = np.array(h["fibers"]).T, np.array(h["idx"]).ravel().astype(int)
    if F.shape[1] != 4:
        F = F.T
    starts = np.r_[0, np.cumsum(n)[:-1]]
    return [F[s:s + k, :3] for s, k in zip(starts, n)]


def fibcell_format(path: Path) -> list[tuple[list[np.ndarray], np.ndarray]]:
    """Returns per-cell (streamlines, values); cell order as stored."""
    d, h = read_mat(path)
    out = []
    if d is not None:
        for fc, vals in zip(d["fibcell"], d["vals"]):
            fc = fc if isinstance(fc, (list, np.ndarray)) and len(fc) and np.ndim(fc[0]) == 2 else [fc]
            out.append(([np.asarray(f, float) for f in fc], np.ravel(np.asarray(vals, float))))
    else:
        fib, vals = h["fibcell"], h["vals"]
        for s in range(fib.shape[0]):
            refs = h[fib[s, 0]][()].ravel()
            sl = [np.array(h[r]).T for r in refs]
            out.append((sl, np.array(h[vals[s, 0]]).ravel()))
    return out


def resample(sl: np.ndarray, step: float) -> np.ndarray:
    seg = np.linalg.norm(np.diff(sl, axis=0), axis=1)
    s = np.r_[0, np.cumsum(seg)]
    if s[-1] < step:
        return sl[[0, -1]]
    t = np.linspace(0, s[-1], max(2, int(np.ceil(s[-1] / step)) + 1))
    return np.column_stack([np.interp(t, s, sl[:, i]) for i in range(3)])


def superior_end(sl: np.ndarray) -> np.ndarray:
    return sl[0] if sl[0, 2] >= sl[-1, 2] else sl[-1]


def build_tracts(report: dict) -> None:
    hmat = hmat_lookup()
    rng = np.random.default_rng(C.RANDOM_SEED)
    for t in C.TRACTS:
        per_side: dict[str, list[np.ndarray]] = {"L": [], "R": []}
        if "midline" in t.files:
            for sls, vals in fibcell_format(RAW / t.files["midline"]):
                if not sls:
                    continue
                side = "R" if np.mean([s[:, 0].mean() for s in sls]) > 0 else "L"
                keep = [s for s, v in zip(sls, vals) if (v > 0 or not t.positive_only)]
                per_side[side].extend(keep)
        else:
            for side in ("L", "R"):
                per_side[side] = fibers_format(RAW / t.files[side])
        nodes, rep = [], {}
        for side in ("L", "R"):
            sls = per_side[side]
            if t.terminal:
                ends = np.array([superior_end(s) for s in sls])
                sls = [s for s, lab in zip(sls, hmat(ends)) if lab in t.terminal]
            n_total = len(sls)
            if n_total == 0:
                raise SystemExit(f"tract {t.id}/{side}: no streamlines")
            pick = np.sort(rng.choice(n_total, size=min(n_total, t.budget), replace=False))
            res = [resample(sls[i], C.STREAMLINE_STEP_MM) for i in pick]
            pos = np.vstack(res)
            idx, off = [], 0
            for r in res:
                k = len(r)
                idx.append(np.column_stack([np.arange(off, off + k - 1), np.arange(off + 1, off + k)]))
                off += k
            nodes.append({"name": side, "positions": pos, "normals": None, "indices": np.vstack(idx),
                          "mode": LINES, "extras": {"streamlines": len(res), "sourceStreamlines": n_total}})
            sup = np.array([superior_end(r) for r in res])
            rep[side] = {"streamlines": len(res), "sourceStreamlines": n_total, "points": int(len(pos)),
                         "meanX": round(float(pos[:, 0].mean()), 2),
                         "superiorEndMeanX": round(float(sup[:, 0].mean()), 2),
                         "centroid": pos.mean(0).round(2).tolist()}
        write_glb(BUILD / "tracts" / f"{t.id}.glb", nodes, {"id": t.id})
        report[t.id] = rep
        print(f"tract {t.id:9s} L {rep['L']['streamlines']}/{rep['L']['sourceStreamlines']}  R {rep['R']['streamlines']}/{rep['R']['sourceStreamlines']}")


# ---------------------------------------------------------------- white-matter section (HCP-1065)
def read_trk(path: Path) -> tuple[list[np.ndarray], np.ndarray]:
    """Streamlines of one of the HCP-1065 atlas's gzipped TrackVis files, in RAS mm, and the half voxel (mm) they were
    moved by.

    nibabel reads a TrackVis file's points as measured from the corner of the first voxel, as the format has it, and
    applies the header's affine. These files, written by DSI Studio, give their points from that voxel's centre, so
    every point is moved by half a voxel: (-0.5, -0.5, +0.5) mm on the atlas's grid (1 mm, voxel order LPS). Read
    that way the points lie in the atlas's own volume of the tract; as nibabel reads them, many do not (validate.py,
    own-volume)."""
    with gzip.open(path, "rb") as g:
        t = nib.streamlines.TrkFile.load(io.BytesIO(g.read()), lazy_load=False)
    half = np.asarray(t.header["voxel_to_rasmm"], float)[:3, :3] @ np.full(3, 0.5)
    return [np.asarray(s, float) + half for s in t.streamlines], half


def read_trk_gz(path: Path) -> list[np.ndarray]:
    """Streamlines of one of the HCP-1065 atlas's files, in RAS mm (read_trk: with its half voxel)."""
    return read_trk(path)[0]


def crossed(sl: np.ndarray) -> bool:
    """A streamline whose highest and lowest points lie on opposite sides of the midline (the decussating DRTT)."""
    return bool(sl[np.argmax(sl[:, 2]), 0] * sl[np.argmin(sl[:, 2]), 0] < 0)


def split_midline(sl: np.ndarray) -> dict[str, list[np.ndarray]]:
    """Cut a commissural streamline at x = 0 so each hemisphere can be shown on its own."""
    out: dict[str, list[np.ndarray]] = {"L": [], "R": []}
    side = np.where(sl[:, 0] < 0, "L", "R")
    start = 0
    for i in range(1, len(sl) + 1):
        if i == len(sl) or side[i] != side[start]:
            piece = sl[start:i]
            if i < len(sl):  # end exactly on the midline, shared with the next piece
                a, b = sl[i - 1], sl[i]
                t = a[0] / (a[0] - b[0]) if a[0] != b[0] else 0.0
                piece = np.vstack([piece, a + t * (b - a)])
            if start > 0:
                a, b = sl[start - 1], sl[start]
                t = a[0] / (a[0] - b[0]) if a[0] != b[0] else 0.0
                piece = np.vstack([a + t * (b - a), piece])
            if len(piece) >= 2:
                out[str(side[start])].append(piece)
            start = i
    return out


def midline_pieces(pieces: list[np.ndarray]) -> list[np.ndarray]:
    """The pieces of one side of a tract cut at x = 0 worth drawing: none shorter than C.WM_MIDLINE_MIN_PIECE_MM, and
    each once (the source files repeat some streamlines point for point)."""
    out, seen = [], set()
    for p in pieces:
        if float(np.linalg.norm(np.diff(p, axis=0), axis=1).sum()) < C.WM_MIDLINE_MIN_PIECE_MM:
            continue
        key = np.round(p, 2).tobytes()
        if key in seen:
            continue
        seen.add(key)
        out.append(p)
    return out


def line_nodes(per_side: dict[str, list[np.ndarray]], budget: int, rng: np.random.Generator) -> tuple[list[dict], dict]:
    """Fixed-seed subsample + resample per hemisphere -> glTF line nodes and a report."""
    nodes, rep = [], {}
    for side in ("L", "R"):
        sls = per_side[side]
        n_total = len(sls)
        if n_total == 0:
            raise SystemExit(f"{side}: no streamlines")
        pick = np.sort(rng.choice(n_total, size=min(n_total, budget), replace=False))
        res = [resample(sls[i], C.STREAMLINE_STEP_MM) for i in pick]
        pos = np.vstack(res)
        idx, off = [], 0
        for r in res:
            k = len(r)
            idx.append(np.column_stack([np.arange(off, off + k - 1), np.arange(off + 1, off + k)]))
            off += k
        nodes.append({"name": side, "positions": pos, "normals": None, "indices": np.vstack(idx),
                      "mode": LINES, "extras": {"streamlines": len(res), "sourceStreamlines": n_total}})
        rep[side] = {"streamlines": len(res), "sourceStreamlines": n_total, "points": int(len(pos)),
                     "meanX": round(float(pos[:, 0].mean()), 2), "centroid": pos.mean(0).round(2).tolist()}
    return nodes, rep


def glb_lines(path: Path) -> dict[str, list[np.ndarray]]:
    """The streamlines of a tract's GLB as written into the build folder, by node name."""
    b = Path(path).read_bytes()
    n = int.from_bytes(b[12:16], "little")
    g, blob = json.loads(b[20:20 + n]), b[20 + n + 8:]

    def acc(i: int) -> np.ndarray:
        a = g["accessors"][i]
        k, dt = {"SCALAR": 1, "VEC3": 3}[a["type"]], {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
        return np.frombuffer(blob, dt, a["count"] * k, g["bufferViews"][a["bufferView"]].get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, k)
    out = {}
    for nd in g["nodes"]:
        p = g["meshes"][nd["mesh"]]["primitives"][0]
        out[nd["name"]] = polylines(acc(p["attributes"]["POSITION"]), acc(p["indices"]).reshape(-1, 2).astype(int))
    return out


def polylines(pos: np.ndarray, e: np.ndarray) -> list[np.ndarray]:
    """The streamlines of a node of line segments (line_nodes): a new one starts where the last one's points end."""
    return np.split(pos, e[1:, 0][e[1:, 0] != e[:-1, 1]])


def moved_wm(tid: str, nodes: list[dict], rep: dict, solids) -> None:
    """A tract of brainstem_positions.WM_MOVED (the medial lemniscus, the corticospinal and corticobulbar tracts), its
    sample already drawn: its lower part moved to where anatomical atlases have it, in place in its nodes and report. The
    tract as the atlas has it goes to wm-atlas/ (brainstem_build.py checks its fit against that, not against this)."""
    write_glb(BUILD / "wm-atlas" / f"{tid}.glb", nodes, {"id": tid})
    for nd in nodes:
        lines = polylines(nd["positions"], nd["indices"])
        moved = BP.move_tract(tid, lines, nd["name"], solids)
        first = np.cumsum([0] + [len(sl) for sl in moved[:-1]])
        nd["positions"] = pos = np.vstack(moved)
        nd["indices"] = np.vstack([np.column_stack([np.arange(a, a + len(sl) - 1), np.arange(a + 1, a + len(sl))]) for a, sl in zip(first, moved)])
        rep[nd["name"]].update(points=int(len(pos)), meanX=round(float(pos[:, 0].mean()), 2), centroid=pos.mean(0).round(2).tolist(),
                               lowerEndZMm=[round(float(f(sl[:, 2].min() for sl in moved)), 1) for f in (min, max)],
                               lowerEnds=BP.lower_ends(lines, moved),
                               drawnLengthMedianMm=round(float(np.median([np.linalg.norm(np.diff(sl, axis=0), axis=1).sum() for sl in moved])), 1),
                               atlasLengthMedianMm=round(float(np.median([np.linalg.norm(np.diff(sl, axis=0), axis=1).sum() for sl in lines])), 1))


def build_wm(report: dict) -> None:
    """Tier-1 tracts of the white-matter section. Three of them are moved in the brainstem once their sample is drawn
    (moved_wm), so every other tract's file stays as it is."""
    solids = BP.Solids.fitted()      # (the lemniscus is laid clear of the fitted brainstem's pyramid, olive and ventricle)
    rng = np.random.default_rng(C.RANDOM_SEED)
    base = RAW / "hcp1065" / "tracts"
    for t in C.WM_TRACTS:
        if "midline" in t.files:
            per_side: dict[str, list[np.ndarray]] = {"L": [], "R": []}
            for sl in read_trk_gz(base / t.files["midline"]):
                for side, pieces in split_midline(sl).items():
                    per_side[side].extend(p for p in pieces if len(p) >= 2)
        else:
            per_side = {s: read_trk_gz(base / t.files[s]) for s in ("L", "R")}
        if t.replays or t.withdrawn:
            line_nodes(per_side, C.WM_BUDGET, rng)  # the draw as before the split or withdrawal (C.WmTract.replays)
        if t.withdrawn:
            continue
        if "midline" in t.files:
            # stubs and repeats left out, the draw from the tract's own stream; the shared stream replays the draw as it
            # was, so that every other tract's file stays as it is
            line_nodes(per_side, C.WM_BUDGET, rng)
            per_side = {s: midline_pieces(v) for s, v in per_side.items()}
            nodes, rep = line_nodes(per_side, C.WM_BUDGET, np.random.default_rng([C.RANDOM_SEED, zlib.crc32(t.id.encode())]))
        elif t.keep:
            per_side = {s: [sl for sl in v if crossed(sl) == (t.keep == "crossed")] for s, v in per_side.items()}
            nodes, rep = line_nodes(per_side, C.WM_BUDGET, np.random.default_rng([C.RANDOM_SEED, zlib.crc32(t.id.encode())]))
        else:
            nodes, rep = line_nodes(per_side, C.WM_BUDGET, rng)
        if t.id in BP.WM_MOVED:
            moved_wm(t.id, nodes, rep, solids)
        write_glb(BUILD / "wm" / f"{t.id}.glb", nodes, {"id": t.id})
        report[t.id] = rep
        print(f"wm {t.id:11s} L {rep['L']['streamlines']}/{rep['L']['sourceStreamlines']}  R {rep['R']['streamlines']}/{rep['R']['sourceStreamlines']}")


# ---------------------------------------------------------------- T1
def write_volume(name: str, data: np.ndarray, origin: np.ndarray, spacing: float, meta: dict) -> None:
    u8 = np.ascontiguousarray(data.transpose(2, 1, 0))  # z, y, x -> x fastest in memory
    out = PUBLIC / "mri" / f"{name}.u8.gz"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(gzip.compress(u8.tobytes(), 9))
    meta[name] = {"file": f"assets/mri/{name}.u8.gz", "dims": list(data.shape),
                  "origin": [round(float(o), 3) for o in origin], "spacing": spacing, "bytes": out.stat().st_size}
    print(f"t1 {name}: dims {data.shape} -> {out.stat().st_size / 1e6:.2f} MB")


def build_t1() -> dict:
    """T1, T2 and PD slice volumes: 1.5 mm whole head + 0.5 mm subcortical crop each."""
    meta: dict = {"source": "ICBM 2009b nonlinear asymmetric T1, T2 and PD templates "
                            "(Lead-DBS templates/space/MNI152NLin2009bAsym/t1.nii, t2.nii, pd.nii)", "scaling": {}}
    for seq, fname in C.TEMPLATES.items():
        img = nib.load(RAW / fname)
        aff = img.affine
        assert np.allclose(np.abs(np.diag(aff)[:3]), 0.5) and np.all(np.diag(aff)[:3] > 0), f"{fname}: expected 0.5 mm RAS template"
        d = np.asanyarray(img.dataobj).astype(np.float32)
        hi = np.percentile(d[d > 5], 99.7)
        meta["scaling"][seq] = f"linear 0..{hi:.2f} -> 0..255"
        # whole head at 1.5 mm (exact 3x3x3 block mean of the 0.5 mm template)
        f = 3
        s = [x - x % f for x in d.shape]
        lo = d[:s[0], :s[1], :s[2]].reshape(s[0] // f, f, s[1] // f, f, s[2] // f, f).mean(axis=(1, 3, 5))
        to8 = lambda a: np.clip(a / hi * 255.0, 0, 255).astype(np.uint8)  # noqa: E731
        origin = nib.affines.apply_affine(aff, [(f - 1) / 2] * 3)  # centre of first block
        write_volume(f"{seq}_15mm", to8(lo), origin, 0.5 * f, meta)
        inv = np.linalg.inv(aff)
        b0 = np.rint(nib.affines.apply_affine(inv, [C.T1_CROP_MM[k][0] for k in "xyz"])).astype(int)
        b1 = np.rint(nib.affines.apply_affine(inv, [C.T1_CROP_MM[k][1] for k in "xyz"])).astype(int)
        crop = d[b0[0]:b1[0] + 1, b0[1]:b1[1] + 1, b0[2]:b1[2] + 1]
        write_volume(f"{seq}_crop_05mm", to8(crop), nib.affines.apply_affine(aff, b0), 0.5, meta)
    return meta


# ---------------------------------------------------------------- main
def main() -> int:
    BUILD.mkdir(parents=True, exist_ok=True)
    GENERATED.mkdir(parents=True, exist_ok=True)
    report: dict = {}
    coords: dict = {}
    only = set(sys.argv[1:])
    if not only or "nuclei" in only:
        build_nuclei(report, coords)
    if not only or "sweetspots" in only:
        build_sweetspots(report, coords)
    if not only or "cortex" in only:
        build_cortex(report)
    if not only or "tracts" in only:
        build_tracts(report)
    t1 = build_t1() if (not only or "t1" in only) else None
    if not only or "wm" in only:
        build_wm(report)

    rp = BUILD / "report.json"
    old = json.loads(rp.read_text()) if rp.exists() and only else {}
    old.update(report)
    if t1:
        old["_t1"] = t1
    rp.write_text(json.dumps(old, indent=1))
    cp = GENERATED / "coordinates.json"
    oc = json.loads(cp.read_text()) if cp.exists() and only else {}
    oc.update(coords)
    oc["_acpc"] = C.ACPC_FIDUCIALS
    cp.write_text(json.dumps(dict(sorted(oc.items())), indent=1))
    print("report ->", rp)
    return 0


if __name__ == "__main__":
    sys.exit(main())
