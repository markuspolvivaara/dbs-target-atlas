"""Skull base v3: the brow drawn over the scan's defacing (skullbase_v3_skull.py's switch DRAWN_BROW).

The CT was defaced before release: a blanked block took the brow ridges, the glabella and the front of the orbital rims.
The fitted Z-Anatomy frontal bone stands in for them, but lies behind the CT's own bone at the cut, so that the CT's cut
edge stands out over both orbits as a stepped ledge. Here the outer surface of the fitted frontal bone is moved out until
it meets that cut edge. It is the generic model's brow brought to this CT's bone, not this person's brow: no prominence,
asymmetry or detail is added that the model does not have.

  ledge: the CT's solid bone voxels touching the blanked block that lie outside the fitted frontal bone's outer surface;
  reach: 1 at the ledge, falling to 0 over EDGE_FIT_MM from it (half a cosine);
  the move, outwards along the surface's normal smoothed over EDGE_SIGMAS[0], is the smoothest one (a thin plate held at
  EDGE_SIGMAS[-1]) that covers, times the reach, the bone the block or the scan's edge cuts and the frontal sinus's air
  with a wall SHELL_MM thick, and that follows the CT's own outer surface where the scan shows one; the orbital roofs,
  the inner table and the line where the frontal bone meets a facial bone stay where they are.
The rule's distances are skullbase_v3_skull.py's own. The constants below are WORKING LIMITS of the search and of its solver,
carried over from the trial of 28-29 December 2026. They come from no source and say nothing about anatomy; how much the
brow depends on each of them has not been tested.
"""
from __future__ import annotations

import nibabel as nib
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

aff = nib.affines.apply_affine
# --- finding the outer surface
FAR_MM = 60.0               # a point of the outer surface sees no bone this far along its normal ...
SELF_MM = 2.5               # ... looked for from this far out, so that it does not meet its own bone
EYE = np.array([0.0, 0.0, 30.0])       # a point inside the head: outwards is away from it (mm, the atlas's frame)
THIN_MM = 2.0               # the normals are smoothed from one point per cube this wide (speed only)
BLOCK = 6000                # ... at this many of the surface's points at a time (memory only: the same sums, point by point)
ZONE_STEPS = 2              # the model's outer zone is grown by this many voxels, so that its own surface lies in it
# --- finding the ledge
LEDGE_MM = 15.0             # a ledge voxel further than this from the surface belongs to something else
SAMPLE_MM2 = 0.05           # the surface is sampled with one point per this area to measure the distance to it
SIDE_MM = 0.8               # nearer than this the distance is read along the normal, further off straight to the point
# --- reading the scan along the normals
RAY_MM = 0.125              # the rays are read in steps this long
AHEAD_MM = 0.25             # what lies in front of the CT's bone is looked at in steps this long; cut bone is covered by as much
SAME_MM = 0.75              # the CT's bone and the drawn surface this close count as the same surface: the brow follows it
# --- the mesh and what it may not move
FINE_MM = 1.2               # the mesh is made finer than this where it moves ...
FINE_ROUNDS = 5             # ... in at most this many rounds
HELD_POINTS = 200           # an inner surface of this many points or more stays where it is; a smaller one is a hole's edge
ANGLE_LIMITS = (0.02, 20)   # the cotangents are kept between these: needle-thin triangles would upset the solver
LEAST_AREA = 1e-6           # no point counts for a smaller area than this (mm2): no division by zero
# --- the solver: least bending, with the bone to be covered as a bound (an active set)
STIFF = 10                  # its weights are counted from this many times the plate's median stiffness:
FOLLOW = 0.001              # ... this much of that for following the CT's own outer surface (a gentle pull)
HOLD = 10                   # ... this much of that for a point held at its bound (nearly fixed)
SHORT_MM = 0.02             # a point this far short of its bound is taken into the set ...
OVER_MM = 1e-7              # ... and one this far past it is let go
ROUNDS = 120                # the search stops after this many rounds (it settled after 40)
MOVED_MM = 0.05             # the report's median counts the points moved further than this (the report only)


def cotangent(P: np.ndarray, F: np.ndarray):
    """The mesh's cotangent Laplacian and each vertex's area."""
    import scipy.sparse as sp
    n, r = len(P), []
    for i in range(3):
        o, j, k = F[:, i], F[:, (i + 1) % 3], F[:, (i + 2) % 3]
        u, v = P[j] - P[o], P[k] - P[o]
        ct = np.clip((u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-9), *ANGLE_LIMITS) / 2
        r += [(j, k, ct), (k, j, ct)]
    i, j, w = (np.concatenate(x) for x in zip(*r))
    A = sp.coo_matrix((w, (i, j)), (n, n)).tocsr()
    s = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) / 6
    ar = np.zeros(n)
    for i in range(3):
        np.add.at(ar, F[:, i], s)
    return sp.diags(np.asarray(A.sum(1)).ravel()) - A, np.maximum(ar, LEAST_AREA)


def parts(F: np.ndarray, n: int) -> np.ndarray:
    """Each vertex's connected part of the mesh F."""
    import scipy.sparse as sp
    import scipy.sparse.csgraph as csgraph
    return csgraph.connected_components(sp.coo_matrix((np.ones(3 * len(F)), (F.ravel(), np.roll(F, 1, 1).ravel())), (n, n)), directed=False)[1]


def draw_brow(tuned: dict, names: list, tris: dict, field: np.ndarray, a_x: np.ndarray, sl: tuple, p: np.ndarray,
              hu: np.ndarray, block: np.ndarray) -> tuple[np.ndarray, dict]:
    """The fitted frontal bone's vertices with its brow brought out (see above), and the report. tuned, names: the fitted
    model and its bones; tris: their faces; field: the skull drawn without this (its grid's affine a_x, the CT's part of
    it sl); p, hu, block: the CT's bone mask, its HU and the blanked block, on the CT's grid."""
    import scipy.sparse as sp
    import scipy.sparse.linalg as spl
    import trimesh
    import skullbase_ct as K
    import skullbase_v3_skull as S
    STEP, shape, inv = S.STEP, field.shape, np.linalg.inv(a_x)
    half, near_n, fine = S.SHELL_MM / 2, S.EDGE_SIGMAS[0], S.EDGE_SIGMAS[-1]
    reach_mm = S.EDGE_FIT_MM
    occ = np.zeros(shape, np.float32)
    for n in names:
        m, box = S.rasterise(tuned[n], S.orient_outward(tuned[n], tris[n]), inv, shape)
        occ[box] = np.maximum(occ[box], m)
    occ = occ > 0.5
    mesh = trimesh.Trimesh(tuned["Frontal bone"], tris["Frontal bone"], process=True)
    P, F = np.asarray(mesh.vertices), np.asarray(mesh.faces)

    def smp(A, Q, order=0, cval=0.0):
        return ndimage.map_coordinates(np.asarray(A, np.float32), aff(inv, Q).T, order=order, mode="constant", cval=cval)

    # the fitted model's outer zone (S.outer_zone's, on every other voxel, padded: the closing would reach the grid's edge)
    q = tuple((n + 1) // 2 * 2 for n in shape)
    wh = np.zeros(q, bool)
    wh[: shape[0], : shape[1], : shape[2]] = occ
    pad = int(S.ENVELOPE_MM) + 4
    wp = np.pad(wh.reshape(q[0] // 2, 2, q[1] // 2, 2, q[2] // 2, 2).any((1, 3, 5)), pad)
    edt = ndimage.distance_transform_edt
    env = ndimage.binary_fill_holes((edt(edt(~wp) <= S.ENVELOPE_MM) > S.ENVELOPE_MM) | wp)
    zone = (env & (edt(env) <= S.OUTER_MM))[(slice(pad, -pad),) * 3]
    zone = zone.repeat(2, 0).repeat(2, 1).repeat(2, 2)[: shape[0], : shape[1], : shape[2]]
    zone = ndimage.binary_dilation(zone, iterations=ZONE_STEPS)
    del wh, wp, env

    def free_along(P, U):
        f = np.ones(len(P), bool)
        for t in np.arange(SELF_MM, FAR_MM, STEP):
            f[f] = smp(occ, P[f] + t * U[f]) < 0.5
        return f & (((P - EYE) * U).sum(1) > 0)

    def outer_of(P, F):
        """Which vertices are the outer surface's (one connected surface, not the orbits' walls), and the smoothed normals."""
        N = np.asarray(trimesh.Trimesh(P, F, process=False).vertex_normals)
        o = free_along(P, N)
        i = np.nonzero(o)[0]
        i = i[np.unique(np.floor(P[i] / THIN_MM).astype(np.int64), axis=0, return_index=True)[1]]
        g = np.vstack([K.gauss(P[k:k + BLOCK], P[i], N[i], near_n)[0] for k in range(0, len(P), BLOCK)])
        U = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
        o = o & free_along(P, U) & (smp(zone, P) > 0.5)
        lab = parts(F[o[F].all(1)], len(P))
        return o & (lab == np.bincount(lab[o]).argmax()), U

    O, U = outer_of(P, F)
    solid, fill, scan, air = (np.zeros(shape, bool) for _ in range(4))
    solid[sl] = (p > 0.5) & (hu > K.BONE_HU)
    fill[sl], scan[sl] = block, True
    air[sl] = (hu < K.SINUS_AIR_HU) & ~block
    # the ledge
    m = trimesh.Trimesh(P, F[O[F].all(1)], process=False)
    pts, j = trimesh.sample.sample_surface(m, int(m.area / SAMPLE_MM2), seed=0)
    nr = m.face_normals[j]
    cut = np.argwhere(solid & ndimage.binary_dilation(fill))
    Q = aff(a_x, cut.astype(float))
    zp = np.vstack([tuned[n][::2] for n in names])
    zl = np.concatenate([np.full(len(tuned[n][::2]), i) for i, n in enumerate(names)])
    zt = cKDTree(zp)
    frontal = names.index("Frontal bone")
    d, j = cKDTree(pts).query(Q)
    s = ((Q - pts[j]) * nr[j]).sum(1)
    s = np.where(d > SIDE_MM, np.sign(s) * d, s)
    ledge = (zl[zt.query(Q)[1]] == frontal) & (s > half) & (d < LEDGE_MM) & zone[tuple(cut.T)]
    if not ledge.any():
        return tuned["Frontal bone"], {"ledgeVoxels": 0}
    g = np.ones(shape, bool)
    g[tuple(cut[ledge].T)] = False
    dl = (edt(g) * STEP).astype(np.float32)
    del g
    reach = np.where(dl < reach_mm, 0.5 * (1 + np.cos(np.pi * np.minimum(dl, reach_mm) / reach_mm)), 0).astype(np.float32)
    for _ in range(FINE_ROUNDS):          # the mesh made finer where it moves
        e = np.linalg.norm(P[F] - P[np.roll(F, 1, 1)], axis=2).max(1)
        k = np.nonzero((e > FINE_MM) & (smp(dl, P[F].mean(1), 1, 99) < reach_mm + S.BLEND_MM))[0]
        if not len(k):
            break
        P, F = trimesh.remesh.subdivide(P, F, face_index=k)
        mm = trimesh.Trimesh(P, F, process=False)
        mm.merge_vertices()
        P, F = np.asarray(mm.vertices), np.asarray(mm.faces)
    del dl
    O, U = outer_of(P, F)
    av = smp(reach, P, 1)
    # what the scan shows along the outward normal
    I = np.nonzero(O & (av > 0))[0]
    tt = np.arange(-S.EDGE_NEAR_MM, LEDGE_MM + 0.01, RAY_MM)
    ray = lambda A: np.stack([smp(A, P[I] + t * U[I]) for t in tt], 1) > 0.5       # noqa: E731
    last = lambda R: np.where(R.any(1), tt[len(tt) - 1 - np.argmax(R[:, ::-1], 1)], np.nan)      # noqa: E731
    at = lambda R, t: R[np.arange(len(I)), np.clip(np.nan_to_num((t - tt[0]) / RAY_MM), 0, len(tt) - 1).astype(int)]  # noqa: E731
    # (the frontal sinus's air: the CT's, inside the drawn skull's outline, nearest the frontal bone)
    dr = S.drawn(field)
    inside = S.envelope(dr | K.cavity(field, a_x, STEP), int(S.ENVELOPE_MM / STEP) + 4)
    sinus = air & inside
    del inside
    si = np.argwhere(sinus)
    sinus[tuple(si[zl[zt.query(aff(a_x, si.astype(float)))[1]] != frontal].T)] = False
    Rb, Rd, Rf, Rc, Ra = ray(solid), ray(dr), ray(fill), ray(scan), ray(air)
    tb, ts, td = last(Rb), last(ray(sinus)), last(Rd)
    ahead = lambda R, mm, want: np.all([at(R, tb + t) == want for t in np.arange(AHEAD_MM, mm + 0.01, AHEAD_MM)], axis=0)       # noqa: E731
    # (bone, then EDGE_NEAR_MM of the scan's own soft tissue: a real outer surface)
    real = ~np.isnan(tb) & ahead(Rc, S.EDGE_NEAR_MM, True) & ahead(Rf, S.EDGE_NEAR_MM, False) & ahead(Ra, S.EDGE_NEAR_MM / 2, False)
    eq = real & (np.abs(td - tb) < SAME_MM) & ~(np.nan_to_num(ts, nan=-9) > tb)
    A = av[I]
    t_eq = np.maximum((td - half) * A, 0)
    lb = np.full(len(I), -np.inf)
    c = ~np.isnan(tb) & ~real
    lb[c] = tb[c] + AHEAD_MM - half
    c = ~np.isnan(ts)
    lb[c] = np.maximum(lb[c], ts[c] + S.SHELL_MM - half)
    lb = np.maximum(np.where(np.isfinite(lb), lb * A, lb), 0)            # (outwards only)
    # what stays: outside the reach, where it meets a facial bone, the roofs and the inner table
    faces = np.vstack([tuned[n] for n in names if S.is_face(n)])
    pin = (av <= 0) | (cKDTree(faces).query(P)[0] < S.SEAM_MM)
    lab = parts(F[(~O)[F].all(1)], len(P))
    pin |= ~O & (np.bincount(lab[~O], minlength=lab.max() + 1)[lab] >= HELD_POINTS)       # (small holes in the outer surface do not count)
    L, ar = cotangent(P, F)
    E = L.T @ sp.diags(1 / ar) @ L + L / fine ** 2
    rest = np.setdiff1d(np.nonzero(~pin)[0], I)
    I = np.r_[I, rest]
    zero = np.zeros(len(rest))
    lb, t_eq, eq = np.r_[lb, zero], np.r_[t_eq, zero], np.r_[eq, zero > 0]
    free = np.nonzero(~pin)[0]
    pos = -np.ones(len(P), int)
    pos[free] = np.arange(len(free))
    Ef = E[free][:, free]
    wt = float(np.median(Ef.diagonal())) * STIFF
    use, act = pos[I] >= 0, np.zeros(len(I), bool)
    h = np.zeros(len(P))
    for it in range(ROUNDS):
        w, t = np.zeros(len(I)), np.zeros(len(I))
        w[eq], t[eq] = wt * FOLLOW, t_eq[eq]
        k = act & ~(eq & (lb <= t_eq))
        w[k], t[k] = wt * HOLD, lb[k]
        w[~use] = 0
        ii = pos[I[use]]
        h[free] = spl.spsolve((Ef + sp.diags(np.bincount(ii, w[use], len(free)))).tocsc(), np.bincount(ii, (w * t)[use], len(free)))
        new, drop = use & ~act & (h[I] < lb - SHORT_MM), act & (h[I] > lb + OVER_MM)
        if not new.any() and not drop.any():
            break
        act = (act | new) & ~drop
    V = tuned["Frontal bone"]
    j = cKDTree(P).query(V)[1]
    return V + h[j][:, None] * U[j], {"ledgeVoxels": int(ledge.sum()), "movedMaxMm": round(float(np.abs(h[j]).max()), 2),
                                      "movedMedianMm": round(float(np.median(h[j][h[j] > MOVED_MM])), 2), "rounds": it + 1}
