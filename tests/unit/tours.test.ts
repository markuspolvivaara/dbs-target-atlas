import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { TOURS } from '../../src/skullbase/tours';
import { APPROACH } from '../../src/skullbase/approaches';
import { SB_GROUP } from '../../src/skullbase/groups';
import { decodeSkull, encodeSkull } from '../../src/skullbase/state';

// the default model's structures (the tours' views are in it)
const V3 = new Set((JSON.parse(readFileSync(new URL('../../src/data/generated/sbv3-manifest.json', import.meta.url), 'utf8')) as { structures: { id: string }[] }).structures.map((s) => s.id));

describe('teaching tours (skull base)', () => {
  it('each step’s text is a sentence already on its approach card, with the same sources: nothing new is said', () => {
    for (const t of TOURS) {
      const ap = APPROACH.get(t.approach)!;
      expect(ap, t.id).toBeTruthy();
      const claims = ap.sections.flatMap((x) => x.claims);
      for (const st of t.steps) {
        const c = claims.find((x) => x.text === st.text);
        expect(c, `${t.id}: "${st.title}"`).toBeTruthy();
        expect(st.refIds, `${t.id}: "${st.title}"`).toEqual(c!.refIds);
      }
    }
  });
  it('each step is one of the approach’s own views, its selection in the model', () => {
    for (const t of TOURS) {
      expect(t.steps.length, t.id).toBeGreaterThanOrEqual(2);
      for (const st of t.steps) {
        const s = decodeSkull(`#/atlas?${st.link}`);
        expect(SB_GROUP.get(s.grp)?.approach, `${t.id}: ${st.link}`).toBe(t.approach);
        if (s.sel) expect(V3.has(s.sel), `${t.id}: ${s.sel}`).toBe(true);
      }
    }
  });
  it('the link holds the tour and its step', () => {
    const t = TOURS[0];
    const s = { ...decodeSkull(`#/atlas?${t.steps[2].link}`), tour: t.id, ts: 3 };
    const back = decodeSkull(encodeSkull(s));
    expect([back.tour, back.ts]).toEqual([t.id, 3]);
    expect(encodeSkull(s)).toMatch(/[?&]tour=pterional&ts=3\b/);
    // a link without a tour has none; a broken step number is the first
    expect(decodeSkull('#/atlas?g=transsylvian').tour).toBeNull();
    expect(decodeSkull('#/atlas?g=transsylvian&tour=pterional&ts=x').ts).toBe(1);
  });
});

/** the section's modules as a page of the default model (v3) loads them: the tours' views are that model's (the tests
 * above read v1's table of views, this file's default model, which has the approach views but not v3's structures) */
async function v3Modules() {
  vi.resetModules();
  const g = globalThis as unknown as { document?: unknown };
  const had = 'document' in g;
  g.document = { querySelector: (q: string) => (q.includes('sb-model') ? { content: 'v3' } : null) };
  try {
    return { index: await import('../../src/skullbase'), groups: await import('../../src/skullbase/groups'), state: await import('../../src/skullbase/state'),
      tours: await import('../../src/skullbase/tours') };
  } finally {
    if (!had) delete g.document;
  }
}

describe('teaching tours on the default model (v3)', () => {
  // the review of 2026-11-30, R1-10: "each step is one of the approach's own views" was checked on v1's table
  it('each step is one of the approach’s own views in v3’s table, its selection a structure v3 has, its sliders that view’s', async () => {
    const { index, groups, state, tours } = await v3Modules();
    expect(index.SB_MODEL).toBe('v3');
    for (const t of tours.TOURS) {
      expect(t.model).toBe('v3');
      for (const st of t.steps) {
        const p = new URLSearchParams(st.link);
        const g = groups.SB_GROUP.get(p.get('g')!)!;
        expect(g, `${t.id}: ${st.link}`).toBeTruthy();
        expect(g.approach, `${t.id}: ${st.link}`).toBe(t.approach);
        const s = state.decodeSkull(`#/atlas?${st.link}`);
        expect(s.grp).toBe(g.id);
        // the selection is in the model and is kept by the view (not another view's own item)
        expect(p.get('sel'), st.link).toBeTruthy();
        expect(index.SB.has(p.get('sel')!), `${t.id}: ${p.get('sel')}`).toBe(true);
        expect(s.sel, st.link).toBe(p.get('sel'));
        // every slider the link sets is one the view has, and is read back
        for (const [name, code] of Object.entries(state.MORPH_PARAMS)) {
          if (!p.has(code)) continue;
          expect(g.morphs ?? [], `${st.link}: ${code}`).toContain(name);
          expect(Math.round((s.morphs[name] ?? 0) * 100), `${st.link}: ${code}`).toBe(Number(p.get(code)));
        }
      }
    }
  });

  // R1-4: `#/atlas?tour=pterional&ts=3` opened the default view (the cranial floor) under "Step 3 of 6"
  it('a link that names a tour’s step and no view opens the step’s own view; a link’s own view is kept, and another view leaves the tour', async () => {
    const { state, tours } = await v3Modules();
    const t = tours.TOUR.get('pterional')!;
    for (let n = 1; n <= t.steps.length; n++) {
      const want = { ...state.decodeSkull(`#/atlas?${t.steps[n - 1].link}`), tour: t.id, ts: n };
      expect(state.stepState(t, n), `step ${n}`).toEqual(want);
      expect(state.decodeSkull(`#/atlas?tour=pterional&ts=${n}`), `bare, step ${n}`).toEqual(want);
      // (the bare link with other settings of its own is still the step's view: they belong to no view the link names)
      expect(state.decodeSkull(`#/atlas?sel=sb_vomer&h=L&tour=pterional&ts=${n}`), `no view, step ${n}`).toEqual(want);
      // a link with another view keeps that view, and the tour goes when the view is settled
      const other = state.decodeSkull(`#/atlas?g=floor&tour=pterional&ts=${n}`);
      expect(other.grp).toBe('floor');
      state.settleTour(other);
      expect([other.tour, other.ts], `another view, step ${n}`).toEqual([null, 1]);
      expect(want.grp).not.toBe(state.defaultSkullState().grp);
    }
    // a step beyond the last is the last; no step is the first
    expect(state.decodeSkull('#/atlas?tour=pterional&ts=99')).toMatchObject({ tour: 'pterional', ts: t.steps.length, grp: 'transsylvian' });
    expect(state.decodeSkull('#/atlas?tour=pterional')).toMatchObject({ tour: 'pterional', ts: 1, grp: 'transsylvian', sel: 'sb_appr_pterional__removed' });
    expect(state.stepState(t, 0)).toBeNull();
    expect(state.stepState(t, t.steps.length + 1)).toBeNull();
    // the page's own link holds the step's view and what the reader changed in it: kept as the link has it
    const own = state.decodeSkull('#/atlas?g=transsylvian&op=40&sel=br_insula&h=R&tour=pterional&ts=5');
    expect(own).toMatchObject({ tour: 'pterional', ts: 5, grp: 'transsylvian', sel: 'br_insula', hemi: 'R' });
    expect(own.morphs.open).toBeCloseTo(0.4, 5);
    // a tour the section does not have changes nothing of the link's view
    expect(state.decodeSkull('#/atlas?g=floor&tour=nonsense&ts=2')).toMatchObject({ grp: 'floor', tour: 'nonsense' });
  });

  it('a tour is kept only in its step’s own view: another view leaves it, as does a tour this model does not have', async () => {
    const { state, tours } = await v3Modules();
    const t = tours.TOUR.get('pterional')!;
    const at = state.stepState(t, 3)!;
    state.settleTour(at);
    expect([at.tour, at.ts]).toEqual(['pterional', 3]);
    // the reader's changes inside the view keep it
    const turned = { ...at, sel: null, hemi: 'L' as const, morphs: {} };
    state.settleTour(turned);
    expect([turned.tour, turned.ts]).toEqual(['pterional', 3]);
    // another view (the chips, a system, a link's): the tour is left, and the link no longer holds it
    const other = { ...at, grp: 'floor' };
    state.settleTour(other);
    expect([other.tour, other.ts]).toEqual([null, 1]);
    expect(state.encodeSkull(other)).not.toContain('tour=');
    // a step number out of range is brought into it; an unknown tour goes
    const far = { ...at, ts: 42 };
    state.settleTour(far);
    expect(far.ts).toBe(t.steps.length);
    const none = { ...at, tour: 'nonsense' };
    state.settleTour(none);
    expect(none.tour).toBeNull();
  });

  // R1-11: a step took the labels, layers, side and hidden structures of its link but kept a measurement
  it('a step is the whole view its link holds: no measurement or structure’s own opacity stays from the view before', async () => {
    const { state, tours } = await v3Modules();
    const t = tours.TOUR.get('pterional')!;
    const before = state.decodeSkull('#/atlas?g=transsylvian&hid=br_insula&lb=a&sop=br_insula:0.40&m=1,2,3,4,5,6&tour=pterional&ts=1');
    expect(before.measured).toBeTruthy();
    expect(before.opacity).toBeTruthy();
    // (as the page's goStep does it: every field of the view before goes, the step's are put)
    const s = { ...before } as unknown as Record<string, unknown>;
    for (const k of Object.keys(s)) delete s[k];
    Object.assign(s, state.stepState(t, 2));
    expect(s).toEqual(state.stepState(t, 2));
    expect('measured' in s || 'opacity' in s).toBe(false);
    expect(s.hidden).toEqual([]);
  });
});

describe('teaching tours on a model without them (v1, this file’s default)', () => {
  it('a tour link keeps its own view and loses the tour', async () => {
    vi.resetModules();
    const state = await import('../../src/skullbase/state');
    const s = state.decodeSkull('#/atlas?g=floor&tour=pterional&ts=3');
    expect(s.grp).toBe('floor');
    state.settleTour(s);
    expect([s.tour, s.ts]).toEqual([null, 1]);
    const bare = state.decodeSkull('#/atlas?tour=pterional&ts=3');
    expect(bare.grp).toBe(state.defaultSkullState().grp);
  });
});

