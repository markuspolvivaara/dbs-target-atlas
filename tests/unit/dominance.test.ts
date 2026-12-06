import { describe, expect, it } from 'vitest';
import { CTX_REFS } from '../../src/cortex';
import { DOMINANCE_NOTE, DOMINANCE_PARAGRAPH, DOMINANCE_REFS, type DominanceKind } from '../../src/cortex/dominance';
import { REGIONS } from '../../src/cortex/regions';
import { dominanceNote, fixedSide, heldSideTitle } from '../../src/cortex/state';
import { SYNDROMES } from '../../src/cortex/syndromes';
import { REFERENCE_LISTS, doiOf, lookupOf, yearOf } from '../../src/data/all-references';

// Hemispheric dominance on the cortex's syndrome and surgical-region cards (src/cortex/dominance.ts). The texts are the
// ones the owner accepted on 6 December 2026 (`.claude/dominance/DECISIONS.md` and section 2 of `DRAFTS.md`, in the main
// checkout, not in git), copied here word for word: a change to the site's text without one here, or the other way
// round, fails. The figures are as `.claude/dominance/SOURCES.md` records them from the papers' full texts.

/** the accepted notes (DECISIONS.md) */
const ACCEPTED: Record<DominanceKind, string> = {
  language: 'On the left hemisphere, which is dominant for language in most people: about 87–95 % of right-handers and 64–84 % of left-handers and other non-right-handers, depending on the method and on whether healthy people or patients were studied. In the rest, language is on the right or on both sides. In a few people, more often left-handers, speech production and comprehension or reading are on different sides.',
  attention: 'On the right hemisphere, which is dominant for spatial attention in about 79 % of people, whatever their handedness.',
  faces: 'On the right hemisphere, which is dominant for face processing in about 94 % of right-handers and 73 % of left-handers.',
  praxis: 'On the left hemisphere, which is dominant for praxis in most people, left-handers included.',
  gerstmann: 'On the left hemisphere: the syndrome is described as following damage to the dominant parietal lobe.',
};
/** the sources of each note, by sentence (DECISIONS.md: S1 Mazoyer 2014, S2 Carey 2014, S6 Badzakova-Trajkov 2010, S9
 * Labache 2020, S10 Villar-Rodríguez 2026, S18 Króliczak 2016; Gerstmann's is its card's own) */
const NOTE_SOURCES: Record<DominanceKind, string[][]> = {
  language: [['mazoyer2014', 'carey2014', 'badzakovatrajkov2010'], ['mazoyer2014', 'carey2014', 'badzakovatrajkov2010'], ['labache2020', 'villarrodriguez2026']],
  attention: [['badzakovatrajkov2010']],
  faces: [['badzakovatrajkov2010']],
  praxis: [['kroliczak2016']],
  gerstmann: [['shahab2022']],
};
/** each item's kind (DECISIONS.md); the two without a note are of both sides or of either */
const KIND: Record<string, DominanceKind | null> = {
  broca: 'language', wernicke: 'language', conduction: 'language', tcmotor: 'language', tcsensory: 'language', purealexia: 'language',
  neglect: 'attention', gerstmann: 'gerstmann', balint: null, apraxia: 'praxis', prosopagnosia: 'faces', hemianopia: null,
  sma: 'language', insula: 'language', operculum: 'language', temporal: 'language', parietal: 'language',
};

/** The keys of SOURCES.md and the references' ids here. */
const S: Record<string, string> = {
  S1: 'mazoyer2014', S2: 'carey2014', S4: 'berl2014', S6: 'badzakovatrajkov2010', S7: 'whitehouse2009', S8: 'gerrits2025', S9: 'labache2020',
  S10: 'villarrodriguez2026', S13: 'tailby2017', S14: 'hamberger2011', S15: 'villarrodriguez2024', S17: 'kroliczak2011', S18: 'kroliczak2016',
  S19: 'latarnik2022', S20: 'cazzoli2025', S26: 'voets2025', S28: 'demeyere2019',
};

/** The folded part as accepted (DRAFTS.md, section 2), with its source marks as written there: "second-hand" marks a
 * figure that the source read reports from a paper that could not be read. */
const PARAGRAPH = [
  'In healthy adults studied with fMRI during speech production, the left hemisphere was dominant for language in about 90–95 % of right-handers and about 80 % of left-handers [S1, S6]; clear right-hemisphere dominance was found in none of 144 right-handers and in 7 % of left-handers, the others showing no clear dominance [S1].',
  'The figures depend on the method, on the criterion and on who is studied: pooled over Wada series in epilepsy, the left hemisphere was dominant in 87 % of right-handers and 65 % of non-right-handers [S2], atypical language was found in 2.5 % of healthy right-handers against 25.5 % of patients with focal epilepsy in one fMRI study [S4], and a left-sided seizure focus or early left-sided injury shifts language towards the right [S2; S14, second-hand].',
  '“Bilateral” has no single meaning: in imaging it is a laterality index near zero, on the Wada test speech arrest from both sides or from neither [S1, S2]; it is reported in about 10 % of right-handers and 15 to 22 % of left-handers and other non-right-handers [S1; S8, the higher figure second-hand from pooled Wada series], only about half of such results were repeated on retest [S8], and it does not show that the two hemispheres are equal [S26].',
  'Language can also be divided: of 287 healthy adults, 8 % had speech production, listening and reading lateralised to different sides, most of them left-handers [S9]; in patients with focal epilepsy the frontal and temporal language regions lay on opposite sides in a few per cent [S4], and production and comprehension were on different sides in 4 of 490 Wada tests [S13, second-hand].',
  'Other functions have their own lateralisation, which need not follow language: in healthy adults spatial attention was right-lateralised in about 79 % whatever the handedness, and face processing in 94 % of right-handers and 73 % of left-handers [S6]; language and a spatial function shared one hemisphere in about a fifth [S7]; and in non-right-handers with right-hemisphere language, attention was on the left in 11 of 17 and on the right in none [S15].',
  'Praxis is left-lateralised in most people, left-handers included, and in a small fMRI sample it followed language where language was atypical [S17, S18]; apraxia is reported after 30–50 % of left and 8–20 % of right hemisphere strokes [S19, second-hand], and neglect after about 40–60 % of right and about 20 % (17 to 30 %) of left hemisphere strokes [S20, S28, S19; partly second-hand].',
];

/** The figures the notes give, as SOURCES.md records them from each paper: the share of people in whom the hemisphere
 * the note names is the dominant one, in per cent. */
const FIGURES = {
  // language on the left. S1: Table 5 (three classes) and Results 3 (two classes); S6: Table 2, word generation; S2:
  // pooled Wada series (87 and 65), then the pooled fMRI, ECT and Doppler estimate as its Results, its General
  // discussion and its Table 3 give it (90 and 73, 88 and 64, 91 and 76)
  language: {
    rightHanders: { mazoyer2014: [90.3, 94.4], badzakovatrajkov2010: [95.3], carey2014: [87, 90, 88, 91] },
    leftHanders: { mazoyer2014: [78.4, 83.7], badzakovatrajkov2010: [81.3], carey2014: [65, 73, 64, 76] },
  },
  // S6, Table 2: the landmark task (right-handers, left-handers), and faces
  attention: { badzakovatrajkov2010: [79.4, 78.7] },
  faces: { rightHanders: { badzakovatrajkov2010: [94.3] }, leftHanders: { badzakovatrajkov2010: [72.7] } },
};

const items = [...SYNDROMES, ...REGIONS];
const text = (k: DominanceKind) => DOMINANCE_NOTE[k].map((c) => c.text).join(' ');
const percents = (t: string) => [...t.matchAll(/(\d+(?:[.–]\d+)?) %/g)].map((m) => m[1]);

describe('hemispheric dominance: which note each item has', () => {
  it('each item has its kind; an item of both sides or of either has none; every one-sided item has one', () => {
    expect(items.map((x) => x.id).sort()).toEqual(Object.keys(KIND).sort());
    for (const x of items) {
      expect(x.dominance ?? null, x.id).toBe(KIND[x.id]);
      // one-sided (the side is held: cortex/state.ts) exactly when it has a note
      const oneSided = x.side !== 'both';
      expect(!!x.dominance, x.id).toBe(oneSided);
      expect(dominanceNote(x).map((c) => c.text).join(' '), x.id).toBe(x.dominance ? ACCEPTED[x.dominance] : '');
      // the note begins with the item's own side
      if (x.dominance) expect(ACCEPTED[x.dominance].startsWith(`On the ${x.side === 'L' ? 'left' : 'right'} hemisphere`), x.id).toBe(true);
    }
    // the kinds by what they are: language for the aphasia group and for every region
    for (const sy of SYNDROMES.filter((x) => x.group === 'aphasia')) expect(sy.dominance, sy.id).toBe('language');
    for (const r of REGIONS) expect(r.dominance, r.id).toBe('language');
  });

  it('the hemisphere choices that are off say the name, the side and the first sentence of the item’s note', () => {
    for (const sy of SYNDROMES) {
      const title = heldSideTitle({ syn: sy.id, region: null });
      if (sy.side === 'both') { expect([title, fixedSide({ syn: sy.id, region: null })], sy.id).toEqual(['', null]); continue; }
      expect(title, sy.id).toBe(`${sy.name} is shown on the ${sy.side === 'L' ? 'left' : 'right'} hemisphere only. ${DOMINANCE_NOTE[sy.dominance!][0].text}`);
    }
    for (const r of REGIONS) expect(heldSideTitle({ syn: null, region: r.id }), r.id).toBe(`${r.name} is shown on the left hemisphere only. ${DOMINANCE_NOTE.language[0].text}`);
    expect(heldSideTitle({ syn: 'broca', region: null })).toBe('Broca’s aphasia is shown on the left hemisphere only. On the left hemisphere, which is dominant for language in most people: about 87–95 % of right-handers and 64–84 % of left-handers and other non-right-handers, depending on the method and on whether healthy people or patients were studied.');
    expect(heldSideTitle({ syn: 'neglect', region: null })).toBe('Hemispatial neglect is shown on the right hemisphere only. On the right hemisphere, which is dominant for spatial attention in about 79 % of people, whatever their handedness.');
    expect(heldSideTitle({ syn: 'gerstmann', region: null })).toBe('Gerstmann syndrome is shown on the left hemisphere only. On the left hemisphere: the syndrome is described as following damage to the dominant parietal lobe.');
    // (a region wins over a syndrome)
    expect(heldSideTitle({ syn: 'neglect', region: 'operculum' })).toMatch(/^Dominant frontal operculum is shown on the left hemisphere only\. On the left hemisphere, which is dominant for language/);
    expect(heldSideTitle({ syn: null, region: null })).toBe('');
  });
});

describe('hemispheric dominance: the notes are the accepted texts, with their sources', () => {
  it('each note is the accepted text, sentence by sentence, each sentence with the sources decided for it', () => {
    for (const k of Object.keys(ACCEPTED) as DominanceKind[]) {
      expect(text(k), k).toBe(ACCEPTED[k]);
      expect(DOMINANCE_NOTE[k].map((c) => c.refIds), k).toEqual(NOTE_SOURCES[k]);
      for (const c of DOMINANCE_NOTE[k]) {
        expect(c.text, k).toMatch(/^[A-Z].*\.$/);
        for (const r of c.refIds) expect(CTX_REFS.has(r), `${k}: ${r}`).toBe(true);
      }
    }
    expect(Object.keys(DOMINANCE_NOTE).sort()).toEqual(Object.keys(ACCEPTED).sort());
  });

  it('every percentage in a note is in the reference it cites, as the sources file records it', () => {
    // which percentages each note has: none is left unchecked below
    expect(percents(ACCEPTED.language)).toEqual(['87–95', '64–84']);
    expect(percents(ACCEPTED.attention)).toEqual(['79']);
    expect(percents(ACCEPTED.faces)).toEqual(['94', '73']);
    expect(percents(ACCEPTED.praxis)).toEqual([]);
    expect(percents(ACCEPTED.gerstmann)).toEqual([]);
    expect(ACCEPTED.gerstmann).not.toMatch(/\d/);
    expect(ACCEPTED.praxis).not.toMatch(/\d/);

    // language: "about 87–95 %" and "64–84 %" are the cited figures' range, each end to the nearest whole number (the
    // owner's decision of 6 December 2026: exact, not rounded to fives); every source the sentence cites has a figure in
    // each range, and the second group is named as the sources pool it (left-handers and other non-right-handers)
    const m = /about (\d+)–(\d+) % of right-handers and (\d+)–(\d+) % of left-handers and other non-right-handers/.exec(ACCEPTED.language)!.slice(1).map(Number);
    for (const [group, lo, hi] of [['rightHanders', m[0], m[1]], ['leftHanders', m[2], m[3]]] as const) {
      const by = FIGURES.language[group];
      expect(Object.keys(by).sort(), group).toEqual([...NOTE_SOURCES.language[0]].sort());
      const all = Object.values(by).flat();
      expect([Math.round(Math.min(...all)), Math.round(Math.max(...all))], group).toEqual([lo, hi]);
      for (const x of all) { expect(x, group).toBeGreaterThanOrEqual(lo - 0.5); expect(x, group).toBeLessThanOrEqual(hi + 0.5); }
    }
    // (the ends themselves: the lowest and highest figures cited, for the record of what "about" covers)
    expect([Math.min(...Object.values(FIGURES.language.rightHanders).flat()), Math.max(...Object.values(FIGURES.language.rightHanders).flat())]).toEqual([87, 95.3]);
    expect([Math.min(...Object.values(FIGURES.language.leftHanders).flat()), Math.max(...Object.values(FIGURES.language.leftHanders).flat())]).toEqual([64, 83.7]);

    // spatial attention: "about 79 % of people, whatever their handedness": both groups' figures round to it
    expect(Object.keys(FIGURES.attention)).toEqual(NOTE_SOURCES.attention[0]);
    for (const x of FIGURES.attention.badzakovatrajkov2010) expect(Math.round(x)).toBe(79);
    // faces: "about 94 % of right-handers and 73 % of left-handers"
    const f = /about (\d+) % of right-handers and (\d+) % of left-handers/.exec(ACCEPTED.faces)!.slice(1).map(Number);
    expect(Object.keys(FIGURES.faces.rightHanders)).toEqual(NOTE_SOURCES.faces[0]);
    expect([Math.round(FIGURES.faces.rightHanders.badzakovatrajkov2010[0]), Math.round(FIGURES.faces.leftHanders.badzakovatrajkov2010[0])]).toEqual(f);
  });
});

describe('hemispheric dominance: the folded part', () => {
  /** a clause's sources as the draft marks them: [those read for it, those that report it second-hand, partly] */
  const marks = (mark: string): [string[], string[], boolean] => {
    const read: string[] = [], reported: string[] = [];
    let partly = false;
    for (const part of mark.split(';')) {
      const keys = part.match(/S\d+/g) ?? [];
      if (/second-hand/.test(part)) { if (keys.length) reported.push(...keys.map((k) => S[k])); else partly = true; } else read.push(...keys.map((k) => S[k]));
    }
    return [read, reported, partly];
  };

  it('is the six accepted sentences, word for word, each clause with the sources the draft marks for it', () => {
    expect(DOMINANCE_PARAGRAPH.length).toBe(6);
    DOMINANCE_PARAGRAPH.forEach((sentence, i) => {
      // the words: the draft's sentence without its source marks
      expect(`${sentence.map((c) => c.text).join('')}.`, `sentence ${i + 1}`).toBe(PARAGRAPH[i].replace(/ \[[^\]]*\]/g, ''));
      // the sources, clause by clause, in the draft's order
      const drafted = [...PARAGRAPH[i].matchAll(/\[([^\]]*)\]/g)].map((m) => marks(m[1]));
      expect(sentence.length, `sentence ${i + 1}`).toBe(drafted.length);
      sentence.forEach((c, j) => {
        const [read, reported, partly] = drafted[j];
        expect(c.refIds, `sentence ${i + 1}, clause ${j + 1}`).toEqual(read);
        expect(c.reportedIn ?? [], `sentence ${i + 1}, clause ${j + 1}`).toEqual(reported);
        // "partly second-hand": said in words, of the sources named
        expect(!!c.what && !c.reportedIn, `sentence ${i + 1}, clause ${j + 1}`).toBe(partly);
        expect(c.refIds.length + (c.reportedIn?.length ?? 0), `sentence ${i + 1}, clause ${j + 1}: a clause without a source`).toBeGreaterThan(0);
      });
    });
  });

  it('every second-hand figure is said to be reported by the source read: five clauses, as the draft marks them', () => {
    const second = DOMINANCE_PARAGRAPH.flat().filter((c) => c.reportedIn || c.what);
    expect(second.map((c) => [c.reportedIn ?? null, c.what ?? null])).toEqual([
      [['hamberger2011'], null],
      [['gerrits2025'], 'the higher figure, from pooled Wada series,'],
      [['tailby2017'], null],
      [['latarnik2022'], null],
      [null, 'partly as reported in these sources'],
    ]);
    expect(PARAGRAPH.join(' ').match(/second-hand/g)!.length).toBe(5);
  });
});

describe('hemispheric dominance: the references', () => {
  const cited = new Set([...Object.values(DOMINANCE_NOTE).flat().flatMap((c) => c.refIds), ...DOMINANCE_PARAGRAPH.flat().flatMap((c) => [...c.refIds, ...(c.reportedIn ?? [])])]);

  it('every source cited is in the cortex section’s list, and none is listed that nothing cites', () => {
    for (const id of cited) expect(CTX_REFS.has(id), id).toBe(true);
    expect(Object.keys(DOMINANCE_REFS).sort()).toEqual(Object.values(S).sort());
    for (const id of Object.keys(DOMINANCE_REFS)) expect(cited.has(id), `${id} is never cited`).toBe(true);
    // (the one cited source that is not new: the Gerstmann card's own)
    expect([...cited].filter((id) => !(id in DOMINANCE_REFS))).toEqual(['shahab2022']);
    // the preprint among the sources read (S16) is not used
    expect(JSON.stringify([DOMINANCE_REFS, DOMINANCE_NOTE, DOMINANCE_PARAGRAPH])).not.toMatch(/bioRxiv|preprint/i);
  });

  it('each is PubMed’s record: authors, title, journal and year, with its DOI, PMID and PMCID, and a short label of the first author and the year', () => {
    const cortex = new Map(REFERENCE_LISTS.cortex.map((r) => [r.id, r]));
    for (const [id, r] of Object.entries(DOMINANCE_REFS)) {
      expect(r.pmid, id).toMatch(/^\d{8}$/);
      expect(r.pmcid, id).toMatch(/^PMC\d{7,8}$/);
      expect(r.url, id).toMatch(/^https:\/\/doi\.org\/10\./);
      // the DOI of the address is the citation's; the label's year is the citation's; the label is the first author's surname
      expect(doiOf({ url: '', citation: r.citation }), id).toBe(doiOf({ url: r.url, citation: '' }));
      expect(r.short, id).toMatch(/^[A-Z][\p{L}-]+ \d{4}$/u);
      expect(yearOf(r.citation), id).toBe(r.short.slice(-4));
      expect(r.citation.startsWith(`${r.short.slice(0, -5)} `), id).toBe(true);
      expect(r.citation, id).toMatch(/\. doi: 10\.\S+\.( (Epub|eCollection) [^.]+\.)?$/);
      // as the site holds it, and as the reference check will look it up: by its PMID
      expect(CTX_REFS.get(id), id).toMatchObject({ shortLabel: r.short, citation: r.citation, url: r.url });
      expect(cortex.get(id), id).toMatchObject({ pmid: r.pmid, pmcid: r.pmcid });
      expect(lookupOf(cortex.get(id)!), id).toMatchObject({ by: 'PMID', id: r.pmid });
    }
    expect(new Set(Object.values(DOMINANCE_REFS).map((r) => r.pmid)).size).toBe(17);
  });
});
