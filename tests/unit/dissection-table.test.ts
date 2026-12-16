import { describe, expect, it, vi } from 'vitest';
import palette from '../../src/data/palette.json';
import { decodeDissection, encodeDissection } from '../../src/dissection/state';
import { swipeStep, SWIPE_MIN_PX } from '../../src/dissection/swipe';
import { ScreenAwake, type AwakeEnv, type AwakeState } from '../../src/dissection/wakelock';
import { historyView } from '../../src/ui/section';

/**
 * The skull base dissection, milestone 2: the "at the table" display in the link, a swipe told from a scroll, the
 * screen's wake lock, a history entry per step, side and display (and none more for the other sections), and the
 * "to be removed" outline of the next stage of bone.
 */

describe('skull base dissection: the table display in the link', () => {
  it('t=1 opens the table display and is written back; without it the read-through', () => {
    const s = decodeDissection('#/atlas?a=retrosigmoid&st=3&h=L&t=1');
    expect(s.table).toBe(true);
    expect(s.step).toBe(3);
    expect(s.hemi).toBe('L');
    expect(encodeDissection(s)).toMatch(/[?&]t=1(&|$)/);
    const r = decodeDissection('#/atlas?a=retrosigmoid&st=3&h=L');
    expect(r.table).toBe(false);
    expect(encodeDissection(r)).not.toMatch(/[?&]t=/);
    expect(decodeDissection('#/atlas?a=retrosigmoid&t=yes').table).toBe(false);
  });
});

describe('skull base dissection: a swipe on the text', () => {
  it('left is the next step, right the previous; short, slow or mostly vertical strokes are not swipes', () => {
    expect(swipeStep(-120, 10, 200)).toBe(1);
    expect(swipeStep(120, -10, 200)).toBe(-1);
    expect(swipeStep(-(SWIPE_MIN_PX - 1), 0, 200)).toBe(0);
    expect(swipeStep(-200, 0, 2000)).toBe(0);
    // (a scroll of the text with some sideways drift)
    expect(swipeStep(-90, 80, 200)).toBe(0);
    expect(swipeStep(0, 0, 10)).toBe(0);
  });
});

/** A browser for the wake lock: with or without the API, granting or refusing, and its page shown or hidden. */
function env(api: 'none' | 'grant' | 'refuse') {
  const listeners: (() => void)[] = [];
  const sentinels: { released: boolean; release(): Promise<void>; addEventListener(t: 'release', fn: () => void): void; fire(): void }[] = [];
  let requests = 0;
  const e = {
    navigator: api === 'none' ? {} : {
      wakeLock: {
        request: () => {
          requests++;
          if (api === 'refuse') return Promise.reject(new Error('NotAllowedError'));
          const fns: (() => void)[] = [];
          const s = {
            released: false,
            release: () => { s.released = true; fns.forEach((f) => f()); return Promise.resolve(); },
            addEventListener: (_t: 'release', fn: () => void) => { fns.push(fn); },
            fire: () => { s.released = true; fns.forEach((f) => f()); },
          };
          sentinels.push(s);
          return Promise.resolve(s);
        },
      },
    },
    document: { visibilityState: 'visible', addEventListener: (_t: 'visibilitychange', fn: () => void) => { listeners.push(fn); } },
  };
  return { env: e as unknown as AwakeEnv, sentinels, requests: () => requests, show: (v: string) => { e.document.visibilityState = v; listeners.forEach((f) => f()); } };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('skull base dissection: the screen kept on at the table', () => {
  it('asks for the lock on entering, holds it, and lets it go on leaving', async () => {
    const b = env('grant');
    const seen: AwakeState[] = [];
    const w = new ScreenAwake((s) => seen.push(s), b.env);
    w.set(true);
    await flush();
    expect(w.state).toBe('on');
    expect(b.requests()).toBe(1);
    w.set(false);
    expect(w.state).toBe('off');
    expect(b.sentinels[0].released).toBe(true);
    expect(seen).toEqual(['pending', 'on', 'off']);
  });

  it('asks again when the page becomes visible after the browser let the lock go; not while it is off', async () => {
    const b = env('grant');
    const w = new ScreenAwake(() => {}, b.env);
    w.set(true);
    await flush();
    // (the tab hidden: the browser releases the lock)
    b.show('hidden');
    b.sentinels[0].fire();
    expect(w.state).toBe('pending');
    b.show('visible');
    await flush();
    expect(b.requests()).toBe(2);
    expect(w.state).toBe('on');
    w.set(false);
    b.show('hidden');
    b.show('visible');
    await flush();
    expect(b.requests()).toBe(2);
  });

  it('says so where the API is missing or the browser refuses', async () => {
    const none = new ScreenAwake(() => {}, env('none').env);
    none.set(true);
    await flush();
    expect(none.state).toBe('unavailable');
    const no = new ScreenAwake(() => {}, env('refuse').env);
    no.set(true);
    await flush();
    expect(no.state).toBe('refused');
    no.set(false);
    expect(no.state).toBe('off');
  });
});

describe('browser history: what makes an entry', () => {
  const base = { page: 'atlas', grp: 'overview', approach: 'retrosigmoid', step: 2, hemi: 'R', specimen: false, table: false, sel: null, cam: { preset: null } };
  it('without a section’s own fields: the page and the view keys only, as before (every section but the dissection)', () => {
    // the formula the frame had (src/ui/section.ts before milestone 2), for the brainstem's link fields
    const VIEW_KEYS = ['i', 'g', 'v', 'r'];
    const linkFields = { g: 'grp', sel: 'sel' };
    const old = (s: Record<string, unknown>) => [s.page, ...VIEW_KEYS.map((k) => (linkFields as Record<string, string>)[k]).filter(Boolean).map((f) => String(s[f]))].join('\n');
    for (const s of [base, { ...base, grp: 'arteries' }, { ...base, hemi: 'L' }, { ...base, step: 5 }, { ...base, page: 'sources' }]) {
      expect(historyView(s, linkFields)).toBe(old(s));
    }
    // the side, a step-like field or a selection is no entry for them
    expect(historyView({ ...base, hemi: 'L' }, linkFields)).toBe(historyView(base, linkFields));
    expect(historyView({ ...base, sel: 'x' } as never, linkFields)).toBe(historyView(base, linkFields));
  });

  it('the dissection: each step, side and display is an entry; the camera and a selection are not', () => {
    const fields = ['approach', 'step', 'hemi', 'specimen', 'table'];
    const lf = { a: 'approach', sel: 'sel' };
    const v = (s: object) => historyView(s, lf, fields);
    for (const other of [{ ...base, step: 3 }, { ...base, hemi: 'L' }, { ...base, specimen: true }, { ...base, table: true }]) expect(v(other)).not.toBe(v(base));
    expect(v({ ...base, sel: 'tb_sigmoid_sinus', cam: { preset: 'aim' } })).toBe(v(base));
  });
});

describe('skull base dissection: the "to be removed" outline', async () => {
  vi.resetModules();
  const g = globalThis as unknown as { document?: unknown };
  g.document = { querySelector: (q: string) => (q.includes('sb-model') ? { content: 'v3' } : null) };
  const scene = await import('../../src/dissection/scene');
  const state = await import('../../src/dissection/state');
  const { DISSECTION_APPROACH } = await import('../../src/dissection');
  delete g.document;
  const plan = (hash: string) => scene.dissectionPlan(state.decodeDissection(hash));
  const REMOVED = 'sb_appr_retrosigmoid__removed';

  it('steps 1 to 3 outline the opening that step 4 takes, on either side its own; none from step 4 or on the overview', () => {
    for (const n of [1, 2, 3]) {
      const p = plan(`#/atlas?a=retrosigmoid&st=${n}&h=R`);
      expect(p.toRemove, `step ${n}`).toEqual([REMOVED]);
      // (the bone is drawn whole: the piece itself is not drawn, only its outline)
      expect(p.looks.get(REMOVED)).toBe('hidden');
      expect(p.looks.get('sb_occipital_bone')).toBe('primary');
    }
    for (const n of [0, 4, 5, 6]) expect(plan(`#/atlas?a=retrosigmoid&st=${n}&h=R`).toRemove, `step ${n}`).toBeUndefined();
    // (the left: its own opening, milestone 4; the bone drawn whole until step 4)
    for (const n of [1, 2, 3]) {
      const p = plan(`#/atlas?a=retrosigmoid&st=${n}&h=L`);
      expect(p.toRemove, `left ${n}`).toEqual(['dx_retrosigmoid_l__craniotomy']);
      expect(p.looks.get('sb_occipital_bone')).toBe('primary');
      expect(p.looks.get('dx_retrosigmoid_l__craniotomy__removed') ?? 'hidden').toBe('hidden');
    }
    for (const n of [0, 4, 5, 6]) expect(plan(`#/atlas?a=retrosigmoid&st=${n}&h=L`).toRemove, `left ${n}`).toBeUndefined();
    const a = DISSECTION_APPROACH.get('retrosigmoid')!;
    expect(scene.toRemoveOf(a, a.steps[0], 'R')).toEqual([REMOVED]);
    expect(scene.toRemoveOf(a, undefined, 'R')).toEqual([]);
  });

  it('its colour is a palette token of both themes, not the sinuses’ nor the warning colour', () => {
    const P = palette as unknown as Record<'light' | 'dark', Record<string, string>>;
    for (const t of ['light', 'dark'] as const) {
      expect(P[t].sbToRemove, t).toMatch(/^#[0-9A-F]{6}$/);
      for (const other of ['sbVein', 'sbAtRisk', 'sbRemoved', 'sbBone']) expect(P[t].sbToRemove).not.toBe(P[t][other]);
    }
  });
});
