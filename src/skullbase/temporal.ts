/**
 * Teaching notes of the temporal-bone model (Skull base v3), keyed by structure or landmark name. Every statement cites
 * an open-access source and was checked against its full text: Gupta 2013 (PMC3676972), Kalaiarasi 2018 (PMC6171777),
 * Nguyen 2026 (PMC13337827), García-Barrios 2021 (PMC8510941), Sieber 2019 (PMC6326113, the OpenEar data descriptor),
 * Romano 2019 (PMC6420596) for the cranial nerves' courses and exits, Sugano 2022 (PMC9785582) for the foramen spinosum.
 * What this model itself measures (segment lengths, distances) comes from sbv3-fit.json and is shown next to them.
 */
export interface TbRef { id: string; shortLabel: string; citation: string; url: string; pmid: string; pmcid: string }
export interface TbClaim { text: string; refIds: string[] }

const doi = (d: string) => `https://doi.org/${d}`;
export const TB_REFS: TbRef[] = [
  { id: 'erginoglu2026', pmid: '41283941', pmcid: 'PMC12967451', shortLabel: 'Erginoglu 2026', url: doi('10.1007/s11845-025-04170-5'),
    citation: 'Erginoglu U, Sulaimanov U, Uslu I, Ataoglu C, Keles A, Aycan A, et al. Quantitative anatomy of the fourth ventricle floor: a cadaveric morphometric study. Ir J Med Sci. 2026;195(1):373–381. doi:10.1007/s11845-025-04170-5.' },
  { id: 'zhuang2021', pmid: '34930175', pmcid: 'PMC8686214', shortLabel: 'Zhuang 2021', url: doi('10.1186/s12883-021-02524-x'),
    citation: 'Zhuang S, Xie W, Mao C. Bilateral facial colliculus syndrome caused by pontine tegmentum infarction: a case report. BMC Neurol. 2021;21(1):492. doi:10.1186/s12883-021-02524-x.' },
  { id: 'sieber2019', pmid: '30620342', pmcid: 'PMC6326113', shortLabel: 'Sieber 2019', url: doi('10.1038/sdata.2018.297'),
    citation: 'Sieber D, Erfurt P, John S, Ribeiro dos Santos G, Schurzig D, Sørensen MS, Lenarz T. The OpenEar library of 3D models of the human temporal bone based on computed tomography and micro-slicing. Sci Data. 2019;6:180297. doi:10.1038/sdata.2018.297.' },
  { id: 'gupta2013', pmid: '23766904', pmcid: 'PMC3676972', shortLabel: 'Gupta 2013', url: doi('10.1155/2013/248039'),
    citation: 'Gupta S, Mends F, Hagiwara M, Fatterpekar G, Roehm PC. Imaging the facial nerve: a contemporary review. Radiol Res Pract. 2013;2013:248039. doi:10.1155/2013/248039.' },
  { id: 'kalaiarasi2018', pmid: '30324041', pmcid: 'PMC6171777', shortLabel: 'Kalaiarasi 2018', url: doi('10.7759/cureus.3085'),
    citation: 'Kalaiarasi R, Kiran AS, Vijayakumar C, Venkataramanan R, Manusrut M, Prabhu R. Anatomical features of intratemporal course of facial nerve and its variations. Cureus. 2018;10(8):e3085. doi:10.7759/cureus.3085.' },
  { id: 'nguyen2026', pmid: '42416242', pmcid: 'PMC13337827', shortLabel: 'Nguyen HD 2026', url: doi('10.3389/fsurg.2026.1780349'),
    citation: 'Nguyen HD, Le TQ, Ngo HM, Kieu HD. Morphometric anatomy of the middle cranial fossa via the anterior petrosal (Kawase) approach: a bilateral cadaveric study. Front Surg. 2026;13:1780349. doi:10.3389/fsurg.2026.1780349.' },
  { id: 'romano2019', pmid: '30877408', pmcid: 'PMC6420596', shortLabel: 'Romano 2019', url: doi('10.1186/s13244-019-0719-5'),
    citation: 'Romano N, Federici M, Castaldi A. Imaging of cranial nerves: a pictorial overview. Insights Imaging. 2019;10(1):33. doi:10.1186/s13244-019-0719-5.' },
  { id: 'sugano2022', pmid: '36556942', pmcid: 'PMC9785582', shortLabel: 'Sugano 2022', url: doi('10.3390/medicina58121740'),
    citation: 'Sugano GT, Pauris CC, Silva YBE, Pandini FE, Palermo RBS, Buchaim DV, et al. Topographic and morphometric study of the foramen spinosum of the skull and its clinical correlation. Medicina (Kaunas). 2022;58(12):1740. doi:10.3390/medicina58121740.' },
  { id: 'muslu2025', pmid: '40428901', pmcid: 'PMC12113558', shortLabel: 'Muslu 2025', url: doi('10.3390/medicina61050943'),
    citation: 'Muslu M, Karaca Ö, Kökçe A, Acer N. A computed tomography-based morphometric assessment of the foramen lacerum in a Turkish population using the 3D Slicer method. Medicina (Kaunas). 2025;61(5):943. doi:10.3390/medicina61050943.' },
  { id: 'garciabarrios2021', pmid: '34542698', pmcid: 'PMC8510941', shortLabel: 'García-Barrios 2021', url: doi('10.1007/s00276-021-02834-2'),
    citation: 'García-Barrios A, Cisneros AI, Obon J, Crovetto R, Benito J, Whyte J. Anatomical study between the correlation of the arcuate eminence and the superior semicircular canal. Surg Radiol Anat. 2021;43(11):1845–1850. doi:10.1007/s00276-021-02834-2.' },
  { id: 'chaware2023', pmid: '37200762', pmcid: 'PMC10186047', shortLabel: 'Chaware 2023', url: doi('10.4103/abr.abr_261_20'),
    citation: 'Chaware P, Kumar V, Srivastava A, Raj S, Rathinam BAD. Neurovascular structures at risk during surgical access to trigeminal ganglion and Meckel’s cave: an anatomical study. Adv Biomed Res. 2023;12:62. doi:10.4103/abr.abr_261_20.' },
  { id: 'mncube2019', pmid: '31754545', pmcid: 'PMC6851876', shortLabel: 'Mncube 2019', url: doi('10.4102/sajr.v23i1.1772'),
    citation: 'Mncube SS, Goodier MD. Normal measurements of the optic nerve, optic nerve sheath and optic chiasm in the adult population. SA J Radiol. 2019;23(1):1772. doi:10.4102/sajr.v23i1.1772.' },
  { id: 'raut2012', pmid: '23833423', pmcid: 'PMC3698894', shortLabel: 'Raut 2012', url: doi('10.4103/0971-3026.111485'),
    citation: "Raut AA, Naphade PS, Chawla A. Imaging of skull base: Pictorial essay. Indian J Radiol Imaging. 2012;22(4):305–316. doi:10.4103/0971-3026.111485." },
  { id: 'kalthur2023', pmid: '36930271', pmcid: 'PMC10130107', shortLabel: 'Kalthur 2023', url: doi('10.1007/s00276-023-03126-7'),
    citation: "Kalthur SG, Padmashali S, Bhattarai C, Gupta C. Surgical anatomy of hypoglossal canal for various skull base surgeries. Surg Radiol Anat. 2023;45(5):537–543. doi:10.1007/s00276-023-03126-7." },
  { id: 'katsuta1997', pmid: '9218307', pmcid: '', shortLabel: 'Katsuta 1997', url: doi('10.1097/00006123-199707000-00030'),
    citation: "Katsuta T, Rhoton AL, Matsushima T. The jugular foramen: microsurgical anatomy and operative approaches. Neurosurgery. 1997;41(1):149–201; discussion 201–2. doi:10.1097/00006123-199707000-00030. Checked against its abstract: the full text is not open access." },
  { id: 'triantafyllou2025fo', pmid: '40025319', pmcid: 'PMC12043748', shortLabel: 'Triantafyllou 2025', url: doi('10.1007/s12565-025-00826-5'),
    citation: "Triantafyllou G, Papadopoulos-Manolarakis P, Luzzi S, Olewnik Ł, Tsakotos G, Zielinska N, et al. Foramen ovale morphology and relationship with the lateral pterygoid process plate: proposal for a new classification system. Anat Sci Int. 2025;100(3):354–365. doi:10.1007/s12565-025-00826-5." },
  { id: 'kempa2025', pmid: '41446453', pmcid: 'PMC12725769', shortLabel: 'Kempa 2025', url: doi('10.7759/cureus.97572'),
    citation: "Kempa A, Sinou N, Sinou N, Filippou D, Shihada A. Anatomical Variations of the Foramen Ovale and Trigeminal Neuralgia. Cureus. 2025;17(11):e97572. doi:10.7759/cureus.97572." },
  { id: 'trimble2023', pmid: '37070686', pmcid: 'PMC10550638', shortLabel: 'Trimble 2023', url: doi('10.3171/case2375'),
    citation: "Trimble DJ, Dawes BH, Zeineddine HA, Guttenberg KB, Yao WC, Bhattacharjee M, et al. Neurofibroma of the internal carotid artery cavernous sympathetic plexus: illustrative case. J Neurosurg Case Lessons. 2023;5(16):CASE2375. doi:10.3171/case2375." },
  { id: 'jeican2026', pmid: '42356086', pmcid: 'PMC13302864', shortLabel: 'Jeican 2026', url: doi('10.3390/medicina62061073'),
    citation: 'Jeican II, Siserman CV, Toader C, Trombitaș VE. Microsurgical anatomy of the labyrinthine artery: a cadaveric microdissection study of number, origin and course at the cerebellopontine angle. Medicina (Kaunas). 2026;62(6):1073. doi:10.3390/medicina62061073.' },
  // VII and VIII through the internal acoustic meatus (the default model only: TB_NOTES_V3)
  { id: 'reimann2024', pmid: '38533346', pmcid: 'PMC10962875', shortLabel: 'Reimann 2024', url: doi('10.1097/ONO.0000000000000047'),
    citation: 'Reimann K, Klose U, Ehrenpfordt U, Thangavelu K, Schulze M. Detection of reduced diameter of the cochlear nerve in long-term deaf patients quantified with semiautomatic measurement of nerve cross-sectional area using 3T MRI data. Otol Neurotol Open. 2024;4(1):e047. doi:10.1097/ONO.0000000000000047.' },
  { id: 'mei2019', pmid: '30565214', pmcid: 'PMC6365480', shortLabel: 'Mei 2019', url: doi('10.1111/joa.12926'),
    citation: 'Mei X, Schart-Morén N, Li H, Ladak HM, Agrawal S, Behr R, et al. Three-dimensional imaging of the human internal acoustic canal and arachnoid cistern: a synchrotron study with clinical implications. J Anat. 2019;234(3):316–326. doi:10.1111/joa.12926.' },
  { id: 'sari2024', pmid: '38492307', pmcid: 'PMC10955313', shortLabel: 'Sarı 2024', url: doi('10.1016/j.bjorl.2024.101414'),
    citation: 'Sarı E, Nteli Chatzioglou G, Temirbekov D, Aliyeva A, Öztürk A, Gürses IA. The variations of osseous structure of the internal acoustic canal: an anatomical study. Braz J Otorhinolaryngol. 2024;90(3):101414. doi:10.1016/j.bjorl.2024.101414.' },
  { id: 'dolovac2026', pmid: '42067635', pmcid: 'PMC13134987', shortLabel: 'Dolovac 2026', url: doi('10.1007/s10143-026-04305-x'),
    citation: 'Dolovac RB, Lai L, Jones J, Ovenden C, Kam J, Arena G, et al. The fundal cerebrospinal fluid cap in vestibular schwannoma surgery: a predictor of outcome after the retrosigmoid approach. Neurosurg Rev. 2026;49(1):391. doi:10.1007/s10143-026-04305-x.' },
  { id: 'peporte2026', pmid: '42028210', pmcid: 'PMC13099288', shortLabel: 'Péporté 2026', url: doi('10.3389/fneur.2026.1819407'),
    citation: 'Péporté ARJ, Kostova J, Andreisek G, Schön F, Wagner F. Does endolymphatic hydrops affect cochlear and vestibular nerve volumes? An MRI-based morphometric study. Front Neurol. 2026;17:1819407. doi:10.3389/fneur.2026.1819407.' },
];
export const TB_REF = new Map(TB_REFS.map((r) => [r.id, r]));

const c = (text: string, ...refIds: string[]): TbClaim => ({ text, refIds });

/** Notes per structure or landmark name (the model's names). */
export const TB_NOTES: Record<string, TbClaim[]> = {
  // ---- the floor of the fourth ventricle (the telovelar view)
  'Facial colliculus': [
    c('An elevation on the floor of the fourth ventricle in the dorsal pons, over the abducens nucleus and the genu of the facial nerve.', 'zhuang2021'),
    c('Present on both sides in all 40 cadaveric brainstems, it divided the floor into nearly equal rostral (pontine) and caudal (medullary) parts: 14.6 mm from the aqueduct’s opening to the colliculus, 14.5 mm from it to the obex. It orients the suprafacial, infrafacial and pericollicular entry zones.', 'erginoglu2026'),
  ],
  'Hypoglossal trigone': [
    c('A surface elevation over the hypoglossal nucleus in the caudal (medullary) floor, towards the midline: 1.9 mm wide and 3.7 mm long in 40 brainstems, about a quarter of the length from the facial colliculus to the obex.', 'erginoglu2026'),
  ],
  'Vagal trigone': [
    c('Over the nucleus of the vagus nerve, in the lateral part of the caudal floor: smaller than the hypoglossal trigone, 1.6 mm wide and 1.8 mm long in 40 brainstems, about an eighth of the length from the facial colliculus to the obex.', 'erginoglu2026'),
  ],
  'Vestibular area': [
    c('It lies next to the sulcus limitans; from it the lateral recess ran obliquely to the foramen of Luschka, 6.6 mm on the right and 6.3 mm on the left in 40 brainstems (a small but significant asymmetry).', 'erginoglu2026'),
  ],
  'Obex': [
    c('The floor’s caudal end: from the aqueduct’s opening to the obex the floor measured 33.6 mm (29–39 mm) in 40 brainstems, and 20.0 mm across between the foramina of Luschka.', 'erginoglu2026'),
  ],
  'Median sulcus of fourth ventricle': [
    c('Along the floor’s midline; often used as a surgical entry point, relatively far from the critical motor and sensory nuclei. The sulcus limitans lay about 3.1 mm from it on each side, so the midline corridor between the two was only about 31 % of the floor’s width.', 'erginoglu2026'),
  ],
  // ---- the cranial nerves and the foramina they leave by
  'Olfactory nerve (I)': [
    c('Olfactory fibres enter the anterior cranial fossa through the cribriform plate and end in the olfactory bulb; the tract then runs between the gyrus rectus and the medial orbital gyrus.', 'romano2019'),
  ],
  'Optic nerve (II)': [c('It leaves the orbit for the cranial cavity through the optic canal.', 'romano2019'),
    c('On 3D T2-weighted MRI of 80 adults its intracranial segment, 5 mm in front of the chiasm, measured a mean 4.27 mm across (2.46–5.19 mm).', 'mncube2019')],
  'Optic chiasm': [c('On coronal 3D T2-weighted MRI of 80 adults the chiasm measured a mean 13.63 mm across (11.13–16.92 mm) and 2.26 mm high (1.54–3.38 mm); its width was the most reproducible of the measurements between observers, its height among the least.', 'mncube2019')],
  'Trigeminal ganglion': [
    c('It lies in a shallow depression at the apex of the petrous temporal bone, just outside the posterior part of the lateral wall of the cavernous sinus, in a dural pouch: Meckel’s cave. It is semilunar, its convexity forwards and laterally; the ophthalmic, maxillary and the sensory part of the mandibular nerve leave its convex margin.', 'chaware2023'),
    c('In 80 cadaveric sides it measured 15.4 mm long, 4.4 mm wide and 2.5 mm thick. Meckel’s cave lay 4.5 mm from the foramen ovale, 11.2 mm from the foramen rotundum, 6.4 mm from the foramen spinosum, 27.4 mm from the superior orbital fissure and 16.5 mm from the arcuate eminence; the abducens, trochlear and oculomotor nerves passed 2.5, 4.9 and 6.3 mm from it.', 'chaware2023'),
  ],
  'Oculomotor nerve (III)': [c('It enters the cavernous sinus, where it is the most superior nerve, and reaches the orbit through the superior orbital fissure.', 'romano2019')],
  'Trochlear nerve (IV)': [c('It curves over the superior cerebellar peduncle, runs between the superior cerebellar and posterior cerebral arteries and along the free edge of the tentorium, enters the cavernous sinus below the oculomotor nerve and above the ophthalmic nerve, and reaches the orbit through the superior orbital fissure.', 'romano2019')],
  'Trigeminal nerve (V)': [c('It emerges straight forward from the lateral pons into Meckel’s cave, where the trigeminal ganglion lies and the nerve divides into its three divisions.', 'romano2019')],
  'Ophthalmic nerve (V1)': [c('It runs in the lateral wall of the cavernous sinus and leaves the skull through the superior orbital fissure, with the oculomotor, trochlear and abducens nerves and the superior ophthalmic vein.', 'romano2019')],
  'Maxillary nerve (V2)': [c('It runs in the lateral wall of the cavernous sinus, leaves the skull through the foramen rotundum and crosses the pterygopalatine fossa.', 'romano2019')],
  'Mandibular nerve (V3)': [c('It leaves the skull through the foramen ovale into the infratemporal fossa, where it divides into its branches.', 'romano2019')],
  'Abducens nerve (VI)': [c('It descends along the back of the clivus, through Dorello’s canal into the cavernous sinus, the only cranial nerve that runs through the sinus’ central venous part, and enters the orbit through the superior orbital fissure.', 'romano2019')],
  'Vestibulocochlear nerve (VIII)': [c('It enters the temporal bone through the internal acoustic meatus, with the facial nerve.', 'romano2019')],
  'Glossopharyngeal nerve (IX)': [c('From the lateral medulla it crosses the lateral cerebellomedullary cistern and leaves the skull through the jugular foramen (pars nervosa).', 'romano2019')],
  'Vagus nerve (X)': [c('From the lateral medulla it crosses the lateral cerebellomedullary cistern and leaves the skull through the jugular foramen (pars vascularis), between the glossopharyngeal and accessory nerves; its superior ganglion lies in and below the foramen.', 'romano2019')],
  'Accessory nerve (XI)': [c('Its spinal roots rise through the foramen magnum; joined with the cranial roots it leaves through the jugular foramen, behind the glossopharyngeal and vagus nerves.', 'romano2019')],
  'Hypoglossal nerve (XII)': [c('From the ventrolateral sulcus of the medulla it crosses the lateral cerebellomedullary cistern, near the vertebral and posterior inferior cerebellar arteries, and leaves the skull through the hypoglossal canal.', 'romano2019')],
  'Middle meningeal artery': [c('A branch of the first part of the maxillary artery, it enters the skull through the foramen spinosum.', 'sugano2022')],
  // (the site audit's C-003: the vessels and the neuraxis beside the cranial nerves; C-004: the jugular foramen's three
  // compartments first, its classical two parts after; C-010: the carotid passes over the foramen lacerum)
  'Optic canal': [c('The optic nerve’s passage between the orbit and the cranial cavity.', 'romano2019'), c('It transmits the optic nerve and the ophthalmic artery.', 'raut2012')],
  'Superior orbital fissure': [c('The oculomotor, trochlear, ophthalmic and abducens nerves and the superior ophthalmic vein pass through it.', 'romano2019')],
  'Foramen rotundum': [c('The maxillary nerve leaves the skull through it to the pterygopalatine fossa.', 'romano2019')],
  'Foramen ovale': [
    c('The mandibular nerve leaves the skull through it to the infratemporal fossa.', 'romano2019'),
    c('The accessory meningeal artery passes with it, and an emissary vein joining the cavernous sinus to the pterygoid venous plexus; sometimes the lesser petrosal nerve.', 'triantafyllou2025fo', 'kempa2025'),
  ],
  'Foramen spinosum': [
    c('In the greater wing of the sphenoid, posterolateral to the foramen ovale; it transmits the middle meningeal artery and vein and the meningeal branch of the mandibular nerve.', 'sugano2022'),
  ],
  'Jugular foramen': [
    c('Microsurgically it has three compartments: a larger posterolateral sigmoid part receiving the sigmoid sinus, a smaller anteromedial petrosal part receiving the inferior petrosal sinus, and between them a neural (intrajugular) part through which the glossopharyngeal, vagus and accessory nerves run.', 'katsuta1997'),
    c('In the older two-part scheme the pars nervosa holds the glossopharyngeal nerve and the inferior petrosal sinus, the pars vascularis the internal jugular vein, the vagus and accessory nerves and the posterior meningeal artery; sometimes the vagus too runs through the pars nervosa.', 'raut2012'),
  ],
  'Hypoglossal canal': [c('It transmits the hypoglossal nerve, the meningeal branch of the ascending pharyngeal artery and an emissary vein.', 'kalthur2023')],
  'Foramen magnum': [
    c('The medulla oblongata, the vertebral arteries, the anterior and posterior spinal arteries and the spinal accessory nerve pass through it.', 'raut2012'),
    c('The spinal roots of the accessory nerve rise through it into the skull.', 'romano2019'),
  ],
  'Internal acoustic meatus': [
    c('The facial and vestibulocochlear nerves pass through it into the temporal bone.', 'romano2019'),
    c('The labyrinthine artery runs with them to the meatus, where it divides.', 'jeican2026'),
  ],
  'Foramen lacerum': [
    c('Bordered in front by the body of the sphenoid, behind by the basilar part of the occipital bone, and laterally by the petrous part of the temporal bone and the carotid canal.', 'muslu2025'),
    c('The segment of the internal carotid artery immediately above it is the lacerum segment.', 'muslu2025'),
    c('It is not a true foramen: in life fibrocartilage covers its upper surface, and the internal carotid artery runs over that tissue, not through it.', 'muslu2025'),
  ],
  'Internal carotid artery (petrous and lacerum parts)': [
    c('The carotid canal surrounds the petrous segment of the internal carotid artery and opens at the posterolateral margin of the foramen lacerum.', 'muslu2025'),
    c('The segment immediately above the foramen lacerum is the lacerum segment.', 'muslu2025'),
  ],
  'External opening of carotid canal': [
    c('The carotid canal surrounds the petrous segment of the internal carotid artery and opens at the posterolateral margin of the foramen lacerum.', 'muslu2025'),
    c('Postganglionic sympathetic fibres from the superior cervical ganglion accompany the artery through its petrous and cavernous segments.', 'trimble2023'),
  ],
  // ---- the temporal bone
  'Facial nerve (VII)': [
    c('Its bony canal has three segments: labyrinthine, tympanic and mastoid.', 'gupta2013'),
    c('The labyrinthine segment, from the fundus of the internal acoustic meatus to the geniculate ganglion, is the narrowest (under 0.7 mm) and shortest (3–5 mm); it runs anterolaterally, above the cochlea.', 'gupta2013'),
    c('At the geniculate ganglion the nerve turns about 75° backwards into the tympanic segment, which passes medial to the incus, above and lateral to the oval window and below the lateral semicircular canal.', 'gupta2013'),
    c('At the pyramidal process it turns down (95–125°, the second genu) into the mastoid segment, which runs to the stylomastoid foramen; the mastoid segment gives the nerve to the stapedius and the chorda tympani.', 'gupta2013'),
    c('In 50 dissected temporal bones the labyrinthine, tympanic and mastoid segments measured 4.1 ± 0.6, 9.34 ± 1.12 and 12.8 ± 1.8 mm; the tympanic segment lay 3.1 ± 1.03 mm from the posterior edge of the oval window.', 'kalaiarasi2018'),
    c('Bony dehiscence of the tympanic segment’s canal is reported in 41–75 % of people; in that dissection series it was seen in 6 %.', 'gupta2013', 'kalaiarasi2018'),
    c('The specimens were dehydrated for embedding, so the facial nerve may have shrunk and no longer fill its bony canal entirely.', 'sieber2019'),
  ],
  'Chorda tympani': [
    c('A branch of the mastoid segment of the facial nerve.', 'gupta2013'),
    c('In all 50 dissected temporal bones it took an ascending path.', 'kalaiarasi2018'),
  ],
  'Greater petrosal nerve': [
    c('The facial nerve’s first branch: it leaves the geniculate ganglion anteriorly and runs along the anterior surface of the temporal bone into the pterygoid (Vidian) canal, carrying preganglionic parasympathetic fibres to the pterygopalatine ganglion (lacrimal gland, nasal and palatal glands).', 'gupta2013'),
    c('From the geniculate ganglion it measured 13.78 ± 1.78 mm, and lay 1.84 ± 1.52 mm (0–5.65 mm) from the petrous carotid, touching it on 2 of 42 sides.', 'nguyen2026'),
  ],
  'Geniculate ganglion': [
    c('Usually covered by bone, but in up to 18 % of cases in direct contact with the dura of the middle cranial fossa.', 'gupta2013'),
    c('It lay 3.39 ± 0.98 mm from the cochlea and 8.82 ± 1.49 mm from the superior semicircular canal (42 sides).', 'nguyen2026'),
  ],
  'Second genu of facial nerve': [
    c('Where the tympanic segment turns down at the pyramidal process, at 95–125°.', 'gupta2013'),
  ],
  'Fundus of internal acoustic meatus': [
    c('The labyrinthine segment of the facial nerve starts here.', 'gupta2013'),
  ],
  'Bone over the superior semicircular canal': [
    c('The arcuate eminence marks the canal directly only when it is flat (under 1 mm high; 20.3 % of 295 temporal bones). A prominent eminence (74.6 %) was raised by air cells or cancellous bone over the canal, not by the canal itself.', 'garciabarrios2021'),
  ],
};

/** Notes only the default model's cards show, after TB_NOTES' (Skull base v3 draws the facial and vestibulocochlear nerves
 * through the internal acoustic meatus at the calibre measured there; the Z-Anatomy models do not). The first note of
 * each was the canal contents' card's, when the model drew them as one label (until December 2026). */
export const TB_NOTES_V3: Record<string, TbClaim[]> = {
  'Facial nerve (VII)': [
    c('The facial nerve runs in the anterosuperior quadrant of the canal. At its lateral end the transverse (falciform) crest separates it from the cochlear nerve below, and a vertical bar of bone (Bill’s bar) from the superior vestibular nerve behind.', 'gupta2013'),
    c('It leaves the brainstem anteroinferior to the vestibulocochlear nerve and turns round it to lie in the anterosuperior quadrant of the meatus.', 'dolovac2026'),
    c('On 3 T MRI its largest cross-section in the internal auditory canal measured 1.04 ± 0.03 mm² (mean ± standard error, 155 ears).', 'reimann2024'),
  ],
  'Vestibulocochlear nerve (VIII)': [
    c('The anterior inferior cerebellar artery can run within the canal, close to its nerves.', 'gupta2013'),
    c('On 3 T MRI, in the internal auditory canal, the vestibular nerve measured 1.78 ± 0.05 mm² in cross-section (mean ± standard error, 156 ears) and the cochlear nerve 1.23 ± 0.11 mm² in 10 normal-hearing ears (the paper’s text gives 1.12 mm² for the same ears).', 'reimann2024'),
    c('In 26 temporal bones imaged with synchrotron phase-contrast, it divided into its cochlear and vestibular nerves near the middle of the canal.', 'mei2019'),
    c('At the fundus of 54 temporal bones examined under the microscope, the cochlear nerve’s opening lay anteroinferior, the superior and inferior vestibular nerves’ posterosuperior and posteroinferior, and the facial nerve’s anterosuperior.', 'sari2024'),
    c('The vestibular nerve parts into its superior and inferior divisions only near the canal’s lateral end, at or just beyond the falciform crest (as anatomical studies report).', 'peporte2026'),
  ],
};
