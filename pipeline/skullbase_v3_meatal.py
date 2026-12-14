"""Skull base v3: the facial and vestibulocochlear nerves drawn through the internal acoustic meatus (the owner's choice
of 14 December 2026, "B and c"), in place of the OpenEar specimen's one label for the canal's contents.

Calibre (sourced): Reimann et al. 2024 (Otol Neurotol Open, PMC10962875), 3 T MRI, the nerves' cross-sections in the
internal auditory canal (mean ± SEM): facial nerve 1.04 mm² (its maximal cross-section, 155 ears), vestibular nerve
1.78 mm² (156 ears), cochlear nerve 1.23 mm² (the 10 normal-hearing ears, as its abstract and Table 3 give it; its
results text gives 1.12 for the same ears: TODO(verify)). Each is drawn round, of the same area (r = sqrt(A / pi)). The
vestibulocochlear trunk's 0.98 mm is DERIVED, not measured: a round section of the vestibular and cochlear areas added.
The calibre measured in the canal is carried along the cisternal part unchanged (the owner's choice; no open source
gives a cisternal calibre). (Reimann's abstract gives P = 0.001 for the facial nerve "stable with age" and 0.128 for the
vestibular nerve's decrease with age: the two look swapped, TODO(verify); it does not touch these figures.)

The canal (measured on this CT): sections square to its axis every STEP_MM from the porus outwards. The porus is the
specimen's canal contents' medial end (skullbase_v3.porus_point, the site's landmark "Internal acoustic meatus"): that
label is no longer drawn, but stays the evidence of where the canal's contents lie (the axis: from the porus to the
label's centre, which runs down the middle of the CT's lumen where bone closes it). In each section:
  bone: the routing's bone mask (skullbase_nerves.Grid.bone, the mask the model's bone surface is drawn from); a nerve's
  round section may reach at most BONE_TOL_MM into it (skullbase_v3_clearance.BONE_IN_MM, the model's own measure of
  "in the bone");
  the contents: where the meatus is open to the cistern (its first 4 to 8 mm, whose back wall is lower than the
  section reaches), bone does not bound it, so a nerve's centre lies inside the outline of the specimen's canal
  contents in that section (their 2D convex hull, vertices within 0.5 mm of the section), and in the CT's lumen there
  (the open region the outline's centre lies in).
Courses (a chosen rule, TODO(verify)): each nerve's centre in each section, found by relaxation: smooth along the canal,
off bone and inside the contents as above, the nerves' round sections never overlapping (their surfaces may touch; the
owner's rule for the meatal part only), the facial nerve drawn towards the anterosuperior quadrant (Sarı 2024,
PMC10955313; Dolovac 2026, PMC13134987). The vestibulocochlear nerve is one trunk to the canal's mid-length, where it
divides into its cochlear and vestibular nerves (Mei 2019, PMC6365480: "near the mid-portion"); there the two start side
by side, touching, their area-weighted centre on the trunk's. Their ends come from the specimen's labelled labyrinth:
the cochlear nerve's towards the cochlea's nearest point (the scala tympani), the vestibular nerve's towards the
vestibule's (the label of the scala vestibuli, vestibule and semicircular canals, without its points within
VEST_OFF_COCHLEA_MM of the scala tympani, which are the cochlea's scala vestibuli); the facial nerve's towards the
specimen's facial nerve's start. The vestibular nerve's superior and inferior divisions part near the canal's lateral
end (Péporté 2026, PMC13099288, citing anatomical studies), which this CT does not resolve: one vestibular nerve is drawn.
The end (the fundus as this CT shows it): the last section in which the three nerves fit by these rules (sections
beyond it are tried and fail), searched from S_MAX_MM inwards. Nothing is drawn through bone: the stretch from the facial
nerve's end to the specimen's facial nerve is left out and measured.
The routed cisternal courses (skullbase_v3_base, ending at the porus, which they reach along the petrous face from
below and behind) are joined to the canal courses by a cubic curve from JOIN_BACK_MM before the porus to JOIN_IN_MM
inside it (a chosen rule), and kept from overlapping one another there (part_apart): one centre line, one radius,
per nerve.
"""
from __future__ import annotations

import numpy as np
from scipy import ndimage
from scipy.spatial import Delaunay, cKDTree

AREA_MM2 = {"facial": 1.04, "vestibular": 1.78, "cochlear": 1.23}   # Reimann 2024 (PMC10962875), mean ± SEM, in the canal


def round_radius(area: float) -> float:
    return float(np.sqrt(area / np.pi))


R_VII = round_radius(AREA_MM2["facial"])                                # 0.575
R_VEST = round_radius(AREA_MM2["vestibular"])                           # 0.753
R_COCH = round_radius(AREA_MM2["cochlear"])                             # 0.626
R_VIII = round_radius(AREA_MM2["vestibular"] + AREA_MM2["cochlear"])    # 0.979: DERIVED (the two areas added)
RADIUS = {"VII": R_VII, "VIII": R_VIII, "cochlear": R_COCH, "vestibular": R_VEST}

STEP_MM = 0.25            # the sections along the canal
BONE_SMOOTH_MM = 0.35     # the bone mask's voxel steps rounded over this (Gaussian sigma)
FIELD_MM = 0.15           # the bone's distance field round the canal, this fine (and the margin kept for it)
POLISH_TURN_DEG = 8.0     # the final easing: points that turn by more than this (between 0.25 mm neighbours) ...
POLISH_ROUNDS = 300       # ... in this many rounds at most ...
POLISH_GAP_MM = 0.01      # ... keeping this much between nerves
TILT_MAX = 0.6            # the separation's allowance for slanted lines counted up to this slope
HALF_MM, PIX_MM = 5.0, 0.05  # each section sampled this far round the axis, this fine
BONE_TOL_MM = 0.25        # as skullbase_v3_clearance.BONE_IN_MM: a round section may reach this far into the bone mask
GAP_MM = 0.05             # the relaxation keeps the nerves this far apart (over a section's pixel; the check: >= 0, touching allowed)
SPLIT_SHARE = 0.5         # VIII divides at this share of the canal's length (Mei 2019: "near the mid-portion")
JOIN_BACK_MM = 6.0        # the routed course kept up to this far from the porus ... (chosen)
JOIN_SLAB_MM = 0.5        # ... or this far from the porus's section, whichever comes first, ...
JOIN_IN_MM = 1.0          # ... the canal's from this far in, a cubic curve between them (chosen)
APART_ZONE_MM = 8.0       # before the canal, the two lines within this of the porus kept from overlapping (chosen) ...
APART_ROUNDS = 400        # ... in up to this many rounds
APART_STEP = 0.15         # ... each pushing this share of the overlap
JOIN_SMOOTH_MM = 4.0      # then smoothed within this of the porus and this far into the canal ...
JOIN_SMOOTH_ROUNDS = 300  # ... in this many rounds, where that keeps every rule
S_MAX_MM = 16.0           # the end searched from here inwards
SLAB_MM = 0.5             # the contents' outline: the specimen label's vertices within this of the section
VEST_OFF_COCHLEA_MM = 1.0 # the vestibule label's points this far from the scala tympani (its cochlear scala vestibuli left out)
ROUNDS = 600              # relaxation rounds
FINAL_ROUNDS = 200        # ... then the constraints alone
SMOOTH_ROUNDS = 800       # ... then smoothed within them
FACIAL_PULL_MM = 0.01     # per round, the facial nerve drawn this far towards the anterosuperior quadrant
JOIN_TURN_MAX_DEG = 30.0  # the joined centre line turns by no more than this between points 0.5 mm apart where the
#                           cisternal and meatal parts meet (skullbase_v3.ENTRY_TURN_MAX_DEG, the model's own for nerves)


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def canal_frame(mass: np.ndarray, porus: np.ndarray):
    """The canal's axis (from the porus to the centre of the specimen's canal contents) and the section's axes: up (the
    frame's z, square to the axis) and anterior (the frame's +y side)."""
    ax = unit(mass.mean(0) - porus)
    up = unit(np.array([0, 0, 1.0]) - ax[2] * ax)
    ant = np.cross(up, ax)
    if ant[1] < 0:
        ant = -ant
    return ax, ant, up


class BoneField:
    """The bone mask's distance field in 3D round the canal: the mask (skullbase_nerves.Grid.bone, sampled at its nearest
    voxel) on a FIELD_MM grid in the frame over a box round the canal, its voxel steps rounded (BONE_SMOOTH_MM), and each
    point's distance to it (mm), so that a nerve's centre that far from it has its whole round section (any way the
    section turns) out of the mask."""

    def __init__(self, g, lo: np.ndarray, hi: np.ndarray):
        self.lo = lo
        n = np.ceil((hi - lo) / FIELD_MM).astype(int) + 1
        axes = [lo[k] + FIELD_MM * np.arange(n[k]) for k in range(3)]
        bone = np.zeros(tuple(n), bool)
        Y, Z = np.meshgrid(axes[1], axes[2], indexing="ij")
        for i, x in enumerate(axes[0]):
            bone[i] = g.in_bone(np.c_[np.full(Y.size, x), Y.ravel(), Z.ravel()]).reshape(Y.shape)
        # (the mask's 0.5 mm voxel steps rounded: smoothed over BONE_SMOOTH_MM and taken at half; a nerve pressed against
        # the wall followed each step, a turn of 57 degrees within half a millimetre)
        bone = ndimage.gaussian_filter(bone.astype(np.float32), BONE_SMOOTH_MM / FIELD_MM) >= 0.5
        self.bone = bone
        self.d = (ndimage.distance_transform_edt(~bone) * FIELD_MM).astype(np.float32)

    def __call__(self, P: np.ndarray) -> np.ndarray:
        return ndimage.map_coordinates(self.d, ((np.atleast_2d(P) - self.lo) / FIELD_MM).T, order=1, mode="nearest")

    def in_bone(self, P: np.ndarray) -> np.ndarray:
        i = np.clip(np.round((np.atleast_2d(P) - self.lo) / FIELD_MM).astype(int), 0, np.array(self.bone.shape) - 1)
        return self.bone[tuple(i.T)]


class Section:
    """One section square to the canal's axis: the bone mask, each pixel's distance to it, the contents' outline and
    the lumen region it lies in; where a nerve of radius r may have its centre (allowed(r)) and the nearest such pixel."""

    def __init__(self, g, field, mass_uvt, o, ax, ant, up, s):
        self.s = s
        self.c = o + s * ax
        self.ant, self.up = ant, up
        n = int(round(2 * HALF_MM / PIX_MM)) + 1
        self.g = np.linspace(-HALF_MM, HALF_MM, n)
        U, V = np.meshgrid(self.g, self.g, indexing="ij")
        X = self.c + U[..., None] * ant + V[..., None] * up
        self.bone = g.in_bone(X.reshape(-1, 3)).reshape(U.shape)
        self.free = field(X.reshape(-1, 3)).reshape(U.shape)       # (distance in 3D)
        q = mass_uvt[np.abs(mass_uvt[:, 2] - s) <= SLAB_MM][:, :2]
        self.ok = len(q) >= 4
        self._cache = {}
        if not self.ok:
            return
        try:
            tri = Delaunay(q)
        except Exception:
            self.ok = False
            return
        self.hull = (tri.find_simplex(np.c_[U.ravel(), V.ravel()]) >= 0).reshape(U.shape)
        lab, _ = ndimage.label(~self.bone)
        m = q.mean(0)
        i = self.px(m)
        k = lab[i]
        if k == 0:
            idx = np.argwhere(lab > 0)
            if not len(idx):
                self.ok = False
                return
            k = lab[tuple(idx[np.argmin(((self.uv(idx) - m) ** 2).sum(1))])]
        self.comp = lab == k
        self.centre = np.array([U[self.comp & self.hull].mean(), V[self.comp & self.hull].mean()]) if (self.comp & self.hull).any() else m

    def px(self, p):
        i = np.clip(np.round((np.asarray(p) + HALF_MM) / PIX_MM).astype(int), 0, len(self.g) - 1)
        return tuple(i)

    def uv(self, idx):
        return np.asarray(idx) * PIX_MM - HALF_MM

    def allowed(self, r, quad: bool = False):
        """Where a nerve of radius r may have its centre; quad: only in the anterosuperior quadrant (anterior of and
        above the centre of the lumen within the contents)."""
        if (r, quad) not in self._cache:
            a = (self.free >= r - BONE_TOL_MM + FIELD_MM) & self.hull & self.comp if self.ok else np.zeros_like(self.bone)
            if quad and self.ok:
                U, V = np.meshgrid(self.g, self.g, indexing="ij")
                a = a & (U > self.centre[0]) & (V > self.centre[1])
            if a.any():
                _, ind = ndimage.distance_transform_edt(~a, return_indices=True)
            else:
                ind = None
            self._cache[(r, quad)] = (a, ind)
        return self._cache[(r, quad)]

    def project(self, p, r, quad: bool = False):
        a, ind = self.allowed(r, quad)
        if ind is None:
            return p, False
        i = self.px(p)
        if a[i]:
            return p, True
        j = (ind[0][i], ind[1][i])
        return self.uv(j), True

    def to3d(self, p):
        return self.c + p[0] * self.ant + p[1] * self.up


def solve(secs: list, k_end: int, targets: dict, starts: dict) -> dict:
    """The centres (section coordinates) of VII over sections 0..k_end, of the trunk over 0..k_split and of the two
    divisions over k_split..k_end, by relaxation (see the module's note). Returns {name: (k0, X)}."""
    k_split = int(round(SPLIT_SHARE * k_end))
    span = {"VII": (0, k_end), "VIII": (0, k_split), "cochlear": (k_split, k_end), "vestibular": (k_split, k_end)}
    X = {}
    mid = 0.5 * (targets["cochlear"] + targets["vestibular"])
    for n, (k0, k1) in span.items():
        p0 = starts.get(n, starts["VIII"])
        p1 = targets.get(n, mid)
        t = np.linspace(0, 1, k1 - k0 + 1)[:, None]
        X[n] = p0 * (1 - t) + p1 * t
    wa = AREA_MM2["cochlear"] / (AREA_MM2["cochlear"] + AREA_MM2["vestibular"])
    # at the division the vestibular nerve lies on the side of the cochlear nerve its labelled end lies on (behind it:
    # Sarı 2024, the cochlear nerve's foramen anteroinferior, the vestibular nerves' posterior)
    d_div = unit(targets["vestibular"] - targets["cochlear"])
    pull = FACIAL_PULL_MM * unit([1.0, 1.0])
    # (the pull only from the division on, where the quadrant is the rule: before it, pressed against the open canal's
    # wall, the nerve followed its steps on the CT's 0.5 mm voxels)
    ramp = (np.arange(k_end + 1) >= k_split).astype(float)[:, None]
    def divide():
        # the division: the two side by side, touching, their area-weighted centre on the trunk's last centre
        c, v = X["cochlear"][0], X["vestibular"][0]
        d = d_div
        m = 0.5 * (wa * c + (1 - wa) * v + X["VIII"][-1])
        X["VIII"][-1] = m
        tilt = min(max(slope(X["cochlear"], 0), slope(X["vestibular"], 0)), TILT_MAX)
        w = (R_COCH + R_VEST) * np.sqrt(1 + tilt ** 2) + GAP_MM
        X["cochlear"][0] = m - d * w * (1 - wa)
        X["vestibular"][0] = m + d * w * wa

    def apart():
        # every pair present in a section (the trunk and its own divisions excepted), measured in 3D: a centre's
        # distance to the other nerve's line (its segments round that section), pushed apart in the section
        P3 = {n: np.array([secs[k0 + i].to3d(p) for i, p in enumerate(X[n])]) for n, (k0, k1) in span.items()}
        for k in range(k_end + 1):
            here = [n for n, (k0, k1) in span.items() if k0 <= k <= k1]
            for i_, a in enumerate(here):
                for b in here[i_ + 1:]:
                    if "VIII" in (a, b) and ({a, b} & {"cochlear", "vestibular"}):
                        continue
                    ia, ib = k - span[a][0], k - span[b][0]
                    need = RADIUS[a] + RADIUS[b] + GAP_MM
                    d_ab, q_b = point_line(P3[a][ia], P3[b], ib)
                    d_ba, q_a = point_line(P3[b][ib], P3[a], ia)
                    if min(d_ab, d_ba) >= need:
                        continue
                    dd = P3[a][ia] - q_b if d_ab <= d_ba else q_a - P3[b][ib]
                    sec = secs[k]
                    u_ = np.array([dd @ sec.ant, dd @ sec.up])
                    ln = np.linalg.norm(u_)
                    u_ = u_ / ln if ln > 1e-9 else unit([1.0, 0.3])
                    sh = 0.5 * (need - min(d_ab, d_ba)) * u_
                    X[a][ia] = X[a][ia] + sh
                    X[b][ib] = X[b][ib] - sh
                    P3[a][ia], P3[b][ib] = sec.to3d(X[a][ia]), sec.to3d(X[b][ib])

    def inside():
        # off bone and inside the contents
        for n, (k0, k1) in span.items():
            for k in range(k0, k1 + 1):
                X[n][k - k0], _ = secs[k].project(X[n][k - k0], RADIUS[n], n == "VII" and k >= k_split)

    for it in range(ROUNDS):
        # smooth along the canal (the ends drawn to their targets and starts)
        for _ in range(3):
            for n in X:
                Y = X[n]
                if len(Y) > 2:
                    Y[1:-1] += 0.25 * (Y[:-2] + Y[2:] - 2 * Y[1:-1])
        for n, p in targets.items():
            X[n][-1] += 0.2 * (p - X[n][-1])
        for n, p in starts.items():
            X[n][0] += 0.2 * (p - X[n][0])
        X["VII"] += pull * ramp
        divide()
        apart()
        inside()
    for it in range(FINAL_ROUNDS):     # the constraints alone, to settle
        divide()
        apart()
        inside()
    # then smoothed where that keeps every rule (the projection leaves the centres on the section's 0.1 mm pixels, which
    # zigzag from one section to the next): a point moves half way to its neighbours' mean only if it stays allowed and
    # no closer than touching to the other nerves in its section; the division's section stays as it is
    for it in range(SMOOTH_ROUNDS):
        for n, (k0, k1) in span.items():
            Y = X[n]
            for i in range(1, len(Y) - 1):
                k = k0 + i
                if k == k_split:
                    continue
                q = Y[i] + 0.5 * (0.5 * (Y[i - 1] + Y[i + 1]) - Y[i])
                a, _ = secs[k].allowed(RADIUS[n], n == "VII" and k >= k_split)
                if not a[secs[k].px(q)]:
                    continue
                ok = True
                q3 = secs[k].to3d(q)
                for m_, (m0, m1) in span.items():
                    if m_ == n or not (m0 <= k <= m1) or ("VIII" in (n, m_) and ({n, m_} & {"cochlear", "vestibular"})):
                        continue
                    L3 = np.array([secs[m0 + j].to3d(X[m_][j]) for j in range(max(0, k - m0 - 4), min(len(X[m_]), k - m0 + 5))])
                    if point_line(q3, L3, min(k - m0, 4) if k - m0 >= 4 else k - m0)[0] < RADIUS[n] + RADIUS[m_] + 0.01:
                        ok = False
                        break
                if ok:
                    Y[i] = q
    return {n: (span[n][0], X[n]) for n in X}, k_split


def point_line(p: np.ndarray, L: np.ndarray, i: int, w: int = 4):
    """The distance from p to the line L's segments round its i-th point (w either side), and the nearest point."""
    a, b = max(i - w, 0), min(i + w, len(L) - 1)
    best, q = np.inf, L[min(max(i, 0), len(L) - 1)]
    if b == a:
        return float(np.linalg.norm(p - L[a])), L[a]
    for j in range(a, b):
        A, B = L[j], L[j + 1]
        ab = B - A
        t = np.clip((p - A) @ ab / max(ab @ ab, 1e-12), 0, 1)
        c = A + t * ab
        d = np.linalg.norm(p - c)
        if d < best:
            best, q = d, c
    return float(best), q


def canal_gaps(secs: list, sol: dict) -> dict:
    """The least surface gap between the canal parts, in 3D (the trunk and its own divisions not compared)."""
    L = {n: resample(np.array([secs[k0 + i].to3d(p) for i, p in enumerate(X)]), 0.05) for n, (k0, X) in sol.items()}
    out = {}
    for a, b in (("VII", "VIII"), ("VII", "cochlear"), ("VII", "vestibular"), ("cochlear", "vestibular")):
        out[f"{a}|{b}"] = float(cKDTree(L[b]).query(L[a])[0].min()) - RADIUS[a] - RADIUS[b]
    return out


def turn_at(P: np.ndarray, o: np.ndarray, ax: np.ndarray, over: float) -> list:
    """Where (mm along the canal's axis) a line turns by more than `over` degrees between points 0.5 mm apart."""
    Q = resample(P, 0.5)
    d = np.diff(Q, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    t = np.degrees(np.arccos(np.clip((d[:-1] * d[1:]).sum(1), -1, 1)))
    return [[round(float((Q[i + 1] - o) @ ax), 1), round(float(t[i]))] for i in np.nonzero(t > over)[0]]


def slope(Y: np.ndarray, i: int) -> float:
    """How far a line moves across the sections per mm along the canal, at its i-th point."""
    a, b = max(i - 1, 0), min(i + 1, len(Y) - 1)
    return float(np.linalg.norm(Y[b] - Y[a]) / max((b - a) * STEP_MM, 1e-9))


def violations(secs: list, sol: dict, k_split: int) -> list:
    """Per section: (s, worst overlap between two nerves (mm, > 0 is overlap), worst reach into bone beyond BONE_TOL_MM,
    a centre outside the contents)."""
    out = []
    kmax = max(k0 + len(X) - 1 for k0, X in sol.values())
    for k in range(kmax + 1):
        here = {n: X[k - k0] for n, (k0, X) in sol.items() if k0 <= k < k0 + len(X)}
        ov = 0.0
        names = list(here)
        for i_, a in enumerate(names):
            for b in names[i_ + 1:]:
                if "VIII" in (a, b) and ({a, b} & {"cochlear", "vestibular"}):
                    continue
                ov = max(ov, RADIUS[a] + RADIUS[b] - float(np.linalg.norm(here[a] - here[b])))
        bone, out_c = 0.0, False
        for n, p in here.items():
            sec = secs[k]
            i = sec.px(p)
            bone = max(bone, RADIUS[n] - BONE_TOL_MM - float(sec.free[i]))
            out_c |= not (sec.hull[i] and sec.comp[i])
            if n == "VII" and k >= k_split:
                out_c |= not sec.allowed(RADIUS[n], True)[0][i]
        out.append((secs[k].s, ov, bone, out_c))
    return out


def resample(P: np.ndarray, step: float) -> np.ndarray:
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.arange(0, s[-1], step)
    t = np.r_[t, s[-1]] if s[-1] - t[-1] > 1e-6 else t
    return np.c_[[np.interp(t, s, P[:, k]) for k in range(3)]].T


def join(route: np.ndarray, canal: np.ndarray, o: np.ndarray) -> tuple[np.ndarray, int]:
    """The routed course (which ends at the porus, arriving along the petrous face from below and behind, nearly square
    to the canal) and the canal's course, joined: the route up to where it first comes JOIN_BACK_MM from the porus or
    JOIN_SLAB_MM from the porus's section (on the right the vestibulocochlear nerve's route reached the porus from just
    lateral to it, along the canal's open back), the canal's
    from JOIN_IN_MM in, and between them a cubic (Hermite) curve that leaves the one along its direction and arrives
    along the other's. Returns the joined line and the index of the canal's first kept point in it."""
    P = np.asarray(route, float)
    ax = unit(canal[-1] - o)
    near = np.nonzero((np.linalg.norm(P - o, axis=1) < JOIN_BACK_MM) | (((P - o) @ ax) > -JOIN_SLAB_MM))[0]
    i = max(int(near[0]) - 1, 0) if len(near) else len(P) - 1
    k = int(round(JOIN_IN_MM / STEP_MM))
    A, B = P[i], canal[k]
    tA = unit(P[i] - P[max(0, i - 3)])
    tB = unit(canal[min(k + 4, len(canal) - 1)] - canal[k])
    L = float(np.linalg.norm(B - A))
    n = max(4, int(np.ceil(L / 0.25)))
    t = np.linspace(0, 1, n + 1)[1:-1, None]
    h00, h10, h01, h11 = 2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2
    bridge = h00 * A + h10 * L * tA + h01 * B + h11 * L * tB
    out = np.vstack([P[:i + 1], bridge, canal[k:]])
    return out, i + 1 + len(bridge)


def part_apart(A: np.ndarray, ja: int, ra: float, B: np.ndarray, jb: int, rb: float, o: np.ndarray):
    """The two joined lines kept from overlapping before the canal (their joins and the routed courses' last
    APART_ZONE_MM): where a point of one lies closer to the other line than the two radii and GAP_MM, both are pushed
    apart, the push spread over the neighbouring points; then smoothed. The canal's parts (from ja, jb on) and the routed
    course beyond the zone stay. Returns the lines and the largest move."""
    A, B = A.copy(), B.copy()
    A0, B0 = A.copy(), B.copy()
    za = np.nonzero(np.linalg.norm(A[:ja] - o, axis=1) < APART_ZONE_MM)[0]
    zb = np.nonzero(np.linalg.norm(B[:jb] - o, axis=1) < APART_ZONE_MM)[0]
    za = za[(za > 0)]
    zb = zb[(zb > 0)]
    need = ra + rb + GAP_MM
    zb_set = set(zb.tolist())
    for _ in range(APART_ROUNDS):
        moved = False
        tb = cKDTree(B)
        d, j = tb.query(A[za])
        for i, dd, jj in zip(za, d, j):
            if dd < need:
                u_ = unit(A[i] - B[jj]) if dd > 1e-9 else unit([0.0, 0.0, 1.0])
                sh = APART_STEP * (need - dd) * u_
                if jj in zb_set:
                    A[i] += sh
                    B[jj] -= sh
                else:
                    A[i] += 2 * sh
                moved = True
        for P, z in ((A, za), (B, zb)):
            for i in z:
                if 0 < i < len(P) - 1:
                    P[i] += 0.25 * (P[i - 1] + P[i + 1] - 2 * P[i])
        if not moved:
            break
    return A, B, float(max(np.linalg.norm(A - A0, axis=1).max(), np.linalg.norm(B - B0, axis=1).max()))


def smooth_joined(lines: dict, secs: list, g, o: np.ndarray, rounds: int) -> dict:
    """The joined lines smoothed round their joins (from JOIN_SMOOTH_MM before the porus to JOIN_SMOOTH_MM into the canal)
    where that keeps every rule: a point moves half way to its neighbours' mean only if it then lies no closer to the other
    line than the two radii, its centre out of the bone mask, and, in the canal, allowed in its section (off bone and in
    the contents). lines: name -> (points, index of the canal's first point, radius)."""
    k_in = int(round(JOIN_IN_MM / STEP_MM))
    out = {n: P.copy() for n, (P, j, r) in lines.items()}
    names = list(lines)
    for _ in range(rounds):
        for n in names:
            P, (_, j, r) = out[n], lines[n]
            other = [m for m in names if m != n]
            for i in range(1, len(P) - 1):
                if np.linalg.norm(P[i] - o) > JOIN_SMOOTH_MM and i < j:
                    continue
                if i >= j and (k_in + i - j) * STEP_MM > JOIN_SMOOTH_MM:
                    break
                q = P[i] + 0.5 * (0.5 * (P[i - 1] + P[i + 1]) - P[i])
                if g.in_bone(q[None])[0]:
                    continue
                if i >= j:
                    sec = secs[k_in + i - j]
                    uv = np.array([(q - sec.c) @ sec.ant, (q - sec.c) @ sec.up])
                    if not sec.allowed(r)[0][sec.px(uv)]:
                        continue
                if any(point_line(q, out[m], int(np.argmin(np.linalg.norm(out[m] - q, axis=1))), 2)[0] < r + lines[m][2] + POLISH_GAP_MM
                       for m in other):
                    continue
                P[i] = q
    return out


def polish(lines: dict, field, secs: list, o: np.ndarray, ax: np.ndarray, k_split: int) -> tuple[dict, int]:
    """The drawn lines' new parts (from JOIN_BACK_MM before the porus on) eased where they turn by more than
    POLISH_TURN_DEG between neighbouring points: a point moves half way to its neighbours' mean only where every rule
    still holds there (in 3D: its distance to the bone mask at least its radius less BONE_TOL_MM and FIELD_MM; no
    closer to another nerve's line than the two radii and POLISH_GAP_MM, the trunk and its own divisions excepted; in
    the canal, inside the contents of its section, and VII in the anterosuperior quadrant from the division on).
    Returns the lines and how many points moved."""
    out = {n: P.copy() for n, P in lines.items()}
    moved = 0

    def ok(n, q):
        if field(q[None])[0] < RADIUS[n] - BONE_TOL_MM + FIELD_MM:
            return False
        for m_, Q in out.items():
            if m_ == n or ("VIII" in (n, m_) and ({n, m_} & {"cochlear", "vestibular"})):
                continue
            j = int(np.argmin(np.linalg.norm(Q - q, axis=1)))
            if point_line(q, Q, j, 2)[0] < RADIUS[n] + RADIUS[m_] + POLISH_GAP_MM:
                return False
        s_ = float((q - o) @ ax)
        if s_ >= 0:
            k = int(round(s_ / STEP_MM))
            if k >= len(secs) or not secs[k].ok:
                return False
            sec = secs[k]
            uv = np.array([(q - sec.c) @ sec.ant, (q - sec.c) @ sec.up])
            i = sec.px(uv)
            if not (sec.hull[i] and sec.comp[i]):
                return False
            if n == "VII" and k >= k_split and not sec.allowed(RADIUS[n], True)[0][i]:
                return False
        return True

    for _ in range(POLISH_ROUNDS):
        changed = False
        for n, P in out.items():
            for i in range(1, len(P) - 1):
                if float((P[i] - o) @ ax) < -JOIN_BACK_MM:
                    continue
                a, b = P[i] - P[i - 1], P[i + 1] - P[i]
                la, lb = np.linalg.norm(a), np.linalg.norm(b)
                if la < 1e-9 or lb < 1e-9:
                    continue
                if np.degrees(np.arccos(np.clip(a @ b / (la * lb), -1, 1))) <= POLISH_TURN_DEG:
                    continue
                q = P[i] + 0.5 * (0.5 * (P[i - 1] + P[i + 1]) - P[i])
                if ok(n, q):
                    P[i] = q
                    moved += 1
                    changed = True
        if not changed:
            break
    return out, moved


def ring_points(P: np.ndarray, r: float, step: float = 0.1, n: int = 24) -> np.ndarray:
    """Points round a centre line at radius r (every `step` along it, n round each ring)."""
    Q = resample(P, step)
    if len(Q) < 2:
        return Q
    T = np.gradient(Q, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    a = np.where(np.abs(T[:, :1]) < 0.9, np.array([[1.0, 0, 0]]), np.array([[0, 1.0, 0]]))
    N = np.cross(T, a)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    B = np.cross(T, N)
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return (Q[:, None] + r * (np.cos(ang)[None, :, None] * N[:, None] + np.sin(ang)[None, :, None] * B[:, None])).reshape(-1, 3)


def verify(final: dict, g, raw, secs: list, o: np.ndarray, ax: np.ndarray, sol: dict, k_split: int) -> dict:
    """The checks on the lines as drawn (3D, independent of the sections' pixels where it can be):
    surface gaps between the nerves along their whole drawn length (the trunk and its own divisions not compared): the
    least gap must be >= 0; how far into the bone mask a nerve's round section reaches in the canal and its join (points
    at radius - BONE_TOL_MM must lie out of the mask); the canal centres inside the contents and (VII, from the division
    on) in the anterosuperior quadrant, section by section."""
    pairs = (("VII", "VIII"), ("VII", "cochlear"), ("VII", "vestibular"), ("cochlear", "vestibular"))
    gaps, at = {}, {}
    for a, b in pairs:
        A, B = resample(final[a], 0.05), resample(final[b], 0.05)
        d = cKDTree(B).query(A)[0] - RADIUS[a] - RADIUS[b]
        gaps[f"{a}|{b}"] = round(float(d.min()), 3)
        at[f"{a}|{b}"] = sorted({round(float(x), 1) for x in ((A[d < 0] - o) @ ax)})[:10]
    bone = {}
    for n, P in final.items():
        for where, sel in (("canal", ((P - o) @ ax) >= 0), ("join", (((P - o) @ ax) < 0) & (np.linalg.norm(P - o, axis=1) < JOIN_BACK_MM + 1))):
            part = P[sel]
            if len(part) < 2:
                continue
            inner = ring_points(part, max(RADIUS[n] - BONE_TOL_MM, 0.0))
            ins = g.in_bone(inner)
            sq = (inner - o) @ ax
            bone.setdefault(n, {})[where] = {"innerInBone": int(ins.sum()), "atMm": sorted({round(float(x), 1) for x in sq[ins]})[:12],
                                             "innerInRawMask": int(raw.in_bone(inner).sum()), "ringPoints": int(len(inner)),
                                             "surfaceInBoneShare": round(float(g.in_bone(ring_points(part, RADIUS[n])).mean()), 3)}
    viol = violations(secs, sol, k_split)
    lat = range(k_split, k0_end(sol) + 1)
    vii_k0, vii_X = sol["VII"]
    as_share = float(np.mean([secs[k].allowed(RADIUS["VII"], True)[0][secs[k].px(vii_X[k - vii_k0])] for k in lat]))
    return {"surfaceGapMinMm": gaps, "overlapAtMm": at, "bone": bone,
            "sectionOverlapMaxMm": round(max(v_[1] for v_ in viol), 4), "sectionBoneMaxMm": round(max(v_[2] for v_ in viol), 4),
            "centresOutside": int(sum(v_[3] for v_ in viol)), "facialAnterosuperiorShare": round(as_share, 3)}


def k0_end(sol: dict) -> int:
    return max(k0 + len(X) - 1 for k0, X in sol.values())


def max_turn(P: np.ndarray) -> float:
    Q = resample(P, 0.5)
    d = np.diff(Q, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    return float(np.degrees(np.arccos(np.clip((d[:-1] * d[1:]).sum(1), -1, 1))).max()) if len(d) > 1 else 0.0


def side_courses(g, side: str, porus: np.ndarray, mass: np.ndarray, cochlea: np.ndarray, vestibule: np.ndarray,
                 facial_line: np.ndarray, route_vii: np.ndarray, route_viii: np.ndarray) -> dict:
    ax, ant, up = canal_frame(mass, porus)
    o = np.asarray(porus, float)
    rel = mass - o
    mass_uvt = np.c_[rel @ ant, rel @ up, rel @ ax]
    ks = np.arange(0, S_MAX_MM + 1e-9, STEP_MM)
    box = np.vstack([o - HALF_MM - 2, o + S_MAX_MM * ax - HALF_MM - 2, o + HALF_MM + 2, o + S_MAX_MM * ax + HALF_MM + 2])
    field = BoneField(g, box.min(0), box.max(0))
    secs = [Section(g, field, mass_uvt, o, ax, ant, up, float(s)) for s in ks]
    to_uv = lambda P, sec: np.array([(P - sec.c) @ ant, (P - sec.c) @ up])   # noqa: E731
    # the labyrinth's targets (labelled data)
    vest_only = vestibule[cKDTree(cochlea).query(vestibule)[0] > VEST_OFF_COCHLEA_MM]
    fac0 = facial_line[0] if np.linalg.norm(facial_line[0] - o) < np.linalg.norm(facial_line[-1] - o) else facial_line[-1]
    tried = []
    best = None
    k_last = max(k for k, sec in enumerate(secs) if sec.ok)
    for k_end in range(k_last, int(4.0 / STEP_MM), -1):
        sec = secs[k_end]
        if not sec.allowed(R_VEST)[0].any() or not sec.allowed(R_COCH)[0].any() or not sec.allowed(R_VII)[0].any():
            tried.append((sec.s, "no room for a nerve alone"))
            continue
        ref = sec.c + sec.centre[0] * ant + sec.centre[1] * up
        targets = {"VII": to_uv(fac0, sec),
                   "cochlear": to_uv(cochlea[cKDTree(cochlea).query(ref)[1]], sec),
                   "vestibular": to_uv(vest_only[cKDTree(vest_only).query(ref)[1]], sec)}
        # at the porus, the facial nerve in front of the trunk (the two arrive side by side from below and behind; the
        # facial nerve then turns up into the anterosuperior quadrant along the canal)
        s0 = secs[0]
        starts = {"VII": s0.centre + 0.5 * (R_VII + R_VIII + GAP_MM) * np.array([1.0, 0.0]),
                  "VIII": s0.centre - 0.5 * (R_VII + R_VIII + GAP_MM) * np.array([1.0, 0.0])}
        sol, k_split = solve(secs, k_end, targets, starts)
        bad = [v for v in violations(secs, sol, k_split) if v[1] > 1e-6 or v[2] > 1e-6 or v[3]]
        g3 = canal_gaps(secs, sol)
        if not bad and min(g3.values()) < 0:
            tried.append((sec.s, f"in 3D the nerves overlap: {g3}"))
            continue
        if not bad:
            best = (k_end, sol, k_split, targets)
            break
        tried.append((sec.s, f"{len(bad)} sections fail, first at s {bad[0][0]:.2f}: overlap {bad[0][1]:.3f}, bone {bad[0][2]:.3f}, outside {bad[0][3]}"))
    if best is None:
        raise SystemExit(f"meatal {side}: the nerves fit nowhere: {tried[-5:]}")
    k_end, sol, k_split, targets = best
    paths = {n: np.array([secs[k0 + i].to3d(p) for i, p in enumerate(X)]) for n, (k0, X) in sol.items()}
    # joined to the routed cisternal courses
    vii, jv = join(route_vii, paths["VII"], o)
    viii, j8 = join(route_viii, paths["VIII"], o)
    vii, viii, apart_mm = part_apart(vii, jv, R_VII, viii, j8, R_VIII, o)
    sm = smooth_joined({"VII": (vii, jv, R_VII), "VIII": (viii, j8, R_VIII)}, secs, field, o, JOIN_SMOOTH_ROUNDS)
    vii, viii = sm["VII"], sm["VIII"]
    final = {"VII": vii, "VIII": viii, "cochlear": paths["cochlear"], "vestibular": paths["vestibular"]}
    final, polished = polish(final, field, secs, o, ax, k_split)
    v = verify(final, field, g, secs, o, ax, sol, k_split)
    rel_c = {n: (X[-1] - secs[k0 + len(X) - 1].centre) for n, (k0, X) in sol.items()}
    quad = lambda p: ("anterior" if p[0] > 0 else "posterior") + ("superior" if p[1] > 0 else "inferior")   # noqa: E731
    new_part = {n: P[((P - o) @ ax) > -JOIN_BACK_MM - 2.0] for n, P in final.items()}
    report = {
        "axis": ax.round(4).tolist(), "porus": o.round(2).tolist(),
        "endMm": round(float(secs[k_end].s), 2), "splitMm": round(float(secs[k_split].s), 2),
        "endTried": [[round(s_, 2), w] for s_, w in tried],
        "facialEndToSpecimenMm": round(float(np.linalg.norm(paths["VII"][-1] - fac0)), 2),
        "facialSpecimenStartMm": round(float((fac0 - o) @ ax), 2),
        **v,
        "endQuadrant": {n: quad(p) for n, p in rel_c.items()},
        "endFromCentreMm": {n: [round(float(p[0]), 2), round(float(p[1]), 2)] for n, p in rel_c.items()},
        "turnMaxDeg": {n: round(max_turn(P), 1) for n, P in new_part.items()},
        "turnsOver20At": {n: turn_at(P, o, ax, 20.0) for n, P in new_part.items()},
        "apartMovedMm": round(apart_mm, 2),
        "polishedPoints": polished,
        "canalLengthMm": {n: round(float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum()), 1) for n, P in paths.items()},
        "radiusMm": {n: round(RADIUS[n], 3) for n in RADIUS},
        "targets": {n: [round(float(x), 2) for x in p] for n, p in targets.items()},
    }
    return {"VII": vii, "VIII": viii, "cochlear": paths["cochlear"], "vestibular": paths["vestibular"],
            "canalVII": paths["VII"], "canalVIII": paths["VIII"], "report": report, "frame": (o, ax, ant, up)}


def build(g, porus: dict, meatus: dict, routes: dict) -> dict:
    """Both sides: {side: side_courses(...)}; routes: (name, side) -> {"path", ...} as skullbase_v3_base routes them."""
    out = {}
    for s in ("R", "L"):
        m = meatus[s]
        out[s] = side_courses(g, s, np.asarray(porus[s], float), m["mass"], m["cochlea"], m["vestibule"], m["facial"],
                              routes[("Facial nerve (VII)", s)]["path"], routes[("Vestibulocochlear nerve (VIII)", s)]["path"])
        r = out[s]["report"]
        print("meatal", s, {k: r[k] for k in ("endMm", "splitMm", "facialEndToSpecimenMm", "surfaceGapMinMm", "bone", "endQuadrant",
                                              "facialAnterosuperiorShare", "turnMaxDeg", "centresOutside")})
    return out
