import { APPROACH_REF, type ApproachRef } from '../skullbase/approaches';

/**
 * The papers the dissection module cites that the site did not cite before. The citation is taken from the paper's
 * PubMed and PMC records (.claude/dissection-module/refs/REPORT.txt, record 9), written in the style of the skull base
 * module's list (src/skullbase/approaches.ts). Papers the site already cites keep their ids there (sevgi2026,
 * signoretti2025, payman2022 ...).
 */
export const DISSECTION_REFS: ApproachRef[] = [
  { id: 'rodriguezrubio2021', pmid: '34367740', pmcid: 'PMC8336623', shortLabel: 'Rodriguez Rubio 2021', url: 'https://doi.org/10.7759/cureus.16068',
    citation: 'Rodriguez Rubio R, Xie W, Vigo V, Lee A, Tomasi OS, El-Sayed IH, et al. Immersive surgical anatomy of the retrosigmoid approach. Cureus. 2021;13(6):e16068. doi:10.7759/cureus.16068.' },
];

/**
 * Every reference a step may cite: the skull base approaches' list and this module's own. Not the temporal bone's list
 * (TB_REF): its id 'nguyen2026' names another paper than the approaches' 'nguyen2026' (the survey's trap), so the two
 * maps are never merged here.
 */
export const DISSECTION_REF: Map<string, ApproachRef> = new Map([...APPROACH_REF, ...DISSECTION_REFS.map((r) => [r.id, r] as const)]);
