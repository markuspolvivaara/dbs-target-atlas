import type { Section } from '../brand';

/**
 * The site's "What changed" page (changes/index.html): what was corrected or added, and when.
 *
 * Each entry is drawn from its pull requests' own descriptions and HANDOFF.md, and says no more than they do. Its date
 * is the day the last of its pull requests was merged into main. Within a month the corrections of content come first,
 * then what was added, then one line on the site itself; each group newest first (tests/unit/changelog.test.ts).
 */
export type ChangeKind = 'correction' | 'addition' | 'site';

export interface ChangeEntry {
  /** the day its last pull request was merged (YYYY-MM-DD) */
  date: string;
  /** the section it is about; 'site' for the site as a whole */
  section: Section['id'] | 'site';
  kind: ChangeKind;
  /** one or two plain sentences */
  text: string;
  /** the pull requests in https://github.com/markuspolvivaara/dbs-target-atlas */
  prs: number[];
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The entries by month, newest month first, each month's entries in the order given. */
export function changeMonths(list: ChangeEntry[]): { key: string; label: string; entries: ChangeEntry[] }[] {
  const out: { key: string; label: string; entries: ChangeEntry[] }[] = [];
  for (const e of list) {
    const key = e.date.slice(0, 7);
    let m = out.find((x) => x.key === key);
    if (!m) out.push(m = { key, label: `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`, entries: [] });
    m.entries.push(e);
  }
  return out.sort((a, b) => (a.key < b.key ? 1 : -1));
}

export const CHANGELOG: ChangeEntry[] = [
  // ---------------------------------------------------------------- December 2026
  { date: '2026-12-14', section: 'brainstem', kind: 'correction', prs: [86],
    text: 'The posterior cerebral artery ran up to 1.7 mm inside the base of the cerebral peduncle where it curves round the midbrain; it now runs round the peduncle’s surface.' },
  { date: '2026-12-12', section: 'brainstem', kind: 'correction', prs: [85],
    text: 'The bases of the cerebral peduncles stood 5–9 mm out into the cisterns, making the midbrain about 54 mm wide; they are now fitted to the template with the rest of the brainstem (40 mm at the same level).' },
  { date: '2026-12-12', section: 'brainstem', kind: 'correction', prs: [84],
    text: 'In the brainstem’s safe entry zones, the suprafacial, infrafacial and median-sulcus zones of the floor of the fourth ventricle had pieces on the front of the pons; they now lie only on the floor.' },
  { date: '2026-12-12', section: 'skullbase', kind: 'correction', prs: [83],
    text: 'In the tumour views, hiding, selecting or fading a displaced structure from the side panel acted on its moved half only when both sides were shown; it now acts on the whole structure.' },
  { date: '2026-12-12', section: 'skullbase-v1', kind: 'correction', prs: [83],
    text: 'In the tumour views, hiding, selecting or fading a displaced structure from the side panel acted on its moved half only when both sides were shown; it now acts on the whole structure.' },
  { date: '2026-12-08', section: 'skullbase', kind: 'correction', prs: [81],
    text: 'In the tumour views the legend counted a displaced structure twice, once for its moved copy and once for its original (Koos IV showed 14 for the seven structures of the cerebellum and brainstem); each row now counts what is drawn.' },
  { date: '2026-12-08', section: 'skullbase-v1', kind: 'correction', prs: [81],
    text: 'In the tumour views the legend counted a displaced structure twice, once for its moved copy and once for its original (Koos IV showed 12 for the seven structures of the cerebellum and brainstem); each row now counts what is drawn.' },
  { date: '2026-12-08', section: 'vascular', kind: 'correction', prs: [80],
    text: 'Each vein and sinus now has a stated direction of flow, and a lesion fills veins against it only where it reverses the flow. The superior petrosal sinus, which filled along less than half its length in the fistula views, now fills along all of it; the left insular veins fill before the deep middle cerebral vein they drain into.' },
  { date: '2026-12-08', section: 'skullbase', kind: 'correction', prs: [79],
    text: 'The cerebellar arteries’ fitted courses (the PICA, the anterior inferior and the superior cerebellar artery) were drawn in places as flat, blade-like pieces on the cerebellum, also in the tumour and herniation views; they are round tubes again, lying on the cerebellum’s surface. In the tonsillar herniation view the right tonsil’s drawn depth changed with them, from 4.25 to 4.5 mm.' },
  { date: '2026-12-08', section: 'vascular', kind: 'correction', prs: [79],
    text: 'The cerebellar arteries showed the same flat pieces in the angiogram; they are redrawn there too, and arterial filling times shifted by less than a tenth of a second.' },
  { date: '2026-12-07', section: 'spine', kind: 'correction', prs: [78],
    text: 'The C2 nerve root made a sharp corner just beyond its ganglion, where its dorsal ramus turned back; the ramus now leaves the ganglion’s outer end and curves back and down in one sweep.' },
  { date: '2026-12-07', section: 'spine', kind: 'correction', prs: [78],
    text: 'Two works of 2025 whose first authors are both named Li showed the same label, Li 2025; they now show as Li G 2025 and Li C 2025.' },
  { date: '2026-12-07', section: 'vascular', kind: 'correction', prs: [77],
    text: 'In the indirect carotid-cavernous fistula view the left internal jugular vein filled with the normal venous phase, although the left inferior petrosal sinus above it filled early; it now fills early, as the right one does.' },
  { date: '2026-12-07', section: 'spine', kind: 'correction', prs: [76],
    text: 'A chosen level’s see-through vertebra was drawn as a dark shape that hid the screw inside it; it is see-through again, with an outline. The same held for any selected structure made see-through, and for the cut face of a selected structure.' },
  { date: '2026-12-07', section: 'ventricles', kind: 'correction', prs: [75],
    text: 'The endoscope’s direction badges stood at the top-left corner of the views that have no endoscope; they now show only on the endoscope’s image.' },
  { date: '2026-12-07', section: 'skullbase', kind: 'correction', prs: [74],
    text: 'The temporal-bone views labelled points that are not the ear’s, from the cranial floor and the fourth ventricle’s floor (51 in all for 16); they now label the ear’s eight on each side.' },
  { date: '2026-12-07', section: 'skullbase-v1', kind: 'correction', prs: [73],
    text: 'The cranial floor and bone views drew the craniotomies’ cut copies of the bones over the whole bones, so the floor counted 42 bones; they now draw the 15 whole bones.' },
  { date: '2026-12-06', section: 'dbs', kind: 'correction', prs: [68],
    text: 'The References page listed five works that no card, table or page cites: Tagliati 2014 (a meeting abstract), Williams 2014, Perez Rodriguez Garcia 2025, Santyr 2026 and Maamary 2023 (a trial protocol). They are removed.' },
  { date: '2026-12-06', section: 'cortex', kind: 'correction', prs: [69],
    text: 'Two syndrome cards said more than their sources. Conduction aphasia’s lesions were said to overlap at area Spt “across studies”, where the overlap is one sample of 14 patients and the studies are the fMRI that defines Spt; transcortical motor aphasia said that only pre-SMA damage set apart those with the deficit, where the source’s test suggested it.' },
  { date: '2026-12-06', section: 'skullbase', kind: 'correction', prs: [69],
    text: 'The pterional approach’s card and tour step said that retracting the frontal and temporal lobes exposes the optic nerve, the vessels and the anterior and middle cranial fossae, which the source says of the orbitozygomatic approach. Both now follow its pterional section: the dissection exposes the middle cerebral artery and its branches, and retractors give access to the anterior and middle skull base.' },
  { date: '2026-12-06', section: 'skullbase', kind: 'correction', prs: [66],
    text: 'The trigeminal ganglion of the default model was drawn as a hook 28 mm long, where the published ganglion is about 15 mm; it is now a crescent of the published size, placed by the published lengths of its three divisions. Those lengths cannot all be met on this CT, so the card gives each division’s drawn length beside the published mean.' },
  { date: '2026-12-06', section: 'skullbase', kind: 'correction', prs: [66],
    text: 'The percutaneous needle in the trigeminal neuralgia view is drawn to 30 mm below the foramen ovale, not 40 mm: carried further on this CT, the line would meet the mandible, which is not drawn.' },
  { date: '2026-12-06', section: 'cortex', kind: 'correction', prs: [67],
    text: 'A syndrome or surgical region tied to one hemisphere could be drawn on the other: a link opened a right-sided syndrome on the left, and choosing the other hemisphere coloured the same areas there while the card named the first. Each now stays on its own side, and its card says for which function that hemisphere is dominant and in how many people, with sources.' },
  { date: '2026-12-01', section: 'skullbase', kind: 'correction', prs: [62],
    text: 'The percutaneous needle in the trigeminal neuralgia view was not on Härtel’s axis: its tip stood at the Meckel’s cave landmark, almost straight above the foramen ovale. It now runs from just above the middle of the trigeminal impression through the centre of the foramen ovale.' },
  { date: '2026-12-01', section: 'skullbase-v1', kind: 'correction', prs: [62],
    text: 'The percutaneous route of the trigeminal neuralgia views is taken off this model: its trigeminal nerve runs about 12.6 mm above the petrous apex, and no straight line from the apex through the foramen ovale clears the bone. The default model shows the route.' },
  { date: '2026-12-01', section: 'skullbase', kind: 'correction', prs: [61],
    text: 'The default model’s tentorium has its free edge drawn round the midbrain, and the cerebrum and the cerebellum are fitted again on either side of it; no temporal cortex lies below the edge.' },
  { date: '2026-12-06', section: 'site', kind: 'addition', prs: [70],
    text: 'This page: what was corrected or added on the site, and when, each entry with its pull request. The home page and every section’s Credits page link to it.' },
  { date: '2026-12-02', section: 'spine', kind: 'addition', prs: [64, 65],
    text: 'The C1 and C2 nerve roots are drawn, schematic as the other roots are, in the cervical view and in the craniocervical junction view, the C2 ganglion at its measured size. In the cervical view the vertebral artery is drawn 2.5 mm higher over its groove on the atlas, so that the C1 root lies beneath it.' },
  { date: '2026-12-07', section: 'site', kind: 'site', prs: [63, 67, 71, 72],
    text: 'The cards’ technical parts (how a structure is drawn, its geometry, what a view leaves out, the measurements) fold, closed at first; the text version of a view is grouped as the legend groups it, the open legend no longer pushes the model off the stage on laptop screens, and a link to a tour step opens that step’s view. Test pictures that nothing used were taken out of the project’s repository, and three references that showed an internal name now show their author and year.' },

  // ---------------------------------------------------------------- November 2026
  { date: '2026-11-24', section: 'cortex', kind: 'correction', prs: [53],
    text: 'Three texts corrected: the lunate sulcus is no longer said to mark the border of V1 and V2, which holds in apes, not in humans; lesions of the supramarginal gyrus are associated with conduction aphasia, not receptive aphasia; and a sentence on a “central temporal sulcus” is removed.' },
  { date: '2026-11-24', section: 'skullbase-v1', kind: 'correction', prs: [44],
    text: 'Four of the model’s bones were 0.7 mm thicker in the field the craniotomies cut and the endonasal view draws than in their meshes, so a cut bone grew on entering an approach view; the field now lies on the meshes.' },
  { date: '2026-11-24', section: 'skullbase-v1', kind: 'correction', prs: [43],
    text: 'A piece of cortex was missing on one side, and the brain step gave slightly different files on every run; the two hemispheres now mirror each other and every run gives the same files.' },
  { date: '2026-11-24', section: 'skullbase-v1', kind: 'correction', prs: [42],
    text: 'The pituitary adenomas are placed by the gland without its stalk, about 2 mm lower than before, and their volumes change a little.' },
  { date: '2026-11-24', section: 'skullbase', kind: 'correction', prs: [41],
    text: 'The optic chiasm was drawn 17.8 mm above the hypophysial fossa, where this CT’s anterior cerebral arteries ran through it; it is now drawn at the height the CT shows it, under those arteries, and the pituitary stalk is traced on the CT.' },
  { date: '2026-11-24', section: 'skullbase-v1', kind: 'correction', prs: [40],
    text: 'In the endonasal view the endoscope stopped 26 mm in and never reached the sphenoid sinus; it now reaches it, and the pituitary stalk is named apart from the gland’s two lobes.' },
  { date: '2026-11-24', section: 'skullbase', kind: 'correction', prs: [39],
    text: 'The glossopharyngeal, vagus and accessory nerves ran partly through the veins of the jugular foramen (up to a fifth of a nerve in the sigmoid sinus) and through each other; they now keep out of the veins and apart.' },
  { date: '2026-11-23', section: 'skullbase', kind: 'correction', prs: [37, 38],
    text: 'The abducens nerve hooked back at Dorello’s canal and ran through the internal carotid artery; it now comes to the canal in one bend, passes round the artery and climbs steadily to its place under the ophthalmic nerve.' },
  { date: '2026-11-23', section: 'spine', kind: 'correction', prs: [35],
    text: 'Each spinal nerve root had one label point for both sides, so the left root’s label stood 15 to 39 mm from it; each side now has its own.' },
  { date: '2026-11-23', section: 'skullbase', kind: 'correction', prs: [33],
    text: 'The oculomotor and trochlear nerves ran past their entries into the cavernous sinus and hooked back; they now come to it in one bend.' },
  { date: '2026-11-23', section: 'skullbase', kind: 'correction', prs: [32],
    text: 'The skull base and the ventricles sections each drew their own fourth ventricle, and the two overlapped by only about half. The default skull base’s brainstem and cerebellum are now fitted round the fourth ventricle this CT shows, and the ventricles section draws the same ventricle.' },
  { date: '2026-11-22', section: 'dbs', kind: 'correction', prs: [31],
    text: 'The sweet-spot meshes held 36 to 67 % of the volume they stand for; each is now the published map’s own surface at half its maximum, and the five subthalamic and pallidal ones hold 88 to 97 %.' },
  { date: '2026-11-21', section: 'skullbase-v1', kind: 'correction', prs: [30],
    text: 'In the Kawase view the drilled piece reached into the right cochlear nerve (63 % of it lay inside the piece); it now keeps 1 mm off the cochlear and vestibular nerves.' },
  { date: '2026-11-21', section: 'brainstem', kind: 'correction', prs: [30],
    text: 'The arousal network’s labels sat 0.5 mm right of the midline, so the raphe’s two halves were 32.8 and 111.2 mm³; they are shifted back and are now 72.1 and 72.0 mm³.' },
  { date: '2026-11-21', section: 'tracts', kind: 'correction', prs: [30],
    text: 'Tracts cut at the midline left stubs on the far side (49 % of the middle cerebellar peduncle’s right half); there are none now.' },
  { date: '2026-11-18', section: 'tracts', kind: 'correction', prs: [27],
    text: 'Tract cards listed the Brodmann areas a bundle overlaps, including areas it only passes, such as the insula for the inferior fronto-occipital fasciculus; they now give where the bundle’s streamlines end on the cortex, as measured, with what that measure cannot show.' },
  { date: '2026-11-18', section: 'tracts', kind: 'correction', prs: [26],
    text: 'Every white-matter tract was drawn half a voxel (0.87 mm) from where the HCP-1065 atlas has it; the tracts are now where the atlas puts them.' },
  { date: '2026-11-18', section: 'tracts', kind: 'correction', prs: [24],
    text: 'The corticospinal tract and the middle cerebellar peduncle had the same colour in the light theme, and the reticulospinal tract was close to both; the peduncle and the reticulospinal tract have colours of their own.' },
  { date: '2026-11-17', section: 'spine', kind: 'correction', prs: [20],
    text: 'The pedicle chord was measured along the pedicle’s axis in three dimensions, 2 to 13 mm longer than in the axial plane, where the published studies measure theirs; it is now measured in the axial plane.' },
  { date: '2026-11-16', section: 'spine', kind: 'correction', prs: [16],
    text: 'The anterior approach card gave C5 palsy as 4.6–10 %, a range its source does not tie to that approach; it now gives the rate by operation from a meta-analysis: 4 % after anterior decompression and fusion, 6 % after laminoplasty, 10 % after laminectomy and fusion. References checked only against their abstract say so.' },
  { date: '2026-11-15', section: 'dbs', kind: 'correction', prs: [12],
    text: 'The section’s statements were checked against their sources and reworded where they said more; among them, Hollunder 2024’s dystonia and Tourette maps are named as maps from subthalamic stimulation, and nucleus centres are labelled as centroids. The 52 references were rebuilt from their records; two had pointed to other papers.' },
  { date: '2026-11-15', section: 'dbs', kind: 'correction', prs: [12],
    text: 'Several target markers stood at nucleus centroids, some 4 to 9 mm from where the section’s sources aim; they now stand at published targets or at the peaks Horn 2022 prints. Hollunder 2024’s Tourette map and streamlines, which come from subthalamic stimulation, are no longer drawn in the Tourette views.' },
  { date: '2026-11-15', section: 'tracts', kind: 'correction', prs: [12],
    text: 'The dentato-rubro-thalamic tract is drawn as its crossed and uncrossed parts, and the acoustic radiation is withdrawn.' },
  { date: '2026-11-15', section: 'skullbase', kind: 'correction', prs: [12],
    text: 'The Koos and Knosp grades are given as their original papers define them, and meningioma shares only from papers that state them.' },
  { date: '2026-11-15', section: 'vascular', kind: 'correction', prs: [12],
    text: 'The Hunt and Hess scale is given in its fuller wording, the modified Fisher scale with its original definitions, and the Spetzler–Martin venous drainage as superficial only or any deep.' },
  { date: '2026-11-15', section: 'skullbase-v1', kind: 'correction', prs: [11],
    text: 'The straight and occipital sinuses lay 44.5 mm out of place in the model’s own file and are moved back to the confluence; the basilar artery is lifted off the clivus, the middle meningeal artery runs through the foramen spinosum, and the cerebellar arteries are moved onto the cerebellum, where half of the posterior inferior cerebellar artery had lain inside it.' },
  { date: '2026-11-15', section: 'spine', kind: 'correction', prs: [11],
    text: 'The T10–T11 disc was drawn as a chip of 0.12 ml, all the segmentation held of it; it is now drawn as the calcified disc the CT shows, 3.5 mm thick, with its calcification inside it.' },
  { date: '2026-11-13', section: 'cortex', kind: 'correction', prs: [9],
    text: 'The anterior transverse temporal gyri were said to lie above the planum temporale; they lie in front of it, separated from it by Heschl’s sulcus.' },
  { date: '2026-11-12', section: 'skullbase', kind: 'correction', prs: [5],
    text: 'The default model’s cerebrum and cerebellum shared 32 ml along the tentorium, with the transverse sinuses inside both; they now lie either side of one tentorium. The cavernous sinus is kept out of the sphenoid sinus’s air (a third of it lay there), and the petrosal sinuses out of the bone (25 to 36 mm of each lay in it).' },
  { date: '2026-11-12', section: 'spine', kind: 'correction', prs: [5],
    text: 'Six nerve roots ran 4 to 5 mm deep in the vertebrae, and the vertebral artery up to 3.6 mm into the bone at C2; both are now led round the bone. The canal is measured between the pedicles, so every level’s width and area change (L5: 38.0 mm wide before, 28.5 mm now).' },
  { date: '2026-11-12', section: 'brainstem', kind: 'correction', prs: [5],
    text: 'The brainstem model had been fitted to the far wall of the cisterns round it, so it was about 3 mm too large all round and its fourth ventricle lay in the tegmentum; it is now fitted to the brainstem’s own surface, and the 58 structures placed by the fit moved with it, by a median of 5.7 mm.' },
  { date: '2026-11-12', section: 'skullbase', kind: 'correction', prs: [6],
    text: 'Each surgical view’s card now takes its figures for the bone removed from the cut as it is drawn.' },
  { date: '2026-11-12', section: 'spine', kind: 'correction', prs: [1],
    text: 'The level card named the wrong root at the cervical discs; it now names C6 at C5–C6 and C8 at C7–T1. The C2 pedicle screw series is given as 20 individuals, not 38 patients.' },
  { date: '2026-11-12', section: 'vascular', kind: 'correction', prs: [1],
    text: 'Seven lesion parts drawn on the left were marked as right, so choosing the left side hid them; and the AVM outcome columns are “unchanged or improved” (133 of 200), not “modified Rankin Scale 0–2” (138 of 200).' },
  { date: '2026-11-12', section: 'cortex', kind: 'correction', prs: [1],
    text: 'The superior occipital gyrus and sulcus are coloured as occipital cortex, and the angular gyrus text is corrected, with a note on its card.' },

  { date: '2026-11-28', section: 'skullbase', kind: 'addition', prs: [60],
    text: 'Tonsillar herniation on the default model: the cerebellar tonsils drawn down through the foramen magnum, with a slider from rest to the full shape, an illustration and not a simulation.' },
  { date: '2026-11-26', section: 'skullbase', kind: 'addition', prs: [59],
    text: 'Trigeminal neuralgia views: a microvascular decompression from inside the posterior fossa, and the percutaneous route through the foramen ovale.' },
  { date: '2026-11-26', section: 'cortex', kind: 'addition', prs: [58],
    text: 'Surgical regions for glioma surgery: the supplementary motor area, the insula, the dominant frontal operculum, the dominant temporal lobe and the parietal lobe, each with the cortex to spare and the tracts under it.' },
  { date: '2026-11-25', section: 'cortex', kind: 'addition', prs: [57],
    text: 'Syndromes as a way in: pick a classic syndrome and the cortex usually tied to it is drawn, with a card on what it is, where it lies and how firm that tie is.' },
  { date: '2026-11-25', section: 'skullbase', kind: 'addition', prs: [56],
    text: 'A teaching tour of the pterional approach in six steps, each sentence taken from the approach’s card with its source.' },
  { date: '2026-11-25', section: 'site', kind: 'addition', prs: [55],
    text: 'A text version of every 3D view, listing what it shows.' },
  { date: '2026-11-24', section: 'skullbase', kind: 'addition', prs: [48],
    text: 'Positions can be read from a chosen landmark, in the skull base and the ventricles sections.' },
  { date: '2026-11-23', section: 'tracts', kind: 'addition', prs: [34],
    text: 'The acoustic radiation is back, drawn as a shell from a population atlas and hidden until asked for; no fibres are drawn inside it.' },
  { date: '2026-11-19', section: 'site', kind: 'addition', prs: [28],
    text: 'Save the 3D view as an image with its sources and licences; a list of every reference the cards in view cite; a bar to show, fade or isolate the selected structure; MRI slices in the cortex section.' },
  { date: '2026-11-18', section: 'brainstem', kind: 'addition', prs: [25],
    text: 'Four more tracts drawn as streamlines (the medial longitudinal fasciculus, the central tegmental tract, the spinothalamic tract and the lateral lemniscus); the trigeminal nerve’s card says where its four nuclei lie, which are not drawn.' },
  { date: '2026-11-17', section: 'skullbase', kind: 'addition', prs: [22],
    text: 'A subtemporal view on both models, with a slider that lifts the temporal lobe.' },
  { date: '2026-11-17', section: 'skullbase', kind: 'addition', prs: [21],
    text: 'The surgical views draw the structures their texts name beyond the opening, such as the optic chiasm, the communicating arteries and the basilar artery in the pterional views.' },
  { date: '2026-11-16', section: 'vascular', kind: 'addition', prs: [19],
    text: 'The Grading page covers lesions that have not bled: the rupture risk of unruptured aneurysms, and the randomised trial on unruptured AVMs.' },
  { date: '2026-11-16', section: 'ventricles', kind: 'addition', prs: [18],
    text: 'The ETV Success Score, Frazier’s point, and the third ventricle’s roof and other walls.' },
  { date: '2026-11-16', section: 'skullbase', kind: 'addition', prs: [17],
    text: 'What each triangle of the cavernous sinus holds, and what limits the drilling of the condyle in the far lateral approach.' },
  { date: '2026-11-16', section: 'dbs', kind: 'addition', prs: [15],
    text: 'The regulatory status of each indication and target in the US and the EU, with sources.' },
  { date: '2026-11-16', section: 'dbs', kind: 'addition', prs: [14],
    text: 'Each indication card explains its circuit, with a schematic whose boxes and arrows open the structures they stand for.' },
  { date: '2026-11-15', section: 'dbs', kind: 'addition', prs: [13],
    text: 'The side effects of stimulation for each target, and what current reaching each landmark does.' },
  { date: '2026-11-15', section: 'dbs', kind: 'addition', prs: [12],
    text: 'Views that show the subthalamic nucleus open with the whole nucleus; its functional zones can be chosen.' },
  { date: '2026-11-15', section: 'skullbase', kind: 'addition', prs: [11],
    text: 'The surgical views open with their shapes fully on; the far lateral view lifts the tonsil and draws the cerebellum back with sliders, and the pterional view drills the sphenoid ridge, with switches for the ridge intact and for an anterior clinoidectomy.' },
  { date: '2026-11-24', section: 'site', kind: 'site', prs: [1, 6, 7, 9, 23, 29, 35, 36, 45, 46, 47, 49, 50, 51, 52, 54],
    text: 'Views download only what they draw; keyboard, screen-reader and phone use are better; the legend can sit on the view or beside it; links keep more of a view; the reference lists are checked against their records; dependencies are updated.' },
];
