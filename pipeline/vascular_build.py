"""Vascular section: this CT angiogram's arteries and veins (Skull base v2/v3), vascular lesions drawn onto them by rule
(aneurysms, arteriovenous malformations, a dural arteriovenous fistula, carotid-cavernous fistulas), and for every
vessel the time contrast reaches it in a schematic angiogram (a DSA-like view in 3D).

  pipeline/.venv/bin/python -I -W ignore pipeline/vascular_build.py      (after skullbase_v3.py; then
  node pipeline/compress.mjs vascular, and npm run build)

The normal vessels are Skull base v3's: TopBrain's expert labels of this CT angiogram (the circle of Willis, the cerebral
arteries to M3, A3 and P3-P4, the deep veins, the straight and superior sagittal sinuses), the vessels v3 traces in the CT
(the dural sinuses, the middle meningeal artery, the carotid's petrous part), TotalSegmentator's cervical carotids and
jugular veins, and the small vessels v3 fits from the Z-Anatomy model or draws by rule (the cavernous sinus and its
veins, the Sylvian veins, the perforators). Their meshes are taken as they are.

The angiogram's timing is a drawing choice, not measured: it shows the order in which contrast reaches the vessels, not
their transit times. Arteries fill from the injection (the cervical carotids, the vertebral arteries; the external
carotid's branches from the foramen spinosum) in order of their distance along the vessels (ART_SPAN_S for the farthest),
veins after a capillary delay (VEN_START_S) from their upstream ends to the jugular veins (VEN_SPAN_S); each stays opaque
for a while (DWELL_*), then washes out. A lesion's shunt has no capillary bed between artery and vein (an arteriovenous
malformation is a conglomeration of arteriovenous shunts without one: Naranbhai 2023), so its veins fill as soon as its
nidus or fistula does, in the arterial phase, and the sinuses they drain into fill from there on, before the normal
venous phase. The veins are one flow graph: the gaps the labels leave where vessels meet are bridged (BRIDGE_MM; sinuses
up to BRIDGE_MAX_MM, as at the torcular), a vein's own touching pieces are joined where an end of one meets the other
(PIECE_END_MM), and each vein and sinus has a stated direction of flow (vascular_flow.FLOW). A vein fills in the normal
venous phase by its distance to the way out along those directions (small veins count SMALL_VEIN_COST times their
length), never before a vein that flows into it.

Writes pipeline/data/build/vascular/*.glb (per vertex: _ARRIVAL and _DWELL, as shares of T_MAX_S) and
src/data/generated/va-manifest.json.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from glb import TRIANGLES, write_glb  # noqa: E402

REPO = ROOT.parent
GEN = REPO / "src" / "data" / "generated"
BUILD = ROOT / "data" / "build" / "vascular"
DATA = ROOT / "data" / "build"
KIND = "vascular"
PALETTE = json.loads((REPO / "src" / "data" / "palette.json").read_text())

T_MAX_S = 9.0          # the angiogram's length (arrival and dwell are stored as shares of it)
ART_SPAN_S = 1.6       # the farthest artery fills this long after the injection (illustrative)
ECA_DELAY_S = 0.15     # the external carotid's branches start this late (from the foramen spinosum: illustrative)
VEN_START_S = 3.4      # the first veins fill this long after the injection (after the capillary phase: illustrative)
VEN_SPAN_S = 2.6       # ... the jugular veins this much later
DWELL_ART_S = 2.2      # how long a vessel stays opaque before it washes out (illustrative)
DWELL_VEN_S = 3.0
LINK_MM = 1.2          # vessels whose surfaces come this close are joined in the flow graph
BRIDGE_MM = 3.0        # veins: two vessels whose surfaces come this close are joined at their closest point (the labels
BRIDGE_MAX_MM = 12.0   # stop short where sinuses meet); pieces still apart are joined closest first, up to this gap
PIECE_END_MM = 4.0     # veins: a vein's own pieces (its mesh in several parts) are joined where they touch within this far
                       # (along the piece) of a piece's end: an end meeting the other, not two pieces lying side by side
SMALL_VEIN_COST = 3.0  # veins (not sinuses or the jugular veins) count this many times their length on the way out: the
                       # way out runs through the sinuses, not backwards through small veins (illustrative)
SHUNT_SPEED = 120.0    # mm/s: how fast contrast runs on from a shunt through its veins (illustrative)


def colour(token: str) -> dict:
    return {"token": token, "light": PALETTE["light"][token], "dark": PALETTE["dark"][token]}


def slug(s: str) -> str:
    import unicodedata
    s = "".join(ch for ch in unicodedata.normalize("NFKD", s) if unicodedata.category(ch) != "Mn")   # (é as e)
    return re.sub(r"[^a-z0-9]+", "_", s.lower()).strip("_")


def read_glb(path: Path) -> dict:
    """{node name: (positions, triangles)} of an uncompressed GLB (this pipeline's own)."""
    from pygltflib import GLTF2
    g = GLTF2().load(str(path))
    blob = g.binary_blob()

    def acc(i):
        a = g.accessors[i]
        bv = g.bufferViews[a.bufferView]
        n = {"SCALAR": 1, "VEC3": 3}[a.type]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a.componentType]
        arr = np.frombuffer(blob, dt, a.count * n, (bv.byteOffset or 0) + (a.byteOffset or 0))
        return arr.reshape(a.count, n).astype(float) if n > 1 else arr.astype(np.int64)
    out = {}
    for node in g.nodes:
        if node.mesh is None:
            continue
        p = g.meshes[node.mesh].primitives[0]
        out[node.name] = (acc(p.attributes.POSITION), acc(p.indices).reshape(-1, 3))
    return out


def normals(v, t):
    import trimesh
    return trimesh.Trimesh(v, t, process=False).vertex_normals.copy()


# ---------------------------------------------------------------- the normal vessels and their timing
SKIP = {"Anterior spinal artery"}      # (outside the field: the spinal cord is not drawn)


def v3_manifest() -> dict:
    return json.loads((GEN / "sbv3-manifest.json").read_text())


def normal_vessels() -> list[dict]:
    """Skull base v3's arteries and veins: [{name, category, item (v3's), nodes {side: (P, T)}}]."""
    out = []
    for it in v3_manifest()["structures"]:
        # (not a view's own copy of a vessel: an approach's, or one a tumour view pushes aside, which has its vessel's name)
        if it.get("category") not in ("artery", "vein") or it["name"] in SKIP or it.get("approach") or it.get("replaces") or it.get("tumourView"):
            continue
        path = DATA / it["file"].replace("assets/", "")
        out.append({"name": it["name"], "category": it["category"], "item": it, "nodes": read_glb(path)})
    return out


class Network:
    """One system's vessels (all their nodes) as one graph: the mesh edges, and links between vessels whose vertices come
    within LINK_MM. With `bridge` (the veins) also the bridges across the labels' gaps, and links between a vessel's own
    pieces where an end of one meets the other (PIECE_END_MM). Vertices are indexed in the order of (vessel, node)."""

    def __init__(self, parts: list[tuple[str, str, np.ndarray, np.ndarray]], bridge: bool = False, cost=None):
        self.keys, self.cut = [], [0]
        P, E = [], []
        for name, node, v, t in parts:
            self.keys.append((name, node))
            off = self.cut[-1]
            P.append(v)
            E.append(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]) + off)
            self.cut.append(off + len(v))
        self.P = np.vstack(P)
        E = np.vstack(E)
        part = np.repeat(np.arange(len(parts)), np.diff(self.cut))
        n_mesh = len(E)
        pairs = cKDTree(self.P).query_pairs(LINK_MM, output_type="ndarray")
        if bridge:
            pairs = pairs[self.across_or_end(part, E, pairs)]
        else:
            pairs = pairs[part[pairs[:, 0]] != part[pairs[:, 1]]]
        big = np.array([cost(name) <= 1.0 if cost else True for name, *_ in parts])
        E = np.vstack([E, pairs] + ([self.bridges(part, E, pairs, big)] if bridge else []))
        w = np.linalg.norm(self.P[E[:, 0]] - self.P[E[:, 1]], axis=1) + 1e-3
        n = len(self.P)
        self.Gmm = sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr()
        if cost is not None:          # (a vessel's own edges weighted by its cost; the links between vessels as they are)
            c = np.array([cost(name) for name, *_ in parts])
            w[:n_mesh] *= c[part[E[:n_mesh, 0]]]
        n = len(self.P)
        self.G = sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr()

    def across_or_end(self, part: np.ndarray, E: np.ndarray, pairs: np.ndarray) -> np.ndarray:
        """Which close pairs to keep as links: between two vessels; or inside one vessel, between two of its own pieces
        (the parts of its triangle graph) where one point lies within PIECE_END_MM of its piece's end (the farthest-apart
        points along the piece), so that a piece's end meeting another joins them but two pieces lying alongside do not."""
        n = len(self.P)
        M = sp.coo_matrix((np.linalg.norm(self.P[E[:, 0]] - self.P[E[:, 1]], axis=1) + 1e-3, (E[:, 0], E[:, 1])), shape=(n, n)).tocsr()
        M = M.maximum(M.T)
        _, piece = connected_components(M, directed=False)
        end = np.zeros(n, bool)
        for pc in np.unique(piece):
            vs = np.nonzero(piece == pc)[0]
            if len(vs) < 3:
                end[vs] = True
                continue
            sub = M[vs][:, vs]
            d0 = dijkstra(sub, indices=0)
            a = int(np.argmax(np.where(np.isfinite(d0), d0, -1)))
            da = dijkstra(sub, indices=a)
            b = int(np.argmax(np.where(np.isfinite(da), da, -1)))
            db = dijkstra(sub, indices=b)
            end[vs[(da <= PIECE_END_MM) | (db <= PIECE_END_MM)]] = True
        i, j = pairs[:, 0], pairs[:, 1]
        own = (part[i] == part[j]) & (piece[i] != piece[j])
        return (part[i] != part[j]) | (own & (end[i] | end[j]))

    def bridges(self, part: np.ndarray, E: np.ndarray, pairs: np.ndarray, big: np.ndarray) -> np.ndarray:
        """Links across the gaps the labels leave where vessels meet: each pair of vessels within BRIDGE_MM at their
        closest point; then the pieces still apart, closest first, up to BRIDGE_MAX_MM, between sinuses only (where the
        labels stop short of a confluence: not a short cut between small veins)."""
        trees = [cKDTree(self.P[part == k]) for k in range(len(self.keys))]
        idx = [np.nonzero(part == k)[0] for k in range(len(self.keys))]
        close = []
        for a in range(len(self.keys)):
            for b in range(a + 1, len(self.keys)):
                d, j = trees[b].query(self.P[idx[a]], distance_upper_bound=BRIDGE_MAX_MM)
                k = int(np.argmin(d))
                if np.isfinite(d[k]):
                    close.append((float(d[k]), int(idx[a][k]), int(idx[b][j[k]])))
        out = [(i, j) for g, i, j in close if g <= BRIDGE_MM]
        n = len(self.P)
        links = np.vstack([E, pairs, np.array(out).reshape(-1, 2)])
        _, lab = connected_components(sp.coo_matrix((np.ones(len(links)), (links[:, 0], links[:, 1])), shape=(n, n)), directed=False)
        root = {c: c for c in np.unique(lab)}
        def find(c):
            while root[c] != c:
                c = root[c]
            return c
        for g, i, j in sorted(close):
            a, b = find(lab[i]), find(lab[j])
            if g > BRIDGE_MM and a != b and big[part[i]] and big[part[j]]:
                root[a] = b
                out.append((i, j))
        return np.array(out, int).reshape(-1, 2)

    def distance(self, sources: list[int], offsets: list[float] | None = None) -> np.ndarray:
        """Shortest distance along the vessels from any source (plus its offset, mm); unreached vertices get the nearest
        reached vertex's distance plus the gap."""
        d = dijkstra(self.G, indices=sources, min_only=True) if offsets is None else None
        if offsets is not None:
            d = np.min(np.vstack([dijkstra(self.G, indices=s) + o for s, o in zip(sources, offsets)]), axis=0)
        bad = ~np.isfinite(d)
        if bad.any() and (~bad).any():
            tr = cKDTree(self.P[~bad])
            g, j = tr.query(self.P[bad])
            d[bad] = d[~bad][j] + g
        return d

    def split(self, a: np.ndarray) -> dict:
        return {k: a[self.cut[i]:self.cut[i + 1]] for i, k in enumerate(self.keys)}


def landmark(name: str, side: str) -> np.ndarray:
    lm = json.loads((GEN / "sbv3-landmarks.json").read_text())
    return np.array(next(l["ras"] for l in lm if l["name"] == name and l["side"] == side), float)


def timing(vessels: list[dict]) -> tuple[dict, dict, dict]:
    """Arrival (s) per (vessel, node) vertex, for arteries and veins, and the networks."""
    art = [v for v in vessels if v["category"] == "artery"]
    ven = [v for v in vessels if v["category"] == "vein"]
    A = Network([(v["name"], n, P, T) for v in art for n, (P, T) in v["nodes"].items()])
    roots, offs = [], []
    for v in art:
        for n, (P, T) in v["nodes"].items():
            k = A.keys.index((v["name"], n))
            if v["name"] in ("Internal carotid artery (cervical part)", "Vertebral artery"):
                roots.append(A.cut[k] + int(np.argmin(P[:, 2])))
                offs.append(0.0)
    dart = A.distance(roots, [0.0] * len(roots))
    # the external carotid's branches (not joined to the rest: v3 traces the middle meningeal artery from the foramen spinosum)
    span = float(np.percentile(dart[np.isfinite(dart)], 99))
    t_art = dart / span * ART_SPAN_S
    for v in art:
        if "meningeal" in v["name"].lower():
            for n, (P, T) in v["nodes"].items():
                k = A.keys.index((v["name"], n))
                fs = landmark("Foramen spinosum", n if n in "LR" else "R")
                sl = slice(A.cut[k], A.cut[k + 1])
                sub = Network([(v["name"], n, P, T)])
                d = sub.distance([int(np.argmin(np.linalg.norm(P - fs, axis=1)))], [0.0])
                t_art[sl] = ECA_DELAY_S + d / span * ART_SPAN_S
    t_art = np.minimum(t_art, ART_SPAN_S * 1.15)
    V, flow = venous(ven)
    dout, _ = flow.way_out()
    far = float(np.percentile(dout, 99))
    t_ven = flow.in_order(VEN_START_S + np.clip(far - dout, 0, None) / far * VEN_SPAN_S)
    return A.split(t_art), V.split(t_ven), {"art": A, "ven": V, "flow": flow, "far": far, "span": span,
                                            "roots": roots, "t_art_flat": t_art}


def venous(ven: list[dict]):
    """The veins' network and their flow (vascular_flow.Flow): the way out runs through the sinuses (SMALL_VEIN_COST)."""
    import vascular_flow as VF
    big = lambda name: any(w in name.lower() for w in ("sinus", "jugular", "plexus"))
    V = Network([(v["name"], n, P, T) for v in ven for n, (P, T) in v["nodes"].items()], bridge=True,
                cost=lambda name: 1.0 if big(name) else SMALL_VEIN_COST)
    return V, VF.Flow(V)


# ---------------------------------------------------------------- outputs
def part_side(P: np.ndarray) -> str:
    """The node name for a mesh that is one piece on one side: "L" when it lies wholly left of the midline (x < 0), else
    "R", which is also where the midline vessels are kept. The viewer shows and hides a node by this name (Left, Right)."""
    return "L" if float(P[:, 0].max()) < 0 else "R"


LESION_SIDE_SHARE = 0.9   # a lesion's part is on the left when this share of its surface is


def lesion_side(P: np.ndarray) -> str:
    """The node name for a lesion's own part: "L" when nearly all of it (LESION_SIDE_SHARE of its vertices) lies left of
    the midline, else "R" (where the midline lesions are kept, as the midline vessels are). A left lesion's veins that
    reach the superior sagittal sinus just across the midline stay with their lesion: named wholly-left-or-R, they went
    to R and were hidden with Left."""
    return "L" if float((P[:, 0] < 0).mean()) >= LESION_SIDE_SHARE else "R"


def wrong_side(nodes: dict) -> list[str]:
    """The nodes that lie wholly on the other side of the midline from their name (read_glb's nodes)."""
    out = []
    for n, (P, _) in nodes.items():
        if (n == "R" and float(P[:, 0].max()) < 0) or (n == "L" and float(P[:, 0].min()) > 0):
            out.append(n)
    return out


def write_vessel(vid: str, nodes: dict, arrival: dict, dwell: float) -> dict:
    """A vessel's GLB: its nodes as they are, with _ARRIVAL and _DWELL; returns its centroid by side."""
    gl, cent = [], {}
    for n, (P, T) in nodes.items():
        a = arrival[n]
        gl.append({"name": n if n in "LR" else "R", "positions": P, "normals": normals(P, T), "indices": T, "mode": TRIANGLES,
                   "scalars": {"_ARRIVAL": np.clip(a / T_MAX_S, 0, 1).astype(np.float32),
                               "_DWELL": np.full(len(P), dwell / T_MAX_S, np.float32)}})
        cent[n if n in "LR" else "R"] = P.mean(0).round(2).tolist()
    write_glb(BUILD / f"{vid}.glb", gl, {"id": vid})
    if "L" not in cent:
        cent["L"] = cent["R"]
    if "R" not in cent:
        cent["R"] = cent["L"]
    return cent


def base_item(it: dict, vid: str, cent: dict, extra: str) -> dict:
    return {**{k: it[k] for k in ("name", "aliases", "colour", "dataset", "source", "licence", "citation", "citationUrls", "refIds", "category")},
            "id": vid, "type": "tube", "file": f"assets/{KIND}/{vid}.glb", "bytes": 0,
            **({"system": it["system"]} if it.get("system") else {}), **({"schematic": True} if it.get("schematic") else {}),
            **({"fitted": True} if it.get("fitted") else {}),
            "layer": "tracts" if it["category"] == "artery" else "vessels",
            "derivation": (it.get("derivation", "") + " " + extra).strip(), "centroid": cent}


def context_items() -> list[dict]:
    """The skull and the fitted brain, Skull base v3's files as they are (drawn faint, not in the angiogram)."""
    out = []
    for it in v3_manifest()["structures"]:
        if it.get("replaces") or it.get("tumourView"):     # (a view's own copy of a piece: not this section's)
            continue
        if (it.get("type") == "bone" and not it.get("approach")) or it.get("category") == "brain":
            out.append({**{k: v for k, v in it.items() if k not in ("morph", "layer")}, "id": "va_" + it["id"],
                        "layer": "nuclei" if it.get("type") == "bone" else "cortex"})
    return out


def main() -> int:
    BUILD.mkdir(parents=True, exist_ok=True)
    vessels = normal_vessels()
    t_art, t_ven, net = timing(vessels)
    items = []
    for v in vessels:
        art = v["category"] == "artery"
        arr = {n: (t_art if art else t_ven)[(v["name"], n)] for n in v["nodes"]}
        vid = "va_" + slug(v["name"])
        cent = write_vessel(vid, v["nodes"], arr, DWELL_ART_S if art else DWELL_VEN_S)
        items.append(base_item(v["item"], vid, cent, "In the angiogram it fills in the " + ("arterial" if art else "venous") + " phase."))
    import vascular_lesions as LES
    lesion_items, lesions = LES.build(vessels, t_art, t_ven, net)
    items += lesion_items
    items += context_items()
    (GEN / "va-lesions.json").write_text(json.dumps({"lesions": lesions}, indent=1, ensure_ascii=False))
    a_all = np.concatenate([np.concatenate(list(t_art.values()))])
    v_all = np.concatenate(list(t_ven.values()))
    manifest = {
        "space": "millimetres from the fitted hypophysial fossa, the CT turned into the Z-Anatomy model's frame (as Skull base v2 and v3)",
        "generatedBy": "pipeline/vascular_build.py + pipeline/compress.mjs",
        "dsa": {"tMaxS": T_MAX_S, "artSpanS": ART_SPAN_S, "venStartS": VEN_START_S, "venSpanS": VEN_SPAN_S,
                "dwellArtS": DWELL_ART_S, "dwellVenS": DWELL_VEN_S,
                "arterialS": [round(float(a_all.min()), 2), round(float(a_all.max()), 2)],
                "venousS": [round(float(v_all.min()), 2), round(float(v_all.max()), 2)]},
        "structures": items,
        "dataset": v3_manifest()["dataset"],
    }
    (GEN / "va-manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    print(len(items), "structures,", len(lesions), "lesions; arteries", manifest["dsa"]["arterialS"], "s, veins", manifest["dsa"]["venousS"], "s")
    return 0


def read_arrival(path: Path) -> dict:
    """{node name: arrival (s) per vertex} of an uncompressed GLB of this section (its _ARRIVAL, a share of T_MAX_S)."""
    from pygltflib import GLTF2
    g = GLTF2().load(str(path))
    blob = g.binary_blob()
    out = {}
    for node in g.nodes:
        if node.mesh is None:
            continue
        i = getattr(g.meshes[node.mesh].primitives[0].attributes, "_ARRIVAL", None)
        if i is not None:
            a = g.accessors[i]
            bv = g.bufferViews[a.bufferView]
            out[node.name] = np.frombuffer(blob, np.float32, a.count, (bv.byteOffset or 0) + (a.byteOffset or 0)) * T_MAX_S
    return out


CCF_EARLIER_S = 0.3     # a fistula's jugular veins fill at least this much earlier (median) than in the normal venous phase


def ccf_drainage_fails(lesions: list[dict]) -> list[str]:
    """A carotid-cavernous fistula drains to both jugular veins: on each side the internal jugular vein's copy fills
    (median) at least CCF_EARLIER_S before the normal one, and not before that side's inferior petrosal sinus starts to.
    Checked on the build's own files, where they are."""
    fails = []
    for l in lesions:
        if l["kind"] != "ccf":
            continue
        ijv, ips, normal = (BUILD / f"va_{l['id']}__internal_jugular_vein.glb", BUILD / f"va_{l['id']}__inferior_petrosal_sinus.glb",
                            BUILD / "va_internal_jugular_vein.glb")
        if not normal.exists():
            continue
        if not ijv.exists() or not ips.exists():
            fails.append(f"{l['id']}: its jugular veins or inferior petrosal sinuses do not fill early")
            continue
        a, b, n = read_arrival(ijv), read_arrival(ips), read_arrival(normal)
        for side in ("L", "R"):
            if side not in a or side not in b or side not in n:
                fails.append(f"{l['id']}: no {side} jugular vein or inferior petrosal sinus")
                continue
            if np.median(a[side]) > np.median(n[side]) - CCF_EARLIER_S:
                fails.append(f"{l['id']}: its {side} jugular vein fills at {np.median(a[side]):.2f} s (median), not early "
                             f"(normally {np.median(n[side]):.2f} s)")
            if a[side].min() < b[side].min():
                fails.append(f"{l['id']}: its {side} jugular vein starts to fill ({a[side].min():.2f} s) before its inferior "
                             f"petrosal sinus ({b[side].min():.2f} s)")
    return fails


def flow_fails() -> list[str]:
    """The veins' stated flow against this build: no touch between veins outside the flow table and its APART list; every
    vertex with a way out along the directed graph (but NO_WAY_OUT's); every directed vein's pieces reaching its outlets;
    and in the normal filling no vein (median, a side) before one it drains into. Checked on the build's own files."""
    import vascular_flow as VF
    fails = []
    _, flow = venous([v for v in normal_vessels() if v["category"] == "vein"])
    fails += [f"veins touch outside the flow table: {x}" for x in flow.stray_links()]
    fails += [f"no outlet inside the vein: {x}" for x in flow.pieces_without_outlet()]
    _, none = flow.way_out()
    for (vein, side) in sorted({(flow.vname[i], flow.side[i]) for i in np.nonzero(none)[0]}):
        k = int((none & (flow.vname == vein) & (flow.side == side)).sum())
        allowed = VF.NO_WAY_OUT.get((vein, side), (0, ""))[0]
        if k > allowed:
            fails.append(f"{vein} {side}: {k} vertices with no way out along the stated flow")
    for vein, (kind, into) in VF.FLOW.items():
        if kind == VF.CONNECTOR or not (BUILD / f"va_{slug(vein)}.glb").exists():
            continue
        a = read_arrival(BUILD / f"va_{slug(vein)}.glb")
        for sink in into:
            if VF.FLOW[sink][0] == VF.CONNECTOR or (vein, sink) in VF.ORDER_FREE or not (BUILD / f"va_{slug(sink)}.glb").exists():
                continue
            b = read_arrival(BUILD / f"va_{slug(sink)}.glb")
            for side in ("L", "R"):
                if side in a and side in b and np.median(a[side]) > np.median(b[side]) + 1e-6:
                    fails.append(f"{vein} {side} fills (median {np.median(a[side]):.2f} s) after {sink} ({np.median(b[side]):.2f} s)")
    return fails


def finalize() -> int:
    """The compressed files' sizes into the manifest (after node pipeline/compress.mjs vascular), and checks."""
    p = GEN / "va-manifest.json"
    m = json.loads(p.read_text())
    fails = []
    # this section's own files that no structure uses any more (a lesion's copy of a vein it no longer changes), gone
    own = {it["file"].split("/")[-1] for it in m["structures"] if it["file"].startswith(f"assets/{KIND}/")}
    for d in (BUILD, REPO / "public" / "assets" / KIND):
        for f in d.glob("*.glb"):
            if f.name not in own:
                f.unlink()
    for it in m["structures"]:
        f = REPO / "public" / it["file"]
        if not f.exists():
            fails.append(f"missing {it['file']}")
            continue
        it["bytes"] = f.stat().st_size
    # a node is named for the side it lies on (the viewer's Left and Right show and hide by that name): none may lie
    # wholly across the midline from its name. Checked on the build's own files, where they are (not on a computer
    # that only has the compressed ones)
    for it in m["structures"]:
        b = BUILD / it["file"].split("/")[-1]
        if it["file"].startswith(f"assets/{KIND}/") and b.exists():
            for n in wrong_side(read_glb(b)):
                fails.append(f"{it['id']}: its node {n} lies wholly on the other side of the midline")
    les = json.loads((GEN / "va-lesions.json").read_text())["lesions"]
    ids = {it["id"] for it in m["structures"]}
    for l in les:
        for pid in l["parts"]:
            if pid not in ids:
                fails.append(f"{l['id']}: part {pid} missing")
        if l["kind"] == "avm":
            sm = l["sm"]
            size = 1 if l["nidusMm"] < 30 else 2 if l["nidusMm"] <= 60 else 3
            if size != sm["size"] or sm["grade"] != sm["size"] + sm["eloquence"] + sm["deep"]:
                fails.append(f"{l['id']}: Spetzler-Martin points do not match its nidus")
            # its shunt fills the sinuses on to the jugular veins early (the flow graph joined where the sinuses meet)
            early = {p.split("__", 1)[1] for p in l["parts"] if "__" in p}
            for need in ("transverse_sinus", "sigmoid_sinus", "internal_jugular_vein"):
                if need not in early:
                    fails.append(f"{l['id']}: its {need.replace('_', ' ')} does not fill early")
            got = l["nidus"]["measuredMm"]        # the drawn network's greatest diameter, as graded
            if abs(got - l["nidusMm"]) > 0.05 * l["nidusMm"] or (1 if got < 30 else 2 if got <= 60 else 3) != sm["size"]:
                fails.append(f"{l['id']}: its drawn nidus measures {got} mm, not {l['nidusMm']} mm")
        if l["kind"] == "davf":
            for need in ("transverse_sinus", "sigmoid_sinus", "internal_jugular_vein", "inferior_anastomotic_vein_of_labbe"):
                if f"va_davf__{need}" not in l["parts"]:
                    fails.append(f"davf: its {need.replace('_', ' ')} does not fill early")
    fails += ccf_drainage_fails(les)
    fails += flow_fails()
    p.write_text(json.dumps(m, indent=1, ensure_ascii=False))
    print("vascular:", len(m["structures"]), "structures,", len(les), "lesions;", "OK" if not fails else fails)
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(finalize() if sys.argv[1:2] == ["finalize"] else main())
