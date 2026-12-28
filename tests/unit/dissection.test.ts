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
/** the craniocervical model the far lateral approach's steps 1 and 2 are drawn on (milestone 5) */
const CCJ_FILE = read('dissection-ccj.json') as { structures: { id: string; region?: string; schematic?: boolean; dataset: string; source: string }[] };
const CCJ_IDS = new Set(CCJ_FILE.structures.map((s) => s.id));
/** this module's own bone (both sides, in stages) and points (milestone 4) */
interface DxSideFile { copies: string[]; shared?: string; stages: { id: string; bone: string | null; removed: string; measured: Record<string, unknown> }[]; outline: { id: string; bone: string }[]; guide?: string }
const DX_FILE = read('dissection-manifest.json') as { structures: { id: string; file: string; type: string; category?: string; replaces?: string; schematic?: boolean; derivation: string; centroid: { L: number[]; R: number[] } }[];
  approaches: Record<string, { R: DxSideFile; L: DxSideFile }>; landmarks: { id: string; name: string; side: string; ras: number[]; how?: string }[]; checks: Record<string, { interclinoidBridge?: boolean; ringRoundCarotidShare?: number }> };
const DX_IDS = new Set(DX_FILE.structures.map((s) => s.id));
const DX_LMS = new Set(DX_FILE.landmarks.map((l) => l.id));

/** The papers read in full (refs/REPORT.txt, "OPEN, full text saved") that the site has ids for, as the module may cite
 * them. The six read only as abstracts (Ota 2015, Salgado-Lopez 2022, Graffeo 2021, Basma 2022, Sato 2018, Graffeo 2023)
 * are never cited. Of the other open ones, Ota 2016 and Mishra 2017 have no id yet, and Nguyen HD 2026 has one only in
 * the temporal bone's list, whose 'nguyen2026' is another paper than the approaches' (this module's map): each needs an
 * id of this module's own before a step cites it, and is added here then. */
const OPEN_PAPERS = new Set(['tayebimeybodi2023', 'sevgi2026', 'floresjusta2021', 'rodriguezrubio2021', 'luzzi2022', 'payman2022', 'signoretti2025',
  // (milestone 3: Ota 2016, Mishra 2017 and Nguyen HD 2026 with ids of this module's own, src/dissection/references.ts)
  'ota2016', 'mishra2017', 'nguyenhd2026']);

const sentences = (s: Step): Sentence[] => [...s.do, ...s.limits, ...s.ifMissing, ...(s.endpoint ?? []), ...(s.specimenNote ? [s.specimenNote] : []),
  ...(s.drawn ?? []).flatMap((d) => d.course)];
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
        // (a step on the craniocervical model names that model's structures, and only those)
        for (const id of f.ids) expect(s.scene === 'ccj' ? CCJ_IDS.has(id) : STRUCTURES.has(id) || LANDMARKS.has(id) || DX_IDS.has(id) || DX_LMS.has(id), `${s.id}: ${f.label}: ${id}`).toBe(true);
      }
      // a landmark point is named for both sides (a step is done on either side), and so is a piece of this module's bone
      for (const f of s.find) {
        const pts = f.ids.filter((id) => LANDMARKS.has(id) || DX_LMS.has(id));
        for (const id of pts.filter((x) => x.endsWith('_r'))) expect(pts, `${s.id}: ${id}`).toContain(id.replace(/_r$/, '_l'));
        for (const id of f.ids.filter((x) => /^dx_[a-z]+_r__/.test(x))) expect(f.ids, `${s.id}: ${id}`).toContain(id.replace(/_r__/, '_l__'));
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

  it('the abbreviations the owner spells out are spelled out (OS, OC, V3; internal acoustic meatus); V3 only as "V3 segment of the vertebral artery"', () => {
    for (const s of ALL) for (const t of stepTexts(s)) {
      expect(t, s.id).not.toMatch(/\b(OS|OC|IAM|IAC)\b/);
      // (V3 only as the owner's phrase for the vertebral artery's segment over C1, never for the mandibular nerve)
      expect(t, s.id).not.toMatch(/\bV3\b(?! segment of the vertebral artery)/);
      expect(t, s.id).not.toMatch(/internal auditory|acoustic canal/i);
    }
  });

  it('each approach frames structures of the model; a piece of this module’s bone is named for both sides', () => {
    for (const a of DISSECTION_APPROACHES) for (const id of a.frame) expect(STRUCTURES.has(id) || DX_IDS.has(id), `${a.id}: ${id}`).toBe(true);
    // (the skull base module's own approach pieces have one place, the right side's: never a frame, the review's MOD-3)
    for (const a of DISSECTION_APPROACHES) for (const id of a.frame) expect(id.startsWith('sb_appr_'), `${a.id}: ${id}`).toBe(false);
    for (const a of DISSECTION_APPROACHES) for (const id of a.frame.filter((x) => /^dx_[a-z]+_r__/.test(x))) expect(a.frame, `${a.id}: ${id}`).toContain(id.replace(/_r__/, '_l__'));
  });

  it('each step opens with a camera a link can hold', () => {
    for (const s of ALL) expect(DISSECTION_PRESETS as readonly string[], s.id).toContain(s.camera);
  });
});

describe('skull base dissection: the four approaches (milestone 3)', () => {
  it('four approaches in the prompt’s order and stations, 25 steps, each numbered in order with its approach’s id', () => {
    expect(DISSECTION_APPROACHES.map((a) => [a.id, a.station, a.steps.length])).toEqual([
      ['clinoidectomy', 'supine', 6], ['kawase', 'supine', 6], ['retrosigmoid', 'prone', 6], ['farlateral', 'prone', 7]]);
    expect(ALL.length).toBe(25);
    for (const a of DISSECTION_APPROACHES) a.steps.forEach((s, i) => {
      expect(s.n, s.id).toBe(i + 1);
      expect(s.id).toBe(`${a.id}-${s.n}`);
      expect([s.approach, s.station], s.id).toEqual([a.id, a.station]);
      expect(s.do.length, s.id).toBeGreaterThanOrEqual(1);
    });
  });

  it('no discussion question anywhere (the owner’s decision of 15 December 2026)', () => {
    for (const s of ALL) expect(Object.keys(s), s.id).not.toContain('question');
    for (const s of ALL) for (const t of stepTexts(s)) expect(t.trim().endsWith('?'), `${s.id}: ${t}`).toBe(false);
  });

  it('an endpoint only on the last step, and only where the prompt gives one (not the retrosigmoid approach)', () => {
    const withEnd = DISSECTION_APPROACHES.filter((a) => a.steps.some((s) => s.endpoint?.length)).map((a) => a.id);
    expect(withEnd).toEqual(['clinoidectomy', 'kawase', 'farlateral']);
    for (const a of DISSECTION_APPROACHES) a.steps.forEach((s, i) => {
      if (i < a.steps.length - 1) expect(s.endpoint, s.id).toBeUndefined();
      for (const x of s.endpoint ?? []) expect(x.kind, s.id).toBe('lab');
    });
  });

  it('the owner’s wording: the venous canal is the posterior condylar canal; the mandibular nerve written out', () => {
    for (const s of ALL) for (const t of stepTexts(s)) {
      for (const m of t.matchAll(/condylar canal/gi)) expect(t.slice(Math.max(0, m.index - 10), m.index), `${s.id}: ${t}`).toMatch(/posterior $/);
      expect(t, s.id).not.toMatch(/\boptic sheath\b.*\(OS\)|\bOC\b/);
    }
    expect(ALL.flatMap(stepTexts).some((t) => /mandibular nerve/i.test(t))).toBe(true);
  });

  it('every option names its paper, and the options the owner listed are there', () => {
    const opts = ALL.flatMap((s) => s.options.map((o) => ({ step: s.id, ...o })));
    for (const o of opts) expect(o.refIds.length, o.step).toBeGreaterThan(0);
    const papers = (step: string) => opts.filter((o) => o.step === step).flatMap((o) => o.refIds);
    expect(papers('clinoidectomy-3')).toContain('ota2016');
    expect(papers('clinoidectomy-6')).toContain('mishra2017');
    expect(papers('kawase-2')).toContain('floresjusta2021');
    expect(papers('kawase-4')).toEqual(expect.arrayContaining(['floresjusta2021', 'sevgi2026']));
    expect(papers('kawase-5')).toEqual(expect.arrayContaining(['floresjusta2021', 'sevgi2026']));
    expect(papers('kawase-6')).toEqual(expect.arrayContaining(['floresjusta2021', 'sevgi2026', 'signoretti2025']));
    expect(papers('farlateral-3')).toEqual(expect.arrayContaining(['luzzi2022', 'payman2022']));
    expect(papers('farlateral-5')).toContain('sevgi2026');
    expect(papers('farlateral-7')).toContain('luzzi2022');
  });

  it('far lateral steps 1 and 2: on the craniocervical model, with the V3 segment drawn by rule and sourced; the rest under "Not shown"', () => {
    for (const n of [1, 2]) {
      const s = ALL.find((x) => x.id === `farlateral-${n}`)!;
      expect(s.bone).toBe('before');
      expect(s.scene, s.id).toBe('ccj');
      expect(s.find.some((f) => f.ids.includes('sp_ccj_vertebral_artery')), s.id).toBe(true);
      // the artery's course: every sentence rests on a paper read in full; its width said not to scale
      expect(s.drawn?.map((d) => d.id), s.id).toEqual(['sp_ccj_vertebral_artery']);
      for (const d of s.drawn!) {
        expect(d.course.length, s.id).toBeGreaterThan(0);
        for (const x of d.course) expect([x.kind, x.refIds.length > 0], `${s.id}: ${x.text}`).toEqual(['sourced', true]);
        expect(d.width, s.id).toMatch(/not to scale/);
      }
      expect(s.notShown.some((t) => /suboccipital muscles/.test(t)), s.id).toBe(true);
      expect(s.notShown.some((t) => /later version/.test(t)), s.id).toBe(false);
    }
    // what the owner listed for step 2: the muscles, the venous plexus, the occipital artery, the membrane
    const s2 = ALL.find((x) => x.id === 'farlateral-2')!;
    for (const re of [/suboccipital muscles/, /venous plexus/, /occipital artery/, /posterior atlanto-occipital membrane/]) expect(s2.notShown.some((t) => re.test(t)), String(re)).toBe(true);
    // steps 3 to 7 stay on the skull base model
    for (const s of ALL.filter((x) => x.approach === 'farlateral' && x.n > 2)) expect(s.scene, s.id).toBeUndefined();
    // the artery is drawn by rule and says so; the model's entries are the Spine module's own, copied
    const art = CCJ_FILE.structures.find((x) => x.id === 'sp_ccj_vertebral_artery')!;
    expect([art.schematic, art.dataset, art.source, art.region]).toEqual([true, 'rule', 'Drawn by rule', 'ccj']);
    const spine = (read('spine-manifest.json') as { structures: { id: string; region?: string }[] }).structures.filter((x) => x.region === 'ccj');
    expect(CCJ_FILE.structures.filter((x) => x.id !== 'sp_ccj_vertebral_artery')).toEqual(spine);
  });

  it('the structures at risk the prompt names are drawn in the warning style where their step names them', () => {
    const risk = (id: string) => ALL.find((s) => s.id === id)!.atRisk;
    expect(risk('kawase-2')).toContain('tb_internal_carotid_artery_petrous_and_lacerum_parts');
    for (const id of ['kawase-4', 'kawase-5']) {
      expect(risk(id)).toEqual(expect.arrayContaining(['tb_internal_carotid_artery_petrous_and_lacerum_parts', 'tb_scala_tympani', 'tb_facial_nerve_vii', 'tb_vestibulocochlear_nerve_viii']));
    }
    expect(risk('farlateral-3')).toContain('sb_vertebral_artery');
    // (step 2 on the craniocervical model: the V3 segment drawn there)
    for (const id of ['farlateral-1', 'farlateral-2']) expect(risk(id)).toEqual(['sp_ccj_vertebral_artery']);
  });

  it('the bone stages are cumulative within an approach, and each is one the pipeline cut on both sides', () => {
    for (const a of DISSECTION_APPROACHES) {
      const order = ['before', ...DX_FILE.approaches[a.id].R.stages.map((x) => x.id)];
      expect(DX_FILE.approaches[a.id].L.stages.map((x) => x.id), a.id).toEqual(order.slice(1));
      for (const st of a.steps) expect(order, st.id).toContain(st.bone);
      for (let i = 1; i < a.steps.length; i++) {
        expect(order.indexOf(a.steps[i].bone), a.steps[i].id).toBeGreaterThanOrEqual(order.indexOf(a.steps[i - 1].bone));
      }
    }
    // the stages the plan names (section 4), in its order
    expect(DX_FILE.approaches.clinoidectomy.R.stages.map((x) => x.id)).toEqual(['craniotomy', 'ridge', 'roof', 'clinoid']);
    expect(DX_FILE.approaches.kawase.R.stages.map((x) => x.id)).toEqual(['craniotomy', 'rhomboid']);
    expect(DX_FILE.approaches.retrosigmoid.R.stages.map((x) => x.id)).toEqual(['craniotomy']);
    expect(DX_FILE.approaches.farlateral.R.stages.map((x) => x.id)).toEqual(['craniotomy', 'extension']);
    expect(DX_FILE.approaches.farlateral.R.outline.map((x) => x.id)).toEqual(['condyle']);
  });

  it('the bone on each side is that side’s own: its copies and pieces stand on that side, each named for it, drawn by rule', () => {
    for (const [aid, sides] of Object.entries(DX_FILE.approaches)) for (const sd of ['R', 'L'] as const) {
      const b = sides[sd];
      const own = [...b.copies, ...b.stages.flatMap((x) => [x.bone, x.removed]), ...b.outline.map((x) => x.bone), ...(b.guide ? [b.guide] : [])].filter((x): x is string => !!x);
      for (const id of own) {
        // (the right retrosigmoid shares the skull base module's own pieces, as before)
        if (b.shared) { expect(STRUCTURES.has(id), `${aid} ${sd}: ${id}`).toBe(true); continue; }
        if (id.startsWith('sb_appr_')) { expect([aid, sd, STRUCTURES.has(id)], id).toEqual(['kawase', 'R', true]); continue; }
        expect(id.startsWith(`dx_${aid}_${sd.toLowerCase()}__`), `${aid} ${sd}: ${id}`).toBe(true);
        const st = DX_FILE.structures.find((x) => x.id === id)!;
        expect(Math.sign(st.centroid[sd][0]), id).toBe(sd === 'R' ? 1 : -1);
        expect(st.file.startsWith('assets/dissection/'), id).toBe(true);
      }
      for (const c of b.copies) {
        const st = DX_FILE.structures.find((x) => x.id === c) ?? { replaces: c.startsWith('sb_appr_') ? 'shared' : undefined, type: 'bone' };
        expect([st.type, !!st.replaces], c).toEqual(['bone', true]);
      }
      for (const x of b.stages) {
        expect(x.measured.ml, `${aid} ${sd} ${x.id}`).toBeGreaterThan(0);
        if (x.bone) expect(DX_FILE.structures.find((y) => y.id === x.bone)!.schematic, x.bone).toBe(true);
      }
    }
    expect(DX_FILE.approaches.retrosigmoid.R.shared).toBe('retrosigmoid');
    expect(DX_FILE.approaches.retrosigmoid.L.shared).toBeUndefined();
  });

  it('the points this module locates on the CT: both sides of each, said how; the checks for bridges said for both sides', () => {
    const names = new Set(DX_FILE.landmarks.map((l) => l.name));
    for (const n of ['Optic strut', 'Anterior root of the anterior clinoid process', 'Lateral root of the anterior clinoid process', 'Hiatus of the greater petrosal nerve',
      'Trigeminal impression', 'Porus trigeminus', 'Petrous ridge', 'Dorello’s canal', 'Mastoid tip', 'Occipital condyle', 'Jugular tubercle']) expect(names.has(n), n).toBe(true);
    for (const l of DX_FILE.landmarks) {
      expect(l.id).toMatch(/^lm_dx_[a-z0-9_]+_[rl]$/);
      expect(Math.sign(l.ras[0]), l.id).toBe(l.side === 'R' ? 1 : -1);
      expect(l.how ?? '', l.id).toMatch(/^Located on /);
      expect(DX_LMS.has(l.id.replace(/_r$/, '_l').replace(/_l$/, l.side === 'L' ? '_r' : '_l')), l.id).toBe(true);
    }
    for (const sd of ['R', 'L']) {
      expect(typeof DX_FILE.checks[sd].interclinoidBridge, sd).toBe('boolean');
      expect(DX_FILE.checks[sd].ringRoundCarotidShare, sd).toBeGreaterThanOrEqual(0);
    }
    // what a step says of them agrees with the check
    const s1 = ALL.find((x) => x.id === 'clinoidectomy-1')!;
    const none = !DX_FILE.checks.R.interclinoidBridge && !DX_FILE.checks.L.interclinoidBridge;
    expect(s1.notShown.some((t) => /shows neither, on either side/.test(t))).toBe(none);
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
  it('every step of the four approaches opens by its link on either side', () => {
    for (const a of DISSECTION_APPROACHES) for (const st of a.steps) for (const h of ['R', 'L'] as const) {
      const s = decodeDissection(`#/atlas?a=${a.id}&st=${st.n}&h=${h}`);
      expect([s.entry, s.approach, s.step, s.hemi], st.id).toEqual([false, a.id, st.n, h]);
      expect(encodeDissection(s)).toMatch(new RegExp(`[?&]a=${a.id}&st=${st.n}&h=${h}\\b`));
    }
  });
  it('a link with no approach is the entry page, and is written back so', () => {
    const s = decodeDissection('#/atlas?h=L');
    expect([s.entry, s.step, s.hemi]).toEqual([true, 0, 'L']);
    expect(encodeDissection(s)).not.toMatch(/[?&](a|st)=/);
    expect(decodeDissection('#/atlas?st=3').step).toBe(0);
    expect(decodeDissection('#/atlas?a=kawase').entry).toBe(false);
  });
  it('a step it does not have is the overview; a side that is not one is the right; the specimen display is sp=1', () => {
    expect(decodeDissection('#/atlas?a=retrosigmoid&st=7').step).toBe(0);
    expect(decodeDissection('#/atlas?a=retrosigmoid&st=x').step).toBe(0);
    expect(decodeDissection('#/atlas?a=nowhere&st=2').approach).toBe('retrosigmoid');
    // an approach the module does not have: the default approach's overview, not its step of that number (MOD-7)
    expect(decodeDissection('#/atlas?a=nowhere&st=2').step).toBe(0);
    expect(decodeDissection('#/atlas?a=nowhere&st=5&h=L')).toMatchObject({ entry: false, approach: 'retrosigmoid', step: 0, hemi: 'L' });
    // a step is digits only
    for (const st of ['2abc', '2.5', '-2', ' 2', '2e0', '0x2']) expect(decodeDissection(`#/atlas?a=kawase&st=${encodeURIComponent(st)}`).step, st).toBe(0);
    expect(decodeDissection('#/atlas?a=kawase&st=02').step).toBe(2);
    expect(decodeDissection('#/atlas?a=retrosigmoid&h=B').hemi).toBe('R');
    expect(decodeDissection('#/atlas?a=retrosigmoid&st=3&sp=1').specimen).toBe(true);
    expect(decodeDissection('#/atlas?a=retrosigmoid&st=3').specimen).toBe(false);
  });
  it('the calvarium removed (the supine approaches’ view) is cv=1, kept in the link with the step and the side', () => {
    expect(decodeDissection('#/atlas?a=kawase&st=3&cv=1').calvarium).toBe(true);
    expect(decodeDissection('#/atlas?a=kawase&st=3').calvarium).toBe(false);
    for (const h of ['R', 'L']) {
      const s = decodeDissection(`#/atlas?a=clinoidectomy&st=5&h=${h}&cv=1`);
      expect(encodeDissection(s)).toMatch(/[?&]cv=1\b/);
      expect(decodeDissection(encodeDissection(s))).toMatchObject({ approach: 'clinoidectomy', step: 5, hemi: h, calvarium: true });
    }
    expect(encodeDissection(decodeDissection('#/atlas?a=kawase&st=3'))).not.toMatch(/cv=/);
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
    s.cutAbove = s.calvarium ? scene.CALVARIUM_CUT_MM : s.specimen ? scene.SPECIMEN_CUT_MM : null;
    return scene.dissectionPlan(s);
  };
  const REMOVED = 'sb_appr_retrosigmoid__removed';

  it('before the craniotomy the skull is whole; from step 4 the opening is drawn removed, on each side its own', () => {
    const p1 = plan('#/atlas?a=retrosigmoid&st=1&h=R');
    expect(p1.looks.get(REMOVED)).toBe('hidden');
    expect(p1.looks.get('sb_appr_retrosigmoid__occipital_bone')).toBe('hidden');
    expect(p1.looks.get('sb_occipital_bone')).toBe('primary');
    const p4 = plan('#/atlas?a=retrosigmoid&st=4&h=R');
    expect(p4.looks.get(REMOVED)).toBe('ghost');
    expect(p4.looks.get('sb_appr_retrosigmoid__occipital_bone')).toBe('primary');
    expect(p4.looks.get('sb_occipital_bone')).toBe('hidden');
    // the left: its own opening (milestone 4), the skull base module's right one not drawn
    const l1 = plan('#/atlas?a=retrosigmoid&st=1&h=L');
    expect(l1.toRemove).toEqual(['dx_retrosigmoid_l__craniotomy']);
    expect(l1.looks.get('sb_occipital_bone')).toBe('primary');
    const l4 = plan('#/atlas?a=retrosigmoid&st=4&h=L');
    expect(l4.looks.get(REMOVED)).toBe('hidden');
    expect(l4.looks.get('dx_retrosigmoid_l__craniotomy__removed')).toBe('ghost');
    expect(l4.looks.get('dx_retrosigmoid_l__occipital_bone')).toBe('primary');
    expect(l4.looks.get('sb_occipital_bone')).toBe('hidden');
    expect(l4.toRemove).toBeUndefined();
  });

  it('the step’s landmarks are drawn in full and the rest of the view dimmed but present; points on the side shown', () => {
    const p = plan('#/atlas?a=retrosigmoid&st=6&h=R');
    for (const id of ['tb_trigeminal_nerve_v', 'tb_vagus_nerve_x', 'tb_hypoglossal_nerve_xii', 'sb_vertebral_artery']) expect(p.looks.get(id), id).toBe('primary');
    expect(p.looks.get('tb_transverse_sinus')).toBe('context');
    expect(p.markers.map((m) => m.targetId).sort()).toEqual(['lm_dx_jugular_tubercle_r', 'lm_hypoglossal_canal_r', 'lm_jugular_foramen_r']);
    expect(plan('#/atlas?a=retrosigmoid&st=6&h=L').markers.map((m) => m.targetId).sort()).toEqual(['lm_dx_jugular_tubercle_l', 'lm_hypoglossal_canal_l', 'lm_jugular_foramen_l']);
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

describe('skull base dissection: the 3D view of the other three approaches (milestone 3)', async () => {
  const { scene, state, index } = await v3Modules();
  const plan = (hash: string) => {
    const s = state.decodeDissection(hash);
    s.cutAbove = s.calvarium ? scene.CALVARIUM_CUT_MM : s.specimen ? scene.SPECIMEN_CUT_MM : null;
    return scene.dissectionPlan(s);
  };
  const { DISSECTION_APPROACHES: APPROACHES } = await import('../../src/dissection');

  it('every step and overview of the four approaches plans on both sides with what the model has, and has its "from inside" or "from above" place', () => {
    for (const a of APPROACHES) for (const st of [0, ...a.steps.filter((x) => !x.scene).map((x) => x.n)]) for (const h of ['R', 'L']) {
      const p = plan(`#/atlas?a=${a.id}&st=${st}&h=${h}`);
      for (const id of p.looks.keys()) expect(index.SB.has(id), id).toBe(true);
      for (const m of p.markers) expect(index.LM.has(m.targetId), m.targetId).toBe(true);
      for (const id of p.focusIds) expect(index.SB.has(id) || index.LM.has(id), `${a.id} ${st}${h}: ${id}`).toBe(true);
      expect(p.aim, `${a.id} ${st}${h}`).toBeTruthy();
      // (supine: from above the step's centre; prone: from within the vault, medial to it)
      const up = p.aim!.position[2] - p.aim!.target[2];
      expect(up, `${a.id} ${st}${h}`).toBeGreaterThan(0);
    }
  });

  it('the calvarium removed: the vault cut above the floor, the brain hidden, the camera above looking down, front of the head up; the step’s drawing kept', () => {
    const BRAIN = ['brain', 'hindbrain', 'ventricle'];
    const lms = (ids: string[]) => ids.map((id) => index.LM.get(id)!.ras[2]);
    // the cut stands above every landmark of the floor it has to leave, on both sides
    const floor = ['anterior_clinoid_process', 'posterior_clinoid_process', 'lesser_wing', 'optic_canal', 'superior_orbital_fissure', 'foramen_rotundum', 'foramen_ovale', 'foramen_spinosum', 'arcuate_eminence', 'apex_of_petrous_part']
      .flatMap((n) => ['r', 'l'].map((x) => `lm_${n}_${x}`));
    expect(Math.min(...lms(floor))).toBeLessThan(scene.CALVARIUM_CUT_MM);
    expect(Math.max(...lms(floor))).toBeLessThan(scene.CALVARIUM_CUT_MM - 5);
    expect(scene.CALVARIUM_CUT_MM).toBeLessThanOrEqual(40);
    for (const a of ['clinoidectomy', 'kawase']) for (const h of ['R', 'L']) for (const n of [1, 2, 3, 4, 5, 6]) {
      const id = `${a} ${n}${h}`;
      const plain = plan(`#/atlas?a=${a}&st=${n}&h=${h}`);
      const cv = plan(`#/atlas?a=${a}&st=${n}&h=${h}&cv=1`);
      for (const st of index.SB_MANIFEST.structures) if (BRAIN.includes(index.kindOf(st))) expect(cv.looks.get(st.id) ?? 'hidden', `${id} ${st.id}`).toBe('hidden');
      // (the brain is there in the surgical view)
      expect([...plain.looks].some(([sid, l]) => BRAIN.includes(index.kindOf(index.SB.get(sid)!)) && l !== 'hidden'), id).toBe(true);
      // the camera: above the target, behind it (the front of the head up on the screen), the step's own camera without cv
      expect(cv.camera, id).toBe('aim');
      expect(plain.camera, id).not.toBe('aim');
      expect(cv.aim!.position[2] - cv.aim!.target[2], id).toBeGreaterThan(100);
      expect(cv.aim!.position[1], id).toBeLessThan(cv.aim!.target[1]);
      expect(Math.abs(cv.aim!.position[0] - cv.aim!.target[0]), id).toBeLessThan(15);
      // the step's own drawing is kept: the highlights, the warning style, the outline, the markers
      expect([...cv.looks].filter(([sid, l]) => l === 'primary' && !BRAIN.includes(index.kindOf(index.SB.get(sid)!))).map(([sid]) => sid).sort(), id)
        .toEqual([...plain.looks].filter(([sid, l]) => l === 'primary' && !BRAIN.includes(index.kindOf(index.SB.get(sid)!))).map(([sid]) => sid).sort());
      expect(cv.warn, id).toEqual(plain.warn);
      expect(cv.toRemove, id).toEqual(plain.toRemove);
      expect(cv.markers, id).toEqual(plain.markers);
    }
    // the plan's key differs, so a toggle redraws
    expect(scene.dissectionScene.planKey(state.decodeDissection('#/atlas?a=kawase&st=3&cv=1'))).not.toBe(scene.dissectionScene.planKey(state.decodeDissection('#/atlas?a=kawase&st=3')));
  });

  it('the clinoidectomy, on both sides: the craniotomy from step 1, then the ridge, the canal’s roof and the clinoid with the strut, each outlined until its step takes it', () => {
    const want: Record<number, { gone: string[]; next: string[] }> = {
      1: { gone: ['craniotomy'], next: ['ridge'] }, 2: { gone: ['craniotomy', 'ridge'], next: ['roof'] }, 3: { gone: ['craniotomy', 'ridge'], next: ['roof'] },
      4: { gone: ['craniotomy', 'ridge', 'roof'], next: ['clinoid'] }, 5: { gone: ['craniotomy', 'ridge', 'roof', 'clinoid'], next: [] }, 6: { gone: ['craniotomy', 'ridge', 'roof', 'clinoid'], next: [] },
    };
    for (const h of ['R', 'L']) for (const [n, w] of Object.entries(want)) {
      const id = `step ${n}${h}`, x = `dx_clinoidectomy_${h.toLowerCase()}__`;
      const p = plan(`#/atlas?a=clinoidectomy&st=${n}&h=${h}`);
      for (const st of ['craniotomy', 'ridge', 'roof', 'clinoid']) {
        const gone = w.gone.includes(st);
        expect(p.looks.get(`${x}${st}__removed`), `${id} ${st}`).toBe(gone ? 'ghost' : undefined);
        expect(p.looks.get(`${x}${st}`), `${id} ${st}`).toBe(gone ? undefined : 'primary');
      }
      expect(p.toRemove ?? [], id).toEqual(w.next.map((st) => `${x}${st}`));
      // the side's copies stand in for the whole bones; the skull base module's own pterional pieces are not drawn
      expect(p.looks.get(`${x}sphenoid_bone`), id).toBe('primary');
      expect(p.looks.get('sb_sphenoid_bone'), id).toBe('hidden');
      for (const sid of ['sb_appr_pterional__clinoid', 'sb_appr_pterional__removed', 'sb_appr_pterional__ridge']) expect(p.looks.get(sid) ?? 'hidden', `${id} ${sid}`).toBe('hidden');
      // nothing of the other side's bone
      for (const sid of p.looks.keys()) expect(sid.startsWith(`dx_clinoidectomy_${h === 'R' ? 'l' : 'r'}__`), `${id} ${sid}`).toBe(false);
      expect(p.camera).toBe('pterional');
    }
    // the roots named on step 1 are the side's points; the clinoid named as bone until step 5 takes it, then as removed
    expect(plan('#/atlas?a=clinoidectomy&st=1&h=L').markers.map((m) => m.targetId)).toEqual(expect.arrayContaining(['lm_dx_optic_strut_l', 'lm_dx_anterior_root_of_the_anterior_clinoid_process_l']));
    expect(plan('#/atlas?a=clinoidectomy&st=4&h=R').outline).toContain('dx_clinoidectomy_r__roof__removed');
    expect(plan('#/atlas?a=clinoidectomy&st=5&h=R').outline).toContain('dx_clinoidectomy_r__clinoid__removed');
    expect(plan('#/atlas?a=clinoidectomy&st=1&h=R').outline).toContain('dx_clinoidectomy_r__clinoid');
  });

  it('the Kawase approach, on both sides: the temporal craniotomy from step 1, the rhomboid outlined until step 5 drills it; the structures at risk in the warning style', () => {
    for (const h of ['R', 'L']) {
      const x = `dx_kawase_${h.toLowerCase()}__`;
      for (const n of [1, 2, 3, 4]) {
        const p = plan(`#/atlas?a=kawase&st=${n}&h=${h}`);
        expect(p.toRemove, `step ${n}${h}`).toEqual([`${x}rhomboid`]);
        expect(p.looks.get(`${x}craniotomy__removed`)).toBe('ghost');
        expect(p.looks.get(`${x}rhomboid`)).toBe('primary');
        expect(p.looks.get(`${x}temporal_bone`)).toBe('primary');
        expect(p.looks.get('sb_temporal_bone')).toBe('hidden');
        expect(p.looks.get('sb_appr_kawase__removed') ?? 'hidden').toBe('hidden');
        // the rhomboid drawn on the floor: the skull base module's on the right, the left's own
        expect(p.looks.get(h === 'R' ? 'sb_appr_kawase__guide' : 'dx_kawase_l__guide'), `step ${n}${h}`).not.toBe('hidden');
      }
      const p5 = plan(`#/atlas?a=kawase&st=5&h=${h}`);
      expect(p5.toRemove).toBeUndefined();
      expect(p5.looks.get(`${x}rhomboid__removed`)).toBe('ghost');
      expect(p5.warn?.sort()).toEqual(['tb_facial_nerve_vii', 'tb_internal_carotid_artery_petrous_and_lacerum_parts', 'tb_scala_tympani', 'tb_scala_vestibuli_vestibule_and_semicircular_canals', 'tb_vestibulocochlear_nerve_viii']);
    }
    // the specimen display hides the temporal lobe the view holds up
    expect(plan('#/atlas?a=kawase&st=3&h=R&sp=1').looks.get('br_temporal_lobe__kawase') ?? 'hidden').toBe('hidden');
  });

  it('the far lateral approach: steps 1 and 2 on the craniocervical model alone (no outline, no cut, no "from inside"), step 3 takes the opening', async () => {
    const REMOVED = 'sb_appr_far_lateral__removed';
    const { CCJ } = await import('../../src/dissection/ccj');
    for (const n of [1, 2]) for (const h of ['R', 'L']) {
      const p = plan(`#/atlas?a=farlateral&st=${n}&h=${h}`);
      expect(p.toRemove, `step ${n}${h}`).toBeUndefined();
      expect(p.aim, `step ${n}${h}`).toBeUndefined();
      expect([...p.looks.keys()].sort(), `step ${n}${h}`).toEqual([...CCJ.keys()].sort());
      for (const id of p.focusIds) expect(CCJ.has(id), id).toBe(true);
      expect(p.markers).toEqual([]);
      expect(p.looks.get('sp_ccj_vertebral_artery'), `step ${n}${h}`).toBe('primary');
    }
    for (const n of [3, 4, 5, 6, 7]) for (const h of ['R', 'L']) {
      const x = `dx_farlateral_${h.toLowerCase()}__`;
      const p = plan(`#/atlas?a=farlateral&st=${n}&h=${h}`);
      expect(p.toRemove, `step ${n}${h}`).toBeUndefined();
      // the retrosigmoid opening and its extension removed, the condyle's posterior third drawn as bone (never removed)
      expect([p.looks.get(`${x}craniotomy__removed`), p.looks.get(`${x}extension__removed`), p.looks.get(`${x}condyle`)], `step ${n}${h}`).toEqual(['ghost', 'ghost', 'primary']);
      expect(p.looks.get(REMOVED) ?? 'hidden', `step ${n}`).toBe('hidden');
      expect(p.looks.has('sp_ccj_c1'), `step ${n}`).toBe(false);
      // the condylar extension outlined only where the step compares it
      expect(p.outline?.includes(`${x}condyle`), `step ${n}${h}`).toBe(n === 7);
    }
    // (at risk on both steps: the owner's decision of 16 December 2026)
    expect(plan('#/atlas?a=farlateral&st=1&h=R').warn).toEqual(['sp_ccj_vertebral_artery']);
    expect(plan('#/atlas?a=farlateral&st=2&h=R').warn).toEqual(['sp_ccj_vertebral_artery']);
    // the overview draws the skull base model, without the craniocervical model's structures
    expect([...plan('#/atlas?a=farlateral&h=R').looks.keys()].some((id) => CCJ.has(id))).toBe(false);
  });
});

describe('the Beta set of modules', () => {
  it('the Sources page lists every reference the steps cite, each once, and only those', () => {
    const ids = citedRefIds();
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('rodriguezrubio2021');
    for (const id of ids) expect(DISSECTION_REF.has(id), id).toBe(true);
    const used = new Set(DISSECTION_APPROACHES.flatMap((a) => a.steps).flatMap((s) => [...sentences(s), ...s.options]).flatMap((x) => x.refIds));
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

// ---------------------------------------------------------------- milestone 6, fix batch 1 (M6-REVIEW.txt)

describe('skull base dissection: the review’s fixes (milestone 6, batch 1)', async () => {
  const { scene, state, index } = await v3Modules();
  const plan = (hash: string) => {
    const s = state.decodeDissection(hash);
    s.cutAbove = s.calvarium ? scene.CALVARIUM_CUT_MM : s.specimen ? scene.SPECIMEN_CUT_MM : null;
    return scene.dissectionPlan(s);
  };
  const { DISSECTION_APPROACHES: APPROACHES, printRefIds } = await import('../../src/dissection');

  it('every step’s camera target and framing centre lie on the side shown, with and without the calvarium removed (MOD-3)', () => {
    for (const a of APPROACHES) for (const st of [0, ...a.steps.filter((x) => !x.scene).map((x) => x.n)]) for (const h of ['R', 'L'] as const) {
      for (const cv of a.station === 'supine' ? ['', '&cv=1'] : ['']) {
        const id = `${a.id} ${st}${h}${cv}`;
        const p = plan(`#/atlas?a=${a.id}&st=${st}&h=${h}${cv}`);
        const sign = h === 'R' ? 1 : -1;
        expect(Math.sign(p.aim!.target[0]), id).toBe(sign);
        // the viewer frames the mean of the focus structures' centroids on the side shown
        const pts = p.focusIds.map((x) => index.SB.get(x)?.centroid?.[h]).filter((c) => !!c).map((c) => c as number[]);
        expect(pts.length, id).toBeGreaterThan(0);
        const cx = pts.reduce((t, c) => t + c[0], 0) / pts.length;
        expect(Math.sign(cx), id).toBe(sign);
        // none of the skull base module's own right-side approach pieces is framed on the left
        if (h === 'L') for (const x of p.focusIds) expect(x.startsWith('sb_appr_'), `${id}: ${x}`).toBe(false);
      }
    }
    // the left clinoidectomy's step 1, from above: within a few millimetres of the left clinoid (it was 17 mm off)
    const l1 = plan('#/atlas?a=clinoidectomy&st=1&h=L&cv=1');
    const c = index.SB.get('dx_clinoidectomy_l__clinoid')!.centroid!.L as number[];
    expect(Math.hypot(...l1.aim!.target.map((v, i) => v - c[i]))).toBeLessThan(6);
  });

  it('the entry page draws the default approach’s overview, whichever approach the page showed before (MOD-6)', () => {
    const fresh = plan('#/atlas?h=R');
    const s = state.decodeDissection('#/atlas?h=R');
    s.approach = 'kawase';
    const after = scene.dissectionPlan(s);
    expect([after.group, after.camera, after.focusIds]).toEqual([fresh.group, fresh.camera, fresh.focusIds]);
    expect(after.group).toBe('retrosigmoid');
  });

  it('the legend’s eye on "To be removed" turns the outline off, not the bone it outlines (MOD-5)', () => {
    for (const h of ['R', 'L']) {
      const x = `dx_kawase_${h.toLowerCase()}__rhomboid`;
      const on = plan(`#/atlas?a=kawase&st=3&h=${h}`);
      const off = plan(`#/atlas?a=kawase&st=3&h=${h}&hid=${scene.TO_REMOVE_OUTLINE}`);
      expect(on.toRemove).toEqual([x]);
      expect(off.toRemove).toBeUndefined();
      // the row stays in the legend, and the piece is still the bone drawn at that step
      expect(off.toRemoveRow).toEqual([x]);
      expect([on.looks.get(x), off.looks.get(x)]).toEqual(['primary', 'primary']);
    }
    // the plan is drawn anew when the eye is used
    const key = (hash: string) => scene.dissectionScene.planKey(state.decodeDissection(hash));
    expect(key(`#/atlas?a=kawase&st=3&hid=${scene.TO_REMOVE_OUTLINE}`)).not.toBe(key('#/atlas?a=kawase&st=3'));
  });

  it('the "to be removed" outline reaches the clinoidectomy’s pieces under the bone, and says where the Kawase left one shows (UI-1)', () => {
    for (const h of ['R', 'L']) for (const n of [1, 2, 3, 4]) expect(plan(`#/atlas?a=clinoidectomy&st=${n}&h=${h}`).toRemoveReachMm, `${n}${h}`).toBe(40);
    // (kept well short of the skull's width: it never shows through the whole head)
    for (const a of APPROACHES) for (const r of Object.values(a.toRemoveReachMm ?? {})) expect(r, a.id).toBeLessThanOrEqual(40);
    for (const n of [1, 2, 3, 4]) expect(plan(`#/atlas?a=kawase&st=${n}&h=R`).toRemoveReachMm, `kawase ${n}`).toBeUndefined();
    expect(APPROACHES.find((a) => a.id === 'kawase')!.toRemoveFromAbove).toEqual(['L']);
    // the retrosigmoid and far lateral keep the viewer's own reach
    expect(plan('#/atlas?a=retrosigmoid&st=2&h=L').toRemoveReachMm).toBeUndefined();
  });

  it('the Kawase steps frame the middle fossa on a wide, short stage at the table (UI-12; the table display only, R1)', () => {
    for (const n of [1, 2, 3, 4]) for (const h of ['R', 'L']) {
      const p = plan(`#/atlas?a=kawase&st=${n}&h=${h}&t=1`);
      expect([p.minRadius, p.wideRadius], `${n}${h}`).toEqual([80, 45]);
      // (read through, a large desktop window is as wide: framed as before, the verifiers' R1 on batch 1)
      expect(plan(`#/atlas?a=kawase&st=${n}&h=${h}`).wideRadius, `${n}${h} read through`).toBeUndefined();
    }
    expect(plan('#/atlas?a=kawase&st=5&h=R&t=1').wideRadius).toBeUndefined();
    expect(plan('#/atlas?a=retrosigmoid&st=1&h=R&t=1').wideRadius).toBeUndefined();
    // the plan is drawn anew when the table display turns on or off on those steps only
    const key = (hash: string) => scene.dissectionScene.planKey(state.decodeDissection(hash));
    expect(key('#/atlas?a=kawase&st=1&t=1')).not.toBe(key('#/atlas?a=kawase&st=1'));
    for (const hash of ['#/atlas?a=kawase&st=5', '#/atlas?a=retrosigmoid&st=1', '#/atlas?a=kawase', '#/atlas']) expect(key(`${hash}${hash.includes('?') ? '&' : '?'}t=1`), hash).toBe(key(hash));
  });

  it('two structures share a file only as a piece and its "bone removed" twin, which the viewer draws as objects of their own (MOD-1)', () => {
    const byFile = new Map<string, string[]>();
    for (const st of [...index.SB_MANIFEST.structures, ...DX_FILE.structures]) byFile.set(st.file, [...(byFile.get(st.file) ?? []), st.id]);
    const shared = [...byFile.values()].filter((ids) => ids.length > 1);
    expect(shared.length).toBeGreaterThan(0);
    for (const ids of shared) {
      expect(ids.length, ids.join(' ')).toBe(2);
      const [a, b] = [...ids].sort();
      expect(b, ids.join(' ')).toBe(`${a}__removed`);
    }
  });

  it('the printed Sources line has the full citation of every paper a printed line names, the optional steps’ too (UI-13)', () => {
    for (const a of APPROACHES) {
      const refs = printRefIds(a);
      for (const st of a.steps) for (const x of [...st.do, ...st.limits, ...st.options, ...(st.endpoint ?? [])]) {
        for (const r of x.refIds) expect(refs, `${st.id}: ${r}`).toContain(r);
      }
      for (const r of refs) expect(DISSECTION_REF.get(r)?.citation, `${a.id}: ${r}`).toBeTruthy();
    }
  });

  it('Kawase step 3 marks the arcuate eminence on the bone over the superior semicircular canal (KAW-2); far lateral step 6 cites Payman’s Fig. 9A and 9B (FAR-1)', () => {
    const k3 = ALL.find((x) => x.id === 'kawase-3')!.find.find((f) => f.label === 'Arcuate eminence')!;
    expect(k3.ids).toEqual(['lm_bone_over_the_superior_semicircular_canal_r', 'lm_bone_over_the_superior_semicircular_canal_l']);
    // (the same point the rhomboid takes as its eminence corner)
    const corner = (DX_FILE.approaches.kawase.R as unknown as { info: { corners: number[][] } }).info.corners[3];
    expect(index.LM.get('lm_bone_over_the_superior_semicircular_canal_r')!.ras).toEqual(corner);
    const f6 = ALL.find((x) => x.id === 'farlateral-6')!.do.find((x) => x.text.startsWith('Artery towards the medulla'))!;
    expect(f6.fig).toEqual([{ ref: 'payman2022', label: 'Fig. 9A, 9B' }]);
  });

  it('the abbreviations the owner spells out, in every hand-written text the page can show (its steps, notes and lines)', async () => {
    const g = globalThis as unknown as { document?: unknown };
    g.document = { querySelector: (q: string) => (q.includes('sb-model') ? { content: 'v3' } : null) };
    try {
      const page = await import('../../src/ui/dissection-atlas');
      const { CCJ_NOTE, RULE_NOTE } = await import('../../src/dissection/ccj');
      const texts = [...ALL.flatMap(stepTexts), ...APPROACHES.flatMap((a) => [a.name, ...Object.values(a.toRemoveNote ?? {}), ...(a.specimenNote ? [a.specimenNote.text] : [])]),
        page.AWAKE_NOTE, page.LOCATED_NOTE, page.FROM_ABOVE_NOTE, page.COPY_NOTE, page.PIECE_NOTE, CCJ_NOTE, RULE_NOTE];
      for (const t of texts) {
        expect(t).not.toMatch(/\b(OS|OC|IAM|IAC)\b/);
        expect(t).not.toMatch(/\bV3\b(?! segment of the vertebral artery)/);
        expect(t).not.toMatch(/internal auditory|acoustic canal/i);
      }
    } finally {
      delete g.document;
    }
  });

  // TODO(A8, KAW-6): un-skip when batch 2 has rebuilt the dissection manifest with "the mandibular nerve" in place of
  // "V3" (pipeline/skullbase_v3_dissection.py:683-685: the Kawase rhomboid's and the left guide's derivations, shown on
  // step 5's "how drawn" fold and the pieces' cards). The skull base module's name for the nerve, "Mandibular nerve (V3)"
  // (sbv3-manifest.json, a selected structure's card title and tooltip on this page), the owner kept on 17 Dec 2026 (the
  // full name first, then the abbreviation): the pattern allows it. The generated JSON is not edited by hand.
  it.skip('the abbreviations the owner spells out, in every generated text the page can show (cards, derivations, names)', () => {
    const texts = [...DX_FILE.structures.flatMap((x) => [x.derivation]), ...DX_FILE.landmarks.map((l) => l.how ?? ''),
      ...(CCJ_FILE.structures as { derivation?: string; name?: string }[]).flatMap((x) => [x.derivation ?? '', x.name ?? '']),
      ...index.SB_MANIFEST.structures.map((x) => x.name), ...DX_FILE.structures.map((x) => (x as { name?: string }).name ?? '')];
    for (const t of texts) {
      expect(t).not.toMatch(/\b(OS|OC|IAM|IAC)\b/);
      expect(t).not.toMatch(/(?<!Mandibular nerve \()\bV3\b(?! segment of the vertebral artery)/);
      expect(t).not.toMatch(/internal auditory|acoustic canal/i);
    }
  });
});

describe('skull base dissection: the owner’s accepted wording and batch 1’s minor findings (milestone 6, batch 3)', async () => {
  const { scene, state } = await v3Modules();
  const bone = await import('../../src/dissection/bone');
  const step = (id: string) => ALL.find((x) => x.id === id)!;
  const plan = (hash: string) => {
    const s = state.decodeDissection(hash);
    s.cutAbove = s.calvarium ? scene.CALVARIUM_CUT_MM : s.specimen ? scene.SPECIMEN_CUT_MM : null;
    return scene.dissectionPlan(s);
  };

  it('the owner’s decisions on the review’s wording: the fissure’s nerves at risk (CLI-4), lab sentences (KAW-4, FAR-5), the extended approach an option (RET-1)', () => {
    // (CLI-4: the trochlear nerve and V1 at risk at clinoidectomy step 2, both among its landmarks so that they are drawn)
    const c2 = step('clinoidectomy-2');
    expect(c2.atRisk).toEqual(['tb_trochlear_nerve_iv', 'tb_ophthalmic_nerve_v1']);
    for (const id of c2.atRisk) expect(c2.find.some((f) => f.ids.includes(id)), id).toBe(true);
    expect(c2.notShown.some((t) => t === 'The lacrimal nerve (most superficial in the fissure, Mishra 2017) and the frontal nerve: not in this model.')).toBe(true);
    for (const h of ['R', 'L']) expect(plan(`#/atlas?a=clinoidectomy&st=2&h=${h}`).warn, h).toEqual(['tb_trochlear_nerve_iv', 'tb_ophthalmic_nerve_v1']);
    // (KAW-4 and FAR-5: the lab's own sentences, no paper)
    const lab = (id: string, start: string) => [...step(id).do, ...step(id).limits].find((x) => x.text.startsWith(start))!;
    expect([lab('kawase-6', 'The superior petrosal sinus and tentorium').kind, lab('kawase-6', 'The superior petrosal sinus and tentorium').refIds]).toEqual(['lab', []]);
    expect([lab('farlateral-5', 'Posterior fossa dura').kind, lab('farlateral-5', 'Posterior fossa dura').refIds]).toEqual(['lab', []]);
    // (RET-1: the limit stays sourced; what the paper does beyond it is an option with its paper and figure)
    const r4 = step('retrosigmoid-4');
    expect(r4.limits.find((x) => x.text === 'Do not mobilise the sinuses.')).toMatchObject({ kind: 'sourced', refIds: ['rodriguezrubio2021'] });
    expect(r4.options.map((o) => [o.refIds, o.fig])).toEqual([[['rodriguezrubio2021'], [{ ref: 'rodriguezrubio2021', label: 'Fig. 4' }]]]);
  });

  it('what the model has said as such: no step says the model has no dura (CLI-2); the nerves in the meatus stop short of its fundus at Kawase steps 3 to 6 (KAW-9)', () => {
    for (const s of ALL) for (const t of stepTexts(s)) expect(t, s.id).not.toMatch(/model has no dura/);
    for (const n of [4, 5, 6]) expect(step(`kawase-${n}`).notShown.some((t) => t.startsWith('The facial and vestibulocochlear nerves at the lateral end of the internal acoustic meatus')), `kawase-${n}`).toBe(true);
    expect(step('kawase-3').notShown.some((t) => /nerves in it are drawn, stopping a few millimetres short of its fundus/.test(t))).toBe(true);
  });

  it('a card’s mark says what the structure is: a copy of a cut bone is this CT’s own bone, a piece is cut out of it by rule, a guide is drawn by rule (MOD-2)', () => {
    for (const st of DX_FILE.structures) expect(bone.dxKindOf(st.id), st.id).toBeDefined();
    // (the copies are the entries that stand in for a skull base bone; the guide is the left Kawase rhomboid's outline)
    for (const st of DX_FILE.structures) expect(bone.dxKindOf(st.id) === 'copy', st.id).toBe(!!st.replaces);
    expect(DX_FILE.structures.filter((st) => bone.dxKindOf(st.id) === 'guide').map((st) => st.id)).toEqual(['dx_kawase_l__guide']);
    for (const id of ['dx_kawase_r__rhomboid', 'dx_kawase_r__rhomboid__removed', 'dx_farlateral_l__condyle']) expect(bone.dxKindOf(id), id).toBe('piece');
    // (the skull base module's own structures open its card, not this module's)
    expect(bone.dxKindOf('sb_occipital_bone')).toBeUndefined();
  });

  it('the craniocervical steps label the artery and C1 at their point nearest the framing centre, on the side shown (V3)', async () => {
    const ccj = await import('../../src/dissection/ccj');
    for (const n of [1, 2]) for (const h of ['R', 'L'] as const) {
      const p = plan(`#/atlas?a=farlateral&st=${n}&h=${h}`);
      const id = `${n}${h}`;
      expect(p.group, id).toBe('ccj');
      // (the centre the viewer frames: the mean of the step's landmarks' centroids on the side shown)
      const cs = p.focusIds.map((x) => ccj.CCJ.get(x)!.centroid![h]);
      const mean = [0, 1, 2].map((i) => cs.reduce((t, c) => t + c[i], 0) / cs.length);
      expect(p.labelNear!.at.map((v) => +v.toFixed(6)), id).toEqual(mean.map((v) => +v.toFixed(6)));
      expect(Math.sign(p.labelNear!.at[0]), id).toBe(h === 'R' ? 1 : -1);
      expect([...p.labelNear!.ids].sort(), id).toEqual(['sp_ccj_c1', 'sp_ccj_vertebral_artery']);
    }
    // (the skull base model's plans label at the aim's target: no labelNear there)
    expect(plan('#/atlas?a=farlateral&st=3&h=R').labelNear).toBeUndefined();
  });
});
