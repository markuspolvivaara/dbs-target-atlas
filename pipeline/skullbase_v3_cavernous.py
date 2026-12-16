"""Skull base v3's cavernous sinus: the sinus modelled on this CT, the nerves of its walls re-routed through them, the
surgical triangles about it and the veins that join it.

  pipeline/.venv/bin/python -I -W ignore pipeline/skullbase_v3_cavernous.py
  (after skullbase_v3.py, before skullbase_v3_endonasal.py; then compress.mjs skullbase-v3 and skullbase_v3.py finalize)

On the endonasal view's grid (skullbase_v3_endonasal.ct_grid: this CT's bone and TopBrain's labels, 0.5 mm, in the
model's frame: x right, y forwards, z up, origin at the fitted hypophysial fossa):

  * landmarks found on this CT's bone: the anterior clinoid's tip (the furthest-back bone of the lesser wing over the
    sinus), the posterior clinoid's (the highest bone at the dorsum's lateral corner); the petrous apex, which a CT
    shows fused with the clivus, from Skull base v2's fitted landmark (mirrored to the left) snapped onto this bone;
    the superior orbital fissure, foramen rotundum and ovale from v3's own landmarks;
  * the cavernous carotid's centre line: the path through TopBrain's carotid label (and the traced petrous and lacerum
    part below it) that keeps furthest inside the lumen, from the lacerum part's end to where the artery passes the
    level of the anterior clinoid;
  * the sinus (Chotai 2018's borders): between the sella and the sphenoid body medially (the bone, and the hypophysis
    modelled in its fossa, CS_MEDIAL_MM off them) and its lateral wall, under the roof (the plane of the oculomotor
    triangle: anterior and posterior clinoids, petrous apex), from the petrous apex back to the carotid's anterior bend
    in front, within CS_AROUND_MM of the carotid; the lateral wall a plane fitted through the superior orbital fissure,
    the foramen rotundum, the trigeminal ganglion's medial margin and the petrous apex (a drawing choice);
  * the nerves of the lateral wall re-routed through it, in their order from above (III, IV, V1), each spliced into
    its v3 route from where it reaches the sinus to the superior orbital fissure; V2 from the ganglion to the foramen
    rotundum by the least-cost path through this CT off its air and bone (V2_CLEAR_MM: the wall's plane lies in the
    sphenoid sinus's air at its level); III and
    IV from 12 and 10 mm before their dural entries, so that each comes to its entry in one bend (ENTRY_LEAD_MM); VI from
    beneath Gruber's ligament at the petrous apex, against the carotid's posterior vertical segment, then forward
    inside the sinus, lateral to the carotid and medial to V1, to the fissure (Wysiadecki 2021, Corvino 2023), that
    last run kept off the bone and the air (keep_clear);
    a nerve's point in the wall that cannot be brought WALL_OFF_BONE_MM off the bone is left out of its course, and
    listed (cavernous.json, wallPointsLeftOut; skullbase_v3.py puts the list in the fit report);
  * the ten triangles of Chung 2016 (their vertices and borders as that paper defines them), each a flat patch;
  * the veins: Skull base v2's fitted superior and inferior petrosal sinuses and ophthalmic veins carried over; the
    sphenoparietal sinus (under the lesser wing's free edge) and the basilar plexus (on the clivus) drawn by rule.

Writes v3's build (the meshes, cavernous.json: what skullbase_v3.py needs to splice the nerves again when it is run) and
src/data/generated/sbv3-cavernous.json (landmarks, the carotid's line, the sinus's size, the triangles).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
import trimesh
from scipy import ndimage
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from skimage import measure
from skimage.graph import MCP_Geometric

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import skullbase_v3_endonasal as ENDO  # noqa: E402

REPO = ROOT.parent
CT_BUILD = ROOT / "data" / "build" / "skullbase-ct"
V3_BUILD = ROOT / "data" / "build" / "skullbase-v3"
CAV_JSON = V3_BUILD / "cavernous.json"          # the splices (skullbase_v3.py applies them to the nerves it routes)
CAV_ITEMS = V3_BUILD / "cavernous_items.json"   # the manifest's items (merged by skullbase_v3_endonasal.carry_sellar)
OUT_JSON = REPO / "src" / "data" / "generated" / "sbv3-cavernous.json"
GEN = REPO / "src" / "data" / "generated"

ICA_LABEL = {"R": 4, "L": 6}         # TopBrain's internal carotid arteries in this case
CS_MEDIAL_MM = 0.4                   # the medial wall: this far off the bone and the hypophysis
CS_AROUND_MM = 5.5                   # the venous spaces round the carotid reach this far from its wall
CS_WALL_MM = 1.2                     # the lateral wall's thickness: its nerves run in it, between its layers
CS_BACK_MM = 1.5                     # behind the petrous apex
CS_FRONT_MM = 2.0                    # in front of the carotid's anterior bend
CS_LATERAL_SPACE_MM = 2.5
CS_AIR_HU = -300.0                   # this CT below this value is air (the sphenoid sinus)
CS_AIR_MM = 1.0                      # the sinus keeps this far off air: the wall between it and the sphenoid sinus (bone that
                                     # is in places too thin for this CT's bone mask, and mucosa); a drawing choice
CS_AIR_MAX_SHARE = 0.01              # at most this share of the sinus's volume may read as air on the CT
CS_THIN_WALL_MM = 0.3                # the walls drawn round it: this thick medially, above and below (a drawing choice), and
                                     # CS_WALL_MM at the lateral wall (its two layers, the nerves between them)            # the lateral wall at least this far outside the carotid (the lateral venous space, VI in it)
NERVE_DEPTH = {"Oculomotor nerve (III)": 0.18, "Trochlear nerve (IV)": 0.36, "Ophthalmic nerve (V1)": 0.6, "Maxillary nerve (V2)": 0.9}
# III and IV come to their dural entries in one bend. Their routed courses pass 2.3 to 4.4 mm from the entries drawn
# here: spliced from its nearest point, each ran past its entry and hooked back to it (turns of 108 to 155 degrees
# within 3 mm; IV then climbed to its level in the wall within 5 mm). Now a splice begins ENTRY_LEAD_MM back along the
# route, so the curve comes to the entry from there; where it would come within ENTRY_OFF_BONE_MM of the CT's bone it
# is led round it (lead_in: III's straight way cuts the posterior clinoid, over whose top its route runs). IV's first point
# in the wall lies at least ENTRY_GAP_MM in front of its entry (1.5 mm for a nerve not named). Both curves' points lie
# ENTRY_STEP_MM apart (their tubes' rings 0.6 mm, as on their routes).
ENTRY_LEAD_MM = {"Oculomotor nerve (III)": 12.0, "Trochlear nerve (IV)": 10.0, "Abducens nerve (VI)": 8.0}
ENTRY_GAP_MM = {"Trochlear nerve (IV)": 5.0}
ENTRY_STEP_MM = 0.3
ENTRY_OFF_BONE_MM = 1.0
LEAD_SMOOTH_MM = 1.5                 # a lead-in led round bone: smoothed over this (Gaussian of arc length) each round ...
LEAD_ROUNDS = 60                     # ... of this many ...
LEAD_HELD_MM = 2.0                   # ... its ends held over this length
LEAD_WAY_MM = 1.5                    # its way points for the splice: this far apart
SIDE_BY_SIDE_MM = 0.1                # the middle triangle's front corner: see triangles (front_most)
VI_ON_CAROTID_MM = (4.0, 2.0)        # the abducens nerve meets the carotid's posterior vertical segment this far up the
                                     # segment, and no lower than this far above its own entry at Dorello's canal
OFF_CAROTID_MM = 0.8                 # a nerve re-routed here keeps its centre line this far off the carotid as drawn (its tube
                                     # is 0.3 mm in radius)
ENTRY_OFF_CAROTID_MM = 1.2           # and its entry into the sinus this far (room for its tube to come in beside the artery)
VI_WAY_MM = 1.0                      # the abducens nerve is led round the artery by way points this far apart
RING_ROUND = 0.05                    # centre_lines: a tube's rings are round to this share of its radius
WALL_OFF_BONE_MM = 0.6               # a nerve's point in the lateral wall lies this far off the CT's bone: where the wall's plane
WALL_PUSH_MM = 0.25                  # puts it nearer, it is moved in towards the sinus in steps of this, at most ...
WALL_PUSH_STEPS = 16                 # ... this many (4 mm); a point still not clear is left out of the nerve's course (reported)
# The maxillary nerve from the ganglion to the foramen rotundum. Its points in the lateral wall's plane lay, at its level,
# in the sphenoid sinus's air on this CT (below -300 HU along 7 mm of the right one, y 8 to 13, and 5 mm of the left,
# y 7 to 11.5), and the skull, carved round it, opened the sinus's thin lateral wall (the rotundum check of 14 December
# 2026). Now its course is the least-cost path through this CT from where it leaves the
# ganglion to the route's point nearest the foramen rotundum's landmark (which lies in the channel this CT shows there;
# the route runs on along it): never within CS_AIR_MM of air, through the bone only at V2_BONE_COST a voxel, and in
# soft tissue preferring to keep up to V2_CLEAR_MM off the bone (a drawing choice); its way points LEAD_WAY_MM apart.
V2_CLEAR_MM = 1.5
V2_BONE_COST = 200.0                 # (as carotid_line's cost of bone)
V2_SMOOTH_PTS = 2                    # the path (points 0.5 mm apart) smoothed over this many points each side first
V2_FREE_END_MM = 3.0                 # no way point this near its end: the curve turns into the route's run along the channel
                                     # there (with way points to 1 mm from it, it turned 30 to 31 degrees within 0.5 mm; the
                                     # routes as they were turn up to 24)
# The abducens nerve forward from beside the carotid to the fissure: its run under the ophthalmic nerve's points cut the
# right sphenoid sinus's lateral wall for 7 mm (y 6 to 13 on this CT; the carved tube opened it into the sinus). That run
# is led off the bone and the air as lead_in leads a lead-in off the bone: its drawn curve kept WALL_OFF_BONE_MM off the
# bone and CS_AIR_MM off the air (the side of the wall away from the sinus), its ends held, way points VI_WAY_MM apart.
CARRIED_VEINS = ["sb_superior_petrosal_sinus", "sb_inferior_petrosal_sinus", "sb_superior_ophthalmic_vein", "sb_inferior_ophthalmic_vein"]
# what the nerves' descriptions add (skullbase_v3.py and the manifest merge append it)
REROUTE_NOTE = {
    "Oculomotor nerve (III)": "In the cavernous sinus it is re-routed by rule (skullbase_v3_cavernous.py): into the roof at the oculomotor "
                              "triangle's centre, then forward in the top of the sinus's lateral wall to the superior orbital fissure.",
    "Trochlear nerve (IV)": "In the cavernous sinus it is re-routed by rule (skullbase_v3_cavernous.py): into the roof at the back of the "
                            "oculomotor triangle's lateral side, then forward in the lateral wall below the oculomotor nerve to the superior orbital fissure.",
    "Ophthalmic nerve (V1)": "In the cavernous sinus it is re-routed by rule (skullbase_v3_cavernous.py): from the ganglion forward in the "
                             "lateral wall below the trochlear nerve to the superior orbital fissure.",
    "Maxillary nerve (V2)": "From the ganglion to the foramen rotundum it is re-routed by rule (skullbase_v3_cavernous.py): the least-cost "
                            f"path through this CT that keeps at least {CS_AIR_MM:g} mm off its air and prefers to keep {V2_CLEAR_MM:g} mm off "
                            "its bone, into the channel the CT shows at the foramen. It runs lateral to the cavernous sinus as drawn here: at "
                            "this nerve's level the plane the sinus's lateral wall is drawn on lies in the sphenoid sinus's air on this CT.",
    "Abducens nerve (VI)": "In the cavernous sinus it is re-routed by rule (skullbase_v3_cavernous.py): under Gruber's ligament at the petrous "
                           "apex (Dorello's canal), against the carotid's posterior vertical segment, then forward inside the sinus, lateral "
                           "to the carotid and medial to the ophthalmic nerve, to the superior orbital fissure (Wysiadecki 2021, Corvino 2023).",
}
SPHENOPARIETAL_MM = 0.9              # the sphenoparietal sinus's radius (drawn)
BASILAR_PLEXUS = (8.0, 14.0, 1.0)    # its half-width, its length down the clivus from the dorsum, its thickness (mm, drawn)


# ---------------------------------------------------------------- helpers
def centre_lines(path: Path) -> dict:
    """A tube mesh's centre line and radius by node (skullbase_build.tube: rings of 6 or 8 vertices, then the caps)."""
    sc = trimesh.load(path, force="scene", process=False)
    out = {}
    for name, geom in sc.geometry.items():
        v = np.asarray(geom.vertices)
        fits = []
        for sides in (8, 6):
            n = (len(v) - 2 * (sides + 1)) / sides
            if n == int(n) and n >= 2:
                ring = v[:int(n) * sides].reshape(int(n), sides, 3)
                c = ring.mean(1)
                rr = np.linalg.norm(ring - c[:, None], axis=2)
                fits.append((float(rr.std(1).max()) <= RING_ROUND * max(float(rr.mean()), 0.1), c, rr.mean(1)))
        # a 6-sided tube whose vertex count also fits 8 sides (one in six does): the fit whose rings are round. Read
        # with 8, its "rings" were six corners of one ring and two of the next, their centres up to 0.7 mm off the line
        # (17 of v3's tubes in November 2026: the right abducens nerve the skull is carved round among them)
        if fits:
            out[name] = next((f for f in fits if f[0]), fits[0])[1:]
    return out


def resample(P: np.ndarray, step: float = 0.5) -> np.ndarray:
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.r_[np.arange(0, s[-1], step), s[-1]]
    return np.stack([np.interp(t, s, P[:, i]) for i in range(3)], 1)


def spline(points: list[np.ndarray], step: float = 0.5) -> np.ndarray:
    """A smooth curve through points (chord-length cubic spline)."""
    Q = np.array(points, float)
    keep = np.r_[True, np.linalg.norm(np.diff(Q, axis=0), axis=1) > 1e-3]
    Q = Q[keep]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    cs = CubicSpline(s, Q, bc_type="natural")
    return cs(np.r_[np.arange(0, s[-1], step), s[-1]])


def splice(path: np.ndarray, i0: int, i1: int, middle: list[np.ndarray], step: float | None = None) -> np.ndarray:
    """A route with its run from point i0 to i1 replaced by a smooth curve through `middle`, joined tangentially (the
    curve also passes a point either side of the joins). `step` (mm): the curve's points this far apart along it; not
    given, as spline leaves them (0.5 to 0.8 mm, which skullbase_build.tube thins to rings 1 to 1.6 mm apart)."""
    a, b = path[max(i0 - 2, 0)], path[min(i1 + 2, len(path) - 1)]
    pts = [a, path[i0], *middle, path[i1], b]
    mid = resample(spline(pts, 0.05), step) if step else spline(pts)
    return np.vstack([path[:max(i0 - 2, 0)], mid, path[min(i1 + 3, len(path)):]])


def nearest_index(path: np.ndarray, p: np.ndarray) -> int:
    return int(np.argmin(np.linalg.norm(path - p, axis=1)))


def back_along(path: np.ndarray, i: int, mm: float) -> int:
    """The route's point `mm` before point i along it (its third point at the earliest: a splice reads two before)."""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    return max(int(np.searchsorted(s, s[i] - mm)), min(2, i))


def lead_in(path: np.ndarray, i0: int, i1: int, middle: list[np.ndarray], bone_sd) -> list[np.ndarray]:
    """Way points for a splice (path, i0, i1, middle) between the route's point i0 and the nerve's dural entry
    (middle's first point), where the splice's curve would come nearer the CT's bone than ENTRY_OFF_BONE_MM; none where
    it keeps clear. `bone_sd(points)`: their distance to the bone (mm, negative inside it). That part of the curve is
    relaxed: each round it is smoothed, and its points too near the bone are pushed out along the distance's gradient,
    the pushes spread along the line; its ends are held. Where the way is narrower than twice that distance the line
    settles between its sides."""
    step = 0.25
    L0 = resample(spline([path[max(i0 - 2, 0)], path[i0], *middle, path[i1], path[min(i1 + 2, len(path) - 1)]], 0.05), step)
    L0 = L0[nearest_index(L0, path[i0]):nearest_index(L0, middle[0]) + 1]
    k = int(LEAD_WAY_MM / step)
    if len(L0) < 4 * k or bone_sd(L0).min() >= ENTRY_OFF_BONE_MM:
        return []
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L0, axis=0), axis=1))]
    w = np.clip(np.minimum(s, s[-1] - s) / LEAD_HELD_MM, 0, 1)[:, None]
    L, sig = L0.copy(), LEAD_SMOOTH_MM / step
    size = lambda A: np.linalg.norm(A, axis=1, keepdims=True)
    for _ in range(LEAD_ROUNDS):
        L = w * ndimage.gaussian_filter1d(L, sig, axis=0, mode="nearest") + (1 - w) * L0
        g = np.stack([bone_sd(L + e) - bone_sd(L - e) for e in np.eye(3) * 0.5], 1)
        D = np.clip(ENTRY_OFF_BONE_MM - bone_sd(L), 0, None)[:, None] * g / (size(g) + 1e-9) * w
        Ds = w * ndimage.gaussian_filter1d(D, sig, axis=0, mode="nearest")
        L = L + np.where(size(Ds) > size(D), Ds, D)
    L = w * ndimage.gaussian_filter1d(L, 0.6 / step, axis=0, mode="nearest") + (1 - w) * L0
    return [L[i] for i in range(k, len(L) - 1, k) if s[-1] - s[i] >= 0.6 * LEAD_WAY_MM]


def off_carotid(p: np.ndarray, art_sd, mm: float) -> np.ndarray:
    """A point moved straight away from the carotid as drawn until it is `mm` from it (as it is, where it already is)."""
    p = np.array(p, float)
    for _ in range(40):
        if art_sd(p[None])[0] >= mm:
            break
        g = np.array([art_sd((p + e)[None])[0] - art_sd((p - e)[None])[0] for e in np.eye(3) * 0.5])
        p = p + 0.1 * g / (np.linalg.norm(g) + 1e-9)
    return p


def round_carotid(path: np.ndarray, i0: int, i1: int, middle: list[np.ndarray], art_sd) -> list[np.ndarray]:
    """Way points for the abducens nerve's splice (path, i0, i1, middle) between its entry at Dorello's canal (middle's
    first point) and its place beside the carotid's horizontal segment (its third), in place of the point against the
    posterior vertical segment (its second), which the curve is drawn through first. `art_sd(points)`: their distance to
    the carotid as drawn (mm, negative inside it). The entry lies behind the artery and a little medial of it, the
    place beside it lateral: the straight way between them cuts through the artery (3 mm of the nerve's centre line
    lay inside it). That part of the curve is relaxed as lead_in relaxes a lead-in off the bone, here off the artery,
    so it passes round the artery's back and side; the aim is raised until the curve drawn through the way points
    keeps OFF_CAROTID_MM off the artery."""
    step = 0.25
    ends = lambda mid: [path[max(i0 - 2, 0)], path[i0], *mid, path[i1], path[min(i1 + 2, len(path) - 1)]]
    L0 = resample(spline(ends(middle), 0.05), step)
    L0 = L0[nearest_index(L0, middle[0]):nearest_index(L0, middle[2]) + 1]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L0, axis=0), axis=1))]
    w = np.clip(np.minimum(s, s[-1] - s) / LEAD_HELD_MM, 0, 1)[:, None]
    sig, k = LEAD_SMOOTH_MM / step, int(VI_WAY_MM / step)
    size = lambda A: np.linalg.norm(A, axis=1, keepdims=True)
    way = [middle[1]]
    for aim in np.arange(OFF_CAROTID_MM, OFF_CAROTID_MM + 1.55, 0.1):
        L = L0.copy()
        for _ in range(LEAD_ROUNDS):
            L = w * ndimage.gaussian_filter1d(L, sig, axis=0, mode="nearest") + (1 - w) * L0
            g = np.stack([art_sd(L + e) - art_sd(L - e) for e in np.eye(3) * 0.5], 1)
            D = np.clip(aim - art_sd(L), 0, None)[:, None] * g / (size(g) + 1e-9) * w
            Ds = w * ndimage.gaussian_filter1d(D, sig, axis=0, mode="nearest")
            L = L + np.where(size(Ds) > size(D), Ds, D)
        L = w * ndimage.gaussian_filter1d(L, 0.6 / step, axis=0, mode="nearest") + (1 - w) * L0
        way = [L[i] for i in range(k, len(L) - 1, k) if s[-1] - s[i] >= 0.6 * VI_WAY_MM]
        # the curve as it will be drawn, between the entry and the place beside the artery
        C = resample(spline(ends([middle[0], *way, *middle[2:]]), 0.05), 0.1)
        C = C[nearest_index(C, middle[0]):nearest_index(C, middle[2]) + 1]
        if art_sd(C).min() >= OFF_CAROTID_MM:
            break
    return way


def keep_clear(path: np.ndarray, i0: int, i1: int, middle: list[np.ndarray], j: int, clear_sd, aim: float) -> list[np.ndarray]:
    """Way points for a splice (path, i0, i1, middle) in place of middle[j + 1:], so that its curve from middle[j] to the
    route's point i1 keeps `aim` off what clear_sd measures (`clear_sd(points)`: their distance to it, mm, negative inside
    it); middle[j + 1:] as they are where the curve already keeps clear. That run is relaxed as lead_in relaxes a lead-in
    (smoothed each round, its points too near pushed out along the distance's gradient, its ends held); the aim is raised
    until the curve drawn through the way points keeps it."""
    step = 0.25
    ends = lambda mid: [path[max(i0 - 2, 0)], path[i0], *mid, path[i1], path[min(i1 + 2, len(path) - 1)]]
    drawn = lambda mid: (lambda C: C[nearest_index(C, middle[j]):nearest_index(C, path[i1]) + 1])(resample(spline(ends(mid), 0.05), 0.1))
    if clear_sd(drawn(middle)).min() >= aim:
        return list(middle[j + 1:])
    L0 = resample(spline(ends(middle), 0.05), step)
    L0 = L0[nearest_index(L0, middle[j]):nearest_index(L0, path[i1]) + 1]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L0, axis=0), axis=1))]
    w = np.clip(np.minimum(s, s[-1] - s) / LEAD_HELD_MM, 0, 1)[:, None]
    sig, k = LEAD_SMOOTH_MM / step, int(VI_WAY_MM / step)
    size = lambda A: np.linalg.norm(A, axis=1, keepdims=True)
    way = list(middle[j + 1:])
    for target in np.arange(aim, aim + 1.55, 0.1):
        L = L0.copy()
        for _ in range(LEAD_ROUNDS):
            L = w * ndimage.gaussian_filter1d(L, sig, axis=0, mode="nearest") + (1 - w) * L0
            g = np.stack([clear_sd(L + e) - clear_sd(L - e) for e in np.eye(3) * 0.5], 1)
            D = np.clip(target - clear_sd(L), 0, None)[:, None] * g / (size(g) + 1e-9) * w
            Ds = w * ndimage.gaussian_filter1d(D, sig, axis=0, mode="nearest")
            L = L + np.where(size(Ds) > size(D), Ds, D)
        L = w * ndimage.gaussian_filter1d(L, 0.6 / step, axis=0, mode="nearest") + (1 - w) * L0
        way = [L[i] for i in range(k, len(L) - 1, k) if s[-1] - s[i] >= 0.6 * VI_WAY_MM]
        if clear_sd(drawn([*middle[:j + 1], *way])).min() >= aim:
            break
    return way


def clear_way(cost: np.ndarray, a_crop: np.ndarray, Pg: np.ndarray, start: np.ndarray, end: np.ndarray) -> list[np.ndarray]:
    """Way points (LEAD_WAY_MM apart) of the least-cost path over the grid's cost from start to end, both left out."""
    ijk = lambda p: tuple(np.clip(np.round(nib.affines.apply_affine(np.linalg.inv(a_crop), p)).astype(int), 0, np.array(cost.shape) - 1))
    mcp = MCP_Geometric(cost)
    mcp.find_costs([ijk(start)], [ijk(end)])
    Q = ENDO.smooth(resample(np.vstack([start, Pg[tuple(np.array(mcp.traceback(ijk(end))).T)], end]), 0.5), V2_SMOOTH_PTS)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    k = int(round(LEAD_WAY_MM / 0.5))
    return [Q[i] for i in range(k, len(Q) - 1, k) if s[-1] - s[i] >= V2_FREE_END_MM]


def patch(points: list[np.ndarray], n: int = 6) -> tuple[np.ndarray, np.ndarray]:
    """A flat triangle subdivided n times along its edges (vertices, faces), for the triangles round the sinus."""
    A, B, C = (np.asarray(p, float) for p in points)
    verts, idx = [], {}
    for i in range(n + 1):
        for j in range(n + 1 - i):
            idx[(i, j)] = len(verts)
            verts.append(A + (B - A) * i / n + (C - A) * j / n)
    faces = []
    for i in range(n):
        for j in range(n - i):
            faces.append([idx[(i, j)], idx[(i + 1, j)], idx[(i, j + 1)]])
            if i + j < n - 1:
                faces.append([idx[(i + 1, j)], idx[(i + 1, j + 1)], idx[(i, j + 1)]])
    return np.array(verts), np.array(faces)


# ---------------------------------------------------------------- landmarks
def lm_list(path: Path) -> list:
    d = json.loads(path.read_text())
    return d["landmarks"] if isinstance(d, dict) else d


def landmarks(g: dict) -> dict:
    """The clinoids and petrous apex on this CT (see the module's text), and v3's own foramina, by side."""
    shape = g["shape"]
    Pg = g["P"].reshape(shape + (3,))
    bone = g["bone"] >= ENDO.FIELD_ISO
    x, y, z = Pg[..., 0], Pg[..., 1], Pg[..., 2]
    v2 = {(l["name"], l.get("side")): np.array(l["ras"]) for l in lm_list(GEN / "sbct-landmarks.json")}
    v3 = {(l["name"], l.get("side")): np.array(l["ras"]) for l in lm_list(GEN / "sbv3-landmarks.json")}
    bone_pts = Pg[bone & (np.abs(x) > 5)]
    tree = cKDTree(bone_pts)
    out = {}
    for side, s in (("R", 1), ("L", -1)):
        sx = s * x
        # (lateral and high enough to be the clinoid itself, not the middle clinoid or an interclinoid bridge)
        box = bone & (sx > 10.5) & (sx < 18) & (y > 0) & (y < 12) & (z > 8.5) & (z < 15)
        p = Pg[box]
        ac = p[np.argmin(p[:, 1])]
        box = bone & (sx > 2) & (sx < 9) & (y > -10) & (y < -2) & (z > 2) & (z < 14)
        p = Pg[box]
        pc = p[np.argmax(p[:, 2] + 0.3 * sx[box])]
        # the petrous apex: the highest bone at the petrous ridge's medial end, behind the foramen lacerum (a CT shows it
        # fused with the clivus: where the ridge's top meets it); the most anterior of the highest
        box = bone & (sx > 9) & (sx < 16) & (y > -12) & (y < -7) & (z > -8) & (z < 2)
        p = Pg[box]
        pa = p[np.lexsort((-p[:, 1], -np.round(p[:, 2] * 2)))[0]]
        out[side] = {"anteriorClinoid": ac, "posteriorClinoid": pc, "petrousApex": pa,
                     "orbitalFissure": v3[("Superior orbital fissure", side)], "rotundum": v3[("Foramen rotundum", side)],
                     "ovale": v3[("Foramen ovale", side)], "lacerum": v3[("Foramen lacerum", side)],
                     "opticCanal": v3[("Optic canal", side)]}
    return out


# ---------------------------------------------------------------- the cavernous carotid
def carotid_line(g: dict, side: str, lacerum_end: np.ndarray, ac: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The cavernous carotid's centre line (frame mm) and its radius along it: the path that keeps furthest inside the
    lumen (TopBrain's label, with the traced part below it) from the lacerum part's end to where it passes the anterior
    clinoid's level."""
    shape, a_crop = g["shape"], g["a_crop"]
    Pg = g["P"].reshape(shape + (3,))
    lumen = g["lab"] == ICA_LABEL[side]
    # the traced part below the label (its last 6 mm) as a tube 1.8 mm across, so the path can start in it
    tail = cKDTree(lacerum_end[None]).query(Pg.reshape(-1, 3))[0].reshape(shape) < 2.0
    inside = lumen | tail
    depth = ndimage.distance_transform_edt(inside, sampling=ENDO.GRID_MM)
    # (outside the lumen allowed, dearly: the label and the traced part may not quite meet)
    cost = np.where(inside, 1.0 / (0.2 + depth) ** 2, np.where(g["bone"] >= ENDO.FIELD_ISO, 200.0, 40.0))
    ijk = lambda p: tuple(np.clip(np.round(nib.affines.apply_affine(np.linalg.inv(a_crop), p)).astype(int), 0, np.array(shape) - 1))
    lp = Pg[lumen]
    # the end: the anterior bend's top, the label's furthest-forward point below the anterior clinoid's tip (above it the
    # artery turns back as its supraclinoid part)
    near = lp[(lp[:, 2] < ac[2] + 0.5) & (lp[:, 2] > ac[2] - 6)]
    end = near[np.argmax(near[:, 1] + 0.3 * near[:, 2])]
    start = Pg[ijk(lacerum_end)]
    mcp = MCP_Geometric(cost)
    mcp.find_costs([ijk(start)], [ijk(end)])
    path = np.array(mcp.traceback(ijk(end)))
    P = resample(Pg[tuple(path.T)], 0.5)
    r = ndimage.map_coordinates(depth, nib.affines.apply_affine(np.linalg.inv(a_crop), P).T, order=1)
    return P, np.maximum(r, 1.0)


# ---------------------------------------------------------------- the sinus
def lateral_wall(lm: dict, ganglion: np.ndarray, side: str) -> np.ndarray:
    """The lateral wall's plane x = a + b y + c z (for the side's |x|), through the superior orbital fissure, the
    foramen rotundum, the ganglion's medial margin and the petrous apex (least squares)."""
    s = 1 if side == "R" else -1
    med = ganglion[np.argsort(s * ganglion[:, 0])[:max(3, len(ganglion) // 5)]]
    pts = np.vstack([lm["orbitalFissure"], lm["rotundum"], med, lm["petrousApex"]])
    A = np.c_[np.ones(len(pts)), pts[:, 1], pts[:, 2]]
    coef, *_ = np.linalg.lstsq(A, s * pts[:, 0], rcond=None)
    return coef


def wall_x(wall: np.ndarray, ica: np.ndarray, ica_r: np.ndarray, side: str, y, z):
    """The lateral wall's distance from the midline (|x|, frame mm) at (y, z): the fitted plane, but at least
    CS_LATERAL_SPACE_MM outside the carotid where the artery runs at that y (its lateral surface)."""
    s = 1 if side == "R" else -1
    y = np.asarray(y, float)
    order = np.argsort(ica[:, 1])
    lat = s * ica[order, 0] + ica_r[order]
    reach = np.interp(y, ica[order, 1], lat, left=-np.inf, right=-np.inf)
    return np.maximum(wall[0] + wall[1] * y + wall[2] * np.asarray(z, float), reach + CS_LATERAL_SPACE_MM)


def roof_z(lm: dict, y):
    """The roof's height along the sinus (frame mm): level with the clinoids (from the anterior's height in front to the
    posterior's behind), then falling from the posterior clinoid to the petrous apex (the oculomotor triangle's slope,
    the roof's back): a drawing choice from those three points."""
    ac, pc, pa = lm["anteriorClinoid"], lm["posteriorClinoid"], lm["petrousApex"]
    y = np.asarray(y, float)
    level = np.interp(y, [pc[1], ac[1]], [pc[2], ac[2]])
    fall = pc[2] + (y - pc[1]) * (pc[2] - pa[2]) / max(pc[1] - pa[1], 0.5)
    return np.where(y < pc[1], np.minimum(level, fall), level) - 0.5


def sinus(g: dict, side: str, lm: dict, ica: np.ndarray, ica_r: np.ndarray, wall: np.ndarray, gland_off: np.ndarray,
          off_air: np.ndarray) -> np.ndarray:
    """The sinus's condition on the grid (mm, <= 0 inside), the carotid in it included. off_air: each grid point's
    distance from this CT's air (mm): where the sphenoid sinus's lateral wall is too thin for the bone mask (on the
    right in this CT), "off the bone" alone let the sinus run on into the air behind it."""
    shape = g["shape"]
    Pg = g["P"].reshape(shape + (3,))
    s = 1 if side == "R" else -1
    x, y, z = Pg[..., 0], Pg[..., 1], Pg[..., 2]
    off_bone = ndimage.distance_transform_edt(g["bone"] < ENDO.FIELD_ISO, sampling=ENDO.GRID_MM)
    d_ica, k = cKDTree(ica).query(Pg.reshape(-1, 3))
    d_ica = (d_ica - ica_r[k]).reshape(shape)
    lat = s * x - wall_x(wall, ica, ica_r, side, y, z)
    c = np.maximum.reduce([
        CS_MEDIAL_MM - off_bone, CS_MEDIAL_MM - gland_off,         # off the bone and the hypophysis
        CS_AIR_MM - off_air,                                        # off the sphenoid sinus's air, by its wall
        lat,                                                        # medial to the lateral wall
        z - roof_z(lm, y),                                          # under the roof
        (lm["petrousApex"][1] - CS_BACK_MM) - y,                    # from the petrous apex
        y - (ica[:, 1].max() + CS_FRONT_MM),                        # to the anterior bend
        d_ica - CS_AROUND_MM,                                       # round the carotid
        2.0 - s * x,                                                # its own side
        (lm["lacerum"][2] + lm["rotundum"][2]) / 2 - z,             # its floor: the carotid sulcus's level (drawn)
    ]).astype(np.float32)
    lab, _ = ndimage.label(c <= 0)
    mid = ica[len(ica) // 2]
    seed = tuple(np.clip(np.round(nib.affines.apply_affine(np.linalg.inv(g["a_crop"]), mid)).astype(int), 0, np.array(shape) - 1))
    keep = lab == lab[seed] if lab[seed] else lab > 0
    c[~keep & (c <= 0)] = 0.5
    # the carotid in it (its lumen in the sinus counted inside)
    return np.minimum(c, np.where(keep | (d_ica < 0), np.maximum(d_ica, z - roof_z(lm, y)), 1.0)).astype(np.float32)


def mesh_of(cond: np.ndarray, a_crop: np.ndarray, sigma: float = 0.7) -> trimesh.Trimesh:
    f = ndimage.gaussian_filter(cond, sigma)
    idx = np.argwhere(f <= 0.5)
    lo, hi = np.maximum(idx.min(0) - 3, 0), np.minimum(idx.max(0) + 4, np.array(f.shape))
    v, t, _, _ = measure.marching_cubes(f[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]], 0.0)
    m = trimesh.Trimesh(nib.affines.apply_affine(a_crop, v + lo), t[:, ::-1], process=True)
    trimesh.smoothing.filter_taubin(m, iterations=10)
    if m.volume < 0:          # (wound outward whichever way the crop's affine turns it)
        m.invert()
    return m


# ---------------------------------------------------------------- the nerves
def wall_point(wall: np.ndarray, ica: np.ndarray, ica_r: np.ndarray, side: str, y: float, z: float) -> np.ndarray:
    """A point in the lateral wall (wall_x is the sinus's side of it: the nerves run half its thickness outside)."""
    s = 1 if side == "R" else -1
    return np.array([s * (float(wall_x(wall, ica, ica_r, side, y, z)) + CS_WALL_MM / 2), y, z])


def reroute(routes: dict, side: str, lm: dict, ica: np.ndarray, ica_r: np.ndarray, wall: np.ndarray, off_bone, bone_sd, art_sd,
            v2_way, clear_sd) -> dict:
    """The nerves of the lateral wall and VI re-routed through the sinus (see the module's text): their new centre
    lines, and for skullbase_v3.py the splices (where on each route, and the points between). `off_bone(point)`: its
    distance to the CT's bone (0 inside it); `bone_sd(points)`: the same for many, negative inside the bone;
    `art_sd(points)`: their distance to this side's carotid as drawn, negative inside it; `v2_way(start, end)`: the
    maxillary nerve's way points between them (clear_way); `clear_sd(points)`: their distance to the bone or to within
    CS_AIR_MM - WALL_OFF_BONE_MM of the air, negative inside (so WALL_OFF_BONE_MM off it is that far off the bone and
    CS_AIR_MM off the air)."""
    ac, pc, pa, sof, fr = (lm[k] for k in ("anteriorClinoid", "posteriorClinoid", "petrousApex", "orbitalFissure", "rotundum"))
    s = 1 if side == "R" else -1
    # the sinus's lateral wall from its top (under the roof) to its bottom (the foramen rotundum's level), along its length
    bottom = fr[2]
    ys = np.linspace(pa[1] + 1.0, ica[:, 1].max() - 0.5, 5)

    left_out = []

    def in_wall(name: str, y_: float, for_: str | None = None) -> np.ndarray | None:
        """The nerve's point in the wall at y_; None where it cannot be brought clear of the bone (`for_`: the nerve the
        point is wanted for, when another nerve's course is taken from this one's)."""
        top = float(roof_z(lm, y_)) - 0.5
        p = wall_point(wall, ica, ica_r, side, y_, top + NERVE_DEPTH[name] * (bottom - top))
        p0 = p.copy()
        # off the bone (where the wall's plane meets the greater wing): moved in towards the sinus until clear
        for _ in range(WALL_PUSH_STEPS):
            if off_bone(p) > WALL_OFF_BONE_MM:
                return p
            p = p - np.array([s * WALL_PUSH_MM, 0.0, 0.0])
        if off_bone(p) > WALL_OFF_BONE_MM:
            return p
        # (no clear place that way: the point is left out, and said so. Until December 2026 the last point tried was kept
        # without a word: when the wall's plane moved 0.1 mm with the ganglion, the left ophthalmic nerve's point at y 8.5
        # began over the sphenoid body's shoulder instead of beside it, was walked 4 mm further over it, and the nerve ran
        # 6 mm through the bone as drawn; the abducens nerve's point, taken from it, went with it)
        rec = {"nerve": for_ or name, "wallOf": name, "y": round(float(y_), 2), "start": p0.round(2).tolist(), "lastTried": p.round(2).tolist()}
        if rec not in left_out:
            left_out.append(rec)
        return None

    out = {}
    entry = {}
    # III: through the roof at the oculomotor triangle's centre, then in the top of the wall
    tri_c = (ac + pc + pa) / 3
    entry["Oculomotor nerve (III)"] = tri_c
    # IV: into the roof at the back of the triangle's lateral side (the anterior petroclinoid fold), below III
    entry["Trochlear nerve (IV)"] = ac + 0.72 * (pa - ac)
    for name in ("Oculomotor nerve (III)", "Trochlear nerve (IV)"):
        P = routes[name]
        # (an entry nearer the carotid as drawn than ENTRY_OFF_CAROTID_MM is moved straight away from it: the left
        # oculomotor nerve's lay 0.8 mm from the back of the artery's label, which left its tube no way in beside it)
        entry[name] = off_carotid(np.array(entry[name], float), art_sd, ENTRY_OFF_CAROTID_MM)
        i0 = back_along(P, nearest_index(P, entry[name]), ENTRY_LEAD_MM[name])
        i1 = nearest_index(P, sof)
        mid = [entry[name]] + [q for q in (in_wall(name, y_) for y_ in ys if y_ > entry[name][1] + ENTRY_GAP_MM.get(name, 1.5)) if q is not None]
        # (led off the bone, and off the carotid as drawn: the left oculomotor nerve's centre line ran 2.5 mm through the
        # back of the artery's label just before its entry)
        # (a lead-in's ends are held to the curve it began as: a way point left nearer the artery than a nerve may come is
        # moved off it)
        way = [off_carotid(q, art_sd, OFF_CAROTID_MM) for q in lead_in(P, i0, i1, mid, lambda X: np.minimum(bone_sd(X), art_sd(X)))]
        out[name] = {"i0": i0, "i1": i1, "middle": way + mid, "step": ENTRY_STEP_MM}
    # V1: from the ganglion's margin forward in the wall's lower part to the fissure; V2 from it to the rotundum by the
    # least-cost path through this CT, off the air (V2_CLEAR_MM)
    P = routes["Ophthalmic nerve (V1)"]
    i1 = nearest_index(P, sof)
    mid = [q for q in (in_wall("Ophthalmic nerve (V1)", y_) for y_ in ys if y_ > P[0][1] + 2.0 and y_ < sof[1] - 2.0) if q is not None]
    out["Ophthalmic nerve (V1)"] = {"i0": 0, "i1": i1, "middle": mid}
    P = routes["Maxillary nerve (V2)"]
    i1 = nearest_index(P, fr)
    out["Maxillary nerve (V2)"] = {"i0": 0, "i1": i1, "middle": v2_way(P[0], P[i1])}
    # VI: beneath Gruber's ligament at the petrous apex (Dorello's canal), against the carotid's posterior vertical
    # segment, then forward inside the sinus, lateral to the carotid and medial to V1, to the fissure
    P = routes["Abducens nerve (VI)"]
    dorello = pa + np.array([-s * 1.0, 1.0, 1.5])
    # (as for III and IV: the route passes 2.2 to 2.5 mm from the entry, so spliced from its nearest point the nerve ran
    # past the canal and hooked back to it, turning up to 80 degrees between points 0.5 mm apart. It runs on the clivus's
    # dura there, so it is not led off the bone as they are: the skull is carved round it, skullbase_v3_skull.py)
    i0 = back_along(P, nearest_index(P, dorello), ENTRY_LEAD_MM["Abducens nerve (VI)"])
    i1 = nearest_index(P, sof)
    # where it meets the carotid: about 4 mm up the posterior vertical segment, and no lower than 2 mm above its own
    # entry. The segment is drawn from the foramen lacerum, which lies 2.5 mm lower on this CT's left than on its right:
    # by the first rule alone the left nerve met the carotid 3 mm below its entry, dipping through 6 mm of the CT's
    # bone, then climbed 8 mm; the right one met it 2 mm above its entry
    up, above = VI_ON_CAROTID_MM
    k_post = int(np.argmin(np.abs(ica[:, 2] - (ica[:, 2].min() + up))))
    higher = np.where(ica[:, 2] >= dorello[2] + above)[0]
    k_post = max(k_post, int(higher[0]) if len(higher) else k_post)
    against = ica[k_post] + np.array([s * (ica_r[k_post] + 0.7), 0.0, 0.0])
    k_h = int(np.argmin(np.abs(ica[:, 1] - (ica[:, 1].min() + ica[:, 1].max()) / 2)))
    lateral = ica[k_h] + np.array([s * (ica_r[k_h] + 1.6), 0.0, -0.5])
    # ... and no higher there than it then runs under V1 (half a millimetre below the artery's centre line, it climbed
    # to the artery's side and came down 2.5 mm to its place under V1 within 4 mm: a bend of about 50 degrees)
    # (none where V1 has no clear point in the wall at that y: see in_wall)
    under_v1 = lambda y_: (lambda q: None if q is None else q + np.array([-s * 1.8, 0.0, -0.8]))(in_wall("Ophthalmic nerve (V1)", y_, "Abducens nerve (VI)"))
    if under_v1(lateral[1]) is not None:
        lateral[2] = min(lateral[2], under_v1(lateral[1])[2])
    # (both by the carotid line's radius, which is smaller than the artery as drawn where the traced part and the
    # label meet: moved out until they are off the artery itself)
    for p_, off in ((against, OFF_CAROTID_MM), (lateral, OFF_CAROTID_MM + 0.4)):
        for _ in range(60):
            if art_sd(p_[None])[0] >= off:
                break
            p_ += np.array([s * 0.1, 0.0, 0.0])
    # then on forward medial to V1 (just below and inside it) until near the fissure, where they all converge
    along_v1 = [q for q in (under_v1(y_) for y_ in ys if lateral[1] + 1.5 < y_ < sof[1] - 3.0) if q is not None]
    mid = [dorello, against, lateral, *along_v1]
    # round the artery's back and side, not through it
    mid = [dorello, *round_carotid(P, i0, i1, mid, art_sd), lateral, *along_v1]
    # and from beside the artery to the fissure off the bone and the air (the side of the sinus's wall away from the sinus)
    j = len(mid) - len(along_v1) - 1
    mid = [*mid[:j + 1], *keep_clear(P, i0, i1, mid, j, clear_sd, WALL_OFF_BONE_MM)]
    out["Abducens nerve (VI)"] = {"i0": i0, "i1": i1, "middle": mid, "step": ENTRY_STEP_MM, "clearFrom": j}
    entry["Abducens nerve (VI)"] = dorello
    return {"splices": out, "entry": entry, "leftOut": left_out}


def apply(routes: dict, splices: dict) -> dict:
    out = dict(routes)
    for name, sp in splices.items():
        out[name] = splice(routes[name], sp["i0"], sp["i1"], [np.asarray(m) for m in sp["middle"]], sp.get("step"))
    return out


# ---------------------------------------------------------------- the triangles
TRIANGLES = [
    # (id, name, other names, group, Chung 2016's definition)
    ("superoposterior", "Superoposterior (oculomotor) triangle", "Oculomotor triangle", "medial",
     "anterior clinoid process, posterior clinoid process, apex of the petrous part (vertices)"),
    ("superior", "Superior (clinoidal) triangle", "Clinoidal, Dolenc's triangle", "medial",
     "optic nerve, oculomotor nerve before the superior orbital fissure, dural fold between the two nerves' dural entries (borders)"),
    ("middle", "Middle (supratrochlear) triangle", "Paramedian, supratrochlear triangle", "medial",
     "oculomotor nerve, trochlear nerve, dural fold between their dural entries (borders)"),
    ("inferior", "Inferior (Parkinson's) triangle", "Parkinson's, infratrochlear triangle", "medial",
     "trochlear nerve, ophthalmic nerve, dural fold between their dural entries (borders)"),
    ("anteromedial", "Anteromedial (Mullan's) triangle", "Mullan's triangle", "lateral",
     "ophthalmic nerve, maxillary nerve, between the superior orbital fissure and the foramen rotundum (borders)"),
    ("anterolateral", "Anterolateral triangle", "Lateral triangle", "lateral",
     "maxillary nerve, mandibular nerve, between the foramen rotundum and the foramen ovale (borders)"),
    ("posterolateral", "Posterolateral (Glasscock's) triangle", "Glasscock's triangle", "lateral",
     "mandibular nerve, greater petrosal nerve, between the foramen ovale and the hiatus of the greater petrosal nerve (borders)"),
    ("posteromedial", "Posteromedial (Kawase's) triangle", "Kawase's triangle", "lateral",
     "trigeminal ganglion, greater petrosal nerve, between the hiatus and the apex of the petrous part (borders)"),
    ("lateral", "Lateral (inferolateral) triangle", "Inferolateral triangle", "posterior",
     "dural entries of the trochlear and abducens nerves, apex of the petrous part (vertices)"),
    ("medial", "Medial (inferomedial) triangle", "Inferomedial triangle", "posterior",
     "dural entries of the trochlear and abducens nerves, posterior clinoid process (vertices)"),
]


def closest_between(A: np.ndarray, B: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    d, k = cKDTree(B).query(A)
    i = int(np.argmin(d))
    return A[i], B[k[i]]


def triangles(routes: dict, lm: dict, entry: dict, ganglion: np.ndarray, gspn: np.ndarray, ii: np.ndarray, bone_tree: cKDTree, bone_pts: np.ndarray,
              side_by_side: float = 0.0) -> dict:
    """Each triangle's three vertices on this side, from the re-routed nerves and the landmarks (Chung 2016).
    `side_by_side` (mm, v3: SIDE_BY_SIDE_MM): the middle triangle's front corner by front_most; 0 (v1, whose nerves are
    Z-Anatomy's own): by their closest points, as the inferior triangle's."""
    III, IV, V1, V2, V3 = (routes[k] for k in ("Oculomotor nerve (III)", "Trochlear nerve (IV)", "Ophthalmic nerve (V1)",
                                                "Maxillary nerve (V2)", "Mandibular nerve (V3)"))
    sof, fr, fo, pa = lm["orbitalFissure"], lm["rotundum"], lm["ovale"], lm["petrousApex"]
    # where two nerves come together in front (their closest points, in front of their entries)
    ahead = lambda A: A[A[:, 1] > entry["Oculomotor nerve (III)"][1] + 3]
    front = lambda A, B: closest_between(ahead(A), B)[0]

    def front_most(A: np.ndarray, B: np.ndarray) -> np.ndarray:
        """As `front` for two nerves that run side by side (III and IV in the wall, 1.6 to 1.9 mm apart for 12 mm):
        their least distance is then no one place, so of A's points within `side_by_side` of it, behind the superior
        orbital fissure, the one furthest forward."""
        A = ahead(A)
        A = A[A[:, 1] <= sof[1]] if (A[:, 1] <= sof[1]).any() else A
        d = cKDTree(B).query(A)[0]
        near = np.flatnonzero(d <= d.min() + side_by_side)
        return A[near[np.argmax(A[near, 1])]]
    # the greater petrosal nerve's hiatus: where it leaves the bone onto the middle fossa (its first point clear of bone)
    clear = bone_tree.query(gspn)[0] > 0.8
    hiatus = gspn[int(np.argmax(clear))] if clear.any() else gspn[-1]
    gsp_front = gspn[-1]
    v12 = (V1[0] + V2[0]) / 2
    v23 = (V2[0] + V3[0]) / 2
    ii_entry = ii[nearest_index(ii, lm["opticCanal"])]
    t = {
        "superoposterior": [lm["anteriorClinoid"], lm["posteriorClinoid"], pa],
        "superior": [ii_entry, III[nearest_index(III, sof)], entry["Oculomotor nerve (III)"]],
        "middle": [entry["Oculomotor nerve (III)"], entry["Trochlear nerve (IV)"], (front_most if side_by_side else front)(IV, III)],
        "inferior": [entry["Trochlear nerve (IV)"], V1[0], front(IV, V1)],
        "anteromedial": [V1[nearest_index(V1, sof)], V2[nearest_index(V2, fr)], v12],
        "anterolateral": [V2[nearest_index(V2, fr)], V3[nearest_index(V3, fo)], v23],
        "posterolateral": [V3[nearest_index(V3, fo)], hiatus, closest_between(V3, gspn)[0]],
        "posteromedial": [hiatus, pa, closest_between(gspn, ganglion)[0] if len(gspn) else gsp_front],
        "lateral": [entry["Trochlear nerve (IV)"], entry["Abducens nerve (VI)"], pa],
        "medial": [entry["Trochlear nerve (IV)"], entry["Abducens nerve (VI)"], lm["posteriorClinoid"]],
    }
    return {k: [np.asarray(p, float) for p in v] for k, v in t.items()}


# ---------------------------------------------------------------- the veins drawn by rule
def sphenoparietal(g: dict, side: str, lm: dict) -> np.ndarray:
    """The sphenoparietal sinus's line: under the lesser wing's free (back) edge, from the anterior clinoid's base out
    (the edge's furthest-back bone at each x, 1 mm below it)."""
    shape = g["shape"]
    Pg = g["P"].reshape(shape + (3,))
    s = 1 if side == "R" else -1
    bone = g["bone"] >= ENDO.FIELD_ISO
    ac = lm["anteriorClinoid"]
    pts = []
    for xx in np.arange(abs(ac[0]) + 1.0, 25.5, 1.0):
        col = bone & (np.abs(Pg[..., 0] - s * xx) < 0.3) & (Pg[..., 2] > ac[2] - 4) & (Pg[..., 2] < ac[2] + 8) & (Pg[..., 1] > ac[1] - 2) & (Pg[..., 1] < ac[1] + 18)
        if col.any():
            p = Pg[col]
            pts.append(p[np.argmin(p[:, 1])] + np.array([0.0, 0.3, -1.0]))
    P = np.array(pts)
    return ENDO.smooth(resample(P, 0.5), 3) if len(P) > 2 else P


def tube(P: np.ndarray, r: float):
    import skullbase_build as SB
    return SB.tube(np.c_[P, np.full(len(P), r)])


def basilar_plexus(g: dict, lm: dict) -> trimesh.Trimesh:
    """The basilar plexus: a sheet on the clivus's back (its bone surface), from the dorsum down BASILAR_PLEXUS[1] mm,
    BASILAR_PLEXUS[0] mm either side of the midline, BASILAR_PLEXUS[2] mm thick (drawn by rule)."""
    shape = g["shape"]
    Pg = g["P"].reshape(shape + (3,))
    bone = g["bone"] >= ENDO.FIELD_ISO
    half, length, thick = BASILAR_PLEXUS
    top = (lm["R"]["posteriorClinoid"][2] + lm["L"]["posteriorClinoid"][2]) / 2 - 2.0
    surf = []
    for zz in np.arange(top - length, top, 1.0):
        for xx in np.arange(-half, half + 0.1, 1.0):
            row = bone & (np.abs(Pg[..., 0] - xx) < 0.3) & (np.abs(Pg[..., 2] - zz) < 0.3) & (Pg[..., 1] < 0) & (Pg[..., 1] > -17)
            if row.any():
                p = Pg[row]
                surf.append(p[np.argmin(p[:, 1])] + np.array([0.0, -thick / 2 - 0.3, 0.0]))
    grid = np.array(surf)
    # a sheet triangulated over the sampled (x, z) grid, doubled (front and back, half its thickness either way)
    zs = np.unique(np.round(grid[:, 2]))
    xs = np.unique(np.round(grid[:, 0]))
    lut = {(round(p[0]), round(p[2])): p for p in grid}
    verts, faces = [], []
    index = {}
    for off in (-thick / 2, thick / 2):
        for zz in zs:
            for xx in xs:
                p = lut.get((round(xx), round(zz)))
                if p is not None:
                    index[(off, xx, zz)] = len(verts)
                    verts.append(p + np.array([0.0, off, 0.0]))
    for off in (-thick / 2, thick / 2):
        for i in range(len(zs) - 1):
            for j in range(len(xs) - 1):
                q = [index.get((off, xs[j], zs[i])), index.get((off, xs[j + 1], zs[i])), index.get((off, xs[j + 1], zs[i + 1])), index.get((off, xs[j], zs[i + 1]))]
                if None in q:
                    continue
                f1, f2 = [q[0], q[1], q[2]], [q[0], q[2], q[3]]
                if off > 0:
                    f1, f2 = f1[::-1], f2[::-1]
                faces += [f1, f2]
    m = trimesh.Trimesh(np.array(verts), np.array(faces), process=True)
    trimesh.smoothing.filter_taubin(m, iterations=5)
    return m


# ---------------------------------------------------------------- main
def main() -> int:
    import skullbase_build as SB
    from glb import TRIANGLES as GL_TRI, write_glb
    import skullbase_v3 as V3

    g = ENDO.ct_grid()
    shape, a_crop = g["shape"], g["a_crop"]
    Pg = g["P"].reshape(shape + (3,))
    lm = landmarks(g)
    names = ["Oculomotor nerve (III)", "Trochlear nerve (IV)", "Abducens nerve (VI)", "Ophthalmic nerve (V1)",
             "Maxillary nerve (V2)", "Mandibular nerve (V3)", "Optic nerve (II)", "Greater petrosal nerve"]
    # the routes as skullbase_v3.py drew them, before any splice (it writes them out each time it runs: the meshes are
    # rewritten here); a nerve it does not route (the greater petrosal nerve, drawn by rule and not re-routed here) from
    # its mesh
    orig = V3_BUILD / "cavernous_routes.npz"
    z = np.load(orig) if orig.exists() else {}
    tubes = {}
    for n in names:
        if f"{n}|R|P" in z:
            tubes[n] = {s: (z[f"{n}|{s}|P"], z[f"{n}|{s}|r"]) for s in ("L", "R")}
        else:
            if n in REROUTE_NOTE:
                raise SystemExit(f"{n}: its route is not in cavernous_routes.npz (run skullbase_v3.py first)")
            tubes[n] = centre_lines(V3_BUILD / f"{SB.slug(n).replace('sb_', 'tb_', 1)}.glb")
    ica_low = centre_lines(V3_BUILD / "tb_internal_carotid_artery_petrous_and_lacerum_parts.glb")
    ganglion = {s: np.asarray(m.vertices) for s, m in trimesh.load(V3_BUILD / "tb_trigeminal_ganglion.glb", force="scene").geometry.items()}
    # the hypophysis modelled in this CT's fossa (skullbase_v3_endonasal.build_hypophysis), for the medial wall
    hypo = ENDO.build_hypophysis(g["bone"], ndimage.distance_transform_edt(g["lab"] == 0, sampling=ENDO.GRID_MM), Pg, ENDO.GRID_MM, a_crop)
    gland_off = ENDO.signed(hypo["gland"], ENDO.GRID_MM)
    bone_pts = Pg[g["bone"] >= ENDO.FIELD_ISO]
    bone_tree = cKDTree(bone_pts)
    # this CT itself on the grid: where it shows air
    img = nib.load(ENDO.CT_PATH)
    hu = ndimage.map_coordinates(np.asanyarray(img.dataobj).astype(np.float32),
                                 nib.affines.apply_affine(np.linalg.inv(img.affine), g["S"]).T, order=1, mode="nearest").reshape(shape)
    off_air = ndimage.distance_transform_edt(hu >= CS_AIR_HU, sampling=ENDO.GRID_MM)
    # (the bone, and the air with the margin the sinus's wall keeps, for clear_sd: see reroute)
    keep_off = (g["bone"] >= ENDO.FIELD_ISO) | (off_air < CS_AIR_MM - WALL_OFF_BONE_MM)

    out_json, splices_all, report = {"landmarks": {}, "carotid": {}, "sinus": {}, "triangles": {}}, {}, {}
    cs_conds, cs_meshes, wall_meshes, nerve_paths, tri_pts, spp = {}, {}, {}, {}, {}, {}
    left_out_all, clear_rep = {}, {}
    for side in ("R", "L"):
        L = lm[side]
        # the cavernous carotid: the traced part from where it leaves the foramen lacerum (the petrolingual ligament), on
        # through the label to the anterior bend
        low = ica_low[side][0]
        i_lac = int(np.argmax(low[:, 2] > L["lacerum"][2]))
        up, up_r = carotid_line(g, side, low[-1], L["anteriorClinoid"])
        ica = ENDO.smooth(resample(np.vstack([low[i_lac:], up]), 0.5), 4)
        ica_r = np.maximum(np.interp(np.arange(len(ica)), np.linspace(0, len(ica) - 1, len(low) - i_lac + len(up_r)),
                                     np.r_[ica_low[side][1][i_lac:], up_r]), 1.0)
        wall = lateral_wall(L, ganglion[side], side)
        cs = sinus(g, side, L, ica, ica_r, wall, gland_off, off_air)
        cs_conds[side] = cs
        cs_meshes[side] = mesh_of(cs, a_crop)
        # its walls: a shell round it, CS_WALL_MM thick at the lateral wall, CS_THIN_WALL_MM elsewhere (thickening over
        # the 2.5 mm next to the lateral wall)
        s_ = 1 if side == "R" else -1
        lat = s_ * Pg[..., 0] - wall_x(wall, ica, ica_r, side, Pg[..., 1], Pg[..., 2])
        t = CS_THIN_WALL_MM + (CS_WALL_MM - CS_THIN_WALL_MM) * np.clip((lat + 2.5) / 2.5, 0, 1)
        wall_meshes[side] = mesh_of((ENDO.signed(cs <= 0, ENDO.GRID_MM) - t).astype(np.float32), a_crop, sigma=0.6)
        routes = {n: tubes[n][side][0] for n in names}
        ob = ndimage.distance_transform_edt(g["bone"] < ENDO.FIELD_ISO, sampling=ENDO.GRID_MM)
        off_bone = lambda p, ob=ob: float(ndimage.map_coordinates(ob, nib.affines.apply_affine(np.linalg.inv(a_crop), p)[:, None], order=1)[0])
        sd = (ob - ndimage.distance_transform_edt(g["bone"] >= ENDO.FIELD_ISO, sampling=ENDO.GRID_MM)).astype(np.float32)
        bone_sd = lambda X, sd=sd: ndimage.map_coordinates(sd, nib.affines.apply_affine(np.linalg.inv(a_crop), X).T, order=1, mode="nearest")
        # the carotid as drawn: TopBrain's label and the traced part below it (its tube: centre line and radius), as the
        # distance to their surfaces (negative inside)
        lumen = g["lab"] == ICA_LABEL[side]
        lab_sd = (ndimage.distance_transform_edt(~lumen, sampling=ENDO.GRID_MM) - ndimage.distance_transform_edt(lumen, sampling=ENDO.GRID_MM)).astype(np.float32)
        ls = np.r_[0, np.cumsum(np.linalg.norm(np.diff(low, axis=0), axis=1))]
        lt = np.r_[np.arange(0, ls[-1], 0.25), ls[-1]]
        low_d, low_r = np.stack([np.interp(lt, ls, low[:, i]) for i in range(3)], 1), np.interp(lt, ls, ica_low[side][1])
        low_tree = cKDTree(low_d)

        def art_sd(X, lab_sd=lab_sd, low_tree=low_tree, low_r=low_r):
            d, j = low_tree.query(X)
            return np.minimum(ndimage.map_coordinates(lab_sd, nib.affines.apply_affine(np.linalg.inv(a_crop), X).T, order=1, mode="nearest"), d - low_r[j])
        # the maxillary nerve's way to the foramen rotundum (V2_CLEAR_MM) and the abducens nerve's off the sinus's wall:
        # what they keep off
        ob_c = np.minimum(ob, V2_CLEAR_MM)
        cost = np.where(off_air < CS_AIR_MM, 1e6, np.where(g["bone"] >= ENDO.FIELD_ISO, V2_BONE_COST,
                                                            ((0.2 + V2_CLEAR_MM) / (0.2 + ob_c)) ** 2)).astype(np.float64)
        v2_way = lambda a, b, cost=cost: clear_way(cost, a_crop, Pg, a, b)
        cl_sd = (ndimage.distance_transform_edt(~keep_off, sampling=ENDO.GRID_MM)
                 - ndimage.distance_transform_edt(keep_off, sampling=ENDO.GRID_MM)).astype(np.float32)
        clear_sd = lambda X, cl_sd=cl_sd: ndimage.map_coordinates(cl_sd, nib.affines.apply_affine(np.linalg.inv(a_crop), X).T, order=1, mode="nearest")
        rr = reroute(routes, side, L, ica, ica_r, wall, off_bone, bone_sd, art_sd, v2_way, clear_sd)
        left_out_all[side] = rr["leftOut"]
        for r_ in rr["leftOut"]:
            print(f"  {side} {r_['nerve']}: its point in the wall at y {r_['y']}" + (f" (taken from the {r_['wallOf']}'s)" if r_["wallOf"] != r_["nerve"] else "")
                  + f" left out: no place {WALL_OFF_BONE_MM} mm off the bone from {r_['start']} to {r_['lastTried']}")
        new = apply(routes, rr["splices"])
        nerve_paths[side] = new
        # the maxillary nerve to the foramen rotundum and the abducens nerve from beside the carotid to the fissure: off
        # the air by CS_AIR_MM, else stop (their runs as spliced: V2 from the ganglion to the route's point at the
        # landmark, VI from its place beside the artery to its point at the fissure)
        off_air_at = lambda X: ndimage.map_coordinates(off_air, nib.affines.apply_affine(np.linalg.inv(a_crop), X).T, order=1, mode="nearest")
        for n, a_ in (("Maxillary nerve (V2)", routes["Maxillary nerve (V2)"][0]), ("Abducens nerve (VI)", None)):
            sp, Q = rr["splices"][n], resample(new[n], 0.1)
            if a_ is None:
                a_ = sp["middle"][sp["clearFrom"]]
            run = Q[nearest_index(Q, a_):nearest_index(Q, routes[n][sp["i1"]]) + 1]
            oa, bs = off_air_at(run), bone_sd(run)
            clear_rep.setdefault(side, {})[n] = {"offAirMinMm": round(float(oa.min()), 2), "offBoneMinMm": round(float(bs.min()), 2),
                                                 "inBoneMm": round(float((bs < 0).sum()) * 0.1, 1)}
            if oa.min() < CS_AIR_MM:
                raise SystemExit(f"{side} {n}: its re-routed run comes {oa.min():.2f} mm from this CT's air (at least {CS_AIR_MM})")
        splices_all[side] = {n: {"i0": sp["i0"], "i1": sp["i1"], "n": len(routes[n]), "middle": [np.round(m, 3).tolist() for m in sp["middle"]],
                                 **({"step": sp["step"]} if "step" in sp else {})}
                             for n, sp in rr["splices"].items()}
        tri_pts[side] = triangles(new, L, rr["entry"], ganglion[side], routes["Greater petrosal nerve"], routes["Optic nerve (II)"], bone_tree, bone_pts,
                                   side_by_side=SIDE_BY_SIDE_MM)
        spp[side] = sphenoparietal(g, side, L)
        vol = float((cs <= 0).sum()) * ENDO.GRID_MM ** 3
        out_json["landmarks"][side] = {k: np.round(v, 2).tolist() for k, v in L.items()}
        out_json["carotid"][side] = {"line": np.round(ica, 2).tolist(), "radius": np.round(ica_r, 2).tolist(),
                                     "lengthMm": round(float(np.linalg.norm(np.diff(ica, axis=0), axis=1).sum()), 1)}
        cp = Pg[cs <= 0]
        air_share = float((hu[cs <= 0] < CS_AIR_HU).mean())
        if air_share > CS_AIR_MAX_SHARE:
            raise SystemExit(f"cavernous sinus {side}: {100 * air_share:.1f} % of it reads as air on the CT")
        out_json["sinus"][side] = {"mm3": round(vol, 1), "lo": cp.min(0).round(1).tolist(), "hi": cp.max(0).round(1).tolist(),
                                   "wall": np.round(wall, 4).tolist(), "airShare": round(air_share, 4),
                                   "offAirMm": round(float(off_air[cs <= 0].min()), 2)}
        out_json["triangles"][side] = {k: [np.round(p, 2).tolist() for p in v] for k, v in tri_pts[side].items()}
        # the re-routed nerves' centre lines (1 mm apart), where they run by the sinus
        out_json.setdefault("nerves", {})[side] = {n: np.round(resample(new[n], 1.0), 2).tolist() for n in rr["splices"]}
        # how far each re-routed nerve now runs through bone (should be little: they run in the wall and the sinus)
        report[side] = {n: round(float((bone_tree.query(resample(new[n], 0.5))[0] < 0.25).sum()) * 0.5, 1) for n in rr["splices"]}
        print(side, "sinus", round(vol), "mm3", cp.min(0).round(1), cp.max(0).round(1), "carotid", out_json["carotid"][side]["lengthMm"], "mm; nerves in bone (mm):", report[side])
        print("  landmarks", {k: np.round(v, 1).tolist() for k, v in L.items() if k in ("anteriorClinoid", "posteriorClinoid", "petrousApex")})

    # ---- meshes
    cols = {k: V3.colour(k) for k in ("sbVein", "sbNerve", "sbSoft")}
    items = []

    def item(sid, name, aliases, colour, category, derivation, nodes, cent, dataset="rule", schematic=True, extra=None):
        write_glb(V3_BUILD / f"{sid}.glb", nodes, {"id": sid})
        items.append({"id": sid, "name": name, "aliases": aliases, "type": "soft", "file": f"assets/skullbase-v3/{sid}.glb", "bytes": 0,
                      "colour": colour, "dataset": dataset, "source": "Modelled on the TopBrain CT" if dataset == "rule" else "Fitted",
                      "licence": "GPL-3.0 (the project's own drawing, on the TopBrain CT)", "citation": [], "citationUrls": [], "refIds": [],
                      "category": category, **({"schematic": True} if schematic else {}), "derivation": derivation, "centroid": cent, **(extra or {})})

    nodes, cent = [], {}
    for side in ("L", "R"):
        m = cs_meshes[side]
        nodes.append({"name": side, "positions": np.asarray(m.vertices), "normals": SB.normals(np.asarray(m.vertices), np.asarray(m.faces)),
                      "indices": np.asarray(m.faces), "mode": GL_TRI})
        cent[side] = np.asarray(m.vertices).mean(0).round(2).tolist()
    sz = {s: out_json["sinus"][s]["mm3"] for s in ("R", "L")}
    item("tb_cavernous_sinus", "Cavernous sinus", ["Parasellar sinus"], cols["sbVein"], "vein",
         "Modelled on this CT (skullbase_v3_cavernous.py), between the borders Chotai 2018 gives: medially the sella and the "
         f"sphenoid body ({CS_MEDIAL_MM} mm off the bone and the hypophysis modelled in its fossa), laterally its lateral wall "
         "(a plane through the superior orbital fissure, the foramen rotundum, the trigeminal ganglion's medial margin and the "
         "petrous apex: a drawing choice), under its roof (the plane of the oculomotor triangle: the anterior and posterior "
         "clinoids and the petrous apex), from the petrous apex back to the carotid's anterior bend, and within "
         f"{CS_AROUND_MM} mm of the carotid it contains (this CT's own, TopBrain's label). A CT does not show its walls: its "
         f"shape is drawn by rule round what the CT does show. Right {round(sz['R'])} mm³, left {round(sz['L'])} mm³.",
         nodes, cent, schematic=True)

    nodes, cent = [], {}
    for side in ("L", "R"):
        m = wall_meshes[side]
        nodes.append({"name": side, "positions": np.asarray(m.vertices), "normals": SB.normals(np.asarray(m.vertices), np.asarray(m.faces)),
                      "indices": np.asarray(m.faces), "mode": GL_TRI})
        cent[side] = np.asarray(m.vertices).mean(0).round(2).tolist()
    item("tb_cavernous_sinus_walls", "Walls of the cavernous sinus", ["Dura of the cavernous sinus"], V3.colour("sbDura"), "soft",
         "Drawn by rule round the cavernous sinus modelled on this CT (skullbase_v3_cavernous.py): a shell of dura, "
         f"{CS_WALL_MM} mm thick at the lateral wall (its outer and inner layers, the oculomotor, trochlear, ophthalmic and "
         f"maxillary nerves running between them, Chotai 2018) and {CS_THIN_WALL_MM} mm medially, above and below. A CT does "
         "not show the dura: its thicknesses are drawing choices.", nodes, cent)

    # the re-routed nerves: their v3 meshes rewritten (radius as they were)
    for n in ("Oculomotor nerve (III)", "Trochlear nerve (IV)", "Abducens nerve (VI)", "Ophthalmic nerve (V1)", "Maxillary nerve (V2)"):
        sid = SB.slug(n).replace("sb_", "tb_", 1)
        nodes = []
        for side in ("L", "R"):
            v, nn, t = tube(nerve_paths[side][n], float(np.median(tubes[n][side][1])))
            nodes.append({"name": side, "positions": v, "normals": nn, "indices": t, "mode": GL_TRI})
        write_glb(V3_BUILD / f"{sid}.glb", nodes, {"id": sid})

    # the triangles: each a flat patch per side
    for tid, name, other, group, definition in TRIANGLES:
        nodes, cent = [], {}
        for side in ("L", "R"):
            v, f = patch(tri_pts[side][tid])
            nrm = np.cross(v[f[0][1]] - v[f[0][0]], v[f[0][2]] - v[f[0][0]])
            nrm = nrm / (np.linalg.norm(nrm) + 1e-12)
            # both faces, each with its own copy of the vertices and normal (seen from either side, lit)
            vv = np.vstack([v, v])
            nn = np.vstack([np.repeat(nrm[None], len(v), 0), np.repeat(-nrm[None], len(v), 0)])
            f2 = np.vstack([f, f[:, ::-1] + len(v)])
            nodes.append({"name": side, "positions": vv, "normals": nn, "indices": f2, "mode": GL_TRI})
            cent[side] = v.mean(0).round(2).tolist()
        item(f"tb_triangle_{tid}", name, [other], V3.colour({"medial": "sbTriMedial", "lateral": "sbTriLateral", "posterior": "sbTriPosterior"}[group]), "triangle",
             f"One of the ten triangles round the cavernous sinus as Chung 2016 defines them ({group} group): {definition}. "
             "Drawn here as the flat triangle between those structures as they are drawn in this model (the nerves re-routed through "
             "the sinus's wall, the landmarks found on this CT): where they lie follows from them, not from a dissection.",
             nodes, cent, extra={"triangle": {"group": group}})

    # the veins drawn by rule
    nodes, cent = [], {}
    for side in ("L", "R"):
        v, nn, t = tube(spp[side], SPHENOPARIETAL_MM)
        nodes.append({"name": side, "positions": v, "normals": nn, "indices": t, "mode": GL_TRI})
        cent[side] = spp[side].mean(0).round(2).tolist()
    item("tb_sphenoparietal_sinus", "Sphenoparietal sinus", ["Sinus of Breschet"], cols["sbVein"], "vein",
         "Drawn by rule on this CT: under the free (back) edge of the lesser wing of the sphenoid, from the anterior clinoid's base "
         f"outwards (the edge's furthest-back bone, a millimetre below it), {2 * SPHENOPARIETAL_MM:g} mm across, into the cavernous sinus's front.",
         nodes, cent)
    bp = basilar_plexus(g, lm)
    halves = SB.mesh_split(np.asarray(bp.vertices), np.asarray(bp.faces), np.ones(len(bp.vertices)))
    nodes, cent = [], {}
    for side, (v, t, _) in sorted(halves.items()):
        nodes.append({"name": side, "positions": v, "normals": SB.normals(v, t), "indices": t, "mode": GL_TRI})
        cent[side] = v.mean(0).round(2).tolist()
    item("tb_basilar_plexus", "Basilar venous plexus", ["Basilar plexus"], cols["sbVein"], "vein",
         "Cut at the midline (x = 0) into left and right halves. Drawn by rule on this CT: a sheet on the back of the clivus (its "
         f"bone surface), from just below the dorsum {BASILAR_PLEXUS[1]:g} mm down and {BASILAR_PLEXUS[0]:g} mm either side of the "
         f"midline, {BASILAR_PLEXUS[2]:g} mm thick: the plexus joins both cavernous sinuses and inferior petrosal sinuses (Tanoue 2020); its "
         "channels are not drawn.", nodes, cent)

    # the sinus's condition on the grid, for the endonasal view (its medial wall opened as a step)
    np.savez_compressed(V3_BUILD / "cavernous_cond.npz", R=cs_conds["R"].astype(np.float16), L=cs_conds["L"].astype(np.float16))
    CAV_ITEMS.write_text(json.dumps(items, indent=1, ensure_ascii=False))
    CAV_JSON.write_text(json.dumps({"splices": splices_all, "report": report, "wallPointsLeftOut": left_out_all, "offAir": clear_rep}, indent=1))
    print("off the air and the bone:", clear_rep)
    OUT_JSON.write_text(json.dumps(out_json, indent=1))
    print("written", len(items), "items;", OUT_JSON.name)
    return 0


if __name__ == "__main__":
    sys.exit(main())
