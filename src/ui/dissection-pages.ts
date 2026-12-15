import { SITE_ROOT } from '../brand';
import { DISSECTION_APPROACHES } from '../dissection';
import { DISSECTION_REF } from '../dissection/references';
import { h } from './h';
import { linkLicences } from './licences';

/** Sources and Credits of the skull base dissection module. */

const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);

/** The references the steps cite, each once, in the order the steps first cite them. */
export function citedRefIds(): string[] {
  const ids: string[] = [];
  for (const a of DISSECTION_APPROACHES) {
    for (const s of a.steps) {
      for (const x of [...s.do, ...s.limits, ...s.ifMissing, ...(s.endpoint ?? []), ...(s.specimenNote ? [s.specimenNote] : []), ...s.options]) {
        for (const r of x.refIds) if (!ids.includes(r)) ids.push(r);
      }
    }
  }
  return ids;
}

export function dissectionSourcesPage() {
  const el = h('div', { class: 'page wrap' });
  el.append(
    h('h1', {}, 'Sources'),
    h('section', { class: 'card' },
      h('h2', {}, 'References'),
      h('p', {}, 'The four approaches’ statements that rest on a paper cite it; the rest is the lab’s own programme. What a paper does beyond the lab’s steps is shown under “Optional”, with its paper. Figures and tables are cited by their label only: no picture from the papers is copied.'),
      h('ul', { class: 'refs' }, ...citedRefIds().map((id) => {
        const r = DISSECTION_REF.get(id)!;
        return h('li', {}, r.citation, ' ', link(r.url, 'DOI'),
          r.pmid ? [' · ', link(`https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/`, 'PubMed')] : null,
          r.pmcid ? [' · ', link(`https://pmc.ncbi.nlm.nih.gov/articles/${r.pmcid}/`, 'full text')] : null);
      }))),
    h('section', { class: 'card' },
      h('h2', {}, 'The model'),
      h('p', {}, 'The anatomy drawn is the skull base module’s model, built from one adult’s CT: how it is made, and its sources, are on the skull base module’s ',
        h('a', { href: `${SITE_ROOT}skullbase/#/sources` }, 'Sources'), ' page.')),
  );
  linkLicences(el);
  return { el, render() { /* stateless */ } };
}

export function dissectionCreditsPage() {
  const el = h('div', { class: 'page wrap' });
  el.append(
    h('h1', {}, 'Credits and licences'),
    h('section', { class: 'card' },
      h('h2', {}, 'The model'),
      h('p', {}, 'This module reuses the skull base module’s model, so its data, licences and credits are the skull base module’s: see its ',
        h('a', { href: `${SITE_ROOT}skullbase/#/credits` }, 'Credits and licences'), '.')),
    h('section', { class: 'card' },
      h('h2', {}, 'Software'),
      h('p', {}, 'three.js, zod, Vite and glTF-Transform (MIT), meshoptimizer (MIT). Font: Atkinson Hyperlegible, SIL Open Font License 1.1, self-hosted. The source code is GPL-3.0.')),
  );
  linkLicences(el);
  return { el, render() { /* stateless */ } };
}
