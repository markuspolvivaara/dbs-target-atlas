import { BS, BS_REF, LESIONS, type LesionTake } from '../brainstem';
import { LESION_NOTE, type BsSyndrome, type SignRow } from '../brainstem/syndromes';
import { tech } from './fold';
import { h, pointAt } from './h';
import { claimText, refLinksFrom, textWithRefs } from './reflinks';

/**
 * A brainstem syndrome's card: the lesion's side, the table of signs, what the sources say, and how the shape is drawn.
 * Pointing at a row (the mouse on it, or the keyboard on its button) lights the row's structures in the 3D view; a press,
 * a tap or Enter keeps them lit until it is done again.
 */
export interface SyndromeCardHost {
  side: 'L' | 'R';
  row: string | null;
  setSide(side: 'L' | 'R'): void;
  /** the row pointed at (null: left again) */
  point(row: string | null): void;
  /** a row pressed: kept lit, or released */
  pin(row: string): void;
  select(id: string): void;
}

const SIDE = { L: 'left', R: 'right' } as const;
const other = (s: 'L' | 'R') => (s === 'L' ? 'R' : 'L');
const nameOf = (id: string) => BS.get(id)?.name ?? id;
const refs = (ids: string[]) => refLinksFrom(BS_REF, ids);

/** A row's side in words, with which side that is for the lesion shown. */
export function sideWords(row: Pick<SignRow, 'side'>, lesion: 'L' | 'R'): string {
  if (row.side === 'same') return `same (${SIDE[lesion]})`;
  if (row.side === 'opposite') return `opposite (${SIDE[other(lesion)]})`;
  return row.side === 'both' ? 'both sides' : '–';
}

/** What a lesion takes of a structure, in words, for a lesion on the left and on the right. */
export function takeWords(t: LesionTake): string {
  const pct = (v: number) => (v > 0.995 && v < 1 ? 'over 99 %' : `${Math.round(v * 100)} %`);
  // (less than a hundredth apart is the measuring's own noise: a shape and its mirror image on mirrored structures)
  const { L: l, R: r } = t.share;
  const share = Math.abs(l - r) < 0.01 ? pct((l + r) / 2) : `${pct(l)} (left) and ${pct(r)} (right)`;
  if (t.unit === 'lines') return `${share} of its drawn lines`;
  if (t.unit === 'volume') return `${share} of its volume`;
  const { L, R } = t.strands ?? { L: [0, 0], R: [0, 0] };
  const cut = t.status === 'taken' ? (L[1] === 1 && R[1] === 1 ? 'cut across' : `all ${L[1]} main strands cut across`) : 'not cut across';
  return `${cut}; ${share} of its course inside the brainstem`;
}

export function syndromeCard(sy: BsSyndrome, host: SyndromeCardHost): HTMLElement {
  const pick = (id: string) => h('button', { type: 'button', class: 'linklike', 'data-id': id, onclick: () => host.select(id) }, nameOf(id));
  const list = (ids: string[]) => ids.flatMap((id, i) => [i ? ', ' : '', pick(id)]);
  const claims = (cs: { text: string; refIds: string[] }[]) => h('dd', {}, h('p', {}, ...claimText(BS_REF, cs)));
  const side = sy.midline
    ? h('p', { class: 'syn-side syn-midline' }, 'One lesion across the midline')
    : h('div', { class: 'syn-side' },
      h('span', { class: 'chips-label', id: 'syn-side-label' }, 'Side of the lesion'),
      h('div', { class: 'tgroup seg', role: 'group', 'aria-labelledby': 'syn-side-label' },
        ...(['L', 'R'] as const).map((v) => h('button', { type: 'button', class: 'tbtn', 'data-lesion-side': v, 'aria-pressed': String(host.side === v), onclick: () => host.setSide(v) }, v === 'L' ? 'Left' : 'Right'))),
      h('span', { class: 'print-only' }, `Lesion on the ${SIDE[host.side]}`));
  let finger = false;
  const row = (r: SignRow) => h('tr', {
    class: 'syn-tr', 'data-row': r.id,
    // (a finger does not point: its tap keeps the row lit instead)
    onpointerenter: (e: Event) => { if ((e as PointerEvent).pointerType === 'mouse') host.point(r.id); },
    onpointerleave: (e: Event) => { if ((e as PointerEvent).pointerType === 'mouse') host.point(null); },
    onpointerdown: (e: Event) => { finger = (e as PointerEvent).pointerType !== 'mouse'; },
    onclick: (e: Event) => {
      if ((e.target as Element).closest('a')) return;
      // (after a tap the button keeps the focus, which must not keep a released row lit; Enter and Space send no pointerdown)
      if (finger) host.point(null);
      finger = false;
      host.pin(r.id);
    },
  },
  h('th', { scope: 'row' },
    h('button', {
      type: 'button', class: 'syn-row', 'aria-pressed': String(host.row === r.id),
      onfocus: (e: Event) => { if ((e.target as Element).matches(':focus-visible')) host.point(r.id); },
      onblur: () => host.point(null),
    }, r.state === 'lost' ? null : [h('span', { class: 'syn-state' }, r.state === 'kept' ? 'Kept' : 'Varies'), ' '], r.sign),
    r.often ? h('span', { class: 'syn-often' }, r.often) : null),
  h('td', { class: 'syn-where' }, r.side === 'none' ? [h('span', { 'aria-hidden': 'true' }, '–'), h('span', { class: 'vh' }, 'no side')] : sideWords(r, host.side)),
  h('td', { class: 'syn-what' }, r.label, h('span', { class: 'syn-refs' }, refs(r.refIds))));
  const les = LESIONS.get(sy.id)!;
  const cut = Object.entries(les.structures).filter(([, t]) => t.status !== 'spared')
    .sort(([, a], [, b]) => (a.status === b.status ? b.share.L + b.share.R - a.share.L - a.share.R : a.status === 'taken' ? -1 : 1));
  return h('article', { class: 'card syn-card bs-syn-card', 'data-syndrome': sy.id },
    h('p', { class: 'eyebrow' }, `Syndrome · ${sy.level}`),
    h('h2', {}, sy.name),
    h('p', { class: 'syn-line' }, ...claimText(BS_REF, [sy.line])),
    side,
    h('p', { class: 'aside schematic-note' }, LESION_NOTE),
    h('table', { class: 'syn-table' },
      h('caption', { class: 'vh' }, `${sy.name}: the signs, the side of the body compared with the lesion, and the structure each rests on`),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Sign'), h('th', { scope: 'col', class: 'syn-where' }, 'Side'), h('th', { scope: 'col' }, 'Structure'))),
      h('tbody', {}, h('tr', { class: 'syn-hint' }, h('td', { colspan: 3 }, `${pointAt()} a row to see its structure.`)), ...sy.rows.map(row))),
    h('dl', {},
      h('dt', {}, 'What it is'), claims(sy.what),
      h('dt', {}, 'How often'), claims(sy.often),
      h('dt', {}, 'Usual cause'), claims(sy.cause),
      h('dt', {}, 'Spared in this drawing'), h('dd', {}, h('ul', { class: 'evidence syn-spares' },
        ...sy.spares.map((x) => h('li', {}, ...claimText(BS_REF, [x.claim]), h('span', { class: 'syn-show' }, 'Show: ', ...list(x.ids)))))),
      h('dt', {}, 'Which definition'), claims(sy.note),
      ...tech('drawn-here', 'How it is drawn', h('dd', {},
        h('p', {}, textWithRefs(BS_REF, sy.drawing.text, sy.drawing.refIds)),
        sy.also ? h('p', {}, ...(sy.also.refIds.length ? claimText(BS_REF, [sy.also]) : [sy.also.text])) : null,
        h('p', { class: 'syn-cut-head' }, 'Cut by this shape (measured)'),
        h('ul', { class: 'plain syn-cut' }, ...cut.map(([id, t]) => h('li', { 'data-id': id }, pick(id), `: ${t.status === 'part' ? 'in part, ' : ''}${takeWords(t)}`))),
        h('p', { class: 'aside' }, `${sy.midline ? 'Left and right are the structure’s two sides.' : 'Left and right: the lesion on that side.'} The drawn lines are samples of a tract, so a share of them is not a share of its nerve fibres. In part: less than half on at least one side. What is cut by 5 % or less on both sides counts as spared and is not listed.`)))));
}

/** Mark the pinned row, in the card as it stands (the keyboard keeps its place). */
export function markPinned(card: HTMLElement | null, row: string | null): void {
  card?.querySelectorAll<HTMLElement>('tr[data-row]').forEach((tr) => {
    const on = tr.dataset.row === row;
    tr.classList.toggle('is-pinned', on);
    tr.querySelector('.syn-row')?.setAttribute('aria-pressed', String(on));
  });
}
