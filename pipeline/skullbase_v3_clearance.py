"""Skull base v3's arteries kept out of the fitted hindbrain: the brainstem and cerebellum are a template fitted into
this CT, the arteries are this CT's own (TopBrain's labels, carried with the brain's shapes) or fitted courses
(Z-Anatomy's), so in places an artery's surface runs into them and seems to pass through (the fitted anterior inferior
and superior cerebellar arteries in the pons; the fitted PICA's branches inside the smooth template cerebellum, which
has no fissures for them to lie in).

  The fitted courses give way: each point inside the brainstem, in each of the artery's shapes (the brainstem does not
  move), is lifted out along the shortest way by its depth plus CLEAR_MM, its neighbours along the vessel with it (a
  Gaussian, LIFT_SIGMA_MM), in rounds of at most LIFT_STEP_MM, so that the tube keeps its shape and comes to lie on the
  surface (lift). Out of the cerebellum they are kept upstream too, as centre lines (skullbase_v3.hindbrain_clearance,
  the PICA's in skullbase_v3_pica.py), but against the cerebellum filled whole: its fitted lobules overlap one another,
  and a parity fill of them together counts the overlaps as outside, so the fitted PICA's branches still ran through
  them (30 % of it, up to 6.5 mm deep), the AICA and the SCA in places. Here each lobule is filled on its own (the
  pieces OR-ed, fill_pieces), and the courses are lifted out of the cerebellum as well (lift_posed): at rest against
  it at rest, and in each of the brain's shapes against it as that shape poses it, the lift kept as the course's own
  shape (made for a course that had none: the cerebellum, drawn aside, pushes the AICA and SCA lying on it ahead of
  it), so that in every pose under CEREBELLUM_SHARE of a course lies more than CEREBELLUM_IN_MM inside it, none deeper
  than CEREBELLUM_MM.
  The fitted cerebellar arteries (vessel_route.ROUTED: the anterior inferior cerebellar artery, the superior
  cerebellar artery's and the PICA's fitted courses) are not lifted or pushed here any more: pushing each surface vertex
  out on its own squashed their tubes onto the cerebellum and tore them into flat, blade-like triangles (December 2026:
  30 to 41 % of the PICA's surface flat, edges up to 17 mm). Their centre lines are re-drawn round the hindbrain
  upstream, at rest and in each shape (vessel_route.py, from skullbase_v3.py and skullbase_v3_pica.py); here they get
  only a safety net that moves whole cross-sections at most vessel_route.NET_CAP_MM (safety_net), and a check of their
  shape and their share in the bone in every shape (route_check; the fit report's routedCourses).
  This CT's own arteries: the brainstem gives way, should one lie in it (carve: a channel cut, the tissue straight
  behind it removed, the part meshed again).

  A vessel that runs on down the spinal cord, which the model does not draw, is cut where the drawn medulla is cut
  (ENDS_WITH_MEDULLA, vessel_end.py: the anterior spinal artery, which ran 5.5 and 9 mm past it into empty space).
  `skullbase_v3_clearance.py ends` makes only that cut, on the files as they are shown, for a model whose other
  clearances stand (then compress that file and run `skullbase_v3.py finalize`).

A changed mesh is written as a file of its own (<id>.cleared.glb) and v3's item points to it; the file its source wrote
is never changed, so running this again changes nothing. skullbase_v3_endonasal.py (the last of v3's steps to write its
manifest) runs this and then skullbase_v3_junctions.py, which joins the cleared files; on their own, run this and then
that.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from glb import TRIANGLES, read_glb_full, write_glb  # noqa: E402
import vessel_end as VE  # noqa: E402
import vessel_route as VR  # noqa: E402

DATA = ROOT / "data" / "build"
GEN = ROOT.parent / "src" / "data" / "generated"
STEM = ["Medulla oblongata", "Pons", "Midbrain"]
CEREBELLUM = ["Cerebellar hemisphere", "Vermis", "Tonsil of cerebellum"]
SHAPES = ("rest", "telovelar", "retrosigmoid", "farLateral", "farLateralBack")
HINDBRAIN_GRID_MM = 0.35  # the whole hindbrain rasterised this fine (the brainstem alone at GRID_MM)
CEREBELLUM_IN_MM = 0.3    # a fitted course's surface point counts as inside the cerebellum from this deep ...
CEREBELLUM_SHARE = 0.03   # ... and at most this share of its surface may be, in any pose,
CEREBELLUM_MM = 1.0       # ... none deeper than this (until November 2026: 25 % of it touching, up to 4 mm, allowed as
#                         # "in its fissures"; measured with the lobules filled together, which undercounted)
CLEAR_MM = 0.3          # an artery's clearance off the brainstem
GRID_MM = 0.2           # the brainstem rasterised this fine to find what lies in it
LIFT_SIGMA_MM = 1.5     # a fitted course lifted with its neighbours along it (Gaussian)
LIFT_STEP_MM = 1.0      # ... at most this per round
CARVE_BACK_MM = 3.0     # a channel for this CT's own artery: the tissue behind it removed up to this far
ROUNDS = 60
NEAR_MM = 3.0           # an artery's surface point counts for the brainstem's points this close to it
LIFT_NOTE = " Lifted out of the fitted brainstem and cerebellum where this course ran into them, onto their surface (skullbase_v3_clearance.py)."
# the note of the fitted cerebellar arteries, now re-drawn, not lifted (the owner's approved wording, 8 December 2026)
ROUTE_NOTE = (" Where this course ran into the fitted brainstem or cerebellum, that stretch is re-drawn round them, 0.3 mm off"
              " their surface (vessel_route.py); in each shape of the brain it is carried with the cerebellum and re-drawn the"
              " same way.")
CARVE_NOTE = (" Where this CT's own {} lies in it (the fitted template's surface reaching past the artery), a channel is"
              " cut for it: the artery widened by 0.3 mm and the tissue straight behind it removed, the surface meshed again"
              " (skullbase_v3_clearance.py).")
# Vessels that run on down the spinal cord, which this model does not draw: cut where the drawn medulla is cut
# (vessel_end.py; the owner's decision of 17 November 2026, when the far lateral view began to draw the artery)
ENDS_WITH_MEDULLA, END_NOTE, END_PAST_MM = VE.VESSELS, VE.NOTE, VE.PAST_MM
NOTES = ("Lifted out of the fitted brainstem", "Where this CT's own", "Cut where the drawn medulla ends",
         "Where this course ran into the fitted")    # (each note's start)


def by_name(items_list: list) -> dict:
    """The model's own items by name. The tumour views' copies of the brain (skullbase_v3_tumours.py: the same name,
    pushed aside by a tumour, "tumourView") are left out: taken by name, the last copy listed stood in for the
    hindbrain, and the arteries, which do not move with a tumour, were judged against the cerebellum as the
    petroclival meningioma pushes it (the fitted PICA "30 % inside the cerebellum"; against the cerebellum itself 8 %).
    The herniation views' copies (skullbase_v3_herniation.py, "herniationView") are left out alike."""
    return {it["name"]: it for it in items_list if not (it.get("tumourView") or it.get("herniationView"))}


BONE_BOX = ((-80.0, 80.0), (-110.0, 60.0), (-60.0, 45.0))   # where vessels and nerves are measured against the drawn bone (frame mm)
BONE_IN_MM = 0.25         # a surface vertex counts as in the bone from this deep under its surface
BONE_SHARE = 0.05         # a fitted course that runs on the brain or on the bone: at most this share of its surface in bone
# the fitted courses that lie on the hindbrain or on the bone's inner surface (none passes through a foramen)
OFF_BONE = ("Anterior inferior cerebellar artery", "Superior cerebellar artery (fitted course)",
            "Posterior inferior cerebellar artery (fitted course)", "Medial pontine branches of basilar artery",
            "Lateral pontine branches of basilar artery", "Anterior spinal artery", "Superior petrosal sinus", "Inferior petrosal sinus")
# the nerves the skull is carved round (skullbase_v3_skull.CLEAR_COURSES, with the petrosal sinuses above): out of it too
CARVED = ("Maxillary nerve (V2)", "Abducens nerve (VI)", "Oculomotor nerve (III)")


class DrawnBone:
    """How deep each point lies inside the bone the model shows (mm; 0 outside it): v3's skull (skullbase_v3_skull.py,
    skull_bone.npz, its field smoothed and at its surface level as the surface is taken from it) over BONE_BOX; before
    that is built, the CT's bone as Skull base v2 draws it (skullbase_v3_endonasal.ct_grid). The nerves are routed
    through, and the fitted vessels were checked against, the routing's bone mask, which is thinner than the surface
    drawn from it: measured against the mask a nerve "crossed 0.0 mm of bone" while 14 to 21 mm of it lay under the
    drawn surface (the audit of November 2026, findings MB-04 to MB-06). v3's skull is fuller again than v2's surface
    (its CT bone softened and rescaled so thin plates keep their surface): against v2's, V2 lay 37 to 49 % under the
    bone, against the skull shown 49 to 71 %."""

    def __init__(self):
        import nibabel as nib
        import skullbase_ct as K
        self._apply = nib.affines.apply_affine
        sk = DATA / "skullbase-v3" / "skull_bone.npz"
        if sk.exists():
            c = np.load(sk)
            a = c["a"]
            corners = np.array([[x, y, z] for x in BONE_BOX[0] for y in BONE_BOX[1] for z in BONE_BOX[2]])
            ijk = self._apply(np.linalg.inv(a), corners)
            lo = np.maximum(np.floor(ijk.min(0)).astype(int) - 2, 0)
            hi = np.minimum(np.ceil(ijk.max(0)).astype(int) + 3, c["b"].shape)
            sm = ndimage.gaussian_filter(c["b"][tuple(slice(x, y) for x, y in zip(lo, hi))].astype(np.float32), 0.6)
            self.depth = (ndimage.distance_transform_edt(sm >= K.SURFACE_LEVEL) * K.GRID_MM).astype(np.float32)
            a_crop = a.copy()
            a_crop[:3, 3] = self._apply(a, lo)
            self.inv = np.linalg.inv(a_crop)
            self.source = "v3's skull"
            return
        import skullbase_v3_endonasal as ENDO
        g = ENDO.ct_grid(BONE_BOX)
        self.depth = (ndimage.distance_transform_edt(g["bone"] >= ENDO.FIELD_ISO) * ENDO.GRID_MM).astype(np.float32)
        self.inv = np.linalg.inv(g["a_crop"])
        self.source = "the CT's bone (v2's surface)"

    def __call__(self, P: np.ndarray) -> np.ndarray:
        return ndimage.map_coordinates(self.depth, self._apply(self.inv, P).T, order=1, mode="constant", cval=0.0)


def bone_contact(items_list: list) -> dict:
    """Every vessel and nerve as shown, against the drawn bone: {name: {side: {"share": of its surface vertices more
    than BONE_IN_MM inside it, "deepestMm"}}} (at rest). A vessel skullbase_v3_junctions.py has joined to the sinuses it
    drains to is measured as it was before (its junctions pass through the bone's openings), so this gives the same
    whether or not the junctions have run."""
    bone = DrawnBone()
    print("drawn bone:", bone.source)
    out = {}
    for it in items_list:
        if it.get("category") not in ("artery", "vein", "nerve") or it.get("tumourView") or it.get("herniationView") or it.get("approach"):
            continue
        f = DATA / (it.get("joinedFrom") or it["file"]).replace("assets/", "")
        if not f.exists():
            continue
        for s, nd in read_glb_full(f).items():
            d = bone(nd["positions"])
            out.setdefault(it["name"], {})[s] = {"share": round(float((d > BONE_IN_MM).mean()), 3), "deepestMm": round(float(d.max()), 1)}
    return out


def record_bone_contact() -> dict:
    """bone_contact of the nerves and vessels as the manifest now shows them, into the fit report (sbv3-fit.json's
    "drawnBone": the Methods page's table and the validator read it). This step's own run measures the nerves before
    skullbase_v3_roots.py cuts them at the brainstem and skullbase_v3_chiasm.py ends the optic nerves in the chiasm, so
    the last of those, the chiasm step, measures them again (until December 2026 it did not: the table gave II, III, IV
    and VII to XII as they were before those steps, X on the left 16 % where the nerve shown has 19 %)."""
    contact = bone_contact(json.loads((GEN / "sbv3-manifest.json").read_text())["structures"])
    fp = GEN / "sbv3-fit.json"
    if fp.exists():
        fit = json.loads(fp.read_text())
        fit["drawnBone"] = contact
        fp.write_text(json.dumps(fit, indent=1))
    return contact


def bone_check(contact: dict) -> list[tuple[bool, str]]:
    """The fitted courses that run on the hindbrain or on the bone (OFF_BONE), and the nerves the skull is carved round
    (CARVED: this fails when they have moved since skullbase_v3_skull.py carved it): out of the drawn bone."""
    out = []
    for name in OFF_BONE + CARVED:
        for s, c in contact.get(name, {}).items():
            out.append((c["share"] <= BONE_SHARE, f"{name} {s}: {100 * c['share']:.0f} % of its surface in the drawn bone (up to {c['deepestMm']} mm)"))
    return out


def source_of(item: dict) -> str:
    """The file its source wrote, before this step cleared it or skullbase_v3_junctions.py joined it."""
    return item.get("clearedFrom") or item.get("joinedFrom") or item["file"]


def file_of(item: dict) -> Path:
    return DATA / source_of(item).replace("assets/", "")


def cleared(item: dict, nodes: dict, note: str) -> None:
    """Write a cleared mesh as its own file and point the item to it (skullbase_v3_junctions.py, after this, joins it
    from there)."""
    src = source_of(item)
    item["clearedFrom"] = src
    item.pop("joinedFrom", None)
    item["file"] = f"assets/skullbase-v3/{item['id']}.cleared.glb"
    write(DATA / item["file"].replace("assets/", ""), nodes, item["id"])
    base = item["derivation"].split(" Joined ")[0]
    if note not in base:
        base += note
    item["derivation"] = base


def shown(item: dict) -> Path:
    """The file the viewer shows."""
    return DATA / item["file"].replace("assets/", "")


def medulla_end(by: dict) -> tuple[np.ndarray, np.ndarray, dict]:
    """The drawn medulla's cut end (vessel_end.end_plane), on the file its source wrote: the cut is not carved."""
    return VE.end_plane(read_glb_full(file_of(by["Medulla oblongata"])))


def end_at_medulla(item: dict, nodes: dict, by: dict) -> dict | None:
    """Cut a vessel's mesh where the medulla is cut (in place) and put the item's centroid at what is left of it: a
    report, or None if the vessel does not reach the cut (as when it has been cut already)."""
    c0, n, plane = medulla_end(by)
    cut = VE.trim(nodes, c0, n)
    if not any(r["pointsPast"] for r in cut.values()):
        return None
    for s, r in cut.items():
        if r["pointsPast"] and s in item.get("centroid", {}):
            item["centroid"][s] = np.round(nodes[s]["positions"].mean(0), 2).tolist()
    return {"cut": plane, **cut}


def normals(P: np.ndarray, T: np.ndarray) -> np.ndarray:
    import vascular_build as VB
    return VB.normals(P, T)


def fill_pieces(P: np.ndarray, T: np.ndarray, lo: np.ndarray, shape: tuple, grid: float) -> np.ndarray:
    """A mesh's inside on a grid: its doubled seam vertices merged, each connected piece (a lobule) filled by parity on
    its own, the pieces OR-ed. Filled together, two lobules that overlap (as fitted, by about 5 ml a side) cancel out
    where they overlap."""
    import trimesh
    from skullbase_brain import fill
    out = np.zeros(shape, bool)
    for piece in trimesh.Trimesh(P, np.asarray(T).reshape(-1, 3), process=True).split(only_watertight=False):
        v, f = np.asarray(piece.vertices), np.asarray(piece.faces)
        a = np.maximum(np.floor((v.min(0) - lo) / grid).astype(int) - 1, 0)
        b = np.minimum(np.ceil((v.max(0) - lo) / grid).astype(int) + 2, np.array(shape))
        if (b <= a).any():
            continue
        out[a[0]:b[0], a[1]:b[1], a[2]:b[2]] |= fill(v, f, lo + a * grid, tuple(b - a), grid)
    return out


class Solid:
    """The brainstem (or the hindbrain) rasterised (each part, each half, each lobule on its own: their fills are
    OR-ed, fill_pieces): depth inside it, and its surface's outward normals."""

    def __init__(self, parts: list[tuple[np.ndarray, np.ndarray]], grid: float = GRID_MM):
        self.grid = grid
        allv = np.vstack([P for P, _ in parts])
        self.lo = allv.min(0) - 3
        self.shape = tuple(np.ceil((allv.max(0) + 3 - self.lo) / grid).astype(int) + 1)
        solid = np.zeros(self.shape, bool)
        for P, T in parts:
            solid |= fill_pieces(P, T, self.lo, self.shape, grid)
        dep, near = ndimage.distance_transform_edt(solid, return_indices=True)
        self.dep = (dep * grid).astype(np.float32)
        self.near = near.astype(np.int32)        # each voxel's nearest voxel outside
        del dep
        self.surf = allv
        self.nrm = np.vstack([normals(P, T) for P, T in parts])
        self.tree = cKDTree(self.surf)

    def depth(self, Q: np.ndarray) -> np.ndarray:
        ijk = np.rint((Q - self.lo) / self.grid).astype(int)
        ok = (ijk >= 0).all(1) & (ijk < np.array(self.shape)).all(1)
        d = np.zeros(len(Q))
        d[ok] = self.dep[tuple(ijk[ok].T)]
        return d

    def outward(self, Q: np.ndarray, k: int = 8) -> np.ndarray:
        """Towards the nearest open space: inside, straight to the nearest voxel outside (the shortest way out);
        outside, the surface's normals near it."""
        _, j = self.tree.query(Q, k)
        n = self.nrm[j].mean(1)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        ijk = np.rint((Q - self.lo) / self.grid).astype(int)
        ok = (ijk >= 0).all(1) & (ijk < np.array(self.shape)).all(1) & (self.depth(Q) > 0)
        out = self.lo + self.near[(slice(None),) + tuple(ijk[ok].T)].T * self.grid
        v = out - Q[ok]
        ln = np.linalg.norm(v, axis=1)
        n[np.nonzero(ok)[0][ln > 1e-6]] = v[ln > 1e-6] / ln[ln > 1e-6, None]
        return n


def states(nd: dict) -> list[np.ndarray]:
    """A mesh's positions at rest and in each of its shapes."""
    return [nd["positions"]] + [nd["positions"] + t["positions"] for t in nd["targets"]]


def shaped(nd: dict, shape: str) -> np.ndarray:
    """A mesh's positions in one shape of the brain (at rest if it has no such shape)."""
    for t in nd["targets"]:
        if t["name"] == shape:
            return nd["positions"] + t["positions"]
    return nd["positions"]


def hindbrain(by: dict, pick=None) -> dict:
    """The fitted brainstem and cerebellum rasterised in each shape of the brain: {shape: Solid}."""
    pick = pick or file_of
    parts = [read_glb_full(pick(by[n])) for n in STEM + CEREBELLUM if n in by]
    return {sh: Solid([(shaped(nd, sh), nd["indices"]) for p in parts for nd in p.values()], HINDBRAIN_GRID_MM) for sh in SHAPES}


def write(path: Path, nodes: dict, vid: str) -> None:
    out = []
    for s, nd in nodes.items():
        node = {"name": s, "positions": nd["positions"], "normals": normals(nd["positions"], nd["indices"]),
                "indices": nd["indices"], "mode": TRIANGLES}
        if nd["targets"]:
            node["targets"] = [{"name": t["name"], "positions": t["positions"],
                                "normals": t["normals"] if t["normals"] is not None else np.zeros_like(nd["positions"])}
                               for t in nd["targets"]]
        out.append(node)
    write_glb(path, out, {"id": vid})


def lift(art: dict, solids: dict) -> int:
    """Lift a fitted course's points out of the hindbrain (in each shape, against the hindbrain in that shape) with their
    neighbours; returns how many were inside."""
    first = 0
    for nd in art.values():
        P = nd["positions"].copy()
        tree = cKDTree(P)
        for _ in range(ROUNDS):
            # the deepest of its shapes, and the way out there
            dep, way = np.zeros(len(P)), np.zeros((len(P), 3))
            for sh, solid in solids.items():
                Q = shaped(nd, sh) - nd["positions"] + P
                d = solid.depth(Q)
                deeper = d > dep
                if deeper.any():
                    dep[deeper] = d[deeper]
                    way[deeper] = solid.outward(Q[deeper])
            ins = np.nonzero(dep > 0)[0]
            if not len(ins):
                break
            first = max(first, len(ins))
            need, vec = np.zeros(len(P)), np.zeros((len(P), 3))
            for i, near in zip(ins, tree.query_ball_point(P[ins], 3 * LIFT_SIGMA_MM)):
                near = np.asarray(near, int)
                w = (dep[i] + CLEAR_MM) * np.exp(-np.linalg.norm(P[near] - P[i], axis=1) ** 2 / (2 * LIFT_SIGMA_MM ** 2))
                more = w > need[near]
                need[near[more]] = w[more]
                vec[near[more]] = way[i]
            k = need > 1e-3
            P[k] += vec[k] * np.minimum(need[k], LIFT_STEP_MM)[:, None]
        nd["positions"] = P
    return first


class Field:
    """A solid's signed distance (mm, positive outside, smoothed a little) and its gradient on the solid's grid, with
    the drawn bone counted as solid too: a course pushed out of the hindbrain goes into the space between it and the
    bone, not into the bone (lifted along the nearest way out, the PICA's branches went 11 % into it, and the push did
    not settle: points between overlapping lobules were sent one way and then the other)."""

    def __init__(self, solid: "Solid", bone: "DrawnBone | None" = None):
        mask = solid.dep > 0
        if bone is not None:
            ii, jj = np.meshgrid(np.arange(mask.shape[0]), np.arange(mask.shape[1]), indexing="ij")
            for k in range(mask.shape[2]):
                P = solid.lo + np.c_[ii.ravel(), jj.ravel(), np.full(ii.size, k)] * solid.grid
                mask[:, :, k] |= (bone(P) > 0).reshape(ii.shape)
        sd = (ndimage.distance_transform_edt(~mask) - ndimage.distance_transform_edt(mask)) * solid.grid
        self.sd = ndimage.gaussian_filter(sd.astype(np.float32), 1.0)
        self.grad = [np.gradient(self.sd, solid.grid, axis=k).astype(np.float32) for k in range(3)]
        self.lo, self.grid = solid.lo, solid.grid

    def at(self, F: np.ndarray, X: np.ndarray) -> np.ndarray:
        return ndimage.map_coordinates(F, ((X - self.lo) / self.grid).T, order=1, mode="nearest")


def push_out(Q: np.ndarray, field: Field, A, deg, goal: np.ndarray | float = None) -> np.ndarray:
    """A course's surface points (Q) pushed out of a field to `goal` (PUSH_GAP_MM; per point) along its gradient, each
    round's push spread over the course's own mesh (A: its adjacency; a cross-section moves as one; a point's push may
    only grow). Returns the displacement."""
    goal = PUSH_GAP_MM if goal is None else goal
    Dp = np.zeros_like(Q)
    for _ in range(PUSH_ROUNDS):
        X = Q + Dp
        s_ = field.at(field.sd, X)
        bad = s_ < goal
        if not bad.any():
            break
        g = np.stack([field.at(field.grad[k], X) for k in range(3)], 1)
        g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
        step = np.zeros_like(Q)
        step[bad] = ((goal - s_)[bad] + 0.05)[:, None] * g[bad]
        for _ in range(PUSH_SMOOTH):
            sm = (A @ step) / deg
            step = np.where((np.linalg.norm(sm, axis=1) >= np.linalg.norm(step, axis=1))[:, None], sm, step)
        Dp = Dp + step
    return Dp


def lift_posed(art: dict, fields: dict) -> dict:
    """A fitted course pushed out of the hindbrain (brainstem and cerebellum, the drawn bone kept to as well) pose by
    pose: at rest against it at rest, then in each of the brain's shapes its pose there (its own shape, or at rest if it
    has none) against the hindbrain as that shape poses it, the push kept as its shape (made where it had none and the
    push moves it). Returns {pose: points inside at first}."""
    import scipy.sparse as sp
    import brain_deform as BD
    out = {}
    for nd in art.values():
        T = np.asarray(nd["indices"]).reshape(-1, 3)
        A = BD.adjacency(T, len(nd["positions"])) + sp.identity(len(nd["positions"]))
        deg = np.asarray(A.sum(1)).ravel()[:, None]
        P = nd["positions"]
        out["rest"] = max(out.get("rest", 0), int((fields["rest"].at(fields["rest"].sd, P) < 0).sum()))
        P0 = P + push_out(P, fields["rest"], A, deg)
        nd["positions"] = P0
        # (in a shape, a point is pushed no further out than it came at rest: where no room was found at rest, between
        # the cerebellum and the bone, the shapes that leave that side as it is would push it on, a little each)
        goal = np.minimum(PUSH_GAP_MM, fields["rest"].at(fields["rest"].sd, P0))
        n0 = normals(P0, nd["indices"])
        tg = {t["name"]: t for t in nd["targets"]}
        for sh in SHAPES[1:]:
            Q = P0 + (tg[sh]["positions"] if sh in tg else 0)
            out[sh] = max(out.get(sh, 0), int((fields[sh].at(fields[sh].sd, Q) < 0).sum()))
            Q = Q + push_out(Q, fields[sh], A, deg, goal)
            d = Q - P0
            if sh in tg:
                tg[sh]["positions"], tg[sh]["normals"] = d, normals(Q, nd["indices"]) - n0
            elif np.abs(d).max() > 1e-3:
                nd["targets"].append({"name": sh, "positions": d, "normals": normals(Q, nd["indices"]) - n0})
        order = {sh: i for i, sh in enumerate(SHAPES)}
        nd["targets"].sort(key=lambda t: order.get(t["name"], 99))
    return out


PUSH_GAP_MM = 0.2         # a course's surface pushed this far out of the hindbrain and the drawn bone
PUSH_ROUNDS = 120         # (40 until the hindbrain was fitted round the fourth ventricle: the AICA under the lifted far-lateral cerebellum needed more)
PUSH_SMOOTH = 6


def carve(stem: dict, arteries: list[dict]) -> dict:
    """A brainstem part with this CT's own arteries carved out of it (rasterised at GRID_MM): each artery, in every shape,
    widened by CLEAR_MM, and the part's tissue straight behind it (posteriorly, its loops lying on the back of the
    medulla) up to CARVE_BACK_MM, so that it lies in an open channel; the part meshed again (marching cubes, smoothed,
    decimated to its own size), each half (left and right of the midline) on its own, closed. Returns the new nodes, or {} if nothing to do."""
    import trimesh
    from skimage.measure import marching_cubes
    from skullbase_brain import fill
    parts = [(nd["positions"], nd["indices"]) for nd in stem.values()]
    allv = np.vstack([P for P, _ in parts])
    lo = allv.min(0) - 2
    shape = tuple(np.ceil((allv.max(0) + 2 - lo) / GRID_MM).astype(int) + 1)
    solid = np.zeros(shape, bool)
    for P, T in parts:
        solid |= fill(P, T, lo, shape, GRID_MM)
    # the artery (each shape) widened by CLEAR_MM, among the part's voxels: inside it or within CLEAR_MM of its surface
    # (signed along its nearest surface point's normal)
    A = np.vstack([Q for a in arteries for nd in a.values() for Q in states(nd)])
    NA = np.vstack([normals(nd["positions"], nd["indices"]) for a in arteries for nd in a.values() for _ in states(nd)])
    tree = cKDTree(A)
    idx = np.argwhere(solid)
    X = lo + idx * GRID_MM
    d, j = tree.query(X, distance_upper_bound=NEAR_MM)
    near = np.isfinite(d)
    sd = np.full(len(X), np.inf)
    sd[near] = ((X[near] - A[j[near]]) * NA[j[near]]).sum(1)
    art = np.zeros(shape, bool)
    art[tuple(idx[sd < CLEAR_MM].T)] = True
    layer = art & solid
    if not layer.any():
        return {}
    cut = layer.copy()
    for _ in range(int(round(CARVE_BACK_MM / GRID_MM))):       # (y index down is posterior)
        layer = np.roll(layer, -1, axis=1) & solid
        layer[:, -1, :] = False
        if not layer.any():
            break
        cut |= layer
    kept = solid & ~cut
    xs = lo[0] + np.arange(shape[0]) * GRID_MM
    target = sum(len(T) for _, T in parts) // 2
    out = {}
    for name, half in (("L", xs < 0), ("R", xs >= 0)):      # each half meshed on its own: closed, flat at the midline
        vol = np.where(half[:, None, None], kept, False).astype(np.float32)
        v, f, _, _ = marching_cubes(np.pad(ndimage.gaussian_filter(vol, 0.7), 1), 0.5, spacing=(GRID_MM,) * 3)
        m = trimesh.Trimesh(v + lo - GRID_MM, f[:, ::-1], process=True)
        trimesh.smoothing.filter_taubin(m, iterations=10)
        if len(m.faces) > target:
            m = m.simplify_quadric_decimation(face_count=target)
        if m.volume < 0:
            m.invert()
        out[name] = {"positions": np.asarray(m.vertices), "indices": np.asarray(m.faces), "targets": []}
    return out


def clear(items_list: list) -> dict:
    """Clear the arteries in v3's item list off its brainstem (cleared files written, items pointed to them, cards
    noted): a report. Starts again from each item's source (a cleared item back to its source first)."""
    for it in items_list:
        if it.get("clearedFrom"):
            it["file"] = it.pop("clearedFrom")
            it.pop("joinedFrom", None)
            it["derivation"] = " ".join(p for p in it["derivation"].split(" Joined ")[0].split("  ") if p)
            for note in NOTES:
                if note in it["derivation"]:
                    it["derivation"] = it["derivation"][:it["derivation"].index(" " + note)]
    by = by_name(items_list)
    stem = [read_glb_full(file_of(by[n])) for n in STEM if n in by]
    solid = Solid([(nd["positions"], nd["indices"]) for s in stem for nd in s.values()])
    stem_solids = {sh: solid for sh in SHAPES}    # (the brainstem does not move; each of an artery's shapes against it)
    hind = hindbrain(by)                          # (the brainstem and the cerebellum, in each shape of the brain)
    bone = DrawnBone()
    fields = {sh: Field(sol, bone) for sh, sol in hind.items()}
    report, own, routed = {}, [], []
    for it in items_list:
        if it.get("category") != "artery" or it.get("tumourView") or it.get("herniationView"):     # (a tumour or herniation view's copy is made later, from the cleared file)
            continue
        if it["name"] in VR.ROUTED:               # (re-drawn upstream: only the safety net, below)
            routed.append(it)
            continue
        nodes = read_glb_full(file_of(it))
        fitted = it.get("fitted") or it.get("dataset") == "fitted"
        if not fitted:
            if any((solid.depth(Q) > 0).any() for nd in nodes.values() for Q in states(nd)):
                own.append((it, nodes))           # this CT's own: the brainstem gives way (below)
            continue
        runs_in = any((hind[sh].depth(shaped(nd, sh)) > 0).any() for sh in SHAPES for nd in nodes.values())
        ends = it["name"] in ENDS_WITH_MEDULLA
        if not runs_in and not ends:
            continue
        note, rep = "", {}
        if runs_in:
            rest = {s: nd["positions"].copy() for s, nd in nodes.items()}
            n = lift(nodes, stem_solids)
            posed = lift_posed(nodes, fields)
            moved = max(float(np.linalg.norm(nodes[s]["positions"] - rest[s], axis=1).max()) for s in nodes)
            note = LIFT_NOTE
            rep = {"insidePoints": n, "insideHindbrainPoints": posed, "movedMm": round(moved, 2),
                   "shapes": sorted({t["name"] for nd in nodes.values() for t in nd["targets"]})}
        if ends:                                  # (after the lift: the vessel as it lies on the brainstem)
            cut = end_at_medulla(it, nodes, by)
            if cut:
                note += END_NOTE
                rep["endsWithMedulla"] = cut
        if note:
            cleared(it, nodes, note)
            report[it["name"]] = rep
    report.update(safety_net(routed, hind))
    for name in STEM:
        if name not in by or not own:
            continue
        sit = by[name]
        new = carve(read_glb_full(file_of(sit)), [nodes for _, nodes in own])
        if new:
            cleared(sit, new, CARVE_NOTE.format(", ".join(it["name"].lower() for it, _ in own)))
            report[name] = {"carvedFor": [it["name"] for it, _ in own], "points": sum(len(nd["positions"]) for nd in new.values())}
    return report


# ---------------------------------------------------------------- the routed courses (vessel_route.py)
# the routed courses' check, in every shape of the brain (route_check): the shape the push of November 2026 broke
ROUTE_FLAT_MAX = 0.01      # at most this share of a course's surface flat (vessel_route.shape_measures; as built 0)
ROUTE_EDGE_MAX_MM = 3.0    # its longest edge (the owner's allowance of December 2026; a pose stretches a tube a little)
ROUTE_ROUND_MIN = 0.6      # the 10th percentile of its cross-sections' roundness (an eight-sided tube: 0.68)
ROUTE_BONE_MAX = 0.05      # at most this share of its surface more than BONE_IN_MM inside the drawn bone
# the one accepted exception (December 2026: recommended to the owner with the numbers, who gave the go-ahead for
# the build without choosing otherwise): in the far lateral view's backward retraction the right
# cerebellum is drawn against the occipital bone's inner table (the room left between them where the PICA's branches lie
# on its back: a median 0.57 mm, the tube 0.9 to 1.6 mm thick), so about a quarter of the right PICA's fitted course
# lies in the bone's inner table there (as built, December 2026: 25.0 % of its vertices more than BONE_IN_MM in the bone,
# up to 2.3 mm deep; the scratch build's 24.3 %, up to 2.8 mm, had 0.2 % past the bone, none in the craniectomy's opening). Accepted as drawn hidden in the bone; the check still prints its value.
ROUTE_BONE_EXCEPT = {("Posterior inferior cerebellar artery (fitted course)", "R", "farLateralBack"): 0.30}
ROUTE_REPORT: dict = {}    # (routed_report's last result: main puts it into the fit report)


def safety_net(routed: list, hind: dict) -> dict:
    """The routed courses (re-drawn upstream at rest and in each shape) given the safety net only: in each shape their
    tube's cross-sections moved whole out of the hindbrain as that shape poses it, to PUSH_GAP_MM, at most
    vessel_route.NET_CAP_MM (vessel_route.push_stations; no lift(), no push_out: they squashed and tore these tubes).
    In a shape, the stations the shape does not touch (skullbase_v3.py's route report: vessel_route.route_poses) keep
    the rest net's move exactly, so the shape there stays zero; the touched ones are netted from there.
    Written as cleared files; returns {name: {side: {shape: the largest move, mm}}}."""
    if not routed:
        return {}
    import json as _json
    route = _json.loads((DATA / "skullbase-v3" / "route.json").read_text())
    srcs = {it["id"]: read_glb_full(file_of(it)) for it in routed}
    tbs = {(i, s): VR.stations(nd["positions"], nd["indices"]) for i, nodes in srcs.items() for s, nd in nodes.items()}
    netted, rest_moves, rep = {}, {}, {}
    for sh in ("rest",) + tuple(x for x in SHAPES if x != "rest"):
        field = Field(hind[sh], None)
        for it in routed:
            for s, nd in srcs[it["id"]].items():
                tg = {t["name"]: t["positions"] for t in nd["targets"]}
                Q = nd["positions"] + (tg[sh] if sh != "rest" else 0)
                tb = tbs[(it["id"], s)]
                if sh == "rest":
                    M = VR.push_stations(Q, field, tb, PUSH_GAP_MM, station_moves=True)
                    rest_moves[(it["id"], s)] = M
                else:
                    touched = VR.from_ranges(route[it["name"]][s]["touched"][sh], len(tb["cl"]))
                    M = VR.push_stations(Q, field, tb, PUSH_GAP_MM, rest_moved=rest_moves[(it["id"], s)], frozen=~touched,
                                         station_moves=True)
                D = M[tb["st"]]
                netted.setdefault((it["id"], s), {})[sh] = Q + D
                rep.setdefault(it["name"], {}).setdefault(s, {})[sh] = round(float(np.linalg.norm(D, axis=1).max()), 2)
        del field
    for it in routed:
        nodes = {}
        for s, nd in srcs[it["id"]].items():
            N = netted[(it["id"], s)]
            n0 = normals(N["rest"], nd["indices"])
            nodes[s] = {"positions": N["rest"], "indices": nd["indices"],
                        "targets": [{"name": t["name"], "positions": N[t["name"]] - N["rest"],
                                     "normals": normals(N[t["name"]], nd["indices"]) - n0} for t in nd["targets"]]}
        cleared(it, nodes, ROUTE_NOTE)
    return {k: {"safetyNetMaxMm": v} for k, v in rep.items()}


def routed_report(by: dict, solids: dict) -> dict:
    """Each routed course as shown, per side and shape: its shape (vessel_route.shape_measures), its share more than
    CEREBELLUM_IN_MM inside the hindbrain as that shape poses it and how deep, its share in the drawn bone, and half way
    along the shape's slider (the tube and the hindbrain each blended half way, as the viewer's morphs blend them) how
    much lies in the hindbrain; with the upstream route report (route.json: how far each course moved from the step's
    unrouted line, and in each shape from the carried line)."""
    import json as _json
    route = DATA / "skullbase-v3" / "route.json"
    route = _json.loads(route.read_text()) if route.exists() else {}
    bone = DrawnBone()
    parts = [read_glb_full(shown(by[n])) for n in STEM + CEREBELLUM if n in by]
    out = {}
    # (the course as routed and netted: where skullbase_v3_junctions.py has since joined it to this CT's own artery, the
    # file it joined, not the joined one, whose drawn joining segment is that step's and checked there)
    tubes = {n: read_glb_full(DATA / (by[n].get("joinedFrom") or by[n]["file"]).replace("assets/", "")) for n in VR.ROUTED if n in by}
    for sh in SHAPES:
        half = None
        if sh != "rest":
            half = Solid([(nd["positions"] + 0.5 * {t["name"]: t["positions"] for t in nd["targets"]}.get(sh, 0), nd["indices"])
                          for p in parts for nd in p.values()], HINDBRAIN_GRID_MM)
        for n, nodes in tubes.items():
            for s, nd in nodes.items():
                tg = {t["name"]: t["positions"] for t in nd["targets"]}
                P = shaped(nd, sh)
                d, b = solids[sh].depth(P), bone(P)
                row = {**VR.shape_measures(P, nd["indices"]),
                       "hindbrainShareOver03": round(float((d > CEREBELLUM_IN_MM).mean()), 4), "hindbrainDeepestMm": round(float(d.max()), 2),
                       "boneShare": round(float((b > BONE_IN_MM).mean()), 4), "boneDeepestMm": round(float(b.max()), 2)}
                if half is not None:
                    dh = half.depth(nd["positions"] + 0.5 * tg.get(sh, 0))
                    row["halfWay"] = {"shareOver03": round(float((dh > CEREBELLUM_IN_MM).mean()), 4), "deepestMm": round(float(dh.max()), 2)}
                out.setdefault(n, {}).setdefault(s, {})[sh] = row
        del half
    for n in out:
        for s in out[n]:
            r = route.get(n, {}).get(s, {})
            out[n][s]["movedFromUnroutedLine"] = r.get("movedFromUnrouted")
            for sh, dep in (r.get("poses") or {}).items():
                out[n][s][sh].update(dep)
    return out


def route_check(rep: dict) -> list[tuple[bool, str]]:
    """The routed courses in every shape: flat share, longest edge, roundness, degenerate faces, share in the bone."""
    out = []
    for n, sides in rep.items():
        for s, shapes in sides.items():
            for sh, m in shapes.items():
                if not isinstance(m, dict) or "flatShare" not in m:
                    continue
                bone_max = ROUTE_BONE_EXCEPT.get((n, s, sh), ROUTE_BONE_MAX)
                ok = (m["flatShare"] < ROUTE_FLAT_MAX and m["longestEdgeMm"] <= ROUTE_EDGE_MAX_MM and m["p10Roundness"] >= ROUTE_ROUND_MIN
                      and m["degenerateFaces"] == 0 and m["boneShare"] <= bone_max)
                out.append((ok, f"{n} {s} {sh}: flat {100 * m['flatShare']:.2f} %, longest edge {m['longestEdgeMm']} mm, roundness "
                                f"{m['p10Roundness']}, {m['degenerateFaces']} degenerate faces, {100 * m['boneShare']:.1f} % in bone"
                                + (" (the accepted exception)" if (n, s, sh) in ROUTE_BONE_EXCEPT else "")))
    return out


def check(items_list: list) -> list[tuple[bool, str]]:
    """For skullbase_v3.py's validation: no artery's surface more than CLEAR_MM inside the brainstem, in any shape; no
    fitted course's inside the cerebellum either."""
    by = by_name(items_list)
    stem = [read_glb_full(shown(by[n])) for n in STEM if n in by]
    solid = Solid([(nd["positions"], nd["indices"]) for s in stem for nd in s.values()])
    solids = hindbrain(by, shown)
    out = []
    for it in items_list:
        if it.get("category") != "artery" or it.get("tumourView") or it.get("herniationView"):     # (a tumour or herniation view's copy is made later, from the cleared file)
            continue
        nodes = read_glb_full(shown(it))
        worst = max(float(solid.depth(Q).max()) for nd in nodes.values() for Q in states(nd))
        out.append((worst <= CLEAR_MM + GRID_MM, f"{it['name']}: {worst:.1f} mm inside the brainstem"))
        if it.get("fitted") or it.get("dataset") == "fitted":
            # on the cerebellum or in its fissures (the template's narrow slits, where its branches lie: the tube's wall
            # may touch their sides), not through it
            # (in its own shapes: a vessel that does not move with the cerebellum is judged at rest)
            # (in every shape of the brain: one that does not move with it is judged there at rest, as it is drawn)
            d = [sd.depth(shaped(nd, sh)) for sh, sd in solids.items() for nd in nodes.values()]
            share = max(float((x > CEREBELLUM_IN_MM).mean()) for x in d)
            w2 = max(float(x.max()) for x in d)
            out.append((share <= CEREBELLUM_SHARE and w2 <= CEREBELLUM_MM,
                        f"{it['name']}: {100 * share:.1f} % of it more than {CEREBELLUM_IN_MM} mm, up to {w2:.1f} mm, inside the cerebellum"))
    ROUTE_REPORT.clear()
    ROUTE_REPORT.update(routed_report(by, solids))
    return out + route_check(ROUTE_REPORT) + end_check(by)


def end_check(by: dict) -> list[tuple[bool, str]]:
    """None of a vessel of ENDS_WITH_MEDULLA lies past the medulla's cut end, in any of its shapes."""
    c0, n, _ = medulla_end(by)
    out = []
    for name in ENDS_WITH_MEDULLA:
        if name in by:
            past = max(float(((Q - c0) @ n).max()) for nd in read_glb_full(shown(by[name])).values() for Q in states(nd))
            out.append((past <= END_PAST_MM, f"{name}: {max(past, 0.0):.1f} mm past the medulla's cut end"))
    return out


def record_ends(rep: dict) -> None:
    """The cut at the medulla's end, as its own entry in the modification record: per vessel the cut's plane and, per
    half, how far the vessel ran past it."""
    from modifications import record
    record("sbv3", "skullbase_v3_ends", "a vessel that runs on down the spinal cord, which the model does not draw, cut where the drawn medulla is cut",
           list(rep), {"vessels": list(ENDS_WITH_MEDULLA), "pastMm": END_PAST_MM}, rep,
           {"check": "skullbase_v3_clearance.check: none of it past the medulla's cut end"})


def ends_only() -> int:
    """Only the cut at the medulla's end, on the files as they are shown (a full run makes the same cut; run again,
    this changes nothing). For a model whose other clearances stand."""
    p = GEN / "sbv3-manifest.json"
    m = json.loads(p.read_text())
    by = by_name(m["structures"])
    rep = {}
    for name in ENDS_WITH_MEDULLA:
        it = by[name]
        if it.get("joinedFrom"):
            raise SystemExit(f"{name}: joined by skullbase_v3_junctions.py; run the clearance in full, then the junctions")
        nodes = read_glb_full(shown(it))
        cut = end_at_medulla(it, nodes, by)
        if not cut:
            continue
        if it.get("clearedFrom"):                 # (already a file of this step's: written again, its note added)
            write(shown(it), nodes, it["id"])
            if END_NOTE not in it["derivation"]:
                it["derivation"] += END_NOTE
        else:
            cleared(it, nodes, END_NOTE)
        rep[name] = cut
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    print(json.dumps(rep, indent=1) if rep else "nothing past the medulla's cut end")
    if rep:
        record_ends(rep)
    bad = [msg for ok, msg in end_check(by) if not ok]
    print("still past it:", bad or "none")
    return 1 if bad else 0


def main() -> int:
    p = GEN / "sbv3-manifest.json"
    m = json.loads(p.read_text())
    rep = clear(m["structures"])
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    print(rep)
    checks = check(m["structures"])
    # every vessel and nerve against the bone as drawn: into the fit report (measured again after the chiasm step)
    contact = record_bone_contact()
    fp = GEN / "sbv3-fit.json"
    if fp.exists():
        fit = json.loads(fp.read_text())
        fit["routedCourses"] = ROUTE_REPORT
        fp.write_text(json.dumps(fit, indent=1))
    checks += bone_check(contact)
    bad = [msg for ok, msg in checks if not ok]
    print("still inside:", bad or "none")
    from modifications import record
    record("sbv3", "skullbase_v3_clearance", "the fitted arteries lifted off the brainstem (the cerebellar arteries' fitted courses re-drawn round the hindbrain); the brainstem carved for the CT's own",
           list(rep), {"clearMm": CLEAR_MM, "shapes": list(SHAPES), "cerebellumInMm": CEREBELLUM_IN_MM,
                       "cerebellumShare": CEREBELLUM_SHARE, "cerebellumMm": CEREBELLUM_MM},
           rep, {"checks": len(checks), "failed": bad})
    ends = {k: v["endsWithMedulla"] for k, v in rep.items() if "endsWithMedulla" in v}
    if ends:
        record_ends(ends)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(ends_only() if sys.argv[1:] == ["ends"] else main())
