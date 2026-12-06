import type { Claim } from './syndromes';

/**
 * Hemispheric dominance on the syndrome and surgical-region cards. A one-sided syndrome or region is drawn on its side
 * only (cortex/state.ts, fixedSide); its card says, under its heading, which kind of dominance that side rests on and
 * how often it holds, and a folded part gives the figures. The owner asked for sourced percentages, for the differences
 * between functions to show, and for language divided between the sides to be said; he chose these texts on
 * 6 December 2026. The sources as read, the drafts and the decisions are kept in the main checkout, not in git:
 * `.claude/dominance/` (SOURCES.md with every figure's place and quote, DRAFTS.md, DECISIONS.md). The texts here are
 * the accepted ones, word for word; tests/unit/dominance.test.ts holds them, and each note's figures, to those files.
 */

/** Which dominance an item's side rests on: language (the aphasias and the alexia; every surgical region, drawn on the
 * left as the language-dominant side), spatial attention (neglect), face processing (prosopagnosia), praxis (limb
 * apraxia), or the "dominant parietal lobe" as the syndrome's sources name it without a measured basis (Gerstmann). */
export type DominanceKind = 'language' | 'attention' | 'faces' | 'praxis' | 'gerstmann';

/** The papers the notes and the folded part cite, each read in full text: PubMed's own records (authors cut to six),
 * as `.claude/dominance/SOURCES.md` gives them. (Gerstmann's note cites the card's own `shahab2022`.) */
export const DOMINANCE_REFS: Record<string, { short: string; citation: string; url: string; pmid: string; pmcid: string }> = {
  mazoyer2014: { short: 'Mazoyer 2014', pmid: '24977417', pmcid: 'PMC4076312', url: 'https://doi.org/10.1371/journal.pone.0101165',
    citation: 'Mazoyer B, Zago L, Jobard G, Crivello F, Joliot M, Perchey G, et al. Gaussian mixture modeling of hemispheric lateralization for language in a large sample of healthy individuals balanced for handedness. PLoS One. 2014 Jun 30;9(6):e101165. doi: 10.1371/journal.pone.0101165. eCollection 2014.' },
  carey2014: { short: 'Carey 2014', pmid: '25408673', pmcid: 'PMC4219560', url: 'https://doi.org/10.3389/fpsyg.2014.01128',
    citation: 'Carey DP, Johnstone LT. Quantifying cerebral asymmetries for language in dextrals and adextrals with random-effects meta analysis. Front Psychol. 2014 Nov 4;5:1128. doi: 10.3389/fpsyg.2014.01128. eCollection 2014.' },
  berl2014: { short: 'Berl 2014', pmid: '24038442', pmcid: 'PMC4209919', url: 'https://doi.org/10.1002/ana.24015',
    citation: 'Berl MM, Zimmaro LA, Khan OI, Dustin I, Ritzl E, Duke ES, et al. Characterization of atypical language activation patterns in focal epilepsy. Ann Neurol. 2014 Jan;75(1):33-42. doi: 10.1002/ana.24015. Epub 2014 Jan 2.' },
  badzakovatrajkov2010: { short: 'Badzakova-Trajkov 2010', pmid: '20300635', pmcid: 'PMC2837380', url: 'https://doi.org/10.1371/journal.pone.0009682',
    citation: 'Badzakova-Trajkov G, Haberling IS, Roberts RP, Corballis MC. Cerebral asymmetries: complementary and independent processes. PLoS One. 2010 Mar 12;5(3):e9682. doi: 10.1371/journal.pone.0009682.' },
  whitehouse2009: { short: 'Whitehouse 2009', pmid: '19428426', pmcid: 'PMC2706326', url: 'https://doi.org/10.1016/j.neuropsychologia.2009.03.005',
    citation: 'Whitehouse AJ, Bishop DV. Hemispheric division of function is the result of independent probabilistic biases. Neuropsychologia. 2009 Jul;47(8-9):1938-43. doi: 10.1016/j.neuropsychologia.2009.03.005. Epub 2009 Mar 13.' },
  gerrits2025: { short: 'Gerrits 2025', pmid: '40800965', pmcid: 'PMC12336058', url: 'https://doi.org/10.1162/IMAG.a.102',
    citation: 'Gerrits R, Vingerhoets G. The reliability of bilateral cerebral laterality for word generation: Who is left in the middle? Imaging Neurosci (Camb). 2025 Aug 7;3:IMAG.a.102. doi: 10.1162/IMAG.a.102. eCollection 2025.' },
  labache2020: { short: 'Labache 2020', pmid: '33064079', pmcid: 'PMC7605859', url: 'https://doi.org/10.7554/eLife.58722',
    citation: 'Labache L, Mazoyer B, Joliot M, Crivello F, Hesling I, Tzourio-Mazoyer N. Typical and atypical language brain organization based on intrinsic connectivity and multitask functional asymmetries. Elife. 2020 Oct 16;9:e58722. doi: 10.7554/eLife.58722.' },
  villarrodriguez2026: { short: 'Villar-Rodriguez 2026', pmid: '42212227', pmcid: 'PMC13214573', url: 'https://doi.org/10.1162/IMAG.a.1240',
    citation: 'Villar-Rodriguez E, Baena-Perez M, Cano-Melle C, Nicolae A, Marin-Marin L, Avila C. Hemispheric consistency in language production, comprehension, and reading in typically and atypically lateralized left-handers: Implications for reading performance. Imaging Neurosci (Camb). 2026 May 26;4:IMAG.a.1240. doi: 10.1162/IMAG.a.1240. eCollection 2026.' },
  tailby2017: { short: 'Tailby 2017', pmid: '28180072', pmcid: 'PMC5279902', url: 'https://doi.org/10.1016/j.nicl.2017.01.011',
    citation: 'Tailby C, Abbott DF, Jackson GD. The diminishing dominance of the dominant hemisphere: Language fMRI in focal epilepsy. Neuroimage Clin. 2017 Jan 16;14:141-150. doi: 10.1016/j.nicl.2017.01.011. eCollection 2017.' },
  hamberger2011: { short: 'Hamberger 2011', pmid: '21842185', pmcid: 'PMC3193181', url: 'https://doi.org/10.1007/s11065-011-9180-z',
    citation: 'Hamberger MJ, Cole J. Language organization and reorganization in epilepsy. Neuropsychol Rev. 2011 Sep;21(3):240-51. doi: 10.1007/s11065-011-9180-z. Epub 2011 Aug 13.' },
  villarrodriguez2024: { short: 'Villar-Rodriguez 2024', pmid: '38907765', pmcid: 'PMC11374874', url: 'https://doi.org/10.1007/s00429-024-02822-3',
    citation: 'Villar-Rodriguez E, Davydova T, Marin-Marin L, Avila C. Atypical lateralization of visuospatial attention can be associated with better or worse performance on line bisection. Brain Struct Funct. 2024 Sep;229(7):1577-1590. doi: 10.1007/s00429-024-02822-3. Epub 2024 Jun 22.' },
  kroliczak2011: { short: 'Kroliczak 2011', pmid: '21382390', pmcid: 'PMC3100506', url: 'https://doi.org/10.1016/j.neuropsychologia.2011.02.044',
    citation: 'Kroliczak G, Piper BJ, Frey SH. Atypical lateralization of language predicts cerebral asymmetries in parietal gesture representations. Neuropsychologia. 2011 Jun;49(7):1698-702. doi: 10.1016/j.neuropsychologia.2011.02.044. Epub 2011 Mar 4.' },
  kroliczak2016: { short: 'Kroliczak 2016', pmid: '27020138', pmcid: 'PMC5036996', url: 'https://doi.org/10.1016/j.neuropsychologia.2016.03.023',
    citation: 'Kroliczak G, Piper BJ, Frey SH. Specialization of the left supramarginal gyrus for hand-independent praxis representation is not related to hand dominance. Neuropsychologia. 2016 Dec;93(Pt B):501-512. doi: 10.1016/j.neuropsychologia.2016.03.023. Epub 2016 Mar 26.' },
  latarnik2022: { short: 'Latarnik 2022', pmid: '36154935', pmcid: 'PMC9511731', url: 'https://doi.org/10.1186/s42466-022-00211-x',
    citation: 'Latarnik S, Stahl J, Vossel S, Grefkes C, Fink GR, Weiss PH. The impact of apraxia and neglect on early rehabilitation outcome after stroke. Neurol Res Pract. 2022 Sep 26;4(1):46. doi: 10.1186/s42466-022-00211-x.' },
  cazzoli2025: { short: 'Cazzoli 2025', pmid: '40190269', pmcid: 'PMC12180698', url: 'https://doi.org/10.1161/STROKEAHA.124.048907',
    citation: 'Cazzoli D, Kaufmann BC, Ruhe H, Geiser N, Nyffeler T. Incidence of Visuospatial Neglect in Acute Stroke: Assessment and Stroke Characteristics in an Unselected 1-Year Cohort. Stroke. 2025 Jul;56(7):1693-1703. doi: 10.1161/STROKEAHA.124.048907. Epub 2025 Apr 7.' },
  voets2025: { short: 'Voets 2025', pmid: '42422553', pmcid: 'PMC13343883', url: 'https://doi.org/10.52294/001c.128149',
    citation: 'Voets NL, Ashtari M, Beckmann CF, Benjamin CF, Benzinger T, Binder JR, et al. Consensus recommendations for clinical functional MRI applied to language mapping. Apert Neuro. 2025;5:10.52294/001c.128149. doi: 10.52294/001c.128149. Epub 2025 Jan 23.' },
  demeyere2019: { short: 'Demeyere 2019', pmid: '30896236', pmcid: 'PMC6487998', url: 'https://doi.org/10.1037/neu0000527',
    citation: 'Demeyere N, Gillebert CR. Ego- and allocentric visuospatial neglect: Dissociations, prevalence, and laterality in acute stroke. Neuropsychology. 2019 May;33(4):490-498. doi: 10.1037/neu0000527. Epub 2019 Mar 21.' },
};

/** The line under a card's heading, by kind: its sentences, each with its sources (the first is also said by the
 * hemisphere choices that are off: cortex/state.ts, heldSideTitle). */
export const DOMINANCE_NOTE: Record<DominanceKind, Claim[]> = {
  language: [
    { text: 'On the left hemisphere, which is dominant for language in most people: about 87–95 % of right-handers and 64–84 % of left-handers and other non-right-handers, depending on the method and on whether healthy people or patients were studied.', refIds: ['mazoyer2014', 'carey2014', 'badzakovatrajkov2010'] },
    { text: 'In the rest, language is on the right or on both sides.', refIds: ['mazoyer2014', 'carey2014', 'badzakovatrajkov2010'] },
    { text: 'In a few people, more often left-handers, speech production and comprehension or reading are on different sides.', refIds: ['labache2020', 'villarrodriguez2026'] },
  ],
  attention: [
    { text: 'On the right hemisphere, which is dominant for spatial attention in about 79 % of people, whatever their handedness.', refIds: ['badzakovatrajkov2010'] },
  ],
  faces: [
    { text: 'On the right hemisphere, which is dominant for face processing in about 94 % of right-handers and 73 % of left-handers.', refIds: ['badzakovatrajkov2010'] },
  ],
  praxis: [
    { text: 'On the left hemisphere, which is dominant for praxis in most people, left-handers included.', refIds: ['kroliczak2016'] },
  ],
  gerstmann: [
    { text: 'On the left hemisphere: the syndrome is described as following damage to the dominant parietal lobe.', refIds: ['shahab2022'] },
  ],
};

/** A clause of the folded part: its words, the sources read that support it, and, where a figure is one that a source
 * read reports from a paper that could not be read, that source (`reportedIn`, shown as "as reported in …"; `what`
 * names the part of the clause this holds for, where it is not all of it). */
export interface DominanceClause { text: string; refIds: string[]; reportedIn?: string[]; what?: string }

/** The folded part "Hemispheric dominance", one wording for every card that has a note: six sentences, each a run of
 * clauses with their own sources. */
export const DOMINANCE_PARAGRAPH: DominanceClause[][] = [
  [
    { text: 'In healthy adults studied with fMRI during speech production, the left hemisphere was dominant for language in about 90–95 % of right-handers and about 80 % of left-handers', refIds: ['mazoyer2014', 'badzakovatrajkov2010'] },
    { text: '; clear right-hemisphere dominance was found in none of 144 right-handers and in 7 % of left-handers, the others showing no clear dominance', refIds: ['mazoyer2014'] },
  ],
  [
    { text: 'The figures depend on the method, on the criterion and on who is studied: pooled over Wada series in epilepsy, the left hemisphere was dominant in 87 % of right-handers and 65 % of non-right-handers', refIds: ['carey2014'] },
    { text: ', atypical language was found in 2.5 % of healthy right-handers against 25.5 % of patients with focal epilepsy in one fMRI study', refIds: ['berl2014'] },
    { text: ', and a left-sided seizure focus or early left-sided injury shifts language towards the right', refIds: ['carey2014'], reportedIn: ['hamberger2011'] },
  ],
  [
    { text: '“Bilateral” has no single meaning: in imaging it is a laterality index near zero, on the Wada test speech arrest from both sides or from neither', refIds: ['mazoyer2014', 'carey2014'] },
    { text: '; it is reported in about 10 % of right-handers and 15 to 22 % of left-handers and other non-right-handers', refIds: ['mazoyer2014'], reportedIn: ['gerrits2025'], what: 'the higher figure, from pooled Wada series,' },
    { text: ', only about half of such results were repeated on retest', refIds: ['gerrits2025'] },
    { text: ', and it does not show that the two hemispheres are equal', refIds: ['voets2025'] },
  ],
  [
    { text: 'Language can also be divided: of 287 healthy adults, 8 % had speech production, listening and reading lateralised to different sides, most of them left-handers', refIds: ['labache2020'] },
    { text: '; in patients with focal epilepsy the frontal and temporal language regions lay on opposite sides in a few per cent', refIds: ['berl2014'] },
    { text: ', and production and comprehension were on different sides in 4 of 490 Wada tests', refIds: [], reportedIn: ['tailby2017'] },
  ],
  [
    { text: 'Other functions have their own lateralisation, which need not follow language: in healthy adults spatial attention was right-lateralised in about 79 % whatever the handedness, and face processing in 94 % of right-handers and 73 % of left-handers', refIds: ['badzakovatrajkov2010'] },
    { text: '; language and a spatial function shared one hemisphere in about a fifth', refIds: ['whitehouse2009'] },
    { text: '; and in non-right-handers with right-hemisphere language, attention was on the left in 11 of 17 and on the right in none', refIds: ['villarrodriguez2024'] },
  ],
  [
    { text: 'Praxis is left-lateralised in most people, left-handers included, and in a small fMRI sample it followed language where language was atypical', refIds: ['kroliczak2011', 'kroliczak2016'] },
    { text: '; apraxia is reported after 30–50 % of left and 8–20 % of right hemisphere strokes', refIds: [], reportedIn: ['latarnik2022'] },
    { text: ', and neglect after about 40–60 % of right and about 20 % (17 to 30 %) of left hemisphere strokes', refIds: ['cazzoli2025', 'demeyere2019', 'latarnik2022'], what: 'partly as reported in these sources' },
  ],
];
