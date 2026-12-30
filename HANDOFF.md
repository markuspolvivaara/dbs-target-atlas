# Handoff: desktop session (CachyOS), 2026-11-03

Read this first when continuing on another computer. Before handing back, overwrite this file with a new handoff, then
commit and push it.

## Ventricles: how far a catheter's length inside runs; two What changed entries (desktop, 2026-12-30)
- **Branch:** `fix/catheter-texts`, on main with pull request 109 (merged 2026-12-30T18:54:18Z, main d0590f8d). The owner approved both wordings, the push and auto-merge (30 Dec).
- **Text:** the ventricles' Sources page and the README say that the length inside runs to the ventricle's far wall, even beyond 65 mm. No figure and no 3D file changed.
- **What changed:** pull request 109's entry (the lower edge) and a second entry for pull request 108 (the catheters measured on the ventricles as drawn: 44 of 48 cards change figures, one path changes side); `[109, '2026-12-30']` in MERGED.
- **Live since today:** pull requests 106 (third nerve), 107 (four syndromes), 108 (new face), 109 (lower edge).
- **Runs (this desktop, final tree):** tsc clean; lint 0 errors (952 warnings); vitest 817 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 316 passed, 1 skipped, 0 failed (13.1 min).
- **Next (design only, pictures to the owner first):** the perioculomotor and supratrigeminal zones and the trochlear nerve, `.claude/brainstem-syndromes/zones-trochlear/`.

## The pterional opening's lower edge at the middle fossa floor (desktop, 2026-12-30)
- **Branch:** `feat/v3-lower-edge`, stacked on `feat/v3-face-forward` (the section below), with main merged in. The owner approved every text, the push and auto-merge (30 Dec); the orbitozygomatic's two small windows with the drilling off may wait for a later job.
- **Rule (version 1, approved by the owner, 29 Dec):** `squama_to_floor()` in `skullbase_v3_approach.py`, called by v3's `pterional()` only, so the pterional, the orbitozygomatic and both clinoidectomies have it. From the temporal burr hole forwards, each line straight in from the side below the opening goes if its bone is a wall (`ST_WALL_MM` or less) and not floor (`keep_floor()`'s test); where the zygomatic arch's root stands out it stops at the root's upper surface. It is part of the drilled piece, not of the flap. It keeps 1.5 mm off the orbit and off the leaf of bone over the hollow behind the brow. No new anatomical limit; its drawing values (closing and opening over 1 mm, the search window) are named in the docstring. v1 is not touched.
- **Result:** the edge from the side, y -4 to 20: left 4.4 to 12.9 mm above the floor -> 0 to 4.2; right 5.8 to 11.3 -> 0.4 to 2.9. Behind the temporal burr hole it stays 9 to 13 mm up: a step is left. Extra bone, counted in voxels: 1.42 ml left, 1.28 right; the drawn pieces grow by 1.57 and 1.42 (smoothed edges). Pterional 13.8 -> 15.2 ml, orbitozygomatic 24.4 -> 25.7; drilled pieces: pterional 1.1 -> 2.5, orbitozygomatic 0.7 -> 1.9, dissection left 0.9 -> 2.4, right 1.1 -> 2.5.
- **Same as the design:** voxel for voxel, except 189 flap and 242 drilled voxels on the left, all from the slit closed on the branch below. Flap, burr holes, canal roofs and clinoids: unchanged.
- **Air cells:** the two near the cut that hold air on the raw CT (left root 218 mm3, right 20 mm3) stay closed, the left one by only 0.6 to 0.7 mm of bone. Four small spaces in the left wall that the cut does open read 18 to 144 HU: marrow or vessels, not air.
- **Rebuilt:** the two approaches, `approaches`, the dissection's clinoidectomy. 28 GLBs changed. Nothing else reads this cut (the brain reads the interhemispheric's, the posterior fossa and the trigeminal views the retrosigmoid's). Both canal roofs came out up to 0.0054 mm different (noise) and were put back.
- **Repaired after the independent check (same day):** the drilled piece had turned lumpy by the pterion, up to 2.0 mm on the right and 1.9 on the left, in step 1 and with the switch off. Cause: `Skull.soft()` puts bone back round pinholes, which it judged against the largest opening alone; the side wall had become the largest, so the ridge's own smoothed edge counted as a pinhole. Now (`in_parts`, set by `pterional()`'s `ridgeInParts`) every part that holds the cut and bone worn beyond it is an opening. Above z 14 the piece now lies within 0.2 mm of the one before the wall. Three GLBs changed (both dissection ridges, the pterional's). Not used for other cuts: tried on all in the dissection, it would also have changed the right flap (57 voxels), the retrosigmoid and the far lateral, and it moved the orbitozygomatic's piece by up to 0.8 mm.
- **Shared viewer code:** see-through pieces are set a hair behind solid ones (`applyLook()`, `polygonOffset`): with the drilling switched off, the bone drawn back was mottled where the two shared a surface. It changes at most about 0.8 % of the pixels (the endonasal view; at most about 0.3 % in 13 other views), by 16 of 255 or less.
- **Texts:** the owner's 1 to 6, word for word; the few others the cut made untrue are in `owner/wording-to-approve.md`, approved on 30 Dec. The approved What changed entry waits in `WHAT-CHANGED.md` for this branch's number and date. Two references added (Brazdzionis 2023, Li 2020).
- **Tests:** `burr-holes.test.ts`: the wall gone with the drilled piece, the arch's root and the bone over the joint standing, a lid over both air cells, the edge within 3 mm of the floor at y 2 to 20, the drilled piece off the orbit, and its surface above the wall within 0.3 mm of the one before (fails on 2712f86e, both sides); those of the wall and the edge fail on the old files on both sides.
- **The ragged nick with the pinhole** on the left opening's lower edge is gone from step 2 on; in step 1 a small smooth dip is left there.
- **Known, not fixed:** close up, fine specks and a hair-thin blue line along the new cut edge (cause not traced); the step behind the temporal burr hole; with the switch off a groove shows round the bone drawn back, and in the orbitozygomatic, seen from the side and below, brain shows through two small windows (above the cut arch root and at the front edge; about 10 mm2 by the checker's measure); the temporal lobe's crumpled folds when the fissure is open (as before).
- **Merge (30 Dec):** the new face as pushed (pull request 108) is merged in. The dissection's manifest is this branch's own with the face branch's two wordings put in ("this model's bone"); a three-way comparison finds no other difference. Pull request 108's approved "What changed" entry is on the changes page (`[108, '2026-12-30']` in MERGED).
- **Runs (this desktop, final tree, 30 Dec):** v3 finalize 1481/1481; tsc clean; lint 0 errors (952 warnings); vitest 817 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 316 passed, 1 skipped, 0 failed (12.1 min).
- **MacBook:** the `skullv3-*` baselines of the pterional and orbitozygomatic views (which ones really change was not checked).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/lower-edge/build/REPORT.md`, `PR-BODY.txt`, `owner/`.

## The face fitted again without the blanked block, further forward and higher; the brow from the generic model (desktop, 2026-12-29 and 30)
- **Branch:** `feat/v3-face-forward`, first on `fix/v3-inside-out-bones` (pull request 104, live); main with the third nerve and the four syndromes (pull requests 106 and 107) is merged in. The owner approved every text, the push and auto-merge (29 and 30 Dec). Pull request 107's approved "What changed" entry is on the changes page (`[107, '2026-12-30']` in MERGED); this branch's own goes in with the next pull request (`WHAT-CHANGED.md` in the job folder).
- **What was wrong:** the scan was defaced before release (a blank block in front of the orbits). The whole-skull fit of the Z-Anatomy model read the bone behind that cut as the face's surface and pushed the face back.
- **Rules (approved by the owner, 29 Dec):** (1) the blanked block counts as outside the scan in every fit of the skull drawn (`open_fit()`, `blanked_block()` in `skullbase_v3_skull.py`); the walls v2 drew round it are dropped. (2) The CT's own bone shows up to the scan's edge where the model covers it on both faces (`covered()`). (3) Beside the block, narrow gaps between the model's bone and the CT's are filled (`join_beside_block()`: temples 0.312 ml, brow 0.080 ml). (4) The brow is the generic model's, brought out to the CT's bone at the cut (`skullbase_v3_brow.py`; `DRAWN_BROW = True` is the one switch). (5) The pterional's holes read the orbit's soft tissue only; the flap also keeps 1.5 mm off the blanked space behind the rim, and so does the drilled ridge; the leaf of bone between is kept whole when the cut's edge is smoothed (`protect` in `pterional()`). (6) The subtemporal's arch root is the last long enough stretch.
- **First run on another computer:** the second whole-skull fit is cached as `skull_open_fit_<hash>.npz` in the build folder (17 min to make in the design's run). Its name does not depend on the block's rule or `EDGE_SKIP_MM`: delete it if either changes. The skull step peaks at 5987 MB, the v3 step at 6146 MB (through the job folder's `v3_lowmem.py`).
- **Burr holes (live site -> now):** left keyhole (-44.7, 27.5, 25.5) -> (-50.1, 29.7, 29.9), moved by rule 7.2 mm, 4.5 mm from the orbit, on the model's bone (a median 3.2 mm outside the CT's own); 7.3 mm from where it was. Right keyhole (50.3, 31.8, 28.3) -> (50.3, 33.0, 29.5), moved 6.1 mm, 1.87 mm from the orbit, on the CT's own bone.
- **Volumes, ml:** pterional 14.1 -> 13.8, orbitozygomatic 23.8 -> 24.4, lateral supraorbital 6.7 -> 7.0, interhemispheric 16.8 -> 17.1, suboccipital 11.1 -> 11.2, retrosigmoid 4.5 -> 4.4, subtemporal 9.9 -> 9.8; dissection left craniotomy 13.3 -> 14.5, right 13.0 -> 12.6.
- **Rebuilt:** skull, nine approaches (one process each), v3, cavernous, endonasal, chiasm, tumours, cisterns, dissection, needle, ventricles `skull` and `refresh`, the vascular section's bone cards. 96 GLBs changed (57 skull base, 39 dissection): bone, and the olfactory groove meningioma with its 3 brain copies. No nerve, vessel or cistern moved. Not rerun: `skullbase_brain.py` and `skullbase_pfossa.py` (the points they read moved by 0.3 and 0.7 mm), the vascular build, v1, the shelved herniation step.
- **A check was changed:** "Nasal bone" joined `MIDLINE_PAIRS` (left half left of the right half, their middle within 5 mm of x = 0). The left nasal bone's centre lies at x +0.45, the right's at +6.05. At the front this skull's midline is not everywhere x = 0: the CT's frontal crest, higher up, inside the forehead, lies at +2.5 to +3.5 (y 40 to 50, z 20 to 38), the nose's middle at 3.25, the palate's at -0.3. The CT's nasal septum behind the blanked block, at the height of the nose, lies at x about 0, so the scan neither proves nor contradicts the nose's place. The owner has decided that the nose stays where it is (30 Dec). All other bones keep the old rule. `TODO(verify)`: the nose's own place; the scan does not show it.
- **A unit test was changed:** the face's own fit is held by its median (1.23 -> 1.15 mm). The share within 4 mm falls (0.885 -> 0.865); the page shows both. New: the fit drawn is the one without the block (finalize); the face keeps the model's own depth; no passage leads from the hollow through the bone left standing round the left opening; every frontal bone's card says whose the brow is; one browser test for the texts.
- **A slit found by the independent check, closed:** in the first build (bf8070a) the left opening broke into the hollow behind the brow beside the keyhole (up to about 2.4 mm wide). Two causes: the smoothing wore the two-voxel leaf through, and the flap reached the hollow's readable rim, which the rule had not counted. As drawn the flap is 0.06 ml smaller and the ridge 0.02; no hole moved. Eight left dissection meshes changed again. The right side's masks are the same, so the skull base module's approaches were not rebuilt. A second independent check found the slit closed in every step, and the pterional and orbitozygomatic identical when run again.
- **Texts:** the owner's eight, word for word, except the orbits: five openings, not three. That, the other small corrections and the questions in `owner/wording-to-approve.md` are answered (30 Dec: yes to every recommendation). The What changed entry waits in `WHAT-CHANGED.md` for this branch's number and date; it goes in with the next pull request.
- **Known, not fixed:** the stepped edge over the right brow; the hollow behind the brow, open towards both orbits through a slot under the brow (left up to 4.0 mm wide, about 66 mm2; right up to 2.75 mm, about 38 mm2; before about 7 and 8): larger than the five gaps in the orbits, left on purpose; those five gaps; a fine line inside the occipital bone; a soft furrow on the right temple; a ragged nick with a pinhole on the left opening's lower edge (the lower-edge job takes that edge away); veins and arteries a little deeper in the new bone (superior ophthalmic veins up to 0.71 mm left and 0.64 right, left anterior ethmoidal artery 1.41 -> 2.02, left vein of Labbe 1.37 -> 1.61; the right anterior ethmoidal artery runs in bone over 56 % of its surface, 30 % before, by the shipped meshes); the orbitozygomatic opens the hollow behind the brow widely (about 3.1 ml of it shows); the lateral supraorbital's burr hole lies 9.6 mm from its piece (10.6 before: an old fault, a job of its own); faces of the cut bones lying double round every cut (old, on the live site too; no flicker seen).
- **The owner's last answers, built 30 Dec:**
  - Catheters (`to_ventricle()` in `ventricles_build.py`): a line is measured where it crosses the closed surface of the drawn ventricles (their five meshes joined, as written before compression), not in steps over the 0.5 mm grid. No least length. The length inside runs to the far wall; it used to stop 65 mm from the outer table. New mode `ventricles_build.py catheters` measures the stored lines again; `skull` gives the same. Against the live site 44 of 48 settings change figures and one changes side (right Park, 10 mm back, perpendicular: now the left ventricle, 60.0 mm). Left Chen perpendicular, which the new face had turned to a 0.2 mm graze of the left ventricle, reaches the right one again (59.1 mm). None changes between reaching and passing. The shipped meshes differ from the cards by at most 0.05 mm; a unit test holds all 48 to 0.3 mm.
  - Whose bone: the cards of the dissection's cut bones and of every removed piece say "this model's bone". Skull base v1 keeps its words.
  - The methods page names the slot under the brow; the orbitozygomatic's own "Not shown" says that the hollow is not a frontal sinus; the line under every v3 page says that the face and brow come from a generic model. That line takes two lines at 1280 px, so the 3D view is 18 px lower there. The longer line pushed the "Save image" panel's Save button out of a 1280 x 800 window when a link's own note stood above it too (a browser test found it): the panel now stands on the window's lower edge where there is no room under its button (`place()` in `src/ui/figure.ts`, all sections).
- **Runs (this desktop, final tree, 30 Dec):** v3 finalize 1481/1481 and ventricles 215/215 (in a copy with this branch's own build data; its manifests and catheter figures equal the committed ones); tsc clean; lint 0 errors (952 warnings); vitest 808 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 316 passed, 1 skipped, 0 failed (12.2 min). A second helper checked the changes of 30 Dec: all 48 catheters measured again on the shipped meshes with its own code (depth and length within 0.06 mm), every text on the built site, no 3D file changed.
- **Open, for the owner:** no text on the site says that a catheter's length inside runs to the ventricle's far wall also beyond 65 mm; a What changed entry for the catheter figures. The new unit test holds side, depth and length, not the miss distance.
- **Build data:** `pipeline/data/build` in the `endo-badge` worktree is still the branch below's, except `ventricles/trajectories.json` and `landmarks.json`; this branch's own is in `.claude/fable-jobs-2026-12-07/reset/face-build/verify2/new`.
- **MacBook:** retake the `skullv3-*` baselines (26 files: all change size, by the longer line above the picture).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/face-build/REPORT.md`, `PR-BODY.txt`, `owner/`.

## Brainstem: four syndromes (desktop, 2026-12-30)
- **Branch:** `feat/brainstem-syndromes`, first on ce20895 of `fix/third-nerve`; main with the third nerve (pull request 106) is merged in. The owner approved the four cards (29 Dec), every other new word, the corrections below, the push and auto-merge (30 Dec).
- **The owner's corrections (30 Dec; no shape changed):** Weber's untrue sentence on how often the syndrome occurs is out and no figure replaces it (Sheetal 2024, PMID 39216034: only the abstract read); "(Benedikt's syndrome)" without "below"; Millard-Gubler's spared nuclei and spinothalamic tract lie "further back or to the side".
- **What:** Weber, Benedikt, Millard-Gubler, locked-in, as views `syn_*` (`BsGroup` kind 'syndrome'). Texts and `syndromeProblems()` in `src/brainstem/syndromes.ts`, the card in `src/ui/brainstem-syndrome.ts`, state `lesionSide` (`ls=R`) and `row` (`row=tremor`).
- **Shapes:** `pipeline/brainstem_lesions.py` (`RULES`), step `brainstem_build.py lesions`, then `compress.mjs brainstem` on the four `bs_lesion_*.glb` and `finalize`. **Run it after any change of a tract, nucleus or nerve this section shows:** if a structure changes between taken, in part and spared, the page and the tests stop. Benedikt takes 51.9 % (left) and 51.0 % (right) of the red nucleus, the thinnest margin (taken from 50 %).
- **Shares are measured on the finished mesh** (`bs-lesions.json`), not on the rule's field as in the design, so they are what the reader sees. Third nerve: all three strands cut by Weber and by Benedikt; its twig to the Edinger-Westphal nucleus is not counted (`MAIN_STRAND_MM`). **Depth under the lesion's surface where a nerve is cut across** (the best ring's shallowest corner, thinnest strand, left and right alike): third nerve 0.25 mm in Weber, 0.97 mm in Benedikt; Millard-Gubler sixth 0.18 mm, seventh only 0.04 mm (2 of its 81 rings). A small change of the facial nerve or of that shape can turn it into "in part" and stop the build.
- **Against the design's reference mesh:** the two pontine shapes within 0.24 mm; Weber up to 2.3 mm and Benedikt up to 0.7 mm off, because the reference was drawn on the older fit, whose peduncle was larger in front. Weber's card: 14 mm front to back and 7 mm high (approved text: 15 and 8).
- **Viewer:** `setPointed()` (lights ids without selecting), `onlySide` for tracts, `ScenePlan.veil` (the lesion over the tracts, 50 %) and `borderOpacity` (spared tracts 6 %). Nothing else uses them; 17 older views look the same.
- **After verification (30 Dec):** a click on the lesion means the lesion and selects nothing (it used to pick a tract under it, and in the pons the pointer named the surface in front; `Viewer.pickWith`, `ScenePlan.veil` only); Esc lets a sign go also while its button has the focus; a unit test holds the side of all 22 signs; the card says what "in part" and "spared" mean. No shape changed.
- **Palette:** token `bsLesion`; 39 pairs of older colours met in the new views added to `palette-accepted.json`, none with the lesion.
- **After the merge:** conflicts in `dist/` only; a full build in a scratch folder gives the same files, manifest, zones and lesions. Pull request 106's approved "What changed" entry is on the changes page (`[106, '2026-12-30']` in MERGED); this branch's own is approved and goes in with the next pull request (`WHAT-CHANGED.md` in the job folder).
- **Runs (this desktop, final tree, 30 Dec):** brainstem finalize 814/814; validate.py 594/594; tsc clean; lint 0 errors (951 warnings); vitest 803 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 315 passed, 1 skipped, 0 failed (12.1 min).
- **MacBook:** take brainstem-syn-weber, -syn-benedikt, -syn-millard-gubler, -syn-locked-in (new).
- **Open:** on paper every other card of the site is cut off at the panel's height (only the syndromes' card is fixed); Wallenberg is the next step.
- **Details:** `.claude/brainstem-syndromes/step1/build/REPORT.md`, `PR-BODY.txt`.

## Brainstem: the third nerve's course (desktop, 2026-12-29)
- **Branch:** `fix/third-nerve`, first on 0255dde of `fix/brainstem-positions`; main with pull request 105 (merged 2026-12-29T21:12:48Z) is merged in. The owner approved the design, every changed sentence, the corrections below, the push and auto-merge (29 and 30 Dec).
- **Rule:** `third_nerve()` in `pipeline/brainstem_positions.py`, table `nerves.oculomotor` in `pipeline/sources/brainstem-positions.json`. Three strands, exit (2.4, -15.7, -18.4) between the peduncles, down behind P1, then between the posterior cerebral and superior cerebellar arteries; rings 39 to 44 of the model's first tube kept byte for byte. Same mesh as the design (908 vertices, 1704 triangles a side).
- **Measured on the meshes, not on the module's grid** (z -74 to -24 does not reach this nerve): `third_nerve_fit()` in `brainstem_build.py`, `fit.thirdNerve` in the manifest, checked by `validate()`.
- **Two safe entry zones held on purpose:** perioculomotor and supratrigeminal are placed from the source model's nerve (`ZONES_FROM_SOURCE_NERVE`, `zonesHeld` in the table) until they are designed anew. In `bs-zones.json` `oculomotorExit` is now the drawn nerve's exit, `oculomotorSourceModelEntersPeduncle` (5.9 mm from the midline) the place the zones hang on.
- **5.9 is not the old exit:** `exits()` reads the midbrain's surface without the peduncle, so 5.9 mm is where the source model's nerve enters the peduncle; it came out of its front at (7.4, -12.0, -21.2). The supratrigeminal card counts from exit to exit: 5 mm nearer the midline (7.4 - 2.4); the unit test holds the sentence to those two places.
- **Rerun:** `brainstem_build.py positions`, `compress.mjs brainstem bs_cn_oculomotor_nerve.glb`, `brainstem_build.py finalize`. A full build in a scratch copy gave all 73 build files, the zones and the manifest identical to this.
- **Changed binaries:** `bs_cn_oculomotor_nerve.glb` only (11444 to 18460 bytes).
- **The owner's corrections (30 Dec; no shape changed):** 5 mm instead of 3.5; the perioculomotor line "lies inside" the peduncle (not "hidden"), and the view of all zones and its construction say so; the trigeminal card names the facial nerve among those that send fibres to the spinal nucleus (Henssen 2019b, full text).
- **After the merge of main:** conflicts only in `src/brainstem/content.ts` and `dist/`; a full build of the section in a scratch folder gives the same 73 files, manifest and zones. Pull request 105's approved "What changed" entry is on the changes page (`[105, '2026-12-29']` in MERGED); this branch's own entry is approved and goes in with the next pull request (`WHAT-CHANGED.md` in the job folder).
- **Runs (this desktop, final tree, 30 Dec):** brainstem finalize 532/532; validate.py 594/594; tsc clean; lint 0 errors (931 warnings); vitest 790 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (11.5 min).
- **MacBook:** retake brainstem-overview, -cn-nuclei, -arteries, -sez-all, -sez-midbrain, -sez-pons (the section's other four opening views look the same here: three pixel for pixel, the floor of the fourth ventricle with 100 pixels off by at most 12 of 255).
- **Open:** the two zones' own design; the trochlear nerve (same fault, about 40 of its 60 mm inside the brainstem); skull base v3's third nerve starts about 2 mm too far out; `public/assets/home/brainstem.webp` still shows the old nerve (picture of 19 Oct, older than the refit). For the syndromes: Weber's outline corner (2.0, -17) to (1.7, -17), measure again on these files.
- **Details:** `.claude/brainstem-syndromes/third-nerve/build/REPORT.md`, `PR-BODY.txt`.

## Brainstem: positions in the pons and medulla (desktop, 2026-12-29)
- **Branch:** `fix/brainstem-positions` on 7202568 (after pull request 102); local commits only; not pushed, no pull request. The owner approved the design, the 20 card texts and every other changed sentence (`owner/wording-to-approve.md` in the job folder, sections F and G included) on 29 Dec.
- **Main merged in (29 Dec, evening):** main with pull requests 103 and 104 (104 merged 2026-12-29T20:20:14Z, main 441f3e5); conflicts only in this file (both sections kept) and in `dist/` (rebuilt). Pull request 104's two approved "What changed" entries are on the changes page (`[104, '2026-12-29']` in MERGED). This branch's own entry is approved and waits for its number (`positions/build/owner/wording-to-approve.md`, G, in the job folder).
- **Rules:** `pipeline/brainstem_positions.py`, tables in `pipeline/sources/brainstem-positions.json`; places from NextBrain (Casamitjana 2025, CC0) and Rushmore 2020 (CC BY 4.0). Five tracts led there between z -13 and -34 (wm_ml, bs_t_stt, bs_t_mlf, bs_t_ctt, bs_t_ll), the last centimetre of wm_cst and wm_cbt into the pyramid, nine nuclei moved or drawn anew, `bs_n_spinal_trigeminal` new, nerves V to XI a new course inside the brainstem (outside byte for byte as before), the model's two trigeminal root bodies left out. wm_rst not moved.
- **Built on the live site's fit** (fit.npz 7d2b754c, 12 Dec), not the older copy the design was drawn on; differences from the design at most 0.36 mm apart from the anterior cochlear nucleus, moved 0.28 mm further in and up on purpose.
- **Rerun:** `brainstem_build.py positions`, `compress.mjs brainstem` on the files it names only, `brainstem_build.py finalize`; `build.py wm` for the three white-matter tracts (it needs the brainstem export and fit). `fit.npz` must be newer than `brainstem_fit.py`, or the model is refitted. `manifest.py` also rewrites one unrelated skull base line of ATTRIBUTION.md ("cochleovestibular nerve"): put it back.
- **Site:** `DRAWN` and `NUCLEUS_SUMMARY` (`src/brainstem/content.ts`), `src/tracts/drawn.ts`; the check in `src/brainstem/index.ts` holds every moved structure to a sourced sentence and a nerve to nuclei all, some or none drawn. One reference is a web page without a PubMed id (UTHealth): `webReadOn`.
- **After verification (29 Dec, commit e80c594; no shape changed, every GLB byte-identical):** the lateral lemniscus is cut on all 54 lines on the left but 25 of 43 on the right (18 end at z -28.5 to -30.6, as in the atlas); 235 of the medial lemniscus's 600 lines and 39 of the spinothalamic tract's 394 end above z -49 in the atlas and are drawn on from there. The Geometry texts take these numbers from the build (`lower_ends` in `brainstem_positions.py`; `lowerEnds` in the manifest) and the build's checks hold every line to the cut or its own end. The Sources page's sentence on what cites nothing is corrected.
- **Three additions the owner approved (29 Dec, commit b1a6e07; no shape changed, every GLB byte-identical):** the medial lemniscus's and the spinothalamic tract's cards say "Below z −50 mm, and for some lines from higher up, its course is drawn, not tracked."; the posterolateral sulcus's "How it is drawn here" says that the spinal trigeminal shape is drawn just inside the groove; the facial nerve joins the nerves that use the spinal trigeminal nucleus (`SHARED_NUCLEI` [5, 7, 9, 10]; Henssen 2019b, read in full text).
- **Before merging:** merge origin/main (pull request 103; conflicts in this file and `dist/`), rebuild, rerun the checks.
- **Runs after the three additions:** brainstem finalize 500/500; validate.py 594/594; tsc clean; lint 0 errors (929 warnings); vitest 786 passed, 5 skipped; the five browser tests that touch these cards passed. The whole browser suite waits for the merge of main.
- **Runs before them (0255dde's tree):** brainstem finalize 500/500; validate.py 594/594; tsc clean; lint 0 errors (929 warnings); vitest 785 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (11.9 min).
- **MacBook:** retake brainstem-cn-nuclei, brainstem-tracts, tracts-motor, tracts-projection, tracts-all, tracts-fossa-brainstem, tracts-fossa-all (compared on this desktop with the live build; the other 22 views of the two sections look the same).
- **Open:** the spinal trigeminal shape lies just inside the drawn posterolateral sulcus, not outside it; the spinothalamic tract and the spinal trigeminal shape are approximate in the medulla (look again before Wallenberg); `TODO(verify)`: no text found for the abducens nerve through the lemniscus.
- **Details:** `.claude/brainstem-syndromes/positions/build/REPORT.md`, `PR-BODY.txt`.

## The pterional opening is clear: the flap takes the side wall below it and keeps off the orbit; approved wordings (desktop, 2026-12-29)
- **Branch:** `fix/v3-inside-out-bones` on e5fdacd (the section below); local commits only; not pushed, no pull request. The notch branch it was built on was merged as pull request 103 on 29 Dec (main a71a733, the same tree as 30cfc8e) and is live.
- **Main merged in (29 Dec):** main with pull request 103 (merged 2026-12-29T16:42:38Z) is merged into this branch; no file changed by it. Its approved "What changed" entry is on the changes page (`[103, '2026-12-29']` in MERGED). The entries of this branch (bone repair, pterional opening) wait in `WHAT-CHANGED.md` in the job folder for its own number and date.
- **Rule (approved by the owner, 29 Dec; `skullbase_v3_approach.py`, v3's pterional flap only, so the pterional, the orbitozygomatic and both clinoidectomies):** (1) the floor rule's level step no longer keeps the skull's side wall: bone from which a line followed inwards reaches the cranial cavity before the orbit or the infratemporal fossa goes with the flap (`side_wall()`, called by `keep_floor()`); (2) the finished flap stays 1.5 mm or more from the real orbit; (3) a scrap the ridge search dropped goes with the flap if it is seen through the opening (`in_opening()`). No landmark, no box, no new source: Yilmaz 2025 and Sevgi 2026 do not say that this bone belongs to the flap (the docstring says so).
- **Numbers (e5fdacd -> now; in brackets "live", which in this section means the site before pull request 103, 7202568; that pull request changed only the left side: craniotomy 12.1 ml, ridge 1.3, clinoid 0.5; bone standing 642 / 417 mm2):** left craniotomy 11.9 -> 13.3 ml (11.4), its ridge 1.3 -> 0.8 (1.2); right 12.8 -> 13.0 (12.8), ridge 1.1 -> 1.0 (1.1); pterional 13.9 -> 14.1 (14.1); orbitozygomatic 23.8 (23.9), ridge 0.7 -> 0.6 (0.7). Bone standing in the left opening, step 1 / 2: 650 / 424 -> 104 / 61 mm2. The hole into the right orbit (it is on the live site too): median 1.0 -> 0 mm2. Right keyhole moved by rule 5.9 mm (was 6.8), 1.87 mm from the orbit; left temporal hole 2.6 mm (3.1). Canal roofs and clinoid pieces identical.
- **Rebuilt:** approach (pterional, orbitozygomatic, one per process, peak 6045 MB), v3 `approaches`, dissection clinoidectomy masks and meshes, landmarks, bytes, finalize; 24 GLBs changed. All of them, the masks and the two approach entries are byte-identical to the ones the design's finisher and its checker built apart. The manifests' item order was put back by script. Not rebuilt: skull, vascular, v1.
- **Texts (approved word for word, 29 Dec):** methods page: the face "except small areas beside the cranium", "Most of the walls drawn by rule"; README: the face "except small areas beside the cranium". Three approved What changed entries (notch, bone repair, pterional opening) wait in `WHAT-CHANGED.md` in the job folder for their pull request numbers and merge dates.
- **Known, not fixed:** the opening's lower edge stands 8 to 13 mm (left) and 6 to 13 mm (right) above the middle fossa floor seen from the side: taking it lower is a separate job the owner has asked for. Slivers of inner bone on the back edge (left 2.3 mm2, right 3.0, orbitozygomatic 5.1). A hook beside the right drilled ridge. In the orbitozygomatic view with the ridge switched back in, a loose scrap of the old island (8 mm3, was 65) at (53, 22, 23).
- **Cured since the section below:** the pillar with its ledge and slip, the loose island (but for the scrap above), the two wordings.
- **Runs (this desktop, final tree):** v3 finalize 1478/1478; tsc clean; lint 0 errors (928 warnings); vitest 777 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (11.8m).
- **MacBook:** nothing beyond the sections below (the `skullv3-*` baselines).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/pillar-build/REPORT.md`, `PR-BODY.txt` (one text for the whole branch), `WHAT-CHANGED.md`, `owner/1-as-built.png`.

## The drilled sphenoid ridge takes only the ridge; the approved texts (desktop, 2026-12-28)
- **Branch:** `fix/v3-inside-out-bones` on 81ada72 (the section below); local commits only; not pushed, no pull request.
- **Rule (approved by the owner, 28 Dec; `main_ridge()` in `skullbase_v3_approach.py`, v3 only):** of what the search for the drilled ridge finds, only the largest connected part and what lies within 2 mm of it is drilled. The 2 mm is borrowed from the smoothing margin, not from a source. The scraps of the skull's inner table in the forehead and the temporal squama stay. It acts in the pterional, the orbitozygomatic and both clinoidectomies; the dropped parts are listed as `ridgeParts` in the build's approach.json and masks.json.
- **Numbers:** the false pocket inside the left forehead: largest patch over 1 mm too deep 30.75 -> 0.44 mm2. Ridge bone taken: right 1.01 -> 0.92 ml, left 1.22 -> 1.15, orbitozygomatic 0.81 -> 0.70. Cards: pterional 14.0 -> 13.9 ml, orbitozygomatic 23.9 -> 23.8; the ridge cards keep their figures. Flap, burr holes, optic canal roof and clinoid piece identical.
- **Rebuilt:** approach (pterional, orbitozygomatic), v3 `approaches`, dissection clinoidectomy, bytes, finalize; 28 GLBs changed, all others byte-identical. `approaches` and `meshes clinoidectomy` put their items last in the manifests; the committed order was put back by script. v1, the skull step and the vascular build not rebuilt.
- **Texts (approved word for word):** the methods page on where the CT's own bone is drawn; the face bones' cards (7, and their copies in the vascular section). The two approved What changed entries wait in `WHAT-CHANGED.md` in the job folder for their pull request numbers and merge dates.
- **Known, not fixed:** thin slips of inner bone, no longer drilled away, stand at the edge of the opening: left up to 2.9 mm into it at the back edge (6 mm2) and on the pillar in the middle; right under 0.8 mm (4 mm2), and a hook beside the drilled ridge. None is loose. The methods paragraph still says the face is the model "throughout", and "Most of these walls" now follows the mastoid sentence: drafts in the report.
- **Runs (this desktop, final tree):** v3 finalize 1478/1478; tsc clean; lint 0 errors (928 warnings); vitest 777 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped. The orbitozygomatic approach step sits at the edge of the 6 GB cap (peak 6161 MB when it ran; a repeat run was killed there, no file touched).
- **MacBook:** nothing beyond the section below (the `skullv3-*` baselines).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/ridge-build/REPORT-FIX.txt`, `PR-BODY.txt`, `WHAT-CHANGED.md`, `owner/1-pocket.png`.

## Eight inside-out bones turned; the scan's own bone closes the openings this uncovered (desktop, 2026-12-28)
- **Branch:** `fix/v3-inside-out-bones` on 30cfc8e, so stacked on `fix/v3-left-notch`; local commits only; not pushed, no pull request.
- **What was wrong:** eight of the fitted model's bone meshes (left temporal, inferior concha, lacrimal, nasal, maxilla, palatine, zygomatic; vomer) had their faces pointing inwards, so filling them drew the space round them as bone. Drawn bone 509.0 ml -> 503.7 ml.
- **Rules (`skullbase_v3_skull.py`):** a closed bone mesh with a negative volume is turned before it is filled (`turned` in `sbv3-fit.json`); inside and outside are told by the mean normal, one way for every bone; where the skull so drawn would have an opening further in than the scan's last 6 mm that the scan's own cranial bone (above 400 HU) closes, that bone is drawn, and beside the mastoid air cells up to the scan's edge (`scanBone`), which also thickens the closed wall there by about 1 mm.
- **Nerve table:** "Under the bone as drawn" is now measured at the end of the chiasm step (`CLEAR.record_bone_contact()`), on the nerves as shown. It was measured before the roots step cut the roots and the chiasm step replaced the optic nerve, so the shipped rows for II, III, IV and VII-XII were stale; the new skull itself changes only I and the left V2. Run the chiasm step after any skull or roots step.
- **Rebuilt:** skull, approaches, v3, cavernous, endonasal, chiasm, tumours, cisterns, dissection module, needle, va bone cards (`va_sync.py` in the job folder), ventricles `skull` and `refresh`. 96 GLBs changed (57 skull base, 39 dissection). Nerves, vessels, ear, cisterns, pituitary: byte-identical. Not rerun: vascular build, v1, `skullbase_brain.py`, `skullbase_pfossa.py` (two of their inputs from `approach.json` moved 0.1 mm), the shelved herniation step (its shipped tonsillar pictures are from an older skull).
- **Ventricles section:** new mode `ventricles_build.py skull`: the points and catheter lines read off the skull, taken again without redrawing a ventricle (run it, then `refresh`, after every skull rebuild; these files dated from 23 November). Kocher's and Frazier's points moved by at most 0.24 mm; 14 of 48 catheter settings show another figure on their card (skull thickness by at most 0.3 mm, depth by at most 0.5). Older than this branch and not touched: `main()` run today would also redraw the fourth ventricle and aqueduct a little (fit 1.03 -> 1.17 mm), because v3's fourth ventricle was refitted on 1 December.
- **Right mastoid:** the ragged open tip is closed by the scan's bone; the labelled point "Mastoid tip" moved 7.4 mm, (50.13, -37.06, -42.84) -> (50.33, -29.92, -44.68). The owner looked at the tip on 28 Dec: slightly cut, accepted, as it lies at the scan's limit.
- **Memory:** the v3 step no longer fits the 6 GB cap on this desktop (killed while it loads the ZETA ear). It was run unmodified through `scripts/v3_lowmem.py` in the job folder, which reads the .nrrd files from disk; same arrays.
- **Wording: stopped, nothing changed.** The drafted methods sentence is not true over the frontal sinus. The old one ("the CT's bone above 400 HU is always drawn") is not true either (13.76 ml is not drawn). Better draft: REPORT-FIX.txt section 8; approved and built, see the section above.
- **Known, not fixed:** one new left mastoid opening (-59.7, -35.1, -22.6), about 15 mm2 face on, and smaller ones that were there before; a blunt knob on the left zygomatic arch, about (-59, 16, -3), that the thick bone hid; nub in the left orbit; wider gap in the left lateral orbital wall behind the cheekbone (5.3 -> 9.4 mm2 along the same line of sight, measured in the test field this build reproduces); thin row of fragments right of the nose; the brow as before; at the lower back corner of the left Kawase window a shell of kept bone stays in front of the flap (8 -> 48 mm2 there, 242 mm2 in the whole window before and now: `keep_floor()` keeps it as cranial floor). The left nasolacrimal canal is open now, as on the right.
- **Runs (this desktop, final tree, after the verifiers' corrections):** v3 finalize 1478/1478; ventricles validation 215/215; tsc clean; lint 0 errors (928 warnings); vitest 777 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (11.2 min).
- **MacBook:** retake every skullv3-* picture baseline (26 files; the skull changed on the left side and at the midline).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/bones-build/REPORT-FIX.txt`, `PR-BODY.txt`, `pics/`.

## The left frontal burr hole from the notch point located on this skull, as on the right (desktop, 2026-12-27)
- **Branch:** `fix/v3-left-notch` on 7202568 (origin/main with pull request 102, merged 2026-12-27T15:21:41Z); local commits only; not pushed, no pull request.
- **Rule (the owner's choice, 27 Dec):** in the dissection module's left clinoidectomy the pterional's frontal burr hole is placed from the point near the supraorbital notch located on this skull by the right's rule (`supraorbital_notch`), not from the fitted model's left label. `skullbase_v3_dissection.py`: `located_notch()` (read in the model's frame, before `on_side` reflects the grid), taken by `own_left_landmarks()`; recorded in `approaches.clinoidectomy.L.info.landmarks` and `located.supraorbitalNotch`. No new number. The point is read off the fitted model's supraorbital nerve, not a notch seen on this CT: `TODO(verify)` (in the data too).
- **Numbers:** located point (-17.39, 46.08, 31.75), 5.15 mm from the label. Left frontal hole (-34.8, 48.9, 51.2) -> (-30.3, 49.6, 53.1), not moved by rule, orbit 8.67 mm (was 6.58), 25.2 mm from its landmark (right 25.8), 36.2 mm from the keyhole (right 35.5). Other holes unchanged. Craniotomy 12.1 ml (was 11.4), ridge 1.3 (1.2), clinoid 0.5 (0.6); flap one part; seal cost 0.0621 ml (was 0.0611). The opening's upper front corner moves by up to 4.0 mm. The two sides' frontal holes, mirrored, do not come closer: 6.3 mm apart (was 5.7).
- **Rebuilt:** dissection masks, meshes, compress (9 left clinoidectomy GLBs), landmarks, bytes; every right-side file, the other left cuts and all of skull base v3 byte-identical; no v1, vascular, skull or approach step.
- **Wording:** three volumes on six cards (11.4 -> 12.1, 1.2 -> 1.3, 0.6 -> 0.5 ml). Pull request 102's approved "What changed" entry added (`[102, '2026-12-27']` in MERGED). This branch's own entry is a draft in the report.
- **Known, not fixed:** `ridge_between_fossae` also takes a stray skin of partly filled voxels on the inner table of the left forehead, up to about 2 cm from the opening, in the ridge's mask. It was there before; it now comes 2.6 mm from the left frontal sinus's air (was 6.6). No drawn piece reaches it. The skin it takes away leaves a shallow pocket in the kept frontal bone's inner surface, median 2.1 mm deep, that the uncut skull does not have: 22.5 mm² before (on the live site too), 27.9 mm² now. The 5 mm² that is newly gone lies at x -12..-7, y 51..52, z 52..55, 18-23 mm from the craniotomy piece: the one place where kept bone is newly open apart from the opening's moved edge. It is seen only from the inside (Left, turned to look from the midline); the outer wall is whole and nothing opens into the frontal sinus (the surface now met is 3.5 mm or more from its air). The fix is a change to the ridge rule: the owner's decision.
- **Runs (this desktop, final tree):** v3 finalize 1478/1478; tsc clean; lint 0 errors (928 warnings); vitest 777 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed.
- **MacBook:** no baselines to retake (no dissection baselines exist).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/left-notch/REPORT-FIX.txt`, `PR-BODY.txt`; the inside view before | after: `after-verify/pics/pair-inside.png`, `pair-insideclose.png`.

## The patch seam's pinhole closed by rule (desktop, 2026-12-27)
- **Branch:** `fix/v3-left-keyhole`, two more local commits on f99690d; not pushed, no pull request.
- **Rule (`Skull.cut_bones()`, `pipeline/skullbase_v3_approach.py`, v3 only):** a fresh face lying on a face taken away (its centre or a corner within `SUTURE_MM`) is in its bone's patch however far its centre is from the cut; the `new_d <= far` limit is gone. No new number; v1's path unchanged, not rebuilt. This closes the pinhole the section below names as not fixed (left clinoidectomy, left forehead, 0.19 mm²), and a second, smaller one nobody had seen: 0.03 mm² in the lateral supraorbital view's right parietal copy at (61.9, 6.3, 44.5), on the live site too.
- **What changed:** 57 faces added over the 16 cuts, none removed; 3 of them close something, the rest lie within 0.02 mm over faces already drawn. 18 kept-bone copies rebuilt (10 skull base, 8 dissection); removed pieces, burr holes, cards and every shown number unchanged.
- **Checks of it:** the code before the change rebuilt all 55 bone copies identically after the desktop's system update (no rebuild noise). Rays through all 16 views from 14 directions: nowhere deeper than f99690d, and nowhere deeper than d47030f apart from the left clinoidectomy's own cut edge, which moved with the keyhole. Pictures before and after: the two holes gone, nothing else to see.
- **Memory:** the approach step for all nine approaches in one process no longer fits the 6 GB cap on this desktop (killed in the orbitozygomatic, whose peak alone is 6073 MB, reached before the changed lines). It was run one approach per process and joined (`appr_one.py` in the job folder); same text as one run writes.
- **Runs (this desktop, final tree):** v3 finalize 1478/1478; tsc clean; lint 0 errors (928 warnings); vitest 777 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (11.1 min).
- **MacBook:** the views that draw a changed copy: skullv3-transsylvian, -transsylvian-lifted, -transsylvian-open, -lso, -interhemispheric, -interhemispheric-retracted, -telovelar, -orbitozygomatic, -far-lateral, -kawase, -koos-iv, -meningioma-petroclival, -trigeminal-mvd (all already on the list from pull request 101).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/left-keyhole/pinhole/REPORT.txt`, `PR-BODY.txt` beside it.

## The left keyhole: after verification (desktop, 2026-12-25)
- **Pull request 101 merged** (2026-12-25T11:00:40Z), so the line below that says it "was still open" is out of date: origin/main is merged into `fix/v3-left-keyhole` (plain merge commit, no file changed) and its approved "What changed" entry is added (`[101, '2026-12-25']` in MERGED). Still local only: not pushed, no pull request.
- **Not fixed, named in the PR text:** a see-through pinhole (about 0.2 mm²) in the left clinoidectomy's frontal copy, left forehead above the brow, (-31.8, 50.5, 43.2), 6 mm from the cut. Cause: in `Skull.cut_bones()` the fresh triangle over a frontal triangle that was taken away has its centre 7.79 mm from the cut, 0.10 mm past the farthest reach (7.69 mm), so it is left out of the patch. Dropping the `new_d <= far` limit closes it in memory, but it also adds triangles to other cuts' copies, right side included, so it was not built (the owner's call).
- **PR text:** the pictures section reworded (the opening looks the same: under 1 mm near the keyhole, at most about 1.1 mm on the craniotomy and 1.8 mm on the ridge, about 2 cm below and behind it). Known limits now include the pinhole, the two sides' different keyhole heights (11.0 / 7.4 mm), and the seal cost still above the figure first given.
- **Runs (final tree):** tsc clean; lint 0 errors (928 warnings); vitest 777 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (11.4 min). Finalize not rerun (no data changed since its 1478/1478).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/left-keyhole/REPORT-FIX.txt` (section 13), `PR-BODY.txt`, `RESULT-fix.json`.

## The left keyhole from the frontozygomatic suture's upper end, as on the right (desktop, 2026-12-25)
- **Branch:** `fix/v3-left-keyhole` on d47030f (the bone-field branch as pushed, pull request 101); local commits only; not pushed, no pull request.
- **Rule (the owner's choice, 25 Dec):** in the dissection module the left pterional keyhole is placed from the frontozygomatic suture's upper end located on this skull by the right's rule (`frontozygomatic_top`, the same two numbers), not from the fitted model's left label. `skullbase_v3_dissection.py`: `located_frontozygomatic()` (read in the model's frame, before `on_side` reflects the grid: the rule reads the bone meshes, which stay in the model's frame), `own_left_landmarks()` takes it as it takes the located pterion and condyle; recorded in `approaches.clinoidectomy.L.info.landmarks` (ras, how, modelLabelWas) and `located.frontozygomatic.L`. `skullbase_v3_approach.py`: the right's how text is the constant `FZ_HOW` (same words). The left supraorbital notch stays the model's label.
- **Numbers:** located left top (-42.71, 29.92, 20.14), 5.61 mm from the label. Left keyhole placed (-45.0, 28.8, 26.1), 6.5 mm from it, moved 1.6 mm (was 3.6) to (-45.8, 29.2, 27.5): 7.4 mm above the located top (was 12.4), orbit 1.73 mm (was 1.50). Other left holes unchanged (temporal still moved 3.1 mm). Left craniotomy 11.4 ml (was 11.6), ridge 1.2; seal cost 0.061 ml (was 0.064); flap one part; step-1 slits the same.
- **Rebuilt:** dissection masks, meshes, compress (8 left clinoidectomy GLBs), landmarks, bytes; every right-side file and all of skull base v3 byte-identical; no v1, vascular or skull step.
- **Wording:** two numbers in the left craniotomy piece's card ("11.6 ml" -> "11.4 ml", "the keyhole moved 4 mm" -> "2 mm"). Pull request 101 was still open: its approved "What changed" entry is not added yet.
- **Runs (this desktop, final tree):** v3 finalize 1478/1478; tsc clean; lint 0 errors (928 warnings); vitest 777 passed, 5 skipped; build; Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (11.4 min).
- **MacBook:** no baselines to retake (no dissection baselines exist).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/left-keyhole/REPORT-FIX.txt`, `PR-BODY.txt`.

## Bone-field branch: the methods sentence as the owner chose it (desktop, 2026-12-25)
- **Wording:** on the methods page ("How this model is made") the brow ridges, the glabella and the nasion "are partly cut away in the CT" (was "are missing from the CT"). The owner chose it on 25 Dec; text only, commit e98ab37, then this rebuild of the site (the skull base bundle and its three pages).
- **Owner's word (25 Dec):** push `fix/v3-bone-field` and open the pull request with auto-merge; the branch's "What changed" wording approved (it goes into the next pull request); next the left keyhole from the suture's upper end as on the right (a separate job), then the brow job.

## Bone-field branch, second pass: the bone rule made local, the keyhole's start, the notch point (desktop, 2026-12-22, late)
- **Branch:** `fix/v3-bone-field`, two more local commits on a26c00b; not pushed, no pull request.
- **P1 (`skullbase_v3_skull.py`):** the CT's solid-bone term is `clip(inside_mm / BLEND_MM) * min(solid_ct(p), b)` (b = the CT's own softened field): identical to the field before the branch wherever the outer-zone patch does not act (0 voxels differ); gained 9.555 ml, lost 0; the gap window 5548/5548. The first version's partial-volume rise is gone: every item's depth in bone returns to before except the falx (right) and the olfactory groove meningioma (left), whose changed points lie in bone the fix restores; no greatest depth rises by either measure.
- **P2 (`pterional_frame`):** the keyhole's target goes onto the bone along the flap's line of sight, not the radial line (which met the restored right rim's front crest); keyhole only, v3 and the dissection, both sides; v1 gated off. Right keyhole placed 6.4 mm from the suture's upper end, moved 6.4 mm to (50.5, 33.1, 30.0), orbit 1.5, 11.0 mm above the located suture top; left moved 3.6 mm to (-46.1, 32.0, 32.5), 12.4 mm above. Other holes not moved by rule; the right temporal hole 1.86 mm from its flap by the build's own measure (1.89 and 1.56 mm on the pterional's and the orbitozygomatic's removed meshes; bound 2.0: fragile).
- **P3 (`supraorbital_notch`):** the nearest point on the frontal bone's triangles, not its nearest vertex: steady within 0.014 mm across the three skulls; the right frontal hole (35.1, 53.4, 54.6), 0.53 mm from pull request 98's.
- **Numbers:** pterional 14.1 ml, orbitozygomatic 23.9 (ridge 0.7), interhemispheric 16.9, retrosigmoid 4.5; S's kept-bone cost 0.0000-0.064 ml per cut (the dissection's left clinoidectomy 0.064, its left retrosigmoid 0.0000); C 0.0024 (L) / 0.0214 (R) ml. No word changed; the methods sentence as the first pass put it (the owner's answer on "missing" / "partly cut away" still open).
- **Rebuilt:** skull to dissection (52 skull base, 37 dissection GLBs); vascular and v1 not; va-manifest byte counts synced. Brain step not rerun: the interhemispheric span it reads moved 0.1 mm ([-13.8, 46.2] -> [-13.9, 46.1]).
- **Runs (this desktop, final tree):** v3 finalize 1478/1478; tsc clean; lint 0 errors (928 warnings); vitest 777 passed, 5 skipped; build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (11.4 min). Ray check (16 views x 14 directions) against 5bbb0fc: cut edges and plain-skull re-mesh noise only (one occipital seam crack by the clivus up to 1.25 mm2).
- **MacBook:** retake every skullv3-* picture baseline (25 views).
- **After verification (2026-12-23):** two figures above corrected (the temporal hole's margin, S's lowest cost). Known and not fixed, also in the pull request text: thin shards and double contours at the lateral orbital rims and the midline in the cut views from above, the default Cranial floor view (22 mm) included; a chain of small slits in the dissection's left clinoidectomy, step 1; the two sides' keyholes start from different landmarks (the owner's to decide).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/left-gap/fix2/REPORT-FIX.txt`, `PR-BODY.txt`.

## The CT's solid bone always shows; the apex spike; the far lateral condyle (desktop, 2026-12-22)
- **Branch:** `fix/v3-bone-field` on 5bbb0fc; origin/main merged in after pull request 99 (merge commit); local commits only; not pushed, no pull request.
- **A (`pipeline/skullbase_v3_skull.py`):** inside the scan the bone field is at least the CT's own bone above 400 HU (`solid_ct`: v2's mask without its rule-drawn walls, softened as the CT's bone, faded by the scan-edge blend alone), taken before the face split. The outer-zone patch had dropped it where the model has no bone: the left lateral orbital wall and pterion, a strip across the frontal bone, the right lateral orbital rim, both mastoids. Gained 9.602 ml, lost 0. The bone cards' share leaves out surface the CT now draws (Frontal 47 -> 35 %, Temporal 31 -> 26, Parietal 25 -> 24, Sphenoid 4 -> 3).
- **S (`Skull.soft()`):** the seal loop no longer puts back holes inside the cut on v3 (v1's rule): the thin needle at the orbital apex goes; up to 0.064 ml of kept bone per cut (0.03-0.06 on the pterional, orbitozygomatic and clinoidectomies) round the apex and the optic canal goes with it (the owner's choice).
- **C (`skullbase_v3_dissection.py`):** the far lateral's condyle piece reads its region of space whole (`soft_edge()`), both sides: the left condyle's lace gone; 0.0024 ml (L) and 0.0205 ml (R) of kept bone.
- **Holes:** right keyhole placed (52.5, 43.4, 24.5), moved 11.3 mm (was 6.9) to (50.6, 35.1, 31.9); left keyhole moved 4.7 (was 8.8), 11.6 mm above the left frontozygomatic top (was 15.7), the left flap one part; left temporal hole 3.1 mm as before; the others' moved-by 0. Both keyholes on the 1.5 mm orbit bound.
- **Wording:** one sentence on the methods page, new wording drafted for the owner (confirm before any push). Every other change is a number. Pull request 99's approved "What changed" entry added (`[99, '2026-12-22']`). This branch's own entry is a draft in the report.
- **After verification (commit ceb8681):** the orbitozygomatic's kept bone had a pinhole above the flap by the coronal suture (the brain showed through): in `Skull.cut_bones()` a long thin frontal face was taken away and the new surface over it went to the parietal bone, whose reach ended short of it. A new face lying on a face taken away (its centre or a corner within `SUTURE_MM`) is now in its bone's patch up to the farthest reach of all the cut bones (v3 only). 85 faces added in the skull base copies, 49 in the dissection's; removed pieces, burr holes and every shown number unchanged. A ray check on all 16 craniotomy views (14 directions): it closes the pinhole and opens nothing. Open for the orchestrator: the superior sagittal sinus's greatest depth 0.164 -> 0.205 mm by the clearance measure (the brief's stop rule; not waived), the left clinoidectomy's 0.064 ml (above the 0.035-0.05 ml given), the right frontal hole's 0.51 mm shift, the methods sentence's "missing" (the defacing cuts through those bones).
- **Known:** the forehead lattice in cut views; the brow's double plate; the defacing's stair-steps on the lateral rims; the keyholes on the orbit bound; flap-edge strips left at the pterional flap's upper edge (206 voxels) and LSO (56); the box-floor sliver; va-manifest's bone centroids stale (as before).
- **Runs (this desktop, final tree, after the pinhole fix):** v3 finalize 1478/1478; tsc clean; lint 0 errors (928 warnings); vitest 777 passed, 5 skipped (782, 50 files); build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (11.3 min).
- **MacBook:** retake every skullv3-* picture baseline (the skull changed everywhere).
- **Details:** `.claude/fable-jobs-2026-12-07/reset/left-gap/fix/REPORT-FIX.txt`, `PR-BODY.txt`.

## Soft edge of the orbitozygomatic's region-drawn pieces: the comb of strips (desktop, 2026-12-19)
- **Branch:** `fix/v3-soft-edge` on 542d699 (origin/main after pull request 98); two local commits; not pushed, no pull request.
- **What:** the orbitozygomatic's orbital box, arch box and zygoma piece are drawn as regions of space; their smoothed edge now reads each region whole, air included (`soft_edge()`, `Skull.space()`, `orbitozygomatic()`'s `solid`, `pipeline/skullbase_v3_approach.py`). Before, the edge was read off their bone alone, so the orbital roof (a plate about 1 mm thick) stayed half taken and was drawn as a comb of strips. `Skull.soft()`, the cut mask, the thin rule and v1 are unchanged; every other cut's field is identical.
- **Numbers:** comb teeth 0 (were 8-15 per plane); kept bone lost 0.0044 ml (largest group 4 voxels); removed 22.0 -> 22.5 ml, face on 4175 -> 4196 mm2; clinoid 0.2, ridge 0.6, thin rule 0.82 / 0.0, burr holes all unchanged. The removed piece was open at the default reduction, so it is reduced gently (`soft_surface()`, `config.LEVEL_DECIMATION_AGGRESSION`): 78552 faces, closed.
- **Check:** `measured.halfTakenInSolidVox` (484 before, 5 after) must be 20 or less (`validate()`); `tests/unit/soft-edge.test.ts`.
- **Wording:** no word changed; only the number 22.0 -> 22.5 ml (the removed piece's card and source text, the methods page). PR 98's approved "What changed" entry added (`[98, '2026-12-18']` in MERGED). This branch's own entry is a draft in the report, awaiting the owner.
- **Known, not fixed:** half-taken thin bone at flap edges (retrosigmoid R, LSO R, dissection clinoidectomy L); the dissection's left far lateral condyle (region-drawn, rule not applied: costs 0.021 ml on the right); the apex needle (the seal loop); a sliver at the box's floor (the thin rule's bone).
- **Runs (this desktop, final tree):** v3 finalize 1478/1478; tsc clean; lint 0 errors (928 warnings); vitest 777 passed, 5 skipped (782, 50 files); build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (11.7 min).
- **MacBook:** retake skullv3-orbitozygomatic.
- **Details:** `.claude/fable-jobs-2026-12-07/reset/oz-comb/fix2/REPORT-FIX.txt`, `PR-BODY.txt`.

## Right pterional from the right side's own points, fourth pass (desktop, 2026-12-18)
- **Branch:** `fix/v3-pterional-right`; origin/main merged in after pull request 97 (b75687a; merge commit e0ec49b); local commits only (two from the second pass, two from the third, six from this one); not pushed, no pull request.
- **What (all passes):** the right pterional craniotomy (and the orbitozygomatic drawn on it, and the dissection module's clinoidectomy, which uses the same maker) is placed from the right's own points (`Skull.own_lm`, `right_points` in `pipeline/skullbase_v3_approach.py`), not the fitted model's left points reflected. A burr hole the flap does not reach is moved by rule onto it (`hole_onto_flap`); the flap is not cut again through the moved holes. The orbitozygomatic takes the thin bone left beside its cut (`thin_by_cut`). Checks: `skullbase_v3.py validate()` (every v3 burr hole within 2 mm of its removed piece; the LSO left out by name) and `tests/unit/burr-holes.test.ts` (the dissection's craniotomy steps).
- **Fourth pass (owner's answers of 17 and 18 Dec):** the hole rule keeps clear of the real orbit, its soft tissue on the raw CT (`real_orbit`, `side_orbit`: the raw-CT check's S1 with its intracranial leak cut off, chosen through v3's optic nerve, the defaced front joined), under a 5 mm disc round each hole (`HOLE_DISC_MM`, illustrative: no source gives a burr-hole size). In the rule only the flap's loose fragments are left out (`flap_part`; `drawn_flap(..., part)` zeroes only fragment voxels above the surface level, so the largest part's surface is read as the mesh is drawn: the owner's choice of 18 Dec). Holes moved: right keyhole 6.9 mm (skull base pterional and orbitozygomatic, dissection right); dissection left keyhole 8.8 mm and left temporal hole 3.1 mm. The right temporal hole stays where the sources place it. Every hole within 2 mm of its drawn piece, every disc 1.5 mm or more off the real orbit (finalize checks). Card text and data only; every GLB byte-identical.
- **Wording:** nothing awaits the owner. Approved and applied: the keyhole clause with " (a hole of 5 mm radius, illustrative)", the dissection craniotomy's per-side clause (right names the keyhole only; left the keyhole and the temporal hole), the orbitozygomatic ridge piece's thin-bone clause. The temporal-hole drafts of part B are gone. A guard in `pterional()` (`mv`) stops the build if any hole but the keyhole moves on the skull base card, where only the keyhole's words are approved.
- **Known, to fix later:** the comb of thin strips at the orbital roof's cut edge (on main too); the thin spike of bone at the orbital apex. The v3 left bone-field gap near the left pterion is a separate job. finalize's disc check reads the stored distances and does not recompute them. The face-on sentence "(seen face on, they lie on its margin)" stays as it is (no draft pending). Still on the left's points reflected (D6): the transsylvian lift, the LSO outline, v1.
- **What changed:** pull request 97's entry (the owner's, 18 Dec) added as December's first, `[97, '2026-12-17']` in MERGED. None yet for this branch's own pull request.
- **Runs (this desktop, final tree):** v3 finalize 1477/1477; tsc clean; lint 0 errors (928 warnings); vitest 775 passed, 5 skipped (780, 49 files); build (dist equals a fresh build); Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (310, 11.6 min). Rebuilt the pterional and orbitozygomatic and the dissection's clinoidectomy: every GLB byte-identical, only data changed; the vascular build not run.
- **MacBook:** nothing new from this pass (no mesh changed; the smoke pictures are of `.stage`, not the cards). From the earlier passes, against main: skullv3-transsylvian, -transsylvian-lifted, -transsylvian-open, -orbitozygomatic.
- **Details:** `.claude/fable-jobs-2026-12-07/reset/pterional-right/REPORT-FIX4.txt` (sections 13 and 14; REPORT-FIX3.txt, REPORT-FIX2.txt, REPORT.txt for the earlier passes).

## Skull base dissection, milestone 6: pull request 97's browser job (desktop, 2026-12-17)
- **Branch:** `fix/dissection-m6`, two more local commits on a583f2e (viewer and tests; built site and this note); not pushed. Pull request 97 (auto-merge on) still has a583f2e until the owner pushes.
- **CI failure 1:** the UI-1 / MOD-5 test (the "to be removed" outline) loaded five views, each twice, plus three more pages in one test (about 65 s here) and ran out of CI's 120 s, at a different place each time. Split into one test per view (title: the old title, a colon and the view's hash) and one for the left Kawase steps' note; every assertion and message as before, the guard checks at the end of each. Here: 16-19 s per view, 5 s the note (two cores only: 15-17 s, 9 s).
- **CI failure 2 (run 1, first attempt):** the craniocervical label check found the V3 label's dot 3 px off the artery, the pick there the dural sac. Not the label: the legend's box grows after the view loads and asks the viewer for a new picture shift (69 to 77 px); `Viewer.setViewShift` changed the camera's projection at once, while the picture and its labels follow at the next frame, on a slow machine 0.4 s later. The test (and a hover or click in that interval) picked through a picture not yet drawn. Reproduced on a583f2e with Chrome's CPU throttled 4x: the check failed in most runs exactly as on CI (the verifier's run: 5 of 6; it passes when the check lands after the next frame), and passes every run with the fix (6 of 6, then 10 of 10). The deterministic proof is the new regression test: it fails every run on a583f2e's viewer (8 of 8, the verifier's 6 of 6) and passes on the fix.
- **Fix (`src/viewer/Viewer.ts`, shared by every section):** the camera takes a new shift when the scene is next drawn (`scene.onBeforeRender`), so a pick always goes by the picture on screen. Every frame is drawn as before: the labels of 13 views in all sections (129 labels) read after a frame are identical to the old build's, to 0.01 px. Resize and the endoscope switch apply it at once, as before.
- **Regression test:** far lateral step 1 left; the legend is minimised from script and the labels are checked in that event's own task, before any frame, then after a frame. Fails 8 of 8 on a583f2e's viewer, passes on the fix. The craniocervical test's in-page check is now a helper shared by both (`craniocervicalLabels`), unchanged.
- **Runs (this desktop):** tsc clean; lint 0 errors (928 warnings; the two changed files as at a583f2e); vitest 767 passed, 5 skipped (772, 48 files); build; Playwright (CI=1, 2 workers, full) 309 passed, 1 skipped, 0 failed (310), no retries; the six split tests, the craniocervical label test and the regression test 10 times each on two cores (`taskset -c 0-1`): 80 of 80 passed (the five views 28-33 s each with both workers on the two cores, the note 11-17 s, the label test 6-10 s, the regression test 2-3 s). No other test over 40 s here (slowest 22.9 s, save image).
- **MacBook:** no picture baselines added or changed (the frames drawn are the same).
- **Details:** `.claude/dissection-module/M6-CI-FIX-REPORT.txt`; probes in `.claude/dissection-module/m6-ci-fix/`.

## Skull base dissection, milestone 6: the CT rechecks' lines, the C1 line, the lacrimal nerve's source; the far lateral's condylar sentence (desktop, 2026-12-17)
- **Branch:** `fix/dissection-m6`, three more local commits on 88e97ee (dissection wording and test; the skull base module's far lateral sentence and test; built site and this note); not pushed, no pull request.
- **The owner, 17 Dec 2026:** approved the CT rechecks' lines (retrosigmoid step 3: the mastoid emissary foramen; far lateral step 4: the posterior condylar canal; far lateral step 7: the atlanto-occipital joint surface), the C1 line in far lateral step 3 (C1 not in this model as bones of their own; on the left the top of its lateral mass drawn fused to the condyle), and Mishra 2017 cited for the lacrimal nerve only at clinoidectomy step 2 (review item M1). Kawase step 3's meatus line and clinoidectomy step 2's camera approved as they are.
- **Skull base module (review item M2, own commit):** `src/skullbase/approaches.ts`, the far lateral's craniectomy: "Drilling up to the posterior third has no sequelae on the craniovertebral junction’s mechanics; …" (was "leaves … unchanged"); `tests/unit/cavernous.test.ts` follows it.
- **Batch 2 (pipeline) will fix the left C1 fusion (the owner's yes, 17 Dec):** the far lateral step 3 and step 7 lines name that fusion and must be redrafted for the owner then.
- **Runs (this desktop):** tsc clean; lint 0 errors (924 warnings); vitest 767 passed, 5 skipped (772, 48 files); check:palette ok; build; Playwright (CI=1, 2 workers, full) 303 passed, 1 skipped, 0 failed (304).
- **MacBook:** no picture baselines added or changed.

## Skull base dissection, milestone 6 fix batch 3 follow-up: the owner's decisions of 17 Dec and the craniocervical labels seen (desktop, 2026-12-17)
- **Branch:** `fix/dissection-m6`, two more local commits on b8bab78 (source and tests; built site and this note); not pushed, no pull request. PR text: `.claude/dissection-module/M6-PR-BODY.txt` (updated).
- **The owner, 17 Dec 2026 (`M6-DECISIONS.txt`):** V2's left Kawase note approved as drafted; the clinoidectomy outline's 40 mm reach kept; the skull base module's structure name "Mandibular nerve (V3)" kept (full name first). This corrects batch 3's section below (V2 was "awaiting the owner", the name was listed for batch 2; both corrected there too) and the open items of batch 1's section further down. Status also updated in the `FROM_ABOVE_NOTE` comment (`src/ui/dissection-atlas.ts`), `M6-PR-BODY.txt` and `M6-FIX3-REPORT.txt`.
- **Abbreviation test over generated texts:** still skipped with TODO(A8) (the pipeline's bare 'V3' in the Kawase rhomboid's and guide's derivations, 5 strings); its pattern now allows the kept name: `/(?<!Mandibular nerve \()\bV3\b(?! segment of the vertebral artery)/`.
- **Labels (V3 follow-up):** on far lateral step 1, left, the artery's label dot sat on its end behind the dural sac (the viewer's pick there gave the dural sac). `Viewer.anchorFor(id, near, seen)`: for the plan's `labelNear` ids (the artery and C1) the nearest vertex that the step's own view (the camera the preset framed) shows, by the viewer's pick at the dot and 4 px round it; kept until restyle, the framed view or the stage size changes (about 1 ms per structure). Opt-in: no other section passes `seen`. Measured at 1280x800: 16 of 16 labels have their own structure under the dot and its 2 px rim (before: 15 under the centre, 13 with the rim); the dots moved 6.5 px (artery, step 1 L), 9.0 (artery, 2 R), 10.5 (artery, 2 L), 3.9 (C1, 1 L), none else. The e2e test now also checks the pick at each dot (centre and rim) and the count (16); it fails on b8bab78's build.
- **Runs (this desktop):** tsc clean; lint 0 errors (924 warnings, as on b8bab78); vitest 767 passed, 5 skipped (772, 48 files); check:palette ok; build; Playwright (CI=1, 2 workers, full) 303 passed, 1 skipped, 0 failed (304), no retries.
- **MacBook:** no picture baselines added or changed.
- **Details:** `.claude/dissection-module/M6-FIX3-REPORT.txt`, section FOLLOW-UP; pictures `m6-fix3-pics/followup-ccj-seen-*`.

## Skull base dissection, milestone 6 fix batch 3: the owner's accepted wording and batch 1's minor findings (desktop, 2026-12-17)
- **Branch:** `fix/dissection-m6`, three more local commits on batch 1's seven (wording; minor fixes and tests; built site and this note); not pushed, no pull request. PR text for batches 1 and 3: `.claude/dissection-module/M6-PR-BODY.txt`.
- **Wording (the review's drafts word for word, `M6-DECISIONS.txt`):** A2, A4 (option added, the limit stays sourced), A5 (trochlear nerve and V1 at risk at clinoidectomy step 2, in its Find), A6, A7 (lab), A9, A11, A12, A13 (draft B, lab), B2 (card marks by kind: `dxKindOf` in `src/dissection/bone.ts`, `COPY_NOTE` / `PIECE_NOTE`), B3 (and "not in this model" everywhere the module said "the model has no dura"), B4, B5, B6 (steps 4-6; step 3 qualified in words of the draft), B8, D12 (fold retitled; step 1 Not shown line). A14 and A16 kept.
- **Minor fixes:** V1 (dark print: `color-scheme: light` on the steps' page; the white-sheet rules no longer match the module's Sources and Credits pages), R2 (`page: dx` / `@page dx { margin: 10mm }`; other sections 12 mm as on origin/main, measured identical), R1 (`wideRadius` only with the table display; planKey; the viewer re-frames when the wide framing comes or goes with a plan), R3, V2 (applied; approved by the owner on 17 Dec 2026), V3 (far lateral steps 1-2: the artery and C1 labelled at their point nearest the framing centre, `labelNear`, `CCJ_LABEL_NEAR`).
- **Left for batch 2 (pipeline / CT rechecks):** B1, B9, A1, A8, A15, B7, C7, D13. (Corrected 17 Dec: the name "Mandibular nerve (V3)" in sbv3-manifest is not a batch 2 item; the owner keeps it, full name first.)
- **For the owner:** Kawase step 3's qualified meatus line (V2's note wording: approved on 17 Dec 2026); clinoidectomy step 2's camera now frames the nerves at risk with the ridge (side effect of A5).
- **Runs (this desktop):** tsc clean; lint 0 errors (924 warnings; the files this batch changed have the same counts as before); vitest 767 passed, 5 skipped (772, 48 files); check:palette ok; build; Playwright (CI=1, 2 workers, full) 303 passed, 1 skipped, 0 failed (304), no retries. The five new or changed browser tests fail on batch 1's built site, as they should.
- **MacBook:** no picture baselines added or changed (the dissection page has none; the viewer change re-frames nothing outside the dissection's table display).
- **Details:** `.claude/dissection-module/M6-FIX3-REPORT.txt`; pictures in `m6-fix3-pics/`.

## Skull base dissection, milestone 6 fix batch 1: the review's code, UI and test fixes (desktop, 2026-12-16)
- **Branch:** `fix/dissection-m6` from `origin/main` (bc3e736, PR 96 merged); seven local commits (viewer; shared header and labels; dissection fixes; print; tests; What changed; built site and this note); not pushed, no pull request.
- **Fixed (ids from `.claude/dissection-module/M6-REVIEW.txt`):** MOD-1 (a piece and its "bone removed" twin load one file: the viewer now gives each its own object, so Previous across a stage draws the bone again), MOD-3 (the clinoidectomy frames the side's own clinoid), MOD-5 (the legend's eye on "To be removed" turns only the outline off: hidden id `dx_to_remove_outline`), MOD-8 (S does nothing on the craniocervical steps, c=aim dropped there), MOD-6 (the entry page is the default approach's overview), MOD-7 (unknown approach: overview; st digits only), FAR-9 (comment), UI-13 (printed Sources include the options' papers); UI-1 (the clinoidectomy's next stage outlined with a 40 mm reach, `Approach.toRemoveReachMm`; on the left Kawase steps 1-4 the rhomboid lies under the bone below the window, so the note and legend say it shows with Calvarium removed, `toRemoveFromAbove`), UI-3 (short "Dissection" chip on phones, Sources and Credits at the top of the panel), UI-4 and MOD-4 (arrows at the table after a toolbar click; focus back on the rebuilt control), UI-2 (labels drawn with proportional figures, as measured), UI-5 (`.btn:disabled` dimmed), UI-6 and UI-7 (white print sheet, entry page prints its list, 8.5 pt and 10 mm margins: Kawase on one Letter page), UI-10 (nerves and vessels labelled at their point nearest the step's region), UI-11 (two-line labels, names not shortened), UI-12 (Kawase steps 1-4 frame the middle fossa on a wide, short stage; `ScenePlan.wideRadius`, re-framed when the table display widens the stage); KAW-2 (step 3's 'Arcuate eminence' is the bone over the superior semicircular canal), FAR-1 ('Fig. 9A, 9B'); MOD-11 tests.
- **Not changed:** any clinical or anatomical wording (A1, A2, A4-A9, A11-A16, B1-B9, D12, D13 wait for the owner); the pipeline; generated files. The abbreviation test over generated texts is skipped with TODO(A8).
- **For the owner:** the left Kawase note's wording (UI text); the skull base module's name "Mandibular nerve (V3)" is the card title when the nerve is selected on this page; MOD-2's card mark.
- **What changed:** the owner's entry for PR 96 and `[96, '2026-12-16']` in MERGED. None yet for this branch's own PR.
- **Runs (this desktop):** tsc clean; lint 0 errors (900 warnings); vitest 763 passed, 5 skipped (768, 48 files); check:palette ok; build; Playwright (CI=1, 2 workers, full) 301 passed, 1 skipped, 0 failed (302).
- **Shared code:** every section's 3D labels with a digit are 1-2 px narrower (proportional figures); every disabled `.btn` is dimmed (the skull base tours' first Previous). The other viewer changes are opt-in and used by the dissection only.
- **MacBook:** no picture baselines added or changed; baselines with a digit in a 3D label or a disabled `.btn` may differ by a few pixels.
- **Details:** `.claude/dissection-module/M6-FIX1-REPORT.txt`; pictures in `m6-fix1-pics/`.

## Skull base dissection, milestone 4: left side, bone in stages, landmark points (desktop, 2026-12-16)
- **Branch:** `feat/dissection-m4` rebased onto `fix/v3-rotundum` (d7040f7, pull request 95); local commits only; not pushed, no pull request.
- **Pipeline:** `pipeline/skullbase_v3_dissection.py` (masks, meshes, landmarks, then `node pipeline/compress.mjs dissection` and `bytes`) writes `public/assets/dissection/*.glb` (45 files, 8.85 MB, gzip 6.55 MB) and `src/data/generated/dissection-manifest.json`. The skull base module's files are not rebuilt or changed (v3 finalize 1432/1432, its files untouched). `skullbase_v3_approach.py` only gained a side (`Skull.side`, `Skull.mirror`, `own()`) and two extra returned masks; its right-side cuts are identical to before (checked mask for mask against HEAD).
- **Left side:** cut on the grid seen in a frame reflected left to right, with the left's own landmarks, sinuses and nerves (not mirrored). The fitted model's points that exist only on the right (pterion, occipital condyle) are located on this CT by rule for the left. Finding: the shipped right pterional craniotomy takes four of its points (zygomatic process, supraorbital notch, foramen spinosum, clinoid direction) from the fitted model's left points reflected (`S.lm` takes abs(x)).
- **Stages (both sides):** clinoidectomy craniotomy / ridge / optic canal roof / clinoid with optic strut; Kawase craniotomy / rhomboid; retrosigmoid craniotomy (right shares the skull base module's pieces); far lateral retrosigmoid craniotomy / extension to the foramen magnum, the condyle's posterior third as an outline only. Steps wired to them (`Step.bone` is a stage id); `src/dissection/bone.ts` reads the manifest; `scene.ts` draws the side's copies and stages.
- **Points:** optic strut and the clinoid's anterior and lateral roots, hiatus of the greater petrosal nerve, trigeminal impression, porus trigeminus, petrous ridge, Dorello's canal, mastoid tip, occipital condyle, jugular tubercle (both sides). Checked: no interclinoid bridge, no caroticoclinoid foramen. Not placed: superior nuchal line, asterion; mastoid emissary foramen and posterior condylar canal not seen.
- **Wording:** all new card wording is a draft for the owner: `.claude/dissection-module/M4-REPORT.txt`.
- **What changed:** the entry for pull request 95 (the foramen rotundum fix) was added to src/data/changelog.ts and tests/unit/changelog.test.ts, and dist was rebuilt; the branch was rebased onto origin/main (0b79b5b) after pull request 95 merged. Playwright after that: 293 passed, 1 skipped, 0 failed.
- **Runs (this desktop, after the rebase):** v3 finalize 1432/1432 (before it; no model file changed in the base); tsc clean; lint 0 errors (873 warnings); vitest 754 passed, 4 skipped (758, 48 files); build; Playwright (CI=1, 2 workers, full) 293 passed, 1 skipped, 0 failed (294). A second full pipeline run gave byte-identical meshes.
- **MacBook:** no picture baselines added or changed (the dissection page has none; no skull base view changed).

## Foramen rotundum: V2 and VI kept off the sphenoid sinus (desktop, 2026-12-16)
- **Branch:** `fix/v3-rotundum` from `origin/fix/v3-meatal-nerves` (PR 94, merged 16 Dec); two local commits; not pushed, no pull request.
- **What:** the two hole-like patches beside the right foramen rotundum (the owner's photo) were the nerve carve opening the sphenoid sinus's thin lateral wall: V2's points on the cavernous sinus's wall plane lay in the sinus air (R y 8-13, L y 7-11.5), VI's forward run cut the right wall (y 6-13). `skullbase_v3_cavernous.py`: V2 is now the least-cost path through the CT from the ganglion to the rotundum landmark (never within 1 mm of air, `V2_CLEAR_MM` 1.5, drawing choice); VI's run from beside the carotid to the fissure is kept 0.6 mm off bone and 1 mm off air (`keep_clear`). V2 moved up to 4.5 (R) / 4.9 (L) mm, VI up to 1.9 / 0.6 mm; landmarks, ganglion and the routes beyond the channel unchanged.
- **Guard:** `skullbase_v3_skull.clear_courses` also keeps the carve 1 mm off air the CT shows (below -400 HU). It bites only on V2 (R 106 voxels at the channel's mouth / pterygopalatine fossa, L 8); V2 R keeps 4.8 % of its surface shallowly in bone there (none deeper than 0.25 mm).
- **Result:** the right slot (B) and bore (C) and a left twin of C are gone; the rotundum channel stays open on both sides.
- **V2 and the cavernous sinus wall (owner's follow-up):** putting V2 in the drawn lateral wall would need the sinus to reach 6-10 mm from the carotid (its rule: 5.5 mm) as a sub-millimetre sheet, so the model is unchanged; V2's card now says it is drawn along the bone, clear of the sphenoid sinus, lateral to the cavernous sinus as drawn and not in its wall, and the walls card adds "On this model V2 is drawn outside the wall." Measurements: REPORT-2.txt, section WALL.
- **What changed:** PR 94's entry (owner's wording) and `[94, '2026-12-16']` added. None yet for this branch's own PR.
- **Runs (this desktop):** v3 finalize 1432/1432; vitest 748 passed, 4 skipped (752, 48 files); tsc clean; lint 0 errors (873 warnings); build; Playwright (CI=1, 2 workers) 292 passed, 1 skipped, 0 failed (293). Vascular finalize run only to refresh the skull bones' byte counts; it fails with the known "Deep middle cerebral vein L" timing check.
- **MacBook:** every skullv3-* baseline showing bone changes (all bones re-meshed), most visibly the cavernous/endonasal views (V2, VI, two triangles), Knosp 3B/4 and the petroclival meningioma.
- **Details:** `.claude/fable-jobs-2026-12-07/reset/rotundum/REPORT-2.txt`.

## VII/VIII through the internal acoustic meatus: ready to push (desktop, 2026-12-16)
- **Branch:** `fix/v3-meatal-nerves`, rebased on `origin/main` after PR 93; not pushed, no pull request yet (the owner said yes to pushing).
- **What it is:** the item "Nerves in the internal acoustic meatus (VII, VIII)" is gone; VII and VIII are drawn through the meatus at Reimann 2024's calibres, VIII dividing into cochlear and vestibular nerves; the drawn canal widened to the CT's bone mask (every v3 bone re-meshed, the craniotomies re-cut). The Koos band was ended by the owner: the Koos II-IV copies of VII keep their undisplaced meatal course and their card says so (written by `skullbase_v3_tumours.py`; a re-run reproduces the build byte for byte). The inner-ear and temporal views' descriptions name the vestibulocochlear nerve.
- **Dissection:** Kawase steps 4 and 5 put the facial and vestibulocochlear nerves at risk (one find entry, as step 6); the meatus' entry is its points only. The far lateral steps and `src/dissection/ccj.ts` use no id this branch changes.
- **What changed:** the entry owed for PR 93 added (owner's wording), `[93, '2026-12-16']` in MERGED. None yet for this branch's own PR.
- **Vascular finalize:** fails on this worktree's older vascular build (8 Dec), on main too; passes with the current one (ccf-join's). Not this branch.
- **Runs (this desktop):** finalize 1432/1432; tsc clean; lint 0 errors (873 warnings); vitest 748 passed, 4 skipped (752, 48 files); build; Playwright (CI=1, 2 workers) 292 passed, 1 skipped, 0 failed (293).
- **MacBook:** the skullv3-* baselines change except veins and knosp-3b (21 compared differ; transsylvian-open and interhemispheric-retracted not reached, likely too). The dissection page has no picture tests. Details: `.claude/fable-jobs-2026-12-07/reset/cn78-build/REPORT.txt`.

## Skull base dissection, milestone 5: far lateral steps 1 and 2 on the craniocervical model (desktop, 2026-12-16)
- **Branch:** `feat/dissection-m5` from `origin/main` (PR 92 merged); two local commits (source+data+tests; built site and this note); not pushed, no pull request.
- **What:** far lateral steps 1 and 2 draw the Spine module's craniocervical model (VerSe sub-gl090, its own frame, not registered) as a scene of their own (`Step.scene = 'ccj'`, `src/dissection/ccj.ts`, `ccjPlan()` in `src/dissection/scene.ts`); steps 3-7 unchanged. No change to `src/viewer/`.
- **Artery:** the V3 segment drawn by rule, both sides: `pipeline/spine_ccj.py --artery` (then `node pipeline/compress.mjs spine sp_ccj_vertebral_artery.glb` and `--artery-bytes`) writes only `public/assets/spine/sp_ccj_vertebral_artery.glb` and `src/data/generated/dissection-ccj.json`; the Spine module's own files are untouched. Re-run gives identical files. Width 4 mm, not to scale, `TODO(verify)` (no paper gives the calibre).
- **Card:** a "Drawn by rule" block with the course (Payman 2022, Sevgi 2026; quotes script-checked), the CT line, new Not shown lists; Sources and Credits paragraphs. All wording is a draft for the owner: `.claude/dissection-module/M5-REPORT.txt`.
- **What changed:** the owner's entry for PR 92 added (section `dissection`), `[92, '2026-12-15']` in MERGED.
- **Runs (this desktop):** tsc clean; lint 0 errors (873 warnings); vitest 744 passed, 4 skipped (748, 47 files); check:palette ok; build; Playwright (CI=1, 2 workers, full run) 292 passed, 1 skipped, 0 failed (293).
- **Owner's decision (16 Dec):** the V3 segment is at risk on far lateral step 1 too (warning style); tests updated; vitest 744 passed, 4 skipped; Playwright full run 292 passed, 1 skipped, 0 failed.
- **MacBook:** no picture baselines added or changed.

## Skull base dissection, milestone 3 additions (desktop, 2026-12-15, after the owner's decisions)
- **Branch:** `feat/dissection-m3`, six local commits (the two of milestone 3, source+tests, built site, drop-the-angle source+tests, built site and handoff); not pushed, no pull request.
- **Calvarium removed:** one button for the two supine approaches (clinoidectomy, Kawase), `cv=1` in the link, a history entry, also at the table (the toolbar group has `dx-keep`). It opens the vault at `CALVARIUM_CUT_MM` = 32 mm (`src/dissection/scene.ts`, the comment there gives the measured heights: orbital roof crest 29.6 mm, greater wing 25.1 mm, clinoid 8.6 mm, lesser wing 17.0 mm, petrous ridge below 0 mm), hides brain, brainstem and cerebellum, and puts the camera above (`aboveAim`: 140 mm up, a little behind, no sideways offset, front of the head up on the screen). It replaces "Specimen" and "From above" for the supine approaches; the prone ones keep "Specimen" (sp=1) and "From inside". Key S toggles whichever the approach has. An older supine link with sp=1 opens the calvarium view (`sanitize` in `src/dissection-main.ts`); cv=1 on a prone approach is dropped. Step highlights, warning style and the "to be removed" outline are kept. Pictures: `.claude/dissection-module/m3-pics/calvarium-*.png`.
- **Wording:** "V3 segment of the vertebral artery" in the far lateral steps 1 and 2 (owner's phrase); the wording test in `tests/unit/dissection.test.ts` still rejects any other "V3".
- **Kawase angle (computed, then dropped):** recomputed with both lines projected onto the horizontal plane (the paper, Nguyen HD 2026 Table 4, measured in that plane too): 34 deg right, 37 deg left, below the paper's whole range for GSPN-IAC (42.44 to 95.18 deg, mean 61.37 +/- 10.75), from a nerve line drawn by rule. The owner said drop it if it does not work, so the card, `onModel`, `gspnMeatusAngle`/`gspnMeatusPoints`, the series constant and the tests are removed; nothing replaces it. Step 3 and 4 text still cites the paper's 60 deg estimate as before.
- **What changed:** entry for PR 91 added; `[91, '2026-12-15']` in the test's MERGED map. No entry for the next pull request (the owner's PR for these additions): it is owed once its number is known.
- **For the next job (the VII/VIII branch):** the VII/VIII branch removes the item "Nerves in the internal acoustic meatus (VII, VIII)"; the Kawase steps' at-risk list names it and must be changed to the facial and vestibulocochlear nerves there.
- **Runs (this desktop):** tsc clean; lint 0 errors (873 warnings); vitest 744 passed, 4 skipped (748, 47 files); check:palette ok; build; Playwright (CI=1, 2 workers, full run after the angle was dropped) 291 passed, 1 skipped, 0 failed (292)
- **MacBook:** no picture baselines should change (no existing view changed; the dissection page has no picture tests).

## Skull base dissection, milestone 3: all four approaches, right side (desktop, 2026-12-15)
- **Branch:** `feat/dissection-m3`, rebased on `origin/main` after PR 91 merged (same tree as feat/dissection-m2). Two local commits; not pushed, no pull request.
- **What:** the extradural anterior clinoidectomy (`src/dissection/steps/clinoidectomy.ts`, 6 steps), the Kawase anterior petrosectomy (`kawase.ts`, 6) and the far lateral approach (`farlateral.ts`, 7) beside the retrosigmoid: 25 steps in the prompt's order, links `dissection/#/atlas?a=clinoidectomy|kawase|retrosigmoid|farlateral&st=n&h=R|L`. `dissection/` with no approach is an entry page listing them by station.
- **Owner's decisions applied:** no `question` field anywhere; no retrosigmoid endpoint; partly supported, contradicted, "needs a source" and lab sentences are the lab's own text (no reference); what papers do differently is under "Optional" with its paper.
- **3D:** bone stages on the shipped pieces only (`BoneStage` before / removed / clinoid; clinoid piece removed at clinoidectomy step 5, Kawase's single piece at step 5, far lateral piece at step 3); "From above" (supine) / "From inside" (prone); the "to be removed" outline is now depth-tested 15 mm nearer the camera (`outlineMaterial(..., nearerMm)`) so it no longer shows through the skull.
- **On this model:** the angle card of Kawase steps 3-4 was removed again (see the additions section above).
- **Open for the owner:** "V3 segment of the vertebral artery" is written "horizontal segment" because the wording test forbids "V3"; the far lateral piece includes the posterior third of the condyle. All in `.claude/dissection-module/M3-REPORT.txt`.
- **Runs (this desktop):** tsc clean; lint 0 errors (872 warnings); vitest 743 passed, 4 skipped (747, 47 files); check:palette ok; build; Playwright (CI=1, 2 workers) 286 passed, 1 skipped, 0 failed (287).
- **MacBook:** no new picture baselines; none should change (the outline change acts only on the dissection page).

## Skull base dissection, milestone 2: at the table, history, outline, print (desktop, 2026-12-15)
- **Branch:** `feat/dissection-m2`, rebased on `origin/main` after PR 90 merged (15 Dec); only milestone 2's commits remain.
- **Owner's changes, 15 Dec:** the "Lab rule" mark is gone from every display (read-through, table, print, Sources page); the lab's own sentences are the step's default text with no mark (`kind` stays in the data and tests). What a paper does beyond the lab's default (`options`) shows under "Optional" with its reference: read-through, table display (large type after Limits, short reference label), print. Offline is deferred by the owner (measured only: retrosigmoid 58 files 9.24 MB; all four approaches about 95 files 15.1 MB).
- **What changed:** the entry owed for PR 90 is added (`section: 'site'`, kind addition, the owner's wording) with `[90, '2026-12-15']` in MERGED; none owed for this branch's own PR yet.
- **At the table:** `t=1` in the link (`dissection/#/atlas?a=retrosigmoid&st=3&h=R&t=1`), toolbar button "At the table" / "Read through" (key T). Large step text, a bottom bar with Previous / Right-Left / Next (64 px), arrows and a swipe on the text move steps, Screen Wake Lock (`src/dissection/wakelock.ts`) with one line where the browser refuses. CSS under `body[data-dxtable]` in `src/styles.css`.
- **History:** `SectionConfig.historyFields` + `historyView()` in `src/ui/section.ts`; only the dissection uses it (approach, step, hemi, specimen, table). Other sections unchanged (unit + e2e tests).
- **"To be removed":** `ScenePlan.toRemove` (viewer: stencil-masked band, depth test off, drawn while the piece is hidden); palette token `sbToRemove` (light #540A5C, dark #B81476). Retrosigmoid steps 1-3 outline the opening of step 4.
- **Print:** `.dx-print`, built from the step data; one A4 page portrait or landscape for the retrosigmoid.
- **Offline:** measured only (no service worker): retrosigmoid 58 files 9.24 MB; all four approaches about 95 files 15.1 MB. Details: `.claude/dissection-module/M2-REPORT.txt`.
- **Runs (this desktop):** tsc clean; lint 0 errors (872 warnings); vitest 728 passed, 4 skipped (732, 47 files); check:palette ok; build; Playwright (CI=1, 2 workers) 281 passed, 1 skipped, 0 failed (282).
- **MacBook:** no new picture baselines; none should change (the viewer change acts only with a plan's toRemove).
- **Not pushed, no pull request.**

## The Beta set of modules, with the skull base dissection in it (desktop, 2026-12-15)
- **What the Beta set is:** modules still being built, listed apart. `Section.beta?: boolean` in `src/brand.ts`; `sectionGroups()` there splits SECTIONS into main, alt and beta (a beta section is never in main). The home page shows a second group after the module cards and the Alternative versions, headed **Beta**, with the line "Modules still being built. Their content is incomplete and has not been fully reviewed."; the section menu lists the beta modules last under a "Beta" label; a beta module's own page shows a small "Beta" mark beside its name in the header chip (`.beta-mark`). The first member: "Skull base dissection" (`dissection/`, `public/assets/home/dissection.webp`).
- **How to move a module out of the Beta set:** delete `beta: true` from its entry in `SECTIONS` (and move the entry to where it belongs in the order, if it should not stay last). The home page, the menu and the header mark follow; the home smoke test (`tests/e2e/smoke.spec.ts`, "home page: sections ...") pins the main group's order, the Beta group and the card count, and `tests/unit/dissection.test.ts` ("the Beta set of modules") pins the groups: update both.
- **Credits and Sources:** the dissection page now has both (`src/ui/dissection-pages.ts`; page tabs Steps, Sources, Credits). Credits says the module reuses the skull base module's model and links to the skull base Credits; Sources lists the references the steps cite (`citedRefIds()`) and links to the skull base Sources. The home page's Credits links line derives from SECTIONS and now includes it. The link `#/sources` / `#/credits` is a bare page link.
- **Home picture:** `public/assets/home/dissection.webp` (960x600) is a Playwright screenshot of the retrosigmoid step 4, right side (`dissection/#/atlas?a=retrosigmoid&st=4&h=R`), 1280x800 at device scale 2, toolbar, legend, labels and compass hidden, cropped to the opening and converted with ImageMagick (`magick ... -quality 80`); the repo has no other tool for the home pictures. Script and steps: `.claude/dissection-module/beta-work/shot.mjs`.
- **What changed:** the entry owed for pull request 89 (the cisterns view) is added (`section: 'skullbase'`, kind addition) and `[89, '2026-12-14']` is in the test's MERGED map. The entry for PR 90 (the Beta set and the dissection module's first milestone) was added in the milestone 2 branch.
- **MacBook:** retake the home page pictures (the home page now has an eleventh card and a Beta heading). No other baseline should change.
- **Runs (this desktop):** tsc clean; lint 0 errors (847 warnings); vitest 719 passed, 4 skipped (723, 46 files); check:palette ok; build; Playwright (CI=1, 2 workers) 272 passed, 1 skipped, 0 failed (273). The pinned list of the section menu in smoke.spec.ts (skull base v1 Sources test) was extended by the new module, not loosened.
- **Not pushed, no pull request** from this session (the orchestrator pushes).

## Skull base dissection, milestone 1: the retrosigmoid approach (desktop, 2026-12-15)
- **What:** a new page `dissection/` (not linked from the home page, menu, Credits, Sources or "What changed" yet: milestone 6). The retrosigmoid approach as six steps of data (`src/dissection/steps/retrosigmoid.ts`), an overview and a step view on the skull base model v3 with the shared viewer: the step's landmarks highlighted and labelled, the rest dimmed; structures at risk in one warning style (`ScenePlan.warn`, token `sbAtRisk`) that shows through bone; specimen display (`sp=1`: vault cut at FLOOR_CUT_MM, brain hidden); "From inside" camera. Right side on the shipped craniotomy; left uncut, with one line saying so.
- **Link:** `dissection/#/atlas?a=retrosigmoid&st=1..6&h=R|L&sp=1`.
- **Report for the owner:** `.claude/dissection-module/M1-REPORT.txt` (every shipped sentence, open questions: no endpoint and no questions for this approach in the lab programme; no "to be removed" outline yet).
- **Runs (this desktop):** tsc clean; lint 0 errors (847 warnings); vitest 715 passed, 4 skipped (719, 46 files); check:palette ok; build; Playwright (CI=1, 2 workers) 271 passed, 1 skipped, 0 failed (272).
- **MacBook:** no new picture baselines (the new e2e test has no pictures). No skull base picture should change (the viewer change acts only with a plan's warn list).
- **Not pushed, no pull request** (owner's word needed).

## Skull base: three cisterns from the CT (desktop, 2026-12-14)
- **What:** a new, hidden-by-default "Cisterns" view on the default model (v3): the suprasellar, interpeduncular and prepontine cisterns, drawn where this patient's CT shows fluid (1 mm blur, under 20 HU, inside the cranial cavity and outside bone, vessels, nerves and the fitted brain and brainstem). Their borders with one another are rules chosen by the owner, each stated on its card; the traced third-ventricle floor was dropped, and the suprasellar top is where the fluid ends, capped by a plane at the chiasm's CT height (15.48 mm). Each card lists what was measured running through it (a structure counts where at least half of a ring of 12 points, 1 mm outside its centre line, lies in the cistern). The Sources page has a "The cisterns view" paragraph (owner-approved wording).
- **Volumes (mesh ml):** suprasellar 0.279, interpeduncular 0.472, prepontine 1.210. Finalize 1398/1398.
- **Where:** `pipeline/skullbase_v3_cisterns.py` (output `src/data/generated/sbv3-cisterns.json`, three cs_*.glb); cards in `src/skullbase/cisterns-text.ts`; reader and checks in `src/skullbase/cisterns.ts`; test `tests/unit/skullbase-cisterns.test.ts`.
- **Left out (on purpose):** fluid above the cap 0.114 ml (of it the pool in front of y 3, 0.068 ml); fluid between the ICA inner walls and the anterior clinoids 0.115 ml (the carotid cistern); the lamina terminalis cistern.
- **Runs (this desktop, after rebase onto main with PR 88):** tsc clean; lint 0 errors (834 warnings); vitest 695 passed, 4 skipped, 0 failed (699, 45 files); build; Playwright (CI=1, 2 workers) 267 passed, 1 skipped, 0 failed (268).
- **MacBook:** no new picture baselines: smoke.spec.ts has no cisterns picture. The view was not added to the picture tests.
- **Open follow-up:** the trochlear nerve's course in front of the upper pons is a separate job.
- **Not checked:** card layout, dark theme and phone width were read as text only.
- **"What changed":** PR 88's entry and MERGED row are in this branch; this branch's own entry and MERGED row are owed in the next pull request. Draft: "Skull base: three cisterns (suprasellar, interpeduncular and prepontine) are drawn where this patient’s CT shows fluid, in a new Cisterns view; their borders with one another are stated rules, and each card lists what was measured running through it."

## Skull base: the brain herniation view shelved (desktop, 2026-12-14)
- **Decision:** the owner's ("I'd rather have none than a few"): the uncal and subfalcine views could not be drawn convincingly, so the whole brain herniation view (the tonsillar one included) is shelved.
- **The switch:** the constant `HERNIATION_SHELVED` in `src/skullbase/herniation-text.ts`. Setting it to `false` brings the tonsillar view back.
- **Stays in the repo:** the code, the pipeline step, the six herniation meshes (917,576 bytes, still shipped in dist but not fetched), and the tests, which skip through the constant.
- **Untouched:** the spine's disc herniation.
- **Visible changes:** the help dialog loses its two herniation rows; the Sources page no longer shows the herniation section and its 15 references.
- **Runs (this desktop):** tsc clean; lint 0 errors (833 warnings, as before); vitest 687 passed, 4 skipped (691, 44 files); build; Playwright (CI=1, 2 workers) 267 passed, 1 skipped, 0 failed (268).
- **MacBook:** the `skullv3-herniation_tonsillar.png` baseline (smoke.spec.ts, the skull base v3 pictures) is now skipped: no retake needed.
- **"What changed":** PR 87's entry and MERGED row are in this branch; this branch's own entry and MERGED row are owed in the next pull request after it merges.

## Skull base v1: the cerebellar arteries as round tubes; tumours keep exactly clear (desktop, 2026-12-14)
- **What:** `skullbase_v1_pfossa.py` routes the superior, anterior inferior and posterior inferior cerebellar arteries with `vessel_route.py` on Z-Anatomy's own lines after the cerebellum's clearance and sweeps round tubes (the 8 base pf_*.glb are unchanged). `skullbase_v1_vessels.py` carries their rings whole; `skullbase_v3_tumours.ring_push` moves their Koos copies ring by ring.
- **Exact channel:** v1's tumour masks cut the 0.4 mm keep-clear channel exactly (`Grid.artery_clearance`): from centre lines (carotids, the three re-drawn arteries) or mesh surfaces (other arteries), at voxel centres. The old voxel channel left the resting tubes up to 0.75 mm inside Koos III/IV and the posterior meningiomas; now 0 vertices. The tumours step takes about 10 min (was 2.5).
- **Checks:** routed-course bounds (V1_ROUTE_*); copy count <= shipped (V1_LEFT_MAX 8/12/6) with a 3 mm buried-tube self-check (TM.check, vitest). Pending the owner: right PICA far-lateral branch starts 0.12 mm outside its parent (exception 0.15 mm in V1_ROUTE_EXCEPT).
- **Junction measure** unchanged (the old one passes). Baselines: retake skull-arteries on the MacBook (maybe floor / near-*).
- **Volumes (ml, shipped -> new):** Koos I 0.15 -> 0.15; II 0.36 -> 0.35; III 5.65 -> 5.62; IV 13.74 -> 13.68. Meningiomas: olfactory 9.57 -> 9.45; tuberculum 1.42 -> 1.41; petroclival 8.28 -> 8.17; foramen magnum 11.43 -> 11.37. Knosp 0 1.11 -> 1.11; 1 1.21 -> 1.20; 2 1.24 -> 1.24; 3A 1.45 -> 1.45 (all still grade as drawn).
- **Runs:** finalize 743/743; tsc clean; lint 0 errors; vitest 690/690 (44 files); Playwright 268 passed, 0 failed, 0 skipped (CI=1, 2 workers).
- **Not checked:** no pictures were taken of the changed views (look at the posterior fossa arteries and the Koos III/IV views before relying on them); the vagus nerve's Koos IV copy has 51 vertices left inside (40 before; no check bounds nerve copies); v3 was not rebuilt (its code path is unchanged by reading).
- **"What changed":** PR 86's entry and MERGED row are in this branch; this branch's own entry (draft in NOTES-3.txt) is owed after it merges.

## Brainstem: the posterior cerebral artery round the crus (desktop, 2026-12-12)
After the peduncle refit (PR 85) the brainstem view's PCA lay up to 1.7 mm inside the crus (build field 1.75/1.70 mm,
exact 1.65; 101-102 of 1892 tube vertices per side) and 0.5 mm in the midbrain at a branch end.
- **The fix (`pipeline/brainstem_build.py`):** `SolidField` (six halves + crus, 0.25 mm signed distance), `route_runs` /
  `lift_clear` for `ROUTED_ARTERIES` (the PCA only): the skull base's clearance (vessel_route.PATH_MM, tube 0.3 mm off)
  with its net's Gaussian moves (NET_SIGMA_MM, NET_STEP_MM), cap `LIFT_CAP_MM` 3.0, each run's start held. Largest
  centre-line move 2.1 mm (P2 just behind the PComA junction), trunk 1.6 mm round the crus. Router.clear was tried and
  rejected: kinked (21 deg/mm median vs the model's 4).
- **The check:** `fit.arteriesInSolids` in the manifest; `validate()` PCA <= 0.1 mm (`ARTERY_IN_MM`), others <= 1.25
  (`ARTERY_IN_OTHER_MM`); fails without the fix (1.75/1.70). vitest: mesh-checks "the arteries run outside the brainstem"
  (exact depth, new `insideMask` in tests/unit/glb.ts) and brainstem.test.ts.
- **Left:** basilar 0.69, vertebrals 0.71, SCA 0.77, AICA 1.06 mm into the pons (older; moving them would move origins on
  the basilar: a decision). The acoustic radiation's 10.5 mm MGB edge is hand-set in config.py (build now 10.3).
  The PCA card's wording is unchanged (draft in the job's REPORT.txt).
- **Baselines:** brainstem-arteries (and possibly sez_midbrain/pons/medulla, which show arteries as context).
- **Runs:** build checks 371/371; tsc, lint 0 errors, vitest 688 passed in 44 files, build, Playwright (CI=1) 268 passed, 0 failed, 0 skipped.
- **"What changed":** PR 85's entry and `MERGED` row are in this branch; this branch's own entry (draft in the job's REPORT.txt) is owed after it merges.
- **MacBook:** retake `brainstem-arteries`; check `brainstem-sez-midbrain`, `-pons`, `-medulla` (already on PR 85's retake list).

## Brainstem: the cerebral peduncles fitted with the brainstem (desktop, 2026-12-12)

`brainstem_fit.py` fitted the six halves only. The midbrain's face buried under the crus (base of the peduncle) was
pulled out to the template's lateral surface, and the unfitted crus then carried 5-9 mm into the ambient cistern: the
midbrain with the crus measured 53.5 mm wide at z -14 where the template is about 37-38 mm; the crus edge lay +4.8 to
+8.7 mm outside the template's lateral surface (9 rows), and 34.8 % of the crus solid lay in fluid.

- **The fix (`pipeline/brainstem_fit.py`):** the crus joins the fit's source points, and the buried midbrain face
  (within `BURIED_MM` = 1.0 mm of the crus, or inside it) leaves them. After: 40.0 mm at z -14 (the trial also gave 40.0), crus
  edge -3.0 to +1.4 mm from the template's surface (8 good rows; one row is a template artefact), crus solid in fluid
  7.3 %. Fit scale 1.05 to 1.039, rotation 7.8 to 8.0 deg, matched 0.48 to 0.50, median 0.64 to 0.61 mm, p90 1.94 to
  1.86 mm.
- **The width rule (`wall_check`):** widths are read on one row from the section's segments (`section_segments`,
  `row_width`), on the nearest row within 2 mm (`WIDTH_ROW_SEARCH_MM`) where the template has fluid on both sides;
  otherwise the level fails. The six halves keep the pons and medulla levels; the midbrain level is replaced by the
  drawn outline (six halves plus surface features, the crus among them) at z -12, -14 and -16 (`drawnWidths` in the
  manifest, the same 0.8-1.25 bounds). After: 39.8/42.0, 38.4/37.0, 36.6/36.8 mm (model/template).
- **Provisional:** the tract check counts the crus as part of the brainstem (`tract_surface`); without it
  `bs_t_stt` R lay 5.5 mm outside the fitted brainstem (limit 5.0; before 4.2), with the crus 4.77 mm (the
  orchestrator's choice, for the owner to confirm).
- **Decided by the orchestrator, not the owner:** the line rule for widths (above), and replacing the six-halves
  midbrain level by the drawn outline (the repaired six-halves midbrain is 24.8 mm against the template's 51.8, where
  the buried face is now a few large flat triangles; the old check would fail on a sampling artefact).
- **What changed in the files:** 58 changed GLBs recompressed under `public/assets/brainstem/` (14 AAN and tract GLBs
  came out byte-identical and were left), both `bs-manifest.json` files, `bs-zones.json`, the Sources page figure for
  the midbrain (`src/ui/brainstem-pages.ts`), and the schema (`drawnWidths`). Build checks 357/357.
- **What moved:** crus median 2.5 / max 7.2 mm; the midbrain's buried face up to 6.7; the posterior cerebral artery up
  to 4.9 where it rounds the peduncle; the perioculomotor and lateral mesencephalic sulcus zones 2.1-2.5 median; the
  medial geniculate body median 0.84 / max 2.5; every other mesh 1.8 mm or less. Seven nerves (III, IV, V, VII, IX,
  XI, XII) and five arteries (PCA, SCA, AICA, PICA, PComA) were redrawn.
- **Figures shown that change:** the Sources page's widths sentence (now "midbrain with the base of the peduncle at
  z -14 mm, 38.4 against 37.0 mm; pons 37.1 against 36.0 and 41.5 against 41.0; medulla 20.3 against 17.0"; the pons
  and medulla figures also move with the rule: on the OLD meshes the line rule gives midbrain 33.2 for 32.5, pons 37.1
  for 37.3 and 41.4 for 42.4, medulla 20.3 for 20.4) and its fit figures; the tract cards' inside shares (spinothalamic
  R 0.852 to 0.818, farthest 4.2 to 4.8 mm); on the zone cards the lateral mesencephalic sulcus length 10.1 to 8.9 mm
  and the oculomotor exit (6.9, -14.9, -19.5) to (5.9, -16.0, -19.1). The full list is in the job folder's REPORT.txt.
  The label "midbrain with the base of the peduncle" is a draft for the owner.
- **Left as it is** (logs in the job folder `.claude/fable-jobs-2026-12-07/reset/peduncle/`): the tracts section is
  not touched. The medial geniculate body's medial edge is now 10.30 mm from the midline (10.49 before); `config.py`
  holds 10.5 mm as that edge for the acoustic radiation's cut and the visible text says so; the radiation's medial end
  stays 2.0 mm or more from the body, before and after. The posterior cerebral artery lies up to 1.9 mm inside the
  crus where it rounds the peduncle (89 of 1887 vertices on a side; 107 of 1901 before the refit) and 0.7 mm inside the
  midbrain at one place: older than this job, not fixed. The pons still overlaps the infracollicular zone (5 of 22
  vertices per side, 8 before) and the olivary zone (5 of 1302, 7 of 1317 before). The anterolateral-sulcus zone still
  reads exactly 1.00 mm in the surface check. At z -10 the crus is a lateral piece only (its old front tips are gone):
  for the owner's eye. The macOS rendering was not checked.
- **Tests:** `tests/unit/mesh-checks.test.ts`, "is as wide as the template’s midbrain as drawn, the crus with it, as
  its manifest says" (new; the pons and medulla test now says three levels); `tests/unit/brainstem.test.ts` checks
  `widths` (3) and `drawnWidths` (3).
- **Baselines:** the MacBook must retake all ten brainstem pictures: `brainstem-arousal`, `brainstem-arteries`,
  `brainstem-cn-nuclei`, `brainstem-overview`, `brainstem-sez-all`, `brainstem-sez-floor`, `brainstem-sez-medulla`,
  `brainstem-sez-midbrain`, `brainstem-sez-pons`, `brainstem-tracts`.
- **Runs:** tsc, lint (0 errors), vitest 687 in 44 files, build; browser tests 268 passed, 0 failed, 0 skipped (CI=1).
- **"What changed":** this pull request adds pull request 84's entry (the owner's approved wording) and its `MERGED`
  row. Its own entry goes in after the merge; a draft for the owner (brainstem, correction): "The bases of the
  cerebral peduncles stood 5–9 mm out into the cisterns, making the midbrain about 54 mm wide; they are now fitted to
  the template with the rest of the brainstem (40 mm at the same level)."

## Brainstem: the floor's safe entry zones lie on the floor (desktop, 2026-12-12)

The suprafacial, infrafacial and median-sulcus zones of the brainstem's "safe entry zones" (the floor of the fourth
ventricle) were not all on the floor. Measured on the decoded shipped meshes: pieces lay on the front of the pons and
at the pontomedullary junction, and the infrafacial triangles were ragged islands. Share of vertices more than 3 mm
from the model's fourth ventricle: infrafacial 25 % (furthest 19.5 mm), median sulcus 9.4 % (22.8 mm), suprafacial
3.7 % (22.8 mm). Share facing forward: suprafacial 3.7 %, infrafacial 13.3 %, median sulcus 10.6 %.

- **The fix (`pipeline/brainstem_build.py`):** the three floor zones are cast against every face of the pons and
  medulla (the `every` option on `Surface._mesh`, `closest`, `cast`, `cast_many` and `area`; new `Surface.inside_mm`),
  not only the outer faces, where the halves' meeting faces took the casts onto the front of the pons. Chosen over
  telling the meeting faces apart by their distance to the other half, which gave the same two triangles but would
  also change `Surface.outer`, used by the nerve exits, the artery reach and every line zone. A guard keeps a
  floor-zone point within `FLOOR_REACH_MM` (2.5 mm) of the model's fourth ventricle; in the trial it removed nothing.
- **The build check:** `zone_surface_check` (constants `ZONE_OFF_SURFACE_MM`, `ZONE_FLOOR_FAR_MM`, `ZONE_PARTS`),
  returned by `safe_entry_zones`, written by `main` as `surfaceCheck` in `src/data/generated/bs-zones.json` and
  enforced by `validate()`: every zone vertex within 1 mm of the outer surface of the parts it is drawn on; every
  floor-zone vertex within 3 mm of the fourth ventricle and none facing forward. It fails on the shipped build and
  passes after the rebuild (355/355 checks). After: furthest floor vertex from the ventricle 1.54 mm (suprafacial),
  0.39 mm (infrafacial), 1.83 mm (median sulcus); none facing forward. 3D area (both sides, mm2): suprafacial
  176.4 to 69.7, infrafacial 237.8 to 23.3, median sulcus 160.2 to 45.5.
- **What changed in the files:** only `sez_suprafacial.glb`, `sez_infrafacial.glb` and `sez_median_sulcus.glb`
  (their bytes and centroids in both `bs-manifest.json` files) and `surfaceCheck` in `bs-zones.json`. The anchors and
  the "measured" figures on the cards are unchanged; the 12 other zone meshes rebuilt the same within 0.02 mm and were
  not recompressed. No visible wording changed.
- **Left as it is:** in the shipped model the pons overlaps parts of other zones: 8 of 22 vertices per side of the
  infracollicular zone lie 1.1-2.1 mm inside the pons (the zone is on the midbrain's surface, which is buried in the
  pons there), and 7 of 1317 per side of the olivary zone lie 1.1-1.4 mm inside it. The check measures each zone
  against its own parts, so these pass; the cause is probably the fit (the separate peduncle job), not examined
  further. `sez_anterolateral_sulcus` reads exactly 1.0 mm depth in the check (passes, as the test is > 1.0), so a
  later fit change could tip it. The new infrafacial outline (12.6 mm2 projected) is below the ideal triangle of about
  15 mm2 from the landmarks; grid cells are kept only when all four corners are inside, so the edge is a staircase (as
  before). The macOS rendering was not checked.
- **Tests:** the build check above is the guard (no new vitest or browser test). `tests/unit/changelog.test.ts`
  gets the `MERGED` row for pull request 83.
- **Baselines:** the MacBook must retake `brainstem-sez-floor` and `brainstem-sez-all` (the second only a small
  framing shift). The others are unchanged on Linux.
- **Runs:** tsc, lint (0 errors), vitest 686 in 44 files, build; browser tests 268 passed (CI=1).
- **"What changed":** this pull request adds pull request 83's two entries (the owner's approved wording) and its
  `MERGED` row. Its own entry goes in after the merge; a draft for the owner is in the PR body.

## Skull base: the side panel acts on a displaced structure whole (desktop, 2026-12-12)

The follow-up named in the legend section below. In a tumour view a displaced structure is a moved copy (the right
half) drawn beside its original (the left half). With Side = Both, the side panel's controls acted on the copy only:
its eye, "Hide all" / "Show all", a branch group's eye, the selection's glow and outline, and the selected
structure's "Show only this" and opacity slider. Tried in the browser on the default model's Koos IV and petroclival
views and on v1's Koos IV: real in all three. It concerns the arteries and nerves listed in the panel (default Koos
IV: VII, V, AICA, SCA; petroclival: PICA; v1 Koos IV: AICA, PICA, VII, IX, X, XI). The tumour views open with Side =
Right, so it showed only after switching to Both.

- **The fix:** the panel's hide and show controls use `withParts` (`src/ui/skullbase-atlas.ts`); a plan may name
  structures drawn as one (`together` in `ScenePlan`, `src/viewer/scene.ts`, set by `skullPlan` for each copy and its
  part; no other section sets it); `Viewer.restyle` lights and outlines the selection with its partners, and
  `Viewer.together(id)` gives them to the structure bar (`src/ui/structurebar.ts`) for "Show only this" and the
  opacity. A link's `sop` now carries both ids. Nothing drawn by default changes (default pictures byte-identical).
- **Left as it is:** clicking the left half in 3D selects the part's own id and shows its own card; a link made
  before the fix with only the copy hidden still draws the left half.
- **Tests:** `tests/unit/skullbase.test.ts`, "a part and its moved copy are selected as one"; `tests/e2e/audit-fixes.spec.ts`,
  "skull base tumour views: the panel hides, shows and selects a displaced structure whole, both halves" (fails on
  the build before the fix: "koos_iv: its eye hides — left: true").
- **Baselines:** none change.
- **Runs:** tsc, lint (0 errors), vitest 686, build; browser tests 268 (CI=1).
- **"What changed":** this pull request adds pull request 81's two entries (the owner's approved wording; v1's
  example with its own numbers) and its `MERGED` row. Its own entry goes in after the merge; a draft for the owner
  (skull base, correction; the same for v1): "In the tumour views, hiding, selecting or fading a displaced structure
  from the side panel acted on its moved half only when both sides were shown; it now acts on the whole structure."

## Skull base: the tumour views' legends count each structure once; sources for the flow table (desktop, 2026-12-08)

A "maybe fault" of the retake check of 7 December: in the tumour views the legend counted a displaced structure
twice ("Cerebellum and brainstem (fitted model) (14)" in Koos IV, where seven structures are drawn).

- **The cause:** a tumour view draws a displaced structure as a moved copy, which holds the right half only, and
  draws the original beside it, left half only (`keepLeft` in `skullPlan`, `src/skullbase/scene.ts`). `drawLegend`
  (`src/ui/skullbase-atlas.ts`) counted every id drawn in full colour, so a part and its copy counted, and were
  listed in the fold-out rows, twice. The same in "Show all (N hidden)" and in the text version of the view.
- **The fix:** `legendRows`, `oneEach` and `withParts` (new, pure, in `src/skullbase/scene.ts`): a row counts and
  lists a part and its copy as one structure; its eye still shows and hides both halves. `LegendGroup` in
  `src/ui/textview.ts` has an optional `also` (ids drawn as one of the listed structures). Nothing that is drawn
  changes (every pixel that differs lies in the legend box).
- **Rows that were wrong:** default model: Koos II (nerves 12 → 11), Koos III (arteries 9 → 7, nerves 15 → 11,
  cerebellum and brainstem 11 → 7), Koos IV (arteries 9 → 7, nerves 13 → 11, cerebellum and brainstem 14 → 7,
  ventricle 2 → 1), the olfactory groove and tuberculum meningiomas (brain 10 → 7, 11 → 7), the petroclival
  meningioma (arteries 8 → 7, cerebellum and brainstem 12 → 7, ventricle 2 → 1). v1: Koos II, III and IV and its four
  meningioma views in the same way. Koos I, the Knosp views, the default model's foramen magnum meningioma and the
  tonsillar herniation view were right.
- **Tests:** `tests/unit/skullbase.test.ts`, "the legend of the tumour and herniation views, on both models > each
  row counts the structures drawn in it, a part and its moved copy once": every such view on v1 and v3. It fails
  without the fix ("v1 koos_ii nerve: expected 10 to be 9"). `tests/unit/textview.test.ts`: a row's `also`.
- **MacBook baselines to retake** (their legend text changes, nothing else): `skullv3-koos-iv` (Arteries (7), Nerves
  (11), Cerebellum and brainstem (7), Ventricle (1)) and `skullv3-meningioma-petroclival` (Arteries (7), Cerebellum
  and brainstem (7), Ventricle (1)). If the retake of 8 December has taken them already, they are taken once more.
- **Possible follow-up, read from the code and not tried:** in the side panel's structure list a displaced
  structure's own eye hides only the moved copy; the original's left half stays (Side = Both).
- **Sources for the venous flow table** (`pipeline/vascular_flow.py`, comments only): the six points that were
  marked `TODO(verify)` on 8 December now carry quotes from open full texts, each checked word for word by script:
  the superior sagittal sinus at the confluence (Kamaşak Arpaçay 2026, PMC13219247), Trolard's vein to the superior
  sagittal sinus (Tomasi 2021, PMC8784509), Labbé's vein to the transverse sinus (Delgado 2026, PMC13588991; a
  population study, Chin 2026, PMC13139258, found that ending in 61.3 % of hemispheres), the insular veins to the
  deep middle cerebral vein (Isolan 2022, PMC9388914, "predominantly"), the basilar plexus with the cavernous sinus
  (Tanoue 2020, PMC10370663, "interconnects": no direction, which is why it is a connector).
- **Found while reading sources, not changed:** Lian 2024 (PMC10984822) gives the greater occipital nerve's turning
  point by two distances, 11.53 mm "to the spinal canal" and 21.29 mm to the upper edge of the C1 posterior arch,
  with no direction, plane or canal landmark. `upper_roots()` in `pipeline/spine_build.py` reads the first as a
  sideways distance and the second as a vertical one: that is the build's reading, not the paper's statement. For the
  owner: whether the code's comment and the Methods text should say so.
- **Also investigated on 8 December, nothing changed** (reports on the desktop under
  `.claude/fable-jobs-2026-12-07/small/`):
  - **Brainstem, cerebral peduncles too wide** (53–54 mm at mid-height; 43–45 before the refit of 12 November; the
    template's midbrain there is about 36–40 mm): `brainstem_fit.py` fits six halves and leaves the crus out; the
    midbrain's side face, hidden under the crus, is pulled out to the template's surface and the crus is carried
    5.7 mm outward. The fit's width check measures only the six halves. A trial with the crus fitted gives 40 mm.
  - **Brainstem, floor entry zones in pieces:** `Surface.outer` in `brainstem_build.py` drops near-midline faces
    that face sideways (meant for the halves' meeting faces) and with them the median sulcus's walls; rays near the
    midline pass through the floor and land 13–15 mm forward. Older than the refit, worse since.
  - **Skull base v1's PICA, SCA and AICA:** long straight bars and kinks since `c269048` (15 November):
    `onto_surface` in `skullbase_v1_pfossa.py` pushes each centre-line point on its own. Mild; visible zoomed in.
    `pipeline/vessel_route.py` could replace it.
- **Runs:** tsc, lint (0 errors), vitest 685, build; browser tests 267 (CI=1).
- **"What changed":** this pull request adds pull request 80's entry and its `MERGED` row. Its own entries go in
  after the merge; drafts for the owner: (skull base, correction) "In the tumour views the legend counted a
  displaced structure twice, once for its moved copy and once for its original (Koos IV showed 14 for the seven
  structures of the cerebellum and brainstem); each row now counts what is drawn." and the same for skull base v1.

## Vascular: the veins' stated directions of flow (desktop, 2026-12-08)

The larger fault found on 7 December behind the fistula views' drainage (the section "a carotid-cavernous fistula
drains to both jugular veins" below): the venous graph did not join a vein's own pieces (11 pieces instead of one;
the superior petrosal sinus early along only about 40 % of its length in both fistula views), and the early-filling
rule had no direction of flow: it took "on a near-shortest way to a jugular vein" for downstream.

- **Why not the simple join** (two rounds of simulation, `.claude/fable-jobs-2026-12-07/fistula/fixB/`): with the
  pieces joined and the old rule, the grade V malformation filled the cavernous system (contrast running up the
  superior petrosal sinus against its flow counted as a way down), the direct fistula filled the transverse sinus, and
  the left insular veins filled after the vein they drain into. Rules judged in the distance-to-jugular field failed
  as well: that distance is not a direction (it has a watershed half way along the superior petrosal sinus).
- **The model now** (the owner chose it on 8 December: "as long as it can facilitate abnormal flow directions as well
  if needed"), `pipeline/vascular_flow.py` (new), `vascular_build.py`, `vascular_lesions.py`:
  - **A flow table:** each of the 23 veins and sinuses has a kind and the vessels it drains into. *Directed*: flow
    runs towards its outlets. *Hub* (cavernous sinus, confluence): free inside, out only into the vessels it drains
    into. *Connector* (intercavernous sinuses, basilar plexus): either way. A vessel is a side's own, except the
    midline ones. **The owner confirmed the table on 8 December**, the superior petrosal sinus running from the
    cavernous sinus to the transverse–sigmoid junction. Published statements are
    quoted beside 15 points of the table from one open full text (Chandra 2017, PMC6126264), each checked word for
    word by script; six points carry `TODO(verify)` (the superior sagittal sinus, Trolard's and Labbé's veins, the
    insular veins, and the basilar plexus's two touches with the cavernous sinus). A second paper (Tan & Roberts 2021,
    PMC8446242) could not be fetched for checking and is not quoted.
  - **The graph:** a vein's own pieces are joined where an end meets another piece (`PIECE_END_MM` 4); two pieces
    lying side by side are not (the insular veins' long contact is two veins, not a confluence). Fifteen pairs of
    vessels that touch but neither drains into the other stay apart, named in `APART` with the vessel through which
    each pair meets.
  - **The normal venous phase** follows the distance to the way out along the directed graph, and no vertex fills
    before one that flows into it.
  - **A lesion's early filling** runs with the flow from its seeds, inside its own list of veins, and against the
    flow only in the vessels the lesion names, each up to a reach: the direct fistula's ophthalmic veins (whole),
    sphenoparietal sinus and superficial middle cerebral vein (160 mm); the indirect fistula's ophthalmic veins
    (120 mm); the dural fistula's right transverse sinus (130 mm), Labbé's vein (93 mm) and 20 mm of the right
    sigmoid sinus (its drawn point lies 10 mm below the transverse sinus); the malformations: none. This replaces
    `retro_mm`, the 20 mm slack and `both`.
  - **Not built, but the design takes it:** an occluded vessel (its edges removed before the distances are
    computed, so the filling beyond re-routes).
- **The owner's two choices (8 December):** the indirect fistula does not reverse the sphenoparietal sinus (its card
  names the petrosal sinuses and the ophthalmic veins); the grade V malformation's vein of Galen fills by the flow
  only, downstream of where the draining vein joins it (15–16 % of it; 41–48 % before).
- **What changed in the views** (the real build equals the simulation to 0.000 s):
  - both fistulas: superior petrosal sinus early along 98–100 % (37–43 % before); sigmoid sinuses 83–90 %;
  - direct fistula: superficial middle cerebral vein whole (73 / 52 % before); no transverse sinus;
  - indirect fistula: left jugular vein 2.80 / 3.09 / 3.44 s, after its inferior petrosal sinus (1.45 s); its
    sphenoparietal sinus copy is gone;
  - dural fistula: right transverse sinus 100 % (87 %), Labbé's vein 67 % (66 %);
  - the three malformations lose their small copies of the inferior and superior petrosal sinuses and Labbé's vein
    (7–16 % early before; no card names them). Ten lesion parts removed in all, none added; 156 → 146 structures.
  - normal filling: most veins within 0.15 s; left insular veins 1.1 s earlier (they now drain through the deep
    middle cerebral vein, the basal vein and Galen), left deep middle cerebral vein 0.6 s earlier, Trolard's veins up
    to 1.4 s different in places. Arteries: byte-identical.
- **Checks added to `vascular_build.py finalize`:** no touch between veins outside the table and `APART`; every
  vertex has a way out along the stated flow (eight named vertices of the right basilar plexus, a scrap touching no
  other vessel, borrow their neighbour's distance); on every pair in the table the tributary fills no later than the
  vein it drains into; and the fistula check of 7 December.
- **Texts:** the cards still match. Two sentences on how the angiogram is drawn were extended (the Methods page,
  `src/ui/vascular-pages.ts`; the "How the angiogram is drawn" note, `src/ui/vascular-atlas.ts`): **drafts for the
  owner**, shown before the push.
- **Baselines:** none (no vascular picture is tested).
- **Runs:** tsc, lint (0 errors), vitest 683, build; vascular finalize OK; browser tests 267 (CI=1).
- **"What changed":** this pull request adds pull request 79's two entries (the owner's approved wording) and its
  `MERGED` row. Its own entry goes in after the merge; a draft for the owner (vascular, correction): "Each vein and
  sinus now has a stated direction of flow, and a lesion fills veins against it only where it reverses the flow. The
  superior petrosal sinus, which filled along less than half its length in the fistula views, now fills along all of
  it; the left insular veins fill before the deep middle cerebral vein they drain into."
- Work files on the desktop: `.claude/fable-jobs-2026-12-07/fistula/` (`fixB/`, `fixC/`, `fixC-build/` with the
  pictures before and after).

## Skull base v3: the cerebellar arteries re-drawn as round tubes (desktop, 2026-12-08)

Fault 3 of the retake check of 7 December (the v1 section below lists the five): flat, blade-like pieces on the
fitted cerebellar arteries in the arteries, far-lateral and telovelar views, in the tumour and herniation views'
copies, and in the vascular section.

- **The cause** (measured through every git version of the files): `push_out` in `skullbase_v3_clearance.py`
  (`03a4bfb`, 15 November) pushed each surface vertex of a fitted course out of the cerebellum on its own. Where a
  course lay millimetres deep (the PICA's branches up to 6.5 mm in the template cerebellum, which has no fissures for
  them) the tube was squashed onto the surface and torn into flat triangles: 38–41 % of the PICA's surface flat,
  edges up to 17 mm; the superior cerebellar artery's fitted course 17 %; the AICA kinked. Before 15 November the
  tubes were round but ran through the cerebellum, so going back was not the fix.
- **The fix** (`pipeline/vessel_route.py`, new; used by `skullbase_v3.py`, `skullbase_v3_base.py`,
  `skullbase_v3_pica.py`, `skullbase_v3_clearance.py`): the centre line is moved, and the tube swept round it again.
  - At rest, only a stretch whose tube enters the fitted hindbrain (each connected piece filled on its own) is
    re-drawn, along the cheapest path through free space that keeps near the original course, 0.30 mm off the
    surface; the bone blocks a path and never starts one; a branch starts where it started on its parent.
  - In each of the brain's shapes the rest centre line is carried by the cerebellum (as the PICA's was; now the
    AICA's and the SCA's too), routed the same way against the hindbrain as posed, and swept with the rest frames.
    A pose leaves exactly at rest what it does not touch (the left side's courses have a shape of exactly 0 in the
    right side's poses).
  - `lift()` and `push_out` are no longer used for these three courses; a safety net moves whole cross-sections, at
    most 1 mm. No existing check's threshold changed.
  - A new check (`route_check`): in every pose each course is flat on under 1 %, its longest edge at most 3 mm, its
    10th-percentile roundness at least 0.6, no degenerate faces, at most 5 % of it in drawn bone.
- **How it was decided:** four rounds on scratch copies before any build (`.claude/fable-jobs-2026-12-07/fault3/`,
  the reports `STAGE1…STAGE2B-REPORT.md`). A gradient push on the corrected solid failed; a free-space route at
  radius + 0.3 mm with the bone solid sent the PICA 13–19 mm round; letting the tube rest on or in the surface failed
  the clearance check, which counts any vertex inside as 0.35 mm deep. The owner saw pictures and distances and said
  go (7 December).
- **As built** (six courses by five poses): flat 0 %, longest edge at most 2.54 mm, roundness at least 0.62, at
  most 0.41 % deeper than 0.3 mm in the hindbrain. From the step's unrouted line the courses moved (median / largest):
  PICA L 3.25 / 10.63 mm, R 3.91 / 12.80; AICA L 1.49 / 6.24, R 0.96 / 4.69; SCA L 1.01 / 8.85, R 0.86 / 4.36.
  The left PICA is about 80 mm shorter (loops that ran through the template's inside are one run over its surface).
- **Accepted limits** (recommended to the owner with the numbers; the owner gave the go-ahead without choosing
  otherwise):
  - the right PICA in the far-lateral view's backward retraction lies 25.0 % in the occipital bone's inner table (the
    pose leaves a median 0.57 mm between cerebellum and bone, the tube is 0.9–1.6 mm thick); none of it shows in the
    craniectomy's opening. `ROUTE_BONE_EXCEPT` names it; the check prints it. At rest the right PICA is 3.6 % in
    bone (the existing limit is 5 %);
  - half way along the far-lateral slider the right AICA passes up to 2.35 mm through tissue (32 % of it), in front
    of the brainstem where that view does not show it; two attempts to cure it made the full pose fail;
  - the AICA's loop towards the meatus moved 2.6 / 4.2 mm (the shipped one entered the flocculus by 1.2–1.4 mm);
  - thin branches waver by less than a millimetre.
- **Two plain bugs found and fixed on the way:** the new check measured the SCA after its join to the CT's own SCA
  (the join's own segment is not round); and the tumour step read the now-regular AICA tube as a nerve and re-drew
  it without its surgical shapes (`displaced_nerves` now leaves the routed courses to `displaced_vessels`, as
  shipped). The AICA's tumour copies are better than the shipped ones on every measure (Koos IV: longest edge
  2.1–2.7 mm against 3.4–11.3, no flat part against up to 26 %) but less round than at rest: the tumour step still
  pushes vertex by vertex. A job of its own.
- **The tonsillar herniation view** was rebuilt with the new PICA: the right tonsil's design depth is 4.5 mm (it was
  4.25; tips R 4.45 / L 8.01 mm). `TONSILLAR_NOT_SHOWN` says "4.5 mm" (approved by the owner on 8 December).
- **The vascular section** copies these arteries, so its three courses are re-drawn too. 104 other vascular files
  changed in **arrival time only**: the arterial phase is scaled by the 99th percentile of path length in the arterial
  tree, which went from 369.28 to 384.82 mm (every arterial time × 0.9596). Largest changes: normal arteries
  0.067 s, the arteriovenous malformations 0.055 s, the fistula views 0.025 s, the aneurysms 0.032 s, the variants
  0.074 s. No normal vein and no geometry outside the three courses changed. The indirect fistula's jugular veins
  are exactly as on 7 December (left 2.90 / 3.17 / 3.51 s); the fistula check passes. Accepted as a consequence
  (my decision, not the owner's): no rule was added to keep the scale still.
- **User-visible sentences, approved by the owner on 8 December:**
  - the derivation note of the three courses and their copies (`ROUTE_NOTE`, in the manifests): "Where this course
    ran into the fitted brainstem or cerebellum, that stretch is re-drawn round them, 0.3 mm off their surface
    (vessel_route.py); in each shape of the brain it is carried with the cerebellum and re-drawn the same way."
  - the clearance step's record still reads "the fitted arteries lifted off the brainstem; the brainstem carved for
    the CT's own" (true of the pontine and anterior spinal branches); proposed: "the fitted arteries lifted off the
    brainstem (the cerebellar arteries' fitted courses re-drawn round the hindbrain); the brainstem carved for the
    CT's own". Applied after the build: the sentence in the code and the same sentence in the generated record
    (`sbv3-modifications.json`, its `operation`), which is all a rerun of the step would have changed there.
  - "here the right, 4.5 mm" in the tonsillar view's note.
- **Chain run on the desktop:** v3, cavernous, endonasal, chiasm, tumours, herniation (83 minutes, run as a systemd
  user unit), compress of the changed files, finalize 1351 of 1351; then vascular build, compress, finalize OK.
  No platform noise but one manifest centroid (the medial pontine branches' petroclival copy, 6.62 for 6.61), set
  back by hand. The first helper was stopped by an accidental interruption during the herniation step; a second
  took over from the running log.
- **MacBook baselines to retake** (eight): `skullv3-arteries`, `skullv3-far-lateral`,
  `skullv3-herniation-tonsillar`, `skullv3-kawase`, `skullv3-koos-iv`, `skullv3-meningioma-petroclival`,
  `skullv3-telovelar`, `skullv3-trigeminal-mvd`. Expect round arterial tubes lying on the cerebellum where the
  pictures of 7 December show flat, blade-like pieces. No vascular picture is tested.
- **Runs:** tsc, lint (0 errors), vitest 683, build; skull base v3 finalize 1351 of 1351, vascular finalize OK;
  browser tests 267 (CI=1).
- **"What changed":** this pull request adds pull request 78's two entries (the owner's approved wording) and its
  `MERGED` row. Its own entries go in after the merge, in the wording the owner approved on 8 December: (skull
  base, correction) "The cerebellar
  arteries’ fitted courses (the PICA, the anterior inferior and the superior cerebellar artery) were drawn in places
  as flat, blade-like pieces on the cerebellum, also in the tumour and herniation views; they are round tubes again,
  lying on the cerebellum’s surface. In the tonsillar herniation view the right tonsil’s drawn depth changed with
  them, from 4.25 to 4.5 mm." and (vascular, correction) "The cerebellar arteries showed the same flat pieces in the
  angiogram; they are redrawn there too, and arterial filling times shifted by less than a tenth of a second."
- **Not done, found on the way:** skull base v1's PICA and superior cerebellar artery show a milder version of the
  same damage (longest edges 7–11 mm); not traced.

## Spine: the C2 root's dorsal ramus in one sweep; "Li G 2025" and "Li C 2025" (desktop, 2026-12-07)

The owner saw "a weird kink" on the C2 root in a picture of the transarticular view. It was real, on both sides and
in both models (the cervical region and the junction view): just beyond the ganglion's outer end the tube turned
93° over 3 mm (cervical), 99° and 108° (junction), after a rise of 0.7–1 mm, so that from the side it read as a
hairpin.

- **The cause** (`upper_roots()` in `pipeline/spine_build.py`): the root ran on 5 mm straight out beyond the
  ganglion's centre (`C2_RAMI_PART_MM`, a drawing choice) and a Catmull-Rom spline went on from that knot to O, the
  greater occipital nerve's turn on the lamina (Lian 2024). O lies 12–17 mm down and back but only 1–5 mm further out,
  so the outward run had to turn about a right angle in its last 2 mm.
- **What the sources give** (`.claude/spine-c1c2/SOURCES.md`, no new source read): the ganglion's place and size
  (Li C 2025), the rami parting "distal to the ganglion" with no distance (Janjua 2017), O (Lian 2024). None gives the
  dorsal ramus's course between the ganglion and O: that curve is a drawing choice either way.
- **The new rule (the owner's choice, "option A2"):** the dorsal ramus leaves the ganglion's outer end outwards, along
  the ganglion, and sweeps to O in one quadratic curve whose control point lies on that line `C2_RAMUS_REACH_MM`
  (4 mm, a named drawing choice) beyond the outer end, or as far out as O if that is further. Sharpest turn over
  3 mm now 58° / 65° (cervical L / R) and 72° / 79° (junction), no rise.
- **Unchanged, shown byte for byte or vertex for vertex:** the ganglion (it is still placed on the old line, kept as
  `C2_GANGLION_LINE_MM`, so its place, axis and size do not move; its own axis is within about 8° of the line the
  ramus leaves along), the exit from the sac, O, both C1 roots, the vertebral artery, and the other 98 spine files.
- **Numbers that moved:** root to bone 0.40 / 0.62 → 0.65 / 0.78 mm (cervical); root to artery 8.7 / 7.09 →
  9.29 / 7.64 mm; `dorsalRamusMm`, now measured from the ganglion's outer end, 14.9 / 12.9 → 16.8 / 14.6 mm (cervical)
  and 12.5 / 16.7 → 13.7 / 17.6 mm (junction). The screw read-outs leave the C2 root out (the owner's decision of
  1 December) and do not change. The C2–C3 drilling pair's root field was rebuilt (nearest root to C2's bone 0.4 →
  0.6 mm).
- **Three sentences changed, drafts for the owner** (shown before the push):
  - the C2 card (`C2_DRAWN`, `src/spine/content.ts`): "The dorsal ramus is drawn leaving the ganglion’s outer end
    and curving back and down in one sweep; its course between the ganglion and that point is a drawing choice;"
  - the read-out (`src/ui/spine-atlas.ts`): "From the ganglion’s outer end, the dorsal ramus is drawn … long."
  - the Methods page (`src/ui/spine-pages.ts`): "From the ganglion’s outer end its dorsal ramus is drawn curving
    back and down over the axis in one sweep (a drawing choice), to where…"
- **The two Li 2025 references** (left for "the next spine rebuild" on 7 December, section "Three reference labels"
  below): `li2025` now shows as "Li G 2025" (atlantoaxial dislocation) and `lic2025` as "Li C 2025" (the C2
  ganglion), in the labels (`REF_LABELS`, `src/spine/index.ts`), the read-outs, the Methods page and the generated C2
  text. New test in `tests/unit/references.test.ts`: no two works in one list share a label.
- **Rebuild:** `spine_build.py` (with the junction), `spine_drill.py C2-C3`, compress of the two changed root files
  only, `spine_build.py finalize` (686 of 686). Files: `sp_root_c2.glb`, `sp_ccj_root_c2.glb`, `drill_c2_c3.bin.gz`,
  the spine's manifests, `spine-levels.json`, `spine-drill.json`.
- **MacBook baselines:** the six cervical and junction pictures differ by at most 0.07 % of pixels (the tolerance is
  1 %), so none should fail; four of them are among the seven spine pictures already due for the outline fix.
- **Open, not checked:** the code reads Lian's "11.53 mm to the spinal canal" as a sideways distance. If it is a
  straight-line distance, O lies further in.
- **Runs:** tsc, lint (0 errors), vitest 683, build; browser tests 267 (CI=1).
- **"What changed":** this pull request adds pull request 77's entry and its `MERGED` row. Its own entries go in after
  the merge; drafts for the owner: (spine, correction) "The C2 nerve root made a sharp corner just beyond its
  ganglion, where its dorsal ramus turned back; the ramus now leaves the ganglion’s outer end and curves back and
  down in one sweep." and (spine, correction) "Two works of 2025 whose first authors are both named Li showed the
  same label, Li 2025; they now show as Li G 2025 and Li C 2025."
- Work files on the desktop: `.claude/fable-jobs-2026-12-07/c2root/` (the reports, the prototypes, the pictures
  before and after).

## The selection outline on see-through and cut structures (desktop, 2026-12-07)

Fault 4 of the retake check (the v1 section below lists the five). In the spine, a chosen level's vertebra is outlined
(the viewer's selection outline, `ca44317` and `f15e1c7`, 26 October). Where that vertebra is drawn see-through (a
screw, an approach, a see-through bone layer) it came out charcoal over its whole silhouette, and the screw barely
showed. The outline is an inverted hull: the structure's back faces, pushed a few pixels out, in the outline's colour.
A solid structure hides all of the hull but the rim with its own depth; a see-through one writes no depth, so the
hull's far side filled the silhouette. Proven by experiment (hull hidden: the vertebra is clear again; hull coloured
red: the whole vertebra red).

- **The fix, in the shared viewer** (`src/viewer/materials.ts`; `showSelection` in `src/viewer/Viewer.ts`): the
  renderer now has a stencil buffer (`stencil: true`). Before its outline is drawn, a structure marks in the stencil
  where the outline must stay out (`outlineMaskMaterial`, render order 6; one bit per structure, eight bits shared
  round), and its halo and ring are drawn only where that bit is not set:
  - **a see-through structure** marks its whole silhouette, with no depth written or tested, so nothing inside or
    behind it is hidden (the screw, the cord, the roots);
  - **a solid structure, only while a cut is on** (left/right, or a view's own cutting plane), marks where its own
    back faces are what one sees: the cut opening. Before, the opening filled with the outline's colour (the L4–L5
    disc and the dural sac with a chosen level and a left or right cut): an older fault of the same family, found on
    the way.
- **A solid structure without a cut keeps the plain outline.** Marking its back faces always was tried and was not
  byte-identical (7 to 416 pixels a view, along silhouettes and the seams of left/right half meshes), and a polygon
  offset on the mask let the dark back into the cut openings. So the pictures of solid selections do not change: the
  three right spine views and solid selections in DBS and the default skull base are byte-identical before and after
  (software WebGL on the desktop).
- **The same fault outside the spine:** a selected structure made see-through with its own opacity slider (seen in
  DBS and in the default skull base) filled dark too; the same change fixes it.
- **Not seen on a Mac GPU:** asking for a stencil buffer changes the drawing buffer's format. If a macOS picture of a
  view without a selection changes, look there first. Read from the code and not run: a morphing outlined structure,
  and a both-sided surface (the cortex) in a cut opening, which would keep the old look.
- **One pixel in the vascular dural fistula view** differed by 2–4 levels in the first build of the fix only (the
  final build is identical to the build without the fix, three runs each). Not explained.
- **Tests:** `tests/e2e/audit-fixes.spec.ts`, "fault 4: the outline of a see-through chosen vertebra is a band round
  its silhouette, not a filled dark area": the view is drawn with and without the outline, and the outline may change
  a band, not an area (a screw view, a see-through bone layer, a solid level, and a level with the right half cut
  away). Without the fix 57,954 filled pixels against a limit of 1,991; the cut case without its part 30,425 against
  1,215. `tests/unit/outline-mask.test.ts`: the materials' settings (5 tests). vitest 682, browser tests 267 (CI=1).
- **MacBook baselines to retake** (the seven of 7 December hold the fault): `spine-lumbar-screw`,
  `spine-thoracic-approach`, `spine-cervical-c5`, `spine-thoracic-screw`, `spine-cervical-screw`,
  `spine-cervical-acdf`, `spine-cervical-transarticular`. Expect the chosen vertebra as see-through as in October,
  with a white and dark rim round its silhouette, and the screw or the approach clear inside it. No other picture
  test has a selection or a cut with one.
- **"What changed":** this pull request adds the entries for pull requests 74 and 75 (the owner's approved wording)
  and their `MERGED` rows. Its own entry goes in after the merge; a draft for the owner (spine, correction): "A chosen
  level's see-through vertebra was drawn as a dark shape that hid the screw inside it; it is see-through again, with
  an outline. The same held for any selected structure made see-through, and for the cut face of a selected
  structure."
- Also here: two stray lines (a repeated heading) that the merges of 74 and 75 left in this file are removed.
- Work files on the desktop: `.claude/fable-jobs-2026-12-07/fault4/` (the helper's report, pictures, logs).

## Skull base v3: the temporal-bone views label the ear's points only (desktop, 2026-12-07)

Fault 2 of the retake check (the next section). The temporal-bone view and the two ear views took every landmark but
the foramina (`earLms` in `temporalGroups`, `src/skullbase/groups.ts`), a rule written when the model's landmarks were
the ear's and the foramina. The floor's points (26–29 October, `7be43c7`, `c7db237`), Meckel's caves and the fourth
ventricle's floor were added later and slipped in: 51 points in the temporal-bone view where it had 16, 20 in each
ear's where it had 8, scattered over the sella, the clinoids, the petrous apices and the foramen magnum.
- **The fix:** the ear's eight points by name (`EAR_POINTS`), as v1's ear views already name theirs (`EAR_LMS`): the
  internal acoustic meatus and its fundus, the geniculate ganglion, the second genu, the specimen's
  facial nerve's distal end, the oval and round windows, the bone over the superior semicircular canal. The same set
  as the October pictures. Not added: the arcuate eminence and the tegmen tympani, temporal-bone points of the floor
  (the owner's choice, if wanted).
- **Test:** `tests/unit/skullbase.test.ts`, "the temporal-bone views label the ear's points only…": 16 points in the
  temporal-bone view, the eight on its own side in each ear's; it fails without the fix.
- **Checked in the browser** (dev server, 1280 × 800): "Landmarks (16)" and no dots on the floor; each ear "(8)".
- **MacBook baselines to retake** (the three of 7 December hold the fault): `skullv3-temporal`, `skullv3-ear-r`,
  `skullv3-ear-l`. Expect the dots of the October pictures (the ear's only) and the changes their rows in
  `.claude/baselines/EXPECTED.md` list.
- **"What changed":** PR 73's entry (the v1 floor and bone views, the owner's approved draft) and its `MERGED` row
  (merged 7 December) are added here.
- **"What changed"** entry for this one, after the merge (draft, approved): "The temporal-bone views labelled points that are not the ear's,
  from the cranial floor and the fourth ventricle's floor (51 in all for 16); they now label the ear's eight on each
  side." (skull base, correction).

## Skull base v1: the floor and bone views without the craniotomies' cut bones (desktop, 2026-12-07)

**The retaken baselines, checked.** While the MacBook retook the 103 baselines (next section), the desktop wrote a
list of what each picture should show (`.claude/baselines/EXPECTED.md`, main checkout, not in git: a row per picture,
from git, this file and the "What changed" data) and compared every retaken picture with its old one and its row.
81 are as listed; six differ only where the list was wrong (corrected there); five faults show, each on the live
site too, and are now in the baselines as if right:
1. v1's floor and bone views draw every craniotomy's cut copy of the bones (7 pictures): **fixed here**;
2. v3's temporal-bone views show landmarks that are not the ear's, 51 dots for 16 (`skullv3-temporal`, `-ear-r`,
   `-ear-l`): the next fix;
3. v3's fitted cerebellar arteries carry flat, blade-like pieces (`skullv3-arteries`, `-far-lateral`): geometry, for
   the stronger model;
4. the spine's chosen see-through vertebra is drawn as a dark silhouette (7 pictures; the selection outline,
   `ca44317`, with the spine's fade setting, `f15e1c7`): shared viewer code, for the stronger model;
5. the ventricles' endoscope A/P badge is left at the stage's top-left in views without an endoscope (2 pictures):
   a later fix.
Maybe: the brainstem refit (`0974d74`, PR 5) widened the top of the midbrain by about 12 mm (4 pictures). The list's
summary has the rest.

**The fix.** `bones` in `src/skullbase/groups.ts` (the bones of the floor and of the bone views, for v1 and v2)
took every bone of the manifest. Since the surgical views of 3 November (`6a0d876`) v1's manifest holds 34 cut bones
(`sb_appr_*`, each with `approach`) beside its 15 whole ones, so the floor and the six bone views drew those copies
over the whole bones: "Bones (42)" on the floor, moiré on the occipital squama where a copy lay on the bone, the
camera framing the copies too. It now leaves out approach parts, as v3's `bonesV3` does. No region view or system view
held one (checked), and v2's manifest has none.
- **Test:** `tests/unit/skullbase.test.ts`, "the floor and the bone views draw the whole bones, not a craniotomy's cut
  copies of them": the 15 views the picture tests take hold no approach part, the floor holds the 15 whole bones. It
  fails without the fix. The all-bones view's count in the test above it had counted the cut bones too (it held the
  fault in place); it now counts the whole bones.
- **Checked in the browser** (dev server, 1280 × 800): the floor "Bones (15)", framed as in October; the sphenoid view
  "Bones (15)" (19 before); the pterional view still draws its cut bones ("Bones (17)").
- **MacBook baselines to retake** (the seven baselines of 7 December hold the fault): `skull-floor`,
  `skull-bone-all-bones`, `-sphenoid-bone`, `-temporal-bone`, `-occipital-bone`, `-frontal-and-ethmoid-bones`,
  `-parietal-bone`. Expect the October pictures' framing and "Bones (15)", plus the changes common to every picture
  (`EXPECTED.md`). Delete each old PNG first, then run its test with `-u` and look at the new one.
- **"What changed" page** (`src/data/changelog.ts`, the owner's approved wording, 7 December): PR 72 joins December's
  site line (`MERGED` row added); PR 25's brainstem entry no longer says the trigeminal nuclei were added (they are
  described on the trigeminal nerve's card, not drawn); new entries for changes no entry named: the brainstem refit
  (PR 5, `0974d74`), the calcified T10–T11 disc (PR 11, `a6b5798`), the DBS markers moved to published targets and
  the Tourette map withdrawn (PR 12, `42e1178`, `ea47ac1`), and the STN drawn whole by default (PR 12, `9f89dc9`).
  This pull request's own entry comes in the next one; drafted: "The cranial floor and bone views drew the
  craniotomies' cut copies of the bones over the whole bones, so the floor counted 42 bones; they now draw the 15
  whole bones." (skull base v1, correction).

## Vascular: a carotid-cavernous fistula drains to both jugular veins (desktop, 2026-12-07)

The follow-up left open on 6 December (the ganglion fix's check of the vascular timing): in the indirect fistula view
the left inferior petrosal sinus filled early but the left internal jugular vein below it filled with the normal venous
phase (5.89 / 5.93 / 6.00 s, minimum / median / maximum).

- **The drawing was not at fault.** The left inferior petrosal sinus reaches the left jugular vein (0.57 mm, 139
  edges of the venous graph).
- **The cause** is the rule that says which veins a shunt fills early (`early_veins`, `pipeline/vascular_lesions.py`):
  a vein counts as downstream if it lies on a way to the jugular veins at most 20 mm longer than the shortest, and the
  shortest was measured to the **nearer** jugular vein only. Both fistulas open into the right cavernous sinus, so
  the nearer one is the right (136–140 mm) and the left (158–161 mm) fell 1.8 mm outside the slack: the whole left
  side counted as upstream, and filled only as far back as `retro_mm` reaches. The direct fistula's 160 mm covered the
  left jugular vein with 1.6 mm to spare (which is why it changed from partly to wholly early on 6 December, when the
  ganglion's rebuild moved the fistula's point a little); the indirect one's 120 mm did not (122–162 mm).
- **The fix:** `both=True` in the two `early_veins` calls of `build_ccfs`, the setting the arteriovenous
  malformations already use: the way down to either jugular vein counts as downstream. Nothing else in the rule
  changed (not `retro_mm`, the slack or the speeds).
- **What changed in the model:** three files, the indirect view's copies of the inferior petrosal sinus, the sigmoid
  sinus and the internal jugular vein (`va_ccfd__*`), and two `bytes` in `va-manifest.json`. Left jugular vein
  2.90 / 3.17 / 3.51 s (the right: 2.59 / 2.87 / 3.19); the left inferior petrosal sinus's jugular end 5.90 → 2.92 s;
  a little more of the left sigmoid sinus early (share 0.11 → 0.26). Every other vein of that view, and the whole
  direct view, is identical vertex for vertex. The rebuild made no platform noise (nothing restored).
- **A check in the build** (`ccf_drainage_fails`, called by `vascular_build.py finalize`): in each
  carotid-cavernous fistula view and on each side, the jugular vein's median arrival is at least 0.3 s earlier than
  normally, and it does not start to fill before that side's inferior petrosal sinus. On the build before the fix it
  fails ("ccfd: its L jugular vein fills at 5.93 s (median), not early").
- **Texts:** none changed. The indirect fistula's card ("drains through the petrosal sinuses and the ophthalmic
  veins") and the cavernous sinus's ("and across to the other side") agree with the drawing.
- **Baselines:** none. No picture test shows a fistula view.
- **Runs:** tsc, lint (0 errors), vitest 682, build; browser tests 267 (CI=1).
- **"What changed":** this pull request adds pull request 76's entry (the owner's approved wording) and its
  `MERGED` row. Its own entry goes in after the merge; the draft shown to the owner (vascular, correction): "In the indirect
  carotid-cavernous fistula view the left internal jugular vein filled with the normal venous phase, although the left
  inferior petrosal sinus above it filled early; it now fills early, as the right one does."
- **Found on the way, not fixed (the owner to decide):** the venous graph does not join a mesh's own touching pieces
  (`vascular_build.py`, `pairs = pairs[part[a] != part[b]]`, about line 141): a vein drawn as several tube pieces
  0.1 mm apart is joined only through other vessels. The graph is in 11 pieces, the right superior petrosal sinus's
  lateral piece (432 vertices) is cut off, and in both fistula views the superior petrosal sinus is early on only
  37–43 % of its vertices. Joining them (by connected piece, so that a tortuous tube's own folds are not short-cut)
  would move every vein's normal arrival by up to 0.45 s in every vascular view and make part of the transverse sinus
  early in the fistula views; the arteriovenous malformation and dural fistula views are not simulated yet.
- Work files on the desktop: `.claude/fable-jobs-2026-12-07/fistula/` (the helper's report, the tables, the pictures
  before and after at 2, 3.6 and 6 s).

## Ventricles: the endoscope's A and P badges only in the endoscope's view (desktop, 2026-12-07)

Fault 5 of the retake check (in the v1 section above). The badges that mark forwards and backwards on the endoscope's round
image (`endoCompass` in `src/ui/ventricles-atlas.ts`) were made shown, and only the endoscope's block in `update` hid
them; that block runs when the scope's state changes, and for a view without an endoscope it never does (`lastScope`
starts as `''`, the value such a view gives). So in the anatomy and EVD views both badges sat, unplaced, at the stage's
top-left corner, half cut off (since `c850e4c`, 26 October). They are now made hidden; `placeCompass` shows them on
the endoscope's image as before.
- **Test:** `tests/e2e/audit-fixes.spec.ts`, "ventricles: the endoscope's A and P badges show in no view without an
  endoscope": the anatomy and EVD views opened afresh, and the anatomy view reached from the ETV view by its chip. It
  fails on a build without the fix (2 shown).
- **MacBook baselines to retake** (the two of 7 December hold the badge): `ventricles-ventricles`, `ventricles-evd`.
  Expect no dark badge at the top-left, and otherwise the changes their rows in `.claude/baselines/EXPECTED.md` list.
- **"What changed"** entry, after the merge (draft, approved): "The endoscope's direction badges stood at the top-left corner of
  the views that have no endoscope; they now show only on the endoscope's image." (ventricles, correction).

## MacBook: the macOS picture baselines retaken (MacBook, 2026-12-07)

The "MacBook baselines to retake" notes in the sections below are done, as of `main` at `9072ff6` (PR 72).
- **Dependencies:** the MacBook had Playwright 1.48 and older Vite, Vitest and zod. `npm ci` installed the lockfile's
  versions, and `npx playwright install chromium` installed Playwright 1.65's Chromium. tsc, the build and the 674 unit
  tests passed.
- **Before:** 101 picture comparisons failed on the old baselines (the toolbar's new buttons, the legend's Minimise and
  groups, the shorter phone notice, the refitted models).
- **Retaken:** all 103 macOS baselines, with `--update-snapshots=all`.
- **New:** the nine newer skull base views now compare their pictures (`tests/e2e/smoke.spec.ts`), with first macOS
  baselines: orbitozygomatic, far lateral, Kawase, Knosp 3B, Koos IV, petroclival meningioma, trigeminal MVD,
  trigeminal percutaneous, tonsillar herniation. The desktop has no Linux baselines for these nine yet; its next run
  writes them.
- **Checked:** a full run against the new baselines passed 265 of 265.
- **Not done:** the vascular section has no picture tests, so it has no baselines to retake.
- **On the MacBook:** the settings test and the transsylvian slider test each timed out once with two workers on its
  8 GB of RAM (about 39 s of their 60 s alone) and pass when run on their own.
- **Pushing:** the 39 MB of pictures in one push got HTTP 408 from GitHub. Pushed as five commits of about 23 pictures,
  one commit at a time (`ebacbfd`..`12718a4`).
- **Pipeline data:** not copied back from the desktop.

## The site audit: what is left (checked 2026-11-19)

The audit of 10–11 November (branch `audit/2026-11-10`, commit `bcb8038`: `audit/README.md`, the findings as data in
`audit/findings/`) has 275 items: 266 findings and 9 design decisions. On 2026-11-19 every one was checked against
`main` at `d85092d` (after PR 28). The 141 that a fix record names (`.claude/audit-fixes-PROGRESS.md`, commit messages,
pull requests) were read from those records. The 134 that no record names were checked against the code, data and
shipped files, and many were re-measured (scratch scripts in the session's scratchpad, not kept). Line numbers below
are as of `d85092d`.

**Done: 124 items.** Both P0s and every P1 except four (below). B1–B7, the DBS additions (A-001..A-016), the
cortex text fixes, the tract cards (B-006..B-010, MA-02..MA-04, MA-14), the tract ends (B-007), the skull base text
(C-001..C-011, C-019), the vascular, brainstem and ventricle additions (D-001..D-010), the spine (E-001..E-018,
MC-01..MC-08), the default skull base's geometry (MB-01..MB-06, MB-08), v1 and v2 (MC-03, MC-04, MC-09..MC-11), the
approaches (AP-01..AP-05, AP-08..AP-10), loading, picking, phones and keyboard (P1-01, P1-02, P1-04..P1-07, P1-09,
P1-10, P1-12, P1-13, P1-16, P1-20, UI-01..UI-06, UI-08, UI-09, UI-11, UI-12, UI-17, UI-18, UI-21), CI and
dependencies (P2S-06..P2S-09). Partly done: P1-15 (versioned addresses; the cache rule waits on hosting), UI-20
(7d10e29, in part), D-002 (largely resolved by the brainstem refit), B-001 (the occipital labels still show under
the Parietal filter by the 25 % rule: taking lobes wholly from Destrieux is the user's call), B-015 (no sentence on
the paracentral lobule). Left as it is, by the user's choice: P1-03 (per-view copies).

**The four P1s still open all wait on the user:** P2S-01 (Enforce HTTPS is off: `http://openneuroatlas.net/` answers
200 with no redirect; the Pages certificate state is still `dns_changed`), P2S-02 (licence terms of meshes that
combine Z-Anatomy or Lead-DBS shapes with the non-commercial TopBrain CT: write to University Hospital Zurich, or take
legal advice), MA-05 (the motor template's "M1" covers a third to a half of the postcentral gyrus: clip it, or use
gyral labels; no card says so meanwhile), UI-07 (pairs red-green colour-blind readers cannot tell apart; the DBS pairs
come from the user's palette, the skull base nerve/tumour and AVM pairs are the project's own).

**Found on 2026-11-19, not in the audit or worse than it said** (from the files and code; not looked at in the app):
- Skull base tumour views (MC-18, worse): all 75 tumour-view copies (33 in v3, 42 in v1) have a right node only, and
  the parts they stand in for are hidden, so with Side = Both the left pons, medulla, cerebellum, fourth ventricle and
  nerves (and the left frontal lobe in the olfactory and tuberculum views) are not drawn. The views open on the right.
- v1 Kawase: 66 % of the right cochlear nerve (mirrored in after the audit, `82bd5bf`) lies inside the drilled piece
  (fixed: `2c7f462`, below).
- Single-node midline files named R (v1's basilar artery, sagittal, straight and occipital sinuses, the meningiomas:
  MC-17) vanish with Side = Left. `tests/unit/mesh-checks.test.ts` accepts that convention; the viewer does not.
- The Koos card says the small arteries are moved onto the tumour (`src/skullbase/tumours.ts:173`), but v3 ships no
  artery copies for the tumour views; the Koos III AICA overlap rose from 30 % to 61 % as the tumour shrank (MB-09;
  fixed: `60f0e34`, below).
- v3's manifest centroids are stale for the inferior petrosal sinus (about 10 mm off its mesh) and the PICA origin
  (rechecked 2026-11-23, below: the PICA origin's was, and is fixed; the petrosal sinuses' are not stale).
- `public/assets/spine-manifest.json` has drifted from `src/data/generated/spine-manifest.json` (9 references
  missing, 15 citations differ): `spine_build.py refs` refreshes only the generated one.
- `public/THIRD_PARTY_LICENSES.txt` says zod 3.23.8; zod 4.6.7 ships.
- Horn 2022's printed-peak markers (`src/data/targets.ts:34-37`) lie 0.2–0.9 mm outside their own sweet-spot meshes
  (rechecked 2026-11-23, below: the maps as distributed end at the printed peaks; the markers now say so).
- After the half-voxel shift the reticulospinal tract runs more in CSF (left 25 → 42 %, right 0 → 14 %; T2 > 225 as
  the CSF mask), the left SCP less (25 → 10 %); the fornix is now held to the Neudorfer label only.
- The facial nerve definition fix (C-009) is in the skull base's `DEFINITION_EDITS` only; the brainstem card still
  shows the old text. The epilepsy "Focal seizures" view still opens with "multifocal or poorly localized", which B2
  removed elsewhere. The References pages of the DBS, brainstem, ventricles, vascular and skull base sections claim
  more about sourcing than holds (A-017, D-024, B-011).
- The skull base help lists v3's keys only, and not D, A, R, F, B (P1-19, worse); the palette check now reports 153
  near pairs (P1-22, UI-26).

**Waiting on the user (decisions, settings, outside contacts)**
- Hosting and settings: P2S-01, P2S-03 (`www` certificate), P2S-05 (verify the domain with GitHub), P2S-04 and the
  cache half of P1-15 (choose Cloudflare's proxy or another host), P2S-18 (CAA, DNSSEC, `security.txt`, private
  vulnerability reporting).
- Licences and privacy: P2S-02, P2S-10 (Morel atlas terms), P2S-11 (privacy note: wording and controller), P2S-17 (a
  private e-mail address and the laptop's host name appear in this file).
- Design system: DS-01..DS-09 (`audit/08-design/`); they also settle UI-07 and UI-15.
- Content questions (each finding holds its question): A-019, A-021 (the lead's insulated tip), B-020, B-025, B-026,
  C-012 (table), C-018, D-011 (angle), D-013, D-014, D-015, D-018 (second source), D-019, D-023, D-025, D-026, D-027
  (the skull base already names the vessel: `approaches.ts:362`), P1-18 (keep the manifest copies as a data
  interface?), P1-26 / A-018 (three uncited references).
- Model questions: MA-05, MA-07 (the right fornix's front end), MA-08 (tremor view), MA-09 (DISTAL Vim against Morel),
  MA-11 (which PPN), MA-19 (left dentate on T2), MB-14, MB-15, MB-20, MC-19 (v1 at life size?), AP-13 (keyhole
  placement), AP-14 (an operative-line camera option?).

**Done without a decision (2026-11-19, the user: "Lets do the ones that can be done without decisions").** On
`fix/audit-leftovers` (off this handoff's `17ac00e`), six local commits, not pushed:
- `379bd0f`: links (P2S-12 `c=constructor`, P2S-13 camera numbers: `okCamera`), reduced motion (UI-25) and the
  camera reported where a flick ends (UI-13), overlays, markers and the drill free their materials and lines (P1-28,
  P1-27), the page without WebGL (P1-17, UI-24).
- `84513b7`: BodyParts3D's and Wikipedia's terms today (P2S-15, `UPSTREAM_NOTE`), the meshoptimizer notice and zod
  4.6.7, the home pictures' licence (P2S-16), the served spine manifest resynced and a test that every served
  manifest is its generated file, with byte counts and shared entries checked (P1-11), stale docs (P1-21).
- `06624b2`: a note under the header when a link names something the section lacks (P1-24, `src/ui/linknote.ts`;
  v2's `#/grading` opens the atlas), the skull base help from the views' own keys (P1-19), name-keyed notes checked
  both ways (P1-25, `NOT_IN_MODEL`), dead code (P1-23).
- `be2f643`: the palette check fails on a warning or close pair not in `scripts/palette-accepted.json` and covers
  the views it skipped (P1-22, UI-26); styles through the CSS object model, palette variables as a constructed
  stylesheet, the redirect out of the inline script (P2S-20); no referrer (P2S-14); a 404 page; "View options" and
  "Indications shown" (UI-19); swatch edges (UI-16); the legend's height cap applies (UI-14); a phone held sideways
  (UI-10); panel order (UI-22); cortex label chips (UI-23); touch wording, the home disclaimer, the ventricles' help
  (UI-27); label modes stated absolutely in links, a copied link announced (UI-13).
- `6776313`: card texts against their sources: DBS A-020 (Horn 2022 46 of 80; Wiggerts 2026 matched controls;
  Wang 2020; Andrade-Souza 2005), A-022, A-023 (abbreviations), A-024, A-025, MA-08, MA-10, MA-15; tracts and
  cortex B-011, B-012, B-013, B-017, B-018, B-021 to B-023; skull base C-012 to C-017 (Signoretti 2025's table,
  Nguyen HD and MQ 2026, definitions cleaned in every model); brainstem, ventricles and vascular D-012, D-016,
  D-017 (each against its full text), D-020 (an edit table for the brainstem's definitions), D-021, D-022 in part,
  D-024.
- `fa43d6c`: midline structures stay with Side = Left (MC-17); tumour views draw the untouched left half beside the
  moved copies (MC-18); DBS and epilepsy citations say when Europe PMC records the full text as not open access
  (A-017); texts where the model differs: MB-09, MB-10, MB-12, MC-14, MC-19, AP-07, AP-12, MA-06, MA-07.
- Checks at `fa43d6c`: tsc, lint, 540 unit tests, build, palette; 209 browser tests (`CI=1`). **On the MacBook**:
  stage baselines change again (cortex label chips, swatch edges, the legend's cap, "View options").

**Done next (2026-11-20/21, the user: "Please do 1-5"; MB-09 by the user's choice "Move them off").** On
`fix/audit-rebuilds` (off `f1d867e`, PR 29's merge), local commits, not pushed:
- `2c7f462` AP-06: v1's Kawase drilling keeps its margins (the drilled piece is cut round the protected structures)
  and keeps 1 mm off the right cochlear and vestibular nerves (63 % of the cochlear nerve was inside); a unit test.
- `5cb8f24` MA-12: the arousal network's labels sit 0.5 mm right of the midline in their own file; shifted back
  (the raphe halves 72.1 and 72.0 mm³, were 32.8 and 111.2), the thin nuclei kept (the LDTg 19.1 mm³ a side, was 0.1).
- `60f0e34` MB-09: v3's tumours move the fitted small arteries they reach onto their surface, 12 copies (the Koos IV
  AICA was 65 % inside, the foramen magnum meningioma's anterior spinal artery 45 %); copies a midline tumour needs
  hold both halves (`copySides`). Not moved: the CT's own arteries (the tumours keep 0.4 mm off them already; pushed
  out of their channels they tore), v1's (its tumours keep off all of them), the pituitary stalk (the tuberculum
  meningioma surrounds it whole). Two copies keep 2.5 and 2.7 % inside, near the surface.
- `9a9052a` MB-16, MC-12: triangles that draw nothing (a corner repeated, no area in any morph shape, the same
  triangle twice) are taken out by `pipeline/triangles.mjs` in `compress.mjs`, and from 101 shipped files by
  `recompress.mjs --cleaned` (6312 triangles; reordered for size as compress does, so no file grows). Left: back-to-back
  pairs, triangles that gain area in a morph target, non-manifold edges that are the meshes' own shape (cavernous
  sinus, falx, vertebrae), the coarse transverse sinus.
- Merged `refactor/section-shell` (`1ea3a6c`, `4db106c`: P1-14, the eight entry scripts are configurations of
  `src/ui/section.ts`; link helpers in `src/viewlink.ts`; 10,370 links decoded and encoded the same before and after)
  and `fix/audit-text` (`2385139`: B-014, B-016 but three sentences, B-019, B-020 but "restiform body", B-024, D-029).
- MA-13 (committed after the others): the white-matter midline cut keeps no stubs (`pipeline/build.py`
  `midline_pieces`, `config.py` `WM_MIDLINE_MIN_PIECE_MM`; the MCP's right stubs 49 % → 0, the SCP's left 37 % → 0;
  `wm_ac`, `wm_cc`, `wm_mcp`, `wm_scp` rebuilt, the other 32 tract files byte for byte as they were). `manifest.py`
  refreshed only those four entries (centroid, bytes, source streamlines); the permission check had refused it once
  and allowed it on the second try.

**PR 30 merged 2026-11-21 (main `27ee8a6`). Done after it (2026-11-22, the user: "Let's move to the next items in
the list").** On `fix/audit-models-2` (off `27ee8a6`), local commits, not pushed:
- `ae236bc` MA-16, MA-17, MA-18: a sweet-spot mesh is the map's own surface at 50 % of its maximum
  (`build.level_surface`; it held 36 to 67 % of the regions' volume, now 88 to 97 %, the coarse tremor map 67 and
  78 %), each piece reduced gently so thin plates do not fold (the Tourette map's file 17 → 121 KB); the caudal zona
  incerta, SNc, PPN and the STN's limbic zone smoothed less (94 to 98 % of their labels, were 86 to 90 %). Only those
  ten meshes rebuilt.
- `466367b` MA-20 (and MA-17): fins (two triangles on the same corners facing opposite ways, with a free edge) taken
  out by `triangles.mjs`: 167 in 76 shipped files. The every-shipped-mesh test allows none.
- `b176779` MB-13: the accessory meningeal branch and the anastomotic veins joined to the vessels they leave; the
  ophthalmic artery's label pieces joined to one another (`OWN_PIECES`). The junction lookup skips tumour-view copies.
- `e51edd2` MB-19: an aneurysm dome with over 10 % of its surface in bone is sited afresh on its artery's wall within
  5 mm (the ophthalmic one moved 4.3 mm, now points up, back and towards the midline; 46 % → 0 of the dome in bone);
  a nidus's junctions in or near bone are moved into the cranial cavity (grade III: 93 of 241). The vascular section
  again follows v3's vessels (it had not been rebuilt since the cerebellar arteries were lifted off the brainstem):
  26 files changed, 108 the same vertex for vertex and kept as shipped. `compress.mjs` cleans triangles again after
  quantisation.
- `b70ff92` D-028 (the owner: "please move them"): in Z-Anatomy's own model (before any fit) the oculomotor nucleus
  lies at the level of the inferior colliculus and the trochlear nucleus at the aqueduct's lower end (along the
  aqueduct, from its middle: superior colliculus −0.1 mm, inferior −4.4, oculomotor nucleus −4.9, trochlear −10.6).
  The oculomotor, accessory and trochlear nuclei are moved together 4.8 mm up along the model's aqueduct before the
  fit (`brainstem_build.nuclei_rise`; `brainstem_build.py nuclei` redoes only them), so that the oculomotor nucleus is
  level with the superior colliculus; each card says so and gives its level from Ruchalski and Hathout 2012
  (PMC3366251, full text). The accessory nucleus's upper end stands above the model's cut midbrain.
- `2efc489` MB-11 (the owner: "cut"): the routed nerves III to XII began 0.9 to 3.7 mm inside the fitted brainstem and
  are cut at its surface (`skullbase_v3_roots.py`, run after the junctions in v3's chain; then the tumour step, whose
  nerve copies follow). The petroclival meningioma and what it pushes changed a little (no channels for the stubs).
  Left then: the trochlear nerve ran up to 4.4 mm under the fitted midbrain's surface for a third of its length
  further along; lifting it ring by ring tore the tube (done since: the trochlear entry below).
- **MB-07 done as a refit (the owner, 22 November: "I think a refit would be good").** On `fix/hindbrain-refit` (off
  PR 31's branch), pushed as PR 32 on 23 November at the owner's word:
  - `skullbase_pfossa.py` has a new fit term, "v4": this CT's fourth-ventricle fluid (deep fluid further than 8 mm
    from bone, within 8 mm of the carried model's ventricle: 0.5 ml, its upper part) inside the model's fourth
    ventricle. In the RBF stages only: in the affine stage it moved the whole model (midbrain 6 mm) and folded the
    carried courses. The CT's fluid outside the fitted ventricle falls from 48 % (worst 4.9 mm) to 16 % (1.2 mm); the
    other terms are as they were. The parts move: pons a median 2.0 mm, midbrain 4.0 (2 mm of it to the left: the old
    ventricle's top lay 2.5 mm right of the CT's), culmen 3.9, medulla 0.5.
  - The ventricles section takes that ventricle as its fourth (`ventricles_build.v3_fourth`): its drawn fourth
    ventricle is the skull base's, softened and joined to the aqueduct as before. The two overlapped 52 % and 40 %;
    now the section's holds 94 % of the skull base's, and none of it lies in the drawn cerebellum.
  - What followed in v3: the nerves' roots, the trigeminal ganglion and its divisions and the cavernous triangles
    move with the carried courses (about 1 mm), so the skull was carved again round V2 and VI
    (`skullbase_v3_skull.py`) and the approaches cut again: every bone and approach bone copy is re-meshed (the same
    surfaces). Koos IV sits lower (15.8 ml, was 18.4).
  - Rules changed on the way: `PUSH_ROUNDS` 40 → 120 in the clearance (the AICA under the lifted far-lateral
    cerebellum); a fitted course's last sharp corner is rounded where it lies (`skullbase_v3_base.round_corners`: the
    left AICA turned 119°); the far lateral shape's bone correction repeats; a tumour view's moved arteries go away
    from the tumour's middle, not the shortest way out (most of the AICA lies in Koos IV, and the shortest ways tore
    it); the retrosigmoid corridor check allows 2 % (22 of 1904 points; was 1 %); `skullbase_v3_roots.py` skips the
    chiasm's files in a full rebuild.
  - **The chain's order that settles** (routes, the cavernous constraints and the skull's carve feed one another):
    `skullbase_pfossa.py`, then `skullbase_v3.py`, `skullbase_v3_cavernous.py`, `skullbase_v3_skull.py`,
    `skullbase_v3_approach.py`, `skullbase_v3.py`, `skullbase_v3_cavernous.py`, `skullbase_v3_endonasal.py`,
    `skullbase_v3_chiasm.py`, `skullbase_v3_tumours.py`, compress, finalize; then `skullbase_ct_openings.py` and
    `skullbase_build.py ct finalize`, `vascular_build.py`, `ventricles_build.py` (15 minutes). The skull fit's cache
    key hashes `skullbase_ct.py`, which `b57bce7` refactored without touching the fit: the cache was copied to the new
    key (`skull_fit_c47edd211b32f64a.npz`).
  - Shipped files kept as they were where the refit did not touch them: a file is restored when its build file is byte
    for byte as before, or its vertices and shapes match the shipped one's.
  - **Seen on the CT, not acted on:** about 1.6 ml of fluid above and behind the ventricle (the supracerebellar and
    quadrigeminal cisterns, joined to the ventricle's fluid at this resolution) lies about 80 % inside the model's
    culmen and tectum, before and after. Fitting to it would lower the superior vermis. **The owner's decision
    (23 November): the cisterns stay as they are.**
- **The trochlear nerve laid round the brainstem (the owner, 23 November: "Let's go with trochlear").** On
  `fix/trochlear-course` (off `fix/hindbrain-refit`), local:
  - **What the refit had done, unnoticed when PR 32 was pushed:** with the hindbrain moved, the routed trochlear
    course lay inside the fitted brainstem from its start for 18.2 mm (left) and 16.5 mm (right), and the root cut
    (MB-11) took all of that off: the nerve in PR 32 begins at the front of the pons. No other nerve's cut changed by
    more than 1.5 mm. PR 32's auto-merge was paused for this fix.
  - **Why the course is wrong at its source:** in Z-Anatomy's own model, before any fit, the trochlear nerve's line
    lies 1 to 3 mm inside the pons mesh's upper rim, under the midbrain, for its first 38 mm; its first centimetre is
    the way through the brainstem (from in front of the aqueduct across the midline behind it). The posterior fossa
    fit carries it faithfully (the carry's weight is 1 there), and `skullbase_nerves.route`, which knows bone but not
    the brain, then cuts the loop off as a chord through the brainstem.
  - **What is drawn now** (`skullbase_v3_roots.py`, `ROUND`): from where the fitted course runs furthest back, moved
    straight back onto the surface, the least-cost path over the surface (outside the midbrain, pons, medulla,
    superior cerebellar peduncle and fourth ventricle, and off the drawn arteries and veins; each step costs more the
    further it is from the fitted course) to where the routed tube has left the brainstem; smoothed, the pushes back
    out spread along the line so it turns wider than the brainstem's edges, and blended into the routed line over its
    next 3 mm. From there on the routed tube keeps its vertices, so the cavernous sinus, its triangles, the superior
    orbital fissure and the tumours are as they were (the tumour step rerun: no file changed). The nerve leaves the
    back of the pons 6 to 8 mm from the midline, below the inferior colliculus, runs in the groove between the pons
    and the midbrain, for most of the way between the posterior cerebral artery above and the superior cerebellar
    artery below, and comes down in front of the pons; 74 mm (left) and 67 mm (right) long (70 and 63 mm since the
    hook at the cavernous sinus went, below). Its first 7 to 9 mm run
    inside the cerebellum's mesh, which lies against the brainstem there (the model has no fissure).
  - The step now takes each nerve from the file its source wrote, so it can be run again on its own
    (`pipeline/.venv/bin/python -I -W ignore pipeline/skullbase_v3_roots.py`, then `compress.mjs skullbase-v3
    tb_trochlear_nerve_iv.cleared.glb` and `skullbase_v3.py finalize`); the other nine nerves' files come out byte
    for byte as before. Only the trochlear nerve's file and card, the manifest and the modification record changed.
  - Validation 923/923 (two new checks: the trochlear nerve's centre line nowhere more than 0.75 mm inside the
    brainstem); a unit test that the nerve begins behind the midbrain's middle on each side.
  - **Left as it was:** the brainstem section's own trochlear nerve (the MNI model) is another file and was not
    looked at.
- **III and IV come to the cavernous sinus in one bend (the owner, 23 November: "Yes on both").** On
  `fix/trochlear-corner` (off PR 32's head `cbdeaeb`), local:
  - **What was wrong:** `skullbase_v3_cavernous.py` spliced each nerve from its route's point nearest the dural
    entry drawn there. The routes pass 2.3 to 4.4 mm from those entries, so each nerve ran past its entry and hooked
    back to it (turns of 108 to 155° within 3 mm); the trochlear nerve then climbed 4 mm to its level in the wall
    within 5 mm. It was so before the refit.
  - **The rule now** (`ENTRY_LEAD_MM`, `lead_in`, `ENTRY_GAP_MM`, `ENTRY_STEP_MM`): the oculomotor nerve's splice
    begins 12 mm and the trochlear nerve's 10 mm back along the route. The oculomotor nerve's straight way to its
    entry cuts the posterior clinoid (its route runs over that process's top, its entry lies below and beside it),
    so its lead-in is relaxed off the CT's bone (1 mm where there is room; the centre line keeps 0.46 mm off on the
    left, 0.90 mm on the right; before 0.66 and 0.41 mm). The trochlear nerve's first point in the wall lies at least
    5 mm in front of its entry, so it climbs to its level over 9 mm. Both curves' points lie 0.3 mm apart, so their
    tubes' rings are 0.6 mm apart as on the routes (the spline's own steps gave rings up to 1.6 mm apart).
    Sharpest turn between 0.5 mm steps: III 38° and 41° before, 15° and 11° now; IV 55° and 48° before, 11° and 7°.
  - **The middle (supratrochlear) triangle changed with it.** Its front corner was "where III and IV come closest
    in front of their entries". In the wall the two run side by side 1.6 to 1.9 mm apart, so that place was decided
    by the search's starting point: 4 mm in front of the entries on both sides, because the trochlear nerve climbed
    steeply there. With the gentler climb it fell 7 mm in front of them on the right and at the fissure on the left. The
    corner is now the furthest-forward point within 0.1 mm of their least distance, behind the fissure
    (`front_most`, `SIDE_BY_SIDE_MM`): at the superior orbital fissure on both sides, as the inferior triangle's
    already was. The triangle is 22 mm long and 48 mm² on each side (was 13 and 15 mm²). v1 keeps the old rule
    (`triangles(..., side_by_side=0)`). The inferior and superior triangles' front corners moved 0.1 to 0.4 mm.
    **The owner has not seen this change yet: it is in the report of 23 November.**
  - **What changed with them:** the tumour copies that keep a channel for these nerves (Knosp 3A, 3B, 4, the
    tuberculum sellae meningioma), the endonasal grid (the sinus's medial-wall steps, 3 and 5 mm³ larger), the trochlear
    nerve's laid part (it blends into the new curve: 70 mm on the left, 63 mm on the right; sharpest turn 22° and
    20°). No artery, vein or other nerve file changed; clearances from vessels, brain and other nerves are within
    0.1 mm of before.
  - **Chain run:** `skullbase_v3_cavernous.py`, `skullbase_v3_endonasal.py` (clearance, junctions, roots),
    `skullbase_v3_chiasm.py`, `skullbase_v3_tumours.py`, `compress.mjs skullbase-v3` for the nine changed shipped files,
    `skullbase_v3.py finalize` (923/923), `skullbase_ct_openings.py` and `skullbase_build.py ct finalize` (228/228,
    no file changed). `sbv3-fit.json`'s `drawnBone` keeps the full rebuild's values but for these two nerves (run
    after the chiasm step, the clearance also measures the chiasm, the tracts and the confluence, which a full
    rebuild does not).
  - **Left as they were then (both done on 2026-11-23, see "The abducens nerve at Dorello's canal" below):** the
    abducens nerve has the same hook at Dorello's canal (turns up to 80° between 0.5 mm
    steps on the left); the skull is carved round that nerve, so smoothing it means the skull step and every bone
    and approach copy again. **Found on the way, not fixed:** `skullbase_v3_cavernous.centre_lines` tries 8-sided
    rings first, and a 6-sided tube whose vertex count also fits 8 sides is read wrongly (17 of v3's tubes now). Of
    those it reads the right abducens nerve (the skull's carve round it), the greater petrosal nerve on both sides
    (its seat on the skull, the posterolateral and posteromedial triangles, the Kawase cut) and the right mandibular
    nerve (the Kawase cut). The centres it returns stay within the tube, so the error is under the tube's radius
    (0.3 to 0.5 mm); `skullbase_v3_roots.tube_part` reads the same tubes rightly. Mending it changes the skull's
    carve, so every bone copy again.

**Still left without a decision, and why not done this round:**
- MC-13 (v1's bone raster) and MC-15 (v1's right "Insula") were done on 2026-11-24: see "v1's bone field on its
  meshes" and "v1's brain step gives the same files every time". (AP-11, AP-15 and MC-16 were done on the night of 2026-11-24, same section.) MA-17's rest: the
  sensorimotor GPi's 18 edges shared by more than two triangles (in the label's own shape).
- Text for the owner: done on 2026-11-25 ("The four text questions answered" below).
- Engineering left: P1-08 (release memory: the audit says only if phones still struggle, unmeasured), P2S-19
  (dependency majors, through Dependabot one at a time), P1-27's `preserveDrawingBuffer` (the browser tests read the
  canvas) and `dist/` in git (a workflow choice). UI-14's legend was done on 2026-11-25 ("The legend on the view or beside it" below). UI-27's shorter phone
  disclaimer and UI-22's jump row were done on 2026-11-24 ("The notice folded on a phone" and "A row of jumps in the
  long panels" below).
  Done on 2026-11-23 (below): UI-13 (Back history, measurements and the endonasal endoscope in links), the
  ARCHITECTURE.md, the cortex's `ax=abc`, the endoscopes' keys in the help.

**From the audit's roadmap (`audit/07-roadmap.md`), not started:** teaching tours, approach comparison, side-by-side
targets, sourced lead trajectories (no source yet), a changelog page, a coordinate readout relative to a chosen
landmark, a text alternative to the 3D view; one claim schema with review dates and a reference-check script
(section 4); surface anatomy, one landmark schema and a frame registry (section 5); one asset contract in the
pipeline, preview deployments, `dist/` out of git, fit checks that fail both ways beyond the brainstem (section 6).
The tract data (section 2) is done as far as open data go: the acoustic radiation is a shell from the Pandora atlas
(below), the DRTT has been crossed and uncrossed since B4, and the optic radiation keeps HCP-1065's streamlines (Pandora's
starts at the lateral geniculate body, but its loop reaches only 4 to 5 mm further forward). Done from it: help and reset, cards into view, "what this bundle shows", surgical views,
loading per view, side effects, geometry checks and browser tests in CI, a linter, figure export, isolate and
per-structure opacity, slices under the cortex, the citation panel, keyboard control of the 3D view.

## Three reference labels that showed their id (desktop, 2026-12-07)

Task O1 of `.claude/opus-tasks-2026-12-07.md`. Where a section's label table has no row, a reference's label falls back
to its id, and three did: `hansen2021` and `warrington2020` in the DBS list's "Atlases and datasets"
(`DATASET_LABELS`, `src/data/references.ts`) and `aosurgeryrefpedicle` in the spine's (`REF_LABELS`,
`src/spine/index.ts`). **The owner's choices of 7 December:** "Hansen 2021 (Pandora atlases)" and "Warrington 2020
(XTRACT)", in the style of the list's other datasets; the two AO Surgery Reference pages told apart, "AO Surgery
Reference (C2 pars screw)" and "AO Surgery Reference (C2 pedicle screw)" (the pars page's label was plain "AO
Surgery Reference").
- **Test:** `tests/unit/references.test.ts`, "no reference shows its id as its label", over every section's list
  (`src/data/all-references.ts`). Only these three were found.
- **Also found, waiting for the next spine rebuild:** the spine list labels two different papers "Li 2025" (`li2025`,
  Li G et al., atlantoaxial dislocation; `lic2025`, Li C et al., C2 ganglionectomy). The owner chose "Li G 2025"
  and "Li C 2025", to be done **together with the next spine rebuild**, because the C2 ganglion's "how it is drawn"
  text in the generated data says "(Li 2025)" (`pipeline/spine_build.py:1849`, and its comments). Then also: the
  labels in `REF_LABELS` (`src/spine/index.ts`); "Li 2025" in `src/ui/spine-atlas.ts` (the C2 measurements, twice)
  and `src/ui/spine-pages.ts` (the Methods page's C2 note, twice); the two browser assertions on the C2 root's
  card (`tests/e2e/smoke.spec.ts`, `toContainText('Li 2025')`); the spine's label rule
  (`tests/unit/spine.test.ts`, `/^[A-Z][A-Za-z-]+ \d{4}$/`) widened to allow an initial; and a test that no two works
  in one list share a label (only this pair does today).
- **Not run:** `npm run check:references`. It compares each citation's author, year and title with the record, over
  the network; only labels changed, no citation.
- **The "What changed" page:** entries for pull request 70 (the page itself, a site addition of 6 December) and 71
  (joined to December's line on the site), with their rows in `MERGED`. This pull request's own entry follows in the
  next one, once its number and day are known.

## Linux picture baselines taken out of git (desktop, 2026-12-07)

103 `*-linux.png` pictures in `tests/e2e/smoke.spec.ts-snapshots/` had been tracked since commit `af85359`
(15 November, the white-matter tracts' audit B4): added in one go, by mistake, and never updated. Nothing used
them: CI skips picture comparison (`ignoreSnapshots` in `playwright.config.ts`), and the baselines that count are
the macOS ones (`*-darwin.png`, 103 files, untouched). **The owner said on 7 December to remove them.** They are
removed, and `.gitignore` now ignores `tests/e2e/*-snapshots/*-linux.png` so they cannot be added again by
accident. On the desktop, run the browser tests with `CI=1` as before; a run without it writes local Linux
pictures, which git now ignores.
- **The "What changed" page:** pull request 71 merged on 7 December; its entry joined December's line on the site
  itself in the reference-labels pull request.

## The "What changed" page (desktop, 2026-12-06)

Item 5 of `.claude/opus-plan-2026-11-24.md`; the owner asked for it on 6 December, before the MacBook baselines.
- **The page** `changes/index.html` (`src/changes-main.ts`, in `vite.config.ts`'s inputs), linked from the home page's
  About card and from the end of every section's Credits page (`src/ui/section.ts` appends it to whichever page is
  called `credits`). No 3D code.
- **The entries** are data, `src/data/changelog.ts`: date, section, kind (`correction`, `addition`, `site`), one or two
  sentences, the pull requests. Drafted from the merged pull requests' own descriptions (1 to 69) and this file, and
  read by the owner before the pull request. In each month: corrections, then additions, then one line on the site;
  each newest first.
- **Tests:** `tests/unit/changelog.test.ts` holds the merged pull requests with their merge days; it checks each
  entry's shape, that every pull request an entry names was merged and that the entry carries the day of its last
  one, that every merged pull request is in some entry, and the order. `tests/e2e/changes.spec.ts` opens the page
  from the home page and from the ventricles' Credits page.
- **Adding an entry:** add the pull request and its merge day to `MERGED` in the test, then the entry. The test fails
  until every merged pull request is in an entry.
- **Left out on purpose:** pull request 61's description says that before it the cerebrum and cerebellum shared 32 ml
  along the tentorium; that was fixed by pull request 5 (12 November), so the tentorium entry of 1 December does not
  repeat it.

## The DBS references nothing cited, removed (desktop, 2026-12-06)

The review of 30 November (R1 point 10) found five references in the DBS list that no card, table or page cites:
Tagliati 2014 (a meeting abstract), Williams 2014, Perez Rodriguez Garcia 2025, Santyr 2026 and Maamary 2023 (a
trial protocol). They came from the original teaching page, and the References page listed them only for that. **The
owner chose on 6 December to remove all five** (`src/data/references.ts`). The test that the port keeps every
reference of the original page now names the five as removed, and a new test (`tests/unit/content.test.ts`, "every
reference is cited by something…") fails if a reference other than an atlas or dataset is cited by nothing. Atlases
and datasets (topic `atlas`, 19 uncited by a card) are listed on purpose: they are the sources the section's geometry
is built from (audit A-016).
- **For the owner, not changed:** three references show their id as their label. `hansen2021` and `warrington2020`
  in the DBS list's "Atlases and datasets" (they are not in `DATASET_LABELS`), and `aosurgeryrefpedicle` in the spine
  list (not in `REF_LABELS`). Proposed labels: "Hansen 2021 (Pandora atlases)", "Warrington 2020 (XTRACT)" and "AO
  Surgery Reference" (as `aosurgeryref`).

## The review of 30 November: its three wording points reworded (desktop, 2026-12-06)

The review's R2 points (`.claude/review-opus-2026-11-30/FINDINGS.md`, "Evening, CONFIRMED wording points"), each
source re-read in its open full text, two alternatives each put to the owner (`.claude/wording-points/DRAFTS.md`,
quotes checked against `fulltext/`). **The owner's choices of 6 December**, applied:
- **Conduction aphasia** (`src/cortex/syndromes.ts`, "Where"; Buchsbaum 2011): "across studies the lesions overlap
  most in … area Spt" became "in 14 patients the place where the lesions overlapped most matched area Spt in the
  posterior planum temporale, as an fMRI analysis of 105 people from five studies defines it" (the lesion overlap is
  one sample of 14; the five studies are the fMRI). Binder 2015, the sentence's other reference, is in PMC but not
  open access and could not be read.
- **Pterional approach** (`src/skullbase/approaches.ts`, "Lifting the frontal lobe", and the pterional tour's step in
  `src/skullbase/tours.ts`; Yilmaz 2025): the sentence had been the caption of the paper's orbitozygomatic figure
  (Figure 22, which also lists the orbit); both places now follow the pterional section: "Dissection between the
  frontal and temporal lobes exposes the middle cerebral artery and its branches; once the fissure is dissected,
  retractors give access to the anterior and middle skull base."
- **Transcortical motor aphasia** (`src/cortex/syndromes.ts`; Levy 2025): "only damage to the pre-SMA set apart those
  with the deficit" became "a further test suggested more pre-SMA damage in those with the deficit", as the SMA
  region's card (`src/cortex/regions.ts`) already says. The paper's Results say rank-sum tests "suggested" it (p =
  0.03, one of nine variables; the aslant tract p = 0.06); its Discussion says "only". 

## The review of 30 November: the cortex's held side and the web findings fixed (F2, R1) (desktop, 2026-12-05 and 06)

Branch `fix/review-2026-11-30` (off `main` at db4722d, `main` merged in after PR 66), **not pushed**. The findings are in
`.claude/review-opus-2026-11-30/FINDINGS.md` (main checkout, not in git): F2 and R1's eleven points are done here; F1
(the needle) was PR 62 and the ganglion PR 66; R2's wording points are the owner's. Front end and tests only: no
pipeline, no shipped data but the cortex cards' notes on hemispheric dominance and their references (below). Scratch (the progress file, the
measurements, the test logs, the variant not taken): `.claude/review-fixes-work/` in the main checkout; read its
`PROGRESS.md`.

- **F2, a syndrome or surgical region holds its side** (`src/cortex/state.ts`: `fixedSide`, `synOpens`). The labels
  exist on both halves of the template, so with "Right" or "Both" a left-sided syndrome's colours were drawn on the right
  under a card that says "On the left hemisphere", and `#/atlas?syn=neglect` alone opened both hemispheres from the left.
  **The owner's decision (6 December): the side is locked.** A one-sided syndrome or region is drawn on its side only:
  a link's `h=`, the toolbar, the H key and Reset view cannot change it (`decodeCortex`, and `sanitize` in
  `cortex-main.ts`); the other hemisphere buttons are off, with a title saying why. A bare `syn=` link opens the
  syndrome's view, side and camera as its chip does (the plan's camera is the syndrome's: `cortex/scene.ts`). Bálint
  syndrome (both sides) and the field defects (either side) leave the side free.
  - **The notes on hemispheric dominance** (`src/cortex/dominance.ts`). The owner asked that the reader be told that
    the dominant hemisphere is not everyone's left, with sourced percentages, with the differences between functions
    shown, and with language divided between the sides said. **Their choices of 6 December:** the language note as a
    range with its caveat (no source gives ambidextrous people apart: they are pooled with left-handers); the sentence on
    divided language added to it; each other function its own note; and a longer folded part with the figures.
    Each one-sided item has a kind (`dominance` in `syndromes.ts` and `regions.ts`), and its card a line under its
    heading, in sight and not in a folded part, each run of sentences followed by its sources:
    - `language`: the six syndromes of the aphasia group and all five surgical regions (drawn on the left as the
      language-dominant side). Sources: Mazoyer 2014, Carey 2014, Badzakova-Trajkov 2010; Labache 2020 and
      Villar-Rodriguez 2026 for divided language.
    - `attention`: hemispatial neglect (Badzakova-Trajkov 2010); `faces`: prosopagnosia (the same);
      `praxis`: limb apraxia (Kroliczak 2016, no percentage: the series are small).
    - `gerstmann`: Gerstmann syndrome, the plain line without figures (no measured dominance was found), from the
      card's own Shahab 2022.
    - none: Bálint syndrome and the field defects, whose side stays free.
    The folded part **"Hemispheric dominance"** (fold kind `dominance`, the second-last part of the card, closed at
    first) is the same six sentences on every card that has a line, each clause with its sources; a figure that a
    source read reports from a paper that could not be read is said to be "as reported in" that source (five clauses).
    The hemisphere buttons that are off say the item's name and side and then the first sentence of its line
    (`heldSideTitle` in `cortex/state.ts`). The 17 papers are in the cortex's reference list with their PubMed
    records, PMIDs and PMCIDs (`DOMINANCE_REFS`, merged into `CTX_REFS`) and under their own heading on the Sources
    page; the preprint among the sources read is not used.
    - **Where the sources and the decisions are kept:** `.claude/dominance/` in the main checkout, not in git:
      `SOURCES.md` (28 sources with every figure's place and a quote, the full texts beside it), `DRAFTS.md` (the
      alternatives; section 2 is the folded part), `DECISIONS.md` (the texts as accepted). The texts in the code are
      those, word for word; `tests/unit/dominance.test.ts` holds a copy of each, each item's kind, each clause's
      sources, and the notes' figures as `SOURCES.md` records them: change the site's text and the test's together.
    - **Made exact (the owner's decision of 6 December, after the first build):** the language note's ranges are the
      cited figures' own ends, "about 87–95 % of right-handers and 64–84 % of left-handers and other
      non-right-handers" (right-handers 87 to 95.3 %, the others 64 to 83.7 %; the first draft had rounded each end to
      the nearest five and said "left-handers" for groups the sources pool); the folded part says "left-handers and
      other non-right-handers" for the pooled Wada figure and "non-right-handers" for Villar-Rodriguez 2024's sample.
  - A changed expectation: `tests/unit/regions.test.ts` held that a link's `h=R` is kept with a region; the view is
    kept, the side is the region's.
- **R1-1:** with the text version open, the page's keys no longer act on the view behind it (`ui/section.ts`).
- **R1-2, the legend's shift.** The open legend moved the picture right by half its width whatever the stage's size,
  while the camera fits the model to the smaller of the stage's width and height: measured on the rendered pages, at
  1440 × 900 and 1280 × 800 that cut 3 to 9 % of the cortex, the tracts and the ventricles off at the right edge, at
  1024 × 768 a fifth to a quarter. **The owner's decision (6 December): the limited shift** (`legendShift` in
  `ui/legendbox.ts`): half the legend's width, but no further than the stage has room beside the square the model is
  fitted to, (width − min(width, height)) / 2. None at 1024 × 768, at most 77 to 86 px at 1280 × 800 and 1440 × 900 (it
  was 70 to 172), unchanged on a wide screen.
  - **The coverage test** ("the open legend covers under a tenth of the model…", 1440 × 900) counts the DBS section's
    model **without the faint whole-brain shell**, by the same decision: the shell fills the stage with or without a
    legend. Counted so, 0.3 % of the DBS model lies under the legend (11.2 % with the shell); the 10 % limit and the
    other sections are as they were (at most 0.8 %).
  - **Not taken:** fitting the camera to the width the legend leaves (built and measured: nothing under the legend,
    nothing more cut, models 0.73 to 0.96 of their size at laptop widths). The camera then follows the legend's width,
    which follows its rows: from Koos I to Koos III the legend grows 8 px and the camera moved 1.3 %, against "from one
    tumour to another the camera stays". It is kept whole in the scratch folder (`variant-c-files/`), with the numbers
    (`legend-variants.jsonl`, `legend-built-c-table.txt`).
- **R1-3, R1-5, the text version.** Grouped as the legend groups the view: six pages record their legend's group rows
  as they draw them (`lgGroups`, `legendGroups()`: skull base, spine, cortex, brainstem, ventricles, vascular), and
  `textGroups` (`ui/textview.ts`) lists a structure under its row's name ("Bones", "Nerves", "Landmarks"). The DBS and
  tracts legends list their structures one by one: those stay grouped by the part each plays, and the line under the
  heading says which grouping is used. In the cortex a lobe's group holds the labels the view colours; the grey ones
  stay under "Shown for context". While structures are still on their way the dialog says so (a status line inside the
  dialog), and the list is completed when they arrive, the heading and the focus kept (`Viewer.loadingNow()`).
- **R1-4, tours** (`src/skullbase/state.ts`: `stepState`, `settleTour`). A link with a tour's step and no view of its
  own (`#/atlas?tour=pterional&ts=3`) opens the step's view; it opened the cranial floor under the step's card. A tour
  is kept only in its step's own view: choosing another view leaves it (the chips, a link, Back alike). A link's own
  `g=` wins: with another view the tour goes, without a note.
- **R1-6, R1-7, focus** (`ui/skullbase-atlas.ts`). "Take the tour" puts the focus on Next; after Leave, Finish or
  Escape from the tour's card it goes to "Take the tour", or to the folded "About …" heading that holds it, or to the
  panel (each tried in turn: content of a closed `<details>` has a place in the layout in Chromium and takes no focus,
  so `offsetParent` does not tell). Each step is said through the page's live region (the step's own paragraph was a
  live region that arrived filled). "Measure positions from here" keeps the focus, there and back.
- **R1-8:** the saved image's legend prints a row's name without its controls (`legendRowText` in `ui/figure.ts`): it
  printed "Nerves (21)▸".
- **R1-9, the reference check** (`src/data/all-references.ts`: `pmidOf`, `pmcidOf`, `lookupOf`;
  `scripts/check-references.ts`). Every reference with an identifier is looked up, wherever it holds it: Reich 2000's
  PMID stands only in its PubMed address and was never looked up. The script also lists look-ups a server did not
  answer apart from "Not found". **The script has not been run since** (it needs the network).
- **R1-10, tests made to hold what their names say:** the references' year check (the label's year is the citation's
  year, also for "2019a"); the tours' views on v3's own table; the text version on five sections' real opening views;
  the folded notice on the nine texts the pages ship, read from the entry scripts; the ventricles' read-out read in the
  browser; the phone notice's 40 px at 375 × 812.
- **R1-11, the smaller points done:** a tour's step is its whole view (a measurement or a structure's own opacity no
  longer stays); a link's `fr=` naming a landmark the section does not have is said in the link note (skull base,
  ventricles); another setting changed in View options no longer opens a legend that started closed.
- **Left, and why:**
  - the catheter, endoscope, lead and screws are not in the text version: listing them the way the needle is listed
    would also put them under "Show only this" and `hid=`, which those overlays do not follow;
  - the picture still steps sideways with the legend's width where the room is not the limit (wide screens);
  - the shared "every cited reference resolves, none unused" helper of the plan's item 3 is not written: each section
    keeps its citations differently, and a scan of the sources gave false alarms;
  - for the owner: the five DBS references cited by nothing (meta2014, williams2014, brainsci2025, fmri2026, bmjno);
    cavalheiro2015's "da Costa MD" against "MDS" (not checked against the record); two DBS references and one spine
    reference whose short label is their id (hansen2021, warrington2020, aosurgeryrefpedicle);
  - the field defects' card says "either hemisphere (the left is shown)" also when the reader has switched to the
    right; a failed structure is not named in the text version (the stage's own notice names it).
- **New sentences on the site** (drafts for the owner): the text version's "Some structures of this view are still
  loading: the list is completed when they arrive." and "The list is now complete."; its line "…, grouped as in the
  legend."; the headings "Ventricles (see-through)" and "Brain, fitted (see-through)"; the link note's "the landmark
  “…”"; the hemisphere buttons' "… is shown on the right hemisphere only"; the Sources page's paragraph under
  "Hemispheric dominance"; and the dominance notes above (the owner's accepted texts).
- **Tests:** unit tests for each fix that has logic outside the browser (`syndromes`, `regions`, `dominance`,
  `viewprefs`, `textview`, `tours`, `figure`, `references`, `disclaimer`, `links`); fourteen browser tests named "review …" at the
  end of `tests/e2e/audit-fixes.spec.ts`, one a finding. The counts on the merged tree are in the scratch folder's
  `PROGRESS.md`.
- **MacBook baselines:** the pictures taken with the legend open change at 1280 × 800 (the shift is smaller); the
  macOS baselines are older than the legend's shift itself (15 against 25 November), so they were due anyway.

## Skull base v3: the trigeminal ganglion as a crescent of the published size, the needle drawn to 30 mm (desktop, 2026-12-02 to 06) — built, not committed

Branch `fix/ganglion-shape` (off the junction branch at f974da3), nothing committed. The checker of 1–2 December
(`.claude/ganglion-check/`: `SOURCES.md`, `logs/geom.log`) found the ganglion drawn as a 28 mm hook: each division's route
was cut back from its foramen by Chaware 2023's mean length and the ganglion drawn THROUGH the three origins, which lie
18–19 mm apart on this CT (27.4 mm is V1's length, not the ganglion's). Scratch (scripts, logs, the snapshot before,
screenshots, the drafts of every changed sentence): `.claude/ganglion-fix/` in the main checkout; read its `PROGRESS.md`.

- **The rule** (`pipeline/skullbase_v3_base.py`: `crescent()`, `_Seat`, `seat()`, `join_division()`, `trigeminal()`; every
  number a named constant). The ganglion is a flat crescent of Chaware's mean size: 15.39 mm between its horns, 4.39 mm
  across its middle, 2.54 mm thick; its two margins are arcs through the horns. V3 leaves its lateral horn, V2 the middle
  of its convex margin, V1 its medial horn (`TG_ORIGIN_AT`). Its concave margin's middle faces the porus trigeminus
  (`skullbase_v3_tentorium.PORUS`, seen from above). Its seat (`seat()`): the floor under it is the height map, going down
  from z +4, of the lowest place 1 mm (`TG_CLEAR_MM`) off the bone mask and off this patient's petrous carotid as traced
  (`trace_carotids` now runs before the trigeminal complex); the flat body takes, of all tilts up to 45° about its long
  axis and about its symmetry axis, the one that leaves the least mean gap to that floor. Its place (the middle of its
  centre line seen from above: two numbers, searched every 0.5 mm, then 0.1 mm) is the least-squares fit of the three
  straight distances from the divisions' origins to the foramen ovale, foramen rotundum and superior orbital fissure
  landmarks against Chaware's means 4.54, 11.23, 27.38 mm (he measured with a calliper: straight). Each division is then
  routed anew from its origin through its foramen to 5 mm past it (the traced carotid counted as a vessel) and rounded
  into its old route by one cubic curve; the root is routed from the pons to the middle of the concave margin. The
  ganglion's mesh is the crescent itself (470 vertices a side), no longer a tube. The "Meckel's cave" landmark is the
  middle of the ganglion's centre line.
- **The owner's decisions** (relayed by the coordinator): 2 December: a crescent of the published size fitted to the
  three lengths, the residuals reported; after the first stop (no 15 mm crescent meets all three within 3 mm on this CT,
  because the superior orbital fissure and the foramen rotundum lie 8.8 / 7.1 mm apart while V1 − V2 is 16.2 mm): all
  three lengths by least squares with the origins at the horns and the middle, the residuals accepted and stated on the
  page. 5 December: the guard in the cavernous step (below); the needle drawn to 30 mm (below); its medial angle's change
  accepted.
- **Choices made without the owner (the coordinator's defaults or mine; each a constant or a few lines, to confirm):**
  the seat rule and its 45° bound (`TG_TILT_MAX_DEG`; both sides end with the roll AT the bound: the ganglion stands 49.5°
  (right) and 50.8° (left) from level, its medial horn 10.9 mm above its lateral horn, so from the side it reads as a
  sickle standing on the slope between the carotid canal and the sphenoid body, not lying on a floor); the concave margin
  1.5 mm deep (`TG_HOLLOW_MM`: no source gives it); the landmark's definition; the 1 mm clearance applied to the carotid as
  to bone; the divisions' new first stretch (`TG_JOIN_PAST_MM` 5, the rounding); a "next best place" read-out in the fit
  report (`otherPlace`); a new failure in `skullbase_trigeminal.py` when a needle clear of the drawn bone runs through CT
  bone above 300 HU; the vascular noise rule extended to the meshes' times (below); four card texts tidied after the
  chain and set in the manifest by script (below).
- **The fit as built** (`sbv3-fit.json` `trigeminal`; drawn straight length, its difference from the mean): right V1
  23.87 mm (−3.51), V2 15.15 (+3.92), V3 6.37 (+1.83), rms 3.22; left V1 25.24 (−2.14), **V2 17.33 (+6.10; the owner's
  limit was 6.5)**, V3 8.57 (+4.03), rms 4.40. The left choice is not sharp: the best place at least 1.5 mm away (1.7 mm)
  has an rms of 4.44 (V1 −4.29, V2 +4.58, V3 +4.44); on the right the next best (1.9 mm away) has 3.65 against 3.22. An
  offline run with the carotid read back from its tube and rounded landmarks landed 1.6 mm away on the left (V2 +4.75), so
  a rebuild on the MacBook may move the left ganglion by that much. Centre right (17.2, −2.2, −3.23), left (−16.1, −3.9,
  −0.81); horns right (21.84, −5.27, −9.71) and (10.98, −6.04, 1.18), left (−20.30, −7.29, −7.42) and (−9.42, −7.06, 3.46).
- **Before → after** (the shipped hook measured by `.claude/ganglion-check/scripts/geom.py`; the same script on the new
  shipped model, `.claude/ganglion-fix/logs/45-geom-after.log`; right / left):

  | | before | after |
  |---|---|---|
  | ganglion between its ends, straight | 19.0 / 18.1 mm | 15.39 / 15.39 (horn to horn) |
  | along its centre line | 27.9 / 27.9 mm | 17.7 by construction (16.0 by the checker's tube method) |
  | width, thickness | a tube of 1.5 mm radius | 4.39 × 2.54 mm at its middle |
  | V1, V2, V3 straight length (mean 27.38, 11.23, 4.54) | 26.96, 10.64, 3.76 / 26.98, 10.73, 4.24 | 23.87, 15.15, 6.37 / 25.24, 17.33, 8.57 |
  | landmark | (17.40, −1.22, −3.56) / (−16.72, −1.15, −2.61) | (17.20, −2.20, −3.23) / (−16.10, −3.90, −0.81) |
  | landmark to the centre line | 2.63 / 2.71 mm | 0.20 / 0.17 (0 by rule; the checker's line) |
  | foramen's centre → V3's origin, along V3 | 4.0 / 6.0 mm | 6.0 / 10.0 |
  | V3's origin → where the root joins, straight | 7.1 / 6.5 mm | 8.0 / 8.2 (from a horn to the concave margin's middle) |
  | root's join → porus, along the root | 13.5 / 11.0 mm | 7.5 / 4.0 |
  | the three together | 24.6 / 23.5 mm | 21.5 / 22.2 (published about 20; Tan 15.9–23.8) |
  | root's join → the apex's front edge under the root | 7.6 / 8.0 mm | 1.3 / 0 (left: the join lies over the apex's front margin) |
  | nearest petrous carotid | 0.53 / 0.06 mm | 1.06 / 1.08 |
  | vertices inside the drawn cavernous sinus | 7 / 8 % | 10 / 3 % (at most 0.49 mm deep) |
  | vertices in the bone as drawn (over 0.25 mm; both against the present skull) | 19 / 15 of 106 | 0 / 0 of 470 |
  | vertices inside the temporal lobe | 2 / 13 of 106 (up to 1.8 mm) | 0 / 13 of 470 (up to 0.46 mm) |
  | straight below it first | the sphenoid, the carotid canal, the occipital and temporal bone at the V1 end | the sphenoid bone as drawn 81 / 80 %, the petrous carotid with no bone between 19 / 20 % |
  | IV, VI, V1 centre lines inside it | IV 0.6 / 2.0, VI 0 / 2.9, V1 9.1 / 7.5 mm | none (IV and VI touch its surface) |
  | foramen spinosum, VI, IV, III from its surface (Chaware: 6.4, 2.5, 4.9, 6.3 from the cave) | 9.5, 0.07, 0.05, 3.3 / 9.9, 0.13, 0.12, 3.0 | 11.0, 0, 0.01, 4.1 / 11.7, 0.01, 0, 2.8 |

- **Where it lies, and the card's sourced sentence.** The card's sentence from Chaware ("in a shallow depression at the
  apex of the petrous temporal bone") is not true of the drawing, before or after: as drawn the ganglion lies in front of
  the petrous apex's upper face, which the root crosses behind it, on the sphenoid bone's slope beside the cavernous
  sinus and partly over the carotid canal, which has no bony roof under it on this CT (a trench 13–14 mm deep at y −1 to
  −6). No vertex has the temporal bone as drawn below it. Its hind margin is at about the apex's front edge: on the right
  the root leaves it 1.2 mm in front of that edge, on the left the root's join already lies over the apex's front margin.
  The card says so in a new "On this model" read-out and in "Geometry"; the sourced notes are unchanged.
- **The cavernous step's guard** (`pipeline/skullbase_v3_cavernous.py`, `reroute()` → `in_wall()`; the coordinator's
  choice of 5 December on the builder's recommendation, reported to the owner with the result). The sinus's lateral wall is a plane through, among others, the ganglion's most medial fifth, so it moved
  (left 12.97 + 0.305 y + 0.023 z → 12.83 + 0.375 y − 0.128 z; the sinus 966 → 901 and 993 → 930 mm³). A nerve's point in the
  wall that lies within 0.6 mm of bone was "moved in towards the sinus until clear" in 16 steps of 0.25 mm, and where no
  clear place was found the last one tried was kept without a word: the left V1's point at y 8.5 began 0.1 mm more medial,
  over the sphenoid body's shoulder instead of beside it, and V1 then ran 6 mm through the bone as drawn (up to 0.84 mm
  under the surface), with VI's point taken from it. Now such a point is left out of the nerve's course and listed
  (`cavernous.json` and `sbv3-fit.json` `cavernous.wallPointsLeftOut`, and the step's log): three points, all left: V1 at
  y 8.5 (no place from (−16.15, 8.5, 3.66) to (−12.15, 8.5, 3.66)), V2 at y 4.75 (from (−16.09, 4.75, 0.74) to (−12.09, 4.75,
  0.74)), VI at y 8.5 (taken from V1's). The left V1 is 0 % under the drawn bone (deepest 0.06 mm).
- **The needle** (`pipeline/skullbase_trigeminal.py`; the rule unchanged; the owner's decision of 5 December: drawn to
  30 mm). The root now runs lower and more medially over the apex, so the impression's middle moved: tip (18.20, −11.78,
  −3.25) → (16.70, −10.57, −2.99) (1.95 mm); backward seen from the side 51.7° → 47.9°, medial seen from the front 33.2° →
  38.1° (accepted), from the vertical 54.9° → 53.6°; tip to crossing 16.75 → 16.75 mm, still through the foramen's centre;
  bone crossed 0; the room round the line in the foramen 0.15 → 0.05 mm (tightest 3 mm above the crossing); the
  impression's middle on the bone (18.20, −11.78, −4.75) → (16.70, −10.57, −4.49), its run 10.3 → 10.7 mm; tip from the porus
  2.10 → 1.33 mm, from the cave landmark 10.59 → 8.39 mm; the axis from the bone point 56.3° / 37.8° → 52.6° / 42.8°, still
  4.4° from the needle. With the turn its outer end moved 3.6 mm laterally, and at 40 mm the line touched the inner edge
  of the mandible on the CT, which the model does not draw (33.2 mm below the foramen, 0.45 mm above 300 HU, the plate
  behind it up to 1687 HU; before, the outer part kept 1.3 mm off any CT bone). `NEEDLE_OUT_MM` 40 → 30: outer end (38.46,
  20.15, −30.71), needle 46.75 mm; along it the CT's highest value is 113 HU, none above 300, least distance to CT bone
  0.69 mm (above 300 HU; 0.86 above 400), in the foramen 2.8 mm above the crossing, and at least 0.94 mm below the foramen;
  the CT's data end 34.5 mm below the foramen. The step writes `needle.ct` (highest HU; where the line carried on meets CT
  bone, 33.2 mm; where the data end) and fails if a needle clear of the drawn bone meets CT bone. The shaft's least radius
  stays 0.15 mm (`src/skullbase/trigeminal.ts` `needleRadiusMm`), so it is drawn 0.1 mm wider than its room; the texts say
  so (`needleRoomText`). Overview camera: elevation −35°, 13.2° off square, 44 % of the needle's middle seen past bone (−25°,
  7.3°, 59 %).
- **The MVD read-outs**: root entry zone (17.63, −19.80, 0.47) → (16.94, −19.16, −0.07), left (−12.73, −23.88, 6.73) → (−12.69,
  −23.08, 5.95); porus (18.08, −12.55, −1.30) → (16.76, −11.45, −2.00); cisternal length 7.5 → 8.0 mm; camera to root 34.5 →
  35.0 mm; root visible 56 → 55 %; craniotomy below the root 30.61 → 30.05 mm; SCA 6.95 → 6.77, its fitted course 3.65 →
  4.35, AICA 17.03 → 16.51 mm; VII 17.61 → 17.25 mm (13.72 → 13.19 below), VIII 20.64 → 20.30 (15.63 → 15.09).
- **The tentorium's porus** (frozen from the shipped root): the root now crosses the ridge 1.47 mm (right) and 2.10 mm
  (left) from it (0.05 and 0.70; the check's limit 3.0), nothing above the sheet; the gap under the sheet there 0.91 and
  3.11 mm (1.34, 1.45). Not refrozen.
- **The chain** (`.claude/ganglion-fix/scripts/chain.sh`, each step under `MemoryMax=6G`, one at a time). Editing
  `skullbase_v3_base.py` changes the tentorium cache's source key: `scripts/tent_hash.py` rebuilt it (20 s, 3.1 GB) and
  showed its content hash and every array unchanged, so the brain and hindbrain fits were not rerun. Then v3 (172–179 s,
  6.17 GB, at the cap as before) → cavernous (8 s) → skull (273 s, 4.6 GB) → approaches (187 s, 5.9 GB) → v3 → cavernous →
  endonasal with clearance, junctions, roots (205 s, 4.8 GB) → chiasm (26 s) → tumours (72 s, 5.3 GB), twice (before and
  after the guard). The herniation's inputs: the hindbrain, the PICA, McRae's line and the bone field where anything moves
  are identical, but its walls are the drawn bone meshes, which were re-meshed (a quarter of the occipital bone's vertices
  near its paths lie more than 0.005 mm off the old surface, some up to 1 mm), so it was rerun (5198 s, 1.3 GB): right tip
  4.10 mm (4.11), design depth 4.25 as before, descent 12.18 (12.2), points cut short 7075 (7080). (`skullbase_v3.py`
  deletes the herniation's PICA copy, as known: put back before the rerun.) Compress: the 212 named files (explicit list).
- **Noise**: 131 shipped v3 files differed from HEAD; 43 lie within 0.06 mm in every vertex and target and were put back
  from HEAD with one manifest entry (`.claude/ganglion-fix/logs/22-noise-sbv3.txt`); 88 are real: every bone and approach
  copy (re-meshed after the thin-bone rule and the carve), nerves III, IV, V, VI, V1–V3, the ganglion, the sinus, its
  walls, six triangles, the petrosal sinuses' joined files, Knosp 3a/3b/4, the petroclival meningioma and four of its
  copies, Koos 4's V, Kawase's lifted temporal lobe, four herniation copies. Vascular: 67 build files changed, 16 in
  geometry (the cavernous sinus ×3, the petrosal sinuses ×12, the indirect fistula's feeders). `cmp_shipped.py` compares
  geometry only, but the vascular meshes carry each vertex's arrival and dwell time: `scripts/vasc_noise.py` also compares
  those against the build before: 18 more files have times changed by more than 0.01 s and are kept (the two fistula
  views' draining veins by up to 4.8 s: in the direct fistula the whole left internal jugular vein now fills early, 1.08–
  1.23 s, where before only its part at the junction did), 33 were put back.
- **Finalizers**: `skullbase_v3.py finalize` 1321/1321; `skullbase_trigeminal.py`; `skullbase_ct_openings.py` and
  `skullbase_build.py ct finalize` 228/228 (seven "apart at the opening" values of the CT model's nerves moved by 0.1–0.6
  mm); `vascular_build.py`, its compress and finalize OK; `ventricles_build.py refresh` 215/215; `manifest.py`.
- **Other measured values that moved**: the petrous apex landmark (snapped onto the re-meshed bone) (10.73, −7.42, −2.83) →
  (10.70, −7.50, −2.34) and (−9.65, −6.94, −2.10) → (−10.10, −7.57, −1.72), with Kawase's corner; six cavernous triangles'
  corners (V1[0], V2[0], V3[0] are the new origins); the endonasal view's opened pieces (1340 → 1309 and 1456 → 1417 mm³);
  Knosp 3A/3B/4 1.19 → 1.17, 1.34 → 1.32, 1.41 → 1.38 ml; Koos 4 pushes V by 1.1 mm (1.7); the approaches' measured areas
  by at most 11 mm², Kawase's drilled volume 2.58 → 2.59 ml; V3 still runs under the drawn bone through the foramen ovale
  (8.8 / 10 % of its surface, was 11.1 / 12.1 %); the drawn V3 passes 0.4 mm (right) and 1.3 mm (left) from the foramen
  ovale's landmark, which was placed on its earlier route.
- **Texts** (all drafts, old and new in `.claude/ganglion-fix/text-drafts.md`): the ganglion's, the three divisions' and
  the root's "Geometry" (`skullbase_v3.py`: `ganglion_derivation()`, `division_note()`, `TRIGEMINAL_NOTE`; the four were
  tidied after the chain and set in the manifest by `scripts/patch_texts.py` from those functions, not by another v3
  run); the landmark's "how"; a new "On this model" read-out on the ganglion's card (`src/ui/skullbase-atlas.ts`
  `measured()`); the Sources paragraph (`src/ui/skullbase-pages.ts` `trigeminalRule()`, from the fit report); the
  percutaneous view's summary, "Not shown", "How the needle is drawn" and Sources paragraph; README.
- **Tests**: `npx tsc --noEmit -p .` clean; eslint 0 errors (799 warnings, none new); vitest 644 of 644 (one new:
  `tests/unit/trigeminal.test.ts` ties the percutaneous texts' numbers to the build and checks the needle against the
  CT; `tests/unit/skullbase.test.ts`'s trigeminal test follows the new rule: size, horns, clearances, residuals ≤ 6.5,
  the landmark); Playwright 249 of 249 with `CI=1` (one new in `tests/e2e/audit-fixes.spec.ts`: the ganglion's card, the
  Sources page, the needle's texts). No assertion was weakened; `expect(n3.outerBelowCrossingMm).toBe(40)` became 30.
- **Seen**: `.claude/ganglion-fix/shots/before/` and `shots/after/` (the same 15 views, and after only: each ganglion
  level from behind and from the side, in the cavernous view from the side, the percutaneous view from the side and from
  the front). From above the ganglion reads as a short crescent with the three divisions leaving its margin and the
  root running back; from the side and from behind it stands steeply.
- **MacBook baselines to retake**: the skullv3 views that show the nerves, the bones near the sinus or the cavernous
  sinus (floor, nerves, temporal, cavernous, endonasal, Kawase, subtemporal, pterional and the other approaches' bone
  copies), both trigeminal views (the percutaneous one has no baseline yet), the tonsillar herniation view, and the
  vascular section's venous and fistula views.
- **Left open**: the seat (the bound, the steep stand); the left fit's shallow minimum and V2's +6.1 mm; the shaft drawn
  wider than its room; the left root's join over the apex's front margin, 4 mm from the porus; IV and VI touching the
  ganglion's medial horn; the foramen ovale's landmark off the drawn V3 by up to 1.3 mm; the tentorium's porus not
  refrozen (left gap 3.11 mm); the fistula views' timing changes, which follow from the sinuses and were not examined
  further.

## The C1 and C2 nerve roots in the craniocervical junction view (desktop, 2026-12-02)

Branch `feat/spine-ccj-roots` (off `feat/spine-c1-c2-roots` at d666bc7), **nothing committed, not pushed**. The second
of the two pull requests: the same two roots in the junction's own CT (VerSe sub-gl090), by the cervical region's rules
as far as that view allows, **without a vertebral artery** (the owner's decision: none in the junction view for now).
Scratch (scripts, logs, screenshots, `PROGRESS.md`, the page texts as drafts in `text-drafts.md`):
`.claude/spine-c1c2/ccj/` in the main checkout.

- **One implementation for both CTs.** `pipeline/spine_build.py`: `upper_roots(scene)` holds the two rules;
  `UpperScene` is what they are drawn from on one CT (origin, grid, bone labelled from the CT, the bone as drawn, the
  sac's voxels, the centres of C1 to C3, and where there is one the artery's course). `upper_cervical_roots()` builds
  the cervical scene exactly as before and calls it; `spine_ccj.root_scene()` builds the junction's and
  `spine_ccj.roots()` calls it, writes `sp_ccj_root_c1.glb` and `sp_ccj_root_c2.glb` and hands back the manifest items
  and `placed`. `atlas_groove_point()` is the artery rule's groove point taken out of `vertebral_artery()` (both
  callers), `c2_root_source()` the C2 source line with two endings, and `drawn_solid()` takes other bones' labels
  (`extra`: the occipital bone).
- **The cervical region's output is unchanged, byte for byte.** `scripts/cerv_run.py` runs `vertebral_artery()` and
  `upper_cervical_roots()` into a scratch folder: with the code at d666bc7 (`logs/cerv_head`) and with the final code
  (`logs/cerv_final`) the two root GLBs, the artery's GLB, the artery's course and everything the two functions report
  are identical files (`cmp`), and equal to the raw build's. Two full runs of `spine_build.py`: after the first,
  `spine-levels.json` and the manifest differ from HEAD only by the junction's note, `ccj.placed` and the two new
  structures; every raw GLB re-compressed and decoded gives the pattern the first pull request found (94 of 100
  identical vertex for vertex, the same six differing by their decimation by the same amounts, `logs/cmp_dump.log`),
  and the three files that pull request compressed (C1 root, C2 root, artery) come out byte-identical; the second run,
  with the final code, gave all 100 raw GLBs and the three generated files byte-identical to before it
  (`logs/before_full2/raw.sha`). Shipped: two new GLBs only (`node pipeline/compress.mjs spine sp_ccj_root_c1.glb
  sp_ccj_root_c2.glb`); the junction's five older raw GLBs and `ccj_midsag.png` are byte-identical after every run.
- **The junction's scene** (`root_scene`): the block round the atlas that the cervical rule reads (100 x 105 x 110 mm,
  cut at the CT's top), resampled to 0.5 mm as the junction's bones are meshed; VerSe's labels and the occipital bone
  (label 40) on it; each bone cut as `mesh_of()` cuts it and joined to one solid (`drawn_solid`), the atlas alone
  beside it; the bone labelled from the CT with the occiput as its own label (the condyles lie within reach of the
  atlas's mask); the sac; centres from VerSe's centroid file (`sub-gl090_dir-ax_seg-subreg_ctd.json`).
- **The C2 rule** is the cervical one unchanged; its "down from the arch's top at the artery's groove" uses the groove
  point of the artery's rule (the lowest point of the arch's top 10 to 20 mm from the midline), read on the atlas's
  labelled bone. No distance to an artery is measured.
- **The C1 rule without an artery: the groove on the bone** (`atlas_groove`). In the atlas's frame, every 0.5 mm from
  the midline, the top of the atlas's bone behind its centre is read from front to back (columns 1.5 mm wide). Its
  highest point there is the lateral mass's top; the floor is the surface behind that top that runs level (falls less
  than 1 mm over the next 2 mm) at least 2 mm (a C1 root's thickness) below it; the foot of the lateral mass's
  posterior wall is where the surface, coming down from the top, first reaches within 1 mm of the floor's lowest level.
  The groove is the unbroken run of distances with such a floor that holds the groove point: towards the midline the
  arch itself is the highest bone and there is no floor; beyond the lateral mass the transverse process is flat. The
  root lies on the arch midway between the wall's foot and the arch's posterior edge (averaged over 2 mm), from the
  groove's medial end to its lateral end; from the medial end the line is led straight on towards the midline along the
  arch's top for as long as the arch lies below it and the root has not reached the sac (as the artery rule finds its
  medial end), and the root leaves the sac at the wall nearest that place. The build stops if the groove point has no
  floor. Why this rule: it reads the hollow the sources describe (Jhawar 2016: nerve and artery in a groove on the
  upper surface of the arch's lateral part), needs no height fixed in millimetres from the atlas's centre
  (`ARCH_BEHIND` = -12 mm cuts through the groove's floor on this smaller atlas), and its medial edge can be set
  beside a published figure (Singla 2023, ten cadavers: 17.2 mm right, 16.7 mm left; here 17.5 and 16.0).
- **The rule on the cervical CT, read-only** (`scripts/cerv_groove.py`, `logs/cerv_groove3.log`): groove 15.0 to 24.5 mm
  (left) and 16.5 to 27.5 mm (right); the root would lie on the arch from 9.0 to 24.5 and from 11.0 to 27.5 mm, where
  the root drawn there below the artery runs from 11.8 to 22.2 and from 11.0 to 21.7 mm (medial end -2.8 and 0.0 mm,
  lateral end +2.3 and +5.8 mm); over the stretch both cover the two centre lines lie 0.6 mm apart on the left (1.2 at
  the most) and 1.2 mm on the right (2.0). The lateral ends differ by what they are: there the root stops where the
  schematic artery turns forwards round the lateral mass, here where the bony groove ends. (A first version put the
  line at the wall's foot: 3.6 and 4.2 mm in front of the cervical root; and one without the straight run to the sac
  left the sac obliquely backwards.)
- **As built** (left, right; `ccj.placed` in `spine-levels.json`, mm from the tip of the dens):
  - C1: on the arch from 12.0 and 11.0 mm to 25.5 and 25.5 mm from the midline, 16.3 and 16.7 mm along its course,
    19.2 and 19.6 mm in all; the groove 16.0 to 25.5 and 17.5 to 25.5 mm (groove point 19.5 and 19.5), the lateral mass
    2.1 to 5.9 and 3.3 to 5.3 mm above its floor; leaves the sac 1.6 and 1.5 mm from where it comes onto the arch, 9.5
    and 10.0 mm below the end of the sac's segmentation; there the sac's wall lies 5.7 and 5.6 mm from the occipital
    bone and 1.8 and 1.8 mm from the atlas (labelled bone); the root's surface 0.40 and 0.39 mm from the bone at the
    least, 0.68 and 0.82 mm off the arch at the most, 4.1 and 2.4 mm from the occiput at the least; nothing behind the
    arch's posterior edge (1.8 and 1.9 mm in front of it); 0 mm in bone.
  - C2: ganglion 5.47 x 4.54 mm on both sides (scale 1), 0 mm in bone; inner end 3.6 and 3.7 mm from the sac (Li 2025:
    3.65, 1.9 to 5.8); centre 6.0 and 5.5 mm behind the joint's margin; dorsal ramus 12.5 and 16.7 mm; O on the bone.
- **What the view now shows of C1's exit:** the root leaves the sac's lateral wall in the gap between the occipital
  bone and the atlas's posterior arch and runs sideways on the arch. The sac's segmentation reaches two slices above
  the atlas's top slice and about 10 mm above the take-off. Not shown: the artery over the nerve, the dura as a
  membrane, the rootlets, the rami.
- **`validate()`**: `upper_checks()` holds both CTs' roots to the same limits (with or without an artery); for the
  junction also: the two structures (schematic, sides), in bone at most 0.5 mm, no ganglion on C1, the groove holds its
  groove point and the root runs through it, the lateral mass at least 2 mm above the floor, clear of the occiput.
  686 checks (644 before).
- **Site:** `sp_ccj_root_c1`, `sp_ccj_root_c2` (region `ccj`, category `root`, layer `tracts`, **no `level`**, like the
  junction's bones: nothing in that view is picked by level). `src/spine/content.ts`: schema `JunctionC1`,
  `JunctionC2`, `ccj.placed`; statements `ccjC1Drawn`, `ccjC2Drawn` (the cervical C2 text with another ending:
  `C2_DRAWN`), `grooveMedialEdge` (Singla 2023); `c1Drawn` now points to the craniocervical view for the root's exit.
  `src/ui/spine-atlas.ts`: `junctionRoot()` (the cards: Course and Ganglion open; "How it is drawn here", "Measured on
  this CT" folded with `tech`), `c2Measured()` shared by the two C2 cards. `regions.ts` (description), the Sources
  page (one new paragraph). **The screw and the drilling tools do not run on the junction view** (it has no levels;
  a link with `lv`, `scr` and `dr` there shows neither; `spine_screw.py` and `spine_drill.py` pick structures by
  their ids and were not rerun).
- **All new and changed page sentences are drafts** for the owner: `.claude/spine-c1c2/ccj/text-drafts.md`.
- **Tests:** `tests/unit/spine.test.ts` (the region's list; a test of the two roots: category, layer and colour as the
  cervical ones, no level, nothing measured against an artery, no vertex inside the occiput, the atlas, the axis or C3
  as shipped, C1 sideways through the groove, off the sac sideways, between occiput and atlas, the C2 ganglion at Li
  2025's size behind the joint, the texts), `tests/e2e/smoke.spec.ts` (the two roots listed, no vessel, no screw and
  no drilling, the two cards with their folded parts opened by `openFold`, the cervical C1 card's pointer).
  On the desktop, 2 December: build validation 686/686; tsc clean; eslint 0 errors (799 warnings as before, none on
  the new lines); 643 unit tests; 248 browser tests with `CI=1` (picture comparisons skipped).
- **Seen:** `.claude/spine-c1c2/ccj/shots/` (from the built site): the view from behind, from above and behind and from
  above with and without the occiput, from each side, obliquely from behind, close on each C1 root and its exit, the
  C2 ganglia with and without the atlas, the two cards, the view's card. The C1 root reads as a nerve leaving the sac
  sideways between the occiput and the arch, lying along the arch's top and turning forwards round the back of the
  lateral mass at its lateral end. `shots/pass1/` is the first look (line at the wall's foot).
- **On the MacBook and on CI, picture baseline to retake:** `spine-ccj` (`tests/e2e/smoke.spec.ts-snapshots`, darwin
  and linux). No other picture shows the junction.
- **Left, for the owner:** the drafts; the C1 root runs to the end of the bony groove (25.5 mm), where it turns
  forwards round the lateral mass, while the cervical one stops where the schematic artery turns (22 mm): if the two
  should end alike, either can be changed; the sac on this CT is TotalSegmentator's canal contents and is as wide as
  the canal, so "from the sac" starts at the canal's wall; a schematic artery for this view (the plan's J2) is not
  built; the root cards of this view have no `level`, so their heading reads "Root".

## The C1 and C2 nerve roots in the cervical region (desktop, 2026-12-01 and 02)

Branch `feat/spine-c1-c2-roots` (off `main` at d131549), pushed as pull request 64. The first of two pull
requests: the cervical region. The second (the same two roots in the craniocervical junction's own CT) is the section
above this one. Plan, sources (20 open full texts, every fact with its
place and a checked quote) and the full texts: `.claude/spine-c1c2/PLAN.md`, `SOURCES.md`, `fulltext/` in the main
checkout; scratch (scripts, logs, screenshots, `PROGRESS.md`, the page texts as drafts in `text-drafts.md`):
`.claude/spine-c1c2/build/`. Built in two rounds; what follows is the second, after the owner's review of the first
(2 December: the C1 root "goes pretty dorsally when it should exit laterally"; no ventral stub on C2; the C2 ganglion
at its measured size). The first round's pictures are in `shots/round1/`.

- **Why their own rules:** C1 and C2 have no intervertebral foramen, so `segment_geometry()` cannot draw them. One
  function, `upper_cervical_roots(report, course)` in `pipeline/spine_build.py`, called in `main()` after
  `vertebral_artery()`, which hands it each side's centre line, radius, groove point and the point over the groove
  (`course`). The roots are led round and pushed clear of one solid, the drawn bone and the artery's tubes together;
  the checks against the bone use the bone alone. `place_ganglion()` is the old `ganglion()` moved to module level,
  arithmetic unchanged, with the ganglion's half-axes as an optional argument.
- **The artery is lifted over the C1 root** (the owner's choice: "Under the artery, lift it"). Over the groove point
  its surface stood 0.5 mm above the bone (`VA_ON_GROOVE_MM`); it now stands 3.0 mm above it: a 2 mm root
  (`C1_ROOT_RADIUS`), 0.4 mm to the bone, 0.4 mm to the artery (`VA_KEEP_OFF_MM`) and 0.2 mm of slack
  (`VA_LIFT_SLACK_MM`: the pinned point gives a little when the path is smoothed). The lift is 2.5 mm, and the points
  behind the lateral mass, at the dura and beyond are raised by the same (raising the groove point alone left 2.5 mm
  under the artery further in). **Below the atlas the artery is point for point what it was:** it is built twice, as it
  was and lifted, and joined at the centre of the C1 foramen (the step there, 0.3 and 0.5 mm, spread over 6 mm,
  `VA_JOIN_MM`). Lifting by the control points alone resampled the whole spline and changed its thickness in the C2 and
  C5 foramina and its depth in the bone (1.0 mm on the right, the limit). As built: thickness in the foramina as
  before except C1 on the left (3.6 → 3.7 mm); in the bone 0.69 and 0.86 mm as before; `placed.vertebralArtery` has
  `liftMm` 2.5 and `overGrooveMm` 2.99 and 3.05; the shipped mesh differs from the old one only above z 521 (left) and
  527 (right); its upper end is 2.4 mm higher (it ended above the CT before, too).
- **The C1 rule** (per side, in the atlas's frame): for each point of the artery's centre line, the top of the
  posterior arch straight below it (the arch: the atlas's bone more than 12 mm behind its centre, as the artery's rule
  reads it). The root lies there, 1.4 mm above the bone, from the groove's medial end (going in from the groove point:
  the last place where the arch lies below the artery and the root has not reached the sac) to its lateral end (going
  out: the last place where the arch lies below the artery and the artery stands a root and its clearances off the
  bone; beyond it the artery turns forwards round the lateral mass and lies against it). It starts 1.5 mm inside the
  sac's wall nearest the medial end (read in the CT's axial slices). 2 mm thick, no ganglion, no rami, nothing behind
  the arch. The build stops if the gap under the artery falls short anywhere along the groove or the sac's segmentation
  thins out at the take-off.
- **The C2 rule** (per side, in the axis's frame): the lateral atlantoaxial joint is the atlas's bone within 2.5 mm of
  the axis's, more than 8 mm from the midline; its posterior margin the mean of its hindmost tenth. The ganglion is
  drawn at Li 2025's measured size, 5.47 mm long and 4.54 mm wide, round in cross-section (the third dimension is a
  drawing choice: Li gives none), its inner end 3.65 mm from the sac's wall (so its centre 6.385 mm), at the nearest
  place behind the joint's margin (within 10 mm back, 5 mm down, 6 mm up) where the bone leaves it room. The root
  starts 1.5 mm inside the sac's wall nearest that seat, runs through it to 5 mm beyond the ganglion's centre and
  then as the dorsal ramus to O, the greater occipital nerve's turn (Lian 2024: 11.5 mm from the canal, 21.3 mm from
  the upper edge of the atlas's arch; taken as sideways from the canal's edge and down from the arch's top at the
  artery's groove; O is the hindmost bone of the axis within a root's radius of that place). No ventral ramus.
- **As built** (left, right; `placed.upperCervicalRoots` in `spine-levels.json`):
  - C1: in the groove from 11.8 to 22.2 and from 11.0 to 21.7 mm from the midline (the artery's groove point: 19.9 and
    19.7), 12.4 and 11.8 mm long there, 16.2 and 14.8 mm in all; leaves the sac 2.8 and 1.4 mm from the groove's
    medial end, 3.5 mm below the end of the sac's segmentation, 4.6 and 5.5 mm from the artery's surface; gap under
    the artery at least 2.87 and 2.99 mm (2.8 needed); surface 0.51 and 0.55 mm from the artery, 0.36 and 0.43 mm
    from the bone at the least and 0.94 and 1.17 mm at the most; centre line within 0.21 and 0.19 mm of straight below
    the artery's; nothing behind the arch's posterior edge (1.6 and 2.4 mm in front of it at the nearest); 0 mm in bone.
  - C2: ganglion 5.47 × 4.54 mm on both sides (scale 1), 0 mm in bone; inner end 3.8 and 3.7 mm from the sac's
    nearest voxel (Li 2025: 3.65, 1.9–5.8); outer end 11.4 and 9.6 mm from the schematic artery (Li 2025: 8.41,
    6.1–12.2); centre 5.0 and 4.0 mm behind the joint's margin; dorsal ramus 14.9 and 12.9 mm; O on the bone, as in the
    first round 1.9 and 1.4 mm from the C2 pedicle screw's start entry (Lian 2024: 4.23 ± 1.69).
- **Where the build departs from the plan:** no canal is found for C1 by `G.canal` (it never was), so C1's features
  are measured about its centroid in its frame, as the artery's groove is; "21.3 mm below the arch at O's own distance
  from the midline" meets the lateral mass, so the arch's top is taken at the groove point; the ganglion's seat is the
  nearest place with room behind the joint, not a fixed distance behind its margin; each root starts from the sac's
  wall nearest its target, not from `lateral_point` (among equal voxels it picked one 5 mm in front of the right
  ganglion); C1 is drawn in the groove under a lifted artery, not across the arch under its rising limb (the owner's
  correction); the C1 root is 2 mm thick.
- **Downstream:** `spine_screw.py`: `sp_root_c1` added at the end of `RISK_IDS`, **the C2 root left out on purpose**
  (the owner's decision: it lies on the C1 lateral mass screw's entry, where it is moved down or its ganglion
  sacrificed). Start screws' nearest structures, before → now: C1 lateral mass left: artery 5.18, sac 8.6, internal
  carotid 10.57 → artery 5.18, C1 root 7.75, sac 8.6; right: sac 4.96, artery 6.74, internal carotid 12.95 → sac 4.96,
  artery 6.74, C1 root 10.99 (the root takes the third place; no distance to the artery changed). Four distances to
  the C3 root moved by 0.01 to 0.05 mm (C2 pedicle right 4.42 → 4.46, transarticular left 5.07 → 5.08, C3 Magerl right
  2.1 → 2.05, C4 Roy-Camille left 5.5 → 5.53): the structures' points are sampled in turn from one random sequence,
  and the artery's new mesh shifts it. No grade and no test expectation changed. Files of C1, C2, C1–C2, C3 and C4
  changed. `spine_drill.py`: the cervical root field counts the C2 root (C2–C3's and C3–C4's files changed; C4–C5 to C7–T1 came out 7 to 80 bytes different because the artery's surface is sampled at random over its whole, now different, mesh: they were put back from git with their entries in `spine-drill.json`). `validate()`:
  roots C1–C8 present and on their own sides; C1 without ganglion records, in the groove (surface within 1.5 mm of
  the arch), beneath the artery (within 2 mm of straight below, the artery higher), its end at the groove's lateral
  end, nothing more than 0.5 mm behind the arch, the gap under the artery enough; the artery lifted enough; C2's
  ganglion behind the joint; the ganglion's two distances printed beside Li 2025's ranges, not forced. Cards
  (`src/spine/content.ts`, `src/ui/spine-atlas.ts`): statements `c1Root`, `c1Drawn`, `c2Root`, `c2Ganglion`,
  `c2Drawn`; `cervicalRootRule` narrowed to C3–C7 and C8 (Moreno 2021 writes "From C1 to C7" in a passage on the
  middle and lower neck); `vaGroove` puts the C1 dorsal ramus between the artery above and the arch below and names
  Vigo 2020's differing description; the C1 lateral mass note says the C2 root is drawn and not measured to; the C1
  level card lists both roots, the C2 level card names the C2 root above the axis; the root cards' "How it is drawn
  here" and "Measured on this CT" are folded parts (`tech`). Seven references added (`citations.json`, `REF_KEYS`):
  Janjua 2017, Lake 2018, Goel 2015, Li 2025 (key `lic2025`: `li2025` is another paper), Singla 2023, Lian 2024,
  Jhawar 2016. **The owner accepted the first round's wording; the sentences changed in the second round are drafts**
  (`c1Drawn`, `c2Drawn`, the two "Measured on this CT" sentences, the two roots' and the artery's Geometry, the
  Sources page's paragraph on C1 and C2 and one sentence added to its paragraph on the artery).
- **Shipped meshes:** `node pipeline/compress.mjs spine` rewrites all 96 older GLBs with other bytes (the shipped ones
  were re-encoded in place by `recompress.mjs` since they were built). Decoded, 90 are identical vertex for vertex and 6
  differ by their decimation (dural sac, sacrum, left hip, L5–S1 disc, larynx, left prevertebral muscle; none touched
  by this change), and the manifest's entries differ only in `bytes`. **After a spine rebuild compress only what
  changed** (`node pipeline/compress.mjs spine sp_root_c1.glb sp_root_c2.glb sp_vertebral_artery.glb`), leave the
  rest as git has it, then `finalize`. Here: two new GLBs and the artery's.
- **Tests:** `tests/unit/spine.test.ts` (roots C1–C8 in the manifest's order; C1 without ganglion records; a test of
  the two roots: sides, off the artery; C1 sideways in the groove, on the arch, below the artery, nothing behind the
  arch, its end at the groove's lateral end, the artery's lift and the room under it; C2's ganglion at Li 2025's size,
  behind the joint, its two ends within Li's ranges, no ventral stub; the narrowed rule), `tests/unit/spine-screw.test.ts`
  (the C2 root is in no level's structures and in no start screw's nearest three, the C1 root is in C1's, the note's
  wording and references; "no start position has its screw in a nerve root" is unchanged and passes),
  `tests/e2e/smoke.spec.ts` (the C1 level card lists both roots without Moreno 2021, the two root cards with their
  folded parts opened by `openFold`, the C2 level card, the artery's card). On the desktop, 2 December, second round:
  build validation 644/644; `spine_screw.py` all checks passed; tsc clean; eslint 0 errors (799 warnings, none on the
  new lines); 642 unit tests; 247 browser tests with `CI=1` (picture comparisons skipped).
- **Seen:** `.claude/spine-c1c2/build/shots/` (from the built site; `-vessels` and `-novessels` pairs): the atlas from
  above, from above and behind, from behind, obliquely from each side and from each side as one half; the C2 ganglion
  from low behind on each side, from each side, and with the atlas hidden; the cards; drilling C2–C3; the C1 lateral
  mass screw's read-out. The C1 root reads as a nerve leaving the sac sideways: it lies along the top of the arch in
  the groove and ends beside the lateral mass, where the artery turns forwards; with the vessels on, the artery lies
  over it and only its first millimetres at the sac and its underside show. The C2 ganglion is a small swelling (4.5 mm
  on a 3 mm root) 3.7 to 3.8 mm out from the sac, under the atlas's arch behind the joint. The vessels layer is off at first,
  so the C1 root is first seen without the artery it lies under.
- **On the MacBook and on CI, picture baselines to retake:** `spine-cervical`, `spine-cervical-c5`,
  `spine-cervical-screw`, `spine-cervical-acdf`, `spine-cervical-transarticular` (`tests/e2e/smoke.spec.ts-snapshots`,
  darwin and linux).
- **Left:** (the junction view's roots: done, the section above.) For the owner: the second round's drafts
  (`text-drafts.md`); the C1 root is 2 mm thick and the others 3 mm; the C2 ganglion at its measured size is only
  1.5 mm wider than the 3 mm root it sits on; the artery's upper end, already above the CT's last slice, is 2.4 mm
  higher; the C1 root now counts among the C1 lateral mass screw's three nearest structures (7.75 and 10.99 mm), in
  the internal carotid's place; the dorsal ramus of C2 ends 1.4 to 1.9 mm from the C2 pedicle screw's start entry and
  the screw tool, by decision, says nothing of it; `citations.json`'s `moreno2021` still has no `pmcid` (PMC8668143);
  the drilling text reads "where the c3 nerve root exits" (`src/ui/spine-drill.ts`, lower case, older than this
  work); the artery's drawn centre line has sharp turns between samples in its lower part (up to 171° at one point on
  the left, older than this work, seen while checking the join). `scripts/check-references.ts` (a hand-run check
  against the network) was not run for the seven new references: they were checked against the PubMed records stored
  in `.claude/spine-c1c2/fulltext/medline.txt`.

## The cards' technical parts folded (desktop, 2026-12-01)

Branch `feat/collapsible-technical` (off `main` at 8e1dcfa), **nothing committed, not pushed**. The user's decision:
in every section's panel the technical parts of a card fold away and start closed; the anatomy and the clinical content
stay open. Scratch (the conversion script, the screenshot script, screenshots, test logs): `.claude/collapsible-work/`
in the main checkout.

- **What folds** (a heading and its body, a `<dt>` and its `<dd>` in a card's list):
  - how the model was made: "How it is drawn here", "How the needle / the shape / the craniotomy is drawn", "How the
    brain is fitted" (and the first model's "The brain", "The cerebellum and brainstem": the same part, nothing fitted),
    "How it was located", "How it was placed", "How it sits on this template (measured)", "Drawn here", "As drawn",
    "Drawn on this model", "McRae's line", "Geometry", "Source", "Licence" (the brainstem's cards of another
    section's structures; their "From" stays open, since it holds the link to that section), "Human Connectome Project" (the DBS cards' data terms), "Checked by this project's pipeline";
  - "Not shown";
  - what this project measured: "Measured on this model / on this CT / in this model", "On this model", "Another
    ear", and every heading with "(measured …)": the spine level card's canal, foramen, foramina transversaria,
    pedicles, lateral masses and high-riding artery, the cortex card's borders, Desikan-Killiany regions, DBS areas and
    tract ends, the tract card's ends and shell, the skull base card's "Near", "In the model's bone", "At the skull base".
- **What stays open:** everything else. Among it, by judgement: "Position" (with "Measure positions from here"),
  "Volume", "Centroid, MNI (mm)", "Surface area", "Lobe", "Labels", "Labelled landmarks", "In regions", "Nuclei in this
  model", "Level (moved … mm in the model)", "Cortex highlighted", "The atlas", "This one", "The view", "Entry"; and the
  sections that hold sourced claims and a read-out in one body (the skull base views' sections with "Measured on this
  model" under the claims or an "On this CT" paragraph; "The anastomotic veins"; "Another way in: Frazier's point"; the
  ventricles' "The floor of the third ventricle"; the spine's "Disc below"). Their content was not rearranged.
- **How:** `src/ui/fold.ts`. A card marks a part where it builds it: `tech('geometry', 'Geometry', h('dd', {}, …))` in
  place of `h('dt', {}, 'Geometry'), h('dd', {}, …)`; nothing is decided from a heading's words at run time. The heading
  becomes `<dt class="fold"><button type="button" class="fold-btn" aria-expanded aria-controls data-fold="kind">`, the
  body keeps its place as the `<dd>` (an id, `class="fold-body"`, `hidden` while closed): the list stays a valid `<dl>`.
  The chevron is CSS, in the card's left margin, so folded and open headings start in one line. `FOLD_KINDS` in that
  file lists the 32 kinds with the headings of each.
- **Remembered by kind, not by card:** with "Geometry" opened once, every card's Geometry is open, in every section,
  until it is closed (`localStorage`, one key for the site: `dbs-atlas-folds`, a list of the opened kinds). Headings that
  differ by what they name are one kind ("Foramen L4-L5 (measured)" and the root card's "Its foramen (…, measured)";
  every "How … is drawn"). Two parts of one kind shown together open and close together. Without storage the choice
  lasts for the page; a new visitor finds all closed.
- **Find-in-page:** a closed body is `hidden="until-found"` where the browser has it (`onbeforematch`), plain `hidden`
  elsewhere: the browser's search finds text in a closed part and opens it. `styles.css`'s `[hidden] { display: none
  !important }` now leaves `until-found` alone. A part opened that way, or by a jump into it, is open for the visit only
  (not stored). `window.find()` does not do this in Chromium, so the browser test sends the `beforematch` event itself.
- **What points into a folded part:** nothing today (the jump rows' targets are a panel's blocks, `revealCard`'s are
  cards, "Measure positions from here" is under "Position", the `data-measured` read-outs are in the open sections).
  `jumpRow` (`widgets.ts`) and `revealCard` (`stage.ts`) call `unfoldAround(target)` all the same, so a target placed
  in a folded part later is opened before it is scrolled to.
- **Print:** folded bodies are printed (`@media print` in `styles.css`). The text version of the view and the saved
  image do not read the cards and are as they were.
- **Tests:** `tests/unit/fold.test.ts` (8, with a stand-in for the few DOM calls: the unit tests run without a
  browser); `tests/e2e/fold.spec.ts` (9: closed for a new visitor in every section; opens and closes by mouse, Enter
  and Space with the focus kept; an opened kind stays open on the next card, at another level, after a reload and in
  another section; two of a kind together; a jump into a folded part opens it; `beforematch`; without storage; print;
  and on a phone, in the sheet, with 44 px headings); `tests/e2e/fold.ts` has `openFold(scope, heading)` for a test
  that must see or press something in a folded body (a text expectation needs no opening). Six older tests press or
  read something that now lies in a folded part and open it first (`smoke.spec.ts`: the cortex syndrome, surgical
  region and label cards, the cervical level's vertebral artery link; `audit-fixes.spec.ts`: the brainstem tract's
  fit, the tract ends). No expectation was taken out; three were added (the list hidden before it is opened, the ends
  hidden and then shown, each end's text read as shown). With `CI=1` here: 246 browser tests pass (237 and the 9 new),
  640 unit tests (632 and the 8 new); `tsc` and `eslint` without errors.
- **MacBook baselines:** none change. Every picture but one is of the 3D stage, which has no card; the full-page one
  (`mobile-et`) shows the top of an indication card, which has no folded part.
- **To decide (the user):** the kinds are by the heading's verb ("How … is drawn" is one kind for the needle, the shape, the craniotomy and "How
  it is drawn here"); splitting one is a new key in `FOLD_KINDS` and the call site's first argument. The sections that
  mix claims and a read-out stay open whole: folding the read-out alone would mean a second level of heading there.

## The percutaneous needle on Härtel's axis: v3 redrawn, the view taken off v1 (desktop, 2026-12-01)

Branch `fix/hartel-needle` (off `main` at e8d7d76), nothing committed. Finding F1 of the review of 30 November
(`.claude/review-opus-2026-11-30/FINDINGS.md`): the needle of the trigeminal neuralgia view ended at the "Meckel's cave"
landmark, almost straight above the foramen ovale, not on the trigeminal impression that Härtel's axis starts from
(Slettebø 2025, PMC12043756: from the middle of the impression on the petrous bone through the middle of the foramen
ovale to the cheek). Scratch (scripts, logs, screenshots): `.claude/hartel-work/` in the main checkout.

- **The rule (v3)** (`pipeline/skullbase_trigeminal.py`, `impression()`; `TIP_LIFT_MM`, `EDGE_RUN_MM`, `EDGE_FALL_MM`):
  the trigeminal nerve's centre line in 0.1 mm steps, and under each point the bone's upper surface (the first bone
  straight below). From the porus trigeminus (the nerve's point nearest the superior petrosal sinus, as the
  decompression takes it) the surface is followed forward and backward until it falls away: an edge is where the
  surface 0.5 mm further along the nerve lies more than 1 mm lower. In front that is the drop to the carotid canal (the
  petrous carotid lies in it), behind the drop to the posterior fossa. The impression's middle is the surface point
  below the middle of that run; the tip is 1.5 mm straight above it; the line runs from the tip through the foramen's
  centre when that is clear of bone (it is), else through the clear part of the opening as before. v3's own division
  of the bone into sphenoid and temporal bone cannot delimit the apex: it is drawn by rule and crosses the apex under
  the nerve at y −11.3.
- **The numbers (v3)**, before → after: tip (17.40, −1.22, −3.56) → (18.20, −11.78, −3.25); the impression's middle on
  the bone (18.20, −11.78, −4.75), the nerve 3.3 mm above it; the apex's edges under the nerve at y −6.79 and −16.81
  (10.3 mm of the nerve's run); foramen's centre to tip 11.82 → 16.75 mm (to the bone point 15.94); backward seen from
  the side 16.0° → 51.7°, medial seen from the front 35.0° → 33.2°, from the vertical 37.1° → 54.9°; the line from the
  bone point itself through the centre: 56.3° backward, 37.8° medial, 4.4° from the needle (the lift), and it would
  cross 7.85 mm of the bone as drawn (the foramen's rim and the lip below it; none of the CT's above 300 HU). Tip to
  the cave landmark 0 → 10.59 mm, to the porus 11.57 → 2.10 mm. Crossing 1.28 mm medial of the centre → through the
  centre; room round the line 0.2 → 0.15 mm (tightest 3 mm above the crossing and 5 mm below it), so the shaft's least
  radius is now 0.15 mm (`src/ui/skullbase-needle.ts`). Bone crossed 0; 0 crossings of the bone meshes. Within 6 mm
  now: the trigeminal nerve 1.23 mm (at the tip), the middle meningeal artery 3.07, the petrous carotid 2.31, the
  accessory meningeal artery 0 and the ganglion 0 (the line passes through both as drawn, 5.75 mm above the crossing),
  V3 0.64; the cavernous sinus, its walls and V2 no longer. (The nerve and the ganglion are new in the list:
  `NEAR_NAMES`.) Lateral aim: the line 28.7 mm in front of the bony ear canal at the eminence's height (22.1 before),
  the eminence 16.5. Overview camera from elevation −35°, azimuth −45° (both at the grid's edge), 7.3° off square,
  61 % of the needle's middle seen past bone.
- **Checked against the CT** (in the step's log, `ctCheck`): the same rule on the CT's own bone above 300 HU gives the
  middle (18.20, −11.78, −5.33), 0.58 mm below the bone field's; above 200 to 350 HU within 0.75 mm of it; above 400 and
  500 HU the apex’s thin front margin drops out and the middle moves 0.8 to 1 mm back. The needle meets no CT bone (highest
  118 HU); its outer 5.6 mm lie beyond the CT's data. The rule is steady: any fall from 0.6 to 1.5 mm gives the same
  middle (`.claude/hartel-work/logs/sensitivity.log`).
- **Against the review's check numbers**: its middle (17.5, −11.6, −4.9), 16.0–16.8 mm, 52–56° backward, 36.5–41°
  medial. Here y and the distances agree (−11.78; 15.94–16.75 mm; 51.7–56.3°); x is 0.7 mm more lateral (the review
  took the middle of x 15–20, this the nerve's centre line), which makes the medial angle about 3° smaller
  (33.2–37.8°).
- **v1 has no percutaneous view any more** (the owner's decision, 1 December 2026; v3's texts accepted as drafted the
  same day). Z-Anatomy's nerve runs straight from the foramen to the pons, 12.6 mm above its petrous apex. The same idea
  (the bone under the nerve where it passes over Z-Anatomy's own temporal bone, the middle of that 5.6 mm run) gives a
  point on the apex's tip, (13.62, −9.74, −9.71), but from 1.5 mm above it no straight line through the foramen ovale is
  clear of the bone (0 of 580 lines through the opening; the sphenoid between the foramen and the apex stands higher
  than the line; a clear line first appears with the tip 5 mm above the bone). What the other choices would have given
  is in `.claude/hartel-work/logs/v1_options.log`. Until then v1's needle ended on the nerve 12 mm beyond the foramen,
  4.4° backward. Done as the decompression is on v1: no view (`groups.ts`: `percutaneousGroup()` needs a needle, and
  v1's list no longer calls it), `"needle": null` in `sb-trigeminal.json` (`Needle.nullable()` in `trigeminal.ts`;
  `crossCheckSb` fails on a v1 needle and on a v3 file without one), the reason on v1's Sources page beside the
  decompression's (`V1_NO_PERC` in `trigeminal-text.ts`), a link to `g=trigeminal_percutaneous` on v1 opening the
  default view under the page's note ("This link names the view …, which this section does not have: the nearest view
  is shown instead"; `ui/linknote.ts`, nothing new). The only link the site makes to it is the Model chip on v3's
  view, which carries the view's id to v1 as it does for every view; home, tours and jump rows never named it. Gone
  with it: the step's `v1_tip()`, v1's `NEAR_NAMES` and tympanic membrane entry, `PERC_SUMMARY.zanatomy`,
  `PERC_NOT_SHOWN.zanatomy`, v1's "How the needle is drawn" and "Illustrative" notes, v1's row in
  `scripts/check-palette.ts`. **Kept in v1's file though no view of v1's shows them now**: its right foramen ovale's
  landmark (`lm_foramen_ovale_r`, the left one mirrored; it is in `LANDMARKS` but labelled nowhere) and the foramen's
  size (6.2 × 5.0 mm, 22.92 mm²); the step still measures both.
- **Read-outs and text**: the card's read-out says where the tip is (1.5 mm above the impression's middle; its
  distance from the porus and from the cave landmark) and tests the direction (the drawn line's two projected angles
  against those of the line from the bone point itself, and the angle between them). The ear-canal read-out stays (a
  position at one height). `PERC_SUMMARY`, `PERC_NOT_SHOWN`, "How the needle is drawn" and the Sources page say the
  new rule (accepted by the owner as drafted).
- **Tests**: `tests/unit/trigeminal.test.ts` has two new tests that fail on the old needle (the tip above the bone
  under the nerve, near the porus, behind the cave landmark and the ganglion; the direction within 8° of the axis),
  one that v1's file has no needle, and one that v1 has neither view, that a link to either falls back and what the
  note would say; `tests/unit/skullbase.test.ts` counts v1's views without it; `tests/e2e/audit-fixes.spec.ts` reads
  v3's new read-outs, and on v1 finds no chip, the note on a link to either view and both reasons on the Sources page
  (v1's own percutaneous browser test is gone).
- **Seen**: `.claude/hartel-work/shots/` (v3: default, lateral, frontal, along: the needle runs backward and up from
  below the foramen to the petrous apex; v1: the fallback with its note, and the Sources page's two reasons; the
  `v1-*-before-removal.png` files show v1's old needle).
- **Left**: The drawn ganglion and the cave landmark lie about 10 mm in front of the impression this rule
  finds, although the ganglion's card says it lies in a depression at the petrous apex: the ganglion is placed from
  the foramina by published mean distances (`skullbase_v3_base.py`), not on the bone; not touched here. A labelled
  point for the impression was not added. No picture baseline of the percutaneous view exists yet (`smoke.spec.ts`: to be added on the MacBook).

## Skull base v3: the tentorium refitted with its free edge (desktop, 2026-11-29 and 30) — round 2c built and kept, not committed

Branch `feat/tentorium-refit` (off `main` at cdedcf0), nothing committed. The owner approved the refit on 2026-11-29
after the uncal view's geometry review found v3's tentorium 7–10 mm too low in front: the thin-plate spline was
anchored only on the transverse sinuses, the straight sinus and the petrous crests, so in front it lay at the ridge's
height (z ≈ −3); the free edge ran beside the mid-pons, the trigeminal nerve and the superior cerebellar artery ran over
the sheet, and the medial temporal lobe lay beside the pons.

- **The rule** (`pipeline/skullbase_v3_tentorium.py`, `free_edge()`; every number a named constant with its source or
  "a choice"): seen from above, the edge is the convex outline of the midbrain widened by `EDGE_GAP_MM` 2.0 (the uncal
  view's rule), the apex (the hind end of TopBrain's vein of Galen, label 35, where it ends at the straight sinus) and the
  anterior clinoid tips (found on the CT by the cavernous step's box rule), the free margin running on to them and
  crossing the attached border (Rai 2018, PMC6168052: it adheres to the anterior clinoid processes; the tips and the run over the attached border are the rule's choices). Its height beside the midbrain is Young 2018's incisural
  plane (PMC5866870: Galenic venous confluence, here the vein of Galen's front end (2.35, −43.59, 22.23), to the base of the
  dorsum sellae, found on the CT bone at the sella floor's height (0, −5.99, 3.23)), level in the frame: the frame is
  rolled about 2.5–3° (left side higher), so the plane is about 0.8 mm off level at the edge. In front of the midbrain a
  straight run to the clinoid, behind it one to the straight sinus's front end. Anchors every 3 mm along the edge, none
  within 5 mm of an attachment anchor (where the edge crosses above the ridge the sheet follows the ridge). The footprint:
  the old one with Z-Anatomy's own notch filled, minus the drawn notch.
- **The owner's decisions:** the refit itself (29 November, after the uncal view's geometry review); keeping `VA_NEAR_MM`
  in the hindbrain fit (29 November, below); after the hold in the fit and the snaps failed, retuning the tonsillar rule on
  the plain refit (29 November, below); a second round with the geometry review's fixes (30 November, below).
- **The assistant's choices in round 1 (29 November, under the owner's go-ahead for the refit; not the owner's own
  decisions, though they were listed as such until 30 November):** (1) the CT's posterior cerebral arteries and basal
  veins (v2's meshes of TopBrain's labels) are an upper bound: the sheet passes 0.5 mm (`VESSEL_GAP_MM`) under them, the edge beside the
  midbrain lowered in rounds where needed (not widened); (2) a porus trigeminus: the crest anchors within 3 mm
  (`PORUS_HALF_MM`) of where V crosses the ridge (`PORUS`, frozen from the shipped V) raised to V's top plus 1 mm (the
  superior petrosal sinus not lifted: still under V there, a known residual); (3) Young's plane anchored across the notch
  (`PLANE_STEP_MM` 4); (4) no "tent" pull on the hindbrain in the front band (`TENT_BAND_X_MM` 28, `TENT_BAND_Y_MM` −38 in
  `skullbase_pfossa.py`), the sheet still a wall there; (5) dorsum base and confluence as above; (6) a noise control run
  first.
- **Circularity:** the midbrain the edge is drawn round is a tracked constant (`MIDBRAIN_OUTLINE`; `skullbase_v3_tentorium.py
  outline <glb>` prints it). Round 1 used the midbrain shipped at cdedcf0: it moved 1.6 mm right, 0.9 forward, 1.1 up in
  the refit and its right peduncle crossed the edge (176 vertices). Round 2 drew the edge round the round-1 midbrain (81
  points): the midbrain then keeps 1.31 mm (plan) off the edge, but **the medulla's lower end swung 11 mm back and 4–5 mm
  left** into the back half of the foramen magnum, 6–12 mm off both vertebral arteries (probes: the same with another
  sampling seed, without the front band, with a notch round both midbrains; round 1's sheet gives the forward medulla).
  The fit has no hold on the medulla in the foramen magnum (the cavity is shut above it; its hull is the same wherever the
  medulla lies inside it). **Fix (the owner's decision, 2026-11-29; `skullbase_pfossa.py`):** `VA_NEAR_MM` 1.5 — the CT's vertebral arteries (TopBrain
  23, 24) held within their radius plus 1.5 mm of the hindbrain's surface where they ascend on the medulla (`VA_NEAR_Z`
  −33 to −16; RBF stages only); the fits before left them 0.8–1 mm off it there. With it the medulla is forward again
  (its section centre at z −44: (−1.0, −27.5), before (−3.2, −27.4)) and the midbrain still 1.31 mm off the edge.
- **The sheet as built** (content `c0926d47…`): 33 edge anchors, 37 plane anchors; notch widest 31.5 mm at y −31 (old:
  Z-Anatomy's notch 39.0 mm at y −24, its apex at y −39, over the tectum), length 46.5 mm from the dorsum's base. Against the
  literature (claims review, 30 November; Adler & Milhorat 2002, PMID 12066913, abstract only; Law 2026, PMC13739295):
  the width is near Adler's mean maximum notch width 29.6 ± 3 mm and in Law 2026's simplified "large" 30–34 mm; the
  length is about 2 SD under Adler's mean notch length 57.7 ± 5.6 mm (theirs from the dorsum's superoposterior edge to
  the apex, ours from its base to the vein of Galen's hind end), so the apex at the vein of Galen may make the notch
  short (for the owner); the edge below Young's plane by up to 6.4 mm on the
  right (y −26 to −24; 4–6 mm from y −34 to −18) and 3.3 mm on the left (y −34), for the posterior cerebral arteries; the
  porus crest raised from −3.5 to 0.99 (R) and from −3.3 to 4.94 (L). Over the footprint the sheet rose up to 9.3 mm and
  fell up to 6.2 mm against the old one; the plane anchors and the two bounds moved it a median 0.43 mm (p95 2.4) against
  the edge-only sheet of phase 1.
- **Before → after** (old sheet against the meshes shipped at cdedcf0; new sheet against the refitted build): midbrain
  over the sheet 323 vertices up to 10.4 mm → 0, inside the notch, 1.31 mm (plan) from the edge; V over the sheet R 30
  (3.0 mm), L 26 (5.9) → 0 (its routed crossing 0.02 and 0.58 mm from the porus drawn; the right V's top 0.16 mm under the
  raised crest: tight); the SCA's fitted course over the sheet in front (y > −40) R 37 (3.2) → 0 (behind, on the
  cerebellum, 308 and 316 vertices up to 5.9 mm, as before: 339 and 299); the CT's left SCA 53 (8.6) → 0; posterior
  cerebral arteries under the sheet 245 (1.8) and 387 (3.2) → 0; basal veins 1005 and 1152 (up to 8.7) → 0; internal
  cerebral veins 505 and 554 → 0; no cerebrum under the sheet and no hindbrain over it (before the refits the new sheet
  had 0.09 ml of cerebrum under it and 0.15 ml of cerebellum over it). Midbrain above Young's plane 0.56 → 0.61 (the
  refitted midbrain is 5.98 ml, was 5.40). Cerebrum: the right temporal lobe's medial part rose (p95 5.0 mm, most 9.7 at
  (20, −42, 12)), the left less (most 4.8); fit table median 0.686 (0.703), crossed triangles R 346 (582). Hindbrain: midbrain
  a median 2.6–3.5 mm (right and up), pons left median 4.2 (its upper lateral part 8 mm down), cerebellar hemisphere left up
  to 9.8 mm down beside the pons (the front band freed), vermis up to 4.8 up, medulla median 2.3–2.7; table median 0.499,
  CT cistern inside the model 1.1 % (0.4 %), fourth-ventricle fluid outside 13.8 % (15.8 %). Tumours: Koos 2 0.15 → 0.64 ml
  (it now pushes the cerebellum, tonsil, vermis, superior cerebellar peduncle and the lateral pontine branches: five new
  copies), Koos 3 now pushes XI; petroclival meningioma 8.09 → 7.90 ml, foramen magnum 3.49 → 3.95.
- **Other code changes on the way:** `skullbase_v3_approach.py` keeps each approach as its JSON text (all held as lists ran
  past the 6 GB cap after four approaches; the file is byte-identical, checked); `skullbase_v3_roots.py` `ROUND_BOX_MM`
  8 → 10 (the right trochlear nerve's first open point behind the refitted brainstem lies 8 mm back); `skullbase_v3.py`
  validate checks the edge (`edge_report`: the midbrain inside the notch and ≥ `EDGE_GAP_MIN_MM` 1.0 off the edge, V under
  the sheet and crossing within the porus, the posterior cerebral arteries and basal veins over it);
  `skullbase_brain.py` `CLEAR_ROUNDS` 6 → 12 (on the refitted sheet one vertex of the left occipital pole, by the
  confluence, was left 0.025 mm inside the superior sagittal sinus after 6 rounds and the finalize failed 1341/1342; at 12
  it is 0.011 mm off it; the right hemisphere clears sooner and is byte-identical; the fit itself does not depend on it,
  so its cache was reused under the new key; the left frontal lobe, cingulate gyrus, medial wall and occipital lobe moved
  up to 0.45 mm (the medial wall 1.5 mm at one vertex), and the tuberculum meningioma's mesh up to 0.32 mm).
- **Runs** (each under `systemd-run … MemoryMax=6G`, one at a time; wall time, peak RSS): tentorium 16 s 3.05 GB; brain
  301–369 s 2.93 GB; pfossa 148–190 s 1.93 GB; v3 154–168 s **6.15–6.18 GB (at the cap)**; cavernous 8 s 0.9; skull
  279–291 s 4.6; approaches 218–230 s 5.9 (after the change; before it OOM-killed); endonasal 186–195 s 4.7–4.9; roots
  9 s 1.6; chiasm 26 s 0.5; tumours 73–75 s 5.0; herniation 5981 s 1.33 GB (the retuned rule; 727 s and 85 minutes
  before, failing); compress 20 s 0.4; v3 finalize 22 s 2.6; trigeminal 42 s 0.7; CT openings 31 s 2.8; CT finalize 1 s;
  vascular 8 s 1.0, its compress 4 s, finalize 1 s; ventricles refresh and `manifest.py` under 1 s; `npm run build` 6 s
  0.7; vitest (4 workers) 33 s 0.4. Probes: the reach grids about 80 s a setting (0.83 GB), the solvers 10–12 minutes,
  one pass of the checks 1.5 minutes (1.3 GB).
- **Noise control run** (main's modules, the cached fits; v3 cav skull appr v3 cav endo chiasm tumours): 232 of 238
  build GLBs byte-identical; only the tuberculum meningioma (0.58 mm) and its four brain copies (≤ 0.09 mm); the build's
  PICA herniation copy is deleted by `skullbase_v3.py` (known). The real run changed 188 build GLBs (all bones and
  approach copies re-meshed after the carve round V2 and VI, the brain, the hindbrain, the routed nerves and copies).
- **The tonsillar herniation on the refit.** With the rule as shipped, `skullbase_v3_herniation.py` failed on the
  refitted hindbrain: its search ended at a 20 mm descent with the tonsils' lowest points on average 3.3 mm below McRae's line (they reach less the deeper they are sent: at a 10 mm descent 6.77 left and 2.70 right; the CANAL_TILT comment's "at most 6.8 and 3.1" is per side over the descents probed), the right
  tonsil's herniated part 0.87 mm off the medulla however far it was pressed. At rest the refitted tonsils' lowest points
  lie 1.45 (left) and 1.19 mm (right) above the line (cdedcf0: 0.91 and 0.42), and the right tonsil's lower pole lies
  further out and back, over the foramen's posterolateral rim (x 6.7 to 14.8, y −47 to −38): a path straight down meets
  the bone within 1.5 mm (median), one drawn in towards the midline and forward as well is clear for 16 mm. Tried in
  turn on the owner's word, and dropped:
  1. a hold term in the fit keeping the tonsils at cdedcf0's place: they stayed up to 1.61 mm off it, the hemispheres and
     the pons moved up to 7.3 mm against the fit without it, and the midbrain came 1.00 / 0.62 mm off the edge (1.31
     without);
  2. the tonsils snapped back to cdedcf0's place after the fit, what lies near them moved with them over a fade: at
     10 mm the correction (up to 5.35 mm) squeezed the tissue beside it to 11 % of its volume and turned triangles of the
     biventral lobule and the pons over; at 20 mm the least was 53 %, but the rule's solvers still reached only
     6.03 / 4.92 mm, the press past its 14 mm;
  3. the medulla below z −28 snapped as well (held whole it folded the fourth ventricle): solvers 8.42 / 7.58 mm, press
     4.48 / 4.48, but the full step (85 minutes) failed: after 40 hold rounds 7 points of the left hemisphere at fault
     (where the fade had moved it 3 to 5.7 mm), and the next round's press left the left tonsil 0.46 mm off the medulla
     (its limit 0.45).
- **The owner's decisions on the tonsillar view (29 November):** `VA_NEAR_MM` stays in the fit (above); the snaps are dropped
  (`snap_shipped`, `snapfile`, the `SNAP_*` constants and `pipeline/skullbase_pfossa_snap.json` removed, so that the fit
  is round 3's with the front band and `VA_NEAR`) and the tonsillar rule is retuned on the plain refit. The build was
  brought back to round 3 by running `skullbase_pfossa.py` again (its meshes' positions byte-identical to round 3's saved
  build; only the retrosigmoid view's targets differ, by up to 0.11 mm, as `approach.json` came from the last chain) and
  then v3 → tumours.
- **The retune** (`pipeline/skullbase_v3_herniation.py`, each value with its reason in a comment; kept: `DESCENT_MM` 8 on
  McRae's line, each tonsil within `TIP_TOL_MM` 1, every check and its limit, `FORWARD_MM` 3, `REACH_MM` 20, the press
  and its limits, `HOLD_ROUNDS` 40, `OUTER_ROUNDS` 4): **`CANAL_TILT` 0.4 (new; 0 before)**, the way the tonsils go down,
  fitted along the back of the medulla, turned forward 0.4 mm per mm down (22°), so that they go in under the posterior
  rim (`medulla_back` returns it; the report's `params.down` is (0, 0.34, −0.94), was (0, 0, −1), and `params.canalTilt`
  is new); **`SQUEEZE` 0.25 → 0.5**, drawn in towards the midline, off the posterolateral rim; **`SIDE_SLOPE` 0.8 → 1.2**,
  so that the right tonsil's free medial part shears past its lateral part held on the rim (the closing bound
  BEHIND/2 + √(BEHIND²/4 + SIDE²/4) goes from 0.65 to 0.83, under `CLOSING_AIM` 0.85). Probes (L / R mm below the line;
  the first pass of the checks, before any hold, where run):

  | setting | L / R | first check pass |
  |---|---|---|
  | as shipped, descent 10 | 6.77 / 2.70 | 644 points at fault, 8 pairs closing, 17 flips |
  | `FORWARD_MM` 5 to 7, `SQUEEZE` 0.25 to 0.55 (moves only) | ≤ 9.8 / ≤ 6.5, the right less the deeper | — |
  | forward per side only (the right 8 to 11 mm) | 5.7–9.2 / ≤ 6.2, the right against the medulla | — |
  | tilt 0.3, `SIDE_SLOPE` 1.2, `FORWARD_MM` 5, `SQUEEZE` 0.4, solved | 9.76 / 6.17 | — |
  | tilt 0.4, `SIDE_SLOPE` 1.2, `SQUEEZE` 0.8, solved | 8.66 / 7.28 | 1453, 1030 (closing up to 1.45), 169 |
  | the same with `SIDE_SLOPE` 0.8 | 8.67 / 6.67 | 896, 212, 59 |
  | tilt 0.4, `SIDE_SLOPE` 1.0, `SQUEEZE` 0.5 | 9.08 / 6.96 | 883, 183, 58 |
  | **tilt 0.4, `SIDE_SLOPE` 1.2, `SQUEEZE` 0.5** | 9.09 / 7.34 (descent 11.5) | 944, 326, 74 |
  | the same with `FORWARD_MM` 5 | 8.67 / 7.04 | 1106, 353, 81 |
  | tilt 0.5, `SIDE_SLOPE` 1.2, `SQUEEZE` 0.4 | 8.91 / 7.06 | 1023, 199, 52 |

  The full step on the chosen one (100 minutes, 1.3 GB): descent 10.85 mm, round 0's 40 holds left 7 pairs closing,
  round 1 clean after 2 (press 0.22 / 0.44 mm); written, its six items. Against cdedcf0's report: the tips at full
  8.67 / 7.24 mm below the line (8.14 / 7.84); the descent along the canal 10.85 (9.84); the press 0.22 / 0.44 (3.94 /
  7.11); the medulla gap at rest / full / least 1.58 / 0.41 / 0.41 (1.68 / 0.43 / 0.43), below the line 0.41 / 0.43
  (0.45 / 0.43); McRae's line 36.4 mm (35.96; the basion found 0.6 mm further right and forward on the re-meshed
  bone); the copies' largest moves tonsil 11.4, hemisphere 7.13, vermis 6.93, the PICA's fitted course 9.71, TopBrain's
  PICA 0.93 (10.91, 5.41, 5.25, 9.69, 0.81); points cut short 7143 (6539), held by the checks 9379 (8414); closing 0.84
  (0.83), stretch 3.20 (3.01), the tubes' triangles turned over 23 (10), tissue slivers 51 (98); bone 0.33 mm (0.32);
  still no triangle turned over, nothing entered, no path crossing, the PICA outside the moved tonsils; 140 walls (141);
  the cameras moved 0.6 (from behind) and 4.8 mm (from the side).
- **Finished in round 1** (after the herniation): the brain fix above and `brain v3 cav skull appr v3 cav endo chiasm tumours`
  again (the herniation's inputs unchanged: only the left cerebrum, `brain.json`, the tuberculum meningioma and
  `tumour_items.json` changed, all far above the tentorium from every moving point; the build's PICA copy, which
  `skullbase_v3.py` deletes, put back from the herniation's own output); `compress.mjs skullbase-v3` for the 175 shipped
  files whose build file differs from cdedcf0's or is new (`to_compress.py` in the scratch folder), then the five the
  brain fix changed; shipped files put back where every vertex and target lies within 0.06 mm of main's (2:
  `sb_posterior_inferior_cerebellar_artery.glb`, `tb_basilar_plexus.joined.glb`); `skullbase_v3.py finalize` 1342/1342
  (166 shipped GLBs changed, 7 new: the Koos 2 tumour's five copies, Koos 3's XI, the medial pontine branches cleared;
  the plain medial pontine branches file deleted as stale; `endonasal.bin.gz`); `skullbase_trigeminal.py`
  (`sbv3-trigeminal.json`, and `sb-trigeminal.json`, which reads v3's tentorium: v1's needle tip moved 0.25 mm, its
  outer end 0.33); `skullbase_ct_openings.py` and `skullbase_build.py ct finalize` 228/228 (`sbct-manifest.json`: five
  routed nerves' distances from the fitted courses by 0.1–0.6 mm); `vascular_build.py`, its compress (136 files
  changed, 94 within 0.06 mm put back, 42 real: the v3 courses of the SCA, AICA, PICA and pontine branches, the veins of the refitted cerebrum (Labbé, insular, the
  middle cerebral veins, Trolard), the petrosal and cavernous sinuses, the AVMs' nidus, feeders and drainers; the
  arterial phase 1.73 → 1.84 s) and finalize (OK); `ventricles_build.py refresh` 215/215; `manifest.py` (it also brings
  `manifest.json`'s S1 dark colour to `palette.json`'s #AE7B63, stale on main); `npm run build`.
- **Unit tests in round 1** (`vitest run --maxWorkers=4`): 625 of 629 at first. Updated as measured: `tests/unit/skullbase.test.ts`
  MC-10 (the routed XII a median 5.7 mm on the left from the fitted course, was 5.8) and AP-08 (v3's anterior spinal
  artery ran 5.5 / 8.7 mm past the refitted medulla's end, was 5.8 / 8.99); then 627 of 629. The two left, fixed after:
  1. `tests/unit/brain-herniation.test.ts`, "each copy at rest is its original": the shipped copy of the PICA's fitted
     course lacked one vertex of the original's right half 0.073 mm from the rest (limit 0.02), at (8.21, −72.72,
     −38.19), on a fan of six triangles without area (in the build three have none and three under 5e-7 mm²); compress's
     second `cleanTriangles` dropped them in the copy only, its quantisation box taking in the morph target (in the
     original they reach no area only at the encoder's own quantisation, after it). Both files recompressed from the
     build come out byte-identical, so it is not the rebuild. **Fix:** the test compares the points each file draws
     (those of triangles with any area), not every vertex; compress.mjs unchanged (a change there would recompress every
     section differently).
  2. `tests/unit/trigeminal.test.ts`: the MVD camera stood 2.56 mm behind the root entry zone (the root 9 % visible). The
     root entry zone (the routed nerve's end at the pons) now lies 0.3 mm inside the refitted pons's surface, and the
     ray along the petrous ridge "met" the pons on its way out of it, at 0.39 mm. **Fix** (`skullbase_trigeminal.py`
     `mvd()`, the rule kept): the line starts where it leaves the pons (`lineStartMm` 0.49 in the log); its first thing is
     then the tentorium at 33.2 mm (the temporal bone at 48.9), the camera 30.25 mm from the root (cdedcf0 32.75), the
     root 95 % visible (76 %). v1's `sb-trigeminal.json` is unchanged by it.
- **Front end in round 1:** the report's numbers flow into the card and the slider's note (50 % narrower, 10.85 mm along the canal,
  1.20 beside, the tips 8.7 / 7.2 mm, 7143 cut short, 9379 held). Prose the refit and the retune made untrue, rewritten:
  the tonsillar card's "How the shape is drawn" (the way down now "turned forward by 0.4 mm for each mm down … 20°
  forward of straight down, so that they pass in under the foramen magnum's posterior rim"; `params.down` and
  `params.canalTilt` added to `src/skullbase/herniation.ts`'s schema); the posterior fossa's method in
  `src/ui/skullbase-atlas.ts` (the vertebral arteries held on the medulla, from `pfossa.fit.vertebralOffMedullaMaxMm`; the
  free edge drawn by rule; no pull up to the sheet in front beside the pons); the Sources page's tentorium paragraph in
  `src/ui/skullbase-pages.ts`, which said the free edge was Z-Anatomy's (now the rule, from the report's
  `brain.tentorium.freeEdge`, added to the schema in `src/skullbase/index.ts`); and `tests/unit/tentorium.test.ts`'s
  comment, with checks on the free edge's anchors and the notch's size. Young 2018 and Rai 2018 are cited there: a new
  list `src/skullbase/method-refs.ts` (`SB_METHOD_REFS`, details from Europe PMC), listed on the Sources page and in
  `src/data/all-references.ts` as `skullbase-method` (13 lists). The e2e test reads its numbers from the report
  (`36.4 mm`, `the left 8.7 mm below it`); no literal string changes.
- **Round 2 (30 November, the owner's choice after the geometry review; renders and scripts were in the session scratchpad,
  lost in the reboot below).** Before →
  after, item by item (before: round 1 as above; after: round 2 as built):
  1. **The outline** (the review's main finding: the notch sat 4 mm right of the midline, at y −30 the edge at x +19.8 and
     −11.7, because `MIDBRAIN_OUTLINE` was the hull of the whole refitted midbrain, whose widest part, the peduncles' top
     at z ≈ 21, lies inside the cerebrum). Now `outline()` takes the midbrain's section within `OUTLINE_BAND_MM` 2.0 of
     Young's plane (a vertex further above or below the edge than `EDGE_GAP_MM` keeps that gap whatever its plan
     position), mirrors it about the line from the apex to the dorsum's base and joins it to itself. Round 1 of the outline
     (from the first refit's midbrain: section half-widths left 8.62, right 15.78 mm) held: the refitted midbrain's section
     is left 9.45, right 15.85 mm and keeps 1.43 mm (seen from above) and 3.03 mm (3D) off the edge, none of it through
     the sheet, so no further round (validation: `edge_report` now checks the band section in plan and every vertex in
     3D). The notch is centred (the edge at y −30 at x +17.7 and −17.6, its middle +0.1 mm; −0.5 at y −18), 35.5 mm at its widest (y −29; before 31.5, centred +4.0), edge x at y −30
     +17.7 / −17.6 (+19.8 / −11.7). The review's checks rerun: the whole midbrain's plan gap to the edge 0.96 mm at its least, at (15.3, −22.8, 16.7), 5 mm over the plane (round 1: 1.38 at the peduncle top), none outside the notch; the midbrain inside the cerebrum 790 vertices, up to 7.7 mm (1023, 8.6); the right medial temporal lobe in the notch below the edge 0 vertices (69, up to 7.0 mm), the left 33, up to 4.8 mm at (−15.6, −25.4, 6.4) (3: the mirrored notch is 6 mm wider on the left); the temporal lobe to the pons R 1.55 mm (0.40), L 2.03 (5.76); the right edge against the pons: the pons's top 4.2–5.9 mm under an edge at z 5.5–11.8 from y −36 to −18 (round 1: 1.9–2.4 mm over it at y −21 to −18), the least 3D gap 1.20 mm (1.61); the edge's lowering for the vessels near it up to 8.9 (R) and 9.3 mm (L), behind the midbrain for P3–P4 (6.4 and 3.3).
  2. **The front band** (`TENT_BAND_X_MM` 28 → 19, `skullbase_pfossa.py`): the left band's gap from the hindbrain's top to the sheet a median 1.8 mm (11.4), the right 2.4 (2.9); the space the hindbrain left on the left 725 mm³ (1993), HU median 44, 5 % under 27 HU (it is still tissue on the CT, but a third as much); CT fluid in the cerebellopontine angles inside the model L 5.7 %, R 4.3 % (4.5, 3.5).
  3. **The vein of Galen and P3–P4** (`ABOVE_MESHES` + `sb_posterior_cerebral_artery_p3_p4`, `sb_great_cerebral_vein_of_galen`;
     the hindbrain fit's vessel set + labels 21, 22, 35 and their drawn surfaces). The vein of Galen lies in the notch's
     apex: the notch's hull takes in its label's outline widened by `VESSEL_GAP_MM` (lowering the sheet under it would have
     fought the straight sinus's anchors 0.8 mm away). P3–P4 lies 6–15 mm from the edge's anchors over the cerebellum, where
     lowering the edge could not reach it (tried: the edge went 15–20 mm under Young's plane and the bound still missed by
     1.8 mm); so beyond `EDGE_BOUND_REACH_MM` of the edge the sheet has anchors of its own under the vessels (kind 5, one
     per cell, lowered in rounds; 24 of them). Under the sheet now: P3–P4 0 vertices (L 1172 up to 6.7 mm, R 1418 up to 7.2), the vein of Galen 0 (564 and 319, up to 6.7); inside the cerebellum: P3–P4 0 (683 of 1693 sampled, up to 3.4 mm), the vein 0 (301); P1–P2 and the basal veins still 0 under. The bound took all 60 rounds and leaves the sheet at least 0.35 mm under every vessel vertex (its aim 0.5, miss 0.15). The culmen gave way under the vein of Galen: the vermis's top behind the midbrain at y −47 is at z 10.6 (22.7), at y −44 12.6 (16.6).
  4. **The porus**: `porus()` takes the nerve's top at its crossing section (its vertices within 1 mm of the crest), not
     the highest vertex within 3 mm (which took in the nerve rising towards the pons). `PORUS` refrozen twice, from the
     nerve as routed: R (17.43, −12.98, −0.01) → (17.41, −12.99, 0.39) → (18.0, −13.47, 0.07); L (−15.38, −11.34, 3.94)
     → (−15.72, −11.81, 0.17) → (−15.93, −11.96, 3.08). The nerve's gap under the sheet at the porus R 1.39, L 1.40 mm (aim 0.5–1.5; round 1 R about 1.0, L 4.3), its crossing 0.02 and 0.67 mm from `PORUS`. The left porus's 69° slope at (−18, −14) is gone; the steepest within 15 mm of the edge is now 67.8° at (7, −47), behind the midbrain, where the sheet dips under P3–P4.
  5. **The code review's items**: (a) the right anterior clinoid: `CLINOID_BOX` widened to ((9.5, 19), (−6, 12), (7, 15.5))
     and read back from its front in 0.5 mm slices; on the right the clinoid runs on as a bony bridge to the posterior
     clinoid (thinnest at y −1.5 to −2.0, about 1 mm²), so its tip is the centre of that waist, (10.75, −2.0, 8.75) (was
     the box's corner (11.0, 0.0, 8.5)); the left one ends (−12.5, 3.0, 10.5, unchanged); the step fails if the tip lies on
     a face; `skullbase_v3_cavernous.py`'s own landmark keeps the old box; (b) the incisural-plane anchors kept
     `EDGE_CLEAR_MM` from the attachments' anchors: `anchorMissMm.max` 0.73 (0.81); (c) the edge's lowering tapers to 0
     at the clinoid tips (it was held at the last anchor's value over the front runs), and the run behind the midbrain
     fails if the straight sinus's front end is not behind it; (d) the fitted notch's fill: its seed bounds-checked, and it
     fails if it reaches the raster's border or exceeds `NOTCH_FILL_MAX_CM2` 12 (it is 8.5 cm²); (e) `content_hash` takes
     in `kind`; (f) `between()`'s cerebrum under the sheet with no cerebral vertex under it: the voxels lie in two blobs at
     the right free edge ((11..18, −43..−36, 13..21) and (18..22, −35..−27, 6..12): 108 of 112), where the temporal lobe's
     surface lies in the notch on one side and over the sheet on the other, so its solid passes under the edge's lip
     between its vertices; the measure is right and is kept, with the part within `EDGE_NEAR_MM` 3 of the edge reported
     apart (`cerebrumUnderSheetNearEdgeMl`, `cerebellumOverSheetNearEdgeMl`). Measured: `cerebrumUnderSheetMl` 0.06 (0.11), all of it within 3 mm of the edge, the deepest 3.8 mm (4.2).
  6. **The SCA's fins** (`tb_superior_cerebellar_artery_fitted_course.joined.glb`): made by `skullbase_v3_clearance.py`'s
     pose push (`lift_posed` → `push_out`), where the fitted course runs inside the hindbrain in the fissure between the
     cerebellum and the midbrain and its points are pushed out different ways; the plain mesh and the brainstem lift have
     none. Round 2's hindbrain leaves the right one none (was 9 triangles, 30 mm², the one in the MVD view) and the left 18
     triangles, 32.7 mm² (was 46, 138 mm²; main 16, 29 mm²: main's own). Pushing each ring as one (its centre along the
     gradient, the push spread along the vessel) was tried twice and tore it worse (102 triangles, 144 mm²; on round 1's
     geometry 176), and more smoothing (`PUSH_SMOOTH` 20, 40) changed nothing: the clearance is unchanged. (Build files: no other fitted course gained fins; the PICA's fitted course has had long triangles since main, 222 and 309 there, now 208 and 292, not part of this item.)
  7. **The notch's length both ways** (`edge_summary`): 46.5 mm seen from above along y from the dorsum's base
     (`notchLengthMm`), 49.9 mm in 3D from the dorsum's superoposterior corner (`dorsumCorner` (−1.0, −6.49, 7.23),
     `notchLengthAdlerMm`, Adler's way; their mean 57.7 ± 5.6).
  - **Also needed:** the medulla's lower end swung back again with round 2's sheet (10–13 mm at z −56 to −40, the vertebral
    arteries 6–9.5 mm off it; not the front band nor the new vessels: probes with either undone gave the same), and
    `vessel_end.py` failed on it (the cut 5.35 mm off flat). `skullbase_pfossa.py` `VA_LOW_Z` −45, `VA_LOW_MM` 3.0: below
    `VA_NEAR_Z` the vertebral arteries are held within their radius and 3 mm of the hindbrain (round 1 left them 1.7 to
    2.6 mm off there); the medulla came forward again (its section centre at z −46 (−2.2, −28.2); round 1 (−0.6, −28.7), main (−3.1, −29.2), swung (0.7, −44.8) at z −56; the right artery 3.8–5.6 mm off it at z −46 to −38; `vertebralOffMedullaMaxMm` 3.36).
- **Runs in round 2** (each under the 6 GB cap, one at a time; wall time, peak RSS): tentorium 20–21 s 3.05 GB; brain
  376–380 s 2.93; pfossa 155–202 s 1.93–1.94 (the probes of the medulla 110–126 s); v3 155–161 s 6.15–6.18 (at the cap);
  cavernous 8 s 0.9; skull 277–279 s 4.6; approaches 208–215 s 5.9–5.95; endonasal 186 s 4.8 (139 s when `vessel_end.py`
  stopped it); roots 9 s 1.5; chiasm 26 s 0.5; tumours 75 s 5.3; herniation 98 minutes 1.3 (stopped); the tonsillar probes
  about 100 s a setting 1.3; the review's checks 1–30 s, up to 1.1 GB.
- **The tonsillar herniation on round 2: it fails, and no retune within the freedom given passes (stopped here).** With
  round 1's retune the solvers reach the mean depth at a descent of 13.91 mm (10.85 in round 1), no press; round 0's 40
  holds take the mean depth from 8.00 to 5.23 mm (7 points held still stay at fault from round 18 to 39: the hemisphere
  and vermis at (−0.2, −54.7, −27.1), the right hemisphere and the PICA's fitted course at (10, −60.3, −25)), and the next
  round's solver reports "the tonsils reach only 4.89 mm below McRae's line however far they are moved": stopped (98
  minutes). Probes on round 2's geometry (moves only, the first pass of the checks; L / R mm below the line):

  | setting (`CANAL_TILT` / `SQUEEZE` / `SIDE_SLOPE` / `FORWARD_MM`, descent) | L / R | first check pass |
  |---|---|---|
  | as shipped (0 / 0.25 / 0.8 / 3, 10) | 7.47 / 2.31 | 328 at fault, 2 closing, 6 flips |
  | round 1's retune (0.4 / 0.5 / 1.2 / 3), 11 | 8.70 / 5.64 | 624, 185 (max 1.50), 50 |
  | the same, 13.9 (the solver's) | 10.25 / 5.74 | 695, 190 (max 1.59), 46 |
  | 0.4 / 0.25 / 1.2 / 3, 12 | 9.53 / 5.85 | 704, 60, 34 |
  | 0.2 / 0.5 / 1.2 / 3, 12 | 9.65 / 4.82 | 540, 138, 30 |
  | 0.4 / 0.8 / 1.2 / 3, 12 | 9.35 / 5.73 | 1132, 589, 100 |
  | 0.6 / 0.8 / 1.2 / 3, 12 | 8.79 / 5.19 | 1176, 532, 105 |
  | 0.5 / 0.8 / 1.2 / 5, 12 | 8.49 / 4.93 | 1173, 556, 112 |

  What blocks it: the right tonsil sits 1–2 mm further right than in round 1 (x 2.9 to 20.7, was 0.5 to 20.9; the left
  tonsil now reaches x +1.2), and its lateral lower part lies on the foramen's posterolateral rim: a vertex at (7.87,
  −43.29, −41.13) has no clear path at all (in round 1 the one holding it had 1.38 mm), and through `SIDE_SLOPE` it holds
  the rest of the tonsil to 5–6 mm. It is also already against the medulla (gap 0.27–0.30 mm at these descents), so more
  forward, more squeeze or more tilt does not free it (a path in towards the midline, forward and down in equal parts is
  clear for 16 mm, but the field cannot give the rim's points that without moving the rest of the cerebellum as far). The
  build's tonsillar items (`herniation_items.json`, six) and their GLBs and `sbv3-herniation.json` are round 1's, made from
  round 1's hindbrain: stale against round 2's originals.
- **State at the end of round 2 (30 November, before the reboot):** the build folder held round 2 through the tumour step
  (the sheet `a4ef35ab…`), its tonsillar items round 1's; `public/assets` and `dist/` held round 1's finished build.
  Round 2's build folder and generated JSON were saved again after the reboot (`.claude/refit-work/snap/round2/`).
- **The reboot (30 November, afternoon).** The desktop rebooted and `/tmp` was lost, with the session scratchpad: every
  scratch script, log and backup named above (`research-a5/tentorium-refit/…`, `review-refit-geometry/`, `review-rerun/`,
  `snap/round1-final/`, `snap/stale-cleared/`). Round 1's whole-build backup is gone; main's shipped state is in git
  (`git show cdedcf0:<path>`, decoded with `pipeline/glb_dump.mjs`). The work folder is now in the repo, untracked:
  `.claude/refit-work/` (`PROGRESS.md`, a line per step; `snap/round2/`; `scripts/`, the checks recovered from the
  session's transcript with their paths moved; `checks/accept.py` and its results `accept-round2.json`,
  `accept-final.json`; `logs/`; `out/`).
- **Round 2b: why the tonsils failed (the cause probes, 30 November).** Each variant fitted the hindbrain again and ran the
  tonsillar rule's first pass at a descent of 11 mm (round 1's retune); "lowest" is the right tonsil's lowest point's
  height over McRae's line at rest, "no clear path" the right tonsil's points within 6 mm of McRae's plane whose path is
  blocked (least clear length):

  | variant | medulla centre at z −46 | R tonsil centroid x (lowest) | L tonsil x | R vertices within 1 mm of the rim | tips L / R | R no clear path |
  |---|---|---|---|---|---|---|
  | round 1's files | (−0.8, −28.4) | 9.66 (1.19) | −10.66 | 1 | 8.80 / 7.35 | 0 (0.99 mm) |
  | round 2's files | (−2.4, −28.5) | 10.45 (1.07) | −8.95 | 16 | 8.70 / 5.64 | 13 |
  | round 2 without `VA_LOW` | (1.2, −41.7) | 11.2 (4.11) | −8.49 | 9 | 2.63 / −1.29 | 19 |
  | round 2, `TENT_BAND_X_MM` 28 | (−1.2, −28.8) | 10.08 (0.83) | −10.41 | 8 | 8.88 / 6.93 | 9 |
  | round 2, round 1's vessel set | (−3.0, −28.2) | 11.8 (0.67) | −9.02 | 10 | 8.41 / 6.76 | 8 |
  | round 2, round 1's sheet | (−1.9, −28.3) | 10.24 (1.12) | −8.83 | 12 | 9.37 / 5.76 | 10 |
  | round 1 + `VA_LOW` | (−11.4, −25.6) | 8.58 (0.23) | −14.67 | 4 | 2.10 / 9.36 | 0 (0.66) |
  | round 1 + round 2's vessels | (0.9, −42.4) | 10.91 (4.15) | −8.19 | 18 | 2.67 / −1.50 | 31 |
  | round 1 + band 19 | (−1.2, −28.8) | 9.56 (1.16) | −10.49 | 2 | 8.79 / 6.63 | 0 (0.77) |
  | round 1 + round 2's sheet | (1.2, −41.8) | 11.17 (4.07) | −8.49 | 10 | 2.69 / −1.40 | 18 |
  | round 2, `VA_LOW` within 15 mm (`VA_LOW_X_MM`) | (−2.1, −28.8) | 10.67 (1.49) | −9.17 | 15 | 8.98 / 4.79 | 14 |
  | round 2 + round 1's affine stage | (−1.2, −29.5) | 10.53 (1.46) | −9.39 | 15 | 9.22 / 3.53 | 14 |
  | round 2 without P3–P4 | (0.1, −29.4) | 10.48 (1.76) | −9.34 | 4 | 9.18 / 3.81 | 9 (0.28) |
  | round 2 without item 3 (P3–P4, Galen) | (0.1, −40.5) | 11.19 (4.02) | −7.62 | 14 | 0.91 / −0.83 | 25 |
  | **round 2 + the floor fix** | (−0.8, −28.6) | 10.05 (2.12) | −10.32 | **0** | 7.55 / 4.87 | **0 (1.00)** |
  | the floor fix without `VA_LOW` | (0.1, −42.8) | 11.1 (4.25) | −8.97 | 22 | 0.94 / −1.29 | 33 |

  No single change of round 2 is the cause: the medulla's lower end is bistable (it swings 10–13 mm back unless held:
  without `VA_LOW` and in four of the mixes), and the right tonsil sits on the foramen's posterolateral rim in most
  variants. **The floor fix** (`skullbase_pfossa.py` `FM_RIM_MM` 2, in `Fossa.__init__`): below the plane the cavity is
  shut with, the cavity's edge counts as inner table only within 2 mm of bone. Before it, 380 of the 8000 "wall" points
  and 70 "table" points lay across the foramen magnum at z −45 to −44, on the plane's rounded-off opening where the
  medulla passes, so the hull was pushed off the opening it has to pass through and drawn to lie over its back part. With
  it no right-tonsil vertex lies within 1 mm of the rim, but the right tonsil still reaches only 4.6–5.0 mm whatever the
  descent (d 10–14: 5.03, 4.87, 4.60, 4.69, 4.66), held by a point on the rim with about 1 mm clear.
  `VA_LOW_X_MM` 15: below `VA_NEAR_Z` the vertebral arteries are held to the hindbrain only within 15 mm of the foramen
  magnum's centre (x): the left one runs outside the dura round the atlas 20–28 mm out below z −40, and held there it drew
  the lower medulla left and turned the tonsils right.
- **The owner's decisions (30 November, evening):** (1) the tonsils each to their own depth: the left at the design depth
  (`DESCENT_MM` 8), the right as far as the rim allows, by a stated rule; (2) keep the floor fix (`FM_RIM_MM`); (3) keep
  `VA_LOW_X_MM` 15 (the left vertebral artery runs outside the dura round the atlas, 20–28 mm out); (4) the earlier ones
  stand: keep `VA_LOW`, lift the left temporal lobe to the edge, keep the clinoid bridge rule (the cavernous step's own
  landmark as it is).
- **A: the hindbrain with the floor fix and `VA_LOW_X`.** The medulla's section centre at z −46 (−0.5, −28.4) (round 2
  (−2.1, −28.2)), at z −56 (0.4, −34.6) ((−1.1, −31.1)); `vessel_end.py` passes in the endonasal step (the medulla's cut
  flat to 0.14 mm rms, normal (0, 0.46, −0.89)). The fit: table median 0.481 mm (0.504), affine scale [1.187, 1.047,
  1.019] ([1.181, 1.066, 1.021]), `vertebralOffMedullaMaxMm` 3.11 (3.36), CT cistern inside 0.9 % (1.6), fourth-ventricle
  fluid outside 15.6 % (14.8); the clearance leaves 12 hindbrain vertices in a vessel (0; its limit 20); the carry field
  no longer inverts anywhere (190 points before).
- **B: the left temporal lobe off the free edge** (`skullbase_brain.py`, `CLEAR_EDGE_MM` 1.0, the owner's decision of 30
  November). Tried first and dropped: lifting each vertex over the notch to 1 mm over the edge's local height, with
  triangles near the edge pushed off it (upwards over the notch). In front of the petrous apex the edge runs over the
  middle fossa to the clinoid with the lobe beside it under it, so the lift ran the edge into the lobe: the surface round
  it was dragged up to 11.6 mm and crossed itself 199 times (round 2: 64). The trace also showed how round 2's lobe came
  to lie in the notch: cortex under the sheet beside the edge was pushed by the cavity's own gradient round the edge into
  the notch. **The rule as built:** for the clearance (not the fit, whose cache and table are as before) the notch's space
  under the edge's local height is not the cerebrum's, so the cavity's push takes a vertex out of it by the nearest way
  (up over the edge, or sideways out of the notch where it may lie there) and no longer pushes cortex round the edge into
  it; a triangle within 1 mm of the drawn edge is moved off it (the larger of that push and the cavity's); and where the
  edge runs through the hemisphere's closed surface (`edge_inside`: 12 edge points on the left, the uncus between y −12
  and −7, where no triangle is near the edge, only where it goes in and out), the nearest triangle is pushed across the
  edge to 1 mm beyond it, so that the edge lies in a groove of the surface. Report fields (`brain.json` `clear.<side>`):
  `belowNotchEdgeBefore/After`, `freeEdgeGapMm(Before/After)`, `edgeInsideBefore/After`; `skullbase_v3.py` checks
  all three. **Acceptance:** cortex vertices in the notch below the edge L 57 (temporal 33, medial wall 24, up to 4.83 mm)
  → 0, R 0 → 0; the edge's least gap to the cortex L 0.03 → 1.04 mm (triangles), R 1.55 (unchanged; the right hemisphere is
  byte-identical); the left temporal lobe to the pons 2.03 → **3.43 mm, short of the 4 mm asked** (the uncus at (−10.7,
  −12.9, 9.8), draped over the edge, against the top of the pons at (−8.9, −15.6, 8.8)); `cerebrumUnderSheetNearEdgeMl` 0.06 → 0.00 ml
  (`sbv3-fit.json`; the cerebellum over the sheet 0); the left surface moved up to 3.84 mm (round 2 4.8), crossed triangles 84 (64; carried 7).
  **CT check** (`scripts/lobe_ct.py`, within 12 mm of the edge seen from above, under z 25, bone left out, HU smoothed 1
  mm): the space the left cerebrum leaves 636 mm³, HU median 46 (p25 42, p75 54), none of it under 27 HU; the space it
  enters 150 mm³, median 45, none under 27; the cerebrum's core there median 44. **The CT shows tissue, not fluid, where
  the lobe hung** (the CT cannot tell the lobe from the brainstem there); the rule was not tuned to it.
- **C: the vermis pit under the vein of Galen.** The vermis's top at (0, −48) z 8.1 as the fit leaves it and as built
  (round 2 8; main 13; round 1 22), at (0, −49) 16.4, (±2, −48) 15.7 / 16.1, (0, −46) 10.3. No fit term acts in that column
  (no table, wall, tentorium, cistern or dura point within it), and the vein of Galen's keep-out ends at z 20.5 (its centre
  line z 22.4–23.5, radius 1.7–2.1, none widened by the drawn surface). The CT along (0, −48): tissue (42–46 HU) up to z
  10, 35 HU at z 12–14 and the vein from z 17; at (2, −48) 25 HU at z 13–14: fluid. So the vermis's top on the CT is
  at about z 10–11, the model's midline 2–3 mm under it and its columns 2 mm either side 3–5 mm over it; the earlier
  "tissue top 19.5" was the vein's wall. No term overshoots: **not changed.**
- **D: the per-side depth rule** (`skullbase_v3_herniation.py`; the owner's decision of 30 November): each side's
  descent along the canal is its own (blended across the midline over `PRESS_BLEND_MM`, as the press is). A side's design
  depth is `DESCENT_MM` unless its lowest points have no clear path to it (scanned from `SOLVE_START_MM` in 1 mm steps to
  `SOLVE_MAX_MM` 20, with the holds set so far, its lowest point never reaches it); then the largest multiple of
  `DEPTH_STEP_MM` 0.25 that it reaches, re-checked each outer round (lowered again if the holds take it below). Each side's
  tip within `TIP_TOL_MM` 1 of its own depth; every check and the retuned moves kept. **Numbers:** left design 8.00
  (`DESCENT_MM`), tip 8.00, reach 9.23 at 20 mm, descent 11.54; right 5.00 (`noClearPath`: it reaches 5.01 at most), tip
  4.96, descent 10.00; mean 6.48; press 0 / 0; gap to the medulla below the line 0.31 / 0.31 (at full 0.31, at rest 1.65).
  Why the right is shallower: its blocking point (8.48, −44.0, −40.18), on the foramen's posterolateral rim, has 1.12 mm of
  its 10.51 mm path clear (cut by the right occipital bone), 0.91 mm from the bone and 11.18 mm from the medulla at rest.
  At rest the tonsils' lowest points now lie 2.50 (L) and 2.13 mm (R) above the line (round 1 1.45 / 1.19, main 0.91 /
  0.42). **The checker's hold changed** (the check itself unchanged): the first full run stopped with three points at
  fault through 40 hold rounds twice: a point of the right PICA's fitted course (10.07, −34.79, −24.19), 0.2 mm off the
  right tonsil at rest, came inside it at t 0.9 as a tonsil triangle (corners moving 0.05, 0.3, 1.0 mm) passed over it.
  Only the artery's point was held; it moved 1.2e-6 mm, just over the 1e-6 mm at which a point counts as held still and
  its neighbours are held. Now the tonsil's points within `FAULT_NEAR_MM` of an artery point newly inside it, and the
  corners of its nearest triangle, are held too (as the copies' own inside rule holds the surface that came over). The
  run then passed after 26 hold rounds in round 0 (53 minutes). Report fields, new: `sideDepths.{L,R}` (`designMm`,
  `setBy` "DESCENT_MM" or "noClearPath", `tipMm`, `reachMm`, `descentAlongCanalMm`), `blocked.R` (`point`, `clearShare`,
  `clearMm`, `uncutMm`, `cutBy`, `boneGapAtRestMm`, `medullaGapAtRestMm`), `tipMeanMm`, `depthStepMm`;
  `params.descentAlongCanalMm` is now the two sides' mean; `descentMm` stays 8 (the design depth). Other report changes
  against main: copies' largest moves tonsil 11.41, hemisphere 7.21, vermis 7.09, PICA fitted 10.43, TopBrain's PICA
  0.89; points cut short 6697, held 6737; tube triangles turned over 55 (main 10); slivers 72.
- **E: the chain.** brain (×4 while B was worked out; the mesh cache moved aside each time, its key not changing) →
  pfossa → v3 → cav → skull → approaches → v3 → cav → endonasal → chiasm → tumours → herniation; then compress (all 214
  shipped v3 files, an explicit list) and the noise restore against git HEAD (39 of 207 changed files within 0.06 mm, put
  back; 168 real). `skullbase_v3.py finalize` then **failed 1329/1330**: the left fitted SCA 11.1 % more than 0.3 mm (up to
  1.5) inside the cerebellum. Its end now lies 0.98 mm from the CT's left SCA (round 2: 0.73, under `JOIN_MIN_MM` 0.8, so
  not joined), the junction step drew a segment into the CT artery's end, and that end lies 0.86 mm inside the left
  anterior quadrangular lobule as filled (as in round 2). **Fix** (`skullbase_v3_junctions.py`): a joining segment is not
  drawn where it would run more than `skullbase_v3_clearance.CEREBELLUM_IN_MM` into the hindbrain at rest; `gaps()`
  accepts such a gap, saying so. The left fitted SCA stays unjoined, 0.98 mm off, as in round 2. Then endonasal, chiasm,
  tumours again (the herniation not: its walls change only at z 0–4, where nothing it moves lies), compress and the noise
  restore again (39 of 207), finalize **1330/1330**; `skullbase_trigeminal.py`; `skullbase_ct_openings.py` and
  `skullbase_build.py ct finalize` 228/228; `vascular_build.py`, its compress (136 changed, 95 within 0.06 mm put back, 41
  real) and finalize (OK); `ventricles_build.py refresh` 215/215; `manifest.py`; `npm run build`; vitest (4 workers)
  628/629. Updated as measured in `tests/unit/skullbase.test.ts`: MC-10 (the routed XII a median 3.2 mm on the right and
  6.8 on the left from the fitted course; was 3.1 / 5.7) and AP-08 (v3's anterior spinal artery ran 5.85 / 9.03 mm past
  the medulla's end; was 5.5 / 8.7). **Failing:** `tests/unit/brain-herniation.test.ts` (the coordinator's file): the
  tonsils at rest 2.50 / 2.13 mm above the line (the test asks under 2), and the full-depth line asks each tip within 1 of
  `descentMm` (the right is 4.96 against 8). The stale `pf_midbrain.cleared.glb` (main's; the manifest ships the plain
  file) deleted from `public/assets`. Shipped files new (untracked): `pf_midbrain.glb`, `tb_accessory_nerve_xi__koos_3.glb`,
  `tb_medial_pontine_branches_of_basilar_artery__koos_4.glb`, `tb_superior_cerebellar_artery_fitted_course__koos_4.glb`,
  `tb_trigeminal_nerve_v__koos_4.glb`; deleted: `pf_midbrain.cleared.glb`, `tb_accessory_nerve_xi__koos_4.glb`,
  `tb_glossopharyngeal_nerve_ix__koos_4.glb`, `tb_posterior_inferior_cerebellar_artery_fitted_course__koos_4.glb`.
  Runs: brain 98–384 s 2.93 GB; pfossa 192 s 1.94; v3 146–148 s 6.14–6.16 (at the cap); skull 274 s 4.6; approaches 187 s
  6.0; endonasal 176–179 s 4.7; chiasm 26 s 0.5; tumours 72–73 s 5.3; herniation 3170 s 1.34 (the stopped run 5136 s);
  finalize 22–23 s 2.5; trigeminal 40 s 0.7; CT openings 30 s 2.8.
- **F: the acceptance checks** (`.claude/refit-work/checks/accept.py <tag> [build folder]`; round 2 → final):
  notch widest 35.5 → 35.5 mm at y −29, centre +0.07 → +0.07, length 46.5 / 49.9 (Adler's way); P3–P4 and the vein of
  Galen under the sheet 0 → 0 and in the cerebellum 0 → 0; the porus gap V under the sheet L 1.40 → 0.78, R 1.39 → 0.85
  (aim 0.5–1.5; the routed nerve moved with the hindbrain: the right root (17.1, −30.2, 2.4) → (16.6, −30.5, 3.9)); the
  midbrain's band section inside the notch (0 → 0 outside), its plan gap to the edge 1.43 → 3.23 mm, 3D 3.03 → 4.35, none
  through the sheet; the cortex below the edge in the notch L 57 → 0, R 0 → 0; the edge to the temporal lobe L 0.01 →
  1.08 mm (vertices), R 1.55 → 1.55; the temporal lobe to the pons L 2.03 → 3.43 (asked ≥ 4: **not met**), R 1.50 → 2.17;
  the CT's fluid in the cerebellopontine angles inside the model L 5.6 → 5.4 %, R 4.0 → 3.4 %; the gap from the hindbrain's
  top to the sheet in the front band (|x| 8–19, y −38 to −15, per 1 mm column) L median 1.44 → 1.29 mm (p10 1.05 → 0.84),
  R 1.52 → 1.41.
- **Not settled (for the owner):** (1) the left temporal lobe 3.43 mm from the pons, not 4; (2) the midbrain now narrower
  than the outline the edge was drawn round (`MIDBRAIN_OUTLINE`, from round 1's midbrain: section half-widths L 8.62, R
  15.78; this build's L 9.94, R 14.09): the notch keeps 3.2 mm off it seen from above, where the rule aims for 2; drawn
  round this midbrain the notch would be about 3 mm narrower; (3) the vermis's midline 2–3 mm under the CT's; (4) the
  tonsils at rest 2.1–2.5 mm above McRae's line (the floor fix lifted them: main 0.4–0.9), which the unit test asks under
  2; (5) the left fitted SCA left unjoined 0.98 mm from the CT's SCA, whose end lies in the cerebellum.
- **State at the end of round 2b (30 November, night):** nothing committed. The build folder, `src/data/generated`,
  `public/assets` and `dist/` hold round 2b's finished build (compressed, noise put back, finalized, built). Front-end text
  is the coordinator's; the card's "a depth chosen to show the shape (8 mm)" and "the depth the rule aims for being 8 mm"
  (`src/ui/skullbase-atlas.ts`) no longer say what the rule does for the right tonsil.
- **The owner's decisions on round 2b (30 November, late):** the left temporal lobe 3.43 mm from the pons accepted (do
  not chase 4 mm); the tonsils at rest 2.1–2.5 mm above McRae's line accepted; the per-side tonsil depths accepted (the
  front end's text and its test are the coordinator's); the vermis pit and the unjoined left SCA left as built; the three
  code changes made unasked in 2b (the brain's `edge_inside` rule, the herniation's hold of the surface that came over, the
  junctions' hindbrain rule) kept; and the notch to be redrawn round the rebuilt midbrain, since the tentorium is shared by
  every v3 view (round 2c).
- **Round 2c (30 November late to 1 December): the notch redrawn round the rebuilt midbrain.** 2b's build saved in
  `.claude/refit-work/snap/round2b/` first. `MIDBRAIN_OUTLINE` refrozen (`skullbase_v3_tentorium.py outline`, which now
  reads `pf_midbrain.glb`): from 2b's midbrain (section half-widths L 9.94, R 14.09; the notch 32.2 mm) the rebuilt
  midbrain came out L 9.54, R 15.79, 0.05 mm from the edge on the right with 2 vertices outside the notch; refrozen once
  more from that (the owner's limit: one more at most), the notch 35.6 mm, the midbrain L 9.53, R 16.00: the right 1.74 mm
  from the edge seen from above (aim `EDGE_GAP_MM` 2 ± 0.5), the left 4.83 (the notch is mirrored and centred, the
  midbrain about 6.5 mm wider on the right of the apex–dorsum line), 3D 3.0 mm, none outside. The fit is sensitive: nearly
  the same outline (R 15.78 in 2b, 15.79 now) gave a right half-width of 14.09 and 16.00. **The owner's decision (30
  November, late): "right sets the notch; left 4.8 mm from the mirror"**: settled, no further refreeze.
- **Fixes on the way in round 2c:**
  1. `vessel_end.py` `end_plane()` (the coordinator's change, **the owner's decision of 1 December: "fix the cut check
     (`PLANE_BAND_MM`)"**): only faces within `PLANE_BAND_MM` 2 of the plane being fitted count (round the median of the
     facing faces, refitted over 4 rounds). One face on the seam where the medulla's two halves meet, 7.97 mm off the cut's
     plane, had lifted its rms to 0.501 (limit 0.5); now 0.15 (2b 0.14; v1's medulla unchanged, rms 0.01).
  2. `skullbase_v3_herniation.py` (the checker's hold; the checks unchanged): where a copy's point comes newly inside another
     copy, the corners of the other copy's triangles whose crossing of that point's +x ray differs from rest (those that came
     over it) are held too (`ray_hits`, `came_over`). Without it 42 points stayed at fault through 40 hold rounds: a
     hemisphere point 0.01 mm off the left PICA's fitted course came inside the tube at t 0.8 as one of its long triangles,
     whose moving corner lay over 1 mm off, passed over it. (Holding the nearest triangle's corners, tried first, held the
     wrong triangle.)
  3. `skullbase_pfossa.py` `far_lateral()`: 8 passes of its bone and vessel push (3 before; **the owner's decision of 1
     December**, 4 tried and not enough). A right-hemisphere vertex (inferior semilunar lobule, at rest (49.12, −36.30,
     −14.85)) between two faces of the CT bone about 1 mm apart bounced between them: after 3 passes 0.119 mm in the bone,
     4 0.093, 5 0.075, 6 0.034 clear, 7 0.235, 8 0.565. With 8: none in bone or within 0.3 mm of it (the least 0.43 mm); three
     vertices of that lobule (0, 1, 2) were still pushed after pass 3 and end 0.90, 0.57, 0.43 mm off the bone; the shape's
     numbers as 2b (largest move 9.58 mm, 2b 9.49; the right tonsil's lowest point −40.7 → −32.7, 2b −40.6 → −32.6; the
     vertebral artery 8.1 → 12.1 mm off, 2b 8.2 → 12.1). The rest position had moved 2.76 mm outwards in the 2c fit.
- **The tonsils in round 2c (not retuned):** left design depth 8.00 (`DESCENT_MM`), tip 8.00, reach 8.19, descent 12.2;
  right **4.25** (`noClearPath`: it reaches 4.46 at most; 2b 5.00), tip 4.11, descent 10.0; press 0 / 0.44 mm; gap to the
  medulla below the line 0.39 / 0.44 mm; blocked at (7.93, −44.93, −40.36), 0.58 of 10.48 mm clear, cut by the right
  occipital bone, 0.63 mm off it and 11.59 off the medulla at rest. The herniation ran 5031 s (four outer rounds: the
  right tip stays 0.14 mm short of its depth, inside `TIP_TOL_MM`, outside the loop's 0.1).
- **Round 2c's chain:** tentorium → brain → pfossa (×3 for the refreezes) → … → herniation, then from the hindbrain step
  again after the far lateral fix; compress (212 shipped files, explicit list), the noise restore against HEAD (39 of 202
  changed files put back; 163 real), `skullbase_v3.py finalize` 1321/1321 (it deleted the stale shipped files), the
  trigeminal step, `skullbase_ct_openings.py` and `skullbase_build.py ct finalize` 228/228, `vascular_build.py`, its compress
  (136 changed, 96 within 0.06 mm put back, 40 real) and finalize (OK), `ventricles_build.py refresh` 215/215, `manifest.py`,
  `npm run build`, vitest: AP-08 updated as measured (v3's anterior spinal artery ran 5.76 / 8.86 mm past the
  medulla's end; 2b 5.85 / 9.03); `TONSILLAR_NOT_SHOWN` (src/skullbase/herniation-text.ts) now says "here the right,
  4.25 mm" (was 5 mm), as its test asks. Also changed against 2b: the inferior and superior anastomotic veins
  (Labbé, Trolard) no longer joined (their gaps now at or under `JOIN_MIN_MM`), the medial pontine branches shipped cleared.
- **Acceptance, 2b → 2c** (`.claude/refit-work/checks/accept.py`; `accept-final.json`, `accept-final2c.json`): notch widest
  35.5 → 35.6 mm at y −29, centre +0.07 → +0.07; P3–P4 and the vein of Galen under the sheet and in the cerebellum 0 → 0;
  the porus gap L 0.78 → 1.45, R 0.85 → 1.34 mm (aim 0.5–1.5); the midbrain outside the notch 0 → 0, its plan gap 3.23 →
  1.74 mm (3D 4.35 → 3.0); the cortex below the edge in the notch 0 / 0 → 0 / 0; the edge to the temporal lobe L 1.08 →
  1.06, R 1.55 → 1.30 mm; **the temporal lobe to the pons L 3.43 → 2.53, R 2.17 → 1.45 mm (worse; the owner had accepted
  3.43)**; the CT's fluid in the cerebellopontine angles inside the model L 5.4 → 5.3 %, R 3.4 → 4.2 %; the gap from the
  hindbrain's top to the sheet in the front band L median 1.29 → 1.21 (p10 0.84 → 0.98), **R 1.41 → 1.23 (p10 0.81 → 0.02)**.
- **The owner kept round 2c (1 December), these numbers accepted as they are:** the temporal lobe to the pons L 2.53, R
  1.45 mm; the right front band's p10 0.02 mm (the hindbrain close to the sheet, not across it).
- **State left (round 2c, 1 December):** nothing committed. The build folder, `src/data/generated`, `public/assets` and
  `dist/` hold round 2c's finished build. 2b is in `.claude/refit-work/snap/round2b/` (with `MIDBRAIN_OUTLINE` it would need
  2b's values back). Shipped files new against main (untracked): `pf_midbrain.glb`, `sb_vein_of_labbe.glb`,
  `sb_vein_of_trolard.glb`, `tb_accessory_nerve_xi__koos_3.glb`, `tb_medial_pontine_branches_of_basilar_artery.cleared.glb`,
  `tb_superior_cerebellar_artery_fitted_course__koos_4.glb`, `tb_trigeminal_nerve_v__koos_4.glb`; deleted:
  `pf_midbrain.cleared.glb`, `sb_vein_of_labbe.joined.glb`, `sb_vein_of_trolard.joined.glb`,
  `tb_accessory_nerve_xi__koos_4.glb`, `tb_glossopharyngeal_nerve_ix__koos_4.glb`,
  `tb_medial_pontine_branches_of_basilar_artery.glb`, `tb_posterior_inferior_cerebellar_artery_fitted_course__koos_4.glb`,
  `tb_vagus_nerve_x__koos_4.glb`.
- **Known residuals:** the superior petrosal sinus still runs under V at the porus; the right V's top is 0.16 mm under the
  raised crest (the porus is frozen from the shipped V); the SCA's fitted course still crosses the sheet on the cerebellum
  behind the ridge, as before; the midbrain grew 0.6 ml in the refit; the v3 and approach steps run within 0.1 GB of the
  cap; the tonsils as in D above.
  **MacBook baselines to retake** once finished: the skullv3 views showing the cerebrum or hindbrain (temporal,
  transsylvian, transsylvian-open, transsylvian-lifted, interhemispheric, interhemispheric-retracted, lso, telovelar,
  veins, nerves, arteries, floor), the trigeminal views (MVD, percutaneous on v3 and v1), the
  tonsillar herniation view (both cameras), and the vascular section's views of the posterior circulation, the veins and
  the AVMs.

## Tonsillar herniation on skull base v3 (module plans, Part A, addition 5, PR 1 of 3) (desktop, 2026-11-27)

Branch `feat/herniation`, from `main` after PR 59. Addition 5 of `.claude/module-plans-2026-11-24.md`, the herniation
shapes. **The card's text is for the owner to read before the PR is merged.** The owner's decisions (2026-11-26): three
PRs, one herniation each (tonsillar first, then uncal, then subfalcine); skull base v3 only for now; displaced copies of
what is pressed on; the slider labelled plainly as an illustration, not a simulation; for the uncal view v3's tentorium
drawn by rule, for the subfalcine view the falx's free edge raised by rule (later PRs).

- **The shape** (`pipeline/skullbase_v3_herniation.py`, after the tumours step; it writes copies drawn in this view
  only, so no brain or posterior fossa step reruns and no shipped original changes): both tonsils drawn down along the
  back of the medulla until their lowest points lie 8.1 (left) and 7.8 mm (right) below McRae's line at full (the
  design depth 8 mm, illustrative: no open series gives a depth for acute herniation), narrowed 25 % towards the midline
  and moved 3 mm towards the basion, the part below the line pressed further until it lies 0.45 and 0.43 mm from the
  medulla's back (never inside it); the hemispheres and vermis follow, less with distance (none 20 mm away); the
  posterior inferior cerebellar arteries' loops follow the cerebellum they lie on, held where they leave the vertebral
  arteries. McRae's line is a guide tube from the basion to the opisthion (two nodes split at this CT's midline, so the
  right-half setting keeps half of it). Each copy carries `herniationView`, `replaces`, `pushedFrom` and one morph
  target, `tonsillar`; the report is `src/data/generated/sbv3-herniation.json`.
- **The checks** (the step fails before writing if any fails; all on the moves as shipped, at t = 0.05 … 1, along each
  vertex's straight path): 141 neighbouring meshes are walls (0.3 mm to the drawn bone and the vertebral arteries,
  0.25 mm to everything else); no wall is entered beyond what the fitted parts already overlap at rest; copies that
  overlap at rest: no point of either comes newly inside the other (each way on its own: a summed count hid one PICA
  point inside the hemisphere, found by the recheck); no tissue triangle turns over and no two neighbouring points close
  at 1 mm per mm (largest 0.83); the right tonsil's press must stay under its search limit. Faulty points are held back in
  rounds. Run: `systemd-run --user --scope -q -p MemoryMax=6G -p MemorySwapMax=0 pipeline/.venv/bin/python -u -I -W
  ignore pipeline/skullbase_v3_herniation.py` (about 40 minutes, peak about 1.3 GB), then `node pipeline/compress.mjs
  skullbase-v3 <the six files>` and `skullbase_v3.py finalize` (1308/1308). The memory cap matters: two of today's
  attempts ran the desktop out of memory (16 worker processes; a 16 GB check harness) and took the session down; the
  step now streams its checks (at most 250,000 point–triangle pairs at a time, walls split into small triangles).
- **Rerun traps:** the copy filters in `skullbase_v3_clearance.py`, `skullbase_v3_roots.py`, `skullbase_v3_tumours.py`
  and `skullbase_v3.py` validate leave the copies out; `skullbase_v3_endonasal.py` `carry_sellar` carries
  `herniation_items.json`; a rerun of `skullbase_v3.py` deletes the build's `tb_*.glb`, so rerun this step after the
  tumours step whenever the chain runs.
- **Sources** (`src/skullbase/herniation-text.ts`): 16 claims, 14 new references (`HN_REFS`, appended to
  `APPROACH_REFS`; Bruneau 2008 reused). Research with one searcher and one adversarial verifier per herniation type;
  a drafter used only verified quotes; a reviewer re-read every claim in its full text (eleven corrected, chiefly
  Chiari I criteria that had read as herniation's, and lost denominators and hedges); all supporting quotes found by
  the quote script. Dunn 2002 (Cushing's reflex in about a third) is free in PMC but not openly licensed and was not
  read: given only as Olaru 2024 reports it.
- **Front end:** a "Herniation" row and the view `herniation_tonsillar` (`src/skullbase/herniation.ts`, groups.ts):
  the side view from the left with the left half cut away at x −3.5, and a "View from behind and below" camera; the
  slider "Tonsillar herniation (illustration, not a simulation)" (`to=` in the link); the card with a "Measured on this
  model" read-out and "How the shape is drawn" from the report's numbers. Copies are drawn only in their view: a
  `sel=` naming a copy elsewhere selects its original, and the guide nowhere. McRae's line is `sbMembrane` purple (the
  first grey was too close to the brainstem for protanopia). crossCheckSb checks the report.
- **Tests:** `tests/unit/brain-herniation.test.ts` (the report; the copies at rest equal their originals; tips, bone at
  25–100 %, PICA outside the tonsils, the view, the link, `sel=`; named so because `herniation.test.ts` is the spine's
  disc herniation), `skullbase.test.ts`, `mesh-checks.test.ts` (the herniation guides split at the CT's midline are
  exempt from the frame-midline rule), and a browser test in `audit-fixes.spec.ts`.
- **Left:** picture baselines for the view (MacBook); wall vertices may lie newly inside a copy by up to about 0.08 mm
  (the walls are held by crossing pairs and the copies' own points); file rounding turns over a few slivers. Next: the
  uncal shape, with v3's tentorium drawn by rule.

## Trigeminal neuralgia views in the skull base (module plans, Part A, addition 3) (desktop, 2026-11-26)

Branch `feat/trigeminal-neuralgia`, from `main` after PR 58. Addition 3 of `.claude/module-plans-2026-11-24.md`: a
microvascular decompression view and the percutaneous route. **The cards' text is for the owner to read before the PR
is merged.** The owner's decisions (2026-11-26):
- **The decompression view is on v3 only.** On v1 Z-Anatomy's trigeminal nerve enters the front of the pons (its three
  divisions leave the nerve inside it); every line through v1's retrosigmoid craniotomy meets the pons 3–7 mm before the
  root, so none of it shows. v1's Sources page says so.
- **The needle is Härtel's "trigeminal axis"** (as built then; on v3 replaced on 2026-12-01, "The percutaneous needle
  on Härtel's axis" above) (Slettebø 2025, reporting Härtel: from the middle of the trigeminal
  impression through the middle of the foramen ovale to the cheek): the straight line from Meckel's cave out through the
  right foramen ovale, 40 mm on below it. On v3 the line through the opening's centre meets the greater wing's lip 4–10 mm
  below the foramen (the bone drawn from this CT shows only about a third of the opening the CT itself shows), so the
  needle passes the foramen's medial part (as Slettebø reached the cave in 17 of 22 sides): of the 14 clear lines through
  the opening, the one with the most room round it. v1 has no ganglion or Meckel's cave: its needle ends on the nerve's
  run down to the foramen, 12 mm beyond the foramen's centre (as far as v3's cave lies from its foramen); v1's right
  foramen ovale is its left one mirrored (the model is mirror-symmetric there).
- **The decompression's camera is inside the posterior fossa**, along the petrous ridge, aimed at the root entry zone.

What was built:
- **Data** (`pipeline/skullbase_trigeminal.py`, with `pipeline/glb_dump.mjs` to read the shipped meshopt files): writes
  `src/data/generated/sbv3-trigeminal.json` and `sb-trigeminal.json` and nothing else (it reads the v3 tentorium's cache,
  which it may refresh under `pipeline/data/build/`). Run: `pipeline/.venv/bin/python -u -I -W ignore
  pipeline/skullbase_trigeminal.py` (about 45 s); two runs give byte-identical files. v3: the root entry zone (the centre
  of the drawn nerve's end at the pons, both sides, as landmarks), the root's cisternal length to the point nearest the
  superior petrosal sinus (9.0 mm), the arteries' distance from the root (the fitted superior cerebellar artery 2.67 mm,
  above it at its entry; TopBrain's labelled first part 6.53 mm; the AICA 15.5 mm), the facial and vestibulocochlear
  nerves' exits (13.4 and 15.2 mm below), the camera (32.8 mm from the root, clear of every mesh with the retrosigmoid
  shape on; it sees 76 % of the root's first 10 mm, 89 % of its first 5 mm; the camera's line meets the tentorium, which
  v3 does not draw, 3 mm further out), and the craniotomy's centre 30.6 mm below the root. Both models: the needle's
  three points, its angles, the bone it crosses (0), the room round it (v3 0.25 mm, v1 0.7 mm: the drawn shaft is no
  thicker, so 0.25 mm on v3), the drawn structures within 6 mm, a lateral-aim check (seen from the side, the line passes
  22.1 mm (v3) and 16.9 mm (v1) in front of the bony ear canal at the articular eminence's height; the eminence lies 16.5
  and 18.5 mm in front of it: Härtel aimed at the articular tubercle), the camera along it and an overview, and the
  foramen's size (v3 4.28 × 2.40 mm in the bone field, 6.92 × 4.35 mm across the CT at half maximum; v1 6.2 × 5.0 mm).
- **Sources** (`src/skullbase/trigeminal-text.ts`, generated by the scratchpad's `research-a3/cards/gen_ts.py` from
  `claims_src.py` + `claims_fix.py`): 41 claims (21 on the decompression card, 20 on the percutaneous one) citing 36
  papers, 32 new (`TN_REFS`, appended to `APPROACH_REFS`; Basamh 2020 and Watanabe 2013 reused; Triantafyllou 2025 and
  Chaware 2023 repeated from the foramen and temporal-bone lists, Triantafyllou's label "2025b" there). A research
  workflow found them (one searcher and one adversarial verifier per topic), a drafter used only verified quotes, a
  second reviewer re-read every claim in its full text (ten claims and four "not shown" texts corrected), and the quote
  script finds all 189 supporting quotes. Zdilla 2016a/b (author manuscripts without a licence) and Qiu 2026's angles
  (median or mean, unclear) were left out.
- **Front end:** `src/skullbase/trigeminal.ts` (the JSON's schema; per model through the page's data chunk; its points
  join `LANDMARKS` but are labelled only in the two views, `OWN_LMS` in groups.ts); `src/skullbase/model.ts` (`SB_MODEL`
  out of index.ts); approaches.ts (`geom`, `key`, `models`; the `mvd` entry on the retrosigmoid craniotomy); groups.ts
  (`percutaneousGroup`, the `aim` camera, `key` listed first as "In focus"; crossChecks for an `aim` camera without a
  place and for a needle read-out naming what the view does not draw); a new camera preset `aim` (the plan's own place);
  `src/ui/skullbase-needle.ts` (a shaft, a see-through copy over the bone, a ring at the foramen; hidden by `hid=tn_needle`
  and when the right side is not shown); the cards with "Measured on this model" read-outs, "Look along the needle" and
  "Back to the overview"; the text version's "Drawn by rule"; overlay lines recoloured on a theme change (which also
  mended the ventricles' white catheter line). The needle is the slate `sbMedialWall` (the instruments' `electrode` grey
  is too close to the cavernous sinus walls' in dark mode); v1's view leaves the sinus walls out (their grey against the
  sinus's purple fails for colour-blind readers). v1's Sources sentence on its placed points now says they are the ear's,
  drawn by rule on Z-Anatomy (it called them points put on "this CT's bone").
- **Tests:** `tests/unit/trigeminal.test.ts` (the files; the root entry zone on the nerve and the pons; the needle through
  no bone mesh, through the foramen, to its tip; the cameras; the link; v1 without the decompression; the added points in
  their views only), `tests/unit/skullbase.test.ts`, `tests/unit/textview.test.ts`, and browser tests in
  `tests/e2e/audit-fixes.spec.ts` (the decompression's camera, shape, card and read-out; the percutaneous view on both
  models: the needle, "Look along the needle", the legend's eye, `hid=tn_needle`, the text version; v1's view list).
- **Left:** picture baselines for the two new views (MacBook); the petrosal vein is drawn by neither model (the cards say
  so); a decompression view on v1 would need its nerve and pons reworked.

## Surgical regions in the cortex section (module plans, Part A, addition 2) (desktop, 2026-11-25)

Branch `feat/glioma-regions`, from `main` after PR 57. Addition 2 of `.claude/module-plans-2026-11-24.md`: for a
region where gliomas are operated on, the cortex to spare and the tracts under it, drawn together. The owner chose all
five regions. **The cards' text is for the owner to read before the PR is merged.**

- **Data** (`src/cortex/regions.ts`): the supplementary motor area, the insula, the dominant frontal operculum, the
  dominant temporal lobe and the parietal lobe, all drawn on the left. Each has its view and camera, the areas drawn
  (Destrieux labels, or the Function selector's areas where the sources name one: HMAT's SMA, pre-SMA, M1, S1 and ventral
  premotor cortex, and Broca's area), the white-matter section's tracts with the reason for each, and four parts:
  "Mapped there", "After resection", "Transient or lasting", "How firm the evidence is". 116 sentences, each citing
  its sources.
- **Sources:** 51 new papers (`REG_REFS`), plus three the syndrome cards already cite (Potgieser 2014, La Corte 2021, Levy 2025). A research workflow found them
  (one searcher and one independent verifier per region), a second wrote the cards (one drafter and one checker per
  region, re-reading the full texts), and the quote script found all 692 supporting quotes. Some are free in PMC
  without an open licence (author manuscripts); Al-Adli 2024 is a conference abstract, and the card says so.
- **Drawing:** the region's areas at half opacity, front faces only, drawn after the tracts so that they veil them; the
  rest of the cortex as a ghost; the tracts as the white-matter section draws them (`ScenePlan.surfaceOpacity`, one
  new branch in `Viewer.restyle`). The tracts are that section's files, by reference: the cortex page now loads the
  shared `wm-manifest` chunk (about 6 KB gzipped), as the brainstem page does. The insula opens in the insular view
  (opercula cut away). The inflated surface is off while a region is shown (the tracts do not follow it).
- **Front end:** a "Surgical region" chip group under "Syndrome"; a region's card (one paragraph a finding); a tract
  picked in the view or the card opens a small card linking to its card in the white-matter section; the legend lists
  the areas and the tracts as lines, each with an eye. The link holds it (`r=…`; a region wins over a syndrome, a
  function group and a lobe, and opens its view and side). The Sources page lists the papers.
- **Not drawn, the owner's decision (2026-11-26):** the Berger–Sanai zone lines on the insula and the temporal
  resection limits as planes; both are in the cards' text.
- **Colours (the owner: "fix the colours to be more clear", 2026-11-26):** a region's gyri and sulci are drawn in one
  region colour, `ctxRegion` (light `#7C80AC`, dark `#AEB1B4`), instead of their lobe's, chosen by a search over the
  palette check's own measure to stand at least ΔE00 11.2 from every tract a region draws and from S1, in light and
  dark and for the three colour-vision deficiencies (the insula's yellow was too close to the IFOF's lines in dark
  mode). Its functional areas keep their own colours (`ScenePlan.tokens` carries the override). S1 is drawn again in
  the parietal region; its dark colour moved from `#B5785F` to `#AE7B63` (ΔE00 2.4, unchanged against every other
  functional area) to clear the arcuate fasciculus for tritanopia. Two tract pairs the palette check already accepts
  for the tracts section are close for red–green colour vision when a region draws them together, so one of each is
  drawn dashed: the optic radiation in the parietal region (against SLF II), the corticospinal tract in the insula
  (against the arcuate fasciculus). `check:palette` passes with no new pair.
- **Tests:** `tests/unit/regions.test.ts` (the five; areas, tracts, reasons and sources; the references; the plan:
  areas primary, the rest ghost, never opaque muted, the tracts, the catalogue; the link); `tests/e2e/smoke.spec.ts`
  "cortex: a surgical region draws…" (every region's tracts drawn as streamlines on the side shown, the card's parts,
  the chips, the inflated surface off, a tract's card, the link, a syndrome ending it).

## Syndromes in the cortex section (module plans, Part A, addition 1) (desktop, 2026-11-25)

Branch `feat/cognitive-map`, from `main` after PR 56. Addition 1 of `.claude/module-plans-2026-11-24.md` (not in git):
syndromes as a way into the cortex. The owner chose the first set on 2026-11-25: the aphasias and alexia, attention and
praxis, vision; **no dementia group**. **The cards' text is for the owner to read before the PR is merged.**

- **Data** (`src/cortex/syndromes.ts`): 12 syndromes in three groups. Aphasias and alexia: Broca's, Wernicke's,
  conduction, transcortical motor, transcortical sensory, alexia without agraphia. Attention and praxis: hemispatial
  neglect, Gerstmann, Bálint, limb apraxia (ideomotor). Vision: prosopagnosia, homonymous field defects (occipital).
  Each has a side, a camera, the Destrieux labels drawn (each with a reason), the white-matter tracts its sources name
  (linked to the tracts section by id), and sentences under "What it is", "Where" and "How firm the tie is", every
  one citing its sources.
- **Sources:** 23 papers (`SYN_REFS`), all open full text on Europe PMC or PMC. Three subagents found and read them and
  returned every sentence with a verbatim supporting quote; each quote was then checked against the paper's full
  text by a script (all found). Horton 2021 (macular sparing's mechanism) was dropped: PMC showed a browser check and
  Europe PMC has no full text, so its quotes could not be checked; the macular sparing sentences rest on Goodwin 2014.
  Where the sources name the superior longitudinal fasciculus as one, all three of the tracts section's parts are
  linked.
- **Labels are approximations**, and the card says so: the nearest Destrieux labels to the regions the sources name.
  Transcortical sensory aphasia draws the middle temporal and angular gyri from Binder's semantic network.
- **The owner's review of PR 57 (2026-11-25)**, done on the same branch:
  - Broca's aphasia draws only Broca's area (the opercular and triangular parts); the sentence on the wider damage of
    chronic Broca's aphasia moved to "How firm the tie is". Tract links now have their own "Tracts named" line.
  - "The premotor areas are the SMA and pre-SMA, draw those": a syndrome can now draw HMAT's areas (`fns`, Mayka
    2006, the Function selector's meshes) as well as Destrieux labels, in their own colours, listed in the card and the
    legend. Limb apraxia draws the SMA and pre-SMA instead of the inferior precentral sulcus and opens from above;
    transcortical motor aphasia draws them instead of the superior frontal gyrus, opens on the medial surface and links
    the frontal aslant tract. The lesion evidence is for the SMA (Watson 1986 as reported by Chang 2015 and Kübel 2018);
    for the pre-SMA in apraxia there is only imaging in healthy people (Króliczak 2009), and the card says so. For
    transcortical motor aphasia Levy 2025 ties the self-generated speech deficit to the pre-SMA.
  - Prosopagnosia, "posterior areas can affect it too": now draws the inferior occipital gyrus (occipital face area),
    the fusiform gyrus, the lingual gyrus and the temporal pole, links the ILF and IFOF, and cites a clinical series
    (Josephs 2024), Gainotti 2011, three right posterior cases (Barton 2009), the patient PS (Prieto 2011, Rossion
    2011), stimulation (Jonas 2014), lesion network mapping (Cohen 2019) and a stroke series (Robotham 2023).
  - 15 papers added (38 in all), found by a research workflow with an independent verifier per topic; every new quote
    was checked again by the quote script (58 of 58 found). Not used, no open text: Watson 1986, Meadows 1974,
    Damasio 1982, Rossion 2003, Jonas 2012 and 2015, Pinson 2022.
- **Front end:** a "Syndrome" chip group under "Function", one row per group. Choosing one draws its labels in colour
  (whatever the colour mode) and the rest grey, on its side, from its camera, with no function, lobe or selection;
  the field defects open on the medial surface of the left hemisphere ("either hemisphere"). Its card comes into view
  (`revealCard` now takes the card's selector). A label in "Drawn here" opens the label's card with the syndrome
  kept; the card's × or a view or lobe or function ends it. The link holds it (`syn=…`; a syndrome wins over
  `f=`). The Sources page lists the papers.
- **Tests:** `tests/unit/syndromes.test.ts` (the groups; labels, sources and their labels; tract ids and names; the
  plan; the link); `tests/e2e/smoke.spec.ts` "cortex: a syndrome draws its areas…".

## A teaching tour: the pterional approach in six steps (desktop, 2026-11-25)

Branch `feat/tour`, on top of `feat/text-version`. Item 10 of `.claude/opus-plan-2026-11-24.md`; the audit's roadmap,
section 3. The owner read the tour's text and approved it as it is (2026-11-25).

- **A tour is data** (`src/skullbase/tours.ts`): a title, the approach card it draws on, and steps, each a link to one
  of the site's own views (`g=transsylvian&op=…&lf=…&sr=…&sel=…`) with a sentence and its sources. Every sentence is
  one already on the pterional card, word for word, with the same sources (`tests/unit/tours.test.ts` fails
  otherwise); no new statement, no scoring, nothing recorded.
- **The tour**, "The pterional approach in six steps": the craniotomy (the bone removed; Yilmaz 2025's four
  burr holes), the sphenoid wing (drilled; Yaşargil's 1975 modification), the Sylvian fissure (opened, the insula;
  where its dissection begins), a natural plane (the M2 segment; Ngando 2013), lifting the frontal lobe (the optic
  nerve; what retraction exposes), the veins (the superficial middle cerebral vein; which veins are kept).
- **The player:** "Take the tour" on the pterional card; a card at the top of the panel with the step ("Step 3 of 6:
  The Sylvian fissure"), its sentence and sources, Previous, Next (Finish at the end) and "Leave the tour"; Escape
  leaves (the view stays). The focus stays on the button pressed; the panel goes back to its top at each step, not
  to the step's selected card. The link holds the tour and step (`tour=pterional&ts=3`); a tour the model does not
  have, or a step past its end, is set right in `sanitize`. Only the default model (v3) has it.
- **Tests:** `tests/unit/tours.test.ts` (sentences and sources from the card, the views the approach's own, the
  selections in the model, the link); `tests/e2e/audit-fixes.spec.ts` "a teaching tour…" (started, played through,
  held in the link over a reload, left with Escape).

## A text version of the 3D view (UI-20) (desktop, 2026-11-25)

Branch `feat/text-version`, on top of `feat/legend-place`. Item 9 of `.claude/opus-plan-2026-11-24.md`; the audit's
UI-20 and its roadmap, section 3.

- **What:** a dialog, "Text version: <the view>", listing what the 3D view draws now, by the part each structure plays
  (highlighted, alternatives, tracts, cortical areas, marked points, shown for context), each with the first sentence
  of its definition where the section has one: DBS (the structure's description), tracts (its summary), cortex (the
  label's definition), skull base and brainstem (the definition on the card, by name). Ventricles, vascular and spine
  have no per-structure definition: names only. A landmark on each side under one name is one line with a count.
- **Built from the view itself** (`src/ui/textview.ts`: `textGroups` over the plan, the catalogue and the viewer's
  `shownIds()`), so it lists what is drawn, the reader's hidden structures left out; what is drawn without a part in
  the plan (the tracts' whole-cortex shell) goes under "shown for context". No "what touches what": the site has no
  data for it.
- **Reached by:** a third skip link at the top of every atlas page, "Text version of this view" (shown on focus), and
  a button in the Help dialog. The canvas's label now ends "All are listed in the text version of this view (a link at
  the top of the page) and in the panel." Sections pass their definitions as `define` in their `SectionConfig`.
- **Tests:** `tests/unit/textview.test.ts` (grouping, what is drawn only, the merged names, first sentences);
  `tests/e2e/audit-fixes.spec.ts` "the text version of the view…" (reached by Tab, its heading focused, and it names
  exactly what the viewer draws in the tracts, skull base and DBS sections).

## The legend on the view or beside it (UI-14) (desktop, 2026-11-25)

Branch `feat/legend-place`, on top of `fix/text-answers`. Item 7 of `.claude/opus-plan-2026-11-24.md`; the owner chose
on 25 November: on the view by default, beside it as a choice for wide screens, and a way to minimise it.

- **One legend box for every section** (`src/ui/legendbox.ts`, replacing eight copies), two places:
  - **On the view (default):** at the stage's lower left as before. Its title says "Minimise" while open and folds
    it; the choice is remembered on a desktop. While it is open on a desktop the picture's centre moves right by half
    the legend's width (`Viewer.setViewShift`: a view offset on the camera, so the camera, its target and the link are
    unchanged, and picking and labels follow; none while an endoscope view is shown).
  - **Beside the view:** View options → Legend → "Beside the view": a column of the page's grid left of the stage
    (250 px; narrow when minimised), on a screen 1200 px wide or more. Narrower windows and phones keep it on the view.
- **The skull base's nerves and arteries** fold under their group row ("Show the 12 nerves one by one"), so its legend
  starts with 6 rows, not 18. The unfolded groups are not part of the link.
- **Preferences** (`src/viewer/viewprefs.ts`, localStorage `atlas-view-prefs`): `legend` (`float` | `dock`) and
  `legendShut`, beside `fadeOthers`; unknown values fall back to the defaults (`parsePrefs`).
- **Measured** (the plan's done-when): at 1440 × 900 the open legend covers under 1 % of the model in nine sections'
  opening views and 8 % in the DBS section's (whose faint whole brain fills the stage; counted as model: what differs
  clearly from the background). Centred, as before, the DBS view was 12 % and the others up to 4 %.
- **Tests:** `tests/unit/viewprefs.test.ts`; `tests/e2e/audit-fixes.spec.ts` "legend on the view…", "legend beside
  the view…", "phone: the legend starts closed…", "the open legend covers under a tenth of the model…".
- **Labels drawn at the width the layout keeps free** (`layoutLabels` in `src/ui/stage.ts`): the layout guessed a
  label's width from its characters (7.2 px each) but drew it up to 20 px wider, so a long name could reach into its
  neighbour; with the picture moved, two did in the right ear's view with all names on. Each label is now measured in
  its own font and weight, and drawn no wider than the space kept for it (a name over 220 px ends in an ellipsis).
- **Pictures:** every desktop view's picture moves (the shift), so the macOS baselines need retaking with the rest.

## The four text questions answered (B-016, B-020) (desktop, 2026-11-25)

Branch `fix/text-answers`, on top of `chore/deps-vite-7`. The evidence and the options were in
`.claude/text-questions-2026-11.md` (main checkout, not in git); the owner chose on 25 November:

- **Lunate sulcus** (cortex): "The lunate sulcus marks the transition between V1 and V2." cut (true of apes; in
  humans inconstant and no functional border: Allen 2006, Destrieux 2010, Hinds 2008).
- **Supramarginal gyrus** (cortex): "lesions in it may cause receptive aphasia" now "lesions in it are associated
  with conduction aphasia rather than with impaired comprehension" (Buchsbaum 2011; Mirman 2015).
- **Inferior temporal gyrus** (cortex): the sentence on the "central temporal sulcus" cut (no such sulcus in
  Destrieux 2010; the gyrus runs nearly the whole lobe, Kiernan 2012).
- **Inferior cerebellar peduncle** (tracts): "restiform body" kept as another name; the card's course now begins
  "Its larger, lateral part is the restiform body; a smaller juxtarestiform body beside it carries the fibres between
  the cerebellum and the vestibular nuclei" (Baud 2018, Keser 2015, Paracuellos-Ayala 2025; the first and last added
  to the tracts' references).
- **How:** the cortex corrections are entries in `ZTEXT_EDITS` (`pipeline/cortex_labels.py`), each with its reason
  and sources, which the card lists. They were applied to `src/data/generated/ctx-labels.json` with the build's own
  `_edited`, not by rebuilding the cortex (that needs the raw surfaces and rewrites the meshes); the build's
  `validate()` passes (1040 checks), and a rebuild gives the same texts.

## Dependencies brought up to date, one at a time (desktop, 2026-11-24)

Branches `chore/deps-patch` → `chore/deps-typescript-6` → `chore/deps-meshoptimizer` → `chore/deps-vite-7`, each on
the one before, on top of `feat/landmark-readout`. **Local only: not pushed.** Item 8 of
`.claude/opus-plan-2026-11-24.md`; the audit's P2S-19.

- **Patch and minor updates** (`chore/deps-patch`): eslint 10.15, typescript-eslint 8.74, vitest 5.1.1. The built
  site byte for byte the same.
- **TypeScript 6.0** (`chore/deps-typescript-6`): 6.0.3, no code changes needed; the built site the same.
- **meshoptimizer 0.21 → 1.3** (`chore/deps-meshoptimizer`): used only by the pipeline's compressor
  (`pipeline/compress.mjs`, `recompress.mjs`) and the unit tests' decoder; the site decodes with three's own. Five
  shipped meshes were compressed again with 1.3 (frontal lobe, the pterional frontal bone, a Knosp grade, v3's chiasm
  and stalk): the same sizes, other bytes, and once decoded every vertex attribute is identical and the triangles are
  the same set. The shipped files were not recompressed. The unit tests decode every shipped GLB with 1.3's decoder.
- **Vite 6 → 7** (`chore/deps-vite-7`): 7.3.8, with esbuild 0.28. The bundles differ only by the newer minifier
  (a `switch` written as a conditional; constructor parameter properties also declared as class fields, as
  TypeScript does for ES2022, with the constructor's assignments in the same order). **Vite 7 drops licence
  comments by default**, three.js's MIT notice among them: `esbuild: { legalComments: 'inline' }` in
  `vite.config.ts` keeps them as Vite 6 did. The build target was already set (`es2022`), so Vite 7's new default
  target does not apply. The full browser suite passed on this build (CI=1).
  - npm on this machine blocks esbuild 0.28's install script (`npm install-scripts ls`); the build works without
    it (the binary comes in `@esbuild/linux-x64`), and CI's npm on Node 22 runs it as before.
- **Not updated, and why:**
  - `@types/node` stays 22: CI runs Node 22.
  - TypeScript 7 (the native compiler): typescript-eslint 8.74 accepts TypeScript below 6.1 only.
  - Vite 8: it bundles with Rolldown in place of Rollup and esbuild; a larger change, for its own branch.
  - three 0.169 → 0.187 (and its types): many releases of renderer and loader changes; every picture baseline
    would need retaking. Its own piece of work, already listed as not for this plan.
  - Playwright stays 1.65.0 (`~1.65.0`): the picture baselines and this machine's Chromium setup are tied to it.

## Positions measured from a chosen landmark (desktop, 2026-11-24)

Branch `feat/landmark-readout`, on top of `feat/reference-checks`. **Local only: not pushed.** Item 6 of
`.claude/opus-plan-2026-11-24.md`; the audit's roadmap, section 3 ("coordinate readout in the skull base and spine").

- **What:** the read-out under the pointer gives the position from a landmark the reader picks: "From Foramen ovale
  (right): 15.2 mm left · 20.0 mm in front · 29.8 mm above · 39.0 mm in a straight line" (the patient's directions;
  the frames are right-anterior-superior in mm). Without a choice it is as before (millimetres from the hypophysial
  fossa).
- **Where to pick:** the skull base (all three models): a landmark's card ("Measure positions from here"; pressed,
  "Positions are measured from here (from the fossa again)") and a list in the Layers tab. The ventricles: the list
  in the Layers tab (their landmarks have no card).
- **The link:** `fr=<landmark id>`; a value that names no landmark is dropped (`sanitize` in `skullbase-main.ts` and
  `ventricles-main.ts`).
- **The spine is not done:** it has no landmarks to measure from. The DBS, cortex and brainstem sections use MNI
  coordinates and were not asked for.
- **Code:** `src/ui/relative.ts` (`landmarkLabel`, `offsetWords`), `from` in `SkullState` and `VeState`, the
  skull base panel redrawn when the choice changes.
- **Tests:** `tests/unit/relative.test.ts` (the wording, the side, the link on both sections);
  `tests/e2e/audit-fixes.spec.ts` "the position read-out measured from a chosen landmark".

## Reference checks: a unit test and a hand-run script (desktop, 2026-11-24)

Branch `feat/reference-checks`, on top of `feat/panel-jump-row`. **Local only: not pushed.** Item 3 of
`.claude/opus-plan-2026-11-24.md` in the main checkout; the first slice of the audit's roadmap, section 4.

- **One list of all references** (`src/data/all-references.ts`, not used by the site): the twelve lists the sections
  keep (the DBS list with its epilepsy and additions lists, brainstem, tracts, ventricles, vascular, the skull base's
  foramina, temporal bone and approaches, spine, cortex), 565 references in one form, with `doiOf` and `yearOf`.
- **Unit test** (`tests/unit/references.test.ts`, no network, in CI): each id, DOI and PMID once in its list; a
  journal article has a DOI or a PMID, and the 26 references without either are named with why (FDA records, a trial
  registry, society and guideline pages, the ISNCSCI worksheet, the AO Surgery Reference); a year in every citation,
  and the short label's year is the citation's; the DOI in the address is the one in the citation; a paper cited in
  several lists has the same year and PMID in each. Whether each cited reference resolves, and whether each is used,
  was already tested section by section.
- **Found: Luzzi 2022 was in the skull base's approach list twice**, the two entries differing only in the DOI's case
  (one lookup by id kept the second). The second is removed.
- **Script** (`scripts/check-references.ts`, `npm run check:references -- <out.md>`, by hand): every reference
  compared with its record in Europe PMC (by PMID, else DOI) or Crossref (DOI): first author, year, title, DOI, PMID,
  PMCID. It writes a table of differences and of what was not found. It sends only the identifiers, under a generic
  client name (`OpenNeuroAtlas-reference-check/1.0`).
  - **Europe PMC was slow on 24 November** (8 to 50 s for some answers, others 0.4 s): the first run stopped after
    150 lookups with nothing written. So each request has 60 s, an error is printed, and each record found is kept in
    `scripts/.cache/references.json` (in `.gitignore`): a run that stops continues where it stopped.
  - **The first full run (24 November, 477 papers):** one real error, mended: **Jian 2024**'s title lacked
    "technique nuances," ("…micro-anatomical study, technique nuances, and clinical application"). Two differences
    are the records' own and the site's citations are right: Symss 2014's record has a typo ("ventriclen"), and
    De Benedictis 2012's record adds J Neurosurg's tag "laboratory investigation" to the title. Four records give a
    year one before the citation's, the online date of a paper whose print issue came the next year (Perrini 2013,
    Palesi 2015, Toescu 2021, Chen 2025); the citations give the issue's year, as they should, and the script now
    lists these apart. Nothing not found.
  - **The script's own slips, fixed after that run:** `yearOf` took the first year in a citation, so "Spine (Phila
    Pa 1976)" gave five spine papers 1976 and Rupp's "Revised 2019" its year (it now takes the year after the
    journal's name); "da Silva" was cut to "da" (surnames are now read up to the initials); `&amp;` in a record's
    title; Morel 1997's old Wiley DOI has angle brackets, at which `doiOf` stopped; Crossref's year is now the print
    issue's where it has one.

## A row of jumps in the long panels (UI-22) (desktop, 2026-11-24)

Branch `feat/panel-jump-row`, on top of `feat/phone-disclaimer`. **Local only: not pushed.** Item 2 of
`.claude/opus-plan-2026-11-24.md` in the main checkout.

- **What:** at the top of the skull base's and the ventricles' anatomy panel, a row "Jump to" with a button for each
  part the panel holds at the moment:
  - skull base: Views, Opening (the sliders, in a surgical or tumour view), Endoscope (the endonasal view), Shown in
    this view (the first list), Selected (a structure's card), About this view (the view's card), Model;
  - ventricles: Views, Catheter or Endoscope, Ventricles (the list), Selected, About this view, Shape.
  Parts a view does not have are left out; a panel with fewer than two parts gets no row.
- **How a jump works:** the part is scrolled to the top of its pane (or into view, at the panel's end) and takes the
  focus (`tabindex="-1"`), so a keyboard or screen-reader user lands there too. On a phone the sheet is opened first
  (its handle is pressed): half-open, the panel's end lay below the screen. The row is a `<nav aria-label="In this
  panel">` and comes before the panel's first control. `jumpRow` in `src/ui/widgets.ts`.
- **Why:** the skull base panel opens with 553 words and 145 tab stops, the ventricles' with 877 words; the order of
  the panels was fixed earlier, but there was no outline. The other sections' panels are short and get no row.
- **Not changed:** the panels' order and wording.
- **Tests:** `tests/e2e/audit-fixes.spec.ts` "long panels: a row of jumps…" (every jump in the pterional view and the
  ventricles' overview: the focus lands on the part, its top in sight; the row first; no row on the DBS page) and
  "phone: the long panel's jumps work in the sheet" (the sheet opens; the panel's last part comes into sight).
- **MacBook baselines:** none change (the picture tests take the 3D stage only, and the one full-page picture is of
  the DBS page on a phone, which has no row).

## The notice folded on a phone (UI-27) (desktop, 2026-11-24)

Branch `feat/phone-disclaimer`, on top of `fix/v1-bone-raster`. **Local only: not pushed.** Item 1 of
`.claude/opus-plan-2026-11-24.md` in the main checkout (the plan for Opus 5.5 sessions).

- **What:** on a phone (under 600 px) every section's notice is "Teaching tool." and the notice's own last sentence,
  with a **More** button that shows the full text and a **Less** button that folds it again. On a desktop or tablet
  nothing changes. The text is not reworded: the short line is the section's own last sentence ("Not for surgical
  planning."; the spine's "Illustrative, not for surgical planning."; the vascular section's "For teaching, not for
  diagnosis or planning.").
- **Why:** the notice took two to four lines of an 844 px phone screen from the 3D stage. On the skull base the
  stage gains 51 px (379 px folded, 328 px with the notice open, measured at 375 × 812).
- **How:** `disclaimerNote` in `src/ui/shell.ts` writes both lines; the styles (`.disc-short`, `.disc-full`,
  `.disc-toggle` in `src/styles.css`) show one of them, so a screen reader reads one. Each button has
  `aria-expanded` and `aria-controls`; focus moves to the button that appears. The stage's height already follows the
  notice's (`--disc-h`). `lastSentence` splits at a full stop followed by a space, so "0.5 mm" is not an end.
- **Tests:** `tests/unit/disclaimer.test.ts` (each section's last sentence, word for word); `tests/e2e/audit-fixes.spec.ts`
  "phone: the notice folded…" (skull base, spine, vascular, home: the short line, More, the full text, the stage
  taller when folded, Less, focus) and "the notice in full on a desktop".
- **A slip, mended before the commit:** writing the unit test I first overwrote `tests/unit/notice.test.ts` (the
  licence records' test); it was restored from git and the new test given a file of its own.
- **MacBook baselines:** none change (desktop pictures; the phone tests compare no pictures).

## v1's bone field on its meshes (MC-13) (desktop, 2026-11-24)

Branch `fix/v1-bone-raster`, on top of `fix/v1-brain-reproducible`. **Local only: not pushed.** The owner's word of
24 November: go ahead by this rule.

- **What was wrong:** v1's bone field (the 0.5 mm raster the craniotomies cut, the brain's cavity is taken from and
  the endonasal view draws) took, for the four bones whose meshes are not closed, their inside by parity and all the
  voxels within 0.5 mm of their surface. So the frontal, occipital, sphenoid and ethmoid bones were 0.7 mm fatter in
  the field than their meshes (measured: median 0.71 to 0.77 mm). A cut copy of one of them grew on entering an
  approach view, and the endonasal view's sphenoid walls were thicker than the mesh the other views show.
- **The rule now** (`nearly_closed` in `pipeline/skullbase_v1_skull.py`):
  - The inside by parity, as before.
  - The surface's band only where the bone is thin: not within 1.5 mm of what is left of the inside when 0.5 mm is
    taken off it all round (`THICK_MM`).
  - Then, wherever a point of the mesh has no bone of the softened field within 0.5 mm along its normal (`BARE_MM`:
    the seam between thick and thin), the band is put back at it. 48 to 306 points a bone, of 150 000 to 630 000;
    none left after one round.
- **Result, the field's surface against the mesh** (median; 95th percentile):

  | Bone | Before | Now |
  |---|---|---|
  | Frontal | +0.71; +0.84 mm | 0.00; +0.10 mm |
  | Occipital | +0.71; +0.86 mm | 0.00; +0.11 mm |
  | Sphenoid | +0.72; +0.93 mm | +0.01; +0.21 mm |
  | Ethmoid | +0.77; +1.12 mm | +0.04; +0.79 mm (its thin cell walls keep the band) |

  The bones' volumes in the field: frontal 115.9 → 88.0 ml, occipital 102.5 → 78.6, sphenoid 58.0 → 45.0, ethmoid
  17.6 → 11.7. Sutures bridged: 7.1 → 10.6 ml.
- **The audit's own measure** (a cut bone's vertices more than 0.5 mm outside the whole bone): pterional frontal
  27.5 → 2.7 %, pterional sphenoid 28.0 → 2.5 %, supraorbital frontal 34.2 → 2.1 %, suboccipital occipital
  41.1 → 0.0 %, far lateral occipital 51.4 → 1.3 %.
- **v1 run again from the skull step on** (`chain.sh` in the scratchpad's `v1bone/`): skull, ear, the nine
  craniotomies (8 minutes), brain, posterior fossa, cavernous sinus, endonasal fields, vessels, ends, tumours, the
  in-bone measure; 131 shipped files changed; `skullbase_build.py finalize` 676/676.
  - **Craniotomies remove less bone**, the flaps now as thick as the meshes: pterional 18.2 → 15.7 ml, supraorbital
    7.2 → 5.5, interhemispheric 13.6 → 11.3, suboccipital 7.1 → 4.8, retrosigmoid 4.9 → 4.4, orbitozygomatic
    30.4 → 26.9, far lateral 13.5 → 10.5, Kawase 7.8 → 7.8, subtemporal 11.0 → 10.8. The supraorbital view now
    remeshes the sphenoid bone along its cut too (a new item, `sb_appr_lso__sphenoid_bone`).
  - **The cranial cavity** is 1 763 ml (1 736); less of the cortex and hindbrain lies in bone before they are pushed
    clear (2 924 and 3 062 cortex vertices, were 3 485 and 3 622; the cortical arteries 897 mm, were 982).
  - **The endonasal view:** the nose is wider (the way's median width 4.0 mm, was 3.7; its narrowest 3.0 mm on both
    sides, was 2.8 and 3.0). The front wall's step is 2 045 mm³ (was 1 119: with the ethmoid's cells no longer
    filled, more of its walls lie between the nose's air and the sinus's; v3's is 2 099). The planum's step is
    157 mm³ (220), the floor's 175 (198), the dura's 80 with 2 mm³ of bone in it (71 with 36).
  - **Tumours:** the adenomas 1.11, 1.21, 1.24 and 1.45 ml (1.06, 1.12, 1.16, 1.35), all graded as meant. The
    petroclival meningioma sits 1.4 mm nearer the midline (the clivus's surface, and so its normal there, moved);
    the medulla's right half, as it pushes it, now has its middle 1.3 mm past the midline (0.2 mm before). Two pushed copies are no longer made (the
    vermis by the petroclival meningioma, the posterior inferior cerebellar artery by Koos III) and one is new
    (the pons by the foramen magnum meningioma).
- **Found on the way: the subtemporal view's arch finder worked on v1 only because the bone was too fat.**
  `zygomatic_root` (shared with v3) looks from the side for a bar of bone at least `ARCH_BAR_MM` high with bone
  again behind a gap. On v1 the last level counted was the middle fossa floor's fattened underside.
  - `ARCH_BAR_MM` is 3 mm on v1 (4 mm on v3): the root is found at the same place as before, 1.0 mm in front of the
    fossa, so the flap does not move.
  - Of two bars as tall, the upper one's top is now reported (the root's upper surface: 8.7 mm below the fossa,
    2.5 mm under the middle fossa floor's level; was 7.7). v3's result is unchanged (checked: 2.0 mm, −6.6 mm).
- **Tests changed to the true bone:**
  - the cortical arteries' length in bone before they are moved: over 800 mm (was over 900);
  - the subtemporal flap's area as cut may be 1 % over the drawing (2 514 mm² on v1: it is measured on a 0.5 mm grid);
  - a tumour view's pushed copy of a right half may lie up to 5 mm past the midline (`sideProblems`).
- **Looked at:** the pterional, supraorbital, orbitozygomatic, far lateral and endonasal views. No hole in a cut
  bone or a sinus wall seen. The jagged edge in the far lateral view with only the right side shown is the bones'
  midline cut, as before.
- **MacBook baselines:** every v1 picture.

## v1's brain step gives the same files every time; its halves mirror each other (desktop, 2026-11-24)

Branch `fix/v1-brain-reproducible`, on top of `fix/v1-adenoma-sinus`. **Local only: not pushed.** The owner's word of
24 November: make the step reproducible on the desktop first. The audit's MC-15 is done with it.

- **Why it differed from run to run:** in `hemisphere`, a face whose three corners lie in three different lobes took
  `max(set(lobes), key=count)`: one of the three by the set's order, which follows Python's string hashing and
  changes with every run. Twenty faces a side; twelve of them touch the temporal lobe or the insula, which are
  remade apart from the rest, so two faces went to the insula's group or not. The surface sampling then drew other
  points everywhere, and every surface, shape and carried artery came out a little different. Now the first by name
  (`sorted`). Two runs give byte-identical files (all 304 in v1's build).
- **Found on the way: a piece of cortex was missing on one side.** Reducing each remade surface to its share of
  90 000 triangles pinches thin sheets off it; the largest of the three surfaces (all but the temporal lobe and the
  insula) comes out in 81 pieces on the right and 57 on the left, nearly all flaps of two triangles, and `remesh`
  kept "the largest piece only". One of the pieces is 32.6 cm² of the medial parietal
  surface. It was dropped on the left in the build shipped until now, and on the left or the right as a run went.
  - Now every piece of `REMESH_KEEP_MM2` (25 mm²) or more is kept: of that surface seven on the right and four on
    the left here; 1.5 to 1.8 cm² of flaps a side are dropped.
  - A piece with no held point drifts in the as-rigid-as-possible solve (one went 86 mm in the lift). So the
    opening and the lifts are solved on the surface without the pinched-off pieces, and each of their points then
    moves as the nearest point of that surface.
- **MC-15 (the right "Insula" twice the left, reaching the occipital region):** Z-Anatomy names the left artery
  "Middle cerebral artery (M3 segment)" and the right one "(M3-segment)". `fissure_course` read the second form
  only, so the left course had M1 and M2 and the right one all 80 mm of M3 too, which runs back to 70 mm behind
  the fossa.
  - `segment_name` reads both forms.
  - The course ends where Z-Anatomy's own lateral fissure ends (`fissure_span`: its fissure patches and the
    circular sulcus, from 54.2 mm behind the fossa to 26.2 mm in front). M3's last 16 mm run on the cortex.
  - The white-matter floor is kept within the same span.
  - Result: both floors 31 565 triangles (were 39 406 right, 18 932 left). The opercula are 2 427 vertices on the
    right (were 2 758): the opening no longer parts cortex behind the fissure's end.
- **The halves now mirror each other** (areas in cm², and the surface more than 2 mm from the other side's mirror
  image):

  | | Before, R / L | Now, R / L | Unmatched before | Unmatched now |
  |---|---|---|---|---|
  | Cortex without the insula | 2028 / 1992 | 2030 / 2022 | 1.5 | 0.1 |
  | Insula with its floor | 271 / 147 | 222 / 222 | 116 | 0.1 |

- **Shapes on the new surface:** the opening moves 7 122 vertices, at most 6.65 mm (5 733 and 6.26 before); the lifts
  8.15 and 13.05 mm at most (8.19 and 12.28); the interhemispheric shape 8.23 mm (8.25).
- **Chain run after the brain step** (`chain.sh` in the scratchpad's `v1brain/`): `skullbase_v1.py brain`,
  `skullbase_v1_endonasal.py`, `skullbase_v1_vessels.py`, `skullbase_v1_ends.py`,
  `SB_PROFILE=v1 skullbase_v3_tumours.py`, `skullbase_v1_inbone.py`, `compress.mjs skullbase` for the 31 changed
  files, `skullbase_build.py finalize` (675/675, six new checks: each brain piece's halves mirror each other).
  - Changed: the six brain pieces, the 16 cortical arteries carried with the cortex, the temporal lobe's two
    lifted copies, the olfactory groove and tuberculum sellae meningiomas with their four brain copies, Koos IV.
  - The manifest's five subtemporal approach items now come before the brain's, as a full rebuild orders them.
  - The tumours' report takes this run's figures throughout (the foramen magnum meningioma's by one point and
    0.01 mm, as found on 24 November).
- **Not rebuilt:** the steps before the brain step (skull, ear, approaches) and the posterior fossa step, which do
  not read the cerebrum.
- **Tests:** `tests/unit/skullbase.test.ts` asks that each v1 brain piece's halves mirror each other within 1 mm (the
  insula's centres lay 23 mm apart front to back, the frontal lobe's 2 mm).
- **MacBook baselines:** every v1 picture that shows the brain.

## v1's adenomas by the gland without its stalk; v1's cavernous sinus exact (desktop, 2026-11-24)

Branch `fix/v1-adenoma-sinus`, on top of `fix/chiasm-under-aca`. **Local only: not pushed.** The owner's word of
24 November: both mended together, after the chiasm.

- **The adenomas** (`SB_PROFILE=v1 skullbase_v3_tumours.py`): the ellipsoid is centred 2.5 mm above the middle of the
  anterior lobe as built, that is, without the stalk `skullbase_v1_stalk.py` names apart. Its centre is 1.95 mm lower
  and 0.7 mm further forward than with the whole lobe.
- **The cavernous sinus** (`mesh_inside` in `skullbase_v1_endonasal.py`): Z-Anatomy's sinus mesh is a closed shell of
  512 triangles and 9 216 more that enclose nothing (in pairs: a ribbon from the sinus's top towards the posterior
  intercavernous sinus). The sinus is now what the shell encloses: 1 270 mm³ on the grid (the shell: 1 269.8 mm³).
  Before, the whole mesh's surface was widened by a voxel and filled: 1 795 mm³, the ribbon with it.
- **What changed:**
  - The four adenomas, all still graded as meant: 1.06, 1.12, 1.16 and 1.35 ml (were 1.11, 1.20, 1.24, 1.50).
  - The endonasal view's two medial-wall steps: 1 249 and 1 248 mm³ (were 1 786 and 1 785), 159 and 158 mm³ of them
    bone (were 326 and 325). No other piece, the way or the scope's reach changed.
  - `cavernous_cond.npz` in v1's build.
- **Run alone and unchanged first, the tumours' step gave the committed files** but for two things, neither from this
  change: Knosp 3A moved by 0.01 mm (its nerves' tubes are read rightly since 2026-11-23), and the foramen magnum
  meningioma's report by one point and 0.01 mm (its files byte for byte the same). The items that only moved by
  that are put back from git; `sb-tumours.json` keeps the committed Koos and meningioma parts.
- **Chain run:** `skullbase_v1_endonasal.py`, `SB_PROFILE=v1 skullbase_v3_tumours.py`, `skullbase_v1_inbone.py`,
  `compress.mjs skullbase` for the four adenomas, `skullbase_build.py finalize` (669/669).
- **The tumours' step also cleared four stale files** from the desktop's v1 build folder (copies no run makes any
  more: the callosomarginal artery's for the olfactory groove meningioma, the lateral pontine branches' for Koos
  2 to 4). None was shipped.
- **MacBook baselines:** v1's Knosp pictures and the endonasal view with a cavernous sinus's wall taken away.

## v3's optic chiasm at the height the CT shows it; the stalk traced on the CT (desktop, 2026-11-24)

Branch `fix/chiasm-under-aca`, from main after pull requests 39 and 40 were merged. **Local only: not pushed.** The
owner's word of 24 November: try to mend the chiasm running through the anterior cerebral arteries.

- **What was wrong:** the chiasm was drawn where the fitted Z-Anatomy block lies, 17.8 mm above the fossa and tilted
  33°. This CT's A1 segments run at 17 to 20 mm, so they pierced it (14 % of its surface up to 1 mm inside them).
  Lowering the tilted slab clear of them took 5 mm and ran its front corners into the carotids (the night's finding).
- **What the CT shows:** the chiasm itself. Between the suprasellar cistern (fluid, about 10 HU) and the third
  ventricle's recess above (fluid again) lies a band of soft tissue (about 38 HU) 2.5 mm thick, directly under the
  two A1 segments. The fitted block lay in the recess's fluid. The stalk shows too: it takes up contrast (60 to
  100 HU), from the gland up and back to the floor behind the chiasm.
- **The rule now** (`pipeline/skullbase_v3_chiasm.py`, `on_ct`):
  - Across and front to back the chiasm stays at the fitted block's centre, with its length.
  - Its height is `ct_height`: columns every 0.25 mm within 2.5 mm of the fitted centre, the CT blurred by 0.3 mm; a
    column counts where the cistern below falls under 17 HU, the band rises over 25 HU and falls under it again
    above, with nothing over 90 HU in it (an artery, the stalk). The height is the median of the bands' middles:
    15.48 mm, from 157 of 441 columns (quartiles 15.03 and 15.73 mm; with other windows and blurs 15.45 to 15.65).
  - It is drawn level. The band is too short and too noisy to read a tilt from.
  - It is then lowered in steps of 0.05 mm until no point of its surface is in or within 0.1 mm of an artery's mesh:
    0.1 mm here, off the A1 segments. So its middle is at 15.38 mm.
- **The tracts** are flat now (as wide as the nerves, as thick as the chiasm), start 1.5 mm inside the chiasm and
  bend out of its plane where an artery lies within their width (`clear_tract`): the right one 0.58 mm down under
  the A1 segment's origin, the left one not at all. The round tubes, 3.5 mm thick, could not pass between the A1
  origin above and the posterior cerebral and posterior communicating arteries below (the night's finding).
- **The stalk** (`stalk_on_ct` in `pipeline/skullbase_v3_endonasal.py`): from the gland's top, level by level
  (0.25 mm), the brightness-weighted centre of what is between 45 and 150 HU within 2 mm of the level below's
  centre, to where less than a quarter of that disc is as bright. From (0, 0.8, 9.1) to (0.4, −3.8, 14.9) mm: 5.8 mm
  up and 4.6 mm back (the rule before: 5.5 up and 2.5 back, which now ran 1.2 mm into the chiasm). Its top is flat
  where it fades, and it keeps 0.3 mm off the chiasm as drawn. Its thickness is still by rule (2 mm at the gland,
  2.8 mm above).
- **The endonasal fields:** the distance to the nerves takes the chiasm as drawn (it took v2's fitted block, 2.4 mm
  too high). No piece's volume changed. The step asks `skullbase_v3_chiasm.on_ct` for the frame, so it needs v3's
  manifest and the optic nerves' routes first, as before.
- **What changed with it:** the six Knosp adenomas are 0.06 ml smaller each (they keep off the nerves, and the chiasm
  is lower: 1.02 → 0.96 ml for grade 0; every grade is still drawn and graded as meant); the tuberculum sellae
  meningioma (2.52 → 2.49 ml) and the four brain copies of its view. Nothing else in v3's build changed (md5 of all
  299 build files before and after).
- **Checked against everything round it** (a scratch sweep over v3's 97 plain structures): the chiasm, the tracts,
  the nerves' ends and the stalk lie in no artery, vein, nerve or gland; they touch only each other where they join.
- **Chain run:** `skullbase_v3_endonasal.py` (3 min), `skullbase_v3_chiasm.py`, `skullbase_v3_tumours.py`,
  `compress.mjs skullbase-v3` for the 15 changed files, `skullbase_v3.py finalize` (1275/1275, six new checks: the
  height read from the CT; the chiasm's and the tracts' surfaces in no artery and not in the stalk; the chiasm's
  middle where it was placed), `ventricles_build.py refresh` (the ventricles section shows four of the changed
  copies by reference). `sbv3-fit.json` is put back from git: run alone, the endonasal step also measures the
  chiasm, the tracts and the confluence against the bone, which a full rebuild does not. One centroid that moved by
  0.01 mm in an untouched item (rounding) is put back too.
- **v1 is unchanged:** `skullbase_v1_nerves.py` calls the same `draw` with Z-Anatomy's own frame (checked: with the
  old frame and no arteries the three files come out byte for byte as before).
- **Tests:** `tests/unit/mesh-checks.test.ts` holds the chiasm, the tracts and the stalk out of six arteries and the
  chiasm and tracts out of the stalk, on the shipped meshes.
- **For the owner to judge:**
  - The chiasm is level. The CT gives no slope here, and with the fitted model's 33° it cannot pass under the A1
    segments; whether it should slope a little is the owner's to say.
  - The height's uncertainty is about 0.2 mm (which columns count), and the last 0.1 mm is set by the arteries'
    meshes, not by the CT.
  - The adenomas' tops now stop under the lower chiasm. A real adenoma that size lifts the chiasm; the cards say the
    adenoma is a shape drawn by rule.
  - The intracranial optic nerves are not in the endonasal fields' distance to the nerves (only TotalSegmentator's
    orbital part and the chiasm are): the burr is not stopped by them. As before; not changed here.
- **MacBook baselines:** every v3 picture that shows the chiasm, the tracts or the stalk (the nerves, cavernous,
  endonasal and anterolateral views, the Knosp grades, the tuberculum sellae meningioma).

## v1's pituitary stalk, and the gland measured as a closed body (desktop, 2026-11-24)

Branch `fix/v1-items` (pull request 40). The owner's word of 24 November: the upper part of Z-Anatomy's hypophysis is
drawn as the stalk.

- **The stalk** (`pipeline/skullbase_v1_stalk.py`, a new step after `skullbase_build.py`): Z-Anatomy's
  "Adenohypophysis" and "Neurohypophysis" are each an open shell; they share one rim of 56 vertices (flat within
  0.07 mm) and close each other. Both go on above the gland as a narrow neck. Both shells are cut level where the
  hypophysis, going up from its widest level, is first narrower than a third of its greatest width
  (`STALK_WIDTH_SHARE`): 10.36 mm above the fossa (11.9 mm across at 6.4 mm; 3.9 mm at the cut; 3.3 to 3.9 mm from
  there up). What lies above is the new item `sb_pituitary_stalk` "Pituitary stalk", 3.9 mm high; the lobes keep the
  rest. No vertex is moved, and like Z-Anatomy's lobes the three parts are open towards each other.
  - **A third, not a half:** at a half the cut falls on the gland's shoulder (5.7 mm across, 4.6 mm front to back);
    at a third it falls where the shoulder ends. A drawing choice; the panel and the item say so.
  - It writes the three GLBs, the manifest items, the three items' entries in `sb-regions.json` and its record in
    `sb-modifications.json`. Run `compress.mjs skullbase sb_adenohypophysis.glb sb_neurohypophysis.glb
    sb_pituitary_stalk.glb` and `skullbase_build.py finalize` after it (the manifest does not parse while the new
    item's size is 0).
  - Front end: `V1_ABSENT` no longer lists the stalk, so v1's pterional, supraorbital and orbitozygomatic views draw
    it as v3's do (AP-08); v1's cavernous and endonasal views list it.
  - **The tumours were not moved in that commit** (the step read Z-Anatomy's whole lobe, stalk part included). Since
    the owner's word of 24 November the adenomas follow the gland without its stalk: see "v1's adenomas" above.
- **Found on the way and fixed: the endonasal step measured the gland as a hollow skin.** `mesh_inside` took each
  shell alone; an open shell encloses nothing, so each lobe was only its surface, a voxel thick and a voxel too
  large all round, and the "gland" their union. The figures of the night before (14.5 mm high, 526 mm³, 7.5 mm above
  the diaphragma, 321 mm³ below it) were that skin's. Now the hypophysis is what the two shells enclose together
  (`skullbase_v1_stalk.closed`, filled on the grid), the lobes parted at the plane of their common rim, the stalk
  above the neck (label 3 in the `gland` field, as v3's).
  - **Figures, from the meshes** (`volume_within`: exact; the 0.5 mm grid holds 6 % less than the closed mesh): the
    gland without its stalk 11.9 × 9.2 × 8.7 mm, 541.0 mm³ (anterior lobe 296.4, posterior 244.6); 2.6 mm of it above
    the diaphragma's level, 6.0 mm and 408.5 mm³ below; the stalk 24.6 mm³. The whole, 565.6 mm³, is 12.6 mm high.
  - **What moved with it:** the sellar floor's piece 157 → 198 mm³ and the dura's 125 → 71 mm³ (the gland's surface
    is half a millimetre further in); the other pieces, the way and the scope's reach are as they were.
- **Found on the way and fixed:** the "Hypophysis" see-through group in the endonasal panel listed v3's names for the
  lobes only, so it lit nothing on v1. It lists Z-Anatomy's names too; a unit test asks that every group lights
  something on v1.
- **Found then, mended since (see "v1's adenomas" above): v1's cavernous sinuses are a voxel too large in the
  endonasal step.** Z-Anatomy's sinus meshes
  are not watertight either, so `mesh_inside` takes their surface widened by a voxel and filled: 1795 mm³ on the
  grid against 1273 mm³ in the mesh. `cavernous_cond.npz` holds this, and the Knosp section and the sinus's
  medial-wall steps (1786 mm³ each) are made on it. Mending it changes v1's tumours and those two steps, so it wants
  the tumours' step run again and the grades looked at.
- **Checks:** `skullbase_build.py finalize` has four new checks (the three meshes together span Z-Anatomy's two; they
  meet at the cut's level; the stalk is under half the gland's width; no vertex off the source surface).
  `tests/unit/endonasal-v1.test.ts`: the lobes fill the gland, the stalk lies above them and is narrow, every
  see-through group lights something.

## v1's endonasal view: the scope's way, the slider's note, the gland (desktop, night of 2026-11-24)

Branch `fix/v1-items`, on top of `fix/nerves-through-vessels`. Pushed on 2026-11-24 on the owner's word (pull request 40).
The audit's AP-15, AP-11 and MC-16; MC-13 and MC-15 are not done (below).

- **Found on the way: on v1 the scope never reached the sphenoid sinus.** It stopped 26 mm in, on both sides, with
  the committed data too. The scope needs a clear core 2.5 mm across (`ScopePath.room`, `ENDO_SCOPE_ROOM_MM`); under
  Z-Anatomy's nasal bones the space the bones enclose is a slit 2–3 mm high against the closure of the outside, and
  from 28 to 38 mm along the way there was 1.5–2 mm. No test asked how far v1's scope goes (v3's asks only for more
  than 3 mm). The audit's figures for v1 (52 of 78 mm) were measured on the live site, an older build of v1.
  - **The rule now** (`WAY_CORE_MM = 1.75` in `pipeline/skullbase_v1_endonasal.py`): the way keeps its course, and
    within 1.75 mm of its line it is opened whatever lies there, bone or closure. The scope goes 83.25 mm on both
    sides, to the sinus, and the burr opens its way in (three rounds, 84 mm³ of bone). The panel says so
    (`corridorCoreMm` in `sb-endonasal.json`).
  - **Tried and dropped:** letting the way run through the closure of the outside. With all of it allowed the way
    took another course (along x = 4 mm, low, then up into the sinus from behind and below; 99 mm); with only the
    closure within 3 mm of the nose it still had 1.5–2.5 mm in three places under the nasal bones.
  - **Found once the scope got through, not fixed: the way comes to the sinus from below and beside it, not at its
    front wall.** The scope rests at (±9, 16, −11) mm, under the sinus's floor (z −9.5 mm), looking up, back and
    towards the midline. Taking away step 1, "Front wall of the sphenoid sinus" (centre (0, 20.5, −1.8) mm), opens
    nothing in its line; only the burr does. The way takes "the thinnest wall" between the nose and the sinus, and
    the air Z-Anatomy's bones enclose lies below and beside the sphenoid's body. Tried: the wall crossed only in
    front of the sinus (nearest sinus air within 45° of straight back), and the way forbidden within 4 mm of the
    sinus anywhere else. The way then ended under the sinus's floor near the midline (±2.5, 14.5, −11.5): the model
    has no air in front of the sinus's face for it to follow. Left as it was, by the owner's word of 24 November
    ("current is fine").
  - **For the owner to judge too:** the way starts under the nasal bones (the front-most air the bones enclose),
    high for a nostril; Z-Anatomy has no soft nose. The course is as it was; only its width changed.
- **AP-15 (both models):** the "In" slider's read-out says how far the way is open: "In 26.0 mm (the way is open to
  83.3 of 106 mm)" (`openTo()` in `src/ui/skullbase-endonasal.ts`; recomputed only when the scope's side or turn or
  what is taken away changes). On v3 the right side reads 9.0 of 37 mm until the front wall is taken away.
- **MC-16:** the step measures the way's width as drawn (`corridor.L/R.freeMm`: least, median, share under 3.5 mm;
  twice the distance from the opened way to the nearest lining, on the 0.5 mm grid). After the fix: least 2.8 mm
  (right) and 3.0 mm (left), median 3.7 mm. The panel states it beside the 4 mm the turbinates are pushed aside to.
- **AP-11:** Z-Anatomy's hypophysis is 14.5 mm high because its two lobes reach 7.5 mm above the diaphragma's level
  (the plane through its tuberculum and dorsum sellae). Below that level it is 7.0 mm high and 321 mm³. The panel
  states both (`gland.aboveDiaphragmaMm`, `gland.belowDiaphragma`). **These figures were wrong (a hollow, widened
  skin was measured) and are replaced: see "v1's pituitary stalk" above.** The owner's word of 24 November: the
  upper part is drawn as the stalk.
- **The step was not reproducible:** trimesh's surface sampler does not follow numpy's seed, so the gland's and the
  pieces' volumes differed by about 1 % between runs. `mesh_inside` now samples with `seed=0`; two runs give
  byte-identical files. The data also differs from the committed files because `centre_lines` (mended on
  2026-11-23) now reads v1's nerve tubes rightly, which moves the nerve distance field a little (pieces by under
  2 mm³).
- **Not done, and what each needs:**
  - **MC-13** (v1's bone raster 0.5–0.9 mm fatter than the bone meshes): done on 2026-11-24 (the section "v1's bone
    field on its meshes" above).
  - **MC-15** (v1's right "Insula" holds the fissure's white-matter floor back to the occipital region): done on
    2026-11-24, with the brain step made reproducible (the section "v1's brain step gives the same files every
    time" above).
- **Tests:** `tests/unit/endonasal-v1.test.ts` (the scope reaches the sinus and the burr opens its way in;
  the way's width and the gland below the diaphragma are stated), `tests/e2e/audit-fixes.spec.ts` (the slider's
  note on both models).
- **MacBook baselines:** v1's endonasal pictures change in the front 40 mm of the way (wider under the nasal bones).
- **v1 has not been rebuilt** after the tube-reader fix, except this step.

## Structures through each other: the sweep, and the jugular foramen (desktop, night of 2026-11-24)

- Branch `fix/nerves-through-vessels` (off `fix/abducens-in-sinus`, pull request 38's head), in the worktree
  `.claude/worktrees/audit-fixes`. **Local, not pushed: the owner checks it first** ("I would like to check them in
  the morning"). The owner had seen the abducens nerve run into the carotid; asked what to run overnight, they chose
  a sweep of the models for more of the same, fixing what has a clear rule.
- **The sweep** (`sweep.py` in the scratchpad's `sweep/`; read-only): every nerve, artery and vein as shown, its
  vertices tested against every artery, vein and brain part that is a closed mesh (a ray's parity), in v3, v1 and
  v2. 239 pairs with something inside in v3, 308 in v1, 161 in v2; most are by design (a branch at its parent
  artery, a vein at its sinus, the carotid and the nerves in the cavernous sinus, the abducens nerve in the inferior
  petrosal sinus at Dorello's canal). Not tested: the brain parts, whose halves are not closed meshes on their own;
  the artery-artery, vein-vein and artery-vein pairs were not read one by one.
- **Fixed: the jugular foramen (v3).** Routed like the other nerves, 17 to 21 % of the glossopharyngeal nerve's tube
  and 7 to 19 % of the accessory nerve's lay in the sigmoid sinus (up to 1.7 mm deep), 11 % of the left vagus
  nerve's in the inferior petrosal sinus, and the left IX and XI ran through each other. TopBrain does not label
  these veins, so the routing did not know them. Now (`skullbase_v3_base.jugular_routes`, `skullbase_nerves.route`'s
  `avoid`):
  - the sigmoid sinus as traced, the inferior petrosal sinus as laid and TotalSegmentator's jugular vein count as
    vessel lumen for IX, X and XI (0.8 mm round the sinuses' tubes), as TopBrain's labels do for every nerve;
  - each of the three keeps 1.2 mm from the centre lines of those routed before it;
  - the accessory nerve is led beside the vagus nerve through the foramen (`beside_vagus`);
  - the order is X, IX, XI. **This order is tuned to this CT**: with IX first the left XI went the long way round
    the sinus (55 mm against 46, 100° within 3 mm); with IX last it went the long way (52 mm against 49).
  - Sources (PubMed abstracts only, full texts not read): Ayeni 1995 (PMID 7472562): IX through a smaller
    anteromedial opening of the dura, X and XI through one larger opening; all three anteromedial to the jugular
    bulb. Rubinstein 1995 (PMID 7900591, PMC8337704): X and XI could not be separated on CT. Katsuta and Rhoton
    1997 (PMID 9218307): the neural part lies between the sigmoid and petrosal parts of the foramen. **They are in
    the code's comments and the README, not on a card or in the reference list** (the owner, 24 November: no need to
    put them on the cards).
  - Result: none of the three touches a vein or an artery; they pass 1.2 to 2.9 mm from each other. Lengths and
    sharpest turns (between 0.5 mm steps; over 3 mm): left IX 48.6 mm, 27°, 73° (was 46.2, 41°, 82°); left X 42.1,
    19°, 64° (41.4, 34°, 60°); left XI 45.6, 21°, 67° (48.1, 20°, 61°); right IX 42.3, 14°, 52°; X as it was;
    XI 46.4, 18°, 76°. The accessory nerve lies up to 11 mm (left) and 8 mm (right) from where the fitted model has
    it; the check of that distance takes the nearer of its fitted course and the vagus nerve's route
    (`maxFromGuideMm`: 4.1 and 4.9 mm).
  - **The landmark "Jugular foramen" stays where it was.** It was taken from the three nerves as drawn (where they
    are most enclosed by bone); with the nerves in the medial part of the opening it moved 4 to 6 mm, which moved the
    petroclival meningioma (its site lies a third of the way from the petrous apex to this landmark) and dropped
    three of that view's copies. It is now taken from the three nerves' plain least-cost paths through the whole
    opening (`through` in `build`), as before; the landmark's text says so.
  - Not the sinus that gives way: the inferior petrosal sinus is one of the courses the skull is carved round, so
    moving it means the skull chain. **Each skull chain re-meshes every bone and its approach copies: about 25 MB of
    binary files in git, twice with `dist/`.** Three ran on 23 November.
  - Chain: `v3 cav endo chiasm tumours` (8 minutes; six times, as the faults came to light), `compress.mjs`, the
    unchanged files put back, `skullbase_v3.py finalize` (1269/1269, with 18 new checks: the three nerves' centre
    lines inside none of the three veins' meshes), v2's openings (228/228), vascular, ventricles refresh. Six shipped
    files changed: the three nerves and their copies for the Koos III and IV views. A unit test on the shipped meshes
    holds IX, X, XI out of the three veins and III, IV, VI out of the carotid.
  - Still so, as before: 4 to 21 % of these nerves' tubes lie up to 0.9 mm under the *drawn* bone of the foramen (the
    skull as drawn is thicker than the CT's bone there; the right XI rose from 11 to 21 %, the left fell from 22 to
    11 %); in the Koos IV view three points each of IX's and XI's copies are left within the tumour's margin.
- **Mended on 2026-11-24 (see "v3's optic chiasm at the height the CT shows it" above): the optic chiasm and the
  anterior cerebral arteries (v3).** As found that night: this CT's A1 segments run
  through the middle of the chiasm as drawn: 13 to 14 % of its surface lies up to 1 mm inside them, and a few
  vertices of the drawn optic tracts. The chiasm is drawn where the fitted model puts it (its centre 17.8 mm above
  the fossa, tilted 33°). Tried, and taken out again (`chiasm_scan.py`, `chiasm_probe.py` in the scratchpad's
  `night/`): lowering it along its own normal or straight down clears the arteries only at 5 mm, and from 2 to
  3 mm its front corners meet the supraclinoid carotids; the tracts as drawn (tubes 1.7 mm in radius, 12 mm long)
  meet the artery at every position tried. The whole fitted optic apparatus sits about 4 to 5 mm high against this
  patient's arteries; where it should lie is a judgement, not a rule found.
- **Small contacts left in v3** (a few vertices each, under 0.5 mm unless said): the left trigeminal nerve and the
  superior cerebellar artery's fitted course (5 vertices); the left trigeminal ganglion and the petrous carotid
  (2 vertices, 1.6 mm from the artery's surface); the right mandibular nerve and the accessory meningeal artery at
  the foramen ovale (7); the left hypoglossal nerve and the vertebral artery (3); the left optic nerve and the
  ophthalmic artery (1); III, IV and VI and the ophthalmic veins at the superior orbital fissure (0.7 to 2.2 % of
  each nerve, up to 1 mm).
- **v1 (Z-Anatomy's own courses), not changed:** the glossopharyngeal nerve through the internal carotid artery in
  the neck (2.5 % of its tube, 1.9 mm deep, both sides); the abducens nerve in the inferior petrosal sinus (3.5 %)
  and in the carotid (1.2 %, 1.3 mm); the trochlear nerve in the superior ophthalmic vein (3.2 %); the hypoglossal
  nerve in the carotid, the accessory and vagus nerves in the vertebral artery, the oculomotor nerve in the
  posterior cerebral artery (each under 1 %). 27 nerve-artery pairs in all, most under 0.5 %.
- **v2**, whose nerves are kept as fitted and say so on their cards: the left glossopharyngeal nerve in the
  vertebral artery (3.9 %), the left oculomotor nerve in the posterior cerebral artery (2.4 %), and smaller ones.

## The abducens nerve at Dorello's canal, and the nerves through the carotid (desktop, 2026-11-23)

- Branch `fix/abducens-dorello` (off `feat/endonasal-link`, pull request 36's head), in the worktree
  `.claude/worktrees/audit-fixes`. Local until the owner says push. The owner: "Let's go with 2" (the abducens
  nerve's hook, with the tube reader in the same pass); then, on seeing the first result: "It looks like the nerve
  goes into the artery".
- **Three faults in the abducens nerve's 15 mm from the clivus to the carotid.**
  1. *The hook.* As for III and IV, `skullbase_v3_cavernous.py` spliced the nerve from its route's point nearest the
     entry drawn at Dorello's canal. The route passes 2.5 mm (left) and 2.2 mm (right) from that entry, so the nerve
     ran past it and hooked back: 80° (left) and 43° (right) between points 0.5 mm apart.
  2. *The dip on the left.* After the canal the nerve is led against the carotid's posterior vertical segment, "4 mm
     up the segment". The segment is drawn from the foramen lacerum, which lies 2.5 mm lower on this CT's left. So
     on the left the nerve met the carotid 3 mm *below* its entry, dipping through 6 mm of the CT's bone, and then
     climbed 8 mm; on the right it met it 2 mm above its entry.
  3. *Through the artery* (the owner saw it). The entry lies behind the artery and a little medial of it, the nerve's
     place beside the artery lateral: the straight way between them cut through the artery. And the point beside it
     was set by the carotid line's radius (1.7 mm there), which is smaller than the traced part's tube as drawn
     (2.4 mm). The nerve's centre line ran 2.5 mm (left) and 3.8 mm (right) inside the traced part's tube. It was so
     before this work.
- **The rules now** (`skullbase_v3_cavernous.py`).
  - `ENTRY_LEAD_MM["Abducens nerve (VI)"] = 8.0`: the splice begins 8 mm back along the route. No relaxation off the
    bone: the nerve runs on the clivus's dura there, and the skull is carved round it.
  - `VI_ON_CAROTID_MM = (4.0, 2.0)`: beside the carotid 4 mm up the segment, and no lower than 2 mm above the
    nerve's own entry.
  - `art_sd`: the distance to the carotid as drawn (TopBrain's label, and the traced part's tube by its centre line
    and radius). `round_carotid()` relaxes the curve between the entry and the place beside the horizontal segment
    off the artery, as `lead_in` relaxes a lead-in off the bone, and gives way points 1 mm apart (`VI_WAY_MM`); the
    aim is raised until the curve drawn through them keeps `OFF_CAROTID_MM` (0.8 mm) off the artery.
  - Its splice's points lie 0.3 mm apart (`ENTRY_STEP_MM`), as III's and IV's.
- **Result for the abducens nerve.** Sharpest turn between 0.5 mm steps: 17° (left) and 21° (right), where it turns
  forward inside the sinus, not at the canal. 67.4 mm long on the left (was 74.8), 66.0 mm on the right (68.5).
  Centre line and tube outside both carotid meshes on both sides; the centre line at least 0.9 mm from the artery's
  vertices. Its tube lay 22 % (left) and 15 % (right) under the drawn bone before the carve; now 12 % and 10 %, and
  the carve takes 0.017 and 0.014 ml (0.030 and 0.026).
- **The left oculomotor nerve ran through the carotid too** (found by the new check, below): 2.5 mm of its centre
  line inside the back of the artery's label, just before its entry (3.0 mm before pull request 33). Now: the
  lead-ins of III and IV keep off the carotid as they keep off the bone (`lead_in` is given the lesser of the two
  distances), their way points are moved to `OFF_CAROTID_MM` from it, and an entry nearer the artery than
  `ENTRY_OFF_CAROTID_MM` (1.2 mm) is moved straight away from it. Only the left oculomotor nerve changed: its entry
  moved 0.5 mm (it lay 0.8 mm from the artery), its centre line now keeps 0.7 mm off the artery; sharpest turn 17°
  (was 15°). The right oculomotor nerve and both trochlear nerves are as they were.
  - Kept off the artery, it is squeezed against the posterior clinoid, where the drawn skull is thicker than the
    CT's bone: 5 % of its tube lay up to 1 mm under the bone. So the skull is carved round it as round V2 and VI
    (`skullbase_v3_skull.CLEAR_COURSES`, 0.3 mm beyond its surface: 0.004 ml on the left, nothing on the right;
    `skullbase_v3_clearance.CARVED`; the Sources page's sentence on the carve names it).
- **The tube reader.** `centre_lines` takes the fit whose rings are round (`RING_ROUND`), so a 6-sided tube whose
  vertex count also fits 8 sides is read rightly: 17 of v3's tubes were not (the right abducens nerve, the greater
  petrosal nerve on both sides, the right mandibular nerve among them). With it the posterolateral and posteromedial
  triangles' corners moved 0.2 to 0.6 mm, the Kawase rhomboid's corner on the greater petrosal nerve 0.5 mm, and
  six of v2's `apartMm` figures (its nerves against v3's) by 0.1 to 1.0 mm.
  **v1 and v2 were not rebuilt.** The reader misread 12 of v1's tubes and 4 of v2's. Of those v1's steps read only the
  greater petrosal nerve (`skullbase_v1_cavernous.py`, for its triangles: up to 0.7 mm): v1's shipped triangles
  are as the old reader gave them, and its next rebuild will move those corners by that much.
- **Found: the Kawase corner ran one build behind.** The landmark "Apex of petrous part" is found on the *drawn*
  skull by `skullbase_v3.py`, and the carve round the abducens nerve is at that apex: it moved 0.7 mm (right) and
  0.5 mm (left). `skullbase_v3_approach.py` reads it from the landmarks file of the build before for the Kawase
  rhomboid's corner, so that corner lagged (it already did in the commit before this work: 9.67 against 10.17).
  **After any change to the skull's carve, run the approaches twice:** `skull appr v3 appr v3 cav endo chiasm
  tumours` (the chain script's step names; 21 minutes here). Corner and landmark now agree.
- **Chain run** (four times in all, as the faults came to light; the last with every rule above):
  `skullbase_v3_cavernous.py` (the new courses, which the skull step reads), then `skull appr v3 appr v3 cav endo
  chiasm tumours`; `compress.mjs skullbase-v3`; shipped files put back where the build file is byte for byte as
  before or every vertex lies within 0.06 mm of an old one (54 files); `skullbase_v3.py finalize` (1251/1251);
  `skullbase_ct_openings.py` and `skullbase_build.py ct finalize` (228/228); `vascular_build.py` and its finalize
  (it shows v3's bones: no file of its own changed); `ventricles_build.py refresh` (215/215).
- **What changed in the shipped files (66 of v3's meshes, and the endonasal grid).** The abducens and oculomotor
  nerves; the 13 bones and the 43 approach files made from them (bone copies, removed pieces, the Kawase guide); the
  superior, middle, posterolateral and posteromedial triangles (corners moved 0.2 to 0.6 mm; the first two on the
  left only, with the oculomotor nerve); the Knosp 3B and 4 tumours, the tuberculum sellae and petroclival
  meningiomas (they keep channels for these nerves or lie on the carved bone). The bones' surfaces are where they
  were, apart from the carves: in the first of the four runs half of every bone's vertices lay within 0.002 mm of
  the old surface and 99 % within 0.4 mm (`surfcmp.py` in the scratchpad). The rest is the skull's mesh coming out
  differently decimated in places and seam triangles falling to the neighbouring bone (single vertices up to 5 mm
  from the old surface). As in the refit, the bones are shipped as they come: they are pieces of one surface and
  must match at their seams.
- **New checks in `skullbase_v3.validate()`** (26 in all): III, IV and VI turn at most 30° between points 0.5 mm
  apart along their spliced courses (`ENTRY_TURN_MAX_DEG`; it fails on the abducens nerve as it was); none of the
  five re-routed nerves' centre lines lies inside either carotid mesh (`points_inside`, a ray's parity; it fails on
  the abducens nerve and the left oculomotor nerve as they were).
- **The bend inside the sinus** (the owner: "Please do"; branch `fix/abducens-in-sinus`, off this one). Beside the
  carotid's horizontal segment the nerve was set half a millimetre below the artery's centre line, so it climbed to
  the artery's side and came down 2.5 mm to its place under V1 within 4 mm: 42° (left) and 48° (right) over 1.5 mm.
  It now lies no higher there than it then runs under V1 (`under_v1`, `lateral[2] = min(...)`), so it climbs
  steadily from the canal (z 0 to 2.9 mm on the left, −1.0 to 1.1 on the right). Past its entry the sharpest turn
  between 0.5 mm steps is 8° (left) and 15° (right), and the most over 1.5 mm 22° and 34°; along the whole nerve
  17° and 18°, on its route through the cistern. 66.0 mm long on the left, 64.4 mm on the right; 0.8 mm off the
  carotid as before.
  - It was thought to need the cavernous step only. It did not: against the skull as carved for the old course,
    1.3 % of the left nerve's tube lay up to 0.5 mm under the bone near the fissure (the limit is 5 %, but its card
    would have said 0 %). So the skull chain ran again (`skull appr v3 appr v3 cav endo chiasm tumours`), and the
    bones are re-meshed once more: 59 of v3's meshes and the endonasal grid changed (the nerve, the 13 bones, their
    42 approach files, the Knosp 3B and 4 tumours and the petroclival meningioma). The carve round the nerve now
    takes 0.019 ml (left) and 0.014 ml (right); 14 % and 9 % of its tube lay under the bone before it.
    Validation 1251/1251; v2's openings, vascular and ventricles followed as above.
- **Left:** the check covers the carotid only: other nerves against other arteries' meshes were not looked at.
- The build backup made for this work (`pipeline/data/build/skullbase-v3.before-dorello`) was deleted on the owner's
  word once the picture had been seen.

## Rechecks and small engineering leftovers (desktop, 2026-11-23)

- Branch `fix/audit-leftovers-2` (off `feat/acoustic-radiation-shell`, pull request 34's head), in the worktree
  `.claude/worktrees/audit-fixes`; pull request 35, with auto-merge. The owner: "Please do 1 and 2" (the two findings
  of 19 November to recheck, and the small engineering leftovers).
- **v3's centroids, rechecked.** A centroid is where a structure's label stands and what the camera frames.
  - The petrosal sinuses' are **not stale**: each is the mean of the vessel's own vertices before
    `skullbase_v3_junctions.py` joins it to its neighbours, and lies 1 to 3 mm from the tube. The 10 mm of the
    19 November finding was the distance to the mean of the *joined* file's vertices, which the junction's dense
    drawn surface pulls towards the junction. Left as they are (as are the other joined vessels', for the same reason).
  - The PICA's origin **was stale**: the item came from v2's manifest with the centroid of the whole labelled
    artery, 4.5 mm (left) and 8.8 mm (right) from the first 6 mm that v3 draws of it. `skullbase_v3_pica.items()` now
    sets it from the built stub (`stub_centroid()`). Applied to the manifest with that function, not by a rebuild.
  - `skullbase_v3.validate()` holds every centroid to its mesh: no further from it than 3 mm or a quarter of the
    mesh's extent, whichever is more (1225/1225; it failed on exactly the two PICA sides before the fix).
- **Found with the same rule: the spine's nerve roots** had one point for both sides, the right foramen's, so with
  Side = Left the left root's label stood 15 to 39 mm from it (24 roots; S1's stood 20 mm from both sides).
  `spine_build.side_centroids()` gives each side the mean of its own vertices; `manifest_entries` takes a centroid by
  side; `validate()` has the rule (595/595). Applied to the manifest with that function. The other sections pass the
  rule as they are (v1 414 centroids, v2 173, brainstem 137, ventricles 105, vascular 285, cortex 170; files of
  lines, the tracts, were not read).
- **Horn 2022's printed peaks, rechecked.** The maps as the authors distribute them end at the peaks the paper prints:
  the generalized map's top is at z −0.1 mm (left) and −0.4 mm (right), the printed peak at −0.14; the cervical
  map's back edge on the right is 0.9 mm in front of the printed peak. So the markers lie 0.1 and 0.5 mm above the
  generalized volume (drawn at half the map's maximum), just inside the cervical one on the left and 0.8 mm behind
  it on the right. Each marker's note now says this, the cervical method gives the maximum's distance per side (1.6
  and 2.5 mm; it said "within 2.5 mm", and the right is 2.51), and `mesh-checks.test.ts` holds the markers within
  1 mm of their volumes. The markers stay at the printed peaks (the owner's choice of 15 November).
- **Back** (UI-13): going to another view (the link keys `i`, `g`, `v`, `r`: indication, group, view, region, or
  another page) adds a history entry (`ui/section.ts` `viewOf`, `ui/address.ts` `write(hash, push)`); the camera,
  sliders, selections and levels still replace the entry. The entry being left first takes the view as it was left
  (its camera may still be waiting for its timer), so Back returns to exactly that.
- **A measured distance in the link** (UI-13): `m=x,y,z,x,y,z`, to a hundredth of a millimetre, in every section
  (`ViewState.measured`; `viewlink.encodeMeasure`). The eight copies of the Measure tool are one class,
  `ui/measure.ts`: its finished measurement goes into the state, and `sync()` shows a link's with the tool on.
  The cortex drops a link's measurement on the inflated surface, which has no Measure tool. (The field is `measured`
  because the spine's state already has `measure`, its craniocervical lines.)
- **The endonasal view's endoscope and pieces in the link** (UI-13; its own branch, `feat/endonasal-link`, off this
  one, at the owner's "we should just do 2 next"). `SkullState.endo`: `sc=R,12.5,4,-2,0` (nostril, mm in, degrees to
  the side, up or down, rolled), `ev=3d` (its picture as the inset), `rm=face,septa` (the pieces taken away), on v3
  and v1.
  - The panel (`src/ui/skullbase-endonasal.ts`) reports its scope and pieces into the state as the camera does
    (`update(..., { camera: false })`: the address follows 0.4 s after the last move, the page is not drawn again).
  - A link's are taken up once the sinus is loaded: the pieces first, then the scope, which is held to its way and to
    what is open (`applyView`). The bone drilled with the burr is voxels and is not in a link; a scope a link puts
    behind bone that only the burr had opened stops where the way ends, and the panel says so. Both drilling
    panels say what a link keeps.
  - The state holds them only in the endonasal view (`sanitize`); the panel keeps its own while another view is
    shown, as before, and gives them back to the state on return. Back to an endonasal entry opens that entry's.
  - The main checkout held the owner's uncommitted work on that same file (the v1 endonasal view: the nose's drawn
    mucosa, cleft and septal cartilage; 15 files). **It was discarded on 2026-11-23 at the owner's word** ("it's
    useless now"; asked which was meant, the owner chose it). Before that it was saved, outside git, in the main
    checkout's `.claude/discarded/v1-endonasal-uncommitted-2026-11-23/` (`changes.patch`, a binary patch against
    `bcb8038`, and the built script it had left untracked): delete the folder when it is surely not wanted. The main
    checkout is clean, still on `audit/2026-11-10`.
  - (The ventricles' endoscope has been in its link all along: `es`, `ed`, `ea`, `eo`, `er`, `ev`.)
- **Small ones:** the cortex reads a slice plane whose value is not a number as the other sections do (shown at its
  own position; it had left it off); the ventricles' help lists the endoscope's keys and the skull base's the
  endonasal endoscope's; `ARCHITECTURE.md` is new (the audit's P1-21 asked for one; there was none).
- **Tests:** unit tests for the address writer's push, measurements, slice planes and the endonasal scope in links,
  the Horn markers; browser tests (a measurement through a link, Back and Forward through three views, what adds no
  entry; the endoscopes' keys in the help; the endonasal scope and pieces through a link, on v3 and v1).
- The three build backups (`skullbase-v3.before-refit`, `ventricles.before-refit`, `skullbase-v3.before-corner`,
  709 MB together) were deleted on the owner's word.

## The acoustic radiation as a shell (desktop, 2026-11-23)

- Branch `feat/acoustic-radiation-shell` (off `fix/trochlear-corner`, PR 33's head), in the worktree
  `.claude/worktrees/audit-fixes`. Local until the owner says push.
- **What the owner chose (23 November):** bring the acoustic radiation back as the slim shell (the surface round the
  voxels where the tract passed in at least 90 % of people), cut at the medial geniculate body, and "leave it hidden
  as a default so the user need to click on the eye to show it".
- **Sources looked at** (nothing but Pandora downloaded): Pandora (Hansen 2021, CC BY 4.0,
  github.com/MASILab/Pandora-WhiteMatterAtlas; population maps, no streamlines) is used. Not used: XTRACT's own
  atlases (SPMIC-UoN/XTRACT_atlases: no licence file), Maffei 2019's NeuroVault collection (could not be read),
  Tractfinder (Zenodo 10149873: optic radiation streamlines of 16 subjects, CC BY-NC 4.0, 1.5 GB), the TractSeg
  reference tracts (44 GB, native space), Shan 2019 (atlas not public), Fun With Tracts on OSF (heat maps only).
- **In `pipeline/data/raw/pandora/`:** `Xtract.nii.gz` and `Xtract_info.csv` (pinned in `config.PANDORA_FILES`,
  fetched by `fetch_sources.fetch_pandora`). `TractSeg.nii.gz` and its table, downloaded for the comparison of the
  optic radiation and read by nothing, were deleted on the user's word (2026-11-23).
- **What was measured before building** (scratch `tracts/measure.py`, gone with the scratchpad): the two atlases
  are in one space (HCP-1065's corticospinal streamlines in Pandora's corticospinal map: mean share 0.80, 95 to 97 %
  of their points at 0.1 or more; the best shift of up to 2 mm gains 0.03; `wm_shell.py` prints it and `validate.py`
  holds it). The acoustic radiation at half of the people: 10 ml, 11 to 12 mm thick; at 90 %: 2.3 ml, 6 to 7 mm
  thick. The optic radiation's front: Pandora y −14 to −15 (39 to 42 mm behind the temporal pole), HCP-1065 y −19
  (44 to 46 mm).
- **How it is built** (`pipeline/wm_shell.py`, `config.WM_SHELLS`): the largest piece of the map at or above 0.9,
  smoothed by 0.7 mm, the surface taken by marching cubes at the smoothed map's level that keeps the volume. The cut
  10.5 mm from the midline (the medial edge of the brainstem section's medial geniculate body) removes nothing at
  this level: the map ends there by itself (11.8 mm). `manifest.py` writes its entry (type `soft`, layer `tracts`,
  a `shell` block with what was measured) where the withdrawn tract stood, and `shellDataset`; `validate.py` has
  ten `shell` checks and two `alignment` checks for it (582/582).
- **In the app:** `isShell`, `hiddenAtFirst` (`src/tracts/index.ts`); the plan gives a shell the look `context`
  (the viewer draws it a little stronger, labels it, and draws it whole when selected); the legend lists it with a
  solid swatch and "(a shell)"; its card has "What the shell shows (measured)" from the manifest in place of
  "Where its streamlines end". `TractTopic.offAtFirst` hides it in every group that holds it (Language and
  hearing, Thalamic radiations, All extended) until its eye is clicked, its card opened, or `]` steps onto it. A
  link without `hid` hides the view's own; a link that shows it carries `hid=` (empty).
- **Colour:** `wmAR` is back in the palette (`#BF4059` light, `#FA2E57` dark), chosen so that no pair with the other
  extended tracts falls under ΔE 10 in any of the four vision modes; no pair was added to the accepted list.
- **References added:** Hansen 2021 and Maffei 2018 (abstracts, PubMed), Warrington 2020 (full text: the protocol's
  seed and target). Europe PMC was down that evening; the records are PubMed's.
- **MacBook baselines:** `tracts-ext_language`, `tracts-ext_thalamic` and `tracts-ext_all` (the legend has a row
  more and "Show all (1 hidden)").
- **Rerun:** `wm_shell.py`, `node pipeline/compress.mjs wm wm_ar.glb`, `manifest.py`, `validate.py`. It reads the
  cortex build's Heschl's gyrus and the brainstem build's medial geniculate body, so after those builds.
  `validate.py` needs `hcp1065_avg_tracts_nifti.zip` in the shared raw folder: it was only in another worktree's
  and was copied over (same pinned hash).

## White-matter tracts moved by half a voxel (desktop, 2026-11-18)

- Branch `fix/wm-half-voxel` (off `main` at `8ca4552`, after PR 25), in the worktree
  `.claude/worktrees/interesting-almeida-6ff762`. Pushed on 18 Nov at the user's word as pull request 26.
- What was wrong: `read_trk_gz` in `pipeline/build.py` read the HCP-1065 atlas's TrackVis files as nibabel does,
  from the corner of the first voxel; the files (DSI Studio's) give their points from its centre. Every white-matter
  tract was drawn (+0.5, +0.5, −0.5) mm from where the atlas has it (0.87 mm): the fault found on the HCP-YA files
  in D-008, below.
- Verified first (the user allowed the download): the atlas's own volumes of its tracts,
  `hcp1065_avg_tracts_nifti.zip` (3,372,106 bytes, the same GitHub release; a 0.5 mm grid; dated 2020, the streamline
  files 2023). Over the 68 files the section reads, the share of a file's points inside its own volume:
  - as nibabel reads them, 30.9 to 97.3 % (median 85.8 %);
  - moved by `voxel_to_rasmm[:3, :3] @ [0.5, 0.5, 0.5]` = (−0.5, −0.5, +0.5) mm, 97.80 to 99.99 % (median 99.90 %);
  - of 125 shifts (−1 to +1 mm in 0.5 mm steps on each axis) the half voxel is the best in 68 of 68 files, and a
    search in 0.1 mm steps along each axis peaks at exactly −0.5, −0.5, +0.5 mm in every file;
  - twelve files stay under 99 % (the thalamic radiations and the corticostriatal tracts, 97.8 to 98.7 %): why is
    not established;
  - the 2009b T1 cannot tell the two readings apart (median change of the mean T1 along a file −0.05 %), which is
    why `validate.py` never saw it.
- The fix (the user's choice: in the reader, before the midline cut): `read_trk` in `build.py` adds the half voxel;
  `read_trk_gz` returns its streamlines. 32 of the 36 tracts keep their streamlines and move by exactly
  (−0.5, −0.5, +0.5) mm. The four cut at x = 0 (`wm_cc`, `wm_ac`, `wm_scp`, `wm_mcp`) draw other streamlines: the
  cut now falls on the atlas's midline, so the pool of pieces changes (the corpus callosum's from 32,212 and 32,258
  to 32,202 and 32,211).
- Checks added: `fetch_sources.py` fetches and pins the volumes zip (`HCP1065_NIFTI_SHA256`, and the lock file);
  `validate.py` has `own-volume` (every file at 97 % or more, and better than without the half voxel): 566 of 566.
- **The fornix** (the user's choice, 18 November): with the half voxel a 2 mm shift raises the T1 along it by 6.5 %
  (4.1 % before; the limit is 5 %; every other tract is at 3 % or less). Its T1 rule is dropped (its check already
  said "brightness test not applied") and it is held to the Neudorfer 2020 fornix label only: a median 3.1 mm
  (left) and 3.9 mm (right) from it, against a tolerance of 4.0 mm, so **the right side has 0.1 mm to spare**. The
  dataset note, the Credits page and the slices pane say the fornix is the exception.
- Card figures are now pipeline code: `pipeline/wm_measure.py` writes `src/data/generated/wm-measured.json` (the
  optic radiation's loop, the ends of the medial lemniscus, reticulospinal tract, extreme capsule fasciculus and
  anterior commissure, the fornix against the label). They were measured by two scratch scripts before
  (`b4/or_loop.py`, `b4/ends.py`). The card texts in `src/tracts/content.ts` are written out (the browser tests
  import that file and cannot load JSON through it); `tests/unit/tracts.test.ts` holds every figure and named
  region to the JSON. What changed on the cards:
  - fornix: 2.8 and 3.7 mm are now 3.1 and 3.9 mm, and the closest shift is given for each side;
  - anterior commissure: the right ends' 78 % at the occipital pole is now 74 %, and the left's regions are named
    in their new order (occipital pole first). Of that, 79 to 74 is the half voxel; 78 to 79 is the template's pial
    surface, which the pipeline script uses in place of the cortex section's decimated meshes;
  - optic radiation: "about 30 mm from the midline" is now "29–31 mm"; the rest of the sentence holds;
  - the medial lemniscus's and the reticulospinal tract's sentences hold as they were.
- The brainstem's Sources page: the corticospinal tract inside the fitted pons and medulla is 99.4 % (was 99.3 %).
  `brainstem_build.py cst` is a new step that takes only that figure again (the fit came out identical to the cached
  one); then `brainstem_build.py finalize` (322 of 322). The README's figure there was stale (98.5 %) and is 99.4 %.
- How it was built, in this order: `build.py wm`, `wm_measure.py`, `compress.mjs wm`, `manifest.py`, `validate.py`,
  `brainstem_build.py cst`, `brainstem_build.py finalize`, `npm run build`. Before the change, `build.py wm` and
  `compress.mjs wm` gave all 36 shipped files byte for byte in this worktree, so the diff is the fix's own.
- Changed files: the 36 `public/assets/wm/*.glb`, `wm-manifest.json` (centroids, sizes, the four tracts' source
  counts, the note), `manifest.json` and `ATTRIBUTION.md` (the note, the changes made), `bs-manifest.json` (one
  figure), `NOTICE`, `README.md`, and `dist/`.
- Pipeline data: this worktree has its own `pipeline/data` (`raw`: links into the main checkout's, with the volumes
  zip beside them in `raw/hcp1065/`; `build`: `wm`, `report.json`, the brainstem's export and fit). The main
  checkout's raw folder does not have the volumes zip: `fetch_sources.py` fetches it, or copy it, before
  `validate.py` is run elsewhere.
- **Picture baselines to retake on the MacBook**: all 20 `tracts-*-desktop-darwin.png` and
  `brainstem-tracts-desktop-darwin.png` (the five of the colour change below are among them). The Linux copies are
  stale too and were left. The home page's `public/assets/home/tracts.webp` was not retaken.
- Not checked: the DBS section's tracts. They are Lead-DBS `.mat` files and do not come through this reader;
  whether any of those atlases carried the same half voxel when it was converted is not known.
- The verification's scripts and full table: `.claude/half-voxel-check/` in this worktree (ignored by git;
  `RESULTS.md` first).

## White-matter tract colours (desktop, 2026-11-17)

- Branch `fix/wm-mcp-colour` (off `main` at `4d58cf8`), pushed on 18 Nov as pull request 24 and merged that day
  (`main` = `a4a731f`).
- The middle cerebellar peduncle (`wmMCP`) and the corticospinal tract (`wmCST`) had the same light colour
  (`#0B847C`), and the reticulospinal tract (`wmRST`) was close to both (CIEDE2000 6.8; 2.5 under tritanopia). No
  white-matter group draws them together, but the brainstem section's "Tracts and deep nuclei" view does.
- The user's choice (17 Nov): `wmMCP` blue (`#0E81EC` light, `#9FD0FF` dark) and `wmRST` lavender (`#8978A9` light,
  `#A69CD4` dark); `wmCST` stays. Every pair of these with a tract drawn beside it in a checked view is now at 10 or
  more in normal vision and under the three simulated deficiencies (smallest: 10.3 light, 10.1 dark).
- Changed by hand in `src/data/palette.json` and in both copies of `wm-manifest.json` (the `colour` entries of `wm_mcp`
  and `wm_rst` only). The white-matter pipeline was not rerun; a later run reads the palette and writes the same values.
- `scripts/check-palette.ts` now lists the brainstem tracts view (`brainstem: tracts`).
  - `fix/d008-brainstem` added the same row with its four tracts: main was merged into that branch on 18 Nov and
    its longer row kept.
  - Its `bsStt` (violet) was 4.2 (light) and 5.2 (dark) from the new `wmMCP` under deuteranopia, and 6.4 from the new
    `wmRST` in the dark theme under protanopia: chosen again on that branch, a dark maroon (see D-008 below).
  - The new row also lists `wmML`/`wmSCP` at 9.0 (dark theme, protanopia). Both colours are as they were; not changed.
  - Not in the row: the deep nuclei drawn in the same view. In the dark theme the new `wmRST` is 7.5 from the dentate
    nucleus under deuteranopia.
  - The check leaves out the "all" groups. In "All posterior fossa tracts" the dark `wmRST` is 6.9 from `wmCPTP`
    under deuteranopia.
- **Picture baselines to retake on the MacBook** (`tests/e2e/smoke.spec.ts-snapshots/`, `*-desktop-darwin.png`):
  `tracts-fossa-loop`, `tracts-fossa-peduncles`, `tracts-fossa-brainstem`, `tracts-fossa-all` and `brainstem-tracts`.
  Delete each old PNG, run its test with `-u`, and look at the new image. The Linux copies of the same five are stale
  too and were left as they are.

## Audit fixes in progress (desktop, updated 2026-11-19)

- What is left of the audit, checked item by item on 2026-11-19: "The site audit: what is left" at the top of this file.
- The site audit of 10–11 Nov is on branch `audit/2026-11-10` (`audit/README.md`: findings, questions for an expert,
  a fix order). Batches 1–6 of its fixes are merged (`main` = `95b0b09`, 2026-11-13).
- The audit's decisions on the models were made one at a time with the user on branch `fix/surgical-views` and are
  merged (PR 11, `main` = `f140650`, 2026-11-15; then Dependabot's PR 7, `bcd1a12`).
- Now: B1, the DBS views review (audit A-001..A-003), on branch `fix/b1-dbs-views` (off `main` at `bcd1a12`) in the
  same worktree `.claude/worktrees/audit-fixes`. **Local commits only: not pushed, no pull request.** Push or open one
  only when the user asks.
  - A-001, the PD dyskinesia view (the user's choice, C = both):
    - A: the view is now "Stimulation-induced dyskinesia" (Tsuboi 2021: dorsal GPi and GPe, associative and
      SMA/premotor connectivity), a side effect with no target marker and no tract;
    - B: a new view, "Levodopa-induced dyskinesia" (`pd-lid`): GPi and STN with the ansa lenticularis (beneath the
      GPi) and the lenticular fasciculus (above the STN), no marker, no cortex; from Fan 2020 and Aquino 2019 (full
      texts), Krack 1998, D'Souza 2026 and Katayama 2006 (abstracts). D'Souza 2026's below-average zone (GPe, dorsal
      GPi) is also a line in the stimulation-induced view.
  - A-002, Hollunder 2024's dystonia and Tourette maps (all from subthalamic DBS), the user's choices:
    - Tourette: not drawn in the Tourette views (no STN target there); the Tics card says why;
    - generalized dystonia: shown with the STN, the alternative target, in the alternative look
      (`alternativeTracts`, and a new `alternativeVolumes` field for the sweet spot);
    - all four named ", STN DBS (Hollunder 2024)" and drawn in the STN's colour (`pipeline/config.py`, then
      `manifest.py`); their cards and S1's say so.
  - A-003, markers (the user's choices: relabel and add published targets; Horn 2022's printed peaks; keep the
    tremor hotspot and explain it):
    - centroids are badged "Nucleus centroid, not a surgical target" (card eyebrow "Nucleus centroid"); the lead tool
      says "marker", and says when its marker is a centroid;
    - new kind `publishedTarget` (`targets.ts`: printed AC-PC millimetres placed with `acpcToMni`): the Voa–Vop
      junction (Shimizu 2018, Horisawa 2019; focal hand dystonia only: Holmes tremor keeps the Vo centroid), the
      ANT–MTT junction (Schaper 2020; epilepsy), Guiot's indirect Vim target (Sammartino 2016; Holmes tremor,
      myoclonus-dystonia); each card says where it lies against the drawn nuclei (computed with the audit's mesh
      helpers: scratch `b1/a003/targets_check.py`);
    - the two Horn 2022 markers at the printed peaks (the maps' maxima lie within 1 to 2.5 mm);
    - the tremor hotspot keeps its place; its card says it is on or 1.5 mm outside the drawn Vim, inside the drawn
      Vo, 8 to 9 mm from Guiot's Vim target.
  - B1 is complete (A-001..A-003), and the STN is drawn whole by default (the user's request; `stn=z` asks for the
    zones). Pushed to `origin/fix/b1-dbs-views` (2026-11-15) at the user's word.
- B2, DBS statements and references (A-004, A-006..A-011, A-015, A-016), the user's choices: A-004 Liu 2014 in place
  of a meeting abstract; A-009 Voa pallidal, most of Vop cerebellar (Ilinsky 2018; the mesh is named "VLa (Morel),
  approximately Voa"); A-010 the Vim at 3/12 with the 2/12–3/12 range printed; A-011 the SNr as investigational
  context. The rest from the sources: Reich 2019's abstract (volume, not electrode position; no ansa lenticularis),
  Horisawa 2021's pilot for MRgFUS Vo thalamotomy, Sammartino 2016 for the pyramidal tract and lemniscus as the Vim's
  borders, the SWI, 7T FGATIR, MRgFUS preprint and epilepsy texts to their sources. The 52 original references are
  rebuilt from Europe PMC records with DOIs (barbe2018 and barrow had pointed to other papers); the References page
  lists only this section's datasets (107 references, was 197). The name labels' layout now tries the other
  direction and side before it drops a name (the SNr's move re-framed the Parkinson's view and hid "STN"). Local
  commit on `fix/b1-dbs-views`; pushed at the user's word.
- B4, the white-matter tract cards (B-006..B-010, MA-02..MA-04, MA-14), the user's choices, on the same branch:
  - the optic radiation keeps "Meyer's loop": rechecked at the user's question, the atlas bundle does have a shallow
    loop (41 % / 12 % of streamlines run > 5 mm forward of their thalamic end; front 44–46 mm behind the temporal
    pole); the audit's "no loop" was wrong. Its card says the loop is shallow and the bundle starts in the posterior
    thalamus, not at the lateral geniculate body;
  - medial lemniscus, reticulospinal tract, extreme capsule, anterior commissure: kept, each card says what the bundle
    connects (ends re-measured from the source files: scratch `b4/ends.py`);
  - the DRTT is two tracts, `wm_drtt` (crossed) and `wm_ndrtt` (uncrossed): `WmTract.keep`; split tracts draw from
    their own random stream and `replays` keeps the shared stream as it was, so no other tract changed (checked
    byte for byte);
  - the acoustic radiation is withdrawn (`withdrawn=True`: replayed, not written or listed; `C.WM_SHOWN`); its colour
    token is now `wmNDRTT`;
  - SLF I without the "dorsal SLF" alias, with the Wang 2016 / Komaitis 2020 dispute; the arcuate sentence (Duffau
    2008), the posterior corticostriatal tract (parietal and occipital), and "Brodmann areas the bundle touches"
    with Yeh 2022's caveat. Pushed at the user's word.
- B5, the skull base texts (C-001..C-011), the user's choices: meningioma shares "of all intracranial meningiomas" from
  papers that state it (Calvanese 2024, Cuellar-Hernandez 2021, Hammed 2021), petroclival Singh 2019's 5–11 % of
  posterior fossa ones; the foramen notes with vessels and neuraxis (Raut 2012, Kalthur 2023, Trimble 2023, Jeican
  2026; the foramen ovale from Triantafyllou 2025 and Kempa 2025, Khairnar 2013 removed); the jugular foramen's three
  compartments first (Katsuta 1997), the two parts after (Raut 2012); Koos by the brainstem (Koos 1998, sizes
  approximate), Knosp from Knosp 1993 and Micko 2015 with its invasion rates and the grade 3 row. From the sources:
  the carotid over, not through, the foramen lacerum (Muslu 2025); the sphenoid ostium with its paper's caveat and
  mean ± SD; the LSO and minipterional about equal at the carotid bifurcation (Mosteiro 2026's table). C-002 was
  already fixed (1eae262). C-009: `DEFINITION_EDITS` in `src/skullbase/index.ts` corrects shipped definitions in the
  front end (facial nerve; the callosomarginal artery's text withdrawn), so the pipeline files the user's endonasal
  work touches stay as they are. Pushed at the user's word.
- B6, the vascular and brainstem tables (D-003..D-007), the user's choices: Hunt and Hess in its fuller wording
  (Patel 2021, Marcolini 2019: a cranial nerve palsy stays grade 2); modified Fisher thin / thick, the footnote
  quoting Claassen 2001's thick clot and both-ventricle blood (Frontera 2006's full text not read); Spetzler–Martin's
  drainage "superficial only" / "any deep", Hofman 2018's rule kept as one series' on the card; Spetzler–Ponce "for
  cerebral AVMs" (Spetzler 2011's abstract); the brainstem's "Supratrigeminal zone (Cavalheiro 2015)" (renamed in
  `brainstem_build.py` and in `bs-zones.json` / `bs-manifest.json` by the same string), the Cavalcanti line replaced
  by Al-Afif 2026's other use of the name. Pushed at the user's word.
- B7, the spine texts (E-002, E-005..E-011), the user's choices:
  - each root's picture in radiculopathy first: L1–S1 from Bateman 2025's Table 1 (pain, sensory loss, weakness,
    reflex), C4–T1 from Hasan 2025's Table 3 (`RADICULOPATHY`). The ISNCSCI key muscle and sensory point follow under
    their own heading; the "Reflexes: to be added" placeholder is gone. Root cards show both, cervical and T1 too;
  - a central herniation on the level card as well as in the drilling tool (`herniaZones`, `zoneRoot`; links
    `les=…central…`). At a lumbar disc it names the cauda equina in the dural sac and cites Aduri 2026 on cauda equina
    syndrome. A lumbar paracentral extrusion migrated up past the disc's upper margin also names the exiting root
    (`migratedToExiting`; Ikuta 2013, Ahn 2022's grades), with how far the drawn fragment pushes it;
  - craniocervical limits: ADI under 3 mm in adults and 5 mm in children (Li 2025, Yang 2014); PADI under 14 mm
    predicts paralysis (Yang 2014), the unverifiable 19 mm sentence dropped; Harris's 12 mm for BDI and BAI with
    WFNS 2020's note on poor reader agreement (Alves 2020); the clivus–canal angle's sex difference and Botelho
    2013's controls against basilar invagination. Chamberlain and McGregor were not added (the CT here does not reach
    the hard palate);
  - published pedicle columns: thoracic shows the median of the study means and names the study at each end, with
    the material and sign notes (Singh 2011: negative = pointing outwards); C7 width and height from Chanplakorn
    2014's outer measures (read by `spine_published.py`), Jiang 2024's screw path in the statement, the earlier
    studies' unsigned sagittal angles dropped.
  Ten references added to `pipeline/sources/citations.json` and `REF_KEYS` (`spine_build.py refs`, no rebuild).
  Pushed at the user's word with B1–B7 opened as one pull request (`fix/b1-dbs-views` → `main`, 2026-11-15).
  PR 12 merged (2026-11-15) once the CI checks passed: `main` now requires the jobs `checks` and `browser`, and the
  repository allows auto-merge (both set at the user's request).
- A-013, stimulation side effects (the roadmap's next item), the user's choices, on `fix/a013-side-effects`:
  `src/data/sideeffects.ts` gives a "Stimulation side effects" block on the STN, GPi, Vim and PSA cards: what the
  patient has, the structure current is thought to reach and its direction from the target, a link to it where it is
  drawn (corticospinal tract for the internal capsule, medial lemniscus, optic tract, red nucleus, DRTT). Structures
  with no mesh here (third-nerve fibres, the hypothalamus, the sensory thalamus, frontal eye field fibres) are named
  and said to be not drawn. Sources, full text: Koeglsperger 2019 (STN, GPi, Vim) and Kim 2021 (Vim and PSA rates,
  93 patients). The four landmark cards gained a line each on what current reaching them does. ANT keeps SANTE's
  caveat. Pushed with its own pull request at the user's word (2026-11-16), set to merge once the checks pass.
- A-014, the circuits explained (the user's choices: a paragraph and a schematic per circuit; the basal ganglia, tremor
  and Papez circuits; both misleading texts fixed), on `fix/a014-circuits` (made on top of A-013):
  `src/data/circuits.ts` holds three circuits (nodes, connections, sourced sentences) and which indication shows which
  (`CIRCUITS_FOR`: Holmes both tremor and basal ganglia; epilepsy Papez); `src/ui/circuit.ts` draws each as an SVG on the
  indication's card, a box or arrow standing for a drawn structure or tract being a button that opens its card; a
  dashed box is not drawn. Excitatory / inhibitory only where the sources give it (basal ganglia: Galvan 2015, Chiken
  2016); the PD rate-model sentence on PD alone. Tremor: Gallay 2008, Akram 2018, Coenen 2020; Papez: Senova 2020,
  Schaper 2020 (now open in PMC), Piper 2022. Fixed: the Vim, dentate, non-decussating DRTT and hyperdirect cards (the
  drawn tract ends mostly in pre-SMA/SMA); "hyperdirect" defined in PD's "Why here" (CORRECTED in content.test.ts).
  A layout test checks every box lies inside its drawing, apart from the others, and every arrow runs edge to edge.
  Merged with its own pull request (PR 14) at the user's word (2026-11-16).
- A-012, regulatory status (the user's choices: a line on each indication card and a table on the References page;
  the EU by disease from the reviews; "Not an approved indication" where no record names it; a note on responsive
  neurostimulation on the epilepsy card), on `fix/a012-regulatory`: `src/data/regulatory.ts`
  gives each indication rows per target, US and EU, with the date checked (`REGULATORY_CHECKED`, 16 November 2026).
  US from the FDA's records (P960009 and its supplements S007, S229, S219, S482; H020007; P140009; P150031; P100026),
  read through openFDA (api.fda.gov) and accessdata.fda.gov (which sometimes shows a "please wait" page: not
  bypassed). EU from Amon 2017 (CE marks per device, by disease) and Frey 2022. Note: the FDA approved bilateral GPi
  for primary dystonia on 22 November 2025 (S482); before that dystonia had the 2003 exemption only. The status
  needs re-checking now and then: change the date when you do. Merged with its own pull request (PR 15) at the
  user's word (2026-11-16).
- The spine's small items, E-012 to E-018 (the user's choices: C5 palsy by operation; a sourced statement on thoracic
  cards, no tool; published chords added and the measured ones said to be longer; abstract-only references marked), on
  `fix/spine-e012-e018` (made on top of A-012):
  - E-012: `ACDF_STATEMENTS.nerves` gives C5 palsy by operation (Muthu 2026: 4% anterior, 6% laminoplasty, 10%
    laminectomy and fusion), no longer "4.6–10%" as an injury of the anterior approach.
  - E-013: a reference checked only against its abstract says so after its citation (`ACCESS_NOTES` in
    `pipeline/spine_build.py`; `python pipeline/spine_build.py refs` refreshes the manifest's references without a
    rebuild). Eleven say "not open access"; Valenzuela 2026, Rupp 2021 and Fardon 2014 have their own notes. Tudose
    2026 is open at Springer and was read there. The publishers' pages of Fardon 2014 and Valenzuela 2026, and PubMed
    Central for Rupp 2021, showed bot checks or refused: not passed. The breach grades' millimetre bands are credited
    to Miyamoto 2025, which gives them.
  - E-014: Zindrick 1987 (cited nowhere) is gone; Fardon 2014 is cited at the herniation terms, as Eslami 2026 quotes
    it. The chord row has published values, read from the papers' tables by `pipeline/spine_published.py`: thoracic
    screw path length (Soh 2021, MRI), lumbar chord (Arockiaraj 2025, CT). The chords measured on this CT are longer
    (lumbar by 12 to 19 mm than the mean): `STATEMENTS.publishedChord` said so and that the reason was not
    established. Looked into on 17 November 2026: see "The pedicle chord" below.
  - E-015: the Sources page calls a link what it is (DOI, PDF, Web page); the AO Surgery Reference's two pages are two
    references (`aosurgeryref`, `aosurgeryrefpedicle`).
  - E-016: the corridor's width, the hinge's remaining bone and the caps on the C2 screws' start lengths say they are
    drawing choices.
  - E-017: ACDF, JOA and ISNCSCI written out; "far lateral" is the lateral zone's one name, the others given beside
    it; the prevertebral muscles' card names the longus colli (Liu 2017).
  - E-018: each thoracic card has "Disc herniation at …": the cord in the dural sac, the root leaving at that disc,
    and `HERNIA_STATEMENTS.thoracic` (Yurtluk 2025, Corazzelli 2024, Hamid 2023, Khan 2026).
  - A unit test checks that every listed spine reference is cited by some statement.
  - Seen on the way: the dev preview answered a mesh's address with the page itself after a rebuild had rewritten the
    file (a "could not be loaded" notice for the L4 vertebra); restarting the dev server cleared it.
  Merged with its own pull request (PR 16) at the user's word (2026-11-16).
- C-019, what the cavernous sinus triangles hold (the user's choices: an open review's list for all ten, plus what the
  five anterior ones show from three routes; on each triangle's card and in the view's text; the hypoglossal canal as
  the limit of the condylar drilling, with stability), on `fix/c019-triangles` (made on top of the spine branch):
  `TRIANGLES` in `src/skullbase/approaches.ts`, keyed by the end of the triangle's structure id (`tb_triangle_<key>`
  on the CT, `sb_triangle_<key>` on Z-Anatomy), each with `holds` (Chavez-Herrera 2023, with Drazin 2017 where named)
  and, for the anterior five, `byRoute` (Corvino 2023, Table 1). The view's text gains "What each triangle holds" and
  "The anterior triangles by route"; a triangle's card shows "Contents" in place of "Z-Anatomy ships no definition".
  The far lateral text names the hypoglossal canal as the anterior limit of the condylar drilling and what drilling
  half or more costs (Luzzi 2022, Payman 2022, Pai 2018). Front end only: `pipeline/skullbase_build.py` is untouched.
  Merged with its own pull request (PR 17) at the user's word (2026-11-16).
- D-009, the ventricles' additions (the user's choices: the ETV Success Score as a table; Frazier's point with a
  marker on the skull; Keen's point left out), on `fix/d009-ventricles` (made on top of the triangles branch):
  - The ETV Success Score (`ETV_SCORE` in `src/ventricles/content.ts`, shown on the endoscopic view's card): what it
    is from Kulkarni 2009's abstract (not open access, marked so on the Sources page), the points from Krause 2024's
    Table 1, which reprints them. A table, not a calculator. The table sums to at most 90 (Krause's caption says 0 to
    100; the page gives the table's own sum).
  - Frazier's point: `access_landmarks()` in `pipeline/ventricles_build.py` adds `lm_inion` and `lm_frazier_r/l` to
    `ve-landmarks.json`; `ventricles_build.py landmarks` takes them again without a rebuild (run here; no mesh
    changed). The inion is the fitted model's external occipital protuberance on this CT's outer table at the
    midline: this skull's own protuberance stands out about 1 mm, 3 to 4 mm lower (probed, scripts in the session's
    scratch folder only). Frazier's point is 60 mm up the outer table and 35 mm from the midline; the build fails if
    it does not land on the parietal bone (Kara 2026: through the parietal bone above the lambdoid suture). The
    catheter view marks both on the catheter's side; no catheter is drawn from Frazier's point.
  - **Keen's point is not placed, and not described**: it is defined from the pinna, and this CT's field ends at
    the scalp above the ear (seen on axial and coronal slices through the ear). The user said to skip it.
  - With all labels on, the ventricles section now names its skull landmarks on screen (it named none before).
    The access view's picture baseline gains two markers, drawn through the skull like the others.
  - The third ventricle's roof and other walls (Azab 2014, da Silva 2024, both already cited) and the temporal
    horn's walls (Kucukyuruk 2012); whom Chen 2025's percentages come from, above them on the result card.
  Merged with its own pull request (PR 18) at the user's word (2026-11-16).
- D-010, what is known of lesions that have not bled (the user's choices: ARUBA with its final follow-up and the
  pooled natural history for AVMs; ISUIA and PHASES for aneurysms; not the Scottish cohort, not UCAS Japan), on
  `fix/d010-vascular-unruptured` (made on top of the ventricles branch): two tables in `src/vascular/grading.ts`,
  `ISUIA` (under a new heading "Unruptured aneurysms") and `ARUBA` (after the AVM grades), each with its notes; the
  supplementary grade now cites its own paper (Lawton 2010), whose series stands beside Helsinki's in the outcome
  table. Read in full: Lawton 2010 and Mohr 2014, as authors' manuscripts through NCBI's BioC service
  (`https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/PMCxxxx/unicode`: it serves manuscripts
  that Europe PMC's full-text XML refuses, and it rate-limits). Abstracts only, and marked so: Mohr 2020, Kim 2014
  (its manuscript is in PubMed Central but neither service gave it), Wiebers 2003, Greving 2014. ISUIA's rates are
  its abstract's; PubMed's copy has lost their decimal points, and two open papers that quote them (Golshani 2010,
  Chen 2018) give them as on the page. PHASES has no points table: the abstract does not give the points.
  Merged with its own pull request (PR 19) at the user's word (2026-11-16).
- The pedicle chord (17 November 2026; the user's choices: the chord in the axial plane only; the two papers'
  figures downloaded to see their landmarks), on `fix/spine-pedicle-chord`:
  - What was wrong: nothing in the tracing (the line stays in bone, its ends lie on the cortex, the scale is right),
    but the chord ran along the fitted axis in three dimensions, which in the lumbar spine tilts 3 to 17° towards
    the superior articular process. The two studies beside it measure on one axial image (Arockiaraj 2025 and Soh
    2021, each paper's Figure 1: from the dorsal cortex along the pedicle's axis to the front of the body).
  - `pedicle()` in `pipeline/spine_screw.py` now gives `chord` in the vertebra's own axial plane (parallel to the
    upper endplate, through the isthmus centre, at the measured transverse angle, the one run of bone on that line:
    no gap bridged), `chordBand` (the shortest and longest chord of the same line up to 2 mm lower and higher) and
    `axisChord` (the old length along the axis: the thoracic anatomic start's path, no longer on the card). The
    screw data was rebuilt in full; no `screw_*.bin.gz` changed, only `spine-screw.json`.
  - On this CT the lumbar chord is now 2 to 11 mm above the published mean (it was 12 to 19), the thoracic one from
    2 mm below to 11 mm above. What remains is one person against two populations' means, and the height of the
    line: behind a lumbar pedicle the dorsal cortex is steep (about 1 mm of chord per mm of height at L1 to L3,
    where the published mean is reached 4 to 7 mm or more below the pedicle's centre: from the analysis done for
    this, not in the shipped data). Neither paper says at which height of the pedicle its image lay. The card gives each level's band and `STATEMENTS.publishedChord` says all this.
  - The figure packages are in `pipeline/data/raw/papers/figures/<PMCID>/` (git-ignored), from Europe PMC's API
    (`.../rest/<PMCID>/supplementaryFiles?includeInlineImage=true`); Europe PMC's website showed a bot check for the
    same pictures, which was not passed.
  Merged with its own pull request (PR 20) at the user's word (2026-11-17).
- AP-08, structures the surgical views' texts name and their openings reach but the views did not draw (17 November
  2026; the user's choices, made on the audit's reachable shares for the default model), on
  `fix/ap08-approach-structures`. Front end only: names added to the views' `context` lists in
  `src/skullbase/approaches.ts` (a name there is all a view needs; v1 through `V1_NAMES` and `V1_ABSENT`).
  - Pterional, lateral supraorbital and orbitozygomatic (`BEYOND`): optic chiasm, pituitary stalk, both communicating
    arteries, basilar artery (one mesh: the whole trunk is drawn for its tip).
  - Orbitozygomatic only: posterior cerebral artery (P1 to P2), superior cerebellar artery, trochlear nerve. Not in the
    other two, where 5% and 2% of P1 are reachable.
  - Pterional: the olfactory nerve (the supraorbital view had it). Retrosigmoid: hypoglossal nerve, superior petrosal
    sinus, trochlear nerve. Kawase: oculomotor and trochlear nerves. Far lateral: anterior spinal artery (from the
    audit's table for that view, not AP-08's summary).
  - The three anterolateral summaries say these are drawn deeper in and to turn the view to find them: most do not
    show from the opening camera.
  - v1 (Z-Anatomy) gets the same where it has the structure: no pituitary stalk; the posterior cerebral artery whole.
    **Told to the user:** on v1 the audit found little of some of these reachable (basilar tip 3%, 1% and 15% through
    the pterional, orbitozygomatic and supraorbital openings; superior cerebellar artery 12% through the
    orbitozygomatic; trochlear nerve 2% through the retrosigmoid); they are drawn there all the same, as on v3
    (the user: fine as it is).
  - The anterior spinal artery is cut where the medulla is cut (the user's word, once the far lateral view drew it:
    it ran on into empty space, 5.5 and 9.0 mm past the cut on v3, 2.0 mm on v1; the models have no spinal cord).
    `pipeline/vessel_end.py` finds the medulla's cut end as a plane and cuts the tube there, with a cap; v3 through
    `skullbase_v3_clearance.py` (in the full run, and alone as `skullbase_v3_clearance.py ends`), v1 through the new
    `skullbase_v1_ends.py`. Each was run alone, the one file compressed (`compress.mjs <kind> <file>`) and the
    section's `finalize` run (v3 816 of 816 checks, v1 648 of 648): only the two artery files, their manifest entries
    (size, centroid, card text) and the modification records changed. Run again, both change nothing.
  Merged with its own pull request (PR 21) at the user's word (2026-11-17).
- The subtemporal view (17 November 2026; the roadmap's last surgical view; the user's choices: Nakov's 5 × 5 cm
  flap over the zygomatic root, the temporal lobe's lift as a slider, both models), on `feat/subtemporal-view`:
  - The cut: `subtemporal()` in `pipeline/skullbase_v3_approach.py`. The zygomatic arch's root is found on the skull
    from the side (`zygomatic_root`: y = 2.0 mm on v3, 1.0 on v1); the flap is 50 × 50 mm centred on it, its base at
    the tegmen's level, kept to bone that lies on the cranial cavity and to the temporal, sphenoid and parietal
    bones (9.9 ml on v3, 11.0 ml on v1, where the thin bone beside the flap goes with it, a rim of the frontal bone
    among it).
  - The slider: `temporal_lobe_shape()` in `pipeline/skullbase_v3.py` writes `br_temporal_lobe__subtemporal`, a copy
    of the lobe for this view only (`forView`, `replaces`) with one morph target, `subtemporal` (15 mm, span 16,
    fall 18, none within 8 mm of the midline: the Kawase view's values). **No brain step was rerun**: v1's brain step
    does not give the same cortex twice on the desktop, and a target on a view-only copy leaves every other file as
    it was. The lift's numbers go into the approach's `measured` (both models' `*-approaches.json`), which the
    slider's note reads.
  - How it was built, on each model: `skullbase_v3_approach.py only subtemporal` (v1: with `SB_PROFILE=v1`), then
    `skullbase_v3.py approaches` (v1: `skullbase_v1.py approaches`), `compress.mjs <kind> <the six new files>`,
    `finalize` (v3 839 of 839 checks, v1 664 of 664). The approaches step puts the approach items at the end of the
    manifest and, on v1, writes six pterional and orbitozygomatic bone entries' centroids from `approach.json`,
    whose meshes are newer than the shipped files: the manifests were put back in their committed order with the
    new items after the Kawase view's, and those six entries kept as committed. The manifests' diffs are additions
    only; no shipped file other than the twelve new ones changed.
  - Front end: the view's entry and five references in `src/skullbase/approaches.ts` (full texts read, but
    Choque-Velasquez 2018c: a video article's abstract, marked so), `V1_TEXT.subtemporal` (Z-Anatomy's tentorium
    added, its insula left out as in the Kawase view, no vein of Labbé), `MORPH_PARAMS.subtemporal = 'st'`, the
    slider's label and note in `MORPH_UI`, a camera preset `subtemporalLow` (from the side, a little behind and
    below, along the floor: from above the floor hides the incisura, from lower the arch and the mastoid stand in
    the way; chosen by eye on both models).
  - Tests: the view is covered in `tests/unit/skullbase.test.ts` and `tests/e2e/audit-fixes.spec.ts`, not in
    `smoke.spec.ts` (the user's uncommitted work touches that file).
  Merged with its own pull request (PR 22) at the user's word (2026-11-17; `main` = `4d58cf8`). One of its two
  browser runs failed on a test that depends on timing ("a link that opens with a selection shows the card from its
  top"); the failed job was run again and passed. That test is steadied on `fix/reveal-card-settles` (PR 23, merged
  18 Nov).
- D-008, the brainstem (17 and 18 November 2026; the user's choices: the four tracts from Yeh's HCP-YA atlas, drawn
  "tract like" as the others are; the trigeminal nuclei said to be not modelled, with sourced text; the nuclei shared
  between nerves), on `fix/d008-brainstem` (off `09e12d2`); merged as PR 25 (below).
  - Tracts: the medial longitudinal fasciculus, the central tegmental tract, the spinothalamic tract and the lateral
    lemniscus (`bs_t_mlf`, `bs_t_ctt`, `bs_t_stt`, `bs_t_ll`), each the HCP-YA (HCP842) atlas's own streamlines,
    drawn like the white-matter section's tracts (`type: 'tract'`, line GLBs). First built as the surfaces of the
    atlas's volumes (commit `cb7e236`); the user then asked for streamlines, and allowed the download.
    HCP-1065, the white-matter section's atlas, has none of the four, and neither has Z-Anatomy.
  - The data, both CC BY-SA 4.0 with the HCP data use terms, both pinned in `fetch_sources.py` (**copy or fetch them
    on the MacBook before building**):
    - the streamline files, eight `*.trk.gz` (298 KB) in `pipeline/data/raw/hcp842/tracks/`, from the atlas author's
      shared OneDrive folder at the University of Pittsburgh, which the atlas's page links
      (brain.labsolver.org/hcp_trk_atlas.html). The folder serves a visitor's session: `fetch_hcpya_tracks` opens
      the share link first (it sets a cookie), then asks for each file by its path. Zenodo has no streamline files.
    - the volumes of the same tracts, eight NIfTI files in `pipeline/data/raw/hcp842/` (Zenodo
      10.5281/zenodo.3627772): now only what the streamline files are checked against.
  - **The streamline files' coordinates.** nibabel reads a TrackVis file's points from the corner of the first
    voxel; these files (DSI Studio's) give them from its centre. `hcp_streamlines` moves every point by half a voxel
    ((−0.5, −0.5, +0.5) mm). So read, 99.9 % or more of each bundle's points in the atlas's grid lie in the atlas's
    own volume of the tract (`inOwnVolumeShare`, held to 0.99 by `validate` and the schema); as nibabel reads them,
    67 to 95 % (`cornerReadShare`). `build.py`'s `read_trk_gz` read the HCP-1065 files of the white-matter section
    the same uncorrected way: **checked on 18 November and found to be so; fixed on `fix/wm-half-voxel`** (see
    "White-matter tracts moved by half a voxel" at the top of this file).
  - Streamlines drawn (left / right; all the atlas has but those shorter than 10 mm, which are single points or a
    millimetre long): MLF 10 / 9, CTT 15 / 21, STT 195 / 199, LL 54 / 43 (its left file holds 76). Resampled to 1 mm.
  - The atlas is in ICBM-152 space as FSL's FA template has it, not on ICBM 2009b; its grid ends at z = −50.5 mm
    (about where this model's pons meets its medulla) and the streamlines end there, the spinothalamic tract's at
    −52.8 mm. They are drawn where the atlas has them, **without a shift**. `tract_fit` in `brainstem_build.py`
    measures each side on the streamlines' points and writes `fit.tracts` to the manifest; the cards, the Sources
    page and the README print those figures. Inside the fitted brainstem, of the length at its levels (left /
    right): MLF 98 % / 96 %, CTT 92 % / 95 %, STT 91 % / 85 %, LL 76 % / 59 %; fluid on the T2 template: 0 % / 10 %,
    2 % / 0 %, 2 % / 13 %, 22 % / 47 %. **The right lateral lemniscus fits worst** (told to the user).
    - Shifts were tried twice, scratch only (on the volumes, then on the streamlines, ±3 mm): no sideways shift
      helps both sides (each side wants to move towards the midline), and the fluid share only falls steadily as
      the tracts are moved forwards and down into the bulk, to the search's edge, (−0.5, +3, −3) mm. That is not a
      registration, so none is applied.
    - An offset between the two atlases' spaces was then looked for in tracts both have (the user's choice, 18
      November; scratch only): HCP842's medial lemniscus and reticulospinal tract (`ML_L/R.trk.gz`,
      `RST_L/R.trk.gz` from the same folder, 214 KB, downloaded with the user's leave, kept in the scratchpad, not
      in the raw data) against HCP-1065's, both read with the half voxel; per 2 mm level from z = −49 to −9 mm, the
      median x and y of each bundle, HCP-1065 minus HCP842. **They do not agree, so nothing is shifted.** Medians
      over the levels: lemniscus left (−3.1, −1.5) and right (+1.4, −1.7) mm, reticulospinal tract left (+2.2, −3.0)
      and right (−4.0, −3.1) mm. Sideways the two sides differ in sign and the two tracts from each other (HCP-1065's
      lemniscus lies up to 5 mm further from the midline in the lower pons, its reticulospinal tract up to 6 mm
      nearer it): the bundles are drawn differently in the two atlases. Front to back all four medians put HCP-1065
      1.5 to 3 mm behind HCP842, but by level the difference runs from +1.7 to −5.8 mm, HCP-1065's lemniscus is 4 to
      6 mm deep there against HCP842's 2 mm, and moving the four tracts back by 1.5 to 3 mm raises their mean fluid
      share on the T2 template from 12 % to 29 to 41 % (forwards by 2 mm: 7 %).
  - How it was built: `brainstem_build.py tracts` (a step of its own: the four tracts and the shared nuclei's lists
    into the manifest as built, nothing else), `compress.mjs brainstem bs_t_mlf.glb bs_t_ctt.glb bs_t_stt.glb
    bs_t_ll.glb`, `brainstem_build.py finalize` (322 of 322 checks). Against `main`, the manifest's diff is
    additions only. **Do not run the full `brainstem_build.py` on the desktop for this**: it rewrites seven
    arousal-network files and four of their centroids with small differences. The three steps repeat: run again,
    the four files come out byte for byte the same. (The session's permission check refused the build script twice
    on 17 November; the user ran the steps themself, and later runs went through.)
  - Views: the four are in "Tracts and deep nuclei" with the HCP-1065 tracts. The fasciculus is also in the floor
    view's set, but under a solid surface none of the section's own tracts is drawn (`bsPlan`): the parts of the
    atlas's fasciculus outside the fitted floor showed on it. The floor view's card lists what lies under the
    surface; choosing one (a nucleus too) draws the surface as a shell (`liesInside`; the user: "See through is
    great"), and an entry zone chosen there puts the solid surface back.
  - A chosen tract fades the other tracts to a quarter of their opacity, whatever the viewer's "Fade the rest"
    setting, in every section that draws tracts: the brainstem, DBS and white-matter sections (the user's requests
    of 18 November, on seeing the lateral lemniscus among the others; asked for one section after the other). It is
    the viewer's own rule (`Viewer.restyle`: the selection is a structure of type `tract`), not a switch of the
    plans. Meshes are left as they are unless the setting is on. For the DBS section a few lines of the legend test
    in `tests/e2e/smoke.spec.ts` changed (near line 240; the user's uncommitted work in the main checkout adds a
    test near line 639 of that file, in another place).
  - Cards: a tract card has sourced text, published measurements (Li 2021 for the fasciculus) and the measured fit;
    the trigeminal nerve's card has `NUCLEI_NOT_MODELLED`; the nucleus ambiguus (IX, X, XI) and the nucleus of the
    solitary tract (VII, IX, X) carry `cranialNerves` in the manifest and a sourced sentence per nerve
    (`SHARED_NUCLEI`), and each of those nerves' cards lists them. Ten new references in
    `src/brainstem/references.ts`, each read in full text (Yeh 2018 as its author manuscript, through NCBI's BioC
    service: Europe PMC's full text gave an error).
  - Colours: `bsMlf`, `bsCtt`, `bsStt`, `bsLl`. `bsStt` is a dark maroon (`#422428` light, `#95505A` dark; the user
    likes it), chosen to hold against the white-matter colours both as they are on `main` and as PR 24 makes them
    (`wmMCP` blue, `wmRST` lavender): 10 or more (CIEDE2000) from every tract in the view, in normal vision and
    under the three simulated deficiencies. The violet first chosen was 4 to 5 from PR 24's `wmMCP`. Three pairs
    stay under 10, all the lateral lemniscus's red in the light theme: 8.5 and 8.3 from `wmICP` and `wmDRTT`
    (protanopia), 8.2 from `wmCBT` (deuteranopia). PR 24 was merged on 18 Nov and `main` merged into this branch:
    of the two `brainstem: tracts` rows in `scripts/check-palette.ts` this branch's longer one is kept.
  - Tests: `tests/unit/brainstem.test.ts` and one test in `tests/e2e/audit-fixes.spec.ts`. On the MacBook, retake
    `brainstem-tracts-desktop-darwin.png` (the view has four new tracts and legend rows); the floor view's picture
    does not change.
  - Not done, by the user's choice: the arterial territories (text only was offered).
- D-008 was merged with its own pull request (PR 25) at the user's word (2026-11-18; `main` = `8ca4552`).
- B-007, where the white-matter tracts end on the cortex (18 and 19 November 2026; the user's choices: the tract
  cards show the measured ends only, replacing the published Brodmann table; patches of cortex in 3D; the cortex
  section's label cards list the tracts that end there), on `feat/b007-tract-ends` (off `8ca4552`). **Local
  commit only: not pushed, no pull request.**
  - Pipeline: `pipeline/wm_ends.py` (its docstring states the rule), then `compress.mjs wm-ends`, then
    `wm_ends.py finalize` (591 checks). It reads every streamline of each HCP-1065 bundle with `build.py`'s
    `read_trk_gz` and the cortex section's built surface (`pipeline/data/build/cortex/ctx_*.glb`), and writes
    `src/data/generated/wm-ends.json` and 32 patches in `public/assets/wm-ends/` (0.6 MB; none for the fornix and
    the three cerebellar peduncles). Run again it writes the same files. **Rerun it** after a cortex rebuild, or
    when `build.py`'s `read_trk_gz` changes. It was run again after PR 26 (the half voxel) was merged into this
    branch, with the outside limit raised from 1.0 to 1.5 mm (below): against the first figures, an end's share at
    the cortex changed by up to 14 points (the left cingulum's front end, 85 % to 99 %), an area's share by up to 17
    (the left uncinate's front end on the H-shaped orbital sulci, 42 % to 59 %), and six ends' first area changed.
  - The rule: a bundle's streamlines turned the same way round (its main direction; a midline bundle left to
    right), so it has two named ends; an end is at the cortex within 5 mm of the surface, not more than
    1.5 mm outside it (keeps the cerebellar peduncles' ends, which lie just outside the occipital and temporal base,
    out; at 1.0 mm, first used, ends on gyral crowns just outside the surface were lost)
    and not on the medial wall; areas with 5 % or more of an end's cortical ends are listed. The patch: the counts
    spread over the surface, the densest part holding 80 % of a hemisphere's cortical ends.
  - Front end: `src/data/ends.ts` (shared: `WM_ENDS`, `areaName`, `END_PATCHES`, `endsOn`); the tract card's
    "Where its streamlines end (measured)" with the areas linked to the cortex section and three sourced caveats
    (`ENDS_CAVEATS`: Schilling 2018 and Maier-Hein 2017, both read in full text; Yeh 2022); the patch drawn with a
    chosen tract (a parcel of the plan, its colour the tract's); the cortex label card's "Tracts whose streamlines
    end here (measured)". A tracts link with a tract but no group opens a group that holds it; a cortex link with a
    label but no view opens a view that shows it.
  - `src/data/generated/wm-connectome.json` (the published table) was still written by `build.py` then; removed
    with roadmap item 5 below.
  - `tests/e2e/smoke.spec.ts`: two lines of the tract-card test changed (near line 455); the
    user's uncommitted work in the main checkout adds a test near line 639 of that file.
  - Licence of the patches, as written (the user to confirm): GPL-3.0, non-commercial, like the cortex surface they
    are cut from; where they lie comes from the HCP-1065 atlas (CC BY-SA 4.0, HCP terms).
  - On the MacBook: no picture baseline shows a selected tract, so none should change.
- B-007 was merged with its own pull request (PR 27) at the user's word (2026-11-18).
- Roadmap features (19 November 2026; the user: "Let's do the first seven, start with first"): figure export, a
  citation panel, isolate and per-structure opacity, MRI slices in the cortex section, removing the unused
  `wm-connectome.json`, seeding `skullbase_v1_brain.py`, the mesh checks in the unit tests. On
  `feat/figure-export` (off `1772aed`), one commit each. Merged as PR 28 at the user's word (2026-11-19, `d85092d`).
  - 1, figure export: "Save image" in every section's toolbar opens a dialog (`src/ui/figure.ts`; the user's
    choices: a box to choose what to show, the size each time, the licences in full by default or short). The view
    is drawn again at the chosen scale (`Viewer.capture`, `maxCaptureScale`; the selection outline scaled with it,
    tract lines keep their thickness relative to the view), then the labels, their leaders and the compass are drawn
    from where they are on screen, the legend beside it and the caption under it. `Viewer.drawnCredits` lists the
    source and licence of every structure drawn; over MRI slices the McGill notice is added. The dialog floats over
    the page (inside the stage it was cut by the stage's edge and drawn under the compass). Tests: two in
    `audit-fixes.spec.ts` (the dialog, a PNG's size, every section including the endoscopic view and slices),
    `tests/unit/figure.test.ts`. The toolbar has one more button: **the macOS picture baselines of the stages
    (`*-desktop-darwin.png`) all change** and need retaking on the MacBook.
  - 2, citation panel (the user's choices: at the foot of the panel; an option in Save image; a Copy all button):
    `src/ui/citations.ts`. `citationPanel(panel)` in every atlas page keeps a folded "Sources for this view (n)" as
    the last child of the panel's visible tab: a MutationObserver on the panel redraws it after the page redraws its
    cards (a timeout, not a frame), from the tab's `a.src` links (`refLinksFrom` gives each the full citation as its
    title). `citedInView()` serves Save image's new "References cited in the cards" option (off by default).
    Tests: one browser test (count, sort, Copy all through the clipboard, a change of tract, the Layers tab, the DBS
    section, the Save image option), a unit test of the caption's reference lines.
  - 3, isolate and per-structure opacity (the user's choices: a bar on the 3D view; "Show only this" hides all but
    the structure; the opacity in the link): `src/ui/structurebar.ts`, installed by every page after its viewer.
    `ViewState.opacity` (a structure's own 0..1), applied in `Viewer.restyle` after the selection's own look (a
    selected structure can be made see-through), to markers too; `encodeOpacity` / `decodeOpacity` in
    `src/viewer/scene.ts`, called beside the hidden list in all eight state modules (`sop`). `Viewer.shownIds`
    (meshes, lines and markers drawn), `nameOf`, `onApply` (the bar follows each applied state). The pages clear
    the opacities where they clear the hidden list (a change of view). Tests: a unit test of the link (three
    sections), a browser test (slider, reload, Show only this and back, Fade the rest, a view change, the tracts).
  - 4, MRI slices in the cortex section (the user's choices: hidden over the inflated surface; all off by default):
    a Slices tab (`buildSlicesPane`, as in the white-matter section); the cortex catalogue gets the DBS section's
    volumes (`src/cortex/scene.ts`); the cortex links keep `ax`/`co`/`sa`/`seq`; `Viewer.updateClip` draws no slice
    plane while `inflate` > 0 (only the cortex section sets it); the cortex Credits page has the templates' notice.
    Test: one browser test (a plane on, the link, the inflated surface, back).
  - 5, the unused tract-to-region table removed: `wm-connectome.json` deleted; `build.py` no longer reads the
    spreadsheet (`read_connectome` gone, `build_wm` returns nothing), `fetch_sources.py` no longer fetches it and
    its hash is out of `sources.lock.json`; `WmTract.connectome`, `HCP1065_CONNECTOME` and `CONNECTOME_MIN` gone
    from `config.py` (the tracts otherwise declared as before, checked field by field). The dataset note
    (config.py and the four manifest copies, ATTRIBUTION.md, by hand: no rebuild), NOTICE, README and comments no
    longer name the table. No shipped asset changes.
  - 6, seeded sampling in the v1 scripts: trimesh 5 samples a surface with its own generator (`seed=None` is a
    fresh one), so `skullbase_v1_brain.py`'s `np.random.seed(0)` did nothing (checked: two samples after the same
    global seed differ; after `seed=0` they are equal). Both of its `m.sample` calls now pass `seed=0` and the global
    seed is gone; the same for `skullbase_v1_cavernous.py` (two calls) and `skullbase_v1_skull.py` (one). Code only,
    no rebuild: the shipped files came from unseeded runs, so the next run of these steps may differ from them by a
    voxel here and there, once, and is then the same every run. Left alone: `skullbase_v1_endonasal.py` (line 79,
    and one more call the user's uncommitted rework in the main checkout adds): seed them there, `seed=0`.
  - 7, the audit's geometry checks on the shipped files (audit/07-roadmap.md, "Geometry checks in CI"):
    `tests/unit/mesh-checks.test.ts`, its measurements in `tests/unit/meshcheck.ts` (each reader takes the folder
    that holds `assets/`, so the checks can be run on older files). Every GLB of all twelve folders: triangles or
    lines only, finite positions, indices in range, unit normals, at most 1 % collapsed triangles; every node named L
    or R, and for its side (two halves: L left of R, and each on its own side of x = 0 except in the spine, whose CT
    midline is up to 12 mm off it; one node: L on the left, R on the right or the midline); every node inside its
    frame's box (MNI, Z-Anatomy's fossa frame, the CT's fossa frame, the spine CT), each section reaching at least
    about 85 % of today's extent. The brainstem: T2 across its surface (fluid out, tissue in) and its width at the
    four levels against the manifest. Skull base v3: the nerves in the open (III, IV, V, V1, V2, VI, VIII, chiasm,
    tract) at most 5 % of their surface in the joined bone, the others 25 %, the four in bony canals exempt; v1: a
    tube with over 20 % of its surface in bone has an in-bone note. Checked on the files the audit found wrong (from
    git): the seven lesion parts before `deb4780` (7 failures), the brainstem before `0974d74` (T2 median −15
    against 47 now; medulla 1.58 × the template), v3 before `de3b6b5` (V2 60 %, VI 27 % in bone; now 1.4 % and
    0.1 %). Already elsewhere: inside out (`winding.test.ts`), vertebrae in each other and roots in bone
    (`spine.test.ts`), v1 XII and vessels in bone (`skullbase.test.ts`). Not added: skull base v2's fitted nerves
    against its CT (the audit's MC-10, a stated limit). 16 tests, 4 s.
  - Found: in the ventricles' endoscopic view, at a narrow stage, the open legend box covers the toolbar's left end
    (Measure, Copy link and Save image under it). Not fixed here.
- The step-by-step state (each decision, its scripts and backups, what is still to tell the user) is in
  `.claude/audit-fixes-PROGRESS.md`, and the figures shown to the user in `.claude/audit-fixes-figures/`. Both are on
  the desktop only (`.claude/` is ignored by git).
- The main checkout stays on `audit/2026-11-10` with the user's uncommitted v1 endonasal rework (this file's
  `skullbase_v1_endonasal.py` paragraph among it). The fix branches leave that work alone.
- Decisions done:
  1. Surgical views (AP-01..03): `eff0493` (views open opened, new cameras, the camera kept from one tumour to
     another); far lateral sliders `e9c16a5` (tonsil and biventral lobule lifted), `60cea95` (cerebellum drawn back),
     `a12cef6`.
  2. Pterional ridge (AP-04): `9e79e00` (two-thirds of the sphenoid ridge drilled, an anterior clinoidectomy switch),
     `0e9845e` (the ridge's start drilled; a switch shows the ridge intact).
  3. MB-06: `de3b6b5` (v3's skull carved round V2, VI and the petrosal sinuses; no thin-bone rule in the cavernous
     sinus).
  4. MC-10: `b57bce7` (v2's nerve cards say where each crosses the skull base off the CT's opening:
     `skullbase_ct_openings.py`).
  5. MC-11: `b4628b0` (v1's straight and occipital sinuses at the confluence, the basilar artery off the clivus, the
     middle meningeal artery through the foramen spinosum: `skullbase_v1_vessels.py`).
  6. Tumours run to run: `652c4c9` (the tumour step seeded, so every rebuild draws the same; v3's Koos II is now 8 mm;
     v1's vessels step moved before the tumours) and `af08633` (v1's Koos IV closed: the Koos grid reaches past
     the largest ball; it had been cut open at the grid's lateral edge).
  7. MC-02: `a6b5798` (the T10–T11 disc is calcified on this CT, as the user reads it: drawn by rule in the dense band,
     the two bodies cut back to it, its calcification from the CT inside it; `CALCIFIED_DISCS` in `spine_build.py`).
  8. Foramina transversaria: `73cb75e` (the cards lead with the CT's own bone at 200 HU, the drawn bone's beside where
     they differ by 5 mm² or more; opening the foramina in the drawn bone was tried and left: at C3 the CT's thin,
     grainy ring gives no stable edge).
  9. P1-03, the per-view copies (56 % of the default skull base's mesh bytes, 49 % of v1's): left as they are, the
     user's choice (2026-11-15). Loading per view keeps them out of readers' downloads; sharing a copy's untouched
     side would save about 7 MB of deploy but make a direct visit to an approach load the whole original too.
- v1's posterior fossa: `1044aff` (the far lateral view's two sliders on v1 too; its step's samples seeded, so a
  rebuild repeats; the cerebellar arteries' tubes no longer fold). Its brainstem moved at most 0.35 mm, and
  `skullbase_v1_endonasal.py`, which reads it, was not rerun: the user's endonasal rework replaces that data.
- The cerebellar arteries out of the cerebellum (the user saw the PICA running through it): v1 `c269048` (its
  onto-the-surface step filled open lobules as a shell: half of the PICA lay inside), the default model `03a4bfb`
  (`skullbase_v3_clearance.py`: lobules filled one by one, the fitted courses pushed out pose by pose, the AICA and
  SCA given shapes). Both validators now hold every pose to under 3 % inside and 1 mm deep. Upstream,
  `skullbase_v3.hindbrain_clearance` still fills each pf file half whole (its overlapping lobules cancel out); the
  clearance step lifts what that leaves, so a full rebuild converges, but fixing it there too would be cleaner.
- v1's cameras: the default model's for the pterional, interhemispheric, orbitozygomatic and far lateral views; the
  retrosigmoid keeps v1's own (from below it meets Z-Anatomy's mastoid).
- Still open from this round: `skullbase_v1_brain.py` still samples surfaces
  unseeded (two `m.sample` calls): seed them (`seed=0`) when v1's cortex is next rebuilt, or a rebuild will not repeat.
- Pipeline data: the worktree has its own `pipeline/data/build` (its `raw` is a link to the main checkout's). These
  fixes changed `skullbase` (v1), `skullbase-v3` and `skullbase-ct` there; copy from the worktree, not the main
  checkout, before rebuilding those on the MacBook.
- Browser tests on the desktop: `CI=1 npx playwright test` (199 tests). Without `CI=1` the untracked Linux picture
  baselines from 11 Nov fail; the tracked ones are macOS ones.

## Where things stand

- `main` on GitHub has everything below (commit `e212a99`, after `c7cd2d1`: vessel junctions, confluence of the
  sinuses, arteries out of the brainstem, the PICA's course).
- Sections: home, DBS targets, white-matter tracts, cortex, brainstem, ventricles, spine, skull base (default "v3"; v1
  Z-Anatomy and v2 CT are alternatives) and vascular.
- **Clean-up (done):**
  - The fitted PICA branches no longer run inside the cerebellum: `skullbase_v3.hindbrain_clearance` uses the parity
    fill (`skullbase_brain.fill`), and the continuation is cleared at its tube radius in rounds
    (`skullbase_v3_pica.py`). `skullbase_v3_clearance.py` lifts fitted courses only out of the brainstem; its
    cerebellum check is fissure-aware.
  - Fourth ventricle (about 1.3 mm off the CT's fluid) and left temporal horn (no CT evidence for a better place): left
    as they are, on purpose.
- **Vascular additions (done):** Hunt–Hess, WFNS and modified Fisher on the Grading page; clip, coil and flow-diverter
  views (`TREATMENTS` in `vascular_lesions.py`, the `tr` URL parameter); circle of Willis variants (fetal PCom,
  hypoplastic A1); the veins of Trolard and Labbé (drawn over the gyral crowns, `skullbase_brain.py`).
- **Skull base tumours (done):** `pipeline/skullbase_v3_tumours.py`, `src/skullbase/tumours.ts`, a "Tumours" row in
  the panel with grade chips, and a skull base Grading page:
  - Knosp 0, 1, 2, 3A, 3B, 4 on the coronal section through the CT's own cavernous and supraclinoid carotid; each
    drawing is graded again from its section (validation checks it). The view is cut at the section (`sec=0` turns
    the cut off).
  - Koos I–IV in the retrosigmoid view (opened with the cerebellum retracted). This model's fitted pons lies about
    4 mm from the porus, so II is small (8 mm since the step was seeded, 2026-11-15) and III is moulded against the
    brainstem; IV pushes it.
  - Meningiomas of the olfactory groove (LSO view), tuberculum sellae (pterional), petroclival (retrosigmoid) and
    foramen magnum (far lateral).
  - The fitted brain is pushed out of each tumour, written as `<part>__<view>.glb` copies with `replaces` and
    `pushedFrom`, shown only in that tumour's view. Validation and the views ignore them elsewhere.
  - The viewer draws a tumour's inside darker where a section cuts it (`cutShown` in `Viewer.ts`).
- **Optic chiasm redrawn (done):** the fitted Z-Anatomy block (two pads, the nerves meeting at a point in front of it)
  is replaced by a flat X drawn by rule where the block lay (`skullbase_v3_chiasm.py`): width and height from Mncube 2019,
  the nerves turning in to its front corners and tapering, the optic tracts' first 12 mm. The endonasal step still keeps
  its burr off the old block (larger, so on the safe side); re-run it and restore its noise files if that matters.
- **New approaches (done):** orbitozygomatic (pterional flap plus the orbital rim, roof and zygomatic arch) and far
  lateral (lateral suboccipital, foramen magnum rim, posterior third of the condyle; C1 is not modelled). New camera
  presets `orbitozygomatic` and `farLateral`. `skullbase_v3.py approaches` rewrites only the approach items from
  `approach.json`, so the whole v3 step need not run.
- **Skull base v1 gets v3's views (all 4 phases done: the approaches; the ear views and Kawase; the cavernous sinus, triangles and endonasal view; the tumours and the Grading page).** The user asked (2026-11-03) for everything
  in the v3 module on v1, built from v1's own Z-Anatomy models, not v3's CT, template or ear. Where Z-Anatomy lacks
  something, it is drawn by rule on Z-Anatomy and labelled so. Built afresh on the desktop; the MacBook stash is not
  used. The phases: (1) the approaches, done; (2) the ear views, then Kawase (it needs the geniculate ganglion and
  the greater petrosal nerve, drawn by rule); (3) the cavernous sinus, triangles and endonasal view; (4) the tumours
  and the Grading page. Commit after each phase.
  - `skullbase_v1_skull.py`: Z-Anatomy's bones rasterised at 0.5 mm. Nearly closed meshes are filled by a 3-axis
    parity majority, plus 0.5 mm round the surface; the sinus air is taken out; the gaps between bones are bridged
    (`close_sutures`). The cavity is 1736 ml at a 7 mm seal.
  - v1 cut fixes (2026-11-04) for bone remnants (the lace in the pterional and OZ views): the flap's run is capped at
    `V1_FLAP_RUN_MM`; `thin_by_cut`; the smoothing mask is extended into air; the pinhole seal applies outside the cut only.
  - `SB_PROFILE=v1 skullbase_v3_approach.py`: the same craniotomy code on that grid. v1 differences, each under
    `PROFILE == "v1"`: the floor rule is stricter (Z-Anatomy's wall slopes about 45° by the pterion and has ledges),
    and the sphenoid ridge is found from the skull. Kawase is cut on v1 since phase 2.
  - `skullbase_v1_brain.py`: Z-Anatomy's cortex patches (`skullbase_v1_brain_export.py`, in Blender, now with each
    hemisphere's white matter), remade as closed surfaces (0.25 mm grid; temporal lobe, insula and the rest apart).
    Opercula: within 10 mm of Z-Anatomy's M1/M2/M3. The opened fissure's floor is its white matter (`white_floor`). They are pushed out of their own bone by a smooth field (up to 7 mm;
    v3's per-vertex push folded the sulci), then shaped by v3's open, lift, LSO-lift and interhemispheric rules.
  - `skullbase_v1_pfossa.py`: Z-Anatomy's cerebellum, brainstem and fourth ventricle. Outside the cranial cavity
    counts as bone, except the foramen magnum's way out (the cerebellum passes through its thin squama). Then v3's
    telovelar and retrosigmoid shapes. The superior, anterior inferior and posterior inferior cerebellar arteries
    carry the same morph targets.
  - `skullbase_v1.py approaches` / `brain`: merge the items into `sb-manifest.json` and write `sb-approaches.json` and
    `sb-v1fit.json`.
  - v1's retrosigmoid camera is `retrosigmoidLevel`: on this skull the opening lies level with the porus, so v3's view
    from below meets the mastoid. `V1_NAMES` and `V1_ABSENT` (`approaches.ts`) map v3's context names to v1's, or
    leave them out.
  - Phase 2: `skullbase_v1_ear_export.py` (Blender) and `skullbase_v1_ear.py`. These give Z-Anatomy's ear, plus by rule
    the geniculate ganglion (the facial nerve's first genu), the second genu, the oval window, the bone over the
    superior canal and the GSPN (v3's rule on v1's grid). `skullbase_v1.py ear` merges the items, landmarks
    (`placed`), definitions and the `ear` report. Kawase on v1: `KW_KEEP_MM` under v1 names, edge smoothed 1 mm, insula
    hidden in that view (`V1_TEXT.kawase.hide`). The lifted temporal lobe is redone in `skullbase_v1.py brain`.
  - Fixes after the user's look (2026-11-04):
    - `skullbase_v1_pfossa.py`: `onto_surface` (the cerebellar arteries out of the cerebellum), `tentorium` (kept
      off as bone) and `rhomboid` (v3's floor landmarks over Z-Anatomy's nuclei; the brainstem export is a
      translation away).
    - `skullbase_v1_nerves.py`: the optic nerves and olfactory nerve off the arteries, the chiasm by
      `skullbase_v3_chiasm.draw`.
    - `V1_TEXT.retrosigmoid.add`: the tentorium.
  - Phase 3:
    - `skullbase_v1_cavernous.py`, then `skullbase_v1.py cavernous`: Z-Anatomy's sinus with drawn walls and the
      triangles; `sb-cavernous.json`.
    - `skullbase_v1_endonasal.py`: `public/assets/skullbase/endonasal.bin.gz` and `sb-endonasal.json`. The sinus by the
      parity vote (both halves); the nose the enclosed air, its outside closed; each side's corridor aimed at its own
      half; empty pieces left out.
    - The front end picks the cavernous and endonasal data by `SB_MODEL`. The v3 endonasal tests set the page marker
      (`vi.hoisted`); the v1 ones are in `endonasal-v1.test.ts`.
    - `skullbase_v1_skull.py` now carves the sinuses' air (it never did: their meshes are open).
  - Phase 4 (2026-11-05):
    - `SB_PROFILE=v1 skullbase_v3_tumours.py` (about 4 minutes): v3's tumour rules on v1's grid (`v1_grid`: v1's bone
      field, and Z-Anatomy's internal carotids' lines with their radius as the label), v1's cavernous sinus and
      endonasal box, its own brain pushed. It merges into `sb-manifest.json` and writes `sb-tumours.json`.
    - Z-Anatomy's cavernous carotid runs in the sphenoid's body about 10 mm below its cavernous sinus, and its
      supraclinoid carotid reaches back only to 6 mm in front of the fossa. So on v1 the Knosp section is looked for
      at 6–9 mm (`KNOSP_Y_MM`), the lobe is level with the gland's lower part, and only grades 0–3A are drawn
      (`KNOSP_GRADES`); 3B and 4 would lie in bone. The cards say so.
    - Koos I: Z-Anatomy's temporal bone has no meatal lumen, so the canal is drawn by rule (`V1_CANAL_MM`, 2 mm,
      illustrative) and taken out of the bone. This needed a "Fundus of internal acoustic meatus" landmark
      (`skullbase_v1_ear.py`, drawn by rule where the facial and vestibulocochlear nerves part).
    - Z-Anatomy's nerves are meshes, so `displaced_meshes` moves their vertices (v3's `displaced_nerves` moves tubes).
    - The foramen magnum site on v1 is found by a level walk from the foramen's centre towards the right occipital
      condyle, at the rim's level (`FM_RIM_IN_MM`); v3's walk passes through Z-Anatomy's wider foramen.
    - Front end: `tumourGroups()` serves both models; `TUMOUR_FIT_V1`/`_V3`; the Grading page is in v1's nav.
      `ofKind` and the nerve highlight skip the tumour views' copies (the highlight bug was in v3 too).
  - v1 chain (updated 2026-11-24): `skullbase_build.py`, `skullbase_v1_stalk.py`, `skullbase_v1_xii.py`, `skullbase_v1_nerves.py`,
    `skullbase_v1_skull.py`, `skullbase_v1_ear.py`, `skullbase_v1.py ear`,
    `SB_PROFILE=v1 skullbase_v3_approach.py only pterional lso interhemispheric suboccipital retrosigmoid
    orbitozygomatic far_lateral kawase subtemporal`, `skullbase_v1.py approaches`, `skullbase_v1_brain.py`,
    `skullbase_v1_pfossa.py`, `skullbase_v1.py brain`, `skullbase_v1_cavernous.py`, `skullbase_v1.py cavernous`,
    `skullbase_v1_endonasal.py`, `skullbase_v1_vessels.py` (before the tumours: their pushed copies of the AICA start
    from it as moved), `skullbase_v1_ends.py` (the anterior spinal artery cut where the medulla is cut),
    `SB_PROFILE=v1 skullbase_v3_tumours.py`, `skullbase_v1_inbone.py` (last: it measures the tubes as
    built), `node pipeline/compress.mjs skullbase <the changed files>`, `skullbase_build.py finalize`.
  - Compress v1 by file list (`node pipeline/compress.mjs skullbase a.glb b.glb …`), not whole: the desktop's v1 build
    cache holds stale GLBs, and compressing all of it on 2026-11-15 changed 213 shipped files and added 43.
- **Pipeline data changed on the desktop:** `pipeline/data/build/skullbase` (the whole v1 port), `pipeline/data/build/skullbase-v3` (the clean-up's chain, the tumours, the
  two approaches in `approach.json`) and `pipeline/data/build/vascular`. Copy `pipeline/data/` back before rebuilding
  those on the MacBook.
- **Build chain additions:**
  - Skull base v3: after `skullbase_v3_endonasal.py`, run `skullbase_v3_chiasm.py`, then `skullbase_v3_tumours.py` (about 3 minutes), then
    `node pipeline/compress.mjs skullbase-v3`, restore the noise GLBs on the desktop (memory note), then
    `skullbase_v3.py finalize`. New craniotomies: `skullbase_v3_approach.py only <id>`, then
    `skullbase_v3.py approaches`, then the tumours step (its views copy the approach views), compress and finalize.
  - Skull base v2: `skullbase_ct.py`, `skullbase_build.py ct`, `node pipeline/compress.mjs skullbase-ct`, then, after
    v3's chain (it reads v3's routed nerves), `skullbase_ct_openings.py`, then `skullbase_build.py ct finalize`.
  - Vascular: `vascular_build.py`, then `node pipeline/compress.mjs vascular`, then `vascular_build.py finalize`.

## Open items

- **External review of 3–4 Nov 2026** (the user's notes; my comments are in the session). Done (2026-11-04/05):
  - Content, each checked against the source's full text (abstract where noted):
    - C2 Yeh 2018; C3 Naranbhai 2023 and Wu 2024; C4 Lee 2022.
    - C5: the Spetzler–Martin table is now a surgical-risk estimate (Assker 2025; Naranbhai 2023), the practice
      statements reported separately.
    - C6: Fidan 2026's population values kept apart from the limits it quotes without their setting.
    - C7: shape, containment, sequestration and migration as four descriptors (Angileri 2026; Fardon 2014's full
      text is not open).
    - C8: Gruber 2018 added, its primary endpoint not significant (abstract only; a correction list in
      content.test.ts records the change from the port).
    - C9: functional overlays from labels said to be approximations.
    - C11: a passage table on the foramen ovale card (Khairnar 2013), "not modelled" kept apart from "absent".
  - Technical:
    - C10, T1, T4/T5, T10.
    - T2: `.github/workflows/checks.yml`: the typecheck, the tests and the palette on every push and pull request.
    - T3: the inputs' SHA-256 pinned in `pipeline/sources/sources.lock.json` (fetch fails on a mismatch;
      `--relock`); Blender found on Linux in `run_all.sh`; the v1 scripts seeded (reproducible files).
    - T6: `pipeline/modifications.py` writes `<prefix>-modifications.json`, from v3's clearance and junction steps
      and v1's nerves, pfossa and brain steps. v3's file so far holds the shipped assets' validation only.
    - T7: labels on by default on touch screens (`src/labels.ts`; `lb=h` keeps hover in a link).
    - T8: without WebGL an inert renderer and a note; every section's page still works (checked with WebGL off).
  - Left:
    - C1 (the user checks it).
    - T9: `preserveDrawingBuffer` is what lets the e2e tests read the canvas; unchanged, unmeasured.
    - T11: CI Playwright needs Linux baselines (the user's call).
    - §4–§6.
  - Found while recording T6: v3's clearance check fails on the shipped assets ("Posterior inferior cerebellar artery
    (fitted course): 30 % of it, up to 3.7 mm, inside the cerebellum"; the limit is 20 %). Since T1 the endonasal
    step stops on it. To fix before v3 is rebuilt.
- **Kawase (anterior petrosectomy) is done** (see the README); the temporal lobe is a fixed lifted copy for that view,
  not a slider. **The plain subtemporal approach is done too** (17 November 2026, see "The subtemporal view" above):
  its own flap, and its lift as a slider. Neither the dura nor the tentorium is modelled on the default model, so the
  tentorial cut is not shown.
- **Koos geometry.** The fitted pons fills more of the cerebellopontine angle than in life. A narrower brainstem fit
  near the porus would let grades II and III be drawn at their usual sizes.
- **Orbitozygomatic cut.** Thin strands of the zygomatic arch's surface remain at its cut ends; the orbital piece's and
  the arch's extents are drawn by rule.
- **Playwright on the desktop:** the 40 tests without visual baselines pass (including 6 new ones for the tumours and
  the new approaches). The visual baselines are macOS ones: on the MacBook, run `npx playwright test`, and refresh with
  `-u` the skull base v3 and vascular baselines that changed (the panel lists new chips). The new views have no
  baselines yet.
- **Self-test mode** across sections: deferred by the user.
- **Brain deformation roadmap.** Still to do: FEM. Heavy computation can run on the desktop (CachyOS, i7-12700K,
  32 GB RAM, RTX 5080). The MacBook has 8 GB of RAM.
- The README's "Open items" section lists the older ones.

## Standing rules (the user's)

- **Sources.** Every content claim is sourced from PubMed or Europe PMC, checked against the open-access full text
  where there is one. If there isn't, check the abstract and say so on the Sources page, as for Jean 2019. No numbers
  from memory. Cards show the cited short label.
- **Licences.** Only redistributable assets. The Brainstem Navigator is excluded because its licence forbids
  derivatives. ATTRIBUTION.md is generated by `pipeline/manifest.py` from `pipeline/config.py` and the section
  manifests; NOTICE is written by hand.
- **Commits.**
  - Commit and push only when the user asks, and run the full checks just before (see below). While iterating, run
    quick targeted checks only.
  - Git identity: Markus Polvivaara <markus.polvivaara@gmail.com>.
  - End every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Downloads.** Downloaded files are untrusted: put each in its own folder and run Python with `-I`.
- **Provenance labels.** Label what is the CT's own, what is a fitted model and what is drawn by rule. For thin
  structures a CT cannot resolve, a fitted, labelled model is fine; the user liked the smooth Z-Anatomy look.
- **Skull base v3.** Hand-placed points are allowed if they are the best option, but label them. v1 now gets v3's views
  on its own Z-Anatomy models, at the user's request (above). v2 stays as it is. The older shelved v1/v2 approaches in
  the MacBook's `git stash` are not used.
- **Spine.** Dorsal focus: no great vessels, psoas or viscera in the lumbar and thoracic spine; ventral anatomy only
  for the cervical spine. The lesion-to-root tool and its dermatome chart are on hold until colleagues give feedback.
- **iCloud duplicates.** On the MacBook, copies like `index 2.html`, `… 3.png` and `… 3.glb` appear (iCloud sync).
  Never commit them, ask before deleting them, and ignore winding-check failures in `… N.glb` files.

## Setting up another computer

- **Front end only.** Run `npm install` (Node 20 or later), then `npm run dev`. The generated assets
  (`public/assets/`, `src/data/generated/`) are committed, so no pipeline run is needed.
- **Not in git:**
  - `.tools/`: the MacBook's own Node and Blender. Elsewhere, use the system Node, and set `BLENDER=/path/to/blender`
    for the Z-Anatomy exports.
  - `pipeline/.venv`: run `python3 -m venv pipeline/.venv && pipeline/.venv/bin/pip install -r pipeline/requirements.txt`.
  - `pipeline/data/raw` (6.6 GB) and `pipeline/data/build` (0.5 GB, the caches). Copy them across: see "Moving the
    pipeline data" below. Fetching them again works too: `pipeline/fetch_sources.py`, `pipeline/fetch_openear.py` and
    the README's per-section notes; TopBrain case 011 comes from Zenodo 16878417.
- **Skull base v3 and ventricles build chain.** Run Python as `pipeline/.venv/bin/python -u -I -W ignore`:
  1. `skullbase_brain.py`
  2. `skullbase_pfossa.py`
  3. `skullbase_v3.py` (it deletes and rewrites its own `tb_*.glb`, the next two steps' included, so run them after it)
  4. `skullbase_v3_cavernous.py`
  5. `skullbase_v3_endonasal.py` (it ends by running `skullbase_v3_clearance.py` and `skullbase_v3_junctions.py`;
     the clearance also cuts the anterior spinal artery where the medulla is cut, and `skullbase_v3_clearance.py ends`
     makes only that cut on a built model)
  6. `skullbase_v3_chiasm.py` (the optic chiasm and tracts drawn by rule, the optic nerves joined to it)
  7. `skullbase_v3_tumours.py` (the tumours and the brain pushed by them; it merges its items into the manifest)
  8. `node pipeline/compress.mjs skullbase-v3`, then restore the noise GLBs on the desktop (see the memory note),
     then `skullbase_v3.py finalize`
  9. `ventricles_export.py` (in Blender; it also exports the structures around the ventricles)
  10. `ventricles_build.py` (with `ventricles_etv.py`: the endoscopic view's structures and the hydrocephalus shape;
     about 10 minutes, most of it fitting that shape)
  11. `node pipeline/compress.mjs ventricles`
  12. `ventricles_build.py finalize`
  13. `manifest.py`
  14. `npm run build`
- **Full checks before a commit:**
  - `npx tsc --noEmit`
  - `npx eslint . --quiet`
  - `npx vitest run` (469 tests on `feat/b007-tract-ends`)
  - `npm run build`
  - `npx playwright test` (199 tests, about 7 minutes, preview on port 4173; `CI=1` on the desktop, see above)
  - `npm run check:palette`
  - `pipeline/winding_check.py`
  - each section's `finalize` validation
- **Playwright baselines** are macOS ones (`*-desktop-darwin.png`). On Linux, Playwright looks for `*-linux.png` and
  reports them as missing. Don't commit Linux baselines without asking (`.gitignore` ignores them since 7 December).
- **Refreshing a stale baseline.** After geometry changes, `-u` won't rewrite a baseline that still matches within
  1 %. Delete the old PNG, run the test with `-u`, and look at the new image.

## Moving the pipeline data

Work on the app alone (cards, sources, text, UI, tests) needs none of this, because the generated assets are
committed. Changing a section's geometry needs that section's raw data and the build caches.

| `pipeline/data/raw/` | Size | Used for | Copy? |
|---|---|---|---|
| `totalseg_weights` | 3.0 GB | re-running TotalSegmentator (spine; the v3 carotids, jugular veins and optic nerves) | no. Its outputs are in `build/`, and TotalSegmentator downloads the weights itself if a re-run is needed. |
| `hcp1065` | 1.0 GB | white-matter tracts | yes |
| `verse` | 723 MB | spine CT | yes |
| `zanatomy` | 377 MB | skull base, brainstem, ventricles, cortex texts (Blender exports) | yes |
| `topbrain` | 213 MB | skull base v2/v3, ventricles | yes |
| `t1.nii`, `t2.nii`, `pd.nii`, `atlases`, `cortex`, `labeling`, `aan` | ~0.6 GB | DBS, cortex, brainstem, the v3 template brain | yes |
| `openear` | 88 MB | v3 temporal bone | yes |
| `bodyparts3d`, `mug500` | 0.6 GB | not used by any build | no |

`pipeline/data/build/` holds the intermediate results:
- Skull base v2's Z-Anatomy fit (8.5 minutes) and the v3 brain and posterior fossa fits;
- the Blender exports and the segmentations.

Copy it too. Its caches are keyed on their inputs, so they stay valid on the other machine. All in all, about 3.7 GB (1,634 files).

The exclude patterns drop the unused folders and the MacBook's iCloud duplicates (`name 2.ext`, `folder 3`). Replace
`<desktop>` and `<repo>` with the desktop's address and the clone's path. Never add `--delete`: nothing should be
removed on the receiving side.

**To the desktop** (run on the desktop; on the MacBook turn on System Settings → General → Sharing → Remote Login):

```bash
rsync -av --exclude 'totalseg_weights' --exclude 'bodyparts3d' --exclude 'mug500' --exclude '* [0-9]' --exclude '* [0-9].*' markus@Markus-MacBook.local:Documents/DBS-targets/pipeline/data/ <repo>/pipeline/data/
```

**Back to the MacBook** (run on the MacBook; the desktop needs its SSH server running). `-u` keeps a file that is
newer on the MacBook:

```bash
rsync -avu --exclude 'totalseg_weights' --exclude '* [0-9]' --exclude '* [0-9].*' <user>@<desktop>:<repo>/pipeline/data/ ~/Documents/DBS-targets/pipeline/data/
```

Copy back after `git pull`, so the code and the caches match. If the desktop changed only the app, there's nothing to
copy back.

## When handing back to the MacBook

Write a new handoff here (what changed, what's open, anything set up differently), then commit and push. Say which
sections' pipeline data changed, so the MacBook knows whether to copy `pipeline/data/` back (see above). On the
MacBook, Claude will pull from GitHub and read it before continuing.
