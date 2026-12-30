"""Where the brainstem section puts the tracts, nuclei and nerve courses that its sources have in the wrong place
(December 2026). Used by brainstem_build.py (its nuclei, nerves and HCP-YA tracts) and by build.py (three tracts of the
white-matter section that run through the brainstem).

Why. Below the midbrain the tractography atlases (HCP-1065, HCP-YA) and the Z-Anatomy model disagree with anatomical
atlases by up to a centimetre: the medial lemniscus ran 7 to 9 mm from the midline through the lower pons, the
vestibular nuclei lay 11 mm too high and 8 to 9 mm in front of the floor of the fourth ventricle, the facial nucleus in
the base of the pons.

What is taken from where (the numbers: pipeline/sources/brainstem-positions.json, each table with its `from`)
  - NextBrain (Casamitjana 2025; the atlas files CC0 1.0): the places of its labels, read level by level, the atlas's own
    midline put on x = 0: the medial lemniscus down to the middle of the olive, the spinothalamic tract in the pons, the
    central tegmental tract, the lateral lemniscus, the abducens and facial nuclei, the spinal trigeminal tract and
    nucleus down to the middle of the olive, and the shape of the vestibular nuclei.
  - Rushmore 2020 (CC BY 4.0; changes made: distances measured on its plates): the medial longitudinal fasciculus, the
    nucleus ambiguus, the solitary nucleus, the lemniscus in the lower medulla.
  - The rest is drawn by rule, and the cards say so: every bundle's cross-section and the join between the atlas's course
    and the target, the tracts below z = -50 mm (the tractography ends there), the last centimetre of the corticospinal
    and corticobulbar tracts (into this model's pyramid), the nerves' courses inside the brainstem, the spinal
    trigeminal shape below the middle of the olive, the thickness of the nuclei drawn as columns.
  - The oculomotor nerve is drawn anew from its nucleus to the cistern (THIRD), not only inside the brainstem: Z-Anatomy's
    own runs through its own cerebral peduncle, leaves the front of it 7.4 mm from the midline and runs into the
    posterior cerebral artery. Three strands (rostral, middle, caudal; the groups as Tomala 2026 reviews them) at the
    distances from the midline of Rushmore 2020's plates, one exit on the inner wall of the interpeduncular fossa (its
    height approximate, from NextBrain's label of the nerve's root), then by rule down behind the first part of the
    posterior cerebral artery and between it and the superior cerebellar artery into the model's own nerve.
  - TODO(verify): the order of the fibres inside the lemniscus's band; that the abducens fascicles pass through the
    lemniscus (read off Rushmore 2020's plates, not from a text); the salivatory nuclei's place (a textbook's words only).

How a tract is moved (move_bundle). Its streamlines keep the atlas's course above z = -13 mm. Below z = -34 mm each lies
in the target section of its height, keeping its rank in the bundle; between the two it passes smoothly from one to the
other. The motor tracts are only drawn together below z = -36 mm (draw_in).

Sides. The left side is built and the right is its mirror image (the model is symmetric about x = 0); streamlines are each
side's own, and so are the nerves' meshes: outside the brainstem every vertex and triangle of nerves V to XI stays as it
was, and of the oculomotor nerve those from the ring its new course joins (splice).

The grid below (z -74 to -24 mm) does not reach the oculomotor nerve's new course (z -9 to -26 mm). Nothing here reads
the grid for it (its course is all in its table); what became of it is measured on the solids' own meshes
(brainstem_build.py third_nerve_fit), never with Solids.outside_mm, which calls whatever lies beyond the grid outside.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.interpolate import PchipInterpolator, splev, splprep

ROOT = Path(__file__).resolve().parent
P = json.loads((ROOT / "sources" / "brainstem-positions.json").read_text())
MIRROR = np.array([-1.0, 1.0, 1.0])
# the tracts moved: structure id -> its target (P["tracts"]), and how a streamline's lower end is set
HCP_YA_MOVED = {"bs_t_mlf": "fasciculus", "bs_t_ctt": "centralTegmental", "bs_t_stt": "spinothalamic", "bs_t_ll": "lateralLemniscus"}
WM_MOVED = {"wm_ml": "lemniscus", "wm_cst": "motor", "wm_cbt": "motor"}
Z_TOP, Z_TARGET = P["blend"]["z"]              # the atlas above the first, the target below the second (MNI z, mm)
MOTOR_TOP, MOTOR_TARGET = P["blend"]["motorZ"]  # the same for the two motor tracts
ATLAS_END_Z = -49.0      # both tractography atlases end near z = -50 mm; a streamline ending above this stops short of that
# a streamline is kept this far (mm) from the pyramid, the olive, the ventricle and (inside) the surface
CLEAR_PYRAMID_MM = CLEAR_OLIVE_MM = 0.12
CLEAR_VENTRICLE_MM = CLEAR_SURFACE_MM = 0.3
CLEAR_BELOW_Z = -26.0

# ---------------------------------------------------------------- the brainstem's solids on a grid
GRID_LO = np.array([-16.0, -60.0, -74.0])
GRID_MM = 0.25
GRID_N = (129, 193, 201)                       # x -16..16, y -60..-12, z -74..-24
GX, GY, GZ = (GRID_LO[i] + GRID_MM * np.arange(GRID_N[i]) for i in range(3))


def fill(v: np.ndarray, t: np.ndarray) -> np.ndarray:
    """A closed mesh filled on the grid: in each level's section, a grid point is inside when a line from it along +x
    crosses the outline an odd number of times. (The section is taken 0.0001 mm above the level, so no vertex lies on it.)"""
    out = np.zeros(GRID_N, bool)
    z = v[:, 2] + 1e-7
    lo, hi = z[t].min(1), z[t].max(1)
    for k, level in enumerate(GZ + 1e-4):
        f = t[(lo < level) & (hi > level)]
        if not len(f):
            continue
        tri, above = v[f], z[f] > level
        ends, has = np.zeros((len(f), 3, 2)), np.zeros((len(f), 3), bool)
        for i in range(3):
            a, b = tri[:, i], tri[:, (i + 1) % 3]
            has[:, i] = above[:, i] != above[:, (i + 1) % 3]
            d = np.where(has[:, i], b[:, 2] - a[:, 2], 1)
            ends[:, i] = (a + ((level - a[:, 2]) / np.where(d == 0, 1e-9, d))[:, None] * (b - a))[:, :2]
        two = has.sum(1) == 2
        order = np.argsort(~has[two], axis=1, kind="stable")[:, :2]
        cross = np.zeros((GRID_N[0] + 1, GRID_N[1]), int)
        for a, b in np.take_along_axis(ends[two], order[:, :, None], 1):
            if a[1] > b[1]:
                a, b = b, a
            j = np.arange(np.searchsorted(GY, a[1]), np.searchsorted(GY, b[1]))
            if len(j):
                np.add.at(cross, (np.searchsorted(GX, a[0] + (GY[j] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])), j), 1)
        out[:, :, k] = np.cumsum(cross[::-1], 0)[::-1][1:] % 2 == 1
    return out


def weld(v: np.ndarray, t: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The mesh as its file stores it (float32), vertices at one place made one (0.0001 mm)."""
    u, inv = np.unique(np.round(np.asarray(v, np.float32).astype(float), 4), axis=0, return_inverse=True)
    t = inv.ravel()[t]
    return u, t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


def signed(inside: np.ndarray) -> np.ndarray:
    """Signed distance (mm) on the grid, negative inside."""
    return ((ndimage.distance_transform_edt(~inside) - ndimage.distance_transform_edt(inside)) * GRID_MM).astype(np.float32)


def sample(field: np.ndarray, p: np.ndarray) -> np.ndarray:
    return ndimage.map_coordinates(field, ((np.asarray(p) - GRID_LO) / GRID_MM).T, order=1, mode="nearest")


def slope(field: np.ndarray, p: np.ndarray, e: float = 0.3) -> np.ndarray:
    p = np.asarray(p)
    return np.stack([sample(field, p + e * np.eye(3)[i]) - sample(field, p - e * np.eye(3)[i]) for i in range(3)], -1) / (2 * e)


class Solids:
    """The fitted brainstem's solids as signed distances (mm, negative inside) on the grid, what the moved structures are
    kept clear of: `surface` (midbrain, crus, pons and medulla together), `pyramid`, `olive`, `ventricle`. `mesh(name)`
    gives a fitted mesh of the model (vertices, triangles) by its Z-Anatomy name."""

    def __init__(self, mesh) -> None:
        def union(*names: str) -> np.ndarray:
            return np.any([fill(*weld(*mesh(n + suf))) for n in names for suf in (".l", ".r")], axis=0)
        whole = union("Pons", "Medulla oblongata", "Midbrain", "Base of peduncle")
        whole |= whole[::-1]
        self.surface = signed(ndimage.binary_closing(whole, iterations=2))
        self.pyramid, self.olive = signed(union("Pyramid of medulla oblongata")), signed(union("Olive"))
        v4 = fill(*weld(*mesh("Fourth ventricle")))
        # (single rows of points filled where a level's section passes an edge of the mesh: taken out)
        v4 &= ndimage.binary_dilation(ndimage.median_filter(v4.astype(np.uint8), 3) > 0)
        self.ventricle = signed(v4)

    @classmethod
    def fitted(cls) -> "Solids":
        """From the model's export and its fit (brainstem_fit.py), for a build that has no fitted meshes at hand."""
        from brainstem_fit import EXPORT, Fitted
        if not EXPORT.exists():
            raise SystemExit(f"{EXPORT} missing: run pipeline/brainstem_export.py in Blender first (the medial lemniscus is laid into the fitted brainstem)")
        ex = json.loads(EXPORT.read_text())
        F = Fitted(ex)
        return cls(lambda name: (F(ex["meshes"][name]["verts"]), np.array(ex["meshes"][name]["tris"])))

    def outside_mm(self, p: np.ndarray) -> np.ndarray:
        """How far outside the brainstem points lie (mm, trilinear on the grid; negative inside). The seam between the pons
        and the medulla does not count as outside. A point beyond the grid counts as outside, by its distance to
        the grid at least: nothing is moved there, though the side of the pons reaches 8 mm further."""
        p = np.atleast_2d(np.asarray(p, float))
        q = np.clip(p, GRID_LO, GRID_LO + GRID_MM * (np.array(GRID_N) - 1))
        far = np.linalg.norm(p - q, axis=1)
        return np.where(far > 0, np.maximum(sample(self.surface, q), 0) + far, sample(self.surface, q))

    def seamless(self) -> np.ndarray:
        """`surface` with the thin seam between the pons and the medulla (two separate meshes) closed, 0.8 mm and deeper
        inside: a nucleus crosses that seam."""
        ball = ndimage.iterate_structure(ndimage.generate_binary_structure(3, 1), 6)
        m = np.pad(self.surface < 0, 8, mode="edge")
        m = ndimage.binary_fill_holes(ndimage.binary_closing(m, ball))[8:-8, 8:-8, 8:-8] & (self.ventricle > 0)
        d = ndimage.distance_transform_edt(m) * GRID_MM
        return np.where(d > 0.8, np.minimum(self.surface, -d), self.surface)


# ---------------------------------------------------------------- tables and small shapes
def table(rows: list[list[float]]):
    """A table (z first) as a smooth function of z: monotone cubic between its rows, smoothed over 1 mm."""
    r = np.array(sorted(rows), float)
    zz = np.arange(r[0, 0], r[-1, 0] + 0.01, 0.25)
    v = ndimage.gaussian_filter1d(PchipInterpolator(r[:, 0], r[:, 1:])(zz), 4, axis=0, mode="nearest")
    return lambda z: np.stack([np.interp(z, zz, v[:, i]) for i in range(v.shape[1])], -1)


def step5(s: np.ndarray) -> np.ndarray:
    """0 to 1 with no kink at either end."""
    s = np.clip(s, 0, 1)
    return s * s * s * (s * (6 * s - 15) + 10)


def rank(x: np.ndarray) -> np.ndarray:
    """Each value's place in order, 0..1."""
    r = np.empty(len(x))
    r[np.argsort(x, kind="stable")] = (np.arange(len(x)) + 0.5) / len(x)
    return r


def outward(v: np.ndarray, t: np.ndarray) -> np.ndarray:
    """Triangles wound outward (positive enclosed volume)."""
    c = v - v.mean(0)
    return t if np.einsum("ij,ij->i", c[t[:, 0]], np.cross(c[t[:, 1]], c[t[:, 2]])).sum() >= 0 else t[:, ::-1]


def column(path: np.ndarray, r: float, sides: int = 14) -> tuple[np.ndarray, np.ndarray]:
    """A closed column of radius r along a path, narrower at its two ends."""
    n = len(path)
    T = np.gradient(path, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    R = np.full(n, float(r))
    R[[0, -1]] *= 0.45
    a = np.cross(T, [1, 0, 0])
    a /= np.linalg.norm(a, axis=1)[:, None]
    b = np.cross(T, a)
    th = np.arange(sides) * 2 * np.pi / sides
    v = (path[:, None] + R[:, None, None] * (np.cos(th)[None, :, None] * a[:, None] + np.sin(th)[None, :, None] * b[:, None])).reshape(-1, 3)
    t = []
    for i in range(n - 1):
        for j in range(sides):
            k = (j + 1) % sides
            t += [[i * sides + j, i * sides + k, (i + 1) * sides + j], [i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j]]
    for j in range(sides):
        k = (j + 1) % sides
        t += [[n * sides, k, j], [n * sides + 1, (n - 1) * sides + j, (n - 1) * sides + k]]
    v = np.vstack([v, path[0], path[-1]])
    return v, outward(v, np.array(t))


def column_of(rows: list[list[float]], r: float) -> tuple[np.ndarray, np.ndarray]:
    """The left column through a table's places."""
    f = table(rows)
    z = np.arange(max(q[0] for q in rows), min(q[0] for q in rows) - 0.01, -0.5)
    return column(np.c_[f(z), z] * MIRROR, r)


def curve(points, step: float = 0.5) -> np.ndarray:
    """A smooth line through points, evenly spaced."""
    p = np.array(points, float)
    s, _ = splprep(p.T, s=0, k=min(3, len(p) - 1))
    q = np.stack(splev(np.linspace(0, 1, 800), s), -1)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    u = np.linspace(0, d[-1], max(3, int(d[-1] / step) + 1))
    return np.stack([np.interp(u, d, q[:, i]) for i in range(3)], -1)


# ---------------------------------------------------------------- tracts
def place_at(line: np.ndarray, z: float) -> np.ndarray:
    """Where a streamline crosses the height z (x, y; the mean of its crossings; nan where it has none)."""
    z += 1e-4
    a, b = line[:-1], line[1:]
    m = (a[:, 2] - z) * (b[:, 2] - z) < 0
    if not m.any():
        return np.full(2, np.nan)
    return (a[m] + ((z - a[m, 2]) / (b[m, 2] - a[m, 2]))[:, None] * (b[m] - a[m]))[:, :2].mean(0)


BAND_T = np.linspace(0, 1, 101)


def band_point(p: np.ndarray, u: float, v: float) -> np.ndarray:
    """A place in the lemniscus's section p (a row of its table: a curved band through three points, with the half
    thickness at each): u 0..1 along the band by area (0 its inner, 1 its outer end), v -1..1 across it."""
    t = BAND_T[:, None]
    c = (1 - t) ** 2 * p[:2] + 2 * t * (1 - t) * p[2:4] + t ** 2 * p[4:6]
    h = (1 - BAND_T) ** 2 * p[6] + 2 * BAND_T * (1 - BAND_T) * p[7] + BAND_T ** 2 * p[8]
    d = np.gradient(c, axis=0)
    length = np.linalg.norm(d, axis=1)
    n = np.stack([-d[:, 1], d[:, 0]], 1) / length[:, None]
    w = np.r_[0, np.cumsum((length * h)[1:])]
    s = np.interp(u, w / w[-1], BAND_T)
    return np.stack([np.interp(s, BAND_T, c[:, i]) + np.interp(s, BAND_T, h * n[:, i]) * v for i in (0, 1)], -1)


def ranks_in_bundle(lines: list[np.ndarray], sg: int, band: bool) -> tuple[np.ndarray, np.ndarray]:
    """Each streamline's place in its bundle, read from z -18 to -40 mm where the atlas has the whole of it. A band: its
    rank along the bundle's L-shaped section (0 the inner front end, 1 the outer back tail) and its rank across it among
    its neighbours (-0.92..0.92). A round bundle: its direction from the middle (radians) and its rank outwards (0..1)."""
    zs = np.arange(-18, -42, -2.0)
    at = np.array([[place_at(line, z) for z in zs] for line in lines])
    at[..., 0] *= sg
    along, out = np.full(at.shape[:2], np.nan), np.full(at.shape[:2], np.nan)
    for k in range(len(zs)):
        ok = np.isfinite(at[:, k, 0])
        d = at[ok, k] - np.median(at[ok, k], 0) - (np.array([-4.0, -4.0]) if band else 0)
        th, far = np.degrees(np.arctan2(d[:, 1], d[:, 0])), np.linalg.norm(d, axis=1)
        if band:
            along[ok, k] = 1 - rank(np.where(th < -120, th + 360, th))
            o, r = np.argsort(along[ok, k]), np.empty(ok.sum())
            for i in range(0, len(o), 25):
                r[o[i:i + 25]] = rank(far[o[i:i + 25]])
            out[ok, k] = r
        else:
            along[ok, k], out[ok, k] = th, rank(far)
    if not band:
        a = np.radians(along)
        return np.arctan2(np.nanmean(np.sin(a), 1), np.nanmean(np.cos(a), 1)), np.sqrt(rank(np.nanmean(out, 1)))
    u, m = rank(np.nanmean(along, 1)), np.nanmean(out, 1)
    o, v = np.argsort(u), np.empty(len(u))
    for i in range(0, len(o), 20):
        v[o[i:i + 20]] = 2 * rank(m[o[i:i + 20]]) - 1
    return u, 0.92 * v


def cleared(q: np.ndarray, S: Solids) -> np.ndarray:
    """A streamline (left side) moved sideways out of the pyramid, the olive and the ventricle, inside the surface and
    off the midline, below CLEAR_BELOW_Z: the moves smoothed along it, then what is left taken straight out."""
    q = q.copy()
    low = q[:, 2] < CLEAR_BELOW_Z

    def push(field: np.ndarray, b: np.ndarray, by: np.ndarray, into: np.ndarray, sign: float) -> None:
        n = slope(field, q[b])
        n[:, 2] = 0
        n /= np.maximum(np.linalg.norm(n, axis=1), 1e-3)[:, None]
        into[b] += sign * n * by[:, None]
    for _ in range(25):
        mv = np.zeros_like(q)
        for field, gap in ((S.pyramid, CLEAR_PYRAMID_MM), (S.olive, CLEAR_OLIVE_MM), (S.ventricle, CLEAR_VENTRICLE_MM)):
            s = sample(field, q)
            b = (s < gap) & low
            if b.any():
                push(field, b, gap - s[b], mv, 1)
        s = sample(S.surface, q)
        b = (s > -CLEAR_SURFACE_MM) & low
        if b.any():
            push(S.surface, b, s[b] + CLEAR_SURFACE_MM, mv, -1)
        if np.abs(mv).max() < 0.02:
            break
        q += 0.7 * ndimage.gaussian_filter1d(mv, 1.0, axis=0, mode="nearest")
        q[:, 0] = np.where(low, np.minimum(q[:, 0], -0.2), q[:, 0])
    for _ in range(8):
        for field, gap in ((S.pyramid, CLEAR_PYRAMID_MM / 2), (S.olive, CLEAR_OLIVE_MM / 2)):
            s = sample(field, q)
            b = (s < gap) & low
            if b.any():
                push(field, b, gap - s[b], q, 1)
        q[:, 0] = np.where(low, np.minimum(q[:, 0], -0.15), q[:, 0])
    return q


def downwards(lines: list[np.ndarray]) -> list[np.ndarray]:
    """The streamlines as their file stores them (float32), each from its upper end to its lower."""
    lines = [np.asarray(line, np.float32).astype(float) for line in lines]
    return [line if line[0, 2] > line[-1, 2] else line[::-1] for line in lines]


def move_bundle(lines: list[np.ndarray], side: str, target: dict, S: Solids) -> list[np.ndarray]:
    """One side's streamlines led into a target section (P["tracts"]): the atlas's above Z_TOP, the target's below
    Z_TARGET, a smooth step between. Below Z_TOP a streamline has one point a millimetre (every half below z -46).
    Its lower end: at the target's lowerEndZ, spread by a fixed-seed draw; or its own, not lower than the target's cutZ;
    or its own."""
    lines = [line for line in downwards(lines) if len(line) > 3]
    sg = -1 if side == "L" else 1
    band = len(target["columns"]) == 10
    at = table(target["table"])
    u, v = ranks_in_bundle(lines, sg, band)
    spread = target.get("lowerEndSpreadMm", 0)
    draw = np.random.default_rng(7).uniform(-spread, spread, len(lines))
    end = np.array([line[:, 2].min() for line in lines])
    if "lowerEndZ" in target:
        end = target["lowerEndZ"] + draw
    elif "cutZ" in target:
        end = np.maximum(end, target["cutZ"] + draw)
    out = []
    for i, line in enumerate(lines):
        below = np.nonzero(line[:, 2] < Z_TOP)[0]
        if not len(below):
            out.append(line)
            continue
        top = min(Z_TOP, line[:, 2].max())      # (a streamline that starts lower is not drawn on upwards)
        z = np.r_[top, np.arange(np.ceil(top) - 1, max(-46.0, end[i] + 0.01), -1.0), np.arange(-46.0, end[i], -0.5), end[i]]
        # the atlas's own course below Z_TOP, read as one place per height (its last place kept below its end: by then
        # the target has all the weight)
        low = line[max(below[0] - 1, 0):]
        m = np.minimum.accumulate(low[:, 2])
        keep = np.r_[True, np.diff(m) < -1e-6]
        own = np.stack([np.interp(-z, -m[keep], low[keep, j]) for j in (0, 1)], -1)
        first = own[0].copy()
        if len(own) > 4:
            own = ndimage.gaussian_filter1d(own, 1.0, axis=0, mode="nearest")
        own[0] = first
        if band:
            to = np.array([band_point(at(q), u[i], v[i]) for q in z])
        else:
            to = at(z) + target["radiusMm"] * v[i] * np.array([np.cos(u[i]), np.sin(u[i])])
        w = step5((Z_TOP - z) / (Z_TOP - Z_TARGET))[:, None]
        q = cleared(np.c_[(1 - w) * own * [sg, 1] + w * to, z] * MIRROR, S)
        q[:, 0] *= -sg
        out.append(np.vstack([line[:below[0]], q]))
    return out


def draw_in(lines: list[np.ndarray], side: str) -> list[np.ndarray]:
    """One side of a motor tract drawn together into the pyramid over its last centimetre. Below MOTOR_TOP a point keeps
    its place in the bundle's own section (its offset from the median over half the 5 to 95 % width, drawn in with tanh)
    and is laid at that place in the ellipse of the table (P["tracts"]["motor"]); all of the way from MOTOR_TARGET down.
    Points above MOTOR_TOP, and every point's height, stay as they are."""
    sg = -1 if side == "L" else 1
    lines = downwards(lines)
    rows = np.array(sorted(P["tracts"]["motor"]["table"]), float)
    f = PchipInterpolator(rows[:, 0], rows[:, 1:])
    zz = np.arange(MOTOR_TOP + 2, -53, -1.0)
    own: list[np.ndarray] = []
    for z in zz + 1e-4:
        q = []
        for line in lines:
            a, b = line[:-1], line[1:]
            m = (a[:, 2] - z) * (b[:, 2] - z) < 0
            q.append((a[m] + ((z - a[m, 2]) / (b[m, 2] - a[m, 2]))[:, None] * (b[m] - a[m]))[:, :2])
        c = np.vstack(q) * [sg, 1]
        own.append(np.r_[np.median(c, 0), (np.percentile(c, 95, 0) - np.percentile(c, 5, 0)) / 2] if len(c) > 40 else own[-1])
    sec = ndimage.gaussian_filter1d(np.array(own), 1, axis=0, mode="nearest")
    out = []
    for line in lines:
        line = line.copy()
        m = line[:, 2] < MOTOR_TOP + 2
        if m.any():
            p = line[m] * [sg, 1, 1]
            s = np.stack([np.interp(-p[:, 2], -zz, sec[:, i]) for i in range(4)], -1)
            g = f(np.clip(p[:, 2], rows[0, 0], rows[-1, 0]))
            o = (p[:, :2] - s[:, :2]) / s[:, 2:]
            n = np.linalg.norm(o, axis=1)
            o *= (1.05 * np.tanh(1.1 * n) / np.maximum(n, 1e-6))[:, None]
            w = step5((MOTOR_TOP - p[:, 2]) / (MOTOR_TOP - MOTOR_TARGET))[:, None]
            line[m] = np.c_[((1 - w) * p[:, :2] + w * (g[:, :2] + o * g[:, 2:])) * [sg, 1], p[:, 2]]
        out.append(line)
    return out


def move_tract(sid: str, lines: list[np.ndarray], side: str, S: Solids | None) -> list[np.ndarray]:
    """A tract of HCP_YA_MOVED or WM_MOVED, one side, moved. The motor tracts need no solids."""
    kind = {**HCP_YA_MOVED, **WM_MOVED}[sid]
    return draw_in(lines, side) if kind == "motor" else move_bundle(lines, side, P["tracts"][kind], S)


# ---------------------------------------------------------------- nuclei
def lower_ends(lines: list[np.ndarray], drawn: list[np.ndarray]) -> dict:
    """Where the streamlines of a moved tract end below, against the same streamlines as the atlas has them (`lines`):
    how many end higher than the atlas ("cut"), where the atlas has them ("own") and lower ("drawnOn"), each with the
    range of the drawn ends (z, mm; a kind with none is left out); the range of the atlas's own ends, and how many of
    those lie above ATLAS_END_Z, so short of the atlas's lower edge."""
    if len(lines) != len(drawn):
        raise SystemExit(f"lower_ends: {len(drawn)} streamlines drawn of {len(lines)}")
    own, now = (np.array([sl[:, 2].min() for sl in q]) for q in (lines, drawn))
    span = lambda z: [round(float(z.min()), 1), round(float(z.max()), 1)]  # noqa: E731
    kinds = {"cut": now > own + 0.05, "own": np.abs(now - own) <= 0.05, "drawnOn": now < own - 0.05}
    return {**{k: {"streamlines": int(m.sum()), "zMm": span(now[m])} for k, m in kinds.items() if m.any()},
            "atlasZMm": span(own), "atlasShort": int((own > ATLAS_END_Z).sum())}


def middle(v: np.ndarray) -> np.ndarray:
    return (v.min(0) + v.max(0)) / 2


def ellipses(rows: list[list[float]]) -> np.ndarray:
    """About how deep (mm) each grid point lies inside a stack of ellipses (their table: centre x and y, half long and
    half short axis, tilt in degrees); negative outside."""
    r = np.array(sorted(rows), float)
    f = PchipInterpolator(r[:, 0], r[:, 1:])
    X, Y = np.meshgrid(GX, GY, indexing="ij")
    out = np.full(GRID_N, -9.0, np.float32)
    for i, z in enumerate(GZ):
        if not r[0, 0] - 0.6 <= z <= r[-1, 0] + 0.6:
            continue
        x, y, a, b, tilt = f(np.clip(z, r[0, 0], r[-1, 0]))
        ph = np.radians(tilt)
        dx, dy = -X - x, Y - y
        u, w = dx * np.sin(ph) + dy * np.cos(ph), dx * np.cos(ph) - dy * np.sin(ph)
        q = np.sqrt((u / a) ** 2 + (w / b) ** 2) + 1e-6
        out[:, :, i] = (1 - q) * np.hypot(u, w) / q - max(r[0, 0] - z, z - r[-1, 0], 0)
    return out


def spinal_trigeminal(S: Solids, facial_nerve: tuple[np.ndarray, np.ndarray]) -> tuple[np.ndarray, np.ndarray]:
    """The spinal trigeminal tract and nucleus, left, one closed shape: the ellipses of its table, cut back from the
    surface, the ventricle, the olive, the facial nerve (its left mesh as drawn) and nucleus and the spinothalamic tract
    by its clearMm."""
    import fast_simplification
    from skimage import measure
    d, vii = P["nuclei"]["bs_n_spinal_trigeminal"], P["nuclei"]["bs_n_facial"]
    gap, stt = d["clearMm"], P["tracts"]["spinothalamic"]
    at = table(stt["table"])
    tract = column_of([[z, *at(np.array([z]))[0]] for z in np.arange(-34.0, -65, -2)], stt["radiusMm"] + 0.15)
    f = np.minimum.reduce([ellipses(d["table"]), -(S.seamless() + gap["surface"]), S.ventricle - gap["ventricle"], S.olive - gap["olive"],
                           signed(fill(*tract)) - gap["spinothalamic"], signed(fill(*facial_nerve)) - gap["facialNerve"],
                           signed(fill(*column_of(vii["table"], vii["radiusMm"]))) - gap["facialNucleus"]])
    f = ndimage.gaussian_filter(np.clip(f, -0.8, 0.8), 1.0)
    piece, _ = ndimage.label(f > 0)
    size = np.bincount(piece.ravel())
    size[0] = 0
    f = np.where((piece == 0) | (piece == size.argmax()), f, -0.1)
    v, t, _, _ = measure.marching_cubes(f, 0)
    v, t = fast_simplification.simplify((GRID_LO + GRID_MM * v).astype(np.float32), t.astype(np.int32), target_count=d["faces"])
    return v.astype(float), outward(v.astype(float), t)


NUCLEI = [k for k in P["nuclei"] if k != "bs_n_spinal_trigeminal"]   # the model's nuclei moved or drawn anew


def nucleus(sid: str, model: tuple[np.ndarray, np.ndarray]) -> tuple[tuple[np.ndarray, np.ndarray], float]:
    """A nucleus of NUCLEI, left, and how far its middle lies (mm) from that of the model's left mesh: the model's own
    shape moved to its place (`centre`), a column through its places (`table`), or the shape kept in the data file."""
    d = P["nuclei"][sid]
    if "centre" in d:
        v, t = model[0] + np.array(d["centre"]) * MIRROR - middle(model[0]), model[1]
    elif "table" in d:
        v, t = column_of(d["table"], d["radiusMm"])
    else:
        v, t = np.array(d["vertices"]) * MIRROR, np.array(d["triangles"])
    return (v, outward(v, t)), float(np.linalg.norm(middle(v) - middle(model[0])))


# ---------------------------------------------------------------- nerves
class Tube:
    """One tube of a nerve's mesh (skullbase_build.tube: rings, then its two end caps) as it is in the node, seen from
    the left side: the ids of its rings' vertices, their centres and radii, its triangles and the caps'."""

    def __init__(self, v: np.ndarray, t: np.ndarray, first: int, rings: int, sides: int) -> None:
        self.ids = first + np.arange(rings * sides).reshape(rings, sides)
        self.caps = [first + rings * sides + e * (sides + 1) + np.arange(sides + 1) for e in (0, 1)]
        q = np.asarray(v, np.float32).astype(float)[self.ids]
        self.c = q.mean(1)
        self.r = np.linalg.norm(q - self.c[:, None], axis=2).mean(1)
        self.t = t[(t >= first).all(1) & (t < first + (rings + 2) * sides + 2).all(1)]


def tubes_of(nd: dict, sg: int) -> list[Tube]:
    v = nd["positions"] * [-sg, 1, 1]
    return [Tube(v, nd["indices"], *q) for q in nd["tubes"]]


def new_rings(spokes: np.ndarray, path: np.ndarray, r: np.ndarray) -> np.ndarray:
    """Rings along path after its first point, whose ring has these spokes (from its centre): the spokes carried along by
    the smallest rotation at each step, so the first new faces hang on the kept ring's own vertices without a twist."""
    unit = lambda v: v / np.linalg.norm(v)  # noqa: E731
    r0 = np.linalg.norm(spokes, axis=1).mean()
    D = np.gradient(path, axis=0)
    D /= np.linalg.norm(D, axis=1)[:, None]
    n = unit(np.cross(spokes[0], spokes[1]))

    def turn(a: np.ndarray, b: np.ndarray, v: np.ndarray) -> np.ndarray:
        w = np.cross(a, b)
        return v + np.cross(w, v) + np.cross(w, np.cross(w, v)) / (1 + a @ b)
    s, out = turn(n if n @ D[0] > 0 else -n, D[0], spokes), []
    for i in range(1, len(path)):
        s = turn(D[i - 1], D[i], s)
        out.append(path[i] + s * (r[i] / r0))
    return np.array(out)


def ring_faces(ids: np.ndarray, q: np.ndarray) -> np.ndarray:
    """Triangles between successive rings (vertex ids and places), wound outward."""
    t, s = [], ids.shape[1]
    for a, b in zip(ids[:-1], ids[1:]):
        for j in range(s):
            k = (j + 1) % s
            t += [[a[j], a[k], b[j]], [a[k], b[k], b[j]]]
    o = q[0].mean(0)
    out = np.cross(q[0, 1] - q[0, 0], q[1, 0] - q[0, 0]) @ (q[0, 0] - o) >= 0
    return np.array(t) if out else np.array(t)[:, ::-1]


def splice(nd: dict, sg: int, changes: list[dict]) -> dict:
    """A nerve's node with some of its tubes changed. Each change (worked out on the left side): {"tube", "ring", "end",
    "path", "r"} keeps the tube from ring `ring` to its end `end` (0 or -1), vertex for vertex, and lays new rings from
    that ring's centre along `path`; {"tube"} alone leaves the tube out; {"path", "r"} alone is a new tube. Every other
    vertex, normal and triangle is the node's own. A new end is closed with a flat cap, as tube() closes one."""
    flip = np.array([-sg, 1.0, 1.0])
    v, n, t = nd["positions"], nd["normals"], nd["indices"]
    tubes, by = tubes_of(nd, sg), {c["tube"]: c for c in changes if "tube" in c}
    keep, faces, more_v, more_n, more_t = np.zeros(len(v), bool), [], [], [], []
    top = len(v)

    def lay(ids0: np.ndarray, spokes: np.ndarray, path: np.ndarray, r: np.ndarray, both: bool) -> None:
        nonlocal top
        q = new_rings(spokes, path, r)
        ids = np.vstack([ids0[None], top + np.arange(q.shape[0] * q.shape[1]).reshape(q.shape[:2])])
        top += q.shape[0] * q.shape[1]
        rings = np.vstack([(path[0] + spokes)[None], q])
        more_v.append(q.reshape(-1, 3))
        more_n.append(((q - path[1:, None]) / np.linalg.norm(q - path[1:, None], axis=2)[..., None]).reshape(-1, 3))
        more_t.append(ring_faces(ids, rings))
        for e, inner in ((-1, -2),) + (((0, 1),) if both else ()):
            a = path[e] - path[inner]
            a /= np.linalg.norm(a)
            s, k = q.shape[1], np.arange(q.shape[1])
            cap = np.vstack([path[e], rings[e]])
            f = np.c_[np.zeros(s, int), 1 + k, 1 + (k + 1) % s]
            more_v.append(cap)
            more_n.append(np.repeat(a[None], s + 1, 0))
            more_t.append(top + (f if np.cross(cap[1] - cap[0], cap[2] - cap[0]) @ a > 0 else f[:, ::-1]))
            top += s + 1
    for i, tb in enumerate(tubes):
        c = by.get(i)
        if c is None:
            keep[np.r_[tb.ids.ravel(), *tb.caps]] = True
            faces.append(tb.t)
        elif "path" in c:
            ids = np.r_[(tb.ids[c["ring"]:] if c["end"] == -1 else tb.ids[:c["ring"] + 1]).ravel(), tb.caps[c["end"]]]
            keep[ids] = True
            faces.append(tb.t[np.isin(tb.t, ids).all(1)])
            ring = tb.ids[c["ring"]]
            path = np.asarray(c["path"], float).copy()
            path[0] = tb.c[c["ring"]]
            lay(ring, v[ring] * flip - path[0], path, np.broadcast_to(c["r"], len(path)), False)
    for c in changes:
        if "tube" in c:
            continue
        path = np.asarray(c["path"], float)
        d = np.gradient(path, axis=0)[0]
        d /= np.linalg.norm(d)
        a = np.cross(d, [0, 0, 1.0])
        a /= np.linalg.norm(a)
        th = np.arange(6) * np.pi / 3
        spokes = c["r"] * (np.cos(th)[:, None] * a + np.sin(th)[:, None] * np.cross(d, a))
        ids0 = top + np.arange(6)
        top += 6
        more_v.append(path[0] + spokes)
        more_n.append(spokes / c["r"])
        lay(ids0, spokes, path, np.full(len(path), float(c["r"])), True)
    V = np.vstack([v] + [q * flip for q in more_v])
    N = np.vstack([n] + [q * flip for q in more_n])
    new = np.vstack(more_t)
    T = np.vstack(faces + [new if sg < 0 else new[:, ::-1]])
    keep = np.r_[keep, np.ones(len(V) - len(v), bool)]
    return {**{k: q for k, q in nd.items() if k != "tubes"}, "positions": V[keep], "normals": N[keep], "indices": (np.cumsum(keep) - 1)[T]}


def led_to(c: np.ndarray, to: np.ndarray, start: int) -> np.ndarray:
    """A tube's centres with its last one led to a new place: the shift grows smoothly from nothing at ring `start`."""
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    s = np.clip((d - d[start]) / (d[-1] - d[start]), 0, 1)
    return c + (s * s * (3 - 2 * s))[:, None] * (np.asarray(to) - c[-1])


def joined(points: list[list[float]], c: np.ndarray, first: int) -> np.ndarray:
    """A smooth line through points and on into a tube's own centres c, as far as the ring `first`, which it ends on."""
    a = curve([*(np.array(points) * MIRROR), *c[first:first + 3]])
    return np.vstack([a[:np.linalg.norm(a - c[first], axis=1).argmin()], c[first]])


def third_nerve(tubes: list[Tube]) -> tuple[list[dict], np.ndarray]:
    """What splice is to change in the oculomotor nerve, worked out on the left side: its first tube kept from the ring
    `joinRing` outwards and led back from there along the trunk to the exit and on inside as the middle strand; the
    model's other three tubes left out; the rostral and the caudal strand and the twig to the Edinger-Westphal nucleus
    new. And where the exit lies on it (its place in the first path)."""
    e, c = P["nerves"][THIRD], tubes[0].c
    k = int(np.linalg.norm(c - np.array(e["joinNear"]) * MIRROR, axis=1).argmin())
    if k != e["joinRing"]:
        raise SystemExit(f"{THIRD}: the ring nearest to {e['joinNear']} is {k}, not {e['joinRing']}: the model or its fit has changed")
    strands, left = e["strands"], lambda q: list(np.array(q) * MIRROR)
    line = joined([*strands["middle"], e["exit"], *e["trunk"]], c, k)      # from the nucleus to the kept ring
    x = int(np.linalg.norm(line - np.array(e["exit"]) * MIRROR, axis=1).argmin())
    r = np.where(np.arange(len(line)) >= x, e["radiusTrunkMm"], e["radiusStrandMm"])
    r = np.convolve(np.pad(r, 1, mode="edge"), [0.25, 0.5, 0.25], "valid")
    out = [{"tube": 0, "ring": k, "end": -1, "path": line[::-1], "r": r[::-1]}, *({"tube": i} for i in range(1, len(tubes)))]
    # the other two run into the trunk: through its exit and to its third ring beyond it
    rostral, caudal = (curve([*left(strands[n]), line[x], line[x + 3]]) for n in ("rostral", "caudal"))
    on = np.linalg.norm(rostral - np.array(strands["rostral"][1]) * MIRROR, axis=1).argmin()
    twig = curve([*left(e["edingerWestphalTwig"]), rostral[on]])
    return out + [{"path": q, "r": e["radiusStrandMm"]} for q in (rostral, caudal, twig)], len(line) - 1 - x


def nerve_changes(name: str, tubes: list[Tube], S: Solids) -> list[dict]:
    """What splice is to change in a nerve (its short name, P["nerves"]), worked out on the left side."""
    d, nuc = P["nerves"], P["nuclei"]
    left = lambda sid: np.array(nuc[sid]["centre"]) * MIRROR  # noqa: E731
    e = d.get(name)
    if name == THIRD:
        return third_nerve(tubes)[0]
    if name in ("trigeminal", "abducens", "facial"):
        c = tubes[0].c
        k = (int(np.linalg.norm(c - np.array(e["joinNear"]) * MIRROR, axis=1).argmin()) if "joinNear" in e
             else int(np.nonzero(c[:, 1] > e["joinInFrontOfY"])[0][0]) if "joinInFrontOfY" in e
             else int(np.nonzero(c[:, 0] < -e["joinOutsideX"])[0][0]))
        path = joined(e["points"], c, k)
        out = [{"tube": 0, "ring": k, "end": -1, "path": path[::-1], "r": e.get("radiusMm", tubes[0].r.mean())}]
        if name == "facial":      # its branch to the superior salivatory nucleus
            a, b = path[np.linalg.norm(path - np.array(e["branchFrom"]) * MIRROR, axis=1).argmin()], left("bs_n_sup_salivatory")
            out += [{"tube": i} for i in range(1, len(tubes))] + [{"path": curve([a, (a + b) / 2 + [0, 0.15, 0], b]), "r": 0.3}]
        return out
    if name == "vestibulocochlear":
        def deep(points) -> np.ndarray:
            """Pushed straight in until the tube lies wholly under the surface."""
            p = np.array(points, float) * MIRROR
            for _ in range(60):
                b = sample(S.surface, p) > -e["underSurfaceMm"]
                if not b.any():
                    break
                g = slope(S.surface, p[b])
                p[b] -= 0.05 * g / np.maximum(np.linalg.norm(g, axis=1), 1e-3)[:, None]
            return p
        c = tubes[0].c
        k = int(np.linalg.norm(c - np.array(e["joinNear"]) * MIRROR, axis=1).argmin())
        p = curve([c[k], c[k - 1], *deep(e["points"]), left("bs_n_cochlear_post")])
        p = np.vstack([c[k], p[np.linalg.norm(p - c[k], axis=1) > 0.35]])
        j = int(np.linalg.norm(p - c[k - 1], axis=1).argmin())
        return [{"tube": 0, "ring": k, "end": -1, "path": p, "r": e["radiusMm"]}, *({"tube": i} for i in range(1, len(tubes))),
                {"path": curve([p[j + 1], *deep([e["branchPoint"]]), left("bs_n_cochlear_ant")]), "r": e["radiusMm"]}]
    # the rootlets of the ninth, tenth and eleventh nerves, their inner ends led to the moved nuclei
    out = []
    for i, *to in d["rootlets"][name]:
        tb = tubes[i]
        end = np.array(to[0]) * MIRROR if not isinstance(to[0], str) else np.r_[table(nuc[f"bs_n_{to[0]}"]["table"])(np.array([to[1]]))[0], to[1]] * MIRROR
        inner0 = np.linalg.norm(tb.c[0] - end) < np.linalg.norm(tb.c[-1] - end)      # the tube starts inside
        c, r = (tb.c[::-1], tb.r[::-1]) if inner0 else (tb.c, tb.r)
        k = int(np.nonzero(sample(S.surface, np.clip(c, GRID_LO + 0.1, None)) < 0)[0][0])      # its first ring inside
        out.append({"tube": i, "ring": len(c) - 1 - k if inner0 else k, "end": -1 if inner0 else 0, "path": led_to(c, end, k)[k:], "r": r[k:]})
    if name == "glossopharyngeal":
        q = d["rootlets"]["glossopharyngealToSalivatory"]
        out += [{"tube": q["tube"]}, {"path": curve([tubes[q["tube"]].c[0], *(np.array(q["points"]) * MIRROR), left("bs_n_inf_salivatory")]), "r": q["radiusMm"]}]
    return out


NERVES = ("trigeminal", "abducens", "facial", "vestibulocochlear", "glossopharyngeal", "vagus", "accessory")   # laid anew inside
THIRD = "oculomotor"                                                                                          # drawn anew to the cistern


def move_nerve(name: str, nodes: list[dict], S: Solids) -> list[dict]:
    """A nerve's nodes (brainstem_build.tube_nodes) with its course laid anew: of NERVES that inside the brainstem, of
    THIRD that from its nucleus to the cistern. Each side from its own vertices."""
    out = []
    for nd in nodes:
        sg = -1 if nd["name"] == "L" else 1
        out.append(splice(nd, sg, nerve_changes(name, tubes_of(nd, sg), S)))
    return out
