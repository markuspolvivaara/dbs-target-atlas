import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTENT, MANIFEST, crossCheck, parseContent } from '../../src/data';
import { CONTENT_REFERENCE_IDS } from '../../src/data/references';
import { IMAGING_ASIDE } from '../../src/data/imaging';
import { rows, words, signed, validate, fmt, CALC_NOTE, CALC_LEDE } from '../../src/data/calculator';
import { loadSource } from './source';
import { EPILEPSY_DESCRIPTIONS, EPILEPSY_INDICATION, EPILEPSY_REFERENCES } from '../../src/data/epilepsy';
import { ADDITION_DESCRIPTIONS, ADDITION_REFERENCES } from '../../src/data/additions';
import { SIDE_EFFECTS } from '../../src/data/sideeffects';
import { boxHeight, CIRCUITS, CIRCUITS_FOR } from '../../src/data/circuits';
import { REGULATORY, REGULATORY_CHECKED } from '../../src/data/regulatory';
import { plan, primaryTargetId } from '../../src/viewer/selection';
import { decode, defaultState, encode } from '../../src/state';
import { mniToAcpc, TEMPLATE_ACPC_LENGTH } from '../../src/data/acpc';

const src = loadSource();

describe('schema', () => {
  it('every content collection parses with zod', () => {
    expect(() => parseContent()).not.toThrow();
  });
  it('cross-references are consistent (refIds, structures, tracts, targets)', () => {
    expect(crossCheck(CONTENT)).toEqual([]);
  });
});

describe('references resolve', () => {
  const ids = new Set(CONTENT.references.map((r) => r.id));
  // every place the section cites a reference by its id
  const used = () => [
    ...CONTENT.indications.flatMap((i) => [...i.evidence.flatMap((e) => e.refIds), ...i.caveatRefIds]),
    ...CONTENT.symptoms.flatMap((s) => [...s.evidence.flatMap((e) => e.refIds), ...s.noteRefIds]),
    ...CONTENT.targets.flatMap((t) => [t.refId, ...t.moreRefIds]),
    ...CONTENT.structures.flatMap((s) => s.refIds),
    ...CONTENT.imaging.flatMap((m) => m.refIds),
    ...IMAGING_ASIDE.flatMap((a) => a.refIds),
    ...CALC_NOTE.preRefs, ...CALC_NOTE.midRefs,
    ...MANIFEST.structures.flatMap((s) => s.refIds),
    ...Object.values(SIDE_EFFECTS).flatMap((t) => [...t.items.flatMap((x) => x.refIds), ...(t.note?.refIds ?? [])]),
    ...Object.values(CIRCUITS).flatMap((c) => c.text.flatMap((t) => t.refIds)),
    ...Object.values(REGULATORY).flatMap((r) => [...r.rows.flatMap((x) => [...x.usRefIds, ...x.euRefIds]), ...(r.note?.refIds ?? [])]),
    ...Object.values(ADDITION_DESCRIPTIONS).flatMap((d) => d.refIds),
    ...Object.values(EPILEPSY_DESCRIPTIONS).flatMap((d) => d.refIds),
  ];
  it('every refId used anywhere resolves', () => {
    expect(used().filter((r) => !ids.has(r))).toEqual([]);
  });
  // The Sources page lists only references something cites: on 6 December 2026 the owner removed five that the
  // original teaching page had listed and nothing on the site cited (review of 30 November, R1 point 10). The one
  // kind listed without a citation is "Atlases and datasets": the sources the section's geometry is built from
  // (audit A-016), named by the manifest's datasets, not by a card.
  it('every reference is cited by something, apart from the atlases and datasets the geometry is built from', () => {
    const cited = new Set(used());
    const uncited = CONTENT.references.filter((r) => r.topic !== 'atlas' && !cited.has(r.id)).map((r) => r.id);
    expect(uncited).toEqual([]);
  });
});

// A-012: the regulatory status of each indication and target, US and EU
describe('regulatory status', () => {
  const row = (ind: string, targets: RegExp) => REGULATORY[ind].rows.find((r) => targets.test(r.targets))!;
  it('covers every indication, with the date checked', () => {
    for (const ind of CONTENT.indications) expect(REGULATORY[ind.id]?.rows.length, ind.id).toBeGreaterThan(0);
    expect(REGULATORY_CHECKED).toMatch(/^\d{1,2} [A-Z][a-z]+ 20\d\d$/);
    // (the dystonias share one entry, so the References table gives them one group)
    expect(REGULATORY.cdys).toBe(REGULATORY.gdys);
  });
  it('words what no approval names as the owner chose, and only that', () => {
    for (const [id, reg] of Object.entries(REGULATORY)) for (const r of reg.rows) {
      const not = r.us.startsWith('Not an approved');
      expect(not, `${id} ${r.targets}`).toBe(r.usShort === 'Not approved');
      if (not) expect(r.us, id).toMatch(/^Not an approved (indication|target): no FDA approval or exemption names /);
      else expect(r.usRefIds.filter((x) => x.startsWith('fda')).length, `${id} ${r.targets}`).toBeGreaterThan(0);
      // the EU side always cites the review it rests on
      expect(r.euRefIds, `${id} ${r.targets}`).toContain('amon2017');
    }
    for (const id of ['holmes', 'md', 'tard', 'ts', 'chorea']) expect(REGULATORY[id].rows.every((r) => r.us.startsWith('Not an approved indication')), id).toBe(true);
  });
  it('gives the FDA records’ years and scope', () => {
    expect(row('pd', /^STN or GPi/).us).toMatch(/advanced disease since 2002.*at least 4 years’ duration since 2015/);
    expect(row('et', /^Vim$/).us).toMatch(/since 1997 on one side/);
    expect(row('et', /^PSA/).usShort).toBe('Not approved');
    expect(row('gdys', /^GPi or STN/).us).toMatch(/^Humanitarian device exemption since 2003.*from age 7\. An exemption does not require effectiveness/);
    expect(row('gdys', /^GPi, both/).us).toMatch(/^Approved since November 2025.*from age 12/);
    expect(row('epi', /^ANT/).us).toMatch(/^Approved since 2018.*three or more antiepileptic drugs/);
    expect(row('epi', /^CM/).usShort).toBe('Not approved');
    expect(REGULATORY.epi.note!.text).toMatch(/^Responsive neurostimulation, a different device, is approved in the US since 2013/);
    expect(REGULATORY.epi.note!.refIds).toEqual(['fdarns', 'sun2014']);
    const cite = (id: string) => CONTENT.references.find((r) => r.id === id)!.citation;
    expect(cite('fda2025dys')).toMatch(/Decision 22 November 2025/);
    expect(cite('fda2003hde')).toMatch(/Humanitarian device exemption H020007.*Decision 15 April 2003/);
  });
});

// A-014: the circuits explained, with a schematic each
describe('circuits', () => {
  const drawn = new Set(MANIFEST.structures.map((s) => s.id));
  it('every indication has its circuit, every box and arrow links only drawn structures', () => {
    expect(Object.keys(CIRCUITS_FOR).sort()).toEqual(CONTENT.indications.map((i) => i.id).sort());
    for (const c of Object.values(CIRCUITS)) {
      const ids = new Set(c.nodes.map((n) => n.id));
      for (const n of c.nodes) for (const l of n.links) expect(drawn.has(l), `${c.id} ${n.id}: ${l}`).toBe(true);
      for (const e of c.edges) {
        expect(ids.has(e.from) && ids.has(e.to), `${c.id} ${e.name}`).toBe(true);
        for (const l of e.links ?? []) expect(drawn.has(l), `${c.id} ${e.name}: ${l}`).toBe(true);
      }
      // a box with no drawn structure is shown as not drawn (no colour of a structure)
      for (const n of c.nodes) if (!n.links.length) expect(n.token, `${c.id} ${n.id}`).toBeUndefined();
    }
  });
  it('a connection is marked excitatory or inhibitory only in the basal ganglia, whose signs the sources give', () => {
    for (const id of ['tremor', 'papez'] as const) expect(CIRCUITS[id].edges.every((e) => e.kind === 'plain'), id).toBe(true);
    const bg = Object.fromEntries(CIRCUITS.bg.edges.map((e) => [`${e.from}>${e.to}`, e.kind]));
    expect(bg).toMatchObject({ 'ctx>stn': 'excitatory', 'd1>gpi': 'inhibitory', 'd2>gpe': 'inhibitory', 'gpe>stn': 'inhibitory', 'stn>gpi': 'excitatory', 'gpi>thal': 'inhibitory', 'thal>ctx': 'plain' });
  });
  it('the schematics are laid out: boxes inside the drawing and apart, each arrow from the edge of one box to the edge of the other', () => {
    for (const c of Object.values(CIRCUITS)) {
      const box = Object.fromEntries(c.nodes.map((n) => [n.id, { x0: n.x, y0: n.y, x1: n.x + n.w, y1: n.y + boxHeight(n) }]));
      for (const b of Object.values(box)) expect(b.x0 >= 0 && b.y0 >= 0 && b.x1 <= c.width && b.y1 <= c.height, `${c.id} ${JSON.stringify(b)}`).toBe(true);
      const list = Object.entries(box);
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const [a, p] = list[i], [b, q] = list[j];
        expect(p.x1 <= q.x0 || q.x1 <= p.x0 || p.y1 <= q.y0 || q.y1 <= p.y0, `${c.id}: ${a} and ${b} overlap`).toBe(true);
      }
      const onEdge = (pt: number[], b: { x0: number; y0: number; x1: number; y1: number }) => {
        const [x, y] = pt, inX = x >= b.x0 - 1 && x <= b.x1 + 1, inY = y >= b.y0 - 1 && y <= b.y1 + 1;
        return inX && inY && (Math.abs(x - b.x0) <= 1 || Math.abs(x - b.x1) <= 1 || Math.abs(y - b.y0) <= 1 || Math.abs(y - b.y1) <= 1);
      };
      for (const e of c.edges) {
        const n = e.d.match(/-?\d+(\.\d+)?/g)!.map(Number);
        expect(onEdge(n.slice(0, 2), box[e.from]), `${c.id} ${e.from}>${e.to} starts on ${e.from}`).toBe(true);
        expect(onEdge(n.slice(-2), box[e.to]), `${c.id} ${e.from}>${e.to} ends on ${e.to}`).toBe(true);
      }
    }
  });
  it('the Vim, dentate, non-decussating DRTT and hyperdirect cards say what their sources do (A-014)', () => {
    const st = (id: string) => CONTENT.structures.find((s) => s.id === id)!;
    expect(st('vim').refIds).toContain('akram2018');
    expect(st('dentate').description).toMatch(/chief origin of the cerebellothalamic tract/);
    expect(st('dentate').refIds).toContain('gallay2008');
    expect(st('ndrtt').description).not.toBe(st('drtt').description);
    expect(st('hdp').description).toMatch(/ends mostly in the pre-SMA and SMA/);
    expect(CONTENT.indications.find((i) => i.id === 'pd')!.why).toMatch(/hyperdirect pathway \(cortex straight to the STN\)/);
  });
});

// A-013: what stimulation does when current reaches the structures around each target
describe('stimulation side effects', () => {
  const drawn = new Set(MANIFEST.structures.map((s) => s.id));
  it('are given for the STN, GPi, Vim and PSA, each linking only drawn landmarks and naming what is not drawn', () => {
    expect(Object.keys(SIDE_EFFECTS).sort()).toEqual(['gpi', 'psa', 'stn', 'vim']);
    for (const [t, se] of Object.entries(SIDE_EFFECTS)) {
      expect(drawn.has(t), t).toBe(true);
      expect(se.items.length, t).toBeGreaterThan(0);
      for (const x of se.items) {
        if (x.drawnId) expect(['cst', 'ml', 'optic_tract', 'rn', 'drtt'], `${t}: ${x.drawnId}`).toContain(x.drawnId);
        if (x.drawnId) expect(drawn.has(x.drawnId), x.drawnId).toBe(true);
        // a structure with no mesh in this section is said to be not drawn
        if (/hypothalamus|third-nerve|frontal eye field|sensory nuclei/.test(x.cause ?? '')) expect(x.cause, `${t}: ${x.effect}`).toMatch(/not drawn/);
      }
    }
  });
  it('quote Kim 2021’s Table 5 for the Vim and the PSA (93 patients)', () => {
    const text = (t: string) => SIDE_EFFECTS[t].items.map((x) => x.effect).join(' | ');
    expect(text('psa')).toMatch(/Gait disturbance .*: 14% of 93 patients with PSA stimulation, none with Vim/);
    expect(text('psa')).toMatch(/Paraesthesiae: 14%, against 6\.5%/);
    expect(text('psa')).toMatch(/Dysarthria: 4%, against 15%/);
    expect(text('vim')).toMatch(/Dysarthria: 15% of 93 patients with Vim stimulation, against 4%/);
    expect(SIDE_EFFECTS.psa.items.every((x) => x.refIds.includes('kim2021'))).toBe(true);
  });
  it('the landmarks’ cards say what current reaching them does', () => {
    const st = (id: string) => CONTENT.structures.find((s) => s.id === id)!;
    expect(st('cst').description).toMatch(/muscle contractions and strained or spastic dysarthria/);
    expect(st('ml').description).toMatch(/paraesthesiae on the opposite side during STN stimulation/);
    expect(st('optic_tract').description).toMatch(/phosphenes/);
    expect(st('rn').description).toMatch(/Third-nerve fibres \(not drawn\)/);
    for (const id of ['cst', 'ml', 'optic_tract', 'rn']) expect(st(id).refIds, id).toContain('koeglsperger2019');
  });
});

describe('ported verbatim from the attached dbs-targets.html', () => {
  it('keeps every reference and its topic; each citation rebuilt from its record, linked by DOI (audit A-015)', () => {
    const keys = Object.keys(src.R);
    // (all of them, less the five nothing on the site cited, removed by the owner on 6 December 2026)
    const REMOVED_UNCITED = ['meta2014', 'williams2014', 'brainsci2025', 'fmri2026', 'bmjno'];
    expect(REMOVED_UNCITED.every((k) => keys.includes(k))).toBe(true);
    expect(CONTENT_REFERENCE_IDS.sort()).toEqual(keys.filter((k) => !REMOVED_UNCITED.includes(k)).sort());
    // (no record with a DOI: meeting abstracts on the congress site, the FDA approval, the trial registration, slides)
    const NO_DOI = new Set(['mds2024', 'sid', 'fda2025', 'nct', 'calgary']);
    for (const k of keys.filter((k) => !REMOVED_UNCITED.includes(k))) {
      const r = CONTENT.references.find((x) => x.id === k)!;
      expect(r.topic, k).toBe(src.R[k].g);
      if (NO_DOI.has(k)) { expect(r.citation, k).not.toMatch(/doi:/); continue; }
      const doi = /doi:(\S+?)\.?$/.exec(r.citation.replace(/ (Meeting abstract|$).*$/, ''))?.[1] ?? /doi:(10\.\S+?)\. /.exec(r.citation)?.[1];
      expect(doi, k).toBeTruthy();
      expect(r.url, k).toBe(`https://doi.org/${doi}`);
      // authors first, then a year
      expect(r.citation, k).toMatch(/^[A-ZÀ-ža-z' -]+ [A-Z]{1,3}[,.]/);
      expect(r.citation, k).toMatch(/(19|20)\d\d/);
    }
    // the two that had pointed to other papers (the meeting abstract a claim had rested on, A-004, was removed on
    // 6 December 2026 with four other references nothing cited)
    expect(CONTENT.references.find((x) => x.id === 'barbe2018')!.citation).toMatch(/^Barbe MT.*randomized, double-blind, crossover trial/);
    expect(CONTENT.references.find((x) => x.id === 'barrow')!.citation).toMatch(/^Wakim AA/);
  });
  it('lists only the datasets this section is built from (audit A-016)', () => {
    const atlas = CONTENT.references.filter((r) => r.topic === 'atlas').map((r) => r.id);
    expect(atlas.length).toBeGreaterThan(15);
    expect(atlas.length).toBeLessThan(30);
    expect(atlas).toEqual(expect.arrayContaining(['ewert2018', 'krauth2010', 'middlebrooks2020', 'elias2021']));
  });
  // review of 3–4 Nov 2026, C8: "No level I studies exist" no longer holds (Gruber 2018, a sham-controlled RCT);
  // site audit, A-001 (November 2026): stimulation-induced dyskinesia arose in the dorsal GPi and GPe (Tsuboi 2021),
  // not "from GPi linked to lenticular-fasciculus connectivity" as the original read its conference abstract;
  // A-002: Hollunder 2024's dystonia and Tourette maps come from subthalamic DBS (full text), not the views' targets;
  // B2: statements their citation did not support (A-004, A-006 to A-011), each checked against its source
  type Ev = { claim: string; refIds: string[] };
  // the audit's A-020: four statements stronger than their sources (Wiggerts 2026: matched, not randomised controls;
  // Horn 2022, full text: 46 of its 80 patients had cervical dystonia; Wang 2020: the Vim and the GPi most often)
  const CORRECTED: Record<string, { caveat?: string; caveatRefIds?: string[]; addEvidence?: Ev[]; replaceEvidence?: Record<string, Ev>; alternatives?: string; why?: string; howToChoose?: string; target?: string; imaging?: string }> = {
    pd: {
      imaging: 'STN on T2w, SWI, QSM or T2-FLAIR; GPi on FGATIR or PDw. Patient-specific 7T tractography of the motor STN improved motor outcome against matched controls (102 against 118 patients; not randomised).',
      // (A-014: the hyperdirect pathway defined where it is first named)
      why: 'Benefit follows the hyperdirect pathway (cortex straight to the STN) from SMA and M1 into the supero-lateral STN. Each cardinal sign maps to its own tracts: tremor to M1 and cerebellum, bradykinesia to SMA, rigidity to premotor cortex, axial signs to SMA and brainstem.',
      alternatives: 'Posterolateral GPi. Combined STN and SNr stimulation for freezing of gait is investigational: its trials were negative on their primary outcomes.',
      replaceEvidence: {
        'GPi improved ON-medication disability more; STN allowed larger levodopa reduction':
          { claim: 'Motor function and on-medication activities of daily living improved equally; STN allowed more medication reduction, GPi gave more relief of psychiatric symptoms (6 trials, 563 patients)', refIds: ['liu2014'] },
        'Combined STN plus SNr may help freezing, with mixed results':
          { claim: 'Combined STN and SNr stimulation for freezing of gait is investigational: the trials were negative on their primary outcomes', refIds: ['weiss2013', 'artusi2025', 'mds2024'] },
        'Stimulation-induced dyskinesia from GPi linked to lenticular-fasciculus connectivity':
          { claim: 'Stimulation-induced dyskinesia after pallidal DBS arose from contacts in the dorsal GPi and GPe (20 of 68 patients)', refIds: ['tsuboi2021'] },
      },
    },
    holmes: { target: 'Vim, or GPi; Vim with PSA in a few cases.' },
    cdys: {
      replaceEvidence: {
        'Striatopallidofugal axis linked to optimal cervical outcomes in 80 patients':
          { claim: 'Striatopallidofugal axis linked to optimal cervical outcomes (46 patients with cervical dystonia, in a cohort of 80)', refIds: ['horn2022'] },
      },
    },
    et: {
      replaceEvidence: {
        'Direct MRgFUS targeting on FGATIR with dentate, lemniscal and capsular tracts':
          { claim: 'FGATIR-guided direct MRgFUS targeting (64 patients against 52 targeted indirectly, retrospective; a preprint): fewer sonications, smaller lesions impinging less on the internal capsule and medial lemniscus, similar tremor relief', refIds: ['mrgfus2025'] },
      },
    },
    fhd: {
      why: 'Voa, with the anterior edge of Vop, receives pallidal input; most of Vop receives cerebellar input, like the Vim (nomenclatures differ). Lesioning or stimulating the Vo complex can give long-term remission of task-specific hand dystonia.',
      replaceEvidence: {
        'MRgFUS Vo thalamotomy is feasible':
          { claim: 'In an open-label pilot study of 10 patients, MRgFUS Vo thalamotomy improved focal hand dystonia at 12 months; three had symptoms return by 3 months, one had mild dysarthria at 12 months', refIds: ['horisawa2021'] },
      },
    },
    gdys: {
      why: 'The best stimulation volume sits in posteroventral GPi and extends into subpallidal white matter. In generalized dystonia, benefit followed the pallidothalamic bundles.',
      howToChoose: 'Up to 25% of selected patients do not respond. Outcome followed where the stimulated volume lay, not the electrode’s position alone.',
      replaceEvidence: {
        'Dystonia response maps to sensorimotor-connected circuits':
          { claim: 'From subthalamic DBS (the alternative target), in 56 patients with dystonia of several forms: the benefit followed connections with sensorimotor cortex (S1 and M1)', refIds: ['hollunder2024'] },
      },
    },
    ts: {
      replaceEvidence: {
        'Tourette response maps to M1-connected circuits':
          { claim: 'From subthalamic DBS, not these targets: in 14 patients, the benefit followed connections with M1 and the SMA', refIds: ['hollunder2024'] },
      },
    },
    tard: {
      caveat: 'Mostly uncontrolled series. The one randomized, sham-controlled trial did not reach its primary endpoint (most likely, its authors judge, because recruitment was incomplete); its secondary endpoints and open extension favoured stimulation.',
      caveatRefIds: ['macerollo2018', 'gruber2018'],
      addEvidence: [{ claim: 'One randomized, sham-controlled trial (delayed start, 25 patients): the primary endpoint, the difference in BFMDRS change between active and sham stimulation at 3 months, was not significant (22.8 % against 12.0 %; recruitment incomplete); with both groups stimulated, a blinded 41.5 % improvement by 6 months', refIds: ['gruber2018'] }],
    },
  };
  it('keeps every indication text and evidence claim', () => {
    // the original indications, in order, plus the researched epilepsy addition
    expect(CONTENT.indications.map((i) => i.id)).toEqual([...src.IND.map((i) => i.id), 'epi']);
    for (const o of src.IND) {
      const n = CONTENT.indications.find((i) => i.id === o.id)!;
      expect(n.label).toBe(o.label);
      expect(n.name).toBe(o.title);
      expect(n.accent).toBe(o.accent);
      expect(n.target).toBe(CORRECTED[o.id]?.target ?? o.target);
      // (corrected after review, each against its source: the original's wording no longer holds)
      const fx = CORRECTED[o.id];
      expect(n.alternatives).toBe(fx?.alternatives ?? o.alt);
      expect(n.why).toBe(fx?.why ?? o.why);
      expect(n.howToChoose).toBe(fx?.howToChoose ?? o.choose);
      expect(n.imaging).toBe(CORRECTED[o.id]?.imaging ?? o.imaging);
      // (corrected after review, each against its source: the original's wording no longer holds)
      const fix = CORRECTED[o.id];
      expect(n.caveat).toBe(fix?.caveat ?? o.caveat);
      expect(n.caveatRefIds).toEqual(fix?.caveatRefIds ?? o.cref);
      expect(n.evidence).toEqual([...o.ev.map((e) => fix?.replaceEvidence?.[e[0]] ?? { claim: e[0], refIds: e.slice(1) }), ...(fix?.addEvidence ?? [])]);
    }
  });
  it('maps every schematic node of an indication to a 3D structure', () => {
    const map: Record<string, string[]> = {
      stn: ['stn'], gpi: ['gpi'], snr: ['snr'], ppn: ['ppn'], vim: ['vim'], psa: ['psa'], vo: ['vo'], cm: ['cm'],
      den: ['dentate'], str: ['putamen', 'caudate'], premotor: ['pmd', 'pmv'], sma: ['sma'], m1: ['m1'], s1: ['s1'],
    };
    for (const o of src.IND) {
      const n = CONTENT.indications.find((i) => i.id === o.id)!;
      // a node the indication leaves out on purpose (omit: Parkinson's without the PPN) counts as decided
      const all = new Set([...n.primaryTargets, ...n.alternativeTargets, ...n.contextStructures, ...n.corticalAreas, ...n.omit]);
      for (const node of [...o.nodes.primary, ...o.nodes.alt, ...o.nodes.context]) {
        expect(map[node].some((id) => all.has(id)), `${o.id}: ${node}`).toBe(true);
      }
      for (const node of o.nodes.primary) expect(map[node].some((id) => n.primaryTargets.includes(id)), `${o.id} primary ${node}`).toBe(true);
      // (B2, A-011: the SNr, an alternative in the original, is drawn as investigational context, the owner's choice)
      const DEMOTED: Record<string, string[]> = { pd: ['snr'] };
      for (const node of o.nodes.alt) {
        const where = DEMOTED[o.id]?.includes(node) ? n.contextStructures : n.alternativeTargets;
        expect(map[node].some((id) => where.includes(id)), `${o.id} alt ${node}`).toBe(true);
      }
    }
  });
  it('keeps imaging cards verbatim, but for what B2 corrected against the sources', () => {
    // (B2, A-008/A-009: SWI's note to what the protocol study rated; the pyramidal tract and lemniscus as the Vim's
    // borders, Sammartino 2016; Voa pallidal, most of Vop cerebellar, Ilinsky 2018)
    const IMG_FIX: Record<string, { tract?: string; refIds?: string[]; seq?: Record<string, string> }> = {
      // (A-020: Wiggerts 2026's controls were matched, not randomised)
      stn: { seq: { SWI: 'Most versions rated highest for STN; near-isotropic voxels rated better' },
        tract: 'The hyperdirect pathway to M1 and SMA defines the motor STN. Patient-specific 7T tractography of it improved motor outcome against matched controls (102 against 118 patients; not randomised).' },
      vim: { tract: 'DRTT, with the pyramidal tract and medial lemniscus as the Vim’s lateral and posterior borders.', refIds: ['protocol2025', 'jns2021', 'sammartino2016', 'vimma2026', 'barrow'] },
      vo: { tract: 'Voa receives pallidal output through the pallidothalamic bundles; most of Vop receives cerebellar input.', refIds: ['vocoords', 'ilinsky2018', 'shimizu2018'] },
    };
    expect(CONTENT.imaging.map((m) => m.id)).toEqual([...src.IMG.map((m) => m.id), 'ant']);
    for (const o of src.IMG) {
      const n = CONTENT.imaging.find((m) => m.id === o.id)!;
      const fx = IMG_FIX[o.id];
      expect([n.label, n.title, n.accent, n.tract, n.note]).toEqual([o.label, o.title, o.accent, fx?.tract ?? o.tract, o.note]);
      expect(n.sequences).toEqual(o.seq.map(([name, note]) => ({ name, note: fx?.seq?.[name] ?? note })));
      expect(n.noSequences).toBe(o.noseq);
      expect(n.refIds).toEqual(fx?.refIds ?? o.refs);
    }
  });
  it('symptom summaries, notes and claims quote existing content or are labelled stand-ins', () => {
    const corpus = src.html;
    const epiClaims = new Set(EPILEPSY_INDICATION.evidence.map((e) => e.claim));
    // views rebuilt or added in the site audit's review, each claim checked against these sources (A-001: Tsuboi 2021,
    // D'Souza 2026, Krack 1998 and Katayama 2006 as their abstracts, the conference abstract, Fan 2020 and Aquino 2019 in full)
    const REVIEWED: Record<string, string[]> = {
      // (A-020: the cervical claim to Horn 2022's full text, 46 of 80 with cervical dystonia)
      'cdys-cervical': ['horn2022'],
      // (B2, A-011: the SNr's claim reworded as investigational, the same three sources)
      'pd-axial': ['rajamani2024', 'weiss2013', 'artusi2025', 'mds2024'],
      'pd-dyskinesia': ['tsuboi2021', 'sid', 'dsouza2026'],
      'pd-lid': ['fan2020', 'krack1998', 'dsouza2026', 'aquino2019', 'katayama2006'],
    };
    for (const s of CONTENT.symptoms) for (const e of s.evidence) {
      const ok = s.indicationId === 'epi' ? epiClaims.has(e.claim)
        : corpus.includes(e.claim) || (!!REVIEWED[s.id] && e.refIds.every((r) => REVIEWED[s.id].includes(r)));
      expect(ok, `${s.id}: ${e.claim}`).toBe(true);
    }
  });
  it('shows stimulation-induced dyskinesia where Tsuboi 2021 found it, as a side effect with no target (audit A-001)', () => {
    const s = CONTENT.symptoms.find((x) => x.id === 'pd-dyskinesia')!;
    expect(s.name).toBe('Stimulation-induced dyskinesia');
    expect(s.structures).toEqual(['gpi', 'gpe']);
    expect(s.tracts).toEqual([]);                  // (the ansa lenticularis was drawn as a dyskinesia tract; its source says the opposite)
    expect(s.targetId).toBeNull();
    expect(s.summary).toMatch(/dorsal GPi and GPe/);
    expect(s.evidence[0].refIds).toEqual(['tsuboi2021']);
    expect(CONTENT.references.find((r) => r.id === 'tsuboi2021')!.citation).toMatch(/abstract/);
    // (the lenticular fasciculus's card no longer carries the conference abstract's claim)
    expect(CONTENT.structures.find((x) => x.id === 'lf')!.refIds).not.toContain('sid');
  });
  it('shows where DBS relieves levodopa-induced dyskinesia, from GPi and from above the STN, with no target (audit A-001)', () => {
    const s = CONTENT.symptoms.find((x) => x.id === 'pd-lid')!;
    expect(s.name).toBe('Levodopa-induced dyskinesia');
    const pd = CONTENT.indications.find((i) => i.id === 'pd')!;
    // (beside the view of the dyskinesia stimulation induces: the same pallidum, ventral against dorsal)
    expect(pd.symptomIds.slice(-2)).toEqual(['pd-lid', 'pd-dyskinesia']);
    expect(s.structures).toEqual(['gpi', 'stn']);
    expect(s.tracts).toEqual(['al', 'lf']);        // beneath the GPi (D'Souza 2026), above the STN (Aquino 2019)
    expect(s.corticalAreas).toEqual([]);           // SMA and premotor synchrony went with worse outcomes
    expect(s.targetId).toBeNull();                 // the sweet spot's abstract gives no coordinates
    expect(s.summary).toMatch(/ventral posterior GPi/);
    expect(s.evidence.flatMap((e) => e.refIds)).toContain('fan2020');
    for (const id of ['krack1998', 'dsouza2026', 'katayama2006'])
      expect(CONTENT.references.find((r) => r.id === id)!.citation, id).toMatch(/abstract: the full text is not open access/);
    expect(CONTENT.symptoms.find((x) => x.id === 'pd-dyskinesia')!.evidence.at(-1)!.refIds).toEqual(['dsouza2026']);
  });
  it('shows Hollunder 2024\u2019s dystonia maps with the STN and not its Tourette maps, all named as STN DBS (audit A-002)', () => {
    const ind = (id: string) => CONTENT.indications.find((i) => i.id === id)!;
    const man = (id: string) => MANIFEST.structures.find((s) => s.id === id)!;
    // every Hollunder 2024 map comes from subthalamic DBS: named so, in the STN's colour
    for (const id of ['ss_dyt', 'sw_dyt', 'ss_ts', 'sw_ts']) {
      expect(man(id).name, id).toMatch(/, STN DBS \(Hollunder 2024\)$/);
      expect(man(id).colour.token, id).toBe('stn');
      expect(CONTENT.structures.find((s) => s.id === id)!.description, id).toMatch(/subthalamic DBS/);
    }
    // generalized dystonia: with the STN, the alternative target, in the alternative look
    const g = ind('gdys');
    expect(g.alternativeTargets).toContain('stn');
    expect(g.keyTracts).not.toContain('sw_dyt');
    expect(g.alternativeTracts).toEqual(['sw_dyt']);
    expect(g.extraVolumes).not.toContain('ss_dyt');
    expect(g.alternativeVolumes).toEqual(['ss_dyt']);
    const pg = plan('gdys', null, true);
    expect(pg.looks.get('ss_dyt')).toBe('alt');
    expect(pg.tracts.get('sw_dyt')).toBe('alt');
    // Tourette: not drawn, the Tics card says why
    const ts = ind('ts');
    expect([...ts.keyTracts, ...ts.alternativeTracts, ...ts.extraVolumes, ...ts.alternativeVolumes]).toEqual([]);
    for (const s of CONTENT.symptoms.filter((x) => x.indicationId === 'ts')) expect(s.tracts, s.id).toEqual([]);
    for (const sym of [null, 'ts-tics', 'ts-ocb']) {
      const pt = plan('ts', sym, true);
      expect(pt.tracts.has('sw_ts'), String(sym)).toBe(false);
      expect(['hidden', undefined]).toContain(pt.looks.get('ss_ts'));
    }
    expect(CONTENT.symptoms.find((x) => x.id === 'ts-tics')!.note).toMatch(/subthalamic DBS in 14 patients/);
  });
  it('says which markers are centroids, and puts published targets and printed peaks where the papers print them (audit A-003)', () => {
    const tg = (id: string) => CONTENT.targets.find((t) => t.id === id)!;
    const ind = (id: string) => CONTENT.indications.find((i) => i.id === id)!;
    for (const t of CONTENT.targets.filter((x) => x.kind === 'atlasCoordinate')) expect(t.label, t.id).toMatch(/centroid/);
    // the printed AC-PC targets come back out of the template's frame as printed, the left side mirrored
    const printed: Record<string, [number, number, number]> = {
      't-pub-vo': [13.5, -2, 1], 't-pub-ant-mtt': [6.2, 3.8, 8.7], 't-pub-vim': [15, -0.25 * TEMPLATE_ACPC_LENGTH, 0],
    };
    for (const [id, a] of Object.entries(printed)) {
      expect(tg(id).kind, id).toBe('publishedTarget');
      mniToAcpc(tg(id).mni.right).forEach((v, k) => expect(v, `${id} R ${k}`).toBeCloseTo(a[k], 6));
      mniToAcpc(tg(id).mni.left).forEach((v, k) => expect(v, `${id} L ${k}`).toBeCloseTo(k === 0 ? -a[k] : a[k], 6));
    }
    expect(tg('t-pub-vo').moreRefIds).toEqual(['horisawa2019']);
    // the views and the lead use them
    expect(ind('fhd').targetMarkers).toEqual(['t-pub-vo']);
    expect(CONTENT.symptoms.find((s) => s.indicationId === 'fhd')!.targetId).toBe('t-pub-vo');
    expect(ind('epi').targetMarkers).toEqual(['t-pub-ant-mtt']);
    expect(ind('holmes').targetMarkers[0]).toBe('t-pub-vim');
    expect(ind('md').alternativeMarkers).toEqual(['t-pub-vim']);
    expect(primaryTargetId('fhd', null)).toBe('t-pub-vo');
    // Horn 2022's printed peaks, mirrored
    expect(tg('t-ss-gen').mni.right).toEqual([21.1, -9.1, -0.14]);
    expect(tg('t-ss-gen').mni.left).toEqual([-21.1, -9.1, -0.14]);
    expect(tg('t-ss-cerv').mni.right).toEqual([20.4, -12.4, -5.2]);
    // the tremor hotspot kept, its card saying where it lies
    expect(tg('t-ss-tremor').note).toMatch(/outside it on the right.*Guiot/);
  });
  it('keeps the calculator logic and text', () => {
    expect(src.html).toContain(CALC_LEDE);
    expect(src.html).toContain('lat:half + 11.5');
    expect(validate(25, 6)).toBeNull();
    expect(validate(10, 6)).toMatch(/AC–PC length/);
    expect(validate(25, 30)).toMatch(/third-ventricle/);
    const r = rows(25, 6);
    expect(r.map((x) => [x.k, x.lat, x.ap, x.z])).toEqual([['STN', 12, -3.5, -4.5], ['GPi', 20, 2.5, -4.5], ['Vim', 14.5, -6.25, 0]]);
    expect(r[2].apR).toBe('4.2–6.3 anterior to PC (2/12 to 3/12 of AC–PC)');  // (B2, A-010: the range printed)
    expect(words(r[0], 'Left')).toBe('12.0 mm left of midline, 3.5 mm behind the MCP, 4.5 mm below the AC–PC plane.');
    expect(signed(r[1], 'Left')).toEqual([-20, 2.5, -4.5]);
    expect(fmt(-3.26)).toBe('−3.3');
    // (the size rounded, then signed: the original's Math.round gave −3.2 for −3.25 beside 3.3 for 3.25, and the Vim −6.2
    // beside 6.3 at the defaults: the audit's A-022)
    expect(fmt(-3.25)).toBe('−3.3');
    expect(fmt(3.25)).toBe('3.3');
    expect(fmt(-0.04)).toBe('0.0');
    expect(fmt(r[2].ap)).toBe('−6.3');
  });
});

describe('manifest', () => {
  it('every referenced structure or tract exists in the manifest and on disk', () => {
    const ids = new Set(MANIFEST.structures.map((s) => s.id));
    const refd = [
      ...CONTENT.indications.flatMap((i) => [...i.primaryTargets, ...i.alternativeTargets, ...i.contextStructures, ...i.keyTracts, ...i.alternativeTracts, ...i.corticalAreas]),
      ...CONTENT.symptoms.flatMap((s) => [...s.structures, ...s.alternativeStructures, ...s.contextStructures, ...s.tracts, ...s.corticalAreas]),
      ...CONTENT.targets.map((t) => t.structureId),
    ];
    expect(refd.filter((r) => !ids.has(r))).toEqual([]);
    for (const s of MANIFEST.structures) {
      const p = new URL(`../../public/${s.file}`, import.meta.url);
      expect(existsSync(p), s.file).toBe(true);
      expect(statSync(p).size, s.file).toBe(s.bytes);
    }
    for (const v of Object.values(MANIFEST.volumes)) expect(existsSync(new URL(`../../public/${v.file}`, import.meta.url)), v.file).toBe(true);
  });
  it('every structure carries source, licence and citation', () => {
    for (const s of MANIFEST.structures) {
      expect(s.source.length, s.id).toBeGreaterThan(3);
      expect(s.licence, s.id).toMatch(/GPL|McGill/);
      // (the citation text itself, for the attribution and the credits, not only an in-app reference id)
      expect(s.citation.length, s.id).toBeGreaterThan(0);
    }
  });
  it('bilateral centroids are on the correct side (RAS)', () => {
    for (const s of MANIFEST.structures) {
      if (!s.centroid) continue;
      expect(s.centroid.L[0], s.id).toBeLessThan(0);
      expect(s.centroid.R[0], s.id).toBeGreaterThan(0);
    }
  });
});

describe('targets', () => {
  it('every target has a source and a kind; a typed coordinate only where a paper prints it, which its method names', () => {
    for (const t of CONTENT.targets) {
      expect(['sweetSpot', 'publishedTarget', 'atlasCoordinate']).toContain(t.kind);
      expect(t.method.length).toBeGreaterThan(20);
      expect(t.mni.left[0]).toBeLessThan(0);
      expect(t.mni.right[0]).toBeGreaterThan(0);
      // computed points come from the pipeline; printed ones (published targets, Horn 2022's peaks) name their paper
      if (t.kind === 'atlasCoordinate') expect(t.coordKey, t.id).toBeTruthy();
      if (!t.coordKey) expect(t.method, t.id).toMatch(/Shimizu|Schaper|Sammartino|Horn 2022/);
    }
  });
  it('sweet-spot markers sit inside or near their published map region', () => {
    for (const t of CONTENT.targets.filter((x) => x.kind === 'sweetSpot')) {
      const m = MANIFEST.structures.find((s) => s.id === t.structureId)!;
      const d = Math.hypot(...t.mni.left.map((v, i) => v - m.centroid!.L[i]));
      // a computed marker is the centroid of the same map; a printed peak (Horn 2022) lies within 1 to 2.5 mm of the
      // map's maximum, and 4 to 5 mm from the largest region's centroid
      expect(d, t.id).toBeLessThan(t.coordKey ? 0.01 : 6);
    }
  });
});

describe('epilepsy (researched addition)', () => {
  const epiIds = new Set(EPILEPSY_REFERENCES.map((r) => r.id));
  it('is cited only with its own verified references and dataset citations', () => {
    const ind = CONTENT.indications.find((i) => i.id === 'epi')!;
    const used = [
      ...ind.evidence.flatMap((e) => e.refIds), ...ind.caveatRefIds,
      ...CONTENT.symptoms.filter((s) => s.indicationId === 'epi').flatMap((s) => [...s.evidence.flatMap((e) => e.refIds), ...s.noteRefIds]),
      ...CONTENT.imaging.filter((m) => m.id === 'ant').flatMap((m) => m.refIds),
    ];
    expect(used.filter((r) => !epiIds.has(r))).toEqual([]);
    for (const r of EPILEPSY_REFERENCES) {
      expect(r.topic).toBe('epi');
      expect(r.url).toMatch(/^https:\/\/doi\.org\/10\./);
      expect(r.citation).toContain(r.url.replace('https://doi.org/', 'doi:'));
    }
  });
  it('does not change any reference from the original page', () => {
    for (const k of Object.keys(src.R)) expect(epiIds.has(k), k).toBe(false);
  });
  it('places the ANT, its MTT junction and the CM where independent atlases put them', () => {
    const m = (id: string) => MANIFEST.structures.find((s) => s.id === id)!;
    const ant = m('ant').centroid!, cm = m('cm').centroid!, hip = m('hippocampus').centroid!;
    // ANT anterior and superior to CM; hippocampus far lateral and inferior (RAS)
    for (const side of ['L', 'R'] as const) {
      expect(ant[side][1]).toBeGreaterThan(cm[side][1]);
      expect(ant[side][2]).toBeGreaterThan(cm[side][2]);
      expect(Math.abs(hip[side][0])).toBeGreaterThan(Math.abs(ant[side][0]) + 10);
      expect(hip[side][2]).toBeLessThan(ant[side][2]);
    }
    // (Schaper 2020's printed junction since the site audit's A-003; it had been where the drawn tract meets the drawn ANT)
    const j = CONTENT.targets.find((t) => t.id === 't-pub-ant-mtt')!;
    expect(j.kind).toBe('publishedTarget');
    // junction lies below the ANT centroid (the tract enters the ANT from below)
    expect(j.mni.left[2]).toBeLessThan(ant.L[2]);
  });
});

describe('Parkinson\'s view: the STN whole or as zones; the PPN and the optic tract left out', () => {
  it('draws the nucleus whole by default and the zones when asked, and never the PPN or the optic tract', () => {
    // the app's default is the whole nucleus; old links' "stn=w" still reads as whole, "stn=z" asks for the zones
    expect(defaultState().stn).toBe('whole');
    expect(encode(defaultState())).not.toContain('stn=');
    expect(decode('#/atlas?i=pd&stn=w').stn).toBe('whole');
    expect(decode('#/atlas?i=pd&stn=z').stn).toBe('zones');
    expect(encode({ ...defaultState(), stn: 'zones' })).toContain('stn=z');
    const z = plan('pd', null, true);
    expect(z.looks.get('stn_motor')).toBe('primary');
    const w = plan('pd', null, true, true);
    expect(w.looks.get('stn')).toBe('primary');
    for (const id of ['stn_motor', 'stn_assoc', 'stn_limbic']) expect(w.looks.get(id), id).toBe('hidden');
    for (const p of [z, w, plan('pd', 'pd-axial', true)]) for (const id of ['ppn', 'optic_tract']) expect(p.looks.get(id), id).toBe('hidden');
    // so no Parkinson's card may say the PPN stands for anything in its view
    for (const sy of CONTENT.symptoms.filter((x) => x.indicationId === 'pd')) expect(`${sy.summary} ${sy.note ?? ''}`, sy.id).not.toMatch(/PPN|pedunculopontine/i);
    // other indications keep the optic tract as a GPi landmark
    const gpiInd = CONTENT.indications.find((i) => i.id !== 'pd' && [...i.primaryTargets, ...i.alternativeTargets].some((t) => t === 'gpi' || t === 'gpi_sm'))!;
    expect(plan(gpiInd.id, null, true).looks.get('optic_tract'), gpiInd.id).toBe('context');
  });
});

describe('optic tract (GPi landmark, researched addition)', () => {
  it('sits beneath the GPi on both sides', () => {
    const m = (id: string) => MANIFEST.structures.find((s) => s.id === id)!;
    for (const side of ['L', 'R'] as const) {
      expect(m('optic_tract').centroid![side][2]).toBeLessThan(m('gpi').centroid![side][2] - 5);
      expect(Math.sign(m('optic_tract').centroid![side][0])).toBe(side === 'L' ? -1 : 1);
    }
  });
  it('appears as a landmark whenever GPi is a target or alternative (unless the indication leaves it out), and only then', () => {
    for (const ind of CONTENT.indications) {
      const p = plan(ind.id, null, true);
      const gpi = [...ind.primaryTargets, ...ind.alternativeTargets].some((t) => t === 'gpi' || t === 'gpi_sm') && !ind.omit.includes('optic_tract');
      expect(p.looks.get('optic_tract') === 'context', ind.id).toBe(gpi);
      expect(plan(ind.id, null, false).looks.get('optic_tract'), ind.id).not.toBe('context');
    }
  });
  it('uses only its own verified references, distinct from the original ones', () => {
    const ids = ADDITION_REFERENCES.map((r) => r.id);
    for (const id of ids) expect(Object.keys(src.R)).not.toContain(id);
    const desc = CONTENT.structures.find((s) => s.id === 'optic_tract')!;
    expect(desc.description).toMatch(/optic tract/i);
    for (const r of desc.refIds.filter((r) => CONTENT.references.find((x) => x.id === r)?.topic !== 'atlas')) expect(ids).toContain(r);
  });
});

describe('red nucleus (STN landmark, researched addition)', () => {
  it('appears as a landmark whenever STN is a target or alternative, and only then', () => {
    for (const ind of CONTENT.indications) {
      const stn = [...ind.primaryTargets, ...ind.alternativeTargets].some((t) => t === 'stn' || t === 'stn_motor');
      expect(plan(ind.id, null, true).looks.get('rn') === 'context', ind.id).toBe(stn);
      expect(plan(ind.id, null, false).looks.get('rn'), ind.id).not.toBe('context');
    }
  });
  it('card cites only verified addition references, including the dissenting study', () => {
    const d = CONTENT.structures.find((s) => s.id === 'rn')!;
    const ids = ADDITION_REFERENCES.map((r) => r.id);
    expect(d.refIds).toEqual(expect.arrayContaining(['bejjani2000', 'andradesouza2005', 'danish2006']));
    for (const r of d.refIds.filter((r) => CONTENT.references.find((x) => x.id === r)?.topic !== 'atlas')) expect(ids).toContain(r);
  });
  it('lies posteromedial to the STN (RAS), as in the sources', () => {
    const m = (id: string) => MANIFEST.structures.find((s) => s.id === id)!.centroid!;
    for (const side of ['L', 'R'] as const) {
      expect(Math.abs(m('rn')[side][0])).toBeLessThan(Math.abs(m('stn')[side][0]));
      expect(m('rn')[side][1]).toBeLessThan(m('stn')[side][1]);
    }
  });
});

describe('STN non-motor zones', () => {
  it('are shown as context whenever the motor STN is the target', () => {
    for (const [ind, sym] of [['pd', null], ['pd', 'pd-tremor'], ['pd', 'pd-axial']] as const) {
      const p = plan(ind, sym, true);
      expect(p.looks.get('stn_motor')).toBe('primary');
      expect(p.looks.get('stn_assoc')).toBe('context');
      expect(p.looks.get('stn_limbic')).toBe('context');
    }
    // not in views where the STN is only an alternative
    expect(plan('gdys', null, true).looks.get('stn_assoc')).toBe('hidden');
  });
  it('lie anterior and medial to the motor zone (DISTAL)', () => {
    const c = (id: string) => MANIFEST.structures.find((s) => s.id === id)!.centroid!;
    for (const side of ['L', 'R'] as const) for (const z of ['stn_assoc', 'stn_limbic']) {
      expect(c(z)[side][1]).toBeGreaterThan(c('stn_motor')[side][1]);
      expect(Math.abs(c(z)[side][0])).toBeLessThan(Math.abs(c('stn_motor')[side][0]));
    }
  });
});

describe('Human Connectome Project terms', () => {
  it('flags the HCP-derived tracts and carries the required acknowledgement', () => {
    const conf = MANIFEST.structures.filter((s) => s.hcp === 'confirmed').map((s) => s.id).sort();
    expect(conf).toEqual(['cst', 'ml', 'sw_dyt', 'sw_pd', 'sw_pd_m1', 'sw_pd_pm', 'sw_pd_sma', 'sw_ts']);
    expect(MANIFEST.hcpAcknowledgement).toMatch(/^Data were provided \[in part\] by the Human Connectome Project, WU-Minn Consortium \(Principal Investigators: David Van Essen and Kamil Ugurbil; 1U54MH091657\)/);
    expect(MANIFEST.datasets.hcp.citation.length).toBe(3);
  });
  it('NOTICE and ATTRIBUTION.md include the acknowledgement', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['../../NOTICE', '../../ATTRIBUTION.md'])
      expect(readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\s+/g, ' ')).toContain(MANIFEST.hcpAcknowledgement);
  });
});
