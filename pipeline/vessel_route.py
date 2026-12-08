"""Skull base v3's fitted cerebellar arteries (the superior cerebellar artery's and the PICA's fitted courses, the
anterior inferior cerebellar artery) kept out of the fitted hindbrain by re-drawing their centre lines, not by pushing
their surfaces.

Until December 2026 skullbase_v3_clearance.py pushed each surface vertex of these tubes out of the fitted cerebellum on
its own (push_out). Where a course lay millimetres deep (the PICA's branches up to 6.5 mm in the template cerebellum,
which has no fissures for them) the push squashed the tube onto the surface and tore it into flat, blade-like triangles
(up to 17 mm long; 30 to 41 % of the PICA's surface flat). Here the centre line is moved instead, and the tube is swept
round it again:

  * Router.clear: only where a tube's surface enters the fitted hindbrain (TRIGGER_MM: sd + r > 0; the brainstem and
    the cerebellum, each connected piece, a lobule, filled on its own: skullbase_v3_clearance.fill_pieces) is a stretch
    re-drawn, along the cheapest path through free space from the last free point before it to the first after it
    (a voxel is free where the tube's surface keeps PATH_MM off the hindbrain and does not enter the drawn bone; the
    cost per mm grows with the distance from the original stretch, so the path keeps near it), then smoothed along
    its length where that keeps it free. The bone blocks a path but never starts one: the anterior inferior cerebellar
    artery's loop towards the internal acoustic meatus stays where it touches bone.
  * attach_branches: a branch starts where it started on its parent (the parent's new line, at the point nearest the
    one it left from), its start's move fading along it.
  * Poses (route_poses): in each of the brain's shapes the rest centre line is carried by the cerebellum
    (skullbase_v3_pica.carried_by_shapes), routed the same way against the hindbrain as that shape poses it, and swept
    with the rest frames; the shape is the difference. A pose leaves exactly at rest what it does not touch: a point
    the carry moves less than UNTOUCHED_CARRY_MM, where the posed hindbrain lies where the rest one does (its signed
    distance there the same within UNTOUCHED_SD_MM), is not routed, smoothed or netted, and the shape there is zero;
    only stretches holding a touched point are re-drawn, their ends held at rest. (Until December 2026 every carried
    line was routed again, and routing an already routed line is not exactly repeatable: the left PICA moved up to
    1.6 mm in the right side's poses.)
  * push_stations: skullbase_v3_clearance.py's safety net: cross-sections moved whole (a Gaussian along the vessel),
    at most NET_CAP_MM in all; in a pose only the touched stations, starting from the rest net's moves.

The numbers this was accepted on (December 2026, stage 1 of the fix, scratch builds): every course flat under 1 %, its
longest edge at most 3 mm, its 10th-percentile roundness at least 0.6, in every pose; see skullbase_v3_clearance.py's
route_check for the one accepted exception.
"""
from __future__ import annotations

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

# the fitted courses drawn by this router (at rest and in each shape of the brain) instead of being pushed
ROUTED = ("Anterior inferior cerebellar artery", "Superior cerebellar artery (fitted course)",
          "Posterior inferior cerebellar artery (fitted course)")
TRIGGER_MM = 0.00        # a stretch is re-drawn where the tube's surface comes this near the hindbrain (0: enters it)
PATH_MM = 0.30           # a re-drawn path keeps the tube's surface this far off the hindbrain
COST_MM = 1.0            # the path's cost per mm: 1 + (distance from the original stretch / COST_MM)^2
SEARCH_MM = 12.0         # the path is searched in the stretch's box grown by this (then by twice this)
NO_PATH_COST = 200.0     # no free path between the ends: the path crossing least, at this cost per mm of overlap
SMOOTH_MM = 1.5          # a re-drawn path smoothed along its length (Gaussian), ...
SMOOTH_ROUNDS = 12       # ... in this many rounds; a point the smoothing would take back in stays where it was
GRID_STEP = 0.5          # the centre lines' resampling for the tubes (the PICA's; the others thinned as SB.tube thins)
SIDES = 8                # the tubes' rings
NET_SIGMA_MM = 1.5       # the safety net: a cross-section's push spread along the vessel with this Gaussian, ...
NET_STEP_MM = 0.5        # ... at most this per round, ...
NET_ROUNDS = 80          # ... in at most this many rounds, ...
NET_CAP_MM = 1.0         # ... and at most this far in all
RADIUS_STEP_MM = 0.01   # a stretch's radius (its largest) rounded up to this for the router's masks
UNTOUCHED_CARRY_MM = 0.02  # (poses) a centre-line point the carry moves less than this, ...
UNTOUCHED_SD_MM = 0.05     # ... where the posed hindbrain's signed distance differs from the rest one's by less than
                           # this, is untouched by the pose: it stays exactly at rest (no route, smoothing or net)
SHAPES = ("telovelar", "retrosigmoid", "farLateral", "farLateralBack")


# ---------------------------------------------------------------- fields
def signed_distance(inside: np.ndarray, step: float) -> np.ndarray:
    """mm from a mask's surface, positive inside."""
    return (ndimage.distance_transform_edt(inside) - ndimage.distance_transform_edt(~inside)) * step


def pieces_inside(meshes: list, lo: np.ndarray, shape: tuple, step: float) -> np.ndarray:
    """The meshes' inside on a grid, each connected piece filled on its own (skullbase_v3_clearance.fill_pieces)."""
    import skullbase_v3_clearance as CL
    inside = np.zeros(shape, bool)
    for v, t in meshes:
        inside |= CL.fill_pieces(v, t, lo, shape, step)
    return inside


def bone_inside(lo: np.ndarray, shape: tuple, step: float, bone) -> np.ndarray:
    """The drawn bone (skullbase_v3_clearance.DrawnBone) on the grid, slice by slice."""
    m = np.zeros(shape, bool)
    ii, jj = np.meshgrid(np.arange(shape[0]), np.arange(shape[1]), indexing="ij")
    for k in range(shape[2]):
        P = lo + np.c_[ii.ravel(), jj.ravel(), np.full(ii.size, k)] * step
        m[:, :, k] = (bone(P) > 0).reshape(ii.shape)
    return m


def arc(P: np.ndarray) -> np.ndarray:
    return np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]


class Router:
    """The router against one hindbrain (at rest or as a shape poses it): sd_h, sd_b the hindbrain's and the bone's
    signed distances on one grid (lo, step). clear(P, r) has the hindbrain clearance's signature."""

    def __init__(self, sd_h: np.ndarray, sd_b: np.ndarray, lo: np.ndarray, step: float):
        self.sd_h, self.sd_b, self.lo, self.step = sd_h, sd_b, np.asarray(lo, float), float(step)
        self.shape = np.array(sd_h.shape)
        self._free = {}
        self.stats = dict(stretches=0, noPath=0, noPathDeepestMm=0.0, startsInside=0, endsInside=0)

    def at(self, f: np.ndarray, P: np.ndarray) -> np.ndarray:
        return ndimage.map_coordinates(f, ((np.asarray(P, float) - self.lo) / self.step).T, order=1, mode="nearest")

    def vox(self, P: np.ndarray) -> np.ndarray:
        return np.rint((np.asarray(P) - self.lo) / self.step).astype(int)

    def free(self, R: float) -> np.ndarray:
        """Where a tube of radius R may run: PATH_MM off the hindbrain, out of the bone (its surface may touch it). (The
        last few masks are kept: clear rounds R up to RADIUS_STEP_MM, so a course's stretches share them.)"""
        if R not in self._free:
            if len(self._free) >= 8:
                self._free.pop(next(iter(self._free)))
            self._free[R] = (self.sd_h < -(R + PATH_MM)) & (self.sd_b < -R)
        return self._free[R]

    def nearest_free(self, p: np.ndarray, R: float) -> np.ndarray:
        for m in (6.0, 12.0, 24.0):
            a = np.maximum(self.vox(p - m), 0)
            b = np.minimum(self.vox(p + m) + 1, self.shape)
            sub = self.free(R)[a[0]:b[0], a[1]:b[1], a[2]:b[2]]
            if sub.any():
                X = self.lo + (np.argwhere(sub) + a) * self.step
                return X[np.argmin(np.linalg.norm(X - p, axis=1))]
        return np.asarray(p, float)

    def _cost_box(self, pts: np.ndarray, margin: float):
        a = np.maximum(self.vox(pts.min(0) - margin), 0)
        b = np.minimum(self.vox(pts.max(0) + margin) + 1, self.shape)
        seed = np.ones(tuple(b - a), bool)
        for p in pts:
            q = self.vox(p) - a
            if (q >= 0).all() and (q < seed.shape).all():
                seed[tuple(q)] = False
        return a, b, ndimage.distance_transform_edt(seed) * self.step

    def path(self, A: np.ndarray, B: np.ndarray, S: np.ndarray, R: float) -> np.ndarray:
        """The cheapest path from A to B through free space near the stretch S (voxel centres, A's and B's included)."""
        from skimage.graph import MCP_Geometric
        pts = np.vstack([S, A[None], B[None]])
        for margin in (SEARCH_MM, 2 * SEARCH_MM):
            a, b, d = self._cost_box(pts, margin)
            free = self.free(R)[a[0]:b[0], a[1]:b[1], a[2]:b[2]]
            cost = np.where(free, 1.0 + (d / COST_MM) ** 2, np.inf)
            sa = np.clip(self.vox(A) - a, 0, np.array(free.shape) - 1)
            sb = np.clip(self.vox(B) - a, 0, np.array(free.shape) - 1)
            for q in (sa, sb):
                if not np.isfinite(cost[tuple(q)]):
                    cost[tuple(q)] = 1.0
            m = MCP_Geometric(cost, fully_connected=True)
            cum, _ = m.find_costs([tuple(sa)], [tuple(sb)])
            if np.isfinite(cum[tuple(sb)]):
                return self.lo + (np.array(m.traceback(tuple(sb)), float) + a) * self.step
        # (no free path: the two ends in parts of the free space the hindbrain or the bone seals from each other)
        self.stats["noPath"] += 1
        a, b, d = self._cost_box(pts, SEARCH_MM)
        sl = tuple(slice(x, y) for x, y in zip(a, b))
        over = np.maximum(self.sd_h[sl] + R + PATH_MM, 0) + np.maximum(self.sd_b[sl] + R, 0)
        m = MCP_Geometric(1.0 + (d / COST_MM) ** 2 + NO_PATH_COST * over, fully_connected=True)
        sa = np.clip(self.vox(A) - a, 0, np.array(over.shape) - 1)
        sb = np.clip(self.vox(B) - a, 0, np.array(over.shape) - 1)
        m.find_costs([tuple(sa)], [tuple(sb)])
        path = self.lo + (np.array(m.traceback(tuple(sb)), float) + a) * self.step
        self.stats["noPathDeepestMm"] = max(self.stats["noPathDeepestMm"], float(self.at(self.sd_h, path).max()))
        return path

    def _ok(self, Q: np.ndarray, R: float) -> np.ndarray:
        return (self.at(self.sd_h, Q) < -(R + PATH_MM)) & (self.at(self.sd_b, Q) < -R)

    def smooth(self, Q: np.ndarray, R: float) -> np.ndarray:
        """A re-drawn path smoothed along its length, its ends held; a point the smoothing would take back in stays."""
        if len(Q) < 5:
            return Q
        Q0 = Q.copy()
        for _ in range(SMOOTH_ROUNDS):
            S = ndimage.gaussian_filter1d(Q, SMOOTH_MM / self.step, axis=0, mode="nearest")
            S[0], S[-1] = Q0[0], Q0[-1]
            Q = np.where(self._ok(S, R)[:, None], S, Q)
        return Q

    def clear(self, P: np.ndarray, r, onto=None, soft: bool = False, hold_start: bool = False, hold=None) -> np.ndarray:
        """A centre line (radii r) with each stretch whose tube enters the hindbrain re-drawn through free space; as
        many points back (so the step's radii still match them). onto and soft are hindbrain_clearance's own options
        for the branches laid onto the brainstem; not used here. hold_start: the first point stays (a branch's start
        on its parent); hold: a mask of points that stay where they are (a pose's untouched points), so that a
        re-drawn stretch ends on them."""
        P = np.array(P, float)
        r = np.broadcast_to(np.asarray(r, float), (len(P),))
        bad = self.at(self.sd_h, P) + r + TRIGGER_MM > 0
        if hold_start:
            bad[0] = False
        if hold is not None:
            bad &= ~np.asarray(hold, bool)
        if not bad.any():
            return P
        out = P.copy()
        i = 0
        while i < len(P):
            if not bad[i]:
                i += 1
                continue
            j = i
            while j + 1 < len(P) and bad[j + 1]:
                j += 1
            self.stats["stretches"] += 1
            R = np.ceil(float(r[max(i - 1, 0):j + 2].max()) / RADIUS_STEP_MM - 1e-9) * RADIUS_STEP_MM
            if i > 0:
                A = P[i - 1]
            else:
                self.stats["startsInside"] += 1
                A = self.nearest_free(P[0], R)
            if j < len(P) - 1:
                B = P[j + 1]
            else:
                self.stats["endsInside"] += 1
                B = self.nearest_free(P[-1], R)
            path = self.path(A, B, P[i:j + 1], R)
            path = np.vstack([A, path[1:-1], B]) if len(path) > 2 else np.vstack([A, B])
            path = self.smooth(path, R)
            n = j - i + 1
            if i == 0 and j == len(P) - 1:
                out[:] = _resample_n(np.vstack([path[:1], path, path[-1:]]), n)
            elif i == 0:
                out[0:j + 1] = np.vstack([path[:1], _resample_n(path, n - 1)]) if n > 1 else path[:1]
            elif j == len(P) - 1:
                out[i:] = np.vstack([_resample_n(path, n - 1), path[-1:]]) if n > 1 else path[-1:]
            else:
                out[i:j + 1] = _resample_n(path, n)
            i = j + 1
        return out


def _resample_n(Q: np.ndarray, n: int) -> np.ndarray:
    """n points evenly along a path, its two ends left out."""
    if n <= 0:
        return np.zeros((0, 3))
    d = arc(Q)
    if d[-1] < 1e-9:
        return np.repeat(Q[:1], n, 0)
    t = np.linspace(0, d[-1], n + 2)[1:-1]
    return np.stack([np.interp(t, d, Q[:, k]) for k in range(3)], 1)


def _fade(P: np.ndarray, shift: np.ndarray) -> np.ndarray:
    """A line's start moved by shift, the move fading out (smoothstep) over max(5 mm, twice the move)."""
    L = max(5.0, 2 * float(np.linalg.norm(shift)))
    f = np.clip(1 - arc(P) / L, 0, 1)
    f = f * f * (3 - 2 * f)
    return P + f[:, None] * shift


# ---------------------------------------------------------------- branches
def attach_branches(runs: list, raw: list, router: Router, rr) -> list:
    """Each branch (runs[1:]) put back on its parent: the parent (an earlier run) and point it left from are found on the
    step's unrouted lines (raw); its start goes to the parent's new line at the point nearest that one, the move
    fading along it, and the branch is routed again with its start held. rr(r): the radii it is routed at."""
    runs = [(np.array(P, float), np.array(r, float)) for P, r in runs]
    for i in range(1, len(runs)):
        best = None
        for k in range(i):
            d, j = cKDTree(raw[k][0]).query(raw[i][0][0])
            if best is None or d < best[0]:
                best = (d, k, j)
        _, k, j = best
        Pk = runs[k][0]
        X = Pk[cKDTree(Pk).query(raw[k][0][j])[1]]
        P, r = runs[i]
        runs[i] = (router.clear(_fade(P, X - P[0]), rr(r), hold_start=True), r)
    return runs


def parents(runs: list) -> list:
    """(branch, parent run, parent point) for each branch: the earlier run's point nearest its start."""
    out = []
    for i in range(1, len(runs)):
        best = None
        for k in range(i):
            d, j = cKDTree(runs[k][0]).query(runs[i][0][0])
            if best is None or d < best[0]:
                best = (d, k, j)
        out.append((i, best[1], best[2]))
    return out


# ---------------------------------------------------------------- tubes
END_GAP_MM = 0.05         # (resample) a regular point this near the line's end is left out: it would make a ring of
                          # almost no length before the end, and its triangles degenerate (found in December 2026 on one
                          # of the PICA's branches: 1.2e-4 mm2 at rest, 5.8e-5 mm2 in a pose)


def resample(P: np.ndarray, r: np.ndarray, step: float = GRID_STEP) -> tuple[np.ndarray, np.ndarray]:
    """A centre line and its radii resampled every `step` mm, both ends kept (a regular point within END_GAP_MM of the
    end left out; a line shorter than that is its two ends). A one-point run cannot be a tube: an error."""
    if len(P) < 2:
        raise ValueError(f"a run of {len(P)} point(s) cannot be resampled into a tube")
    d = arc(P)
    t = np.r_[0.0, np.arange(step, d[-1] - END_GAP_MM, step), d[-1]]
    return np.stack([np.interp(t, d, P[:, k]) for k in range(3)], 1), np.interp(t, d, r)


def sweep(P: np.ndarray, r: np.ndarray, N0: np.ndarray | None = None, sides: int = SIDES):
    """A tube round a centre line with a radius per point, one ring per point (so a pose's tube, swept with the rest
    pose's frames N0, has the rest tube's vertices), closed with end caps (skullbase_brain.sweep's layout).
    Returns positions, triangles and the frames used."""
    import skullbase_brain as BR
    T, N, B = BR.frames(P, N0)
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    dirs = np.cos(ang)[None, :, None] * N[:, None, :] + np.sin(ang)[None, :, None] * B[:, None, :]
    pos = np.vstack([(P[:, None, :] + np.asarray(r, float)[:, None, None] * dirs).reshape(-1, 3), P[[0, -1]]])
    _, _, tris, _ = BR.sweep(P, 1.0, N0, sides)
    return pos, tris, N


def route_poses(rest: list, router_for, carry, rr, tube_r, branches: bool, rest_router: Router) -> tuple[dict, dict, dict]:
    """Each shape's tube displacement for a course drawn at rest by `rest` [(points, radii)] per run: the centre lines
    carried (carry(points, shape)), a branch's start moved as its posed parent moved at the point it leaves from
    (branches=True: the PICA), routed against the hindbrain as the shape poses it (router_for(shape)), swept with the
    rest frames. A point the pose does not touch (untouched: UNTOUCHED_CARRY_MM, UNTOUCHED_SD_MM against rest_router)
    stays exactly at rest: it is not routed, and its ring's displacement is exactly zero; a re-drawn stretch ends on
    such points. Returns ({shape: displacement of the rest tube's vertices}, {shape: how far the routed line lies from
    the carried one, median and max mm, and the untouched share}, {shape: the touched points, as [start, end) ranges
    of the runs' points taken one after another})."""
    att = {i: (k, j) for i, k, j in parents(rest)} if branches else {}
    V0, N0 = [], []
    for Q, r in rest:
        v, _, N = sweep(Q, tube_r(r))
        V0.append(v)
        N0.append(N)
    V0 = np.vstack(V0)
    sd0 = [rest_router.at(rest_router.sd_h, Q) for Q, _ in rest]
    shapes, depart, touched_all = {}, {}, {}
    for sh in SHAPES:
        router = router_for(sh)
        new, dep, touched, parts = [], [], [], []
        for i, (Q, r) in enumerate(rest):
            Qc = Q + carry(Q, sh)
            if i in att:
                k, j = att[i]
                Qc = _fade(Qc, (new[k][j] - rest[k][0][j]) - (Qc[0] - Q[0]))     # (its start moved as the parent there)
            t = (np.linalg.norm(Qc - Q, axis=1) >= UNTOUCHED_CARRY_MM) | (np.abs(router.at(router.sd_h, Q) - sd0[i]) >= UNTOUCHED_SD_MM)
            Qc[~t] = Q[~t]
            Qr = router.clear(Qc, rr(r), hold_start=i in att, hold=~t) if t.any() else Qc
            Qr[~t] = Q[~t]
            new.append(Qr)
            dep.append(np.linalg.norm(Qr - Qc, axis=1))
            touched.append(t)
            v = sweep(Qr, tube_r(r), N0[i])[0] - V0[sum(len(q) * SIDES + 2 for q, _ in rest[:i]):][:len(Q) * SIDES + 2]
            still = np.r_[np.repeat(~t, SIDES), ~t[0], ~t[-1]]          # (each point's ring, then the two cap centres)
            v[still] = 0.0
            parts.append(v)
        shapes[sh] = np.vstack(parts)
        dd, tt = np.concatenate(dep), np.concatenate(touched)
        depart[sh] = {"routeFromCarriedMedianMm": round(float(np.median(dd)), 2), "routeFromCarriedMaxMm": round(float(dd.max()), 2),
                      "untouchedShare": round(float(1 - tt.mean()), 4)}
        touched_all[sh] = ranges(tt)
    return shapes, depart, touched_all


def ranges(mask: np.ndarray) -> list:
    """A mask as [start, end) ranges of its true entries."""
    m = np.r_[False, np.asarray(mask, bool), False].astype(np.int8)
    d = np.diff(m)
    return [[int(a), int(b)] for a, b in zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0])]


def from_ranges(rg: list, n: int) -> np.ndarray:
    """ranges() back to a mask of n entries."""
    m = np.zeros(n, bool)
    for a, b in rg:
        m[a:b] = True
    return m


def tube_nodes(rest: list, tube_r) -> tuple[np.ndarray, np.ndarray]:
    """The rest tube of a course's runs: positions, triangles (runs one after another)."""
    vs, ts, off = [], [], 0
    for Q, r in rest:
        v, t, _ = sweep(Q, tube_r(r))
        vs.append(v)
        ts.append(np.asarray(t) + off)
        off += len(v)
    return np.vstack(vs), np.vstack(ts)


# ---------------------------------------------------------------- the safety net
def stations(V: np.ndarray, F: np.ndarray, sides: int = SIDES) -> dict:
    """A swept tube's centre line recovered from its mesh (each run a closed piece of `sides`-cornered rings and two cap
    centres: a ring's mean is its centre), and each vertex's station: the nearest centre point of its own run."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    F = np.asarray(F).reshape(-1, 3)
    n = len(V)
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
    _, lab = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(n, n)), directed=False)
    first = {}
    for i, l_ in enumerate(lab):
        first.setdefault(l_, i)
    cl, st, st_runs, base = [], np.zeros(n, int), [], 0
    for l_ in sorted(first, key=first.get):
        idx = np.nonzero(lab == l_)[0]
        assert (np.diff(idx) == 1).all() and len(idx) % sides == 2, "not a swept tube"
        m = (len(idx) - 2) // sides
        C = V[idx[:m * sides]].reshape(m, sides, 3).mean(1)
        st[idx] = cKDTree(C).query(V[idx])[1] + base
        cl.append(C)
        st_runs.append(np.arange(base, base + m))
        base += m
    return {"st": st, "cl": np.vstack(cl), "st_runs": st_runs}


def push_stations(Q: np.ndarray, field, tb: dict, goal, cap: float = NET_CAP_MM, rest_moved: np.ndarray | None = None,
                  frozen: np.ndarray | None = None, station_moves: bool = False) -> np.ndarray:
    """The safety net: a tube's surface (Q) out of a field (skullbase_v3_clearance.Field) to `goal` mm, its cross-sections
    moved whole: each round, per station, the largest need of its points below the goal along their need-weighted mean
    gradient, spread along its run with a Gaussian (NET_SIGMA_MM; the largest push winning), at most NET_STEP_MM a round,
    at most `cap` in all. Returns the displacement (per vertex; per station with station_moves).
    In a pose (rest_moved: the rest net's move of each station; frozen: the stations the pose does not touch) a frozen
    station keeps the rest net's move exactly and is not pushed; a touched one starts from the rest net's move of the
    nearest frozen station of its run, fading with a Gaussian (NET_SIGMA_MM) of the distance along the run, so the
    stretch meets its held ends without a step."""
    st, cl = tb["st"], tb["cl"]
    ns = len(cl)
    ac, run_of = np.zeros(ns), np.zeros(ns, int)
    for k, idx in enumerate(tb["st_runs"]):
        ac[idx] = arc(cl[idx]) if len(idx) > 1 else 0
        run_of[idx] = k
    moved = np.zeros((ns, 3))
    fz = np.zeros(ns, bool) if frozen is None else np.asarray(frozen, bool)
    if rest_moved is not None and fz.any():
        moved[fz] = rest_moved[fz]
        for idx in tb["st_runs"]:
            f = idx[fz[idx]]
            if not len(f) or len(f) == len(idx):
                continue
            free = idx[~fz[idx]]
            dist = np.abs(ac[free][:, None] - ac[f][None])
            near = f[np.argmin(dist, axis=1)]
            moved[free] = rest_moved[near] * np.exp(-dist.min(1) ** 2 / (2 * NET_SIGMA_MM ** 2))[:, None]
    goal = np.broadcast_to(goal, (len(Q),))
    for _ in range(NET_ROUNDS):
        X = Q + moved[st]
        s_ = field.at(field.sd, X)
        bad = (s_ < goal) & ~fz[st]
        if not bad.any():
            break
        g = np.stack([field.at(field.grad[k], X[bad]) for k in range(3)], 1)
        g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
        nv = (goal - s_)[bad] + 0.05
        sb = st[bad]
        need_s = np.zeros(ns)
        np.maximum.at(need_s, sb, nv)
        dir_s = np.zeros((ns, 3))
        np.add.at(dir_s, sb, g * nv[:, None])
        dir_s /= np.maximum(np.linalg.norm(dir_s, axis=1, keepdims=True), 1e-9)
        need, vec = np.zeros(ns), np.zeros((ns, 3))
        for i in np.nonzero(need_s > 0)[0]:
            idx = tb["st_runs"][run_of[i]]
            w = need_s[i] * np.exp(-(ac[idx] - ac[i]) ** 2 / (2 * NET_SIGMA_MM ** 2))
            m = w > need[idx]
            need[idx[m]] = w[m]
            vec[idx[m]] = dir_s[i]
        room = cap - np.linalg.norm(moved, axis=1)
        k = (need > 1e-3) & (room > 0) & ~fz
        if not k.any():
            break
        moved[k] += vec[k] * np.minimum(np.minimum(need[k], NET_STEP_MM), room[k])[:, None]
    return moved if station_moves else moved[st]


# ---------------------------------------------------------------- shape measures (the route check's)
def shape_measures(P: np.ndarray, F: np.ndarray) -> dict:
    """A tube's shape: its flat share (surface whose face normals within PLATE_MM form a sheet, not a tube), its longest
    edge, the 10th percentile of its cross-sections' roundness (geodesic bands along it, the smaller over the larger
    spread across its axis; 1 round, 0 flat) and its degenerate faces."""
    F = np.asarray(F).reshape(-1, 3)
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    cr = np.cross(b - a, c - a)
    area = 0.5 * np.linalg.norm(cr, axis=1)
    fn = cr / np.maximum(2 * area[:, None], 1e-12)
    cen = (a + b + c) / 3
    plate = np.ones(len(F))
    for i, nb in enumerate(cKDTree(cen).query_ball_point(cen, PLATE_MM)):
        w, n = area[nb], fn[nb]
        l_ = np.sort(np.linalg.eigvalsh((n * w[:, None]).T @ n / max(w.sum(), 1e-12)))[::-1]
        plate[i] = l_[1] / max(l_[0], 1e-12)
    e = np.stack([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1), np.linalg.norm(a - c, axis=1)], 1).max(1)
    rr = _roundness(P, F)
    return {"flatShare": round(float(area[plate < PLATE_INDEX].sum() / area.sum()), 4), "longestEdgeMm": round(float(e.max()), 2),
            "p10Roundness": round(float(np.percentile(rr, 10)), 2) if len(rr) else 1.0,
            "degenerateFaces": int((area < 1e-4).sum())}


PLATE_MM = 1.5           # (shape_measures) the neighbourhood whose face normals are compared, ...
PLATE_INDEX = 0.15       # ... a sheet where the second spread of its normals is under this share of the first
BAND_MM = 0.8            # (shape_measures) the roundness bands' width along the tube


def _roundness(P: np.ndarray, F: np.ndarray) -> np.ndarray:
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra, connected_components
    n = len(P)
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    w = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1)
    G = coo_matrix((np.r_[w, w] + 1e-9, (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr()
    _, lab = connected_components(G, directed=False)
    out = []
    for ci in np.unique(lab):
        idx = np.nonzero(lab == ci)[0]
        if len(idx) < 12:
            continue
        sub = G[idx][:, idx]
        d = dijkstra(sub, indices=int(np.argmax(dijkstra(sub, indices=0))))
        Pi = P[idx]
        coo = sub.tocoo()
        g = np.zeros((len(idx), 3))
        np.add.at(g, coo.row, (Pi[coo.col] - Pi[coo.row]) * (d[coo.col] - d[coo.row])[:, None])
        bands = np.floor(d / BAND_MM).astype(int)
        for k in range(bands.max() + 1):
            m = np.nonzero(bands == k)[0]
            if len(m) < 4:
                continue
            nc, bl = connected_components(sub[m][:, m], directed=False)
            for j in range(nc):
                mm = m[bl == j]
                if len(mm) < 6:
                    continue
                ax = g[mm].sum(0)
                if np.linalg.norm(ax) < 1e-9:
                    continue
                ax /= np.linalg.norm(ax)
                Qc = Pi[mm] - Pi[mm].mean(0)
                Qp = Qc - np.outer(Qc @ ax, ax)
                l_ = np.sort(np.linalg.eigvalsh(Qp.T @ Qp / len(Qp)))[::-1]
                out.append(np.sqrt(max(l_[1], 0) / max(l_[0], 1e-12)))
    return np.array(out)
