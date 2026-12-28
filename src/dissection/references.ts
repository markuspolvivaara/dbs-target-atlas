import { APPROACH_REF, type ApproachRef } from '../skullbase/approaches';
import { TN_REFS } from '../skullbase/trigeminal-text';

/**
 * The papers the dissection module cites that the skull base approaches' list does not hold. The citations are taken
 * from the papers' PubMed and PMC records (.claude/dissection-module/refs/REPORT.txt, records 3, 5, 6 and 9), written
 * in the style of the skull base module's list (src/skullbase/approaches.ts). Papers the approaches' list already cites
 * keep their ids there (sevgi2026, signoretti2025, payman2022, luzzi2022, floresjusta2021). Tayebi Meybodi 2023 is the
 * trigeminal views' own record, reused as it is.
 *
 * Nguyen HD 2026 (the Kawase morphometry) has an id of its own here, 'nguyenhd2026': on the site 'nguyen2026' names it
 * in the temporal bone's list but another paper (Nguyen MQ 2026) in the approaches' list, which this module's map is
 * built on.
 */
const doi = (d: string) => `https://doi.org/${d}`;

export const DISSECTION_REFS: ApproachRef[] = [
  { id: 'rodriguezrubio2021', pmid: '34367740', pmcid: 'PMC8336623', shortLabel: 'Rodriguez Rubio 2021', url: doi('10.7759/cureus.16068'),
    citation: 'Rodriguez Rubio R, Xie W, Vigo V, Lee A, Tomasi OS, El-Sayed IH, et al. Immersive surgical anatomy of the retrosigmoid approach. Cureus. 2021;13(6):e16068. doi:10.7759/cureus.16068.' },
  { id: 'mishra2017', pmid: '28484528', pmcid: 'PMC5409364', shortLabel: 'Mishra 2017', url: doi('10.4103/1793-5482.145544'),
    citation: 'Mishra S, Leão B, Rosito DM. Extradural anterior clinoidectomy: technical nuances from a learner’s perspective. Asian J Neurosurg. 2017;12(2):189–193. doi:10.4103/1793-5482.145544.' },
  { id: 'ota2016', pmid: '28194297', pmcid: 'PMC5299154', shortLabel: 'Ota 2016', url: doi('10.4103/2152-7806.196774'),
    citation: 'Ota N, Tanikawa R, Miyama M, Miyazaki T, Kinoshita Y, Matsukawa H, et al. Radical resection of a craniopharyngioma via the extradural anterior temporal approach with zygomatic arch osteotomy. Surg Neurol Int. 2016;7(Suppl 43):S1113–S1120. doi:10.4103/2152-7806.196774.' },
  { id: 'nguyenhd2026', pmid: '42416242', pmcid: 'PMC13337827', shortLabel: 'Nguyen HD 2026', url: doi('10.3389/fsurg.2026.1780349'),
    citation: 'Nguyen HD, Le TQ, Ngo HM, Kieu HD. Morphometric anatomy of the middle cranial fossa via the anterior petrosal (Kawase) approach: a bilateral cadaveric study. Front Surg. 2026;13:1780349. doi:10.3389/fsurg.2026.1780349.' },
  TN_REFS.find((r) => r.id === 'tayebimeybodi2023')!,
];

/**
 * Every reference a step may cite: the skull base approaches' list and this module's own. Not the temporal bone's list
 * (TB_REF): its id 'nguyen2026' names another paper than the approaches' 'nguyen2026' (the survey's trap), so the two
 * maps are never merged here.
 */
export const DISSECTION_REF: Map<string, ApproachRef> = new Map([...APPROACH_REF, ...DISSECTION_REFS.map((r) => [r.id, r] as const)]);
