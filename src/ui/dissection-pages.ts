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
      for (const x of [...s.do, ...s.limits, ...s.ifMissing, ...(s.endpoint ?? []), ...(s.specimenNote ? [s.specimenNote] : []), ...s.options,
        ...(s.drawn ?? []).flatMap((d) => d.course)]) {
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
        h('a', { href: `${SITE_ROOT}skullbase/#/sources` }, 'Sources'), ' page.'),
      h('p', {}, 'The bone each approach removes is drawn in stages, on both sides: cut out of that model’s bone by the skull base module’s own rules for its craniotomies, each side from its own landmarks and sinuses (the left is not a mirror image of the right). The optic canal’s roof and the optic strut, and the points this module marks that the skull base module does not (the clinoid’s roots, the hiatus of the greater petrosal nerve, the trigeminal impression and porus, the petrous ridge, Dorello’s canal, the mastoid tip, the occipital condyle and the jugular tubercle), are located on that CT by rule; each one’s card says how. They are approximate.'),
      h('p', {}, 'The far lateral approach’s steps 1 and 2 are drawn on another person’s CT: the Spine module’s craniocervical model (the occipital bone round the foramen magnum, C1 to C3, the dural sac and the C1 and C2 roots), shown on its own in its own frame and not registered to the skull base model. How it is made, and its sources, are on the Spine module’s ',
        h('a', { href: `${SITE_ROOT}spine/#/sources` }, 'Sources'), ' page. The V3 segment of the vertebral artery is drawn on it by rule for this module: from the transverse foramen of C2 to that of C1 and over the groove on the posterior arch, all three found on that CT’s bone, to the dural sac; its course on the steps cites its papers, and its width is not to scale.')),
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
        h('a', { href: `${SITE_ROOT}skullbase/#/credits` }, 'Credits and licences'), '.'),
      h('p', {}, 'The far lateral approach’s steps 1 and 2 use the Spine module’s craniocervical model: a second adult CT of the VerSe dataset (sub-gl090), CC BY-SA 4.0, with segmentations made with TotalSegmentator (Apache-2.0 models); see the Spine module’s ',
        h('a', { href: `${SITE_ROOT}spine/#/credits` }, 'Credits and licences'), '. The vertebral artery drawn on it by rule for this module is derived from that CT’s bone and is shared, like the model, under CC BY-SA 4.0.')),
    h('section', { class: 'card' },
      h('h2', {}, 'Software'),
      h('p', {}, 'three.js, zod, Vite and glTF-Transform (MIT), meshoptimizer (MIT). Font: Atkinson Hyperlegible, SIL Open Font License 1.1, self-hosted. The source code is GPL-3.0.')),
  );
  linkLicences(el);
  return { el, render() { /* stateless */ } };
}
