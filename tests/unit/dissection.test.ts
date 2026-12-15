import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { SECTIONS, sectionGroups, type Section } from '../../src/brand';
import { citedRefIds } from '../../src/ui/dissection-pages';
import { DISSECTION_APPROACHES, stepTexts } from '../../src/dissection';
import { DISSECTION_REF, DISSECTION_REFS } from '../../src/dissection/references';
import { decodeDissection, DISSECTION_PRESETS, encodeDissection } from '../../src/dissection/state';
import { RETROSIGMOID } from '../../src/dissection/steps/retrosigmoid';
import type { Sentence, Step } from '../../src/dissection/types';

/**
 * The skull base dissection's step data (milestone 1: the retrosigmoid approach): its shape, its ties to the model and
 * to the references, and the owner's wording rules (.claude/dissection-module/PROMPT.md).
 */

const read = (f: string) => JSON.parse(readFileSync(new URL(`../../src/data/generated/${f}`, import.meta.url), 'utf8')) as unknown;
const STRUCTURES = new Set((read('sbv3-manifest.json') as { structures: { id: string }[] }).structures.map((s) => s.id));
const LANDMARKS = new Set((read('sbv3-landmarks.json') as { id: string }[]).map((l) => l.id));

/** The papers read in full (refs/REPORT.txt, "OPEN, full text saved") that the site has ids for, as the module may cite
 * them. The six read only as abstracts (Ota 2015, Salgado-Lopez 2022, Graffeo 2021, Basma 2022, Sato 2018, Graffeo 2023)
 * are never cited. Of the other open ones, Ota 2016 and Mishra 2017 have no id yet, and Nguyen HD 2026 has one only in
 * the temporal bone's list, whose 'nguyen2026' is another paper than the approaches' (this module's map): each needs an
 * id of this module's own before a step cites it, and is added here then. */
const OPEN_PAPERS = new Set(['tayebimeybodi2023', 'sevgi2026', 'floresjusta2021', 'rodriguezrubio2021', 'luzzi2022', 'payman2022', 'signoretti2025']);

const sentences = (s: Step): Sentence[] => [...s.do, ...s.limits, ...s.ifMissing, ...(s.endpoint ?? []), ...(s.specimenNote ? [s.specimenNote] : [])];
const ALL = DISSECTION_APPROACHES.flatMap((a) => a.steps);

describe('skull base dissection: the steps as data', () => {
  it('the retrosigmoid approach has six steps, numbered in order, with unique ids', () => {
    expect(RETROSIGMOID.steps.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(ALL.map((s) => s.id)).size).toBe(ALL.length);
    for (const s of RETROSIGMOID.steps) {
      expect(s.id).toBe(`retrosigmoid-${s.n}`);
      expect([s.approach, s.station]).toEqual(['retrosigmoid', 'prone']);
      expect(s.do.length, s.id).toBeGreaterThanOrEqual(1);
      expect(s.title.trim(), s.id).not.toBe('');
    }
  });

  it('every landmark of a step is a structure or landmark of the model, quoted exactly; what the model lacks is under "Not shown"', () => {
    for (const s of ALL) {
      expect(s.find.length, s.id).toBeGreaterThan(0);
      for (const f of s.find) {
        expect(f.ids.length, `${s.id}: ${f.label}`).toBeGreaterThan(0);
        for (const id of f.ids) expect(STRUCTURES.has(id) || LANDMARKS.has(id), `${s.id}: ${f.label}: ${id}`).toBe(true);
      }
      // a landmark point is named for both sides (a step is done on either side)
      for (const f of s.find) {
        const pts = f.ids.filter((id) => LANDMARKS.has(id));
        for (const id of pts.filter((x) => x.endsWith('_r'))) expect(pts, `${s.id}: ${id}`).toContain(id.replace(/_r$/, '_l'));
      }
      expect(Array.isArray(s.notShown), s.id).toBe(true);
      for (const t of s.notShown) expect(t.trim(), s.id).not.toBe('');
      // the structures at risk are among the step's own, so they are drawn
      for (const id of s.atRisk) expect(s.find.some((f) => f.ids.includes(id)), `${s.id}: at risk ${id}`).toBe(true);
    }
  });

  it('every sentence says whether it rests on papers or is the lab’s rule; a sourced one names its papers, a lab rule none', () => {
    for (const s of ALL) for (const x of sentences(s)) {
      expect(['sourced', 'lab'], `${s.id}: ${x.text}`).toContain(x.kind);
      if (x.kind === 'sourced') expect(x.refIds.length, `${s.id}: ${x.text}`).toBeGreaterThan(0);
      else expect(x.refIds, `${s.id}: ${x.text}`).toEqual([]);
      for (const f of x.fig ?? []) expect(x.refIds, `${s.id}: ${f.label}`).toContain(f.ref);
    }
    for (const s of ALL) for (const o of s.options) {
      expect(o.refIds.length, `${s.id}: option`).toBeGreaterThan(0);
      for (const f of o.fig ?? []) expect(o.refIds).toContain(f.ref);
    }
  });

  it('references exist and are used, and only the ten papers read in full are cited', () => {
    const cited = new Set(ALL.flatMap((s) => [...sentences(s), ...s.options].flatMap((x) => x.refIds)));
    for (const id of cited) {
      expect(DISSECTION_REF.has(id), id).toBe(true);
      expect(OPEN_PAPERS.has(id), id).toBe(true);
    }
    // the module's own list holds only what its steps cite
    for (const r of DISSECTION_REFS) expect(cited.has(r.id), r.id).toBe(true);
    // (the two papers called nguyen2026 on the site: this module's map is the approaches' one, Nguyen MQ 2026, never the
    // temporal bone's Nguyen HD 2026; a step that wants the latter needs its own id)
    expect(DISSECTION_REF.get('nguyen2026')?.pmcid).toBe('PMC13286435');
  });

  it('the endpoint is on the last step of an approach only', () => {
    for (const a of DISSECTION_APPROACHES) a.steps.forEach((s, i) => {
      if (i < a.steps.length - 1) expect(s.endpoint, s.id).toBeUndefined();
    });
  });

  it('the abbreviations the owner spells out are spelled out (OS, OC, V3; internal acoustic meatus)', () => {
    for (const s of ALL) for (const t of stepTexts(s)) {
      expect(t, s.id).not.toMatch(/\b(OS|OC|V3|IAM|IAC)\b/);
      expect(t, s.id).not.toMatch(/internal auditory|acoustic canal/i);
    }
  });

  it('each approach frames structures of the model', () => {
    for (const a of DISSECTION_APPROACHES) for (const id of a.frame) expect(STRUCTURES.has(id), `${a.id}: ${id}`).toBe(true);
  });

  it('each step opens with a camera a link can hold', () => {
    for (const s of ALL) expect(DISSECTION_PRESETS as readonly string[], s.id).toContain(s.camera);
  });
});

describe('skull base dissection: the link', () => {
  it('holds the approach, the step and the side, and reads them back', () => {
    for (const st of [1, 6]) for (const h of ['R', 'L'] as const) {
      const s = decodeDissection(`#/atlas?a=retrosigmoid&st=${st}&h=${h}`);
      expect([s.approach, s.step, s.hemi]).toEqual(['retrosigmoid', st, h]);
      const back = decodeDissection(encodeDissection(s));
      expect([back.approach, back.step, back.hemi]).toEqual(['retrosigmoid', st, h]);
      expect(encodeDissection(s)).toMatch(new RegExp(`[?&]a=retrosigmoid&st=${st}&h=${h}\\b`));
    }
  });
  it('a step it does not have is the overview; a side that is not one is the right; the specimen display is sp=1', () => {
    expect(decodeDissection('#/atlas?a=retrosigmoid&st=7').step).toBe(0);
    expect(decodeDissection('#/atlas?a=retrosigmoid&st=x').step).toBe(0);
    expect(decodeDissection('#/atlas?a=nowhere&st=2').approach).toBe('retrosigmoid');
    expect(decodeDissection('#/atlas?a=retrosigmoid&h=B').hemi).toBe('R');
    expect(decodeDissection('#/atlas?a=retrosigmoid&st=3&sp=1').specimen).toBe(true);
    expect(decodeDissection('#/atlas?a=retrosigmoid&st=3').specimen).toBe(false);
  });
});

/** the dissection page's modules as its page loads them (the skull base model v3, as tours.test.ts loads it) */
async function v3Modules() {
  vi.resetModules();
  const g = globalThis as unknown as { document?: unknown };
  const had = 'document' in g;
  g.document = { querySelector: (q: string) => (q.includes('sb-model') ? { content: 'v3' } : null) };
  try {
    return { scene: await import('../../src/dissection/scene'), state: await import('../../src/dissection/state'), index: await import('../../src/skullbase') };
  } finally {
    if (!had) delete g.document;
  }
}

describe('skull base dissection: the 3D view a step plans', async () => {
  const { scene, state, index } = await v3Modules();
  const plan = (hash: string) => {
    const s = state.decodeDissection(hash);
    s.cutAbove = s.specimen ? scene.SPECIMEN_CUT_MM : null;
    return scene.dissectionPlan(s);
  };
  const REMOVED = 'sb_appr_retrosigmoid__removed';

  it('before the craniotomy the skull is whole; from step 4 the shipped piece is drawn removed, on the right only', () => {
    const p1 = plan('#/atlas?a=retrosigmoid&st=1&h=R');
    expect(p1.looks.get(REMOVED)).toBe('hidden');
    expect(p1.looks.get('sb_appr_retrosigmoid__occipital_bone')).toBe('hidden');
    expect(p1.looks.get('sb_occipital_bone')).toBe('primary');
    const p4 = plan('#/atlas?a=retrosigmoid&st=4&h=R');
    expect(p4.looks.get(REMOVED)).toBe('ghost');
    expect(p4.looks.get('sb_appr_retrosigmoid__occipital_bone')).toBe('primary');
    expect(p4.looks.get('sb_occipital_bone')).toBe('hidden');
    // the left: no craniotomy is cut there, the skull is whole
    const l4 = plan('#/atlas?a=retrosigmoid&st=4&h=L');
    expect(l4.looks.get(REMOVED)).toBe('hidden');
    expect(l4.looks.get('sb_occipital_bone')).toBe('primary');
  });

  it('the step’s landmarks are drawn in full and the rest of the view dimmed but present; points on the side shown', () => {
    const p = plan('#/atlas?a=retrosigmoid&st=6&h=R');
    for (const id of ['tb_trigeminal_nerve_v', 'tb_vagus_nerve_x', 'tb_hypoglossal_nerve_xii', 'sb_vertebral_artery']) expect(p.looks.get(id), id).toBe('primary');
    expect(p.looks.get('tb_transverse_sinus')).toBe('context');
    expect(p.markers.map((m) => m.targetId).sort()).toEqual(['lm_hypoglossal_canal_r', 'lm_jugular_foramen_r']);
    expect(plan('#/atlas?a=retrosigmoid&st=6&h=L').markers.map((m) => m.targetId).sort()).toEqual(['lm_hypoglossal_canal_l', 'lm_jugular_foramen_l']);
    for (const id of p.focusIds) expect(index.SB.has(id) || index.LM.has(id), id).toBe(true);
  });

  it('the structures at risk are in the warning style; steps without any have none', () => {
    expect(plan('#/atlas?a=retrosigmoid&st=4&h=R').warn?.sort()).toEqual(['tb_sigmoid_sinus', 'tb_transverse_sinus']);
    expect(plan('#/atlas?a=retrosigmoid&st=4&h=L').warn?.sort()).toEqual(['tb_sigmoid_sinus', 'tb_transverse_sinus']);
    expect(plan('#/atlas?a=retrosigmoid&st=5&h=R').warn).toEqual([]);
  });

  it('the specimen display hides the brain, brainstem and cerebellum and opens the vault at the set height', () => {
    const s = plan('#/atlas?a=retrosigmoid&st=5&h=R&sp=1');
    for (const st of index.SB_MANIFEST.structures) {
      if (['brain', 'hindbrain', 'ventricle'].includes(index.kindOf(st))) expect(s.looks.get(st.id) ?? 'hidden', st.id).toBe('hidden');
    }
    expect(plan('#/atlas?a=retrosigmoid&st=5&h=R').looks.get('pf_cerebellar_hemisphere')).not.toBe('hidden');
    expect(scene.SPECIMEN_CUT_MM).toBeGreaterThan(0);
  });

  it('every step and the overview plan on both sides without a structure the model lacks, and "from inside" has its place', () => {
    for (const st of [0, 1, 2, 3, 4, 5, 6]) for (const h of ['R', 'L']) {
      const p = plan(`#/atlas?a=retrosigmoid&st=${st}&h=${h}`);
      for (const id of p.looks.keys()) expect(index.SB.has(id), id).toBe(true);
      for (const m of p.markers) expect(index.LM.has(m.targetId), m.targetId).toBe(true);
      expect(p.aim, `${st}${h}`).toBeTruthy();
    }
  });
});

describe('the Beta set of modules', () => {
  it('the Sources page lists every reference the steps cite, each once, and only those', () => {
    const ids = citedRefIds();
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('rodriguezrubio2021');
    for (const id of ids) expect(DISSECTION_REF.has(id), id).toBe(true);
    const used = new Set(DISSECTION_APPROACHES.flatMap((a) => a.steps).flatMap((s) => [...s.do, ...s.limits, ...s.ifMissing, ...(s.endpoint ?? []), ...(s.specimenNote ? [s.specimenNote] : []), ...s.options]).flatMap((x) => x.refIds));
    expect([...used].sort()).toEqual([...ids].sort());
  });
  const beta = SECTIONS.filter((s) => s.beta);
  it('holds the dissection module, last in the list, with its page', () => {
    expect(beta.map((s) => s.id)).toEqual(['dissection']);
    expect(SECTIONS.at(-1)!.id).toBe('dissection');
    expect(beta[0].path).toBe('dissection/');
    expect(beta[0].name).toBe('Skull base dissection');
    expect(beta[0].alt).toBeUndefined();
  });
  it('a beta section is never listed in the main group (or among the alternative versions)', () => {
    const g = sectionGroups();
    expect(g.main.some((s) => s.beta)).toBe(false);
    expect(g.alt.some((s) => s.beta)).toBe(false);
    expect(g.beta.map((s) => s.id)).toEqual(['dissection']);
    // each section is in one group only, and the main group keeps its ten-card order less the earlier versions
    expect(g.main.length + g.alt.length + g.beta.length).toBe(SECTIONS.length);
    expect(g.main.map((s) => s.id)).toEqual(['cortex', 'tracts', 'skullbase', 'brainstem', 'ventricles', 'vascular', 'dbs', 'spine']);
    expect(g.alt.map((s) => s.id)).toEqual(['skullbase-v1', 'skullbase-ct']);
    // also for a list made up here: a beta section that is also marked alt stays out of both of the others
    const odd: Section[] = [{ ...SECTIONS[0] }, { ...SECTIONS[0], id: 'dbs', beta: true, alt: true }];
    const og = sectionGroups(odd);
    expect(og.main.map((s) => s.id)).toEqual(['cortex']);
    expect(og.alt).toEqual([]);
    expect(og.beta.map((s) => s.id)).toEqual(['dbs']);
  });
  it('its credits and sources pages have what its link names: the pages exist in the link', () => {
    expect(decodeDissection('#/credits').page).toBe('credits');
    expect(decodeDissection('#/sources').page).toBe('sources');
    expect(encodeDissection({ ...decodeDissection('#/credits') })).toBe('#/credits');
    expect(encodeDissection(decodeDissection('#/sources'))).toBe('#/sources');
  });
});
