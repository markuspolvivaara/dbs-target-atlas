/**
 * Every section's reference list in one form, for the reference checks (tests/unit/references.test.ts and
 * scripts/check-references.ts). Not used by the site itself.
 */
import { REFERENCES } from './references';
import { EPILEPSY_REFERENCES } from './epilepsy';
import { ADDITION_REFERENCES } from './additions';
import { BS_REFERENCES } from '../brainstem/references';
import { WM_REFERENCES } from '../tracts/references';
import { VE_REFERENCES } from '../ventricles/references';
import { VA_REFERENCES } from '../vascular/references';
import { FORAMEN_REFS } from '../skullbase/foramina';
import { TB_REFS } from '../skullbase/temporal';
import { APPROACH_REFS } from '../skullbase/approaches';
import { SB_METHOD_REFS } from '../skullbase/method-refs';
import { DISSECTION_REFS } from '../dissection/references';
import { SP_REFS } from '../spine';
import { CTX_REFS } from '../cortex';

export interface AnyReference {
  list: string;
  id: string;
  shortLabel: string;
  citation: string;
  url: string;
  pmid?: string;
  pmcid?: string;
}

type Raw = { id: string; shortLabel: string; citation: string; url: string; pmid?: string; pmcid?: string };
const from = (list: string, refs: Iterable<Raw>): AnyReference[] =>
  [...refs].map((r) => ({ list, id: r.id, shortLabel: r.shortLabel, citation: r.citation, url: r.url, pmid: r.pmid, pmcid: r.pmcid }));

/** Each list as its section keeps it (the DBS list and its additions and epilepsy lists apart, as they are kept). */
export const REFERENCE_LISTS: Record<string, AnyReference[]> = {
  dbs: from('dbs', REFERENCES),
  'dbs-epilepsy': from('dbs-epilepsy', EPILEPSY_REFERENCES),
  'dbs-additions': from('dbs-additions', ADDITION_REFERENCES),
  brainstem: from('brainstem', BS_REFERENCES),
  tracts: from('tracts', WM_REFERENCES),
  ventricles: from('ventricles', VE_REFERENCES),
  vascular: from('vascular', VA_REFERENCES),
  'skullbase-foramina': from('skullbase-foramina', FORAMEN_REFS),
  'skullbase-temporal': from('skullbase-temporal', TB_REFS),
  'skullbase-approaches': from('skullbase-approaches', APPROACH_REFS),
  'skullbase-method': from('skullbase-method', SB_METHOD_REFS),
  dissection: from('dissection', DISSECTION_REFS),
  spine: from('spine', [...SP_REFS].map(([id, r]) => ({ id, ...r }))),
  cortex: from('cortex', [...CTX_REFS].map(([id, r]) => ({ id, ...r }))),
};

/**
 * A reference's DOI, from its address or its citation, lower case (DOIs are case-insensitive). Old Wiley DOIs (SICI)
 * have angle brackets in them, as Morel 1997's: 10.1002/(sici)1096-9861(19971103)387:4<588::aid-cne8>3.0.co;2-z.
 */
export function doiOf(r: Pick<AnyReference, 'url' | 'citation'>): string | null {
  const m = /10\.\d{4,9}\/[^\s"]+/.exec(`${r.url} ${r.citation}`);
  return m ? m[0].replace(/[.,;)]+$/, '').toLowerCase() : null;
}

/** A reference's PMID: its own field, else the one in a PubMed address (https://pubmed.ncbi.nlm.nih.gov/10815670/). */
export function pmidOf(r: Pick<AnyReference, 'url' | 'pmid'>): string | null {
  return r.pmid ?? /pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/i.exec(r.url)?.[1] ?? null;
}

/** A reference's PMCID ("PMC5089633"): its own field, else the one in a PMC or Europe PMC address. */
export function pmcidOf(r: Pick<AnyReference, 'url' | 'pmcid'>): string | null {
  return r.pmcid ?? /(?:pmc\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov\/pmc|europepmc\.org)\/.*?(PMC\d+)/i.exec(r.url)?.[1].toUpperCase() ?? null;
}

/**
 * How the reference check looks a reference up (scripts/check-references.ts): by its PMID, else its DOI, else its
 * PMCID, wherever the reference holds it (a field, its address or its citation); null for a reference with no
 * identifier (guidelines, regulatory records, web pages), which is not looked up. `key` is the same for the same paper
 * in several lists, so it is looked up once; `query` is the Europe PMC search. A PMID that stood only in a PubMed
 * address was not seen, and the paper never looked up (Reich 2000: the review of 2026-11-30, R1-9).
 */
export function lookupOf(r: Pick<AnyReference, 'url' | 'citation' | 'pmid' | 'pmcid'>): { key: string; by: 'PMID' | 'DOI' | 'PMCID'; id: string; query: string } | null {
  const pmid = pmidOf(r), doi = doiOf(r), pmcid = pmcidOf(r);
  if (pmid) return { key: `pmid:${pmid}`, by: 'PMID', id: pmid, query: `EXT_ID:${pmid} AND SRC:MED` };
  if (doi) return { key: `doi:${doi}`, by: 'DOI', id: doi, query: `DOI:"${doi}"` };
  if (pmcid) return { key: `pmcid:${pmcid}`, by: 'PMCID', id: pmcid, query: `PMCID:${pmcid}` };
  return null;
}

/**
 * The year a citation gives: the year that follows the journal's name ("… Neurosurg Rev. 2013;36(2)…"), else the first
 * four-digit year in it (19xx or 20xx). Not simply the first: a title can hold one ("… Revised 2019."), and so can a
 * journal's name ("Spine (Phila Pa 1976). 1990;…").
 */
export function yearOf(citation: string): string | null {
  const m = /\.\s+((?:19|20)\d\d)\b(?=[;:.,\s]|$)/.exec(citation) ?? /\b((?:19|20)\d\d)\b/.exec(citation);
  return m ? m[1] : null;
}
