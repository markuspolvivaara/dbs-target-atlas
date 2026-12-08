"""Vascular section: the veins' stated directions of flow, for the angiogram's normal venous phase (vascular_build.py)
and a lesion's early filling (vascular_lesions.py).

The flow table (FLOW) gives each vein and sinus of this CT's venous graph a kind and the vessels it drains into:
  - the way out: the internal jugular vein; contrast leaves the model at its lower end;
  - directed: inside the vessel the flow runs towards its outlets (its vertices touching a vessel it drains into); a
    step inside it may not lead away from them (by more than DIRECTION_TOL_MM, sideways across the lumen); out of it
    only into the vessels it drains into;
  - hub: free inside (the cavernous sinus, the confluence); out only into the vessels it drains into;
  - connector: free inside, and either way with the vessels it names (the intercavernous sinuses, the basilar plexus).
A vessel is a side's own (the left and right transverse sinus are two vessels), except the midline ones (MIDLINE), whose
two halves are one vessel. Two vessels that touch but neither names the other are not joined (APART, each with the
vessel through which they meet); finalize fails on any other touch the table does not cover.

The normal venous phase follows the vertex's distance to the way out along this directed graph (vascular_build.timing),
and no vertex fills before one that flows into it (in_order). A lesion's early filling runs from its seeds with the
flow, inside its own vein list, and against the flow only in the vessels the lesion names, each up to a reach measured
inside that vessel from where the early flow first enters it (Flow.early).

Sources for the table: confirmed by the project's owner, a neurosurgeon, on 8 December 2026 (as drafted; the superior
petrosal sinus runs from the cavernous sinus to the transverse-sigmoid junction). Published statements are quoted
beside the rows they bear on, from open full texts on PubMed Central:
  Chandra 2017: Chandra A, Li WA, Stone CR, Geng X, Ding Y. The cerebral circulation and cerebrovascular disease I:
    Anatomy. Brain Circ 2017;3(2):45-56 (PMC6126264).
  Kamaşak Arpaçay 2026: Kamaşak Arpaçay B, Aycan K. Morphological variations of the dural venous sinuses: a cadaveric
    study. Front Surg 2026;13:1800026 (PMC13219247).
  Tomasi 2021: Tomasi SO, Umana GE, Scalia G, et al. The Superficial Anastomosing Veins of the Human Brain Cortex: A
    Microneurosurgical Anatomical Study. Front Surg 2021;8:817002 (PMC8784509).
  Delgado 2026: Delgado AF, Fällmar D, Martin H, Mazya MV, Arnberg F, Kits A. Intracranial venous thrombosis imaging by
    anatomical location: an educational review with mimics and diagnostic pitfalls. Insights Imaging 2026;17(1):230
    (PMC13588991).
  Isolan 2022: Isolan GR, Buffon V, Maldonado I, Monteiro JM, Yağmurlu K, Ribas CAPM, Roesler R, Malafaia O. Avoiding
    vascular complications in insular glioma surgery - A microsurgical anatomy study and critical reflections regarding
    intraoperative findings. Front Surg 2022;9:906466 (PMC9388914).
  Tanoue 2020: Tanoue S, Hirohata M, Takeuchi Y, Orito K, Kajiwara S, Abe T. Venous Anatomy of the Cavernous Sinus and
    Relevant Veins. J Neuroendovasc Ther 2020;14(12):547-557 (PMC10370663).
Each paper's details were checked against Europe PMC's record and every quote against its full text, word for word, by
script on 8 December 2026 (.claude/fable-jobs-2026-12-07/fistula/sources/ and small/sources/ on the desktop). (Tan A,
Roberts D. Cerebral circulation 1: anatomy. BJA Educ 2021;21(10):390-395, PMC8446242, was looked at through a
summarising tool only; its full text could not be fetched for checking, so nothing here is quoted from it.)
"""
from __future__ import annotations

import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

IJV, SIG, TRS, CONF = "Internal jugular vein", "Sigmoid sinus", "Transverse sinus", "Confluence of sinuses"
SSS, STR, GAL, ICV = "Superior sagittal sinus", "Straight sinus", "Great cerebral vein (of Galen)", "Internal cerebral veins"
BAS, DMCV, INS = "Basal vein (of Rosenthal)", "Deep middle cerebral vein", "Insular veins"
TROL, LAB, SMCV = "Superior anastomotic vein (of Trolard)", "Inferior anastomotic vein (of Labbé)", "Superficial middle cerebral vein"
SPH, SOV, IOV, CS = "Sphenoparietal sinus", "Superior ophthalmic vein", "Inferior ophthalmic vein", "Cavernous sinus"
AIC, PIC, BVP = "Anterior intercavernous sinus", "Posterior intercavernous sinus", "Basilar venous plexus"
IPS, SPS = "Inferior petrosal sinus", "Superior petrosal sinus"

OUT, DIRECTED, HUB, CONNECTOR = "out", "directed", "hub", "connector"
FLOW: dict[str, tuple[str, tuple[str, ...]]] = {   # vessel: (kind, the vessels it drains into, or a connector's partners)
    # the way out (Chandra 2017, PMC6126264: the sigmoid sinus "serves to channel cerebral venous blood to the internal
    # jugular vein")
    IJV: (OUT, ()),
    # Chandra 2017: "The sigmoid sinus is a continuation of the transverse sinuses"
    SIG: (DIRECTED, (IJV,)),
    TRS: (DIRECTED, (SIG,)),
    # Chandra 2017: "a pooling point for venous blood"; it drains to both transverse sinuses (owner, 8 Dec 2026)
    CONF: (HUB, (TRS,)),
    # Kamaşak Arpaçay 2026, of the confluence: "connecting point of the superior sagittal sinus (SSS), straight sinus
    # (StS), and occipital sinus (OS)"
    SSS: (DIRECTED, (CONF,)),
    # Chandra 2017 (its "CS" is the confluence of sinuses): "running between the falx cerebri and tentorium cerebelli to
    # join the CS"
    STR: (DIRECTED, (CONF,)),
    # Chandra 2017, of the great cerebral vein: "curves posteriorly to drain into the straight sinus"
    GAL: (DIRECTED, (STR,)),
    # Chandra 2017: the deep veins drain "converging at midline as the great cerebral vein of Galen"
    ICV: (DIRECTED, (GAL,)),
    # Chandra 2017, of the basal veins: "travel posteriorly around the cerebral peduncle to drain into the great
    # cerebral vein of Galen"
    BAS: (DIRECTED, (GAL,)),
    # Chandra 2017, of the basal veins: "formed by the union of the anterior cerebral veins, deep middle cerebral veins"
    DMCV: (DIRECTED, (BAS,)),
    # Isolan 2022: "The insular veins lead predominantly to the deep middle cerebral vein." (some drain superficially)
    INS: (DIRECTED, (DMCV,)),
    # Tomasi 2021 (a landmark of its measurements; the vein varies): "confluence of the vein of Trolard into the superior
    # sagittal sinus"
    TROL: (DIRECTED, (SSS,)),
    # Delgado 2026, of Labbé's vein: "drains the lateral temporal and parietal cortex into the transverse sinus" (the
    # usual ending; it varies between people)
    LAB: (DIRECTED, (TRS,)),
    # to the sphenoparietal sinus; its far end also opens into Trolard's and Labbé's veins (owner, 8 Dec 2026). Chandra
    # 2017, of the cavernous sinuses: "receive blood from the superior and inferior ophthalmic veins, superficial middle
    # cerebral veins" (and the ophthalmic veins' rows below)
    SMCV: (DIRECTED, (SPH, TROL, LAB)),
    # Chandra 2017, the same list goes on: "sphenoparietal sinuses, and inferior cerebral veins"
    SPH: (DIRECTED, (CS,)),
    SOV: (DIRECTED, (CS,)),
    IOV: (DIRECTED, (CS,)),
    # Chandra 2017: "Two sets of petrosal sinuses then drain the cavernous sinuses"; the basilar plexus: Tanoue 2020 (its
    # "CS" is the cavernous sinus): "interconnects the bilateral inferior petrosal sinus, the CS, and the marginal sinus"
    CS: (HUB, (IPS, SPS, BVP)),
    # Chandra 2017, of the two intercavernous sinuses: "connect the two cavernous sinuses across the midline"
    AIC: (CONNECTOR, (CS,)),
    PIC: (CONNECTOR, (CS,)),
    # Chandra 2017: "The inferior petrosal sinuses are interconnected by the basilar venous plexus"; its touch with the
    # cavernous sinus: Tanoue 2020, as quoted at the cavernous sinus's row (it names no direction: a connector)
    BVP: (CONNECTOR, (IPS, CS)),
    # Chandra 2017: "the inferior petrosal sinuses exit inferiorly"; to the jugular bulb (owner, 8 Dec 2026)
    IPS: (DIRECTED, (IJV,)),
    # Chandra 2017: "the superior petrosal sinuses exit posteriorly"; to the transverse-sigmoid junction (owner, 8 Dec 2026)
    SPS: (DIRECTED, (SIG,)),
}
MIDLINE = {SSS, STR, CONF, GAL, ICV, AIC, PIC, BVP}     # one vessel across both halves; every other vessel is a side's own
ORDER_FREE = {(SMCV, TROL), (SMCV, LAB)}                # these links set no order in the normal filling (either way)
APART = [   # vessels that touch in this CT's drawing but are not joined: each pair meets through the vessel named
    (IPS, SPS, "the cavernous sinus, which both drain (they leave it side by side)"),
    (BAS, ICV, "the vein of Galen, into which both drain"),
    (BVP, SPS, "the cavernous sinus (the plexus joins it and the inferior petrosal sinus)"),
    (AIC, PIC, "the cavernous sinuses, which both join"),
    (LAB, TROL, "the superficial middle cerebral vein, whose far end opens into both"),
    (TRS, TRS, "the confluence, which drains into both transverse sinuses"),
    (IOV, SOV, "the cavernous sinus, into which both drain"),
    (LAB, SPS, "the transverse-sigmoid junction, where both end"),
    (IPS, SIG, "the jugular bulb, into which both drain"),
    (LAB, SIG, "the transverse sinus, into which Labbé's vein drains near the sigmoid"),
    (SSS, TRS, "the confluence"),
    (PIC, SPH, "the cavernous sinus"),
    (INS, SMCV, "the Sylvian fissure, where they lie side by side; the insular veins drain deep"),
    (SOV, SPH, "the cavernous sinus, into which both drain"),
    (BVP, PIC, "the cavernous sinus"),
]
DIRECTION_TOL_MM = 2.0    # a step inside a directed vessel may lead this far (by its distance to its outlets, in bands this
                          # wide) away from its outlets: sideways across the lumen and over the mesh's uneven vertices
NO_WAY_OUT = {   # vertices allowed without a way out along the directed graph (they take the nearest vertex's distance)
    (BVP, "R"): (8, "a scrap of the drawn plexus that touches no other vessel"),
}


def vessel_keys(name: str, side: str) -> list[str]:
    """The vessel keys a (name, side or "both") stands for: a midline vessel is one key; any other is one per side."""
    if name in MIDLINE:
        return [name]
    return [f"{name}|L", f"{name}|R"] if side == "both" else [f"{name}|{side}"]


def _name(key: str) -> str:
    return key.split("|")[0]


class Flow:
    """The venous graph (vascular_build.Network, veins) with the flow table's directions: which edges may be taken, the
    distance to the way out, and a lesion's early filling."""

    def __init__(self, V):
        self.V, n = V, len(V.P)
        self.n = n
        part = np.repeat(np.arange(len(V.keys)), np.diff(V.cut))
        self.part = part
        self.vname = np.array([V.keys[k][0] for k in part])
        self.side = np.array([V.keys[k][1] for k in part])
        self.vkey = np.array([nm if nm in MIDLINE else f"{nm}|{s}" for nm, s in zip(self.vname, self.side)])
        unknown = sorted(set(self.vname) - set(FLOW))
        if unknown:
            raise ValueError(f"veins not in the flow table: {unknown}")
        self.keys = sorted(set(self.vkey))
        vid = {k: i for i, k in enumerate(self.keys)}
        self.vv = np.array([vid[k] for k in self.vkey])
        self.kind = np.array([FLOW[_name(k)][0] for k in self.keys])[self.vv]
        C, Cg = V.Gmm.tocoo(), V.G.tocoo()
        assert np.array_equal(C.row, Cg.row) and np.array_equal(C.col, Cg.col)
        r, c, self.w, self.wg = C.row, C.col, C.data, Cg.data
        self.r, self.c = r, c
        same = self.vv[r] == self.vv[c]
        self.inside = sp.csr_matrix((self.w[same], (r[same], c[same])), shape=(n, n))
        # each directed vessel's (and the way out's) inside distance to its outlets
        self.h = np.full(n, np.inf)
        self.outlets = {}
        for k in self.keys:
            kind, into = FLOW[_name(k)]
            vs = np.nonzero(self.vkey == k)[0]
            if kind == OUT:
                ov = np.array([vs[np.argmin(V.P[vs, 2])]])        # its lowest vertex: the model's lower edge
            elif kind == DIRECTED:
                ov = np.unique(r[(self.vkey[r] == k) & np.isin(self.vname[c], into)])
            else:
                continue
            self.outlets[k] = ov
            if len(ov):
                self.h[vs] = dijkstra(self.inside, indices=ov, min_only=True)[vs]
        band = np.floor(self.h / DIRECTION_TOL_MM)
        directed = np.isin(self.kind, [OUT, DIRECTED])
        known = np.isfinite(band[r]) & np.isfinite(band[c])
        ok_inside = same & (~directed[r] | ~known | (band[c] <= band[r]))
        A, B = self.vname[r], self.vname[c]
        ok_link = np.zeros(len(r), bool)
        covered = np.zeros(len(r), bool)
        for name, (kind, into) in FLOW.items():
            for t in into:
                m = (A == name) & (B == t)
                ok_link |= m
                covered |= m | ((A == t) & (B == name))
                if kind == CONNECTOR:
                    ok_link |= (A == t) & (B == name)
        apart = np.zeros(len(r), bool)
        for a, b, _ in APART:
            apart |= ((A == a) & (B == b)) | ((A == b) & (B == a))
        self.stray = ~same & ~covered & ~apart
        self.ok = ok_inside | (~same & ok_link)
        self.F = sp.csr_matrix((self.w[self.ok], (r[self.ok], c[self.ok])), shape=(n, n))
        self.Fg = sp.csr_matrix((self.wg[self.ok], (r[self.ok], c[self.ok])), shape=(n, n))
        # per directed vessel: the links into it from the vessels it drains into (taken only against the flow)
        self.back = {}
        for k in self.keys:
            kind, into = FLOW[_name(k)]
            m = (self.vkey[c] == k) & np.isin(A, into) & (kind == DIRECTED)
            self.back[k] = (r[m], c[m], self.w[m])

    def way_out(self) -> tuple[np.ndarray, np.ndarray]:
        """Each vertex's distance to the way out along the directed graph (small veins at their cost, as the network's
        G); a vertex with none takes its nearest reached vertex's distance plus the gap. Returns (distance, none)."""
        outs = np.concatenate([self.outlets[k] for k in self.keys if FLOW[_name(k)][0] == OUT])
        d = dijkstra(self.Fg.T.tocsr(), directed=True, indices=outs, min_only=True)
        none = ~np.isfinite(d)
        if none.any():
            g, j = cKDTree(self.V.P[~none]).query(self.V.P[none])
            d[none] = d[~none][j] + g
        return d, none

    def in_order(self, t: np.ndarray) -> np.ndarray:
        """t raised where needed so that no vertex fills before one that flows into it: across a link out of a vessel
        (not a connector's, nor ORDER_FREE), and down a directed vessel towards its outlets."""
        r, c = self.r[self.ok], self.c[self.ok]
        same = self.vv[r] == self.vv[c]
        free = (self.kind[r] == CONNECTOR) | (self.kind[c] == CONNECTOR)
        for a, b in ORDER_FREE:
            free |= (self.vname[r] == a) & (self.vname[c] == b)
        down = same & np.isin(self.kind[r], [OUT, DIRECTED]) & np.isfinite(self.h[r]) & (self.h[c] < self.h[r])
        step = (~same & ~free) | down
        r, c = r[step], c[step]
        t = t.copy()
        while True:
            t2 = t.copy()
            np.maximum.at(t2, c, t[r])
            if np.array_equal(t2, t):
                return t
            t = t2

    def early(self, i: int, reversed_: dict[str, float], allowed: np.ndarray | None = None) -> np.ndarray:
        """Distance (mm) the early flow runs from vertex i: with the flow (inside `allowed`, the lesion's own veins, if
        given), and against it in the vessels of `reversed_` ({vessel key: reach in mm}). A reversed vessel is entered from
        a vessel it drains into, or where the flow with it first reached it; from there the flow may run either way inside
        it up to the reach, and what it reaches carries on with the flow."""
        n = self.n
        F = self.F
        if allowed is not None:
            D = sp.diags(allowed.astype(float))
            F = (D @ self.F @ D).tocsr()
            F.eliminate_zeros()
        Fc = F.tocoo()
        Ic = self.inside.tocoo()
        if allowed is not None:
            keep = allowed[Ic.row] & allowed[Ic.col]
            Ic = sp.coo_matrix((Ic.data[keep], (Ic.row[keep], Ic.col[keep])), shape=(n, n))

        def from_sources(rows, cols, data, src, off):
            """Shortest distances over the edges (rows, cols, data) from the sources, each starting at its offset."""
            G = sp.csr_matrix((np.r_[data, off + 1e-6], (np.r_[rows, np.full(len(src), n)], np.r_[cols, src])), shape=(n + 1, n + 1))
            dist, pred = dijkstra(G, directed=True, indices=n, return_predecessors=True)
            return dist[:n] - 1e-6, pred[:n]

        def entry_of(pred):
            """Each vertex's source (the start of its shortest path), by pointer doubling."""
            par = np.where((pred >= 0) & (pred < n), pred, np.arange(n))
            while True:
                nxt = par[par]
                if np.array_equal(nxt, par):
                    return par
                par = nxt

        d = dijkstra(F, directed=True, indices=i)
        against = np.zeros(n, bool)      # reached only by running against the flow: never a new entry (the reach counts once)
        first = {}                       # each reversed vessel's entries with the flow, fixed when the flow first reaches it
        while True:
            before = d.copy()
            for k, reach in reversed_.items():
                vs = np.nonzero(self.vkey == k)[0]
                u, v, w = self.back[k]
                if allowed is not None:
                    ok = allowed[u] & allowed[v]
                    u, v, w = u[ok], v[ok], w[ok]
                m = np.isfinite(d[u])
                ent, off = list(v[m]), list(d[u[m]] + w[m])
                if k not in first:
                    f = vs[np.isfinite(d[vs]) & ~against[vs]]
                    if len(f):
                        first[k] = (f, d[f].copy())
                if k in first:
                    ent += list(first[k][0])
                    off += list(first[k][1])
                if not ent:
                    continue
                ent, off = np.array(ent), np.array(off)
                inner = np.isin(Ic.row, vs)
                rows, cols, data = Ic.row[inner], Ic.col[inner], Ic.data[inner]
                at_entry = np.full(n, np.inf)
                np.minimum.at(at_entry, ent, off)
                total, pred = from_sources(rows, cols, data, ent, off)
                went = total - at_entry[entry_of(pred)]                   # how far inside the vessel the earliest path ran
                least, pred0 = from_sources(rows, cols, data, ent, np.zeros(len(ent)))
                within = np.isfinite(least) & (least <= reach + 1e-9)     # some entry reaches it within the reach
                # (where the earliest path runs too far inside, the time of the path that stays within the reach)
                total = np.where(within & ~(went <= reach + 1e-9), at_entry[entry_of(pred0)] + least, total)
                better = within & (total < d - 1e-9)
                against |= better
                d = np.where(better, total, d)
            # on with the flow from everything reached (marking what came from a run against the flow)
            src = np.nonzero(np.isfinite(d))[0]
            d_all = np.minimum(d, from_sources(Fc.row, Fc.col, Fc.data, src, d[src])[0])
            clean = np.nonzero(np.isfinite(d) & ~against)[0]
            d_clean = from_sources(Fc.row, Fc.col, Fc.data, clean, d[clean])[0]
            against = d_all < np.minimum(d_clean, np.where(against, np.inf, d)) - 1e-9
            d = d_all
            if np.array_equal(np.isfinite(before), np.isfinite(d)) and np.allclose(before[np.isfinite(d)], d[np.isfinite(d)]):
                return d

    def stray_links(self) -> list[str]:
        """Touches between vessels that neither the flow table nor APART covers."""
        out = {}
        for a, b in zip(self.r[self.stray], self.c[self.stray]):
            key = tuple(sorted((self.vkey[a], self.vkey[b])))
            out[key] = out.get(key, 0) + 1
        return [f"{a} - {b} ({n} links)" for (a, b), n in sorted(out.items())]

    def pieces_without_outlet(self) -> list[str]:
        """Pieces of a directed vessel that reach none of its outlets inside it."""
        out = []
        for k in self.keys:
            if FLOW[_name(k)][0] not in (OUT, DIRECTED):
                continue
            vs = np.nonzero(self.vkey == k)[0]
            nc, lab = connected_components(self.inside[vs][:, vs], directed=False)
            for p in range(nc):
                if not np.isfinite(self.h[vs[lab == p]]).any():
                    out.append(f"{k}: {int((lab == p).sum())} vertices")
        return out
