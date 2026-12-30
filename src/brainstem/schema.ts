import { z } from '../zod';

/** Brainstem section content. Every claim carries the references it was checked against. */

export const BsReferenceSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+$/),
  shortLabel: z.string().min(1),
  citation: z.string().min(10),
  url: z.string().url(),
  /** a paper has a PubMed id and a DOI address; a web page (a textbook without a PubMed record) has neither, and says when it was read */
  pmid: z.string().regex(/^\d+$/).optional(),
  /** open-access full text the claims were checked against */
  pmcid: z.string().regex(/^PMC\d+$/).optional(),
  webReadOn: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional(),
  /** another name a text calls it by (an atlas's own name), linked like its short label */
  calledToo: z.string().min(1).optional(),
}).refine((r) => (r.webReadOn ? !r.pmid && !r.pmcid && !/doi\.org/.test(r.url) : !!r.pmid && r.url.startsWith('https://doi.org/')),
  'a paper needs a PubMed id and a DOI address; only a web page read on a stated day goes without');
export type BsReference = z.infer<typeof BsReferenceSchema>;

export const ClaimSchema = z.object({ text: z.string().min(1), refIds: z.array(z.string()).min(1) });
export type Claim = z.infer<typeof ClaimSchema>;

/** How a structure is drawn here, in the site's own words: with its sources where its place comes from them, else none. */
export const NoteSchema = z.object({ text: z.string().min(1), refIds: z.array(z.string()) });
export type Note = z.infer<typeof NoteSchema>;

/** A safe entry zone's card: what the sources say about it (the geometry and how it was drawn are in bs-zones.json). */
export const ZoneContentSchema = z.object({
  id: z.string().regex(/^sez_[a-z_]+$/),
  summary: z.string().min(1),
  /** where it lies and what borders it */
  borders: z.array(ClaimSchema).min(1),
  /** surgical approaches that reach it */
  approach: z.array(ClaimSchema),
  /** structures at risk, and published outcomes */
  risks: z.array(ClaimSchema),
  /** measurements published for it */
  measures: z.array(ClaimSchema).default([]),
});
export type ZoneContent = z.output<typeof ZoneContentSchema>;
export type ZoneContentInput = z.input<typeof ZoneContentSchema>;
