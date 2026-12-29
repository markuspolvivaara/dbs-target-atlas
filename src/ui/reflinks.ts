import { h } from './h';

export interface RefLike { shortLabel: string; citation: string; url: string; /** another name a text calls it by */ calledToo?: string }

const refLink = (r: RefLike, text: string) => h('a', { class: 'src', href: r.url, target: '_blank', rel: 'noopener', title: r.citation }, text);


/** "(Akram 2017, Rajamani 2024)" with each label linking to its source, looked up in `refs`. */
export function refLinksFrom(refs: Map<string, RefLike>, ids: string[], paren = true): DocumentFragment {
  const f = document.createDocumentFragment();
  if (!ids.length) return f;
  if (paren) f.append('(');
  ids.forEach((id, i) => {
    const r = refs.get(id);
    if (i) f.append(', ');
    if (!r) { f.append(id); return; }
    f.append(refLink(r, r.shortLabel));
  });
  if (paren) f.append(')');
  return f;
}

/** Sentences one after another, each followed by its sources (a syndrome's card). */
export const claimText = (refs: Map<string, RefLike>, claims: { text: string; refIds: string[] }[]): (string | DocumentFragment)[] =>
  claims.flatMap((c, i) => [i ? ' ' : '', c.text, ' ', refLinksFrom(refs, c.refIds)]);

/**
 * A text that names its sources itself ("as NextBrain and Rushmore 2020 have it"): the first mention of each, by its
 * short label or else its other name, is made the link; a source the text does not name follows in brackets.
 */
export function textWithRefs(refs: Map<string, RefLike>, text: string, ids: string[]): DocumentFragment {
  const at = ids.flatMap((id) => {
    const r = refs.get(id);
    const name = r && [r.shortLabel, r.calledToo].find((n) => !!n && text.includes(n));
    return r && name ? [{ id, r, name, i: text.indexOf(name) }] : [];
  }).sort((a, b) => a.i - b.i);
  const f = document.createDocumentFragment();
  let from = 0;
  for (const m of at) { f.append(text.slice(from, m.i), refLink(m.r, m.name)); from = m.i + m.name.length; }
  f.append(text.slice(from));
  const rest = ids.filter((id) => !at.some((m) => m.id === id));
  if (rest.length) f.append(' ', refLinksFrom(refs, rest));
  return f;
}
