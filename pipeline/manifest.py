"""Write manifest.json (per-structure metadata) and ATTRIBUTION.md.

manifest.json is written to src/data/generated/ (bundled by the app) and
copied to public/assets/ for anyone consuming the assets directly.
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import brainstem_positions as BP  # noqa: E402
import config as C  # noqa: E402

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
BUILD = ROOT / "data" / "build"
PUBLIC = REPO / "public" / "assets"
GEN = REPO / "src" / "data" / "generated"

HCP_ACK = "Data were provided [in part] by the Human Connectome Project, WU-Minn Consortium (Principal Investigators: David Van Essen and Kamil Ugurbil; 1U54MH091657) funded by the 16 NIH Institutes and Centers that support the NIH Blueprint for Neuroscience Research; and by the McDonnell Center for Systems Neuroscience at Washington University."

CITES = json.loads((ROOT / "sources" / "citations.json").read_text())
PALETTE = json.loads((REPO / "src" / "data" / "palette.json").read_text())


def dataset_block(key: str) -> dict:
    d = C.DATASETS[key]
    return {
        "source": d["name"],
        "licence": d["licence"],
        "citation": [CITES[c]["citation"] for c in d["cite"]],
        "citationUrls": [CITES[c]["url"] for c in d["cite"]],
        "refIds": d.get("refIds", []),
    }


def colour(token: str) -> dict:
    return {"token": token, "light": PALETTE["light"][token], "dark": PALETTE["dark"][token]}


def size(rel: str) -> int:
    p = REPO / "public" / rel
    return p.stat().st_size if p.exists() else 0


def main() -> int:
    rep = json.loads((BUILD / "report.json").read_text())
    items = []
    for v in C.NUCLEI + C.SWEETSPOTS:
        f = f"assets/meshes/{v.id}.glb"
        items.append({
            "id": v.id, "name": v.name, "aliases": v.aliases, "type": v.type, "file": f, "bytes": size(f),
            "colour": colour(v.colour), "dataset": v.dataset, **dataset_block(v.dataset),
            "derivation": v.derivation or (
                f"Isosurface at {v.threshold} of the source label volume." if v.type == "nucleus" else
                f"Isosurface at {int(C.SWEETSPOT_FRACTION * 100)}% of the positive maximum of the published map: "
                f"{rep[v.id]['L']['regionsShown']} (L) / {rep[v.id]['R']['regionsShown']} (R) separate regions shown; "
                f"the largest holds {rep[v.id]['L']['dominantFraction']:.0%} (L) / {rep[v.id]['R']['dominantFraction']:.0%} (R) of the supra-threshold map."),
            "centroid": {s: rep[v.id][s]["sourceCentroid"] for s in ("L", "R")},
            "surfaceCentroid": {s: rep[v.id][s]["surfaceCentroid"] for s in ("L", "R")},
            **({"category": v.category} if v.category else {}),
        })
    f = "assets/meshes/cortex.glb"
    items.append({
        "id": "cortex", "name": "Cerebral cortex (pial surface)", "aliases": [], "type": "cortex", "file": f,
        "bytes": size(f), "colour": colour("cortex"), "dataset": "cortex", **dataset_block("cortex"),
        "derivation": f"Lead-DBS CortexHiRes surface decimated to {C.CORTEX_FACES} faces per hemisphere.",
        "centroid": None,
    })
    for p in C.CORTEX_PARCELS:
        f = f"assets/meshes/{p.id}.glb"
        items.append({
            "id": p.id, "name": p.name, "aliases": p.aliases, "type": "cortex", "file": f, "bytes": size(f),
            "colour": colour(p.colour), "dataset": p.dataset, **dataset_block(p.dataset),
            "derivation": p.derivation or (
                f"Surface vertices within {C.HMAT_MAX_DIST_MM:g} mm of the HMAT label (Mayka 2006) on the template surface."),
            "centroid": {s: rep[p.id][s]["meshCentroid"] for s in ("L", "R")},
            "surfaceCentroid": {s: rep[p.id][s]["surfaceCentroid"] for s in ("L", "R")},
        })
    for t in C.TRACTS:
        f = f"assets/tracts/{t.id}.glb"
        items.append({
            "id": t.id, "name": t.name, "aliases": t.aliases, "type": "tract", "role": t.role, "file": f,
            "bytes": size(f), "colour": colour(t.colour), "dataset": t.dataset, **dataset_block(t.dataset),
            "derivation": (t.derivation + " " if t.derivation else "") +
                          f"Up to {t.budget} streamlines per hemisphere (fixed seed), resampled to {C.STREAMLINE_STEP_MM:g} mm.",
            **({"hcp": t.hcp} if t.hcp else {}),
            "streamlines": {s: rep[t.id][s]["streamlines"] for s in ("L", "R")},
            "sourceStreamlines": {s: rep[t.id][s]["sourceStreamlines"] for s in ("L", "R")},
            "centroid": {s: rep[t.id][s]["centroid"] for s in ("L", "R")},
        })
    t1 = rep["_t1"]
    manifest = {
        "space": "MNI ICBM 2009b nonlinear asymmetric (RAS, mm)",
        "generatedBy": "pipeline/build.py + pipeline/compress.mjs + pipeline/manifest.py",
        "structures": items,
        "volumes": {k: v for k, v in t1.items() if isinstance(v, dict) and "file" in v},
        "hcpAcknowledgement": HCP_ACK,
        "volumeSource": {"source": t1["source"], "scaling": t1["scaling"], **dataset_block("icbm2009b")},
        "datasets": {k: {**{kk: vv for kk, vv in d.items() if kk not in ("cite",)},
                         "citation": [CITES[c]["citation"] for c in d["cite"]],
                         "citationUrls": [CITES[c]["url"] for c in d["cite"]]}
                     for k, d in C.DATASETS.items()},
    }
    GEN.mkdir(parents=True, exist_ok=True)
    (GEN / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    shutil.copy(GEN / "manifest.json", PUBLIC / "manifest.json")
    wm = write_wm_manifest(rep)
    write_attribution(manifest, wm)
    print(f"manifest: {len(items)} structures; white-matter section: {len(wm['structures'])} tracts")
    return 0


def wm_shell_item(t: C.WmShell, r: dict) -> dict:
    """A tract drawn as a shell (pipeline/wm_shell.py): a mesh of the tracts layer, with what was measured on it."""
    f = f"assets/wm/{t.id}.glb"
    per = lambda k: {s: r[s][k] for s in ("L", "R")}  # noqa: E731
    pct = f"{100 * t.level:g} %"
    return {
        "id": t.id, "name": t.name, "aliases": [t.abbr], "type": "soft", "layer": "tracts", "file": f,
        "bytes": size(f), "colour": colour(t.colour), "dataset": "pandora", **dataset_block("pandora"),
        "derivation": f"A shell, not streamlines: the surface round the voxels of the atlas's map of this bundle where it passed in at "
                      f"least {pct} of the people in whom the method found it ({r['L']['subjects']:,} left, {r['R']['subjects']:,} right). "
                      f"The map is smoothed by {t.smooth_mm:g} mm so the surface is not stepped at its 1 mm voxels, and the surface is "
                      "taken at the smoothed map's level that keeps the volume. "
                      f"The map is cut {t.medial_cut_mm:g} mm from the midline, at the medial edge of the brainstem section's medial "
                      f"geniculate body; at this level it ends there by itself ({r['L']['medialEndMm']:g} mm left, {r['R']['medialEndMm']:g} mm right).",
        "category": t.group, "tier": t.tier,
        "shell": {"level": t.level, "subjects": per("subjects"), "volumeMl": per("volumeMl"), "thickestMm": per("thickestMm"),
                  "medialEndMm": per("medialEndMm"), "mgbNearestMm": per("mgbNearestMm"), "heschlNearestMm": per("heschlNearestMm"),
                  "hcp1065EndsMm": per("hcp1065EndsMm")},
        "centroid": {s: r[s]["centroid"] for s in ("L", "R")},
    }


# the tracts moved in the brainstem (build.py moved_wm, brainstem_positions.py): what the card says of it, from which atlases
WM_MOVED_NOTE = {
    "wm_ml": (" Moved in the brainstem (pipeline/brainstem_positions.py): the atlas's course down to z = {top:g} mm, then led, by z = "
              "{target:g} mm in full, to where NextBrain and Rushmore 2020 have the lemniscus, each streamline keeping its place in the bundle, "
              "with a point every 1 mm (every 0.5 mm below z = -46 mm). "
              "The atlas's streamlines end near z = -50 mm or higher ({short} above z = {near:g} mm, the highest at {highest}). Below its "
              "own end each one's course is drawn, not tracked, down to z = {hi:g} to {lo:g} mm.",
              ["casamitjana2025", "iglesias2023nextbrain", "rushmore2020"]),
    "wm_cst": (" Its last centimetre is drawn together into the pyramid of the brainstem section's model (pipeline/brainstem_positions.py): "
               "from z = {top:g} mm, in full by z = {target:g} mm, each point keeping its height. Above that it is the atlas's.", []),
}
WM_MOVED_NOTE["wm_cbt"] = WM_MOVED_NOTE["wm_cst"]


def wm_moved(tid: str, r: dict) -> tuple[str, dict]:
    """What a tract moved in the brainstem adds to its derivation and its manifest entry (nothing for the others)."""
    if tid not in BP.WM_MOVED:
        return "", {}
    text, cites = WM_MOVED_NOTE[tid]
    top, target = (BP.MOTOR_TOP, BP.MOTOR_TARGET) if BP.WM_MOVED[tid] == "motor" else (BP.Z_TOP, BP.Z_TARGET)
    lo, hi = min(r[s]["lowerEndZMm"][0] for s in "LR"), max(r[s]["lowerEndZMm"][1] for s in "LR")
    own = dataset_block("hcp1065")
    ends = {s: r[s]["lowerEnds"] for s in "LR"}
    short = " and ".join(f"{ends[s]['atlasShort']} of {r[s]['streamlines']} on the {side}" for s, side in (("L", "left"), ("R", "right")))
    highest = " and ".join(f"{ends[s]['atlasZMm'][1]:g}" for s in "LR")
    return text.format(top=top, target=target, lo=lo, hi=hi, short=short, near=BP.ATLAS_END_Z, highest=highest), {
        "citation": own["citation"] + [CITES[c]["citation"] for c in cites], "citationUrls": own["citationUrls"] + [CITES[c]["url"] for c in cites]}


def write_wm_manifest(rep: dict) -> dict:
    """wm-manifest.json: the white-matter section's tracts (HCP-1065's streamlines; the acoustic radiation a shell from
    the Pandora atlas), kept apart from the DBS assets. A shell stands where the withdrawn tract of its id stood."""
    items = []
    shells = {s.id: s for s in C.WM_SHELLS}
    for t in C.WM_TRACTS:
        if t.withdrawn:
            if t.id in shells:
                items.append(wm_shell_item(shells.pop(t.id), rep[t.id]))
            continue
        f = f"assets/wm/{t.id}.glb"
        r = rep[t.id]
        note, extra = wm_moved(t.id, r)
        items.append({
            "id": t.id, "name": t.name, "aliases": [t.abbr], "type": "tract", "role": "tract", "file": f,
            "bytes": size(f), "colour": colour(t.colour), "dataset": "hcp1065", **dataset_block("hcp1065"), **extra,
            "derivation": ("Streamlines of the commissural file cut at x = 0 so each hemisphere can be shown alone. " if "midline" in t.files else "")
                          + f"Up to {C.WM_BUDGET} streamlines per hemisphere (fixed seed, the same number on both sides, so on-screen "
                          f"density says nothing about tract size or asymmetry), resampled to {C.STREAMLINE_STEP_MM:g} mm." + note,
            "hcp": "confirmed", "category": t.group, "tier": t.tier,
            "streamlines": {s: r[s]["streamlines"] for s in ("L", "R")},
            "sourceStreamlines": {s: r[s]["sourceStreamlines"] for s in ("L", "R")},
            "centroid": {s: r[s]["centroid"] for s in ("L", "R")},
        })
    items += [wm_shell_item(s, rep[s.id]) for s in shells.values()]
    d = C.DATASETS["hcp1065"]
    sd = C.DATASETS["pandora"]
    wm = {
        "space": "MNI ICBM 2009a nonlinear asymmetric (RAS, mm), shown on the ICBM 2009b templates",
        "generatedBy": "pipeline/build.py (wm) + pipeline/compress.mjs + pipeline/manifest.py",
        "structures": items,
        "dataset": {"name": d["name"], "licence": d["licence"], "url": d["url"], "note": d["note"],
                    "citation": [CITES[c]["citation"] for c in d["cite"]], "citationUrls": [CITES[c]["url"] for c in d["cite"]]},
        "shellDataset": {"name": sd["name"], "licence": sd["licence"], "url": sd["url"], "note": sd["note"],
                         "citation": [CITES[c]["citation"] for c in sd["cite"]], "citationUrls": [CITES[c]["url"] for c in sd["cite"]]},
        "hcpAcknowledgement": HCP_ACK,
    }
    (GEN / "wm-manifest.json").write_text(json.dumps(wm, indent=1, ensure_ascii=False))
    shutil.copy(GEN / "wm-manifest.json", PUBLIC / "wm-manifest.json")
    return wm


def skull_base_attribution() -> list[str]:
    """ATTRIBUTION.md section for the skull-base section, from sb-manifest.json (built by skullbase_build.py)."""
    p = GEN / "sb-manifest.json"
    if not p.exists():
        return []
    d = json.loads(p.read_text())["dataset"]
    return [
        "## Skull base v1 (Z-Anatomy / BodyParts3D)",
        "",
        "The meshes and lines in `public/assets/skullbase/` and the files `sb-manifest.json`, `sb-landmarks.json`,",
        "`sb-regions.json` and `sb-definitions.json` are derived from Z-Anatomy, itself based on BodyParts3D. They are",
        f"**not** GPL-licensed: {d['licence']}.",
        "",
        "BodyParts3D is offered today by its publisher under CC BY 4.0; this project received it through Z-Anatomy, under",
        "CC BY-SA 2.1 Japan, and gives the attribution Z-Anatomy asks for. Wikipedia's texts are CC BY-SA 4.0 today; the",
        "definitions here (and in every section below that uses Z-Anatomy) are the versions shipped with Z-Anatomy, under",
        "CC BY-SA 3.0.",
        "",
        f"- Source: {d['url']}",
        f"- Note: {d['note']}",
        *[f"- Attribution: {a}" for a in d["attribution"]],
        *[f"- Cite: {c}" for c in d["citation"]],
        "- Changes made: head structures exported from the Z-Anatomy Blender file (pipeline/skullbase_export.py), coordinates",
        "  converted to mm from the hypophysial fossa landmark, midline structures cut at x = 0, bones smoothed by one subdivision",
        "  level, decimated and shaded with baked ambient occlusion, vessels and nerves rebuilt as tubes with Z-Anatomy's modelled",
        "  radius and cropped to the head, files converted to compressed glTF, definitions shortened to their lead section.",
        "",
    ]


def skull_base_ct_attribution() -> list[str]:
    """ATTRIBUTION.md section for the skull base's detailed model, from sbct-manifest.json (skullbase_build.py ct)."""
    p = GEN / "sbct-manifest.json"
    if not p.exists():
        return []
    d = json.loads(p.read_text())["dataset"]
    return [
        "## Skull base v2 (TopBrain 2025 CT angiogram with Z-Anatomy fitted onto it)",
        "",
        "The meshes in `public/assets/skullbase-ct/` and the files `sbct-manifest.json`, `sbct-landmarks.json`,",
        "`sbct-regions.json` and `sbct-definitions.json` are derived from one CT angiogram of the TopBrain 2025 release and",
        f"from Z-Anatomy. They are **not** GPL-licensed: {d['licence']}.",
        "",
        f"- Source: {d['url']}",
        f"- Note: {d['note']}",
        *[f"- Attribution: {a}" for a in d["attribution"]],
        *[f"- Cite: {c}" for c in d["citation"]],
        "- Changes made: the CT's bone surface taken at 400 HU (thin bone down to 170 HU next to it, and the walls of the air sinuses) within TotalSegmentator's",
        "  skull mask, the holes left in the thin orbital roofs closed by rule (a 1 mm plate at the height of the roof around them);",
        "  skull mask, smoothed, decimated and named after the fitted Z-Anatomy bones; TopBrain's vessel labels meshed; the CT",
        "  moved rigidly into the Z-Anatomy frame; Z-Anatomy's nerves, unlabelled vessels, soft tissue and landmarks scaled and",
        "  smoothly deformed onto the CT's skull (pipeline/skullbase_ct.py); files converted to compressed glTF.",
        "",
    ]


def skull_base_v3_attribution() -> list[str]:
    """ATTRIBUTION.md section for the skull base's temporal-bone model, from sbv3-manifest.json (skullbase_v3.py)."""
    p = GEN / "sbv3-manifest.json"
    if not p.exists():
        return []
    d = json.loads(p.read_text())["dataset"]
    return [
        "## Skull base, the default model (\"v3\" in the pipeline: the TopBrain CT with its anatomy made to fit it)",
        "",
        "The meshes in `public/assets/skullbase-v3/` and the files `sbv3-manifest.json`, `sbv3-landmarks.json` and `sbv3-fit.json`",
        "are derived from the OpenEar library of human temporal bones (CC BY 4.0); the page also shows Skull base v2's bone and",
        f"vessel files (TopBrain, see above). They are **not** GPL-licensed: {d['licence']}.",
        "",
        f"- Source: {d['url']}",
        f"- Note: {d['note']}",
        *[f"- Attribution: {a}" for a in d["attribution"]],
        *[f"- Cite: {c}" for c in d["citation"]],
        "- Changes made: specimen ALPHA's segmentations (facial nerve, chorda tympani, cochleovestibular nerve, scala tympani,",
        "  scala vestibuli, ossicles, tympanic membrane, carotid) meshed (smoothed, decimated) and moved into the CT by a",
        "  similarity registration of the specimen's bone onto each temporal bone, the left one mirrored",
        "  (pipeline/skullbase_v3.py); landmarks derived from them; files converted to compressed glTF. The greater petrosal",
        "  nerve is drawn by rule (the project's own, GPL-3.0). The cranial nerves are Z-Anatomy's fitted courses (CC BY-SA)",
        "  rerouted through the CT's own foramina (pipeline/skullbase_v3_base.py); the optic nerves, cervical carotids and jugular",
        "  veins are TotalSegmentator segmentations of the CT; the sigmoid and transverse sinuses are traced through its",
        "  enhanced lumen, as is the petrous carotid; small arteries the CT cannot show are Z-Anatomy's fitted branches anchored to",
        "  the CT's own parent vessels; foramina are located from the routes, the cranial floor's openings and the segmented carotid.",
        "- Surgical views: the pterional, lateral supraorbital, parasagittal and midline suboccipital craniotomies are cut out of",
        "  the CT's bone by rule (pipeline/skullbase_v3_approach.py, the project's own drawing, GPL-3.0). The brain (`br_*.glb`)",
        "  is the Lead-DBS MNI 2009b pial surface (GPL-3.0, as in the cortex section; its FreeSurfer labels research use)",
        "  decimated, deformed to fit this CT, pushed clear of its bone and vessels, split by lobe, with the right hemisphere's",
        "  fissure opened, its frontal lobe lifted and the hemisphere held off the falx as morph targets",
        "  (pipeline/skullbase_brain.py). The cerebellum, brainstem and fourth ventricle (`pf_*.glb`) are Z-Anatomy's (CC BY-SA",
        "  4.0; BodyParts3D CC BY-SA 2.1 Japan) fitted into the CT's posterior fossa, the tonsils' retraction a morph target",
        "  (pipeline/skullbase_pfossa.py); adapted, they stay under CC BY-SA.",
        "",
    ]


def brainstem_attribution() -> list[str]:
    """ATTRIBUTION.md section for the brainstem section, from bs-manifest.json (built by brainstem_build.py)."""
    p = GEN / "bs-manifest.json"
    if not p.exists():
        return []
    ds = json.loads(p.read_text())["datasets"]
    za, aan, hcp = ds["zanatomy"], ds["aan"], ds["hcp842"]
    placed = [ds["nextbrain"], ds["rushmore2020"]]      # what the moved structures' places were read from
    return [
        "## Brainstem section (Z-Anatomy fitted into MNI space; Harvard Ascending Arousal Network atlas 2.0; HCP-YA tractography atlas)",
        "",
        "The meshes in `public/assets/brainstem/` and the files `bs-manifest.json`, `bs-zones.json` and `bs-definitions.json`",
        "are **not** GPL-licensed. The arousal network nuclei (`bs_aan_*.glb`) are derived from the Harvard Ascending Arousal",
        f"Network atlas 2.0 ({aan['licence']}); four tracts (`bs_t_*.glb`) from the HCP-YA tractography atlas ({hcp['licence']});",
        f"everything else from Z-Anatomy, itself based on BodyParts3D ({za['licence']}), except one new shape",
        "(`bs_n_spinal_trigeminal.glb`) and the vestibular nuclei (`bs_n_vestibular.glb`), made from NextBrain's labels and laid",
        "into the Z-Anatomy model, and the lesions of four syndromes (`bs_lesion_*.glb`), drawn by rule for this atlas and cut to",
        "the inside of that model, under its licence. Tracts, nuclei and nerve courses in the brainstem were moved to places read from",
        f"NextBrain ({placed[0]['licence']}) and Rushmore 2020 ({placed[1]['licence']}).",
        "The section also shows the white-matter section's tracts and the DBS section's deep nuclei, under their licences above.",
        "",
        f"- Source: {za['url']}",
        f"- Note: {za['note']}",
        *[f"- Attribution: {a}" for a in za["attribution"]],
        *[f"- Cite: {c}" for c in za["citation"]],
        f"- Source: {aan['url']}",
        f"- Note: {aan['note']}",
        *[f"- Attribution: {a}" for a in aan["attribution"]],
        *[f"- Cite: {c}" for c in aan["citation"]],
        f"- Source: {hcp['url']}",
        f"- Note: {hcp['note']}",
        *[f"- Attribution: {a}" for a in hcp["attribution"]],
        *[f"- Cite: {c}" for c in hcp["citation"]],
        *[line for d in placed for line in (f"- Source: {d['url']}", f"- Note: {d['note']}", *(f"- Attribution: {a}" for a in d["attribution"]),
                                            *(f"- Cite: {c}" for c in d["citation"]))],
        "- Changes made: the brainstem, its surface features, ventricles, cranial nerve nuclei, cranial nerves III-XII and the",
        "  arteries around it exported from the Z-Anatomy Blender file (pipeline/brainstem_export.py) and fitted into MNI space",
        "  onto the ICBM 2009b T2 template (pipeline/brainstem_fit.py); nerves and arteries rebuilt as tubes and kept near the",
        "  brainstem; safe entry zones drawn by rule on the fitted surface; the AAN labels' surfaces taken after resampling to",
        "  0.5 mm; of the HCP-YA atlas, the streamlines of four tracts (the medial longitudinal fasciculus, the central tegmental",
        "  tract, the spinothalamic tract and the lateral lemniscus, both sides), moved by half a voxel, those shorter than 10 mm",
        "  left out, the rest resampled to 1 mm; midline structures cut at x = 0; files converted to compressed glTF;",
        "  definitions shortened to their lead section.",
        "- Changes made to positions (pipeline/brainstem_positions.py, pipeline/sources/brainstem-positions.json): below z = -13 mm",
        "  the four tracts led to where the two anatomical atlases have them; the abducens, salivatory and cochlear nuclei",
        "  moved; the facial, ambiguus, solitary and vestibular nuclei drawn anew; the courses of the cranial nerves V to XI",
        "  inside the brainstem laid anew; the oculomotor nerve drawn anew from its nucleus to the cistern; the model's motor",
        "  and sensory roots of the trigeminal nerve left out; the spinal trigeminal tract and nucleus added. From NextBrain:",
        "  places and shapes read from its labels, its midline put on x = 0. From Rushmore 2020 (changes made): distances",
        "  measured on its plates and turned into tables.",
        "- Added (pipeline/brainstem_lesions.py): the lesions of four brainstem syndromes, drawn by rule (not patients' lesions);",
        "  `bs-lesions.json` says what each takes of the structures the section shows.",
        "",
    ]


def ventricles_attribution() -> list[str]:
    """ATTRIBUTION.md section for the ventricles section, from ve-manifest.json (built by ventricles_build.py)."""
    p = GEN / "ve-manifest.json"
    if not p.exists():
        return []
    d = json.loads(p.read_text())["dataset"]
    return [
        "## Ventricles section (TopBrain 2025 CT angiogram, case 011, with the Z-Anatomy ventricles fitted onto it)",
        "",
        "The ventricle meshes in `public/assets/ventricles/` and `ve-manifest.json`, `ve-landmarks.json` and `ve-trajectories.json`",
        f"are derived from the TopBrain CT and from Z-Anatomy ({d['licence']}): **not** GPL-licensed. Adapted from Z-Anatomy,",
        "the ventricle meshes stay under CC BY-SA 4.0; their fit uses the TopBrain data (non-commercial). The section also shows",
        "Skull base v2's bone and Skull base v3's fitted brain, under their licences above.",
        "",
        f"- Source: {d['url']}",
        f"- Note: {d['note']}",
        *[f"- Attribution: {a}" for a in d["attribution"]],
        *[f"- Cite: {c}" for c in d["citation"]],
        "- Changes made: the lateral and third ventricles segmented from the CT by a threshold in its brain window",
        "  (pipeline/ventricles_build.py); Z-Anatomy's ventricles, aqueduct included (exported by pipeline/ventricles_export.py)",
        "  fitted onto them by a similarity and a smooth deformation, and joined with them into one softened surface drawn",
        "  half a millimetre outside, split by part; the foramina of Monro drawn by rule between the fitted lateral and third",
        "  ventricles, and the aqueduct as a tube of published calibre along the fitted model's course (the project's own",
        "  drawing); the coronal suture, Kocher's points and the external acoustic meatus",
        "  located on the CT; ventriculostomy trajectories computed on it; files converted to compressed glTF.",
        "",
    ]


def vascular_attribution() -> list[str]:
    """ATTRIBUTION.md section for the vascular section, from va-manifest.json (built by vascular_build.py)."""
    p = GEN / "va-manifest.json"
    if not p.exists():
        return []
    d = json.loads(p.read_text())["dataset"]
    return [
        "## Vascular section (TopBrain 2025 CT angiogram, case 011: Skull base v3's vessels, with lesions drawn onto them)",
        "",
        "The vessel meshes in `public/assets/vascular/` and `va-manifest.json` and `va-lesions.json` are Skull base v3's vessels",
        f"({d['licence']}): **not** GPL-licensed where they come from the TopBrain CT and the Z-Anatomy model; their fit uses the",
        "TopBrain data (non-commercial). The lesions (aneurysms, arteriovenous malformations and fistulas) are the project's own",
        "drawings on them. The section also shows Skull base v3's bone and fitted brain, under their licences above.",
        "",
        f"- Source: {d['url']}",
        f"- Note: {d['note']}",
        *[f"- Attribution: {a}" for a in d["attribution"]],
        *[f"- Cite: {c}" for c in d["citation"]],
        "- Changes made: Skull base v3's arteries and veins with a schematic angiogram's timing added per vertex",
        "  (pipeline/vascular_build.py); aneurysms, arteriovenous malformations, a dural fistula and carotid-cavernous fistulas",
        "  drawn by rule onto them (pipeline/vascular_lesions.py), with copies of the veins they fill early or dilate; files",
        "  converted to compressed glTF.",
        "",
    ]


def cortex_attribution() -> list[str]:
    """ATTRIBUTION.md section for the cortex section, from ctx-manifest.json (built by cortex_build.py)."""
    p = GEN / "ctx-manifest.json"
    if not p.exists():
        return []
    d = json.loads(p.read_text())["dataset"]
    return [
        "## Cortex section (Destrieux parcellation on the Lead-DBS template surface)",
        "",
        "The meshes in `public/assets/cortex/` and `ctx-manifest.json` / `ctx-labels.json` are derived from the Lead-DBS",
        "MNI 2009b template surface and the FreeSurfer annotations (Destrieux aparc.a2009s, Desikan-Killiany aparc)",
        f"shipped with it. Licence: {d['licence']}.",
        "",
        f"- Source: {d['url']}",
        f"- Note: {d['note']}",
        *[f"- Cite: {c}" for c in d["citation"]],
        "- Lobe grouping: Klein A, Tourville J. Front Neurosci. 2012;6:171 (CC BY 3.0). doi:10.3389/fnins.2012.00171.",
        "- Names, views and mean areas: Table 1 of Destrieux et al. 2010.",
        "- Definitions: Wikipedia - CC-BY-SA 3.0, as shipped with Z-Anatomy (each links its source page).",
        "- Changes made: surfaces decimated and split by label, an inflated surface and sulcal-depth shading computed,",
        "  files converted to compressed glTF; definitions shortened to their lead section.",
        *wm_ends_attribution(),
        "",
    ]


def wm_ends_attribution() -> list[str]:
    """The patches of cortex where the white-matter tracts end (pipeline/wm_ends.py): lines of the cortex section."""
    p = GEN / "wm-ends.json"
    if not p.exists():
        return []
    d = json.loads(p.read_text())
    n = sum(1 for t in d["tracts"].values() if t["patch"])
    return [
        f"- Tract ends: the {n} patches in `public/assets/wm-ends/` and `wm-ends.json` (pipeline/wm_ends.py). Licence:",
        f"  {d['patches']['licence']}.",
        f"  {d['patches']['derivation']}",
    ]


def spine_attribution() -> list[str]:
    """ATTRIBUTION.md section for the spine section, from spine-manifest.json (built by spine_build.py)."""
    p = GEN / "spine-manifest.json"
    if not p.exists():
        return []
    d = json.loads(p.read_text())["dataset"]
    return [
        "## Spine section (VerSe CT with TotalSegmentator segmentations)",
        "",
        "The meshes in `public/assets/spine/` and the files `spine-manifest.json` and `spine-levels.json` are derived from",
        f"one CT of the VerSe 2020 dataset. They are **not** GPL-licensed: {d['licence']}.",
        "",
        f"- Source: {d['url']}",
        f"- Note: {d['note']}",
        *[f"- Cite: {c}" for c in d["citation"]],
        "- Changes made: bone surfaces from the CT within reach of the VerSe masks, TotalSegmentator segmentations of the",
        "  same CT, meshes smoothed, decimated and split at the midline, schematic roots and psoas zones drawn by rule,",
        "  coordinates moved to the centre of the L5 vertebral body, files converted to compressed glTF.",
        "- The virtual screw's files (`public/assets/spine/screw_*.bin.gz`, `spine-screw.json`: distance fields of the",
        "  bone, points on the structures at risk, pedicle measurements) are derived from the same CT and segmentations",
        "  and carry the same licence.",
        "",
        "`spine-published.json` holds published pedicle values read from the tables of three open-access papers (cited",
        "on the cards and the Sources page): Wang 2023 (J Orthop Surg Res, CC BY 4.0), Moncada-Habib 2025 (Cureus,",
        "CC BY 4.0) and Nkwerem 2024 (J West Afr Coll Surg, CC BY-NC-SA 4.0); numbers only, no text or figures.",
        "",
    ]


def write_attribution(m: dict, wm: dict) -> None:
    lines = [
        "# Attribution and licences",
        "",
        "<!-- Generated by pipeline/manifest.py from pipeline/config.py. Edit those, not this file. -->",
        "",
        "All anatomical geometry in this project is derived from published atlases distributed with",
        "Lead-DBS. Nothing is hand-modelled. Coordinates are MNI ICBM 2009b nonlinear asymmetric (RAS, mm).",
        "",
        "## Licence of the derived assets",
        "",
        "The Lead-DBS `LICENSE.md` states that the standard-space atlases it ships are released under the",
        "GNU GPL v3 at the request of their owners and should not be used for commercial purposes. The",
        "meshes, streamline subsets and coordinates in `public/assets/` are derived from those atlases, so",
        "they are distributed under **GPL-3.0, non-commercial**. The complete corresponding source (the",
        "pipeline in `pipeline/`, which fetches the original files from the official Lead-DBS archive) is",
        "part of this repository.",
        "",
        "The ICBM 2009b T1, T2 and PD template slices carry the McGill/MNI notice:",
        "",
        "> Copyright (C) 1993-2004 Louis Collins, McConnell Brain Imaging Centre, Montreal Neurological",
        "> Institute, McGill University. Permission to use, copy, modify, and distribute this software and its",
        "> documentation for any purpose and without fee is hereby granted, provided that the above copyright",
        "> notice appear in all copies. The authors and McGill University make no representations about the",
        "> suitability of this software for any purpose. It is provided \"as is\" without express or implied warranty.",
        "",
        "## Datasets used",
        "",
    ]
    used = {s["dataset"] for s in m["structures"]} | {"leaddbs", "icbm2009b", "hcp"}
    for k, d in m["datasets"].items():
        if k not in used:
            continue
        lines += [f"### {d['name']}", "", f"- Licence: {d['licence']}", f"- Source: {d['url']}"]
        if d.get("note"):
            lines.append(f"- Note: {d['note']}")
        for c in d["citation"]:
            lines.append(f"- Cite: {c}")
        if d.get("refIds"):
            lines.append(f"- Cite: see in-app reference(s) {', '.join(d['refIds'])}")
        if d.get("todo"):
            lines.append(f"- TODO: {d['todo']}")
        ids = [s["id"] for s in m["structures"] if s["dataset"] == k]
        if ids:
            lines.append(f"- Assets: {', '.join(ids)}")
        lines.append("")
    lines += [
        "## Human Connectome Project data",
        "",
        "Some tracts were generated from Human Connectome Project diffusion data and are therefore also",
        "subject to the WU-Minn HCP Open Access Data Use Terms",
        "(https://www.humanconnectome.org/study/hcp-young-adult/document/wu-minn-hcp-consortium-open-access-data-use-terms):",
        "redistribution only under the same terms, acknowledgement when presenting results, and no attempt to",
        "identify or contact participants.",
        "",
        "- Confirmed HCP-derived: " + ", ".join(s["id"] for s in m["structures"] if s.get("hcp") == "confirmed")
        + " (Hollunder 2024 sweet streamlines: connectome 'HCP 985 (Li 2020)' stated in the files; Meola 2016: HCP-488 data).",
        "- Likely HCP-derived: " + ", ".join(s["id"] for s in m["structures"] if s.get("hcp") == "likely")
        + " (DBS Tractography Atlas family, whose later version is built on the HCP-1065 template; not stated for this version).",
        "",
        "Required acknowledgement:",
        "",
        "> " + HCP_ACK,
        "",
        "HCP methods to cite:",
        "",
        *[f"- {c}" for c in m["datasets"]["hcp"]["citation"]],
        "",
        "## White-matter tracts section (HCP-1065)",
        "",
        "The tracts drawn as streamlines in `public/assets/wm/` and `wm-manifest.json` and the figures measured on the",
        "bundles in `src/data/generated/wm-measured.json` are derived from the HCP-1065 population-averaged",
        "tractography atlas. They are **not** GPL-licensed Lead-DBS material: they carry the atlas licence,",
        f"{wm['dataset']['licence']}.",
        "Share-alike: adapted versions of these files must be released under CC BY-SA 4.0 (or a compatible",
        "licence) with attribution.",
        "",
        f"- Source: {wm['dataset']['url']}",
        f"- Note: {wm['dataset']['note']}",
        *[f"- Cite: {c}" for c in wm["dataset"]["citation"]],
        f"- Assets: {', '.join(s['id'] for s in wm['structures'] if s['dataset'] == 'hcp1065')}",
        "- Changes made: the streamlines' points moved by half a voxel (the files give them from the first voxel's",
        "  centre), streamlines subsampled and resampled, the tracts stored as one file across the midline (the corpus",
        "  callosum, the anterior commissure, the superior and middle cerebellar peduncles) cut at the midline, files",
        "  converted to compressed glTF. In the brainstem three tracts were moved (pipeline/brainstem_positions.py): the medial",
        "  lemniscus, below z = -13 mm, to where two anatomical atlases have it (NextBrain, CC0 1.0; Rushmore 2020, CC BY",
        "  4.0, distances measured on its plates; both cited under the brainstem section) and on down to the lower medulla;",
        "  the last centimetre of the corticospinal and corticobulbar tracts into the pyramid.",
        "- HCP acknowledgement (required, as above):",
        "",
        "> " + HCP_ACK,
        "",
        "### The acoustic radiation: a shell from the Pandora atlas",
        "",
        f"`{', '.join(s['file'].replace('assets/', 'public/assets/') for s in wm['structures'] if s['dataset'] == 'pandora')}` is derived from the",
        f"{wm['shellDataset']['name']}. Licence: {wm['shellDataset']['licence']}: free to share and adapt with attribution.",
        "",
        f"- Source: {wm['shellDataset']['url']}",
        f"- Note: {wm['shellDataset']['note']}",
        *[f"- Cite: {c}" for c in wm["shellDataset"]["citation"]],
        "- Changes made: one bundle's map (the acoustic radiation, left and right) taken from the atlas, smoothed, and the",
        "  surface round the voxels at or above the chosen share drawn as a mesh (pipeline/wm_shell.py); converted to",
        "  compressed glTF.",
        "",
        *skull_base_attribution(),
        *skull_base_ct_attribution(),
        *skull_base_v3_attribution(),
        *brainstem_attribution(),
        *ventricles_attribution(),
        *vascular_attribution(),
        *cortex_attribution(),
        *spine_attribution(),
        "## Home page pictures",
        "",
        "The pictures in `public/assets/home/` are screenshots of the site's own sections, made by the project. Each carries the",
        "licences of the data it shows: those of its section above.",
        "",
        "## Datasets considered and not used",
        "",
        "- **Basal Ganglia Pathway Atlas, original files (Petersen 2019, OSF mhd4z).** The OSF terms limit use to",
        "  academic research by the users under an agreement with CWRU and grant no redistribution, so the raw",
        "  files are not used. Its pathways reach this project only through the Lead-DBS-distributed Dystonia",
        "  Response Tract Atlas (Horn 2022).",
        "- **DBS Tractography Atlas v2.1 (github.com/netstim/DBS-Tractography-Atlas).** The repository has no",
        "  licence file, so redistribution rights are unclear. The Lead-DBS-distributed version (Middlebrooks 2020)",
        "  is used instead.",
        "- **Rajamani 2024 symptom-specific PD tracts.** Not distributed as files (the paper releases the",
        "  DBS Tractography Atlas and source data, not the tract library). The PD symptom views show derived",
        "  subsets of the Hollunder 2024 PD sweet streamlines instead, labelled as such.",
        "- **Hammersmith atlas (Lead-DBS).** Its licence forbids redistribution; not used.",
        "",
        "## Software",
        "",
        "- three.js (MIT), zod (MIT), Vite (MIT), glTF-Transform (MIT), meshoptimizer (MIT).",
        "- Python pipeline: nibabel (MIT), scikit-image (BSD-3), trimesh (MIT), fast-simplification (MIT),",
        "  SciPy (BSD-3), NumPy (BSD-3), h5py (BSD-3), remotezip (MIT).",
        "- Font: Atkinson Hyperlegible (SIL Open Font License 1.1), self-hosted.",
        "",
    ]
    (REPO / "ATTRIBUTION.md").write_text("\n".join(lines))


if __name__ == "__main__":
    sys.exit(main())
