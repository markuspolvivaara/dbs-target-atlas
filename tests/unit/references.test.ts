import { describe, expect, it } from 'vitest';
import { REFERENCE_LISTS, doiOf, lookupOf, pmcidOf, pmidOf, yearOf, type AnyReference } from '../../src/data/all-references';

// The details of the references themselves, in every section's list (the audit's roadmap, section 4: the DBS list had
// 14 references with wrong details, and nothing noticed). Whether each cited reference resolves, and whether each is
// used, is tested section by section. Run scripts/check-references.ts by hand to compare them with the records.

/** References with no DOI or PMID, and why: guidelines, regulatory records and web pages. A journal article must have one. */
const NO_IDENTIFIER: Record<string, string> = {
  'dbs/mds2024': 'a society’s web page', 'dbs/sid': 'a society’s web page', 'dbs/nct': 'a trial registry',
  'dbs/calgary': 'a guideline web page', 'dbs/fda2025': 'an FDA record',
  'dbs/fda1997': 'an FDA record', 'dbs/fda2002': 'an FDA record', 'dbs/fda2015pd': 'an FDA record', 'dbs/fdaabbott': 'an FDA record',
  'dbs/fdaboston': 'an FDA record', 'dbs/fda2003hde': 'an FDA record', 'dbs/fda2025dys': 'an FDA record', 'dbs/fda2018': 'an FDA record',
  'dbs/fdarns': 'an FDA record',
  'dbs-additions/fda1997': 'an FDA record', 'dbs-additions/fda2002': 'an FDA record', 'dbs-additions/fda2015pd': 'an FDA record',
  'dbs-additions/fdaabbott': 'an FDA record', 'dbs-additions/fdaboston': 'an FDA record', 'dbs-additions/fda2003hde': 'an FDA record',
  'dbs-additions/fda2025dys': 'an FDA record', 'dbs-additions/fda2018': 'an FDA record', 'dbs-additions/fdarns': 'an FDA record',
  'brainstem/uthealthlab9': 'a textbook on the web',
  'spine/isncsci2019': 'a classification worksheet', 'spine/aosurgeryref': 'a web reference', 'spine/aosurgeryrefpedicle': 'a web reference',
};

const all: AnyReference[] = Object.values(REFERENCE_LISTS).flat();
const key = (r: AnyReference) => `${r.list}/${r.id}`;
const dupes = <T>(xs: T[]) => [...new Set(xs.filter((x, i) => xs.indexOf(x) !== i))];

describe('reference details in every list', () => {
  it('gathers every section’s list', () => {
    // (the 14th: the skull base dissection's own, src/dissection/references.ts)
    expect(Object.keys(REFERENCE_LISTS).length).toBe(14);
    for (const [list, refs] of Object.entries(REFERENCE_LISTS)) expect(refs.length, list).toBeGreaterThan(0);
  });
  it('each id, DOI and PMID once in its list', () => {
    // (the approach list held Luzzi 2022 twice, the two entries differing only in the DOI's case)
    for (const [list, refs] of Object.entries(REFERENCE_LISTS)) {
      expect(dupes(refs.map((r) => r.id)), list).toEqual([]);
      expect(dupes(refs.map(doiOf).filter((d): d is string => !!d)), list).toEqual([]);
      expect(dupes(refs.map((r) => r.pmid).filter((p): p is string => !!p)), list).toEqual([]);
    }
  });
  it('a journal article has a DOI or a PMID; the others are named, with why', () => {
    const without = all.filter((r) => !doiOf(r) && !r.pmid && !/pubmed|europepmc|\/pmc\//i.test(r.url)).map(key);
    expect(without.sort()).toEqual(Object.keys(NO_IDENTIFIER).sort());
  });
  it('a year in every citation, and the short label’s year is the citation’s', () => {
    const noYear: string[] = [];
    for (const r of all) {
      // (a web page may give none: the calgary guideline page)
      if (!NO_IDENTIFIER[key(r)]) expect(yearOf(r.citation), key(r)).not.toBeNull();
      // the label's year, also where a letter follows it ("Henssen 2019a": two papers of one author and year), is the
      // year the citation gives, not merely a number found somewhere in it (its pages, its DOI: the review of
      // 2026-11-30, R1-10)
      const y = /(?<!\d)((?:19|20)\d\d)[a-z]?(?!\w)/.exec(r.shortLabel)?.[1];
      if (y) expect(yearOf(r.citation), key(r)).toBe(y);
      else noYear.push(key(r));
    }
    // the labels without a year, by name: a trial and four web pages
    expect(noYear.sort()).toEqual(['brainstem/uthealthlab9', 'dbs/calgary', 'dbs/nct', 'spine/aosurgeryref', 'spine/aosurgeryrefpedicle']);
  });
  it('no reference shows its id as its label', () => {
    // (the label falls back to the id where a section's label table has no row: hansen2021 and warrington2020 in the DBS
    // list's atlases and datasets, aosurgeryrefpedicle in the spine's, until 7 December 2026)
    const idLike = all.filter((r) => r.shortLabel === r.id || /^[a-z0-9]+$/.test(r.shortLabel) || !r.shortLabel.trim()).map(key);
    expect(idLike).toEqual([]);
  });
  it('no two works in one list share a label', () => {
    // (the spine list labelled two papers of 2025 "Li 2025", Li G et al. and Li C et al., until 7 December 2026: now
    // "Li G 2025" and "Li C 2025"; a work cited twice in one list under two ids would also show here)
    for (const [list, refs] of Object.entries(REFERENCE_LISTS)) expect(dupes(refs.map((r) => r.shortLabel)), list).toEqual([]);
  });
  it('the DOI in a reference’s address is the one in its citation', () => {
    for (const r of all) {
      const inUrl = doiOf({ url: r.url, citation: '' }), inCitation = doiOf({ url: '', citation: r.citation });
      if (inUrl && inCitation) expect(inUrl, key(r)).toBe(inCitation);
    }
  });
  it('a paper cited in several lists has the same year and the same PMID in each', () => {
    const byDoi = new Map<string, AnyReference[]>();
    for (const r of all) { const d = doiOf(r); if (d) byDoi.set(d, [...(byDoi.get(d) ?? []), r]); }
    for (const [d, rs] of byDoi) {
      expect(new Set(rs.map((r) => yearOf(r.citation))).size, d).toBe(1);
      expect(new Set(rs.map((r) => r.pmid).filter(Boolean)).size, d).toBeLessThanOrEqual(1);
    }
  });

  // the review of 2026-11-30, R1-9: scripts/check-references.ts took a PMID from its field only, and never looked up a
  // reference whose PMID stands in its PubMed address (Reich 2000)
  it('the reference check looks up every reference that has an identifier, wherever it holds it', () => {
    const looked = all.filter((r) => lookupOf(r));
    // not looked up: exactly the named guidelines, regulatory records and web pages
    expect(all.filter((r) => !lookupOf(r)).map(key).sort()).toEqual(Object.keys(NO_IDENTIFIER).sort());
    expect(looked.length).toBe(all.length - Object.keys(NO_IDENTIFIER).length);
    // Reich 2000, in both lists that hold it: by the PMID in its address, as one paper
    const reich = all.filter((r) => r.id === 'reich2000');
    expect(reich.map((r) => r.list).sort()).toEqual(['dbs', 'dbs-additions']);
    for (const r of reich) {
      expect(r.pmid, key(r)).toBeUndefined();
      expect(doiOf(r), key(r)).toBeNull();
      expect(lookupOf(r), key(r)).toEqual({ key: 'pmid:10815670', by: 'PMID', id: '10815670', query: 'EXT_ID:10815670 AND SRC:MED' });
    }
    // a PMID first (the field or the address), then the DOI, then a PMCID
    expect(lookupOf({ url: 'https://doi.org/10.1000/ABC.1', citation: '', pmid: '123' })?.key).toBe('pmid:123');
    expect(lookupOf({ url: 'https://pubmed.ncbi.nlm.nih.gov/456/', citation: 'A. B. 2001. doi:10.1000/x.' })?.key).toBe('pmid:456');
    expect(lookupOf({ url: 'https://doi.org/10.1000/ABC.1', citation: '' })).toEqual({ key: 'doi:10.1000/abc.1', by: 'DOI', id: '10.1000/abc.1', query: 'DOI:"10.1000/abc.1"' });
    expect(lookupOf({ url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5089633/', citation: 'A. B. 2001.' })).toEqual({ key: 'pmcid:PMC5089633', by: 'PMCID', id: 'PMC5089633', query: 'PMCID:PMC5089633' });
    expect(lookupOf({ url: 'https://europepmc.org/article/PMC/PMC77', citation: '' })?.key).toBe('pmcid:PMC77');
    expect(lookupOf({ url: 'https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpma/pma.cfm?id=P960009', citation: 'FDA. 1997.' })).toBeNull();
    // the identifiers as the check compares them with a record
    expect(pmidOf({ url: 'https://pubmed.ncbi.nlm.nih.gov/10815670/' })).toBe('10815670');
    expect(pmidOf({ url: 'https://doi.org/10.1000/x', pmid: '9' })).toBe('9');
    expect(pmidOf({ url: 'https://doi.org/10.1000/12345678' })).toBeNull();
    expect(pmcidOf({ url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5089633/' })).toBe('PMC5089633');
    expect(pmcidOf({ url: 'https://doi.org/10.1000/x', pmcid: 'PMC1' })).toBe('PMC1');
    expect(pmcidOf({ url: 'https://doi.org/10.1000/pmc123' })).toBeNull();
    // a field and an address never disagree
    for (const r of all) {
      const inUrl = pmidOf({ url: r.url });
      if (r.pmid && inUrl) expect(inUrl, key(r)).toBe(r.pmid);
      const pmcInUrl = pmcidOf({ url: r.url });
      if (r.pmcid && pmcInUrl) expect(pmcInUrl, key(r)).toBe(r.pmcid);
    }
    // the same paper in several lists is one look-up: fewer keys than references
    expect(new Set(looked.map((r) => lookupOf(r)!.key)).size).toBeLessThan(looked.length);
  });
});
