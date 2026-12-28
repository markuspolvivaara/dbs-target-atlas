/**
 * The tonsillar herniation card on skull base v3: both cerebellar tonsils drawn down through the foramen magnum against the
 * back of the medulla, an illustration of the shape and not a simulation. What the sources say comes from open full texts,
 * each claim checked against them (November 2026): Olaru 2024 (PMC11610721), Sahuquillo 2023 (PMC10380265), Massimi 2022
 * (PMC8789635), Milhorat 2010 (PMC2887504), Schmidt 2018 (PMC5809772), Benghanem 2020 (PMC6945639), Tam 2022
 * (PMC9560699), Lucia 2023 (PMC10149688), Zdilla 2017 (PMC5634107), Bruneau 2008 (PMC2077911), Miao 2020 (PMC7646108),
 * Błaszczyk 2024 (PMC11352334), Engelborghs 2017 (PMC5454085), Nagra 2011 (PMC3086327), Joffe 2026 (PMC13250276).
 * Dunn 2002, the source of the “one third” figure, is free to read in PMC (PMC1765599) but not open access, and was not
 * checked: it is given only as Olaru reports it. HN_REFS joins
 * APPROACH_REFS; bruneau2008 is that list’s own entry.
 */
import type { ApproachRef, ApproachSection } from './approaches';

/**
 * The brain herniation view is shelved (the owner's decision of 14 December 2026: the uncal and subfalcine views could not
 * be drawn convincingly, "I'd rather have none than a few"). While true, the tonsillar view is not in the view list, its
 * slider, card, legend items and Sources note are not shown, its meshes are not fetched, and an old link to it opens the
 * model's default view. Its code, pipeline step, meshes, manifest items and tests stay: set this to false to bring the
 * tonsillar view back. (It lives here, not in herniation.ts, so that the references list can read it without loading
 * the report; herniation.ts re-exports it.)
 */
export const HERNIATION_SHELVED = true;

const doi = (d: string) => `https://doi.org/${d}`;
/** the references the tonsillar card adds to APPROACH_REFS (bruneau2008 is already there) */
export const HN_REFS: ApproachRef[] = [
  { id: 'olaru2024', pmid: '39625776', pmcid: 'PMC11610721', shortLabel: 'Olaru 2024', url: doi('10.5811/westjem.18500'),
    citation: 'Olaru C, Langberg S, McCoin NS. A review of the clinical presentation, causes, and diagnostic evaluation of increased intracranial pressure in the emergency department. West J Emerg Med. 2024;25(6):1003–1010. doi:10.5811/westjem.18500.' },
  { id: 'sahuquillo2023', pmid: '37510741', pmcid: 'PMC10380265', shortLabel: 'Sahuquillo 2023', url: doi('10.3390/jcm12144626'),
    citation: 'Sahuquillo J, Moncho D, Ferré A, López-Bermeo D, Sahuquillo-Muxi A, Poca MA. A critical update of the classification of Chiari and Chiari-like malformations. J Clin Med. 2023;12(14):4626. doi:10.3390/jcm12144626.' },
  { id: 'massimi2022', pmid: '34097175', pmcid: 'PMC8789635', shortLabel: 'Massimi 2022', url: doi('10.1007/s10072-021-05317-9'),
    citation: 'Massimi L, Peretta P, Erbetta A, Solari A, Farinotti M, Ciaramitaro P, et al. Diagnosis and treatment of Chiari malformation type 1 in children: the International Consensus Document. Neurol Sci. 2022;43(2):1311–1326. doi:10.1007/s10072-021-05317-9.' },
  { id: 'milhorat2010', pmid: '20440631', pmcid: 'PMC2887504', shortLabel: 'Milhorat 2010', url: doi('10.1007/s00701-010-0636-3'),
    citation: 'Milhorat TH, Nishikawa M, Kula RW, Dlugacz YD. Mechanisms of cerebellar tonsil herniation in patients with Chiari malformations as guide to clinical management. Acta Neurochir (Wien). 2010;152(7):1117–1127. doi:10.1007/s00701-010-0636-3.' },
  { id: 'schmidt2018', pmid: '29472865', pmcid: 'PMC5809772', shortLabel: 'Schmidt 2018', url: doi('10.3389/fphys.2018.00011'),
    citation: 'Schmidt EA, Despas F, Pavy-Le Traon A, Czosnyka Z, Pickard JD, Rahmouni K, et al. Intracranial pressure is a determinant of sympathetic activity. Front Physiol. 2018;9:11. doi:10.3389/fphys.2018.00011.' },
  { id: 'benghanem2020', pmid: '31907011', pmcid: 'PMC6945639', shortLabel: 'Benghanem 2020', url: doi('10.1186/s13054-019-2718-9'),
    citation: 'Benghanem S, Mazeraud A, Azabou E, Chhor V, Shinotsuka CR, Claassen J, et al. Brainstem dysfunction in critically ill patients. Crit Care. 2020;24(1):5. doi:10.1186/s13054-019-2718-9.' },
  { id: 'tam2022', pmid: '36248113', pmcid: 'PMC9560699', shortLabel: 'Tam 2022', url: doi('10.1016/j.bas.2021.100850'),
    citation: 'Tam SKP, Chia J, Brodbelt A, Foroughi M. Assessment of patients with a Chiari malformation type I. Brain Spine. 2022;2:100850. doi:10.1016/j.bas.2021.100850.' },
  { id: 'lucia2023', pmid: '37139059', pmcid: 'PMC10149688', shortLabel: 'Lucia 2023', url: doi('10.3389/fneur.2023.1165258'),
    citation: 'Lucia K, Reitz S, Hattingen E, Steinmetz H, Seifert V, Czabanka M. Predictors of clinical outcomes in space-occupying cerebellar infarction undergoing suboccipital decompressive craniectomy. Front Neurol. 2023;14:1165258. doi:10.3389/fneur.2023.1165258.' },
  { id: 'zdilla2017', pmid: '29021672', pmcid: 'PMC5634107', shortLabel: 'Zdilla 2017', url: doi('10.4103/jcvjs.jcvjs_62_17'),
    citation: 'Zdilla MJ, Russell ML, Bliss KN, Mangus KR, Koons AW. The size and shape of the foramen magnum in man. J Craniovertebr Junction Spine. 2017;8(3):205–221. doi:10.4103/jcvjs.jcvjs_62_17.' },
  { id: 'miao2020', pmid: '33173421', pmcid: 'PMC7646108', shortLabel: 'Miao 2020', url: doi('10.7150/ijms.49137'),
    citation: 'Miao HL, Zhang DY, Wang T, Jiao XT, Jiao LQ. Clinical importance of the posterior inferior cerebellar artery: a review of the literature. Int J Med Sci. 2020;17(18):3005–3019. doi:10.7150/ijms.49137.' },
  { id: 'blaszczyk2024', pmid: '39199457', pmcid: 'PMC11352334', shortLabel: 'Błaszczyk 2024', url: doi('10.3390/brainsci14080763'),
    citation: 'Błaszczyk M, Ochwat K, Necka S, Kwiecińska M, Ostrowski P, Bonczar M, et al. The arterial anatomy of the cerebellum—a comprehensive review. Brain Sci. 2024;14(8):763. doi:10.3390/brainsci14080763.' },
  { id: 'engelborghs2017', pmid: '28603768', pmcid: 'PMC5454085', shortLabel: 'Engelborghs 2017', url: doi('10.1016/j.dadm.2017.04.007'),
    citation: 'Engelborghs S, Niemantsverdriet E, Struyfs H, Blennow K, Brouns R, Comabella M, et al. Consensus guidelines for lumbar puncture in patients with neurological diseases. Alzheimers Dement (Amst). 2017;8:111–126. doi:10.1016/j.dadm.2017.04.007.' },
  { id: 'nagra2011', pmid: '21541088', pmcid: 'PMC3086327', shortLabel: 'Nagra 2011', url: doi('10.1258/shorts.2011.010113'),
    citation: 'Nagra I, Wee B, Short J, Banerjee AK. The role of cranial CT in the investigation of meningitis. JRSM Short Rep. 2011;2(3):20. doi:10.1258/shorts.2011.010113.' },
  { id: 'joffe2026', pmid: '40356548', pmcid: 'PMC13250276', shortLabel: 'Joffe 2026', url: doi('10.1177/08850666251337684'),
    citation: 'Joffe AR, Martins FMP, Garros D, Thompson AF. Lumbar puncture and brain herniation in acute bacterial meningitis: an updated narrative review. J Intensive Care Med. 2026;41(8):687–705. doi:10.1177/08850666251337684.' },
];

type Claim = ApproachSection['claims'][number];
const c = (text: string, ...refIds: string[]): Claim => ({ text, refIds });
const sec = (title: string, claims: Claim[], measured?: ApproachSection['measured']): ApproachSection => ({ title, claims, ...(measured ? { measured } : {}) });

/** skull base v3 only: what the tonsillar herniation view shows */
export const TONSILLAR_SUMMARY = 'Both cerebellar tonsils drawn down through the foramen magnum until they lie against the back of the medulla, the lower cerebellum following them less and less with distance; the loops of the posterior inferior cerebellar arteries round the tonsils are carried down with them, while the short pieces near their origins on the vertebral arteries hardly move. McRae’s line is drawn from the basion to the opisthion, the line descent is measured from. The slider is an illustration of the shape, from rest to full, not a simulation of the tissue or of the pressure that moves it.';

/** what the sources say about tonsillar herniation, by topic (what moves first, lumbar puncture last) */
export const TONSILLAR_SECTIONS: ApproachSection[] = [
  sec('What moves', [
    c('In tonsillar herniation the cerebellar tonsils are pushed through the foramen magnum into the upper spinal canal, where they compress the medulla (Olaru 2024, a review). Sahuquillo 2023, citing earlier work, calls acquired herniation from raised intracranial volume (a haematoma, a posterior fossa mass, brain swelling or hydrocephalus), known as “coning” in the neurosurgical literature, a potentially fatal acute or subacute displacement of the tonsils through the foramen magnum.', 'olaru2024', 'sahuquillo2023'),
    c('It is kept apart from Chiari malformation: in all the classification proposals Sahuquillo 2023 reviews, herniation from intracranial hypertension, a posterior fossa mass or a spinal dural leak, usually acute or subacute, is separated from the “true” Chiari malformations. The paediatric international consensus calls the transient herniation that results from hydrocephalus or other mass effect acquired tonsillar ectopia, not Chiari malformation type 1.', 'sahuquillo2023', 'massimi2022'),
    c('Pressure from above is not the only cause. Measuring the posterior fossa on CT and MRI in 752 patients with Chiari malformations (741 type I, 11 type II) against 80 healthy controls, Milhorat 2010 suggested five mechanisms of descent, among them intracranial hypertension and intraspinal hypotension. Sahuquillo 2023, citing earlier reports, says a significant spinal cerebrospinal fluid leak creates a pressure gradient between the intracranial and spinal compartments that provokes herniation, even death if the leak is severe; in one patient with a spinal leak the tonsils lay 14 mm below McRae’s line and went back up eight months after epidural blood patches.', 'milhorat2010', 'sahuquillo2023'),
  ]),
  sec('The signs and why', [
    c('Tonsillar herniation, compressing the medulla, may cause cardiorespiratory impairment, hypertension, a high pulse pressure and Cheyne–Stokes breathing, and also pinpoint pupils, flaccid paralysis and sudden death (Olaru 2024). Citing Dunn 2002 (free to read in PMC but not openly licensed, and not checked here), Olaru puts the combination of bradycardia, hypertension and irregular breathing, Cushing’s reflex, at about one third of cases of tonsillar herniation.', 'olaru2024'),
    c('Sahuquillo 2023, citing earlier work, says herniation from high intracranial pressure may end in Cushing’s triad and death if the cause is not treated promptly and breathing is not supported. Schmidt 2018, citing earlier work, describes the Cushing response to a massive rise in intracranial pressure as generally considered an agonal, terminal event of brainstem ischaemia, which directly activates the sympatho-excitatory neurons of the ventrolateral medulla, though whether it is a pathological response or a physiological reflex is still debated. In a preliminary experiment in 4 anaesthetised mice, without statistical analysis, it came at an intracranial pressure of 50 mmHg and was followed by respiratory arrest and a quick death.', 'sahuquillo2023', 'schmidt2018'),
    c('The drive to breathe arises in the latero-rostro-ventral medulla, whose pre-Bötzinger complex and parafacial respiratory group control inspiration and expiration; injury to the rostro-ventral medulla gives ataxic breathing (irregular pauses and apnoea) and central apnoea, associated with poor outcomes. Benghanem 2020, a review, writes of medullary injury in general, not of herniation, but holds, citing earlier work, that in comatose brain-injured patients assessing the brainstem reflexes is crucial to detecting uncal or tonsillar herniation.', 'benghanem2020'),
  ]),
  sec('How far: the line and the thresholds', [
    c('For Chiari malformation type I, descent is traditionally measured on the midline sagittal T1 or T2 MRI, as the perpendicular distance from the tip of the tonsil to McRae’s line, drawn across the foramen magnum from the basion to the opisthion (Tam 2022; Sahuquillo 2023). In healthy adults the tonsils usually lie above the level of the foramen magnum (Sahuquillo 2023, a general statement).', 'tam2022', 'sahuquillo2023'),
    c('For Chiari malformation type I, Tam 2022 cites one group’s grading, the tonsils normal up to 3 mm, borderline at 3–5 mm and pathological beyond 5 mm, and two reports’ suggested cut-offs by age: 6 mm up to 10 years, 5 mm at 10–30, 4 mm at 30–70 and 3 mm over 70. The tonsils’ rise with age, it suggests, may have more to do with the brain’s gradual loss of volume. Citing Jussila 2021, it calls the number of millimetres relatively unhelpful on its own, unless the descent is progressive.', 'tam2022'),
    c('In the absence of a better radiological definition, the paediatric international consensus took Chiari malformation type 1 as one or both tonsils at least 5 mm below McRae’s line, or 3–5 mm with syringomyelia or peg-like tonsils (Massimi 2022); Milhorat 2010 cites the radiographic definition as 5 mm or more below the foramen magnum. Sahuquillo 2023 reports that the adult international consensus requires 5 mm for the diagnosis and calls 3–5 mm a borderline ectopia deserving follow-up in symptomatic patients, a definition only 83.7 % of an international jury agreed with.', 'massimi2022', 'milhorat2010', 'sahuquillo2023'),
    c('No open series found for this card gives the depth of descent in millimetres in acute herniation from raised intracranial pressure; the 14 mm above is one patient with a spinal leak. Lucia 2023 scored it on CT only as present, the tonsils visible below the foramen magnum on one or both sides, or absent: in 51 patients operated on for a space-occupying cerebellar infarct, it was present in 1 of 40 imaged at admission (2.5 %) and in 38 of 46 imaged just before surgery (83 %), while of all 51, those with a Glasgow Coma Scale score of 12–15 fell from 39 (77 %) to 8 (16 %).', 'lucia2023'),
  ], 'hnTonsillar'),
  sec('The foramen magnum and its vessels', [
    c('On CT in 80 healthy controls the foramen magnum measured 32.5 ± 3.17 mm from the inner surface of the basion to that of the opisthion, and 30.8 ± 3.74 mm across, Milhorat 2010’s “transverse diameter” being the widest interval between the inner surfaces of the occipital condyles. Measured in ImageJ on digital images of 152 crania (61 male, 63 female, 28 of uncertain sex or unsexed subadults), Zdilla 2017 found it 37.11 ± 3.95 mm long and 32.45 ± 3.04 mm wide; the methods and samples differ.', 'milhorat2010', 'zdilla2017'),
    c('After piercing the lateral occipito-atlantal dura, the vertebral artery becomes its intradural V4 segment, which ascends past the occipital condyle, the hypoglossal canal and the jugular tubercle to the front of the pontomedullary sulcus and joins its partner to form the basilar artery. Its main branch, the posterior inferior cerebellar artery, arises at, above or below the level of the foramen magnum (Bruneau 2008); Miao 2020 cites an origin on average about 16 or 17 mm below the vertebrobasilar junction, and an extradural origin in 0.4–20.8 %.', 'bruneau2008', 'miao2020'),
    c('The artery’s tonsillomedullary segment begins where it passes behind the glossopharyngeal, vagus and accessory rootlets (Miao 2020). Błaszczyk 2024, citing Rhoton, describes it running from the medulla to near the tonsil’s apex, at its lower end, where it forms a caudal loop, and then climbing the tonsil’s medial surface.', 'miao2020', 'blaszczyk2024'),
  ]),
  sec('Lumbar puncture', [
    c('A consensus guideline, drawing on the literature, names an intracranial space-occupying lesion with mass effect, and a posterior fossa mass, as the most important contraindication to lumbar puncture, because it can lead to herniation of the cerebellar tonsils whatever the volume of cerebrospinal fluid sampled; patients with an Arnold–Chiari malformation, it adds, are prone to tonsillar herniation, sometimes even after small volumes. By consensus (evidence level III), it holds that CT or MRI of the brain should at least be done first when such a lesion, raised cerebrospinal fluid pressure or tonsillar herniation is suspected.', 'engelborghs2017'),
    c('In adults with bacterial meningitis, Nagra 2011 cites brain herniation after lumbar puncture in 2–5 %, of unstated type, citing two earlier papers, one a review of 493 episodes in adults; in a series of 445 children it cites, 4.3 % had clinical signs of herniation (the series is not said to be of herniation after lumbar puncture, and Nagra cites it for herniation without one too), and CT at the time of herniation was normal in 5 of 14 (36 %). Joffe 2026 cites Costerus 2018: of 47 patients who deteriorated acutely within 8 hours of a lumbar puncture, 43 had had a CT beforehand, normal in 17 (40 %).', 'nagra2011', 'joffe2026'),
    c('In Joffe 2026’s own case, an infant with bacterial meningitis who had had apnoea and tonic posturing, CT just under 4 hours after a lumbar puncture showed tonsillar herniation, early uncal herniation and obstructive hydrocephalus from occlusion at the foramen magnum, with early ischaemic change in both posterior inferior cerebellar artery territories, and MRI after the operation diffuse ischaemia in the posterior inferior cerebellar hemispheres on both sides; this pattern, the authors write, is seen specifically with acute, severe downward tonsillar herniation, which compresses or compromises both posterior inferior cerebellar arteries as they come off the high vertebral arteries. Reviewing 14 case reports, 23 observational studies or systematic reviews, 28 narrative reviews and 9 guidelines, they note that no randomised trial shows whether the patients who herniated would have done so without the puncture.', 'joffe2026'),
  ]),
];

/** what this model cannot show in the tonsillar herniation view */
export const TONSILLAR_NOT_SHOWN = 'The shape is an illustration drawn by rule, not a simulation: at full, the tonsils’ lowest points lie up to 8 mm below McRae’s line, a depth chosen to show the herniation, not taken from a series (a tonsil whose way down the bone as drawn cuts off goes only as far as it can: here the right, 4.5 mm), and the cerebellum above follows them less and less, its move cut short where it would reach bone. The cerebellum and brainstem are one adult’s anatomical model (Z-Anatomy) fitted into this CT, not this patient’s own; the medulla, the fourth ventricle and the vertebral arteries stay where they are, and the medulla is not drawn compressed. The dura round the foramen magnum, the arachnoid and the cisterna magna are not drawn, and this CT has no atlas (C1) or spine below the foramen magnum. The loops of the posterior inferior cerebellar arteries round the tonsils are moved with them by rule; their origins stay with the vertebral arteries.';
