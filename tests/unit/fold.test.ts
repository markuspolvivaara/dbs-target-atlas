import { beforeEach, describe, expect, it } from 'vitest';

// The folded technical parts of a card (src/ui/fold.ts). The unit tests run without a browser, so the few pieces of the
// DOM the helper and h() use are stood in for here; the browser tests (tests/e2e/fold.spec.ts) cover the real thing.
class FakeNode { parent: FakeEl | null = null; }
class FakeText extends FakeNode { constructor(readonly text: string) { super(); } }
class FakeEl extends FakeNode {
  readonly attrs = new Map<string, string>();
  readonly children: FakeNode[] = [];
  readonly listeners = new Map<string, (() => void)[]>();
  constructor(readonly tag: string) { super(); all.push(this); }
  get id(): string { return this.attrs.get('id') ?? ''; }
  set id(v: string) { this.attrs.set('id', v); }
  get classList() { return { add: (c: string) => { this.attrs.set('class', [this.attrs.get('class'), c].filter(Boolean).join(' ')); } }; }
  get parentElement(): FakeEl | null { return this.parent; }
  get textContent(): string { return this.children.map((c) => (c instanceof FakeText ? c.text : (c as FakeEl).textContent)).join(''); }
  setAttribute(k: string, v: string): void { this.attrs.set(k, v); }
  getAttribute(k: string): string | null { return this.attrs.get(k) ?? null; }
  hasAttribute(k: string): boolean { return this.attrs.has(k); }
  removeAttribute(k: string): void { this.attrs.delete(k); }
  append(...nodes: FakeNode[]): void { for (const n of nodes) { n.parent = this; this.children.push(n); } }
  addEventListener(type: string, fn: () => void): void { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]); }
  dispatch(type: string): void { for (const fn of this.listeners.get(type) ?? []) fn(); }
  /** (only `[attribute]`, which is all the helper asks) */
  closest(sel: string): FakeEl | null {
    const attr = /^\[([\w-]+)\]$/.exec(sel)![1];
    return this.attrs.has(attr) ? this : this.parent?.closest(sel) ?? null;
  }
}
let all: FakeEl[] = [];
const fakeDocument = {
  createElement: (tag: string) => new FakeEl(tag),
  createTextNode: (text: string) => new FakeText(text),
  /** (only `[attribute="value"]`) */
  querySelectorAll: (sel: string) => { const [, k, v] = /^\[([\w-]+)="([\w-]+)"\]$/.exec(sel)!; return all.filter((e) => e.attrs.get(k) === v); },
};

/** A localStorage that works, with what it holds open to the test. */
function storage(held: Record<string, string> = {}) {
  return { held, getItem: (k: string) => held[k] ?? null, setItem: (k: string, v: string) => { held[k] = v; } };
}
const throwing = {
  getItem: () => { throw new Error('storage is blocked'); },
  setItem: () => { throw new Error('storage is blocked'); },
};

const g = globalThis as unknown as Record<string, unknown>;
g.Node = FakeNode;
g.document = fakeDocument;

const { FOLD_KEY, FOLD_KINDS, foldOpen, resetFolds, setFold, tech, unfoldAround } = await import('../../src/ui/fold');
const { h } = await import('../../src/ui/h');

/** A part as a card builds it; its heading's button, and whether its body is shown. */
function part(kind: Parameters<typeof tech>[0], title: string) {
  const [dt, dd] = tech(kind, title, h('dd', {}, 'The body.')) as unknown as [FakeEl, FakeEl];
  const btn = dt.children[0] as FakeEl;
  return { dt, dd, btn, open: () => btn.getAttribute('aria-expanded') === 'true', shown: () => !dd.hasAttribute('hidden') };
}

beforeEach(() => { all = []; g.localStorage = storage(); resetFolds(); });

describe('a card’s folded technical parts', () => {
  it('a part is a heading with a button that names and controls its body, in a valid list: a dt and a dd', () => {
    const p = part('geometry', 'Geometry');
    expect([p.dt.tag, p.dd.tag, p.btn.tag]).toEqual(['dt', 'dd', 'button']);
    expect(p.btn.getAttribute('type')).toBe('button');
    expect(p.btn.textContent).toBe('Geometry');
    expect(p.dd.textContent).toBe('The body.');
    expect(p.dd.id).toMatch(/^fold-\d+$/);
    expect(p.btn.getAttribute('aria-controls')).toBe(p.dd.id);
    // two parts never share an id
    expect(part('geometry', 'Geometry').dd.id).not.toBe(p.dd.id);
  });

  it('starts closed for a new visitor', () => {
    const p = part('geometry', 'Geometry');
    expect(p.open()).toBe(false);
    expect(p.shown()).toBe(false);
    for (const kind of Object.keys(FOLD_KINDS)) expect(foldOpen(kind as keyof typeof FOLD_KINDS)).toBe(false);
  });

  it('opens and closes at a press of its heading', () => {
    const p = part('geometry', 'Geometry');
    p.btn.dispatch('click');
    expect([p.open(), p.shown()]).toEqual([true, true]);
    p.btn.dispatch('click');
    expect([p.open(), p.shown()]).toEqual([false, false]);
  });

  it('is remembered by kind: the same kind on another card is open, another kind is not; one key holds the list', () => {
    const a = part('foramen-measured', 'Foramen L4-L5 (measured)');
    const sameNow = part('foramen-measured', 'Foramen L5-S1 (measured)');
    const other = part('not-shown', 'Not shown');
    a.btn.dispatch('click');
    // on a card shown at the same time, at once; on a card drawn later; and not the other kind
    expect(sameNow.open()).toBe(true);
    expect(part('foramen-measured', 'Its foramen (L3-L4, measured)').shown()).toBe(true);
    expect(other.open()).toBe(false);
    expect(JSON.parse((g.localStorage as ReturnType<typeof storage>).held[FOLD_KEY])).toEqual(['foramen-measured']);
    // closed again: forgotten
    sameNow.btn.dispatch('click');
    expect(a.shown()).toBe(false);
    expect(JSON.parse((g.localStorage as ReturnType<typeof storage>).held[FOLD_KEY])).toEqual([]);
  });

  it('is read back on the next page, and what another tab remembered meanwhile is kept', () => {
    const store = storage({ [FOLD_KEY]: '["geometry"]' });
    g.localStorage = store;
    resetFolds();
    expect(part('geometry', 'Geometry').open()).toBe(true);
    expect(part('source', 'Source').open()).toBe(false);
    store.held[FOLD_KEY] = '["geometry","not-shown"]';   // (another tab)
    part('source', 'Source').btn.dispatch('click');
    expect(JSON.parse(store.held[FOLD_KEY]).sort()).toEqual(['geometry', 'not-shown', 'source']);
  });

  it('takes nothing from a stored value that is no list of its kinds', () => {
    for (const bad of ['not json', '{"geometry":true}', '["no-such-kind", 3, null]', 'null']) {
      g.localStorage = storage({ [FOLD_KEY]: bad });
      resetFolds();
      expect(part('geometry', 'Geometry').open()).toBe(false);
    }
  });

  it('works where localStorage throws or is missing: the choice lasts for the page', () => {
    for (const broken of [throwing, undefined]) {
      g.localStorage = broken;
      resetFolds();
      const p = part('geometry', 'Geometry');
      expect(p.open()).toBe(false);
      expect(() => p.btn.dispatch('click')).not.toThrow();
      expect(p.shown()).toBe(true);
      expect(part('geometry', 'Geometry').open()).toBe(true);
      p.btn.dispatch('click');
      expect(part('geometry', 'Geometry').open()).toBe(false);
    }
  });

  it('opened by the browser’s search or by a jump into it: open for this visit, not remembered; a press closes it', () => {
    const store = g.localStorage as ReturnType<typeof storage>;
    const p = part('how-drawn', 'How the needle is drawn');
    p.dd.dispatch('beforematch');
    expect([p.open(), p.shown()]).toEqual([true, true]);
    expect(part('how-drawn', 'How it is drawn here').open()).toBe(true);
    expect(store.held[FOLD_KEY]).toBeUndefined();
    p.btn.dispatch('click');
    expect(p.shown()).toBe(false);
    // a jump to something inside a closed part opens it; outside any part, nothing happens
    const q = part('measured', 'Measured on this model');
    const inside = h('button', {}, 'A control');
    q.dd.append(inside as unknown as FakeNode);
    unfoldAround(h('p', {}, 'Elsewhere'));
    expect(q.shown()).toBe(false);
    unfoldAround(inside);
    expect([q.open(), q.shown()]).toEqual([true, true]);
    expect(JSON.parse(store.held[FOLD_KEY] ?? '[]')).toEqual([]);
    setFold('measured', false);
    expect(q.shown()).toBe(false);
  });
});
