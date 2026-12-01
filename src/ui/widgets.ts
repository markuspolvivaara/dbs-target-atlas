/** Small data-free UI pieces shared by every section. */
import { unfoldAround } from './fold';
import { h } from './h';

export function fmtMm(n: number): string {
  const s = (Math.round(n * 10) / 10).toFixed(1);
  return s.replace('-', '−');
}

export function clear(el: Element): void { while (el.firstChild) el.removeChild(el.firstChild); }

export function chips<T extends string>(
  items: [T, string][], current: T | null | readonly T[], onPick: (v: T) => void, opts: { label: string; cls?: string },
): HTMLElement {
  const on = (v: T) => (Array.isArray(current) ? current.includes(v) : v === current);
  const g = h('div', { class: `chips ${opts.cls ?? ''}`, role: 'group', 'aria-label': opts.label });
  for (const [v, label] of items) {
    g.append(h('button', {
      type: 'button', class: 'chip', 'aria-pressed': on(v) ? 'true' : 'false', 'data-v': v,
      onclick: () => onPick(v),
    }, label));
  }
  return g;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Show/hide toggle icon: an open eye when shown, the eye struck through when hidden. */
export function eyeIcon(shown: boolean): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'eye-icon');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag: string, attrs: Record<string, string>) => {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
  };
  add('path', { d: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z' });
  add('circle', { cx: '12', cy: '12', r: '3' });
  if (!shown) add('line', { x1: '4', y1: '20', x2: '20', y2: '4', class: 'slash' });
  return svg;
}

/** A row of buttons that move the reader to a part of a long panel: the part is scrolled to the top of its pane and
 * takes the focus, so a keyboard or screen-reader user lands there too (the audit's UI-22: the skull base and ventricles
 * panels open with 550 to 880 words and up to 145 tab stops, with no outline). Parts not present are left out. On a
 * phone the panel's sheet is opened first (its handle pressed), or a part near the panel's end stays below the screen.
 * A part that lies in a folded part of a card (fold.ts) has that opened first: a hidden element cannot be scrolled to
 * or take the focus. */
export function jumpRow(targets: [string, HTMLElement | null | undefined][]): HTMLElement | null {
  const there = targets.filter((t): t is [string, HTMLElement] => !!t[1]);
  if (there.length < 2) return null;
  return h('nav', { class: 'jump-row', 'aria-label': 'In this panel' },
    h('span', { class: 'jump-label' }, 'Jump to'),
    ...there.map(([label, el]) => h('button', {
      type: 'button', class: 'linklike jump',
      onclick: () => {
        const panel = el.closest('.panel');
        const handle = panel?.querySelector<HTMLElement>('.sheet-handle');
        if (panel?.getAttribute('data-sheet') === 'peek' && handle && getComputedStyle(handle).display !== 'none') handle.click();
        unfoldAround(el);
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
        el.scrollIntoView({ block: 'start', behavior: 'auto' });
        el.focus({ preventScroll: true });
      },
    }, label)));
}
