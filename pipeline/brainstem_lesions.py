"""The brainstem syndromes' lesions: four shapes drawn by rule, and what each of them takes (brainstem_build.py lesions).

Weber's, Benedikt's and the Millard-Gubler syndrome are one-sided: the left shape is built, the right is its mirror image.
The locked-in syndrome's is one shape across the midline. None is a patient's lesion: each is laid out by the numbers in
RULES so that it cuts what the syndrome's card names and spares the rest (src/brainstem/syndromes.ts), and the cards say so.

A shape by an outline (`outline`): corner points in the axial plane, its corners rounded by `round`; whole at the height
`zc`, shrinking to nothing at `z0` below and `z1` above as an ellipsoid does; `slope` slides it backwards by so many mm
per mm downwards. A shape by bodies (`bodies`): ellipsoids (centre, half-axes, turn in the axial plane in degrees) melted
into one another over about `melt` mm, the first leaning sideways by `lean` mm per mm above its centre; `medial`: its
inner limit (mm from the midline; so much further out per mm above a height; at most). X is mm from the midline towards
the lesion's side. Then smoothed by SMOOTH_MM and cut UNDER_MM under the brainstem's surface; the largest piece is kept.

What a shape takes is measured on the finished mesh, against every structure of the section but the brainstem's own
parts, the safe entry zones and the arteries (measure): the share of a tract's drawn lines that enter it, of a nucleus's
volume that lies in it, of a nerve's course inside the brainstem. The status:
  taken    at least TAKEN of the lines or of the volume on both sides; of a nerve, every main strand cut across: somewhere
           its whole width (a ring of its tube) lies in the shape
  spared   at most SPARED on both sides
  part     anything between
"""
from __future__ import annotations

import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

import skullbase_v3_clearance as CL
from glb import LINES, TRIANGLES

RULES: dict[str, dict] = {
    # (the corner (1.7, -17) was at 2.0 until the oculomotor nerve was drawn anew: its rostral strand is cut across with 0.3 mm to spare)
    "weber": {"z0": -21.8, "zc": -18.4, "z1": -15.0, "corner": 4.0, "power": 2.2, "round": 3.0,
              "outline": [(2.4, -21.0), (3.4, -24.2), (9.0, -23.2), (15.0, -20.4), (16.4, -15.0), (14.6, -9.5), (9.0, -8.0), (3.0, -12.0), (1.7, -17.0)]},
    "benedikt": {"z0": -21.5, "z1": -5.0, "melt": 4.0, "medial": (0.6, 0.75, -13.0, 3.2), "lean": 0.25,
                 "bodies": [((5.3, -19.3, -11.5), (4.4, 4.9, 7.4), -15.0),      # round the red nucleus and the third nerve
                            ((9.0, -17.7, -16.2), (5.7, 4.6, 4.7), 15.0),       # in the inner part of the cerebral peduncle
                            ((4.0, -17.0, -18.2), (1.8, 1.8, 1.3), 0.0)]},      # under them, for the nerve's lowest strand
    "millard_gubler": {"z0": -50.3, "zc": -44.6, "z1": -38.8, "corner": 3.5, "power": 2.2, "round": 1.3,
                       "outline": [(0.7, -32.4), (6.4, -32.6), (9.0, -37.0), (12.0, -36.8), (13.2, -34.3), (11.5, -26.0), (9.5, -12.0), (0.7, -12.0)]},
    "locked_in": {"midline": True, "z0": -47.0, "zc": -40.0, "z1": -32.6, "corner": 3.5, "power": 2.2, "slope": 0.15, "round": 3.0,
                  "outline": [(0.0, -31.6), (5.5, -32.5), (9.7, -30.5), (12.5, -24.0), (11.0, -12.0), (0.0, -12.0)]},
}
NAMES = {"weber": "Lesion of Weber’s syndrome", "benedikt": "Lesion of Benedikt’s syndrome",
         "millard_gubler": "Lesion of the Millard–Gubler syndrome", "locked_in": "Lesion of the locked-in syndrome"}
STEP_MM = 0.25            # the grid the shapes are drawn on: SolidField's
SMOOTH_MM = 0.5           # the rule's field smoothed by this (a Gaussian's sigma), and the cut shape's by one grid step
UNDER_MM = 0.2            # cut this far under the brainstem's surface ...
UNDER_AT_LEAST_MM = 0.05  # ... and, after the last smoothing, never nearer to it than this
FACES, FACES_MIDLINE = 2400, 3200
TAKEN, SPARED = 0.5, 0.05
MAIN_STRAND_MM = 8.0      # a nerve's tube is a main strand if it runs at least this far inside the brainstem (the oculomotor
                          # nerve's three do, 13 to 14 mm; its twig to the Edinger-Westphal nucleus, 3 mm, does not)
LINE_STEP_MM = 0.2        # the lines are looked at every so many mm
LEFT_OUT = ("surface", "sez", "artery")      # the categories a shape is not measured against ...
PEDUNCLE = "bs_crus"      # ... and the base of the cerebral peduncle: drawn as a feature, but a part of the brainstem's body


# ---------------------------------------------------------------- the rule
def polygon_distance(corners: list[tuple[float, float]], x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Signed distance to a polygon in the plane, negative inside."""
    c = np.asarray(corners, float)
    d, inside = np.full(x.shape, np.inf), np.zeros(x.shape, bool)
    for a, b in zip(c, np.roll(c, -1, 0)):
        e, wx, wy = b - a, x - a[0], y - a[1]
        t = np.clip((wx * e[0] + wy * e[1]) / (e @ e), 0, 1)
        d = np.minimum(d, (wx - t * e[0]) ** 2 + (wy - t * e[1]) ** 2)
        inside ^= ((a[1] > y) != (b[1] > y)) & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
    return np.where(inside, -1, 1) * np.sqrt(d)


def outline_field(r: dict, x: np.ndarray, y: np.ndarray, z: np.ndarray) -> np.ndarray:
    """The field of a shape given by its outline, which is rounded on a fine table and read from it."""
    step, x0, y0 = 0.1, -8.0, -48.0
    gx, gy = np.meshgrid(np.arange(x0, 26, step), np.arange(y0, 2, step), indexing="ij")
    corners = list(r["outline"])
    if r.get("midline"):
        corners += [(-a, b) for a, b in corners[::-1] if a > 0]
    d = polygon_distance(corners, gx, gy)
    # the corners rounded: worn back by `round`, then grown by as much
    i = ndimage.distance_transform_edt(d > -r["round"]) * step
    worn = np.where(i > 0, i - r["round"], -r["round"]) <= 0
    table = (ndimage.distance_transform_edt(~worn) - ndimage.distance_transform_edt(worn)) * step
    up = np.abs(z - r["zc"]) / np.where(z > r["zc"], r["z1"] - r["zc"], r["zc"] - r["z0"])
    y = y - r.get("slope", 0.0) * (z - r["zc"])
    d = ndimage.map_coordinates(table, [((np.abs(x) if r.get("midline") else x) - x0) / step, (y - y0) / step], order=1, mode="nearest")
    f = d + r["corner"] * (1 - np.clip(1 - np.minimum(up, 1) ** r["power"], 0, 1) ** (1 / r["power"]))
    return np.where(up >= 1, np.maximum(f, 0.5), f)


def bodies_field(r: dict, x: np.ndarray, y: np.ndarray, z: np.ndarray) -> np.ndarray:
    """The field of a shape given by its bodies."""
    f = None
    for j, (c, a, turn) in enumerate(r["bodies"]):
        q = np.radians(turn)
        u, v, w = x - c[0] - (r["lean"] * (z - c[2]) if j == 0 else 0), y - c[1], z - c[2]
        u, v = np.cos(q) * u + np.sin(q) * v, -np.sin(q) * u + np.cos(q) * v
        k0 = np.sqrt((u / a[0]) ** 2 + (v / a[1]) ** 2 + (w / a[2]) ** 2)
        d = k0 * (k0 - 1) / (np.sqrt((u / a[0] ** 2) ** 2 + (v / a[1] ** 2) ** 2 + (w / a[2] ** 2) ** 2) + 1e-9)
        if f is None:
            f = d
        else:
            h = np.maximum(r["melt"] - np.abs(f - d), 0) / r["melt"]
            f = np.minimum(f, d) - h * h * r["melt"] / 4
    at, per, above, most = r["medial"]
    return np.maximum(f, np.minimum(at + per * np.maximum(z - above, 0), most) - x)


def largest(f: np.ndarray) -> np.ndarray:
    """A field with only its largest piece (< 0) kept."""
    lab, n = ndimage.label(f < 0)
    if n > 1:
        size = ndimage.sum(f < 0, lab, range(1, n + 1))
        f = np.where((lab != 1 + int(np.argmax(size))) & (f < 0), 0.5, f)
    return f


def shape_mesh(rule: dict, body) -> tuple[np.ndarray, np.ndarray]:
    """A rule's finished mesh, on the left or across the midline: closed, wound outwards. `body`: the brainstem's closed
    signed distance (SolidField, positive inside)."""
    import fast_simplification
    import trimesh
    from skimage import measure
    mid = bool(rule.get("midline"))
    # the part of the body's own grid the shape can reach, with room for the smoothing
    lo = np.array([-24.0 if not mid else -20.0, -40.0, rule["z0"] - 3])
    hi = np.array([4.0 if not mid else 20.0, -2.0, rule["z1"] + 3])
    a = np.maximum(np.floor((lo - body.lo) / body.step).astype(int), 0)
    b = np.minimum(np.ceil((hi - body.lo) / body.step).astype(int) + 1, body.sd.shape)
    out = -body.sd[tuple(slice(p, q) for p, q in zip(a, b))]            # mm outside the brainstem, negative inside
    at = body.lo + body.step * a
    x, y, z = np.meshgrid(*(at[i] + body.step * np.arange(b[i] - a[i]) for i in range(3)), indexing="ij")
    # (between the rule's two heights and one grid step beyond: the smoothing does not carry a shape further up or down)
    on = np.abs(z[0, 0] - (rule["z0"] + rule["z1"]) / 2) <= (rule["z1"] - rule["z0"]) / 2 + body.step
    f = np.full(x.shape, 5.0)
    q = tuple(k[:, :, on] for k in (x if mid else -x, y, z))
    f[:, :, on] = ndimage.gaussian_filter((bodies_field if "bodies" in rule else outline_field)(rule, *q), SMOOTH_MM / body.step)
    f = largest(np.maximum(f, out + UNDER_MM))
    f = np.maximum(ndimage.gaussian_filter(np.clip(f, -3, 3), 1.0), out + UNDER_AT_LEAST_MM)
    v, t, _, _ = measure.marching_cubes(f, 0, spacing=(body.step,) * 3)
    v, t = fast_simplification.simplify((v + at).astype(np.float32), t[:, ::-1].astype(np.int32), target_count=FACES_MIDLINE if mid else FACES)
    m = trimesh.Trimesh(v, t, process=True)
    m = max(m.split(only_watertight=False), key=lambda q: abs(q.volume))
    if m.volume < 0:
        m.invert()
    if not m.is_watertight:
        raise SystemExit("lesion: its mesh is not closed")
    return np.asarray(m.vertices, float), np.asarray(m.faces)


# ---------------------------------------------------------------- what it takes
def points_inside(Q: np.ndarray, v: np.ndarray, t: np.ndarray, cell: float = 0.5) -> np.ndarray:
    """Which points lie inside a closed mesh: the parity of the triangles a ray along +x crosses, each point looked at
    against the triangles over its own cell of y and z only."""
    out = np.zeros(len(Q), bool)
    lo, hi = v.min(0), v.max(0)
    near = np.flatnonzero(((Q >= lo) & (Q <= hi)).all(1))
    if not len(near):
        return out
    tri = v[t]
    c0 = np.floor((tri[:, :, 1:].min(1) - lo[1:]) / cell).astype(int)
    c1 = np.floor((tri[:, :, 1:].max(1) - lo[1:]) / cell).astype(int)
    wide = int(np.floor((hi[2] - lo[2]) / cell)) + 2
    n = (c1 - c0 + 1).prod(1)
    ti = np.repeat(np.arange(len(t)), n)
    k = np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n)
    nz = (c1 - c0 + 1)[ti, 1]
    cells = (c0[ti, 0] + k // nz) * wide + c0[ti, 1] + k % nz
    order = np.argsort(cells, kind="stable")
    cells, ti = cells[order], ti[order]
    q = Q[near] + [0, 1.3e-4, 2.1e-4]                 # (a hair off the grid, so that no ray runs along an edge)
    own = np.floor((q[:, 1:] - lo[1:]) / cell).astype(int)
    own = own[:, 0] * wide + own[:, 1]
    first, last = np.searchsorted(cells, own, "left"), np.searchsorted(cells, own, "right")
    m = last - first
    pi = np.repeat(np.arange(len(q)), m)
    a, b, c = np.moveaxis(tri[ti[np.repeat(first, m) + np.arange(m.sum()) - np.repeat(np.cumsum(m) - m, m)]], 1, 0)
    p = q[pi]
    det = (b[:, 1] - a[:, 1]) * (c[:, 2] - a[:, 2]) - (b[:, 2] - a[:, 2]) * (c[:, 1] - a[:, 1])
    det = np.where(np.abs(det) < 1e-12, np.nan, det)
    py, pz = p[:, 1] - a[:, 1], p[:, 2] - a[:, 2]
    u = (py * (c[:, 2] - a[:, 2]) - pz * (c[:, 1] - a[:, 1])) / det
    w = (pz * (b[:, 1] - a[:, 1]) - py * (b[:, 2] - a[:, 2])) / det
    hit = (u >= 0) & (w >= 0) & (u + w <= 1) & (a[:, 0] + u * (b[:, 0] - a[:, 0]) + w * (c[:, 0] - a[:, 0]) > p[:, 0])
    out[near] = np.bincount(pi[hit], minlength=len(q)) % 2 == 1
    return out


def shipped(files: list[str]) -> list[list[dict]]:
    """Files of the other sections as the site serves them (glb_dump.mjs): per file its primitives, {"name", "mode", "P", "I"}."""
    out = []
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["node", str(Path(__file__).with_name("glb_dump.mjs")), tmp, *files], check=True)
        for i in range(len(files)):
            meta, raw = json.loads(Path(tmp, f"{i}.json").read_text()), Path(tmp, f"{i}.bin").read_bytes()
            out.append([{"name": n["name"], "mode": n["mode"], "P": np.frombuffer(raw, np.float32, 3 * n["n"], n["pos"]).reshape(-1, 3).astype(float),
                         "I": np.frombuffer(raw, np.uint32, n["ni"], n["idx"]).astype(int)} for n in meta["nodes"]])
    return out


def welded(P: np.ndarray, I: np.ndarray, corners: int) -> tuple[np.ndarray, np.ndarray]:
    """Vertices at one place made one."""
    u, inv = np.unique(np.round(P, 3), axis=0, return_inverse=True)
    return u, inv.ravel()[I].reshape(-1, corners)


def pieces(n: int, pairs: np.ndarray) -> np.ndarray:
    return connected_components(coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(n, n)), directed=False)[1]


def line_points(P: np.ndarray, I: np.ndarray) -> tuple[np.ndarray, np.ndarray, int]:
    """A streamline node's points every LINE_STEP_MM, which line each is of, and how many lines there are."""
    e = I.reshape(-1, 2)
    own = np.unique(pieces(len(P), e)[e[:, 0]], return_inverse=True)[1]
    a, b = P[e[:, 0]], P[e[:, 1]]
    n = np.maximum(1, np.ceil(np.linalg.norm(b - a, axis=1) / LINE_STEP_MM).astype(int))
    k = np.repeat(np.arange(len(e)), n)
    t = (np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n) + 0.5) / n[k]
    return a[k] + t[:, None] * (b[k] - a[k]), own[k], int(own.max()) + 1


def tubes(P: np.ndarray, I: np.ndarray) -> list[np.ndarray]:
    """A nerve's tubes, each as its rings of corners in order (rings x corners x 3), read back from the mesh: triangles
    that share an edge are of one tube; from the middle of an end cap, each step along the edges reaches the next ring."""
    v, t = welded(P, I, 3)
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    e = np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
    f = np.tile(np.arange(len(t)), 3)
    order = np.lexsort((e[:, 1], e[:, 0]))
    e, f = e[order], f[order]
    same = (e[1:] == e[:-1]).all(1)
    part = pieces(len(t), np.c_[f[1:][same], f[:-1][same]])
    out = []
    for c in range(part.max() + 1):
        mine = t[part == c]
        nb: dict[int, set] = {}
        for tri in mine.tolist():
            for i in tri:
                nb.setdefault(i, set()).update(tri)
        for start in nb:
            seen, front, rings = {start}, {start}, []
            while front:
                front = set().union(*(nb[i] for i in front)) - seen
                seen |= front
                if front:
                    rings.append(sorted(front))
                if len(rings) == 1 and len(rings[0]) + 1 != len(nb[start]):
                    break
            size = [len(r) for r in rings]
            if len(size) > 2 and size[-1] == 1 and len(set(size[:-1])) == 1 and size[0] > 2:
                out.append(v[np.array(rings[:-1])])
                break
        else:
            raise SystemExit("lesions: a nerve's tube whose rings cannot be read")
    return out


class Target:
    """A structure as the shapes are measured against it."""

    def __init__(self, sid: str, category: str, prims: list[dict], body):
        self.id, self.unit = sid, "volume"
        by = {p["name"]: p for p in prims}
        if category == "nerve":
            self.unit, self.strands = "course", {}
            for sd in ("L", "R"):
                self.strands[sd] = []
                for rings in tubes(by[sd]["P"], by[sd]["I"]):
                    c = rings.mean(1)
                    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
                    u = np.arange(0, s[-1], 0.05)
                    p = np.stack([np.interp(u, s, c[:, i]) for i in range(3)], 1)
                    self.strands[sd].append({"rings": rings, "course": p[body.depth(p) > 0]})
        elif prims[0]["mode"] == LINES:
            self.unit = "lines"
            self.lines = {sd: line_points(by[sd]["P"], by[sd]["I"]) for sd in ("L", "R")}
        else:
            # both halves together: a midline structure's are open where they were cut
            off = np.cumsum([0] + [len(p["P"]) for p in prims])
            v = np.vstack([p["P"] for p in prims])
            t = np.vstack([p["I"].reshape(-1, 3) + o for p, o in zip(prims, off)])
            lo = np.floor(v.min(0) / STEP_MM) * STEP_MM - STEP_MM + 0.0113
            grid = CL.fill_pieces(v, t, lo, tuple(np.ceil((v.max(0) - lo) / STEP_MM).astype(int) + 2), STEP_MM)
            p = lo + STEP_MM * np.argwhere(grid)
            self.points = {"L": p[p[:, 0] < 0], "R": p[p[:, 0] >= 0]}

    def share(self, sd: str, inside) -> tuple[float, tuple[int, int] | None]:
        """The share of its half on one side that lies in a shape, and of a nerve how many of its main strands are cut across."""
        if self.unit == "lines":
            p, own, n = self.lines[sd]
            return len(np.unique(own[inside(p)])) / n, None
        if self.unit == "volume":
            p = self.points[sd]
            return (float(inside(p).mean()) if len(p) else 0.0), None
        main = [q for q in self.strands[sd] if len(q["course"]) * 0.05 >= MAIN_STRAND_MM]
        cut = sum(bool(inside(q["rings"].reshape(-1, 3)).reshape(q["rings"].shape[:2]).all(1).any()) for q in main)
        course = np.vstack([q["course"] for q in (main or self.strands[sd])] or [np.zeros((0, 3))])
        return (float(inside(course).mean()) if len(course) else 0.0), (cut, len(main))


def measure_shape(v: np.ndarray, t: np.ndarray, midline: bool, targets: list[Target]) -> tuple[dict, float]:
    """What a shape takes of each structure, by the side it lies on, and the largest share a one-sided shape takes of
    anything on the other side."""
    left = lambda p: points_inside(p, v, t)                                       # noqa: E731
    right = left if midline else (lambda p: points_inside(p * [-1, 1, 1], v, t))  # noqa: E731
    out, other = {}, 0.0
    for q in targets:
        (a, cl), (b, cr) = q.share("L", left), q.share("R", right)
        if not midline:
            other = max(other, q.share("R", left)[0], q.share("L", right)[0])
        if q.unit == "course" and max(a, b) > 0:
            taken = all(c is not None and c[1] > 0 and c[0] == c[1] for c in (cl, cr))
        else:
            taken = min(a, b) >= TAKEN
        out[q.id] = {"status": "taken" if taken else "spared" if max(a, b) <= SPARED else "part", "unit": q.unit,
                     "share": {"L": round(a, 3), "R": round(b, 3)}}
        if q.unit == "course":
            out[q.id]["strands"] = {"L": list(cl), "R": list(cr)}
    return out, round(other, 4)


def read_own(path: Path) -> list[dict]:
    """One of the section's own files as built (before compression)."""
    from pygltflib import GLTF2
    g = GLTF2().load(str(path))
    blob = g.binary_blob()

    def acc(i: int) -> np.ndarray:
        a = g.accessors[i]
        view = g.bufferViews[a.bufferView]
        dt, n = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a.componentType], {"SCALAR": 1, "VEC3": 3}[a.type]
        return np.frombuffer(blob, dt, a.count * n, (view.byteOffset or 0) + (a.byteOffset or 0)).reshape(a.count, n)
    return [{"name": n.name, "mode": TRIANGLES if p.mode is None else p.mode, "P": acc(p.attributes.POSITION).astype(float), "I": acc(p.indices).ravel().astype(int)}
            for n in g.nodes if n.mesh is not None for p in g.meshes[n.mesh].primitives]


def rule_text(lid: str) -> str:
    """How a shape is drawn, for the manifest (its card says it in plain words)."""
    r = RULES[lid]
    how = (f"{len(r['bodies'])} ellipsoids melted into one" if "bodies" in r else
           f"an outline in the axial plane with rounded corners, whole at z = {r['zc']:g} mm, shrinking to nothing at z = {r['z0']:g} and {r['z1']:g} mm")
    return (f"Drawn by rule, not a patient's lesion: {how}, cut {UNDER_MM:g} mm under the fitted brainstem's surface; "
            + ("one shape across the midline" if r.get("midline") else "the right one is the left one's mirror image")
            + " (pipeline/brainstem_lesions.py).")
