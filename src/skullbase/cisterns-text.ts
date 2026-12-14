/**
 * The cisterns' cards on skull base v3 (14 December 2026; the borders are the owner's chosen rules of that day): the
 * suprasellar (chiasmatic), interpeduncular and prepontine cisterns, taken from this CT (pipeline/skullbase_v3_cisterns.py).
 * What the sources say comes from open full texts, each quote checked word for word against the saved text by script
 * (.claude/fable-jobs-2026-12-07/reset/cisterns-build/sources/verify_quotes.py): Volovici 2020 (PMC7415027), Pescatori
 * 2023 (PMC10605941), Villanueva 2023 (PMC10070334), Pérez-Carrillo 2026 (PMC13224219), Dias 2014 (PMC4337143).
 * Yaşargil's and Rhoton's descriptions are not openly readable and are not cited. CS_REFS joins APPROACH_REFS.
 * TODO(verify): the last pages of Volovici 2020 and Dias 2014 are not in their PMC records; given as the first page.
 */
import type { ApproachRef, ApproachSection } from './approaches';
import type { CisternId } from './cisterns';

const doi = (d: string) => `https://doi.org/${d}`;
/** the references the cisterns' cards add to APPROACH_REFS */
export const CS_REFS: ApproachRef[] = [
  { id: 'volovici2020', pmid: '32193727', pmcid: 'PMC7415027', shortLabel: 'Volovici 2020', url: doi('10.1007/s00701-020-04290-0'),
    citation: 'Volovici V, Varvari I, Dirven CMF, Dammers R. The membrane of Liliequist—a safe haven in the middle of the brain. A narrative review. Acta Neurochir (Wien). 2020;162(9):2235. doi:10.1007/s00701-020-04290-0.' },
  { id: 'pescatori2023', pmid: '37892024', pmcid: 'PMC10605941', shortLabel: 'Pescatori 2023', url: doi('10.3390/diagnostics13203203'),
    citation: 'Pescatori L, Taurone S, Ciccarelli A, Palmieri M, Serraino A, Artico M, et al. Petroclival clinoidal folds and arachnoidal membranes of the anteromedial incisural space: clinical anatomy for neuro critical care. Diagnostics (Basel). 2023;13(20):3203. doi:10.3390/diagnostics13203203.' },
  { id: 'villanueva2023', pmid: '37025519', pmcid: 'PMC10070334', shortLabel: 'Villanueva 2023', url: doi('10.25259/SNI_1095_2022'),
    citation: 'Villanueva P, Baldoncini M, Forlizzi V, Campero A, Rangel CC, Granja JO, et al. Microneurosurgical anatomy of the basal cisterns: a brief review for cisternostomy. Surg Neurol Int. 2023;14:97. doi:10.25259/SNI_1095_2022.' },
  { id: 'perezcarrillo2026', pmid: '42232399', pmcid: 'PMC13224219', shortLabel: 'Pérez-Carrillo 2026', url: doi('10.25259/SNI_362_2026'),
    citation: 'Pérez-Carrillo N, Baldoncini M, Contreras Salazar A, Campero A, Forlizzi VA, Pérez Cruz JC, et al. Subarachnoid cisterns as surgical corridors: integrating microsurgical anatomy and neuroimaging for intracranial navigation. Surg Neurol Int. 2026;17:283. doi:10.25259/SNI_362_2026.' },
  { id: 'dias2014', pmid: '25741076', pmcid: 'PMC4337143', shortLabel: 'Dias 2014', url: doi('10.1590/0100-3984.2013.1809'),
    citation: 'Dias DA, Castro FLO, Yared JH, Lucas Júnior A, Ferreira Filho LA, Ferreira NFPD. Liliequist membrane: radiological evaluation, clinical and therapeutic implications. Radiol Bras. 2014;47(3):182. doi:10.1590/0100-3984.2013.1809.' },
];

type Claim = ApproachSection['claims'][number];
const c = (text: string, ...refIds: string[]): Claim => ({ text, refIds });

/** the view's description (the "Cisterns" system) */
export const CISTERNS_SUMMARY = 'Three basal cisterns taken from this patient’s CT, where it reads as fluid between the bone, the vessels, the nerves and the fitted brain: the suprasellar (chiasmatic), the interpeduncular and the prepontine cistern, drawn see-through. A CT does not show the arachnoid membranes between them, so their borders with one another are rules on the model’s landmarks, which each card states. The bone is see-through.';

/** said on every cistern's card */
export const CISTERN_NOTE = 'Taken from this patient’s CT, where it reads as fluid. Its borders with the neighbouring cisterns are rules of this model, drawn on its landmarks: a CT does not show the arachnoid membranes between them.';

/** what this CT does not show, said on every cistern's card (the cistern test of 12 December 2026) */
export const CISTERNS_NOT_SHOWN = 'The cerebellopontine, ambient, quadrigeminal and Sylvian cisterns and the cisterna magna are not drawn: on this CT they do not read as fluid.';

/** each cistern's borders, as the rules the step draws them by (one sentence each), with what the sources say of the
 * membrane or limit the rule stands for */
export const CS_BORDERS: Record<CisternId, Claim[]> = {
  suprasellar: [
    c('Behind, against the interpeduncular cistern (rule): the plane through the dorsum sellae and both posterior clinoid processes, where Liliequist’s membrane arises; its diencephalic leaf, running on up and back to the mammillary bodies, separates the two cisterns; this model has no mammillary bodies, so the plane is a chosen rule.', 'volovici2020', 'pescatori2023', 'villanueva2023', 'perezcarrillo2026'),
    c('At the sides, against the carotid cisterns (rule): the sagittal plane at the inner wall of each supraclinoid internal carotid artery as drawn; the sources name the carotid cistern as the chiasmatic cistern’s lateral limit, separated by the medial carotid membrane.', 'perezcarrillo2026'),
    c('Its top (rule): where the fluid ends on this CT, capped level at the chiasm’s height on this CT; the fluid above the cap, in front of and above the chiasm beside the anterior communicating artery, is left out. The sources put the cistern of the lamina terminalis, which holds the anterior communicating artery complex, just above the chiasmatic cistern.', 'perezcarrillo2026'),
    c('In front and below: the bone (the sources give the limbus sphenoidale as its front limit), the pituitary gland and the dura of the sella as the model draws them.', 'perezcarrillo2026'),
  ],
  interpeduncular: [
    c('In front, against the suprasellar cistern (rule): the plane through the dorsum sellae and both posterior clinoid processes (see the suprasellar cistern); the sources place the interpeduncular cistern behind the pituitary stalk.', 'perezcarrillo2026', 'villanueva2023'),
    c('Below, against the prepontine cistern (rule): the plane from the dorsum sellae back to the upper border of the fitted pons at its front, the course of the mesencephalic leaf of Liliequist’s membrane, which runs back and down to the pontomesencephalic sulcus and separates the two cisterns incompletely.', 'villanueva2023', 'volovici2020', 'pescatori2023', 'perezcarrillo2026'),
    c('At the sides (rule): the sagittal planes through the posterior clinoid processes, to which Liliequist’s membrane extends; the sources also describe the membrane reaching the oculomotor nerves at the sides. No source read gives the posterior clinoid as this cistern’s lateral limit: it is a rule of this model.', 'villanueva2023', 'volovici2020'),  // TODO(verify)
    c('Its top: the same rule as the suprasellar cistern’s; behind, the fitted brainstem.'),
  ],
  prepontine: [
    c('Above, against the interpeduncular cistern (rule): the plane from the dorsum sellae to the upper border of the fitted pons at its front (the mesencephalic leaf of Liliequist’s membrane, its roof).', 'villanueva2023', 'perezcarrillo2026'),
    c('Below (rule): the level of the lower border of the fitted pons at its front; the sources put a thickened membrane about the pontomedullary junction between it and the premedullary cistern.', 'villanueva2023'),
    c('At the sides (rule): the sagittal planes through the apices of the petrous bones. The sources place it between the right and left anterior pontine membranes, with the cerebellopontine cisterns lateral to them; this model has no landmark for those membranes, and no source read gives the petrous apex as the limit: it is a rule of this model.', 'villanueva2023', 'perezcarrillo2026'),  // TODO(verify)
    c('In front, the clivus; behind, the fitted pons.', 'villanueva2023'),
  ],
};

/** what the sources list in each cistern, and how complete its membranes are */
export const CS_SOURCES: Record<CisternId, Claim[]> = {
  suprasellar: [
    c('The chiasmatic cistern contains the optic nerves and chiasm, the pituitary stalk and the superior hypophyseal, ophthalmic and infundibular arteries (Pérez-Carrillo 2026; Villanueva 2023 lists the venous plexus of the chiasm and stalk too).', 'perezcarrillo2026', 'villanueva2023'),
    c('Liliequist’s membrane, chiefly its diencephalic leaf, shuts the interpeduncular cistern off from the chiasmatic cistern completely in about 10–30 % of cases (Dias 2014); it is a complex and variable structure, whose diencephalic leaf inserts at the anterior border of the mammillary bodies in 75 % of cases in Volovici 2020’s review.', 'dias2014', 'volovici2020'),
  ],
  interpeduncular: [
    c('Pérez-Carrillo 2026 lists the basilar bifurcation, the peduncular segments of the posterior cerebral arteries with the thalamoperforating arteries, the peduncular segments of the superior cerebellar arteries, the posterior communicating arteries, the basal vein of Rosenthal and the interpeduncular segment of the oculomotor nerve among its contents.', 'perezcarrillo2026'),
  ],
  prepontine: [
    c('The basilar artery runs through it as its central axis; Villanueva 2023 adds the abducens nerve on its way to Dorello’s canal and the origin of the anterior inferior cerebellar artery, and Pescatori 2023 describes the abducens nerve ascending within it. Pérez-Carrillo 2026 lists the basilar artery and its veins.', 'villanueva2023', 'pescatori2023', 'perezcarrillo2026'),
  ],
};

/** the model's structures that stand for what the sources list in each cistern (the card names those the measurement
 * does not find in it; veins are not measured) */
export const CS_EXPECTED: Record<CisternId, string[]> = {
  suprasellar: ['Optic nerve (II)', 'Optic chiasm', 'Pituitary stalk', 'Ophthalmic artery'],
  interpeduncular: ['Basilar artery', 'Posterior cerebral artery (P1–P2)', 'Superior cerebellar artery', 'Posterior communicating artery', 'Oculomotor nerve (III)'],
  prepontine: ['Basilar artery', 'Abducens nerve (VI)', 'Anterior inferior cerebellar artery'],
};
