import { describe, expect, it } from 'vitest';
import { BS, BS_MANIFEST, BS_REF, BS_REFS, crossCheckBs, kindOf, MEASURED, nervesOf, notesOf, nucleiOf, ofKind, OWN_TRACTS, TRACT_FIT, ZONE_GEOM, ZONE_TEXT } from '../../src/brainstem';
import { DRAWN, HCP_ATLAS, NOT_DRAWN, NUCLEI_LEVEL, NUCLEI_NOT_MODELLED, NUCLEUS_SUMMARY, SHARED_NUCLEI, TRACT_TEXT } from '../../src/brainstem/content';
import { BS_GROUPS } from '../../src/brainstem/groups';
import { WM_DRAWN } from '../../src/tracts/drawn';
import { WM } from '../../src/tracts';
import { BsReferenceSchema } from '../../src/brainstem/schema';
import { bsPlan, bsScene, liesInside } from '../../src/brainstem/scene';
import { decodeBs, defaultBsState, encodeBs } from '../../src/brainstem/state';
import { SECTIONS } from '../../src/brand';
import { insideMask, lineCrossings, meshSoup, nodeMeans, outlinesAt } from './glb';

/**
 * Where the nerves leave the brainstem (bs-zones.json, MNI mm), as before the courses inside it were laid anew (December 2026).
 * The oculomotor nerve's is where the source model's nerve, which two safe entry zones were placed from, enters the cerebral
 * peduncle; the nerve itself is drawn anew and leaves elsewhere (THIRD_EXIT).
 */
const EXITS = {
  oculomotorSourceModelEntersPeduncleL: [-5.9, -16.0, -19.1], oculomotorSourceModelEntersPeduncleR: [5.9, -16.0, -19.1], trochlearExitL: [-5.1, -37.3, -25.3], trochlearExitR: [5.1, -37.3, -25.3],
  trigeminalEntryL: [-12.3, -15.8, -29.7], trigeminalEntryR: [12.3, -15.8, -29.7], facialExitL: [-13.3, -35.1, -45.5], facialExitR: [13.3, -35.1, -45.5],
  hypoglossalRootletsL: 6, hypoglossalRootletsR: 6,
};
/** where the oculomotor nerve leaves the midbrain as drawn (right; the left is its mirror image): on the inner wall of the
 *  interpeduncular fossa, 1.1 to 2.6 mm from the midline on Rushmore 2020's plates */
const THIRD_EXIT = [2.4, -15.7, -18.4];
/** where the source model's oculomotor nerve came out of the front of the cerebral peduncle (right; measured on its fitted centre line) */
const SOURCE_OUT = [7.4, -12.0, -21.2];
/** the two zones held where they were when the oculomotor nerve's course was corrected: anchor and extent (right, MNI mm) */
const ZONES_HELD: Record<string, { anchor: number[]; lo: number[]; hi: number[] }> = {
  sez_perioculomotor: { anchor: [7.33, -17.05, -19.13], lo: [5.69, -18.72, -22.26], hi: [9.45, -14.44, -16.21] },
  sez_supratrigeminal: { anchor: [5.93, -12.18, -26.8], lo: [4.9, -12.35, -28.75], hi: [6.94, -11.83, -24.45] },
};

describe('brainstem data', () => {
  it('content, references and generated files agree', () => {
    expect(crossCheckBs()).toEqual([]);
  });
  it('the fit to the template is close and symmetric', () => {
    const f = BS_MANIFEST.fit;
    expect(f.warpedMedianMm).toBeLessThan(1);
    expect(f.warpedP90Mm).toBeLessThan(3);
    expect(f.scale).toBeGreaterThan(0.9);
    expect(f.scale).toBeLessThan(1.1);
    // on the brainstem's own surface, not on the far wall of the cisterns (as it was until November 2026: about 3 mm
    // too large, 7 % of the surface on its own boundary and 34 % on the far wall), and not too small either
    expect(f.cstInsideShare).toBeGreaterThan(0.9);
    expect(f.ownWallWithin1mmShare).toBeGreaterThan(0.4);
    expect(f.farWallWithin1mmShare).toBeLessThan(0.15);
    expect(Math.abs(f.ownWallSignedMedianMm)).toBeLessThan(1);
    expect(f.solidFluidShare).toBeLessThan(0.12);
    // the model's fourth ventricle is fluid on the template, and no arousal nucleus lies in it
    expect(f.ventricleFluidShare).toBeGreaterThan(0.7);
    expect(f.aanInVentricleMaxShare).toBeLessThan(0.15);
    expect(f.widths).toHaveLength(3);
    expect(f.drawnWidths).toHaveLength(3);
    for (const w of [...f.widths, ...f.drawnWidths]) expect(w.templateMm, `${w.part} z ${w.z}: the template has fluid on both sides`).not.toBeNull();
    for (const w of [...f.widths, ...f.drawnWidths]) if (w.templateMm) expect(w.modelMm / w.templateMm, `${w.part} z ${w.z}`).toBeGreaterThan(0.8), expect(w.modelMm / w.templateMm, `${w.part} z ${w.z}`).toBeLessThan(1.25);
    // the arteries against the brainstem's solids, as the build measured them (brainstem_build.py ARTERY_IN_MM and
    // ARTERY_IN_OTHER_MM): the posterior cerebral artery routed round the crus (until December 2026 1.7 mm into it)
    expect(f.arteriesInSolids).toHaveLength(13);
    for (const a of f.arteriesInSolids) expect(a.deepestMm, `${a.artery} ${a.side}`).toBeLessThanOrEqual(a.artery === 'Posterior cerebral artery' ? 0.1 : 1.25);
    expect(f.arteriesInSolids.filter((a) => a.routed).map((a) => a.artery)).toEqual(['Posterior cerebral artery', 'Posterior cerebral artery']);
    // the fitted model is kept symmetric (the AAN atlas is MNI-native, its own midline at x = 0.5)
    for (const s of BS_MANIFEST.structures.filter((x) => x.dataset === 'zanatomy' || x.dataset === 'nextbrain')) {
      const c = s.centroid!;
      if (s.id === 'bs_a_basilar_artery') continue; // one midline vessel, drawn with the right side
      expect(c.L[0] + c.R[0], s.id).toBeCloseTo(0, 0);
    }
  });
  it('has the brainstem, cranial nerves III–XII with their nuclei, the arousal network and the entry zones', () => {
    expect(ofKind('surface').sort()).toEqual(['bs_medulla', 'bs_midbrain', 'bs_pons']);
    const nerves = BS_MANIFEST.structures.filter((s) => s.category === 'nerve');
    expect(new Set(nerves.map((s) => s.cranialNerve))).toEqual(new Set([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]));
    // Z-Anatomy models every motor and parasympathetic nucleus and the vestibular and cochlear nuclei, but not the
    // trigeminal nuclei, of which the spinal one is drawn from NextBrain
    for (const n of nerves) expect(BS_MANIFEST.structures.some((s) => s.category === 'cnNucleus' && s.cranialNerve === n.cranialNerve), n.name).toBe(true);
    expect(ofKind('aan').length).toBe(10);
    expect(ofKind('sez').length).toBe(15);
    expect(new Set(ofKind('sez').map((id) => BS.get(id)!.bsRegion))).toEqual(new Set(['midbrain', 'pons', 'floor', 'medulla']));
  });
  it('places the structures in MNI space where the brainstem is, in order from top to bottom', () => {
    const z = (id: string) => BS.get(id)!.centroid!.R[2];
    expect(z('bs_midbrain')).toBeGreaterThan(z('bs_pons'));
    expect(z('bs_pons')).toBeGreaterThan(z('bs_medulla'));
    expect(z('bs_n_oculomotor')).toBeGreaterThan(z('bs_n_abducens'));
    expect(z('bs_n_abducens')).toBeGreaterThan(z('bs_n_hypoglossal'));
    // the arousal network's periaqueductal grey lies around the model's aqueduct
    const pag = BS.get('bs_aan_pag')!.centroid!.R, aq = BS.get('bs_aqueduct')!.centroid!.R;
    expect(Math.hypot(pag[1] - aq[1], pag[2] - aq[2])).toBeLessThan(6);
    // ventral zones in front, floor zones behind
    const y = (id: string) => ZONE_GEOM.get(id)!.anchor.R[1];
    expect(y('sez_perioculomotor')).toBeGreaterThan(y('sez_supracollicular'));
    expect(y('sez_supratrigeminal')).toBeGreaterThan(y('sez_suprafacial'));
    expect(y('sez_anterolateral_sulcus')).toBeGreaterThan(y('sez_posterior_median_sulcus'));
  });
  it('the facial colliculus is placed by the published proportions of the floor', () => {
    const fc = MEASURED.facialColliculus as { rostralMarginZ: number; caudalMarginZ: number };
    const top = MEASURED.aqueductOpeningZ as number, obex = MEASURED.obexZ as number, len = MEASURED.floorLengthMm as number;
    expect((top - fc.rostralMarginZ) / len).toBeCloseTo(0.4357, 2);
    expect((fc.caudalMarginZ - obex) / len).toBeCloseTo(0.4334, 2);
  });
  it('every zone has borders from a source, and its card names how it was drawn', () => {
    for (const [id, t] of ZONE_TEXT) {
      expect(t.borders.length, id).toBeGreaterThan(0);
      expect(ZONE_GEOM.get(id)!.construction.length, id).toBeGreaterThan(40);
      expect(BS.get(id)!.schematic, id).toBe(true);
    }
    expect(NOT_DRAWN.length).toBeGreaterThan(0);
  });
  it('every reference has a PubMed id and a DOI link; the one web page says when it was read', () => {
    expect(BS_REFS.filter((r) => r.webReadOn).map((r) => r.id)).toEqual(['uthealthlab9']);
    // (the schema holds both to it: a paper without a PubMed id, or a web page with one, is refused)
    const paper = BS_REF.get('rushmore2020')!, web = BS_REF.get('uthealthlab9')!;
    expect(BsReferenceSchema.safeParse({ ...paper, pmid: undefined }).success).toBe(false);
    expect(BsReferenceSchema.safeParse({ ...paper, url: 'https://example.org/' }).success).toBe(false);
    expect(BsReferenceSchema.safeParse({ ...web, webReadOn: undefined }).success).toBe(false);
    for (const r of BS_REFS.filter((x) => !x.webReadOn)) {
      expect(r.pmid, r.id).toMatch(/^\d+$/);
      expect(r.url, r.id).toMatch(/^https:\/\/doi\.org\//);
    }
  });
  // the audit's D-008 (November 2026)
  it('a nucleus that serves several nerves lists them all, and each of those nerves lists the nucleus', () => {
    const amb = BS.get('bs_n_ambiguus')!, sol = BS.get('bs_n_solitary')!;
    expect(nervesOf(amb)).toEqual([9, 10, 11]);
    expect(nervesOf(sol)).toEqual([7, 9, 10]);
    // the others still serve the one nerve they are listed under
    for (const s of BS_MANIFEST.structures.filter((x) => x.category === 'cnNucleus' && !SHARED_NUCLEI[x.id])) expect(nervesOf(s), s.id).toEqual([s.cranialNerve]);
    const ids = (cn: number) => nucleiOf(cn).map((s) => s.id).sort();
    expect(nervesOf(BS.get('bs_n_spinal_trigeminal')!)).toEqual([5, 7, 9, 10]);
    expect(ids(7)).toEqual(['bs_n_facial', 'bs_n_solitary', 'bs_n_spinal_trigeminal', 'bs_n_sup_salivatory']);
    expect(ids(9)).toEqual(['bs_n_ambiguus', 'bs_n_inf_salivatory', 'bs_n_solitary', 'bs_n_spinal_trigeminal']);
    expect(ids(10)).toEqual(['bs_n_ambiguus', 'bs_n_dorsal_vagal', 'bs_n_solitary', 'bs_n_spinal_trigeminal']);
    expect(ids(11)).toEqual(['bs_n_accessory', 'bs_n_ambiguus']);
    // what each nerve has in the nucleus, each sentence from a source read in full
    // (a sentence for each nerve, or, for the spinal trigeminal nucleus, one for the four with a source for each)
    const called: Record<number, RegExp> = { 5: /trigeminal \(/i, 7: /\bfacial\b/i, 9: /glossopharyngeal/i, 10: /vagus/i, 11: /accessory nerve/i };
    expect(Object.keys(SHARED_NUCLEI).sort()).toEqual(['bs_n_ambiguus', 'bs_n_solitary', 'bs_n_spinal_trigeminal']);
    for (const [id, claims] of Object.entries(SHARED_NUCLEI)) {
      expect(claims.length, id).toBe(id === 'bs_n_spinal_trigeminal' ? 1 : 3);
      expect(new Set(claims.flatMap((x) => x.refIds)).size, id).toBeGreaterThanOrEqual(3);
      for (const cn of nervesOf(BS.get(id)!)) expect(claims.map((x) => x.text).join(' '), `${id} ${cn}`).toMatch(called[cn]);
      for (const cl of claims) for (const r of cl.refIds) expect(BS_REF.get(r)?.pmcid, `${id}: ${r}`).toMatch(/^PMC\d+$/);
    }
    expect(SHARED_NUCLEI.bs_n_ambiguus.map((c) => c.text).join(' ')).toMatch(/stylopharyngeus[\s\S]*cranial part/);
    expect(SHARED_NUCLEI.bs_n_solitary[0].text).toMatch(/chorda tympani/);
    expect(SHARED_NUCLEI.bs_n_spinal_trigeminal[0].text).toBe('Nerves that use it: trigeminal (pain and temperature), facial, glossopharyngeal (its general sensation), vagus.');
  });
  it('the trigeminal nerve lists the one of its four nuclei drawn, says that the others are not, and what the sources say of each', () => {
    expect(nucleiOf(5).map((s) => s.id)).toEqual(['bs_n_spinal_trigeminal']);
    expect(Object.keys(NUCLEI_NOT_MODELLED)).toEqual(['5']);
    const t = NUCLEI_NOT_MODELLED[5];
    expect([t.total, t.drawn]).toEqual([4, ['bs_n_spinal_trigeminal']]);
    expect(DRAWN.bs_cn_trigeminal_nerve.text).toMatch(/^Of the four trigeminal nuclei only the spinal one is drawn\./);
    const text = t.claims.map((c) => c.text).join(' ');
    for (const name of ['Principal sensory nucleus', 'Motor nucleus', 'Mesencephalic nucleus', 'Spinal nucleus']) expect(text, name).toContain(name);
    for (const cl of t.claims) for (const r of cl.refIds) expect(BS_REF.get(r)?.pmcid, r).toMatch(/^PMC\d+$/);
  });
  it('four tracts of the HCP-YA atlas are drawn as its streamlines, moved in the pons, each measured against this template', () => {
    expect(OWN_TRACTS).toEqual(['bs_t_mlf', 'bs_t_ctt', 'bs_t_stt', 'bs_t_ll']);
    expect(BS_MANIFEST.datasets.hcp842.licence).toMatch(/^CC BY-SA 4\.0/);
    expect(BS_MANIFEST.datasets.hcp842.url).toBe('https://brain.labsolver.org/hcp_trk_atlas.html');
    expect(HCP_ATLAS.every((c) => c.refIds.includes('yeh2018'))).toBe(true);
    for (const id of OWN_TRACTS) {
      const s = BS.get(id)!, t = TRACT_TEXT[id];
      // streamlines, as the white-matter section's tracts are
      expect([s.type, s.role, s.category, s.dataset], id).toEqual(['tract', 'tract', 'tract', 'hcp842']);
      expect(kindOf(id), id).toBe('tract');
      expect(s.derivation, id).toMatch(/Down to z = -13 mm they are drawn where the atlas has them[\s\S]*without a shift[\s\S]*Below that they are led, by z = -34 mm in full[\s\S]*near z = -50 mm/);
      expect(notesOf(id), id).toHaveLength(1);
      expect(t.claims.length, id).toBeGreaterThan(1);
      for (const cl of [...t.claims, ...t.measures]) for (const r of cl.refIds) expect(BS_REF.get(r)?.pmcid, `${id}: ${r}`).toMatch(/^PMC\d+$/);
      for (const side of ['L', 'R'] as const) {
        const f = TRACT_FIT[id][side];
        const where = `${id} ${side}`;
        // every streamline the atlas's file holds is drawn but the few shorter than 10 mm
        expect(s.streamlines![side], where).toBe(f.streamlines);
        expect(s.sourceStreamlines![side], where).toBe(f.sourceStreamlines);
        expect(f.streamlines, where).toBeGreaterThanOrEqual(9);
        expect(f.streamlines, where).toBeLessThanOrEqual(f.sourceStreamlines);
        expect(f.lengthMm[0], where).toBeGreaterThanOrEqual(10);
        // in the atlas they end at its lower edge (the spinothalamic tract's streamlines run 2 mm on)
        expect(f.asAtlas.zMm[0], where).toBeLessThanOrEqual(-50);
        expect(f.asAtlas.zMm[0], where).toBeGreaterThan(-53.5);
        // as drawn: there too, but for the spinothalamic tract (on through the medulla to z -62 to -65) and the lateral
        // lemniscus (cut at z -42.5 to -45.5, where the plates last outline it); the range of the lower ends
        const [low, high] = f.moved.lowerEndZMm;
        expect(f.zMm[0], where).toBe(low);
        if (id === 'bs_t_stt') expect([low, high], where).toEqual([-65, -62]);
        // (18 of the 43 on the right end at z -28.5 to -30.6, as in the atlas: above the cut)
        else if (id === 'bs_t_ll') expect([low, high], where).toEqual([-45.5, side === 'L' ? -42.5 : -28.5]);
        else { expect(f.zMm[0], where).toBe(f.asAtlas.zMm[0]); expect(high, where).toBeLessThanOrEqual(-50); }
        // every lower end accounted for: cut, where the atlas has it, or drawn on
        const e = f.lowerEnds;
        expect((e.cut?.streamlines ?? 0) + (e.own?.streamlines ?? 0) + (e.drawnOn?.streamlines ?? 0), where).toBe(f.streamlines);
        if (id === 'bs_t_ll') {
          expect([e.cut, e.own, e.drawnOn], where).toEqual(side === 'L' ? [{ streamlines: 54, zMm: [-45.5, -42.5] }, undefined, undefined]
            : [{ streamlines: 25, zMm: [-45.5, -42.5] }, { streamlines: 18, zMm: [-30.6, -28.5] }, undefined]);
        } else expect((id === 'bs_t_stt' ? e.drawnOn : e.own)?.streamlines, where).toBe(f.streamlines);
        // their upper ends are the atlas's: up to the top of the midbrain or just past it
        expect(f.zMm[1], where).toBe(f.asAtlas.zMm[1]);
        expect(f.zMm[1], where).toBeGreaterThan(-10);
        expect(f.zMm[1], where).toBeLessThan(5);
        // where they are moved in full they lie inside the brainstem and clear of the ventricle, every point
        expect(f.moved.belowZMm, where).toBe(-34);
        expect(f.moved.points, where).toBeGreaterThan(100);
        expect(f.moved.outsideMaxMm, where).toBeLessThan(0);
        expect(f.moved.ventricleNearestMm, where).toBeGreaterThan(0.5);
        // above that the atlas's course, from another ICBM-152 space: most of their length lies inside the fitted
        // brainstem, none of it far outside, little of it in the model's ventricle (the bounds are what the build measured,
        // with room), and no less of it inside than the atlas's course had
        expect(f.insideShare, where).toBeGreaterThan(0.5);
        expect(f.insideShare, where).toBeGreaterThan(f.asAtlas.insideShare - 0.01);
        expect(f.outsideMaxMm, where).toBeLessThan(5);
        expect(f.inVentricleShare, where).toBeLessThan(0.1);
        expect(f.fluidShare, where).toBeLessThan(0.55);
        // the streamline file's coordinates: read from the voxel's centre its points lie in the atlas's own volume of
        // the tract; read from the corner, as the format has it, fewer do
        expect(f.inOwnVolumeShare, where).toBeGreaterThanOrEqual(0.99);
        expect(f.cornerReadShare, where).toBeLessThan(f.inOwnVolumeShare);
        expect(f.belowGridShare, where).toBeLessThan(0.03);
      }
      // only the right lateral lemniscus lies as much as two-fifths outside the fitted brainstem
      if (id !== 'bs_t_ll') expect(Math.min(TRACT_FIT[id].L.insideShare, TRACT_FIT[id].R.insideShare), id).toBeGreaterThan(0.8);
      // left of the midline on the left
      expect(s.centroid!.L[0], id).toBeLessThan(0);
      expect(s.centroid!.R[0], id).toBeGreaterThan(0);
    }
    // the fasciculus lies beside the midline, the spinothalamic tract and the lateral lemniscus further out
    const x = (id: string) => BS.get(id)!.centroid!.R[0];
    expect(x('bs_t_mlf')).toBeLessThan(x('bs_t_ctt'));
    expect(x('bs_t_ctt')).toBeLessThan(x('bs_t_ll'));
    expect(x('bs_t_mlf')).toBeLessThan(2);
    // and behind the medial lemniscus's level in the tegmentum: dorsal to the pons's centre
    expect(BS.get('bs_t_mlf')!.centroid!.R[1]).toBeLessThan(BS.get('bs_pons')!.centroid!.R[1]);
    // Li 2021's distances are the published ones
    expect(TRACT_TEXT.bs_t_mlf.measures[0].text).toMatch(/0\.50 mm \(left\) and 0\.48 mm \(right\) from the median sulcus and 1\.41 mm and 1\.51 mm from the floor/);
  });
  // December 2026: put where two anatomical atlases have them (pipeline/brainstem_positions.py)
  it('the card of a moved tract says where its streamlines end, the short ones too', async () => {
    const ll = BS.get('bs_t_ll')!.derivation, stt = BS.get('bs_t_stt')!.derivation;
    expect(ll).toContain('are cut at z = -42.5 to -45.5 mm, where Rushmore 2020\'s plates last outline the tract: all 54 on the left and 25 of the 43 on the right. The other 18 on the right end at z = -28.5 to -30.6 mm, as in the atlas.');
    const s = TRACT_FIT.bs_t_stt;
    expect(stt).toContain(`${s.L.lowerEnds.atlasShort} of its ${s.L.streamlines} streamlines on the left and ${s.R.lowerEnds.atlasShort} of its ${s.R.streamlines} streamlines on the right end above z = -49 mm: below its own end each streamline's course is drawn, not tracked`);
    // (the owner's sentence on the two cards names those lines too)
    for (const text of [DRAWN.bs_t_stt.text, WM_DRAWN.wm_ml[0].text]) expect(text).toContain('Below z −50 mm, and for some lines from higher up, its course is drawn, not tracked.');
    // counted in the shipped file: the lines crossing a plane above the short ones' ends (on the right one of the 43 starts
    // below it, at z -28.9) and one between those ends and the cut
    const at = await lineCrossings(BS.get('bs_t_ll')!.file, [-28.02, -36.02]);
    expect([at.L.map((x) => x.length), at.R.map((x) => x.length)]).toEqual([[54, 54], [42, 25]]);
  });
  it('the posterolateral sulcus says on which side of it the spinal trigeminal shape is drawn, apart from the sourced anatomy', () => {
    const said = 'In this model the spinal trigeminal shape is drawn just inside this groove, not outside it; its depth in the medulla is approximate.';
    expect(ZONE_GEOM.get('sez_posterolateral_sulcus')!.construction.endsWith(said)).toBe(true);
    expect(ZONE_TEXT.get('sez_posterolateral_sulcus')!.borders[0].text).toMatch(/spinal trigeminal tract and nucleus laterally/);
    expect(JSON.stringify(ZONE_TEXT.get('sez_posterolateral_sulcus'))).not.toContain('In this model');
  });
  it('what was moved or drawn anew says so on its card, from its source', () => {
    const moved = BS_MANIFEST.structures.filter((s) => s.category === 'cnNucleus' && s.movedMm).map((s) => s.id);
    expect(moved).toHaveLength(12);
    // three moved in the source model (the audit's D-028), nine after the fit; the one new nucleus says what it is
    expect(moved.filter((id) => NUCLEI_LEVEL[id])).toEqual(['bs_n_oculomotor', 'bs_n_edinger_westphal', 'bs_n_trochlear']);
    expect(moved.filter((id) => DRAWN[id])).toHaveLength(9);
    expect(Object.keys(NUCLEUS_SUMMARY)).toEqual(['bs_n_spinal_trigeminal']);
    for (const id of moved.filter((x) => DRAWN[x])) expect(DRAWN[id].refIds.length, id).toBeGreaterThan(0);
    // the atlas a text names is among its references
    for (const [id, x] of [...Object.entries(DRAWN), ...Object.entries(WM_DRAWN).flatMap(([k, v]) => v.map((y) => [k, y] as const)), ...Object.entries(NUCLEUS_SUMMARY).flatMap(([k, v]) => v.map((y) => [k, y] as const))]) {
      for (const r of BS_REFS) if ([r.shortLabel, r.calledToo].some((name) => name && x.text.includes(name))) expect(x.refIds, `${id}: ${r.id}`).toContain(r.id);
    }
    // the white-matter section's tracts carry the same text on their own cards
    for (const [id, notes] of Object.entries(WM_DRAWN)) {
      expect(WM.topics.find((t) => t.id === id)!.drawn, id).toEqual(notes);
      expect(notesOf(id), id).toEqual(notes);
    }
    // the vestibular nuclei's size as the text gives it
    expect(BS.get('bs_n_vestibular')!.derivation).toContain('136.4 mm³ a side');
  });
  it('nerves V to XI keep everything outside the brainstem, and leave it where they did', () => {
    const f = BS_MANIFEST.fit.nerves;
    expect(Object.keys(f)).toEqual(['trigeminal', 'abducens', 'facial', 'vestibulocochlear', 'glossopharyngeal', 'vagus', 'accessory'].map((n) => `bs_cn_${n}_nerve`));
    for (const [id, sides] of Object.entries(f)) for (const [side, n] of Object.entries(sides)) {
      // byte for byte, as the build compared them
      expect(n.outsideVerticesKept, `${id} ${side}`).toBe(n.outsideVertices);
      expect(n.outsideTrianglesKept, `${id} ${side}`).toBe(n.outsideTriangles);
      expect(n.newOutsideMm, `${id} ${side}`).toBe(0);
    }
    expect(MEASURED).toMatchObject(EXITS);
  });
  it('the oculomotor nerve is drawn anew from its nucleus to the cistern, and leaves between the peduncles', () => {
    const s = BS.get('bs_cn_oculomotor_nerve')!, f = BS_MANIFEST.fit.thirdNerve;
    for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
      const k = f[side];
      // of the model's nerve, from the ring it joins outwards every vertex (6 rings of 6 and the end cap) and triangle, byte for byte
      expect([k.keptVertices, k.ofVertices, k.keptTriangles, k.ofTriangles], side).toEqual([43, 43, 66, 66]);
      expect(k.exitMm, side).toEqual([sign * THIRD_EXIT[0], THIRD_EXIT[1], THIRD_EXIT[2]]);
      expect(MEASURED[`oculomotorExit${side}`], side).toEqual(k.exitMm);
      // each strand passes the surface once, the twig to the Edinger-Westphal nucleus never; inside, all of them are under it
      expect(k.crossings, side).toEqual([1, 1, 1, 0]);
      expect(k.underSurfaceMm, side).toBeGreaterThan(0.3);
      // clear of the peduncle and, outside, of the brainstem and the three arteries it passes
      expect(k.peduncleMm, side).toBeGreaterThan(0.02);
      expect(k.clearMm, side).toBeGreaterThan(0.02);
      expect(k.midlineMm, side).toBeGreaterThan(0.3);
      expect(Object.keys(k.arteriesMm), side).toEqual(['Posterior cerebral artery', 'Superior cerebellar artery', 'Posterior communicating artery']);
      for (const [a, gap] of Object.entries(k.arteriesMm)) expect(gap, `${side} ${a}`).toBeGreaterThan(0.2);
    }
    // its card says what is drawn, from its sources, and its geometry that it is not the model's
    expect(DRAWN.bs_cn_oculomotor_nerve.refIds).toEqual(['tomala2026', 'hajrovic2026', 'rushmore2020']);
    expect(DRAWN.bs_cn_oculomotor_nerve.text).toMatch(/^Its course has been redrawn from the nucleus to the cistern: .* in three strands: .*Smooth lines by rule: approximate\.$/);
    expect(s.placedFrom).toEqual(['nextbrain', 'rushmore2020']);
    expect(s.derivation).toMatch(/Drawn anew from its nucleus to the cistern[\s\S]*three strands[\s\S]*approximate/);
    expect(s.derivation).not.toMatch(/Outside the brainstem it is unchanged/);
  });
  it('the two zones placed from the source model’s oculomotor nerve are held where they were, and say so', async () => {
    for (const [id, at] of Object.entries(ZONES_HELD)) {
      const g = ZONE_GEOM.get(id)!, { P } = await meshSoup(BS.get(id)!.file);
      expect(g.anchor, id).toEqual({ L: [-at.anchor[0], at.anchor[1], at.anchor[2]], R: at.anchor });
      for (const sign of [-1, 1]) {
        const v = Array.from({ length: P.length / 3 }, (_, i) => [P[3 * i] * sign, P[3 * i + 1], P[3 * i + 2]]).filter((p) => p[0] > 0);
        expect(v.length, id).toBeGreaterThan(10);
        for (const d of [0, 1, 2]) {
          expect(Math.abs(Math.min(...v.map((p) => p[d])) - at.lo[d]), `${id} ${sign} ${d}`).toBeLessThan(0.03);
          expect(Math.abs(Math.max(...v.map((p) => p[d])) - at.hi[d]), `${id} ${sign} ${d}`).toBeLessThan(0.03);
        }
      }
      // how it was placed names the source model's nerve, as its card does, and its geometry note is the same text
      expect(g.construction, id).toContain('the source model\'s oculomotor nerve enters the cerebral peduncle');
      expect(BS.get(id)!.derivation, id).toBe(g.construction);
      expect(notesOf(id).map((x) => x.text).join(' '), id).toMatch(/^Not redrawn yet: this line was placed from the source model’s oculomotor nerve/);
    }
    // the place they were placed from is where that nerve goes from the midbrain's own mesh into the peduncle: 1 mm back along it
    // lies in the one, 1 mm on in the other (it came out of the peduncle's front at SOURCE_OUT, 7.4 mm from the midline)
    const [body, crus] = await Promise.all(['bs_midbrain', 'bs_crus'].map((id) => meshSoup(BS.get(id)!.file)));
    for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
      const p = MEASURED[`oculomotorSourceModelEntersPeduncle${side}`] as number[], to = [sign * SOURCE_OUT[0] - p[0], SOURCE_OUT[1] - p[1], SOURCE_OUT[2] - p[2]];
      const q = Float64Array.from([-1, 1].flatMap((mm) => p.map((x, d) => x + (mm * to[d]) / Math.hypot(...to))));
      expect([...insideMask(q, body.P, body.T)], side).toEqual([1, 0]);
      expect([...insideMask(q, crus.P, crus.T)], side).toEqual([0, 1]);
    }
    // no other zone has such a note; and the distance the card gives is from exit to exit: out of the peduncle's front in the
    // source model, between the peduncles as drawn
    expect(ofKind('sez').filter((id) => notesOf(id).length).sort()).toEqual(Object.keys(ZONES_HELD));
    const off = Number((SOURCE_OUT[0] - THIRD_EXIT[0]).toFixed(1));
    expect(DRAWN.sez_supratrigeminal.text).toContain(`leaves the midbrain ${off} mm nearer the midline`);
  });
  it('is listed as a section, after the skull base', () => {
    const ids = SECTIONS.map((s) => s.id);
    expect(ids.indexOf('brainstem')).toBe(ids.indexOf('skullbase') + 1);
  });
});

describe('brainstem scene and URL state', () => {
  it('plans reference only catalogue entries', () => {
    for (const g of BS_GROUPS) {
      const p = bsPlan(g.id, null);
      for (const id of [...p.looks.keys(), ...p.tracts.keys(), ...p.focusIds]) expect(bsScene.catalog.byId.has(id), `${g.id}: ${id}`).toBe(true);
    }
  });
  it('zone views show the surface solid and their zones; inside views see through it', () => {
    const floor = bsPlan('sez_floor', null);
    expect(floor.looks.get('bs_pons')).toBe('primary');
    expect(floor.looks.get('sez_suprafacial')).toBe('primary');
    expect(floor.looks.get('bs_fourth_ventricle')).toBe('hidden');
    const inside = bsPlan('cn_nuclei', null);
    expect(inside.looks.get('bs_pons')).toBe('shell');
    expect(inside.looks.get('bs_n_abducens')).toBe('primary');
    const tracts = bsPlan('tracts', null);
    expect(tracts.tracts.get('wm_cst')).toBe('key');
    // the section's own tracts are streamlines too: drawn as lines, not as meshes
    for (const id of OWN_TRACTS) {
      expect(tracts.tracts.get(id), id).toBe('key');
      expect(tracts.looks.has(id), id).toBe(false);
    }
    // the fasciculus lies under the floor, and partly outside the fitted surface: under the solid floor it is not
    // drawn (only stray lines of it would show); it is seen through the surface once it (or a nucleus under the
    // floor) is chosen; an entry zone chosen there leaves the surface solid
    expect(floor.tracts.has('bs_t_mlf')).toBe(false);
    expect(floor.looks.get('bs_n_abducens')).toBe('context');
    expect(bsPlan('sez_floor', 'bs_n_abducens').tracts.get('bs_t_mlf')).toBe('border');
    expect(bsPlan('sez_floor', 'sez_suprafacial').tracts.has('bs_t_mlf')).toBe(false);
    expect(liesInside('bs_t_mlf') && liesInside('bs_n_abducens') && liesInside('bs_aan_lc')).toBe(true);
    expect(liesInside('sez_suprafacial') || liesInside('bs_cn_facial_nerve') || liesInside('wm_cst') || liesInside('bs_olive')).toBe(false);
    expect(bsPlan('sez_floor', 'bs_t_mlf').looks.get('bs_pons')).toBe('shell');
    expect(bsPlan('sez_floor', 'bs_t_mlf').tracts.get('bs_t_mlf')).toBe('key');
    expect(bsPlan('sez_floor', 'bs_n_abducens').looks.get('bs_pons')).toBe('shell');
    expect(bsPlan('sez_floor', 'sez_suprafacial').looks.get('bs_pons')).toBe('primary');
    // a zone selected from an inside view still sits on a solid surface
    expect(bsPlan('cn_nuclei', 'sez_suprafacial').looks.get('bs_pons')).toBe('primary');
  });
  it('kinds cover every structure', () => {
    for (const s of bsScene.catalog.structures) expect(kindOf(s.id), s.id).toBeTruthy();
  });
  it('round-trips a teaching link', () => {
    const s = { ...defaultBsState(), grp: 'sez_floor', sel: 'sez_suprafacial', hemi: 'R' as const, cutSide: 'L' as const, labels: 'all' as const, hidden: ['bs_n_abducens'], sliceSeq: 't2' as const };
    s.layers.cortex = { on: true, opacity: 0.5 };
    s.clip.axial = { on: true, mm: -42.5 };
    expect(decodeBs(encodeBs(s))).toEqual(s);
  });
  it('a bare link opens the overview', () => {
    expect(decodeBs('#/atlas').grp).toBe('overview');
    expect(decodeBs('#/atlas?g=nonsense').grp).toBe('overview');
  });
});

describe('shipped brainstem GLBs', () => {
  const across = (P: Float64Array, sign: number) => {
    const out: [number, number, number][] = [];
    for (let i = 0; i < P.length; i += 3) if (P[i] * sign > 0) out.push([Math.abs(P[i]), P[i + 1], P[i + 2]]);
    return out;
  };
  const range = (v: number[]) => [Math.min(...v), Math.max(...v)];
  it('in the lower pons and at the top of the medulla the medial lemniscus lies wholly inside the spinothalamic tract, on both sides', async () => {
    // (until December 2026 it lay outside it: 7.5 against 5.6 mm from the midline at z -42 on the left)
    const zs = [-42.02, -48.02];
    const [ml, stt] = await Promise.all(['wm_ml', 'bs_t_stt'].map((id) => lineCrossings(BS.get(id)!.file, zs)));
    for (const side of ['L', 'R']) zs.forEach((z, k) => {
      expect(ml[side][k].length, `${side} ${z}`).toBeGreaterThanOrEqual(300);
      expect(stt[side][k].length, `${side} ${z}`).toBeGreaterThanOrEqual(190);
      expect(Math.max(...ml[side][k].map((p) => Math.abs(p[0]))), `${side} ${z}`).toBeLessThan(Math.min(...stt[side][k].map((p) => Math.abs(p[0]))) - 0.5);
    });
  });
  it('the corticobulbar and corticospinal tracts keep clear of the medial lemniscus down to their ends', async () => {
    const zs = Array.from({ length: 31 }, (_, i) => -24.02 - i);
    const [ml, cst, cbt] = await Promise.all(['wm_ml', 'wm_cst', 'wm_cbt'].map((id) => lineCrossings(BS.get(id)!.file, zs)));
    for (const side of ['L', 'R']) for (const [name, t] of [['cst', cst], ['cbt', cbt]] as const) zs.forEach((z, k) => {
      let near = Infinity;
      for (const a of ml[side][k]) for (const b of t[side][k]) near = Math.min(near, Math.hypot(a[0] - b[0], a[1] - b[1]));
      expect(near, `${name} ${side} ${z}`).toBeGreaterThan(0.35);
    });
  });
  it('the vestibular nuclei lie outside the abducens nucleus, and the facial nerve runs round its back', async () => {
    const [vi, vest, nerve] = await Promise.all(['bs_n_abducens', 'bs_n_vestibular', 'bs_cn_facial_nerve'].map(async (id) => (await meshSoup(BS.get(id)!.file)).P));
    for (const sign of [-1, 1]) {
      const n6 = across(vi, sign), x6 = range(n6.map((p) => p[0])), y6 = range(n6.map((p) => p[1])), z6 = range(n6.map((p) => p[2]));
      const at = (P: Float64Array) => across(P, sign).filter((p) => p[2] > z6[0] && p[2] < z6[1]);
      const v = at(vest);
      expect(v.length, `${sign}`).toBeGreaterThan(50);
      expect(Math.min(...v.map((p) => p[0])), `${sign}`).toBeGreaterThan(x6[1] + 0.5);
      // the nerve passes behind the nucleus (further back than all of it), from its inner side to its outer
      const behind = at(nerve).filter((p) => p[1] < y6[0]).map((p) => p[0]);
      expect(behind.length, `${sign}`).toBeGreaterThan(5);
      const n7 = at(nerve).map((p) => p[0]);
      expect(Math.min(...n7), `${sign}`).toBeLessThan(x6[0]);
      expect(Math.max(...n7), `${sign}`).toBeGreaterThan(x6[1]);
      expect(behind.some((x) => x > x6[0] && x < x6[1]), `${sign}`).toBe(true);
    }
  });
  it('the oculomotor nerve runs in three strands from its nucleus past, through and under the red nucleus, clear of the peduncle and the nigra', async () => {
    // (until December 2026 its two main strands ran through the peduncle for 5.1 and 3.3 mm)
    const nerve = await meshSoup(BS.get('bs_cn_oculomotor_nerve')!.file);
    const at = async (id: string) => { const s = await meshSoup(BS.get(id)!.file); return insideMask(nerve.P, s.P, s.T); };
    const count = (m: Uint8Array, sign: number) => m.reduce((n, x, i) => n + (x && nerve.P[3 * i] * sign > 0 ? 1 : 0), 0);
    const [crus, snr, snc, pons, iii, ew, rn, midbrain] = await Promise.all(['bs_crus', 'snr', 'snc', 'bs_pons', 'bs_n_oculomotor', 'bs_n_edinger_westphal', 'rn', 'bs_midbrain'].map(at));
    for (const sign of [-1, 1]) {
      expect([crus, snr, snc, pons].map((m) => count(m, sign)), `${sign}`).toEqual([0, 0, 0, 0]);
      for (const m of [iii, ew, rn]) expect(count(m, sign), `${sign}`).toBeGreaterThan(5);
      // where the red nucleus is cut across, three strands: past its inner side, through its lowest part, under it
      const cut = outlinesAt(nerve.P, nerve.T, 1, -21).filter((o) => o.mid[0] * sign > 0).map((o) => ({ x: Math.abs(o.mid[0]), z: o.mid[2] })).sort((a, b) => b.z - a.z);
      expect(cut, `${sign}`).toHaveLength(3);
      const [inner, lower] = [cut.reduce((a, b) => (a.x < b.x ? a : b)), cut[2]];
      const red = await meshSoup(BS.get('rn')!.file);
      const own = across(red.P, sign);
      expect(inner.x, `${sign}`).toBeGreaterThan(0.8);
      expect(inner.x, `${sign}`).toBeLessThan(Math.min(...own.map((p) => p[0])));
      expect(lower.z, `${sign}`).toBeLessThan(Math.min(...own.map((p) => p[2])));
      // it leaves the midbrain on the inner wall of the fossa: the rearmost of what lies outside it
      const out = Array.from({ length: nerve.P.length / 3 }, (_, i) => i).filter((i) => !midbrain[i] && nerve.P[3 * i] * sign > 0);
      const back = out.reduce((a, b) => (nerve.P[3 * a + 1] < nerve.P[3 * b + 1] ? a : b));
      const e = [Math.abs(nerve.P[3 * back]), nerve.P[3 * back + 1], nerve.P[3 * back + 2]];
      expect(Math.hypot(...e.map((q, d) => q - THIRD_EXIT[d])), `${sign}: ${e}`).toBeLessThan(0.6);
    }
  });
  it('the oculomotor nerve leaves just above the first part of the posterior cerebral artery, then runs between it and the superior cerebellar artery', async () => {
    const [nerve, pca, sca, pcom] = await Promise.all(['bs_cn_oculomotor_nerve', 'bs_a_posterior_cerebral_artery', 'bs_a_superior_cerebellar_artery', 'bs_a_posterior_communicating_artery'].map((id) => meshSoup(BS.get(id)!.file)));
    // clear of all three: neither lies in the other, and no two vertices are nearer than 0.2 mm
    for (const [name, a] of [['posterior cerebral', pca], ['superior cerebellar', sca], ['posterior communicating', pcom]] as const) {
      expect(insideMask(nerve.P, a.P, a.T).reduce((n, x) => n + x, 0) + insideMask(a.P, nerve.P, nerve.T).reduce((n, x) => n + x, 0), name).toBe(0);
      let near = Infinity;
      for (let i = 0; i < nerve.P.length; i += 3) for (let j = 0; j < a.P.length; j += 3) near = Math.min(near, Math.hypot(nerve.P[i] - a.P[j], nerve.P[i + 1] - a.P[j + 1], nerve.P[i + 2] - a.P[j + 2]));
      expect(near, name).toBeGreaterThan(0.2);
    }
    const front = (s: { P: Float64Array; T: Uint32Array }, x: number) => outlinesAt(s.P, s.T, 0, x).filter((o) => o.mid[1] > -16);
    for (const sign of [-1, 1]) {
      // at its exit, 1.8 mm above the artery's upper edge; there, lower down, the nerve is already behind the artery
      const above = THIRD_EXIT[2] - Math.max(...front(pca, sign * THIRD_EXIT[0]).map((o) => o.hi[2]));
      expect(above, `${sign}`).toBeGreaterThan(1.6);
      expect(above, `${sign}`).toBeLessThan(2.0);
      for (const o of front(nerve, sign * THIRD_EXIT[0])) expect(o.hi[1], `${sign}`).toBeLessThan(Math.min(...front(pca, sign * THIRD_EXIT[0]).map((q) => q.lo[1])));
      // further out, wholly below the one and above the other
      for (const x of [4, 5, 6, 7, 8, 9, 10]) {
        const n = front(nerve, sign * x), up = front(pca, sign * x), low = front(sca, sign * x);
        expect([n.length, up.length > 0, low.length > 0], `${sign * x}`).toEqual([1, true, true]);
        expect(n[0].hi[2], `${sign * x}`).toBeLessThan(Math.min(...up.map((o) => o.lo[2])));
        expect(n[0].lo[2], `${sign * x}`).toBeGreaterThan(Math.max(...low.map((o) => o.hi[2])));
      }
    }
  });
  it.each(['bs_pons', 'bs_n_spinal_trigeminal', 'bs_n_vestibular', 'bs_n_hypoglossal', 'bs_aan_lc', 'sez_peritrigeminal', 'bs_cn_trigeminal_nerve', 'bs_t_mlf', 'bs_t_ctt', 'bs_t_stt', 'bs_t_ll'].map((id) => [id, BS.get(id)!]))('%s decodes, on the right sides', async (_id, s) => {
    const means = await nodeMeans(s.file);
    for (const side of ['L', 'R'] as const) {
      expect(means[side], side).toBeDefined();
      expect(Math.sign(means[side][0])).toBe(side === 'L' ? -1 : 1);
    }
  });
});

describe('e2e brainstem group list stays in step with the groups module', () => {
  it('ids and names match tests/e2e/smoke.spec.ts', async () => {
    const { readFileSync } = await import('node:fs');
    const spec = readFileSync(new URL('../e2e/smoke.spec.ts', import.meta.url), 'utf8');
    for (const g of BS_GROUPS) expect(spec, g.id).toContain(`{ id: '${g.id}', name: '${g.name}' }`);
  });
});

describe('the site audit’s B6: the supratrigeminal zone drawn is Cavalheiro’s (D-007)', () => {
  it('is named for its source and says that others use the name elsewhere', () => {
    expect(ZONE_GEOM.get('sez_supratrigeminal')!.name).toBe('Supratrigeminal zone (Cavalheiro 2015)');
    const refs = ZONE_TEXT.get('sez_supratrigeminal')!.borders.flatMap((c) => c.refIds);
    expect(refs).not.toContain('cavalcanti2016');
    expect(refs).toContain('alafif2026');
  });
});

describe('the brainstem cards’ definitions (the audit’s D-020)', async () => {
  const { BS_DEFINITION_EDITS, DEFINITIONS } = await import('../../src/brainstem');
  it('every edit applies to the shipped text, and the defects are gone', async () => {
    const raw = (await import('../../src/data/generated/bs-definitions.json')).default as Record<string, { text: string }>;
    for (const [name, e] of Object.entries(BS_DEFINITION_EDITS)) {
      expect(raw[name], name).toBeTruthy();
      for (const [a] of e.replace ?? []) expect(raw[name].text, name).toContain(a);
    }
    expect(DEFINITIONS['Accessory nucleus of oculomotor nerve']).toBeUndefined();
    for (const d of Object.values(DEFINITIONS)) {
      expect(d.text).not.toMatch(/\(\)|diagram at right|preserving dentition|labyrinthine segment\) is|six in number/);
    }
  });
});
