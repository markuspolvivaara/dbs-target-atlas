/**
 * The technical parts of a card, folded away until asked for: how the model was made (how a thing is drawn, fitted or
 * located, its geometry and source), what a view does not show, and what this project measured on the model. A card's
 * anatomy and clinical content stays open; these parts start closed, so that a card opens on what it teaches.
 *
 * A part is one heading and its body in a card's list (a `<dt>` and its `<dd>`), marked where the card is built:
 * `tech('geometry', 'Geometry', h('dd', {}, ...))` in place of `h('dt', {}, 'Geometry'), h('dd', {}, ...)`. The heading
 * becomes a button that opens and closes the body; nothing is decided from a heading's words when the page runs.
 *
 * What a reader opens is remembered by kind, not by card: with "Geometry" opened once, every card's Geometry is open,
 * in every section (they are pages of one site, so one key in localStorage), until the reader closes it. Headings that
 * differ by what they name (`Foramen L4-L5 (measured)`, "How the craniotomy is drawn (the pterional's)") are one kind.
 * Without storage (private mode, blocked site data) the choice lasts until the page is left.
 *
 * A closed body is hidden with `hidden="until-found"` where the browser has it: the browser's own find-in-page then
 * finds its text and opens it (the `beforematch` event). Elsewhere it is plainly `hidden`.
 */
import { h } from './h';

/** The kinds, and the headings each stands for (the card's own words; "…" where a heading names its object). */
export const FOLD_KINDS = {
  // how the model was made
  'how-drawn': 'How it is drawn here · How the needle / the shape / the craniotomy is drawn',
  'how-fitted': 'How the brain is fitted · How the cerebellum and brainstem are fitted (the first model: The brain · The cerebellum and brainstem)',
  'how-located': 'How it was located',
  'how-placed': 'How it was placed',
  'how-sits': 'How it sits on this template (measured)',
  'drawn-here': 'Drawn here · How it is drawn',
  'as-drawn': 'As drawn',
  'drawn-on-model': 'Drawn on this model',
  'mcrae-line': 'McRae’s line',
  geometry: 'Geometry',
  source: 'Source',
  licence: 'Licence',
  'data-terms': 'Human Connectome Project',
  checked: 'Checked by this project’s pipeline',
  // what a view leaves out
  'not-shown': 'Not shown',
  // what this project measured on the model
  measured: 'Measured on this model · Measured on this CT · Measured in this model · On this model',
  'another-ear': 'Another ear',
  'near-measured': 'Near (measured in the model)',
  'in-bone-measured': 'In the model’s bone (measured)',
  'at-skull-base-measured': 'At the skull base (measured on this CT)',
  'borders-measured': 'Borders (measured)',
  'dk-regions-measured': 'Desikan-Killiany regions (measured)',
  'dbs-areas-measured': 'DBS section’s cortical areas (measured)',
  'tract-ends-here-measured': 'Tracts whose streamlines end here (measured)',
  'shell-measured': 'What the shell shows (measured)',
  'ends-measured': 'Where its streamlines end (measured)',
  'canal-measured': 'Vertebral canal (measured)',
  'foramen-measured': 'Foramen … (measured) · Its foramen (…, measured)',
  'transverse-foramina-measured': 'Foramina transversaria (measured)',
  'pedicles-measured': 'Pedicles (measured) and published values',
  'lateral-masses-measured': 'Lateral masses (measured)',
  'high-riding-measured': 'High-riding vertebral artery? (measured)',
  // the figures behind a card's line (the cortex's syndrome and surgical-region cards)
  dominance: 'Hemispheric dominance',
} as const;
export type FoldKind = keyof typeof FOLD_KINDS;

/** One key for the whole site: the kinds the reader has opened, as a list. */
export const FOLD_KEY = 'dbs-atlas-folds';

const isKind = (k: unknown): k is FoldKind => typeof k === 'string' && Object.prototype.hasOwnProperty.call(FOLD_KINDS, k);

/** The kinds storage holds as opened (throws where storage does; a value that is no list of kinds: none). */
function stored(): Set<FoldKind> {
  const text = localStorage.getItem(FOLD_KEY);
  let raw: unknown = [];
  try { raw = JSON.parse(text ?? '[]'); } catch { /* not a list: none */ }
  return new Set(Array.isArray(raw) ? raw.filter(isKind) : []);
}

/** the kinds opened and remembered: read from storage at the first use, kept here when storage is not to be had */
let remembered: Set<FoldKind> | null = null;
/** the kinds opened for this visit only: by the browser's find-in-page, or by a jump into a folded part */
const forNow = new Set<FoldKind>();

function memory(): Set<FoldKind> {
  if (!remembered) {
    try { remembered = stored(); } catch { remembered = new Set(); }
  }
  return remembered;
}

/** Is this kind of part open? (Closed until the reader opens it.) */
export function foldOpen(kind: FoldKind): boolean {
  return memory().has(kind) || forNow.has(kind);
}

/**
 * Open or close a kind of part, on every card now shown and on those drawn later. A reader's own choice is remembered
 * (`remember`, the default); an opening that only follows from something else (a search hit, a jump) lasts for this
 * visit. Closing always closes both.
 */
export function setFold(kind: FoldKind, open: boolean, remember = true): void {
  if (open && !remember) forNow.add(kind);
  else {
    forNow.delete(kind);
    if (open) memory().add(kind); else memory().delete(kind);
    try {
      // (onto what storage holds now, not this page's copy: another tab's choices since are kept)
      const now = stored();
      if (open) now.add(kind); else now.delete(kind);
      localStorage.setItem(FOLD_KEY, JSON.stringify([...now]));
    } catch { /* not remembered beyond this page */ }
  }
  if (typeof document === 'undefined') return;
  for (const btn of document.querySelectorAll<HTMLElement>(`[data-fold="${kind}"]`)) show(btn, foldOpen(kind));
}

/** whether the browser opens a hidden part for its find-in-page */
const UNTIL_FOUND = typeof HTMLElement !== 'undefined' && 'onbeforematch' in HTMLElement.prototype;
/** a heading's button → its body */
const bodies = new WeakMap<Element, HTMLElement>();
let serial = 0;

function show(btn: Element, open: boolean): void {
  btn.setAttribute('aria-expanded', String(open));
  const body = bodies.get(btn);
  if (!body) return;
  if (open) body.removeAttribute('hidden');
  else body.setAttribute('hidden', UNTIL_FOUND ? 'until-found' : '');
}

/**
 * A technical part of a card: its heading as a button that opens and closes its body, the body closed unless the
 * reader has opened this kind before. `body` is the part's `<dd>`, built as it would be without the fold. Returns the
 * `<dt>` and the `<dd>`, to stand in the card's `<dl>` where the two stood.
 */
export function tech(kind: FoldKind, title: string, body: HTMLElement): [HTMLElement, HTMLElement] {
  if (!body.id) body.id = `fold-${++serial}`;
  body.classList.add('fold-body');
  body.setAttribute('data-fold-body', kind);
  const btn = h('button', {
    type: 'button', class: 'fold-btn', 'data-fold': kind, 'aria-controls': body.id,
    // (by this heading's own state: a part the browser's search opened closes at the first press)
    onclick: () => setFold(kind, btn.getAttribute('aria-expanded') !== 'true'),
  }, title);
  bodies.set(btn, body);
  show(btn, foldOpen(kind));
  // the browser found text in the closed body and is about to show it: the heading and its kind follow
  body.addEventListener('beforematch', () => setFold(kind, true, false));
  return [h('dt', { class: 'fold' }, btn), body];
}

/**
 * Open the folded part an element lies in, if it lies in a closed one: for whatever is about to scroll to the element
 * or give it the focus (a panel's "Jump to" row, a card brought up after a selection). For this visit only: the reader
 * did not ask for the kind as such.
 */
export function unfoldAround(el: Element | null | undefined): void {
  for (let body = el?.closest('[data-fold-body]'); body; body = body.parentElement?.closest('[data-fold-body]')) {
    const kind = body.getAttribute('data-fold-body');
    if (isKind(kind) && body.hasAttribute('hidden')) setFold(kind, true, false);
  }
}

/** For the tests: forget what was read from storage and opened for now, as on a fresh page. */
export function resetFolds(): void {
  remembered = null;
  forNow.clear();
}
