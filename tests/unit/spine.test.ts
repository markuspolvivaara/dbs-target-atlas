import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { crossCheckSpine, discBelow, SP, SP_MANIFEST, SP_REFS, vertebraOf } from '../../src/spine';
import published from '../../src/data/generated/spine-published.json';
import {
  ACDF_DRILL_STATEMENTS, ACDF_STATEMENTS, affectedRoot, APPROACH_STATEMENTS, APPROACHES, CCJ, CCJ_MEASURES, CERVICAL_GEOM, crossCheckContent, discRegion, exitingRoot, exposureRegion, GEOM_BY_LEVEL,
  HERNIA_STATEMENTS, herniaZones, LAMINOPLASTY_STATEMENTS, LESION_ZONES, lesionZones, LUMBAR_GEOM, NECK_LANDMARKS, PLACED, RADICULOPATHY, ROOT_FUNCTION, STATEMENTS, TECHNIQUES, THORACIC_GEOM,
  VERTEBRA_NEIGHBOURS, VERTEBRAL_ARTERY, zoneRoot,
} from '../../src/spine/content';
import { HERNIA_ZONES, herniaRoot, migratedToExiting, type HerniaSpec } from '../../src/spine/herniation';
import { REGION, REGIONS } from '../../src/spine/regions';
import { LESION_MARKERS, lesionMarkerId, spinePlan, spineScene } from '../../src/spine/scene';
import { SCREW_LEVELS } from '../../src/spine/screw';
import { decodeSpine, defaultSpineState, encodeSpine } from '../../src/spine/state';
import { linkLabel } from '../../src/ui/spine-pages';
import { setViewPrefs } from '../../src/viewer/viewprefs';
import { meshSoup, nodeMeans, pointsInside } from './glb';

describe('spine data (VerSe CT + TotalSegmentator)', () => {
  it('generated files agree with each other; every statement reference resolves', () => {
    expect(crossCheckSpine()).toEqual([]);
    expect(crossCheckContent()).toEqual([]);
    for (const st of Object.values(STATEMENTS)) for (const r of st.refIds) expect(SP_REFS.get(r)?.shortLabel, r).toMatch(/^[A-Z][A-Za-z-]+(?: [A-Z])? \d{4}$/);
  });
  it('has every vertebra C1-L5, the sacrum, and the discs of the lumbar region', () => {
    for (const lv of ['C1', 'C7', 'T1', 'T12', 'L1', 'L5', 'S1']) expect(vertebraOf(lv), lv).toBeTruthy();
    for (const lv of ['L1', 'L2', 'L3', 'L4', 'L5']) expect(discBelow(lv), lv).toBeTruthy();
    expect(SP.get('sp_dural_sac')?.layer).toBe('tracts');
  });
  it('every schematic element is flagged (the card shows the flag): roots (each with its ganglion), the vertebral artery, the calcified disc; vessels and soft tissue only in the neck', () => {
    for (const s of SP_MANIFEST.structures) {
      expect(s.category, s.id).not.toBe('ganglion');   // a root and its ganglion are one structure
      if (s.category === 'root' || s.id === 'sp_vertebral_artery' || s.id === 'sp_disc_t10_t11') expect(s.schematic, s.id).toBe(true);
      else expect(s.schematic, s.id).toBeUndefined();
      expect(['zone', 'artery', 'vein'], s.id).not.toContain(s.category);
      // dorsal focus in the lumbar and thoracic regions: vessels, viscera and muscles are drawn in the cervical one only
      if (['vessel', 'viscera', 'muscle'].includes(s.category ?? '')) expect(s.region, s.id).toBe('cervical');
    }
    const roots = (region: string) => SP_MANIFEST.structures.filter((s) => s.category === 'root' && s.region === region).map((s) => s.level);
    expect(roots('lumbar')).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'S1']);
    expect(roots('thoracic')).toEqual(Array.from({ length: 12 }, (_, i) => `T${i + 1}`));
    expect(roots('cervical')).toEqual(['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8']);
  });
  it('measured lumbar geometry is plausible, with a disc height at every lumbar disc above L5-S1', () => {
    for (const g of LUMBAR_GEOM) {
      if (g.canal) { expect(g.canal.width, g.level).toBeGreaterThan(12); expect(g.canal.depth, g.level).toBeGreaterThan(8); }
      for (const f of [g.foramen.L, g.foramen.R]) if (f) { expect(f.height, g.pair).toBeGreaterThan(10); expect(f.height, g.pair).toBeLessThan(35); }
    }
    for (const g of LUMBAR_GEOM.filter((x) => x.pair !== 'L5-S1')) {
      expect(g.discHeightMm, g.pair).toBeGreaterThan(3);
      expect(g.discHeightMm, g.pair).toBeLessThan(20);
    }
  });
  it('neighbouring vertebrae share no bone: no vertex of one lies inside the next', async () => {
    // (each vertebra's surface reached up to 2 mm into its neighbours' masks: at every facet joint the two overlapped,
    // 11,526 vertices of one inside the other from C1 to the sacrum, up to 3.7 mm deep)
    const names = [...[1, 2, 3, 4, 5, 6, 7].map((i) => `C${i}`), ...Array.from({ length: 12 }, (_, i) => `T${i + 1}`), ...[1, 2, 3, 4, 5].map((i) => `L${i}`)];
    const count = async (ids: string[]) => {
      const soups = await Promise.all(ids.map((id) => meshSoup(SP.get(id)!.file)));
      return ids.slice(1).map((_, i) => pointsInside(soups[i].P, soups[i + 1].P, soups[i + 1].T) + pointsInside(soups[i + 1].P, soups[i].P, soups[i].T));
    };
    const whole = await count([...names.map((n) => `sp_${n.toLowerCase()}`), 'sp_sacrum']);
    whole.forEach((n, i) => {
      // (L5 and the sacrum come from two segmentations: a few vertices of the one graze the other)
      expect(n, `${names[i]} and the one below`).toBeLessThanOrEqual(i === names.length - 1 ? 8 : 3);
    });
    expect(whole.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(12);
    // the junction's own CT: the skull, the atlas, the axis and C3
    for (const n of await count(['sp_ccj_occiput', 'sp_ccj_c1', 'sp_ccj_c2', 'sp_ccj_c3'])) expect(n).toBeLessThanOrEqual(3);
    // the build's own measure of the same (pipeline/spine_build.py neighbours): the bone inside both surfaces
    expect(VERTEBRA_NEIGHBOURS.map((r) => r.pair)).toEqual([...names.slice(1).map((b, i) => `${names[i]}-${b}`), 'L5-S1']);
    for (const r of VERTEBRA_NEIGHBOURS) {
      expect(r.sharedMl, r.pair).toBeLessThanOrEqual(0.01);
      expect(r.deepestMm, r.pair).toBeLessThanOrEqual(r.pair === 'L5-S1' ? 1 : 0.5);
    }
  }, 60_000);
  it('the roots, their ganglia and the vertebral artery lie outside the bone as drawn (the build’s measure)', () => {
    // (the audit’s findings MC-05 and MC-08: six roots ran 4 to 5 mm deep through a pedicle, the S1 roots 3 mm into the
    // sacrum and the vertebral artery 3.6 mm through C2, while the build’s report called them clear: it measured
    // against the CT’s bright voxels, not the solid the vertebrae are drawn from)
    const halves = [...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `C${i}`), ...Array.from({ length: 12 }, (_, i) => `T${i + 1}`), ...[1, 2, 3, 4, 5].map((i) => `L${i}`), 'S1']
      .flatMap((r) => [`${r}L`, `${r}R`]);
    expect(Object.keys(PLACED.rootInBoneMm).sort()).toEqual([...halves].sort());
    for (const k of halves) {
      expect(PLACED.rootInBoneMm[k].root, k).toBeLessThanOrEqual(0.5);
      // the C1 root is drawn without a ganglion (one is found in about a tenth)
      if (k.startsWith('C1')) { expect(PLACED.rootInBoneMm[k].ganglion, k).toBeUndefined(); expect(PLACED.ganglionScale[k], k).toBeUndefined(); continue; }
      expect(PLACED.rootInBoneMm[k].ganglion, k).toBeLessThanOrEqual(0.5);
      // a ganglion is drawn smaller where the opening as drawn is narrower than it, to 60 % at the least
      expect(PLACED.ganglionScale[k], k).toBeGreaterThanOrEqual(0.6);
      expect(PLACED.ganglionScale[k], k).toBeLessThanOrEqual(1);
    }
    for (const sd of ['L', 'R'] as const) {
      const a = PLACED.vertebralArtery[sd];
      expect(a.inBoneMm, sd).toBeLessThanOrEqual(1);
      // it runs in every foramen from its entry up to C1, 4 mm thick or thinner where the foramen as drawn is narrower
      const order = ['C7', 'C6', 'C5', 'C4', 'C3', 'C2', 'C1'];
      expect(Object.keys(a.diameterAt).sort()).toEqual(order.slice(order.indexOf(VERTEBRAL_ARTERY.entry[sd])).sort());
      for (const d of Object.values(a.diameterAt)) { expect(d).toBeGreaterThanOrEqual(1.45); expect(d).toBeLessThanOrEqual(4.05); }
      expect(VERTEBRAL_ARTERY.drawnDiameter[sd]).toEqual(a.diameterAt);
    }
  });
  it('on the shipped files: hardly a vertex of a root or of the vertebral artery lies inside a vertebra', async () => {
    // each root against the vertebrae its foramen lies between (and the sacrum for L5 and S1); the artery against C1-C7
    const bone = new Map<string, { P: Float64Array; T: Uint32Array }>();
    const soup = async (id: string) => { if (!bone.has(id)) bone.set(id, await meshSoup(SP.get(id)!.file)); return bone.get(id)!; };
    const up = (r: string) => (r === 'C8' ? 'C7' : r.startsWith('C') ? `C${Number(r.slice(1)) - 1}` : r);
    const down = (r: string) => (r === 'C8' ? 'T1' : r.startsWith('C') ? r : r === 'T12' ? 'L1' : r === 'L5' || r === 'S1' ? 'sacrum' : `${r[0]}${Number(r.slice(1)) + 1}`);
    const roots = [...[3, 4, 5, 6, 7, 8].map((i) => `C${i}`), ...Array.from({ length: 12 }, (_, i) => `T${i + 1}`), ...[1, 2, 3, 4, 5].map((i) => `L${i}`), 'S1'];
    let worst = 0, total = 0, inside = 0;
    for (const r of roots) {
      const q = await meshSoup(SP.get(`sp_root_${r.toLowerCase()}`)!.file);
      let n = 0;
      for (const b of new Set([up(r) === 'S1' ? 'L5' : up(r), down(r)])) {
        const s = await soup(`sp_${b.toLowerCase()}`);
        n += pointsInside(q.P, s.P, s.T);
      }
      // (before: 163 of T7's 664 vertices a side, 24 %, lay inside T7; the files' surfaces are simplified and
      // quantized, so a ganglion drawn up to 0.3 mm into the bone can leave a few vertices just inside: 7 of 1,668
      // at the most now)
      expect(n / (q.P.length / 3), r).toBeLessThan(0.01);
      worst = Math.max(worst, n / (q.P.length / 3)); total += q.P.length / 3; inside += n;
    }
    expect(inside / total).toBeLessThan(0.003);
    const va = await meshSoup(SP.get('sp_vertebral_artery')!.file);
    let n = 0;
    for (let i = 1; i <= 7; i++) { const s = await soup(`sp_c${i}`); n += pointsInside(va.P, s.P, s.T); }
    // (before: 128 of its 1,984 vertices, 6.5 %, up to 3.6 mm deep in C2; now 23 of 3,934, none deeper than 0.9 mm)
    expect(n / (va.P.length / 3)).toBeLessThan(0.012);
  }, 120_000);
  it('the canal is measured between the pedicles, and its width does not jump between neighbours', () => {
    // (the card gave the bounding width of a hole in a slab through the body centre: at L5 it ran out into the lateral
    // recesses beneath the pedicles, 38.0 mm and 436 mm2 beside L4's 26.5 mm and 295 mm2; the audit's finding MC-06)
    for (const geom of [CERVICAL_GEOM, THORACIC_GEOM, LUMBAR_GEOM]) {
      for (const g of geom) expect(g.canal?.betweenPedicles, g.level).toBe(true);
      geom.slice(1).forEach((g, i) => {
        const r = g.canal!.width / geom[i].canal!.width;
        expect(r, `${geom[i].level} to ${g.level}`).toBeGreaterThan(1 / 1.3);
        expect(r, `${geom[i].level} to ${g.level}`).toBeLessThan(1.3);
      });
    }
    const l5 = GEOM_BY_LEVEL.get('L5')!.canal!;
    expect(l5.width).toBeGreaterThan(22); expect(l5.width).toBeLessThan(32);
    expect(l5.area).toBeLessThan(360);
  });
  it('a calcified disc is drawn whole and says so: the T10-T11 disc, a dense band between the two bodies', () => {
    // (the audit's finding MC-02: the segmentation's chip was shown as the disc; the user reads the band as a calcified
    // disc: drawn by rule in the band, its calcification from the CT inside it, the two bodies cut back to it)
    const calcified = [...CERVICAL_GEOM, ...THORACIC_GEOM, ...LUMBAR_GEOM].filter((g) => g.discCalcified);
    expect([...new Set(calcified.map((g) => g.pair))]).toEqual(['T10-T11']);
    for (const g of calcified) {
      const c = g.discCalcified!;
      expect(g.discHeightMm).toBe(c.heightMm);
      expect(c.heightMm).toBeGreaterThan(2); expect(c.heightMm).toBeLessThan(5);
      expect(c.footprintMm2).toBeGreaterThan(900);
      // the band: far denser than the end plates of the discs above and below, and than the bodies' cancellous bone
      expect(c.neighbourSpaceHu.length).toBe(2);
      for (const hu of c.neighbourSpaceHu) expect(c.spaceHu).toBeGreaterThan(2 * hu);
      expect(c.bandPeakHu).toBeGreaterThan(2 * c.cancellousHu);
      // the segmentation's chip, much narrower than the neighbours
      expect(c.chipWidthMm!).toBeLessThan(0.5 * (c.neighbourWidthMm!.reduce((a, b) => a + b, 0) / c.neighbourWidthMm!.length));
      const disc = SP.get('sp_disc_t10_t11')!;
      expect(disc.schematic).toBe(true);
      expect(disc.derivation).toContain('calcified');
      const calc = SP.get('sp_disc_t10_t11_calcification')!;
      expect(calc.category).toBe('calcification');
      expect(calc.level).toBe('T10-T11');
      expect(c.calcificationMl).toBeGreaterThan(0.05);
      for (const v of ['sp_t10', 'sp_t11']) expect(SP.get(v)!.derivation, v).toContain('calcified T10-T11 disc');
    }
  });
  it('the calcified disc is see-through so its calcification shows; it is listed with the discs', () => {
    const plan = spinePlan({ region: 'thoracic', level: 'T10', sel: null });
    expect(plan.looks.get('sp_disc_t10_t11')).toBe('context');
    expect(plan.looks.get('sp_disc_t10_t11_calcification')).toBe('primary');
    expect(plan.looks.get('sp_disc_t9_t10')).toBe('primary');
  });
  it('shipped GLBs decode with the left half left of the right half', async () => {
    const m = await nodeMeans(SP.get('sp_l3')!.file);
    expect(m.L[0]).toBeLessThan(m.R[0]);
    const r = await nodeMeans(SP.get('sp_root_l4')!.file);
    expect(r.L[0]).toBeLessThan(0);
    expect(r.R[0]).toBeGreaterThan(0);
  });
});

describe('spine scene and URL state', () => {
  it('plans reference only catalogue entries; a level keeps its vertebra and disc solid', () => {
    // the viewer's setting: the other bones fade back, or stay and the level is outlined
    setViewPrefs({ fadeOthers: true });
    const p = spinePlan({ region: 'lumbar', level: 'L4', sel: null });
    setViewPrefs({ fadeOthers: false });
    const q = spinePlan({ region: 'lumbar', level: 'L4', sel: null });
    for (const id of [...p.looks.keys(), ...p.focusIds]) expect(spineScene.catalog.byId.has(id), id).toBe(true);
    expect(p.looks.get('sp_l4')).toBe('primary');
    expect(p.looks.get('sp_disc_l4_l5')).toBe('primary');
    expect(p.looks.get('sp_l2')).toBe('context');
    expect(p.outline).toBeUndefined();
    expect(q.looks.get('sp_l2')).toBe('primary');
    expect(q.outline).toEqual(['sp_l4', 'sp_disc_l4_l5']);
    for (const m of p.markers) expect(spineScene.catalog.markers.has(m.targetId), m.targetId).toBe(true);
    expect(REGIONS.every((r) => r.ready)).toBe(true);
  });
  it('round-trips a teaching link and ignores regions that are not built yet', () => {
    const s = { ...defaultSpineState(), region: 'lumbar' as const, level: 'L4', sel: 'sp_root_l4', hemi: 'L' as const, cutSide: 'R' as const, labels: 'all' as const, hidden: ['sp_sacrum'] };
    s.layers.discs = { on: true, opacity: 0.5 };
    expect(decodeSpine(encodeSpine(s))).toEqual(s);
    expect(decodeSpine('#/atlas?r=sacral').region).toBe('cervical');   // an unknown region opens the default, cervical
    expect(decodeSpine('#/atlas').region).toBe('cervical');
    const neck = { ...defaultSpineState(), region: 'cervical' as const, level: 'C5' };
    neck.layers.viscera = { on: false, opacity: 0.3 };
    expect(decodeSpine(encodeSpine(neck))).toEqual(neck);
    const les = { ...defaultSpineState(), region: 'lumbar' as const, level: 'L5', lesion: { pair: 'L5-S1', zone: 'farlateral' as const, side: 'R' as const } };
    expect(decodeSpine(encodeSpine(les))).toEqual(les);
    // a lesion belongs to the disc below the selected level; anything else is dropped
    expect(decodeSpine('#/atlas?lv=L3&les=L4-L5.paracentral.L').lesion).toBeNull();
    // (a central one is offered on the level card too: audit E-010)
    expect(decodeSpine('#/atlas?r=lumbar&lv=L4&les=L4-L5.central.L').lesion).toEqual({ pair: 'L4-L5', zone: 'central', side: 'L' });
    expect(decodeSpine('#/atlas?r=cervical&lv=C5&les=C5-C6.central.R').lesion).toEqual({ pair: 'C5-C6', zone: 'central', side: 'R' });
    // the neck: its own zones (no far lateral), and only at a disc that has the tool
    const neckLes = { ...defaultSpineState(), region: 'cervical' as const, level: 'C5', lesion: { pair: 'C5-C6', zone: 'foraminal' as const, side: 'R' as const } };
    expect(decodeSpine(encodeSpine(neckLes))).toEqual(neckLes);
    expect(decodeSpine('#/atlas?r=cervical&lv=C7&les=C7-T1.paracentral.L').lesion).toEqual({ pair: 'C7-T1', zone: 'paracentral', side: 'L' });
    expect(decodeSpine('#/atlas?r=cervical&lv=C5&les=C5-C6.farlateral.L').lesion).toBeNull();
    expect(decodeSpine('#/atlas?r=lumbar&lv=L4&les=L4-S1.paracentral.L').lesion).toBeNull();
    expect(decodeSpine('#/atlas?r=thoracic&lv=T5&les=T5-T6.paracentral.L').lesion).toBeNull();
  });
});

describe('lesion-to-root tool', () => {
  it('a paracentral herniation affects the traversing root, a foraminal or far lateral one the exiting root', () => {
    expect(affectedRoot('L4-L5', 'paracentral')).toBe('L5');
    expect(affectedRoot('L4-L5', 'foraminal')).toBe('L4');
    expect(affectedRoot('L4-L5', 'farlateral')).toBe('L4');
    expect(affectedRoot('L5-S1', 'paracentral')).toBe('S1');
  });
  it('in the neck every herniation beside the midline affects the root that leaves at that disc (C8 at C7-T1)', () => {
    expect(discRegion('C5-C6')).toBe('cervical');
    expect(discRegion('C7-T1')).toBe('cervical');
    expect(discRegion('T12-L1')).toBe('lumbar');
    expect(affectedRoot('C5-C6', 'paracentral')).toBe('C6');
    expect(affectedRoot('C5-C6', 'foraminal')).toBe('C6');
    expect(affectedRoot('C2-C3', 'foraminal')).toBe('C3');
    expect(affectedRoot('C7-T1', 'paracentral')).toBe('C8');
    expect(affectedRoot('C7-T1', 'foraminal')).toBe('C8');
    expect(lesionZones('cervical').map(([z]) => z)).toEqual(['paracentral', 'foraminal']);
    expect(lesionZones('lumbar')).toEqual(LESION_ZONES);
  });
  it('at every disc with the tool, the level card names the root the drilled herniation names, the root the card lists as leaving there in the neck, and it exists', () => {
    const discs = [...LUMBAR_GEOM, ...CERVICAL_GEOM].filter((g) => g.lesions);
    expect(discs.map((g) => g.pair)).toEqual(['L1-L2', 'L2-L3', 'L3-L4', 'L4-L5', 'L5-S1', 'C2-C3', 'C3-C4', 'C4-C5', 'C5-C6', 'C6-C7', 'C7-T1']);
    for (const g of discs) {
      const region = discRegion(g.pair);
      // the two tools offer the same zones beside the midline
      expect(HERNIA_ZONES[region].filter(([z]) => z !== 'central')).toEqual(lesionZones(region));
      for (const [zone] of lesionZones(region)) {
        const root = affectedRoot(g.pair, zone);
        expect(root, `${g.pair} ${zone}`).toBe(herniaRoot(g.pair, zone, region));
        expect(SP.has(`sp_root_${root.toLowerCase()}`), `${g.pair} ${zone}: sp_root_${root.toLowerCase()}`).toBe(true);
        if (region === 'cervical') expect(root, `${g.pair} ${zone}`).toBe(exitingRoot(g.level));
        for (const sd of ['L', 'R'] as const) expect(spineScene.catalog.markers.has(lesionMarkerId(g.pair, zone, sd)), `${g.pair} ${zone} ${sd}`).toBe(true);
      }
    }
  });
  it('every lumbar disc below L1 has herniation positions on the correct side, ordered medial to lateral', () => {
    const pairs = LUMBAR_GEOM.filter((g) => g.lesions).map((g) => g.pair);
    expect(pairs).toEqual(['L1-L2', 'L2-L3', 'L3-L4', 'L4-L5', 'L5-S1']);
    for (const g of LUMBAR_GEOM) if (g.lesions) for (const sd of ['L', 'R'] as const) {
      const sign = sd === 'L' ? -1 : 1;
      const x = LESION_ZONES.map(([z]) => sign * (g.lesions![sd][z][0] - g.discCentre[0]));
      expect(x[0], `${g.pair} ${sd}`).toBeGreaterThan(0);
      expect(x[1], `${g.pair} ${sd}`).toBeGreaterThan(x[0]);
      expect(x[2], `${g.pair} ${sd}`).toBeGreaterThan(x[1]);
    }
    // the neck's discs too, in the two zones offered there
    const neck = CERVICAL_GEOM.filter((g) => g.lesions);
    for (const g of neck) for (const sd of ['L', 'R'] as const) {
      const sign = sd === 'L' ? -1 : 1;
      const x = lesionZones('cervical').map(([z]) => sign * (g.lesions![sd][z][0] - g.discCentre[0]));
      expect(x[0], `${g.pair} ${sd}`).toBeGreaterThan(0);
      expect(x[1], `${g.pair} ${sd}`).toBeGreaterThan(x[0]);
    }
    // (and a central one at each, midway between the two paracentral positions)
    expect(LESION_MARKERS.length).toBe(pairs.length * 2 * 4 + neck.length * 2 * 3);
  });
  it('the plan puts the affected root forward and marks the herniation', () => {
    const p = spinePlan({ region: 'lumbar', level: 'L4', sel: null, lesion: { pair: 'L4-L5', zone: 'paracentral', side: 'L' } });
    expect(p.looks.get('sp_root_l5')).toBe('primary');
    expect(p.looks.get('sp_root_l4')).toBe('context');
    expect(p.markers).toEqual([{ targetId: lesionMarkerId('L4-L5', 'paracentral', 'L'), primary: true }]);
    expect(spineScene.catalog.markers.has(p.markers[0].targetId)).toBe(true);
    // the neck: the root that leaves at the disc, whichever side of the foramen the herniation is on
    for (const zone of ['paracentral', 'foraminal'] as const) {
      const n = spinePlan({ region: 'cervical', level: 'C5', sel: null, lesion: { pair: 'C5-C6', zone, side: 'L' } });
      expect(n.looks.get('sp_root_c6'), zone).toBe('primary');
      expect(n.looks.get('sp_root_c5'), zone).toBe('context');
      expect(spineScene.catalog.markers.has(n.markers[0].targetId), zone).toBe(true);
    }
  });
  it('ISNCSCI function covers L1-S1, with a key muscle for L2-S1', () => {
    expect(Object.keys(ROOT_FUNCTION)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'S1']);
    for (const r of ['L2', 'L3', 'L4', 'L5', 'S1']) expect(ROOT_FUNCTION[r].keyMuscle, r).toBeTruthy();
    expect(ROOT_FUNCTION.L1.keyMuscle).toBeNull();
  });
  // audit E-005: the clinical picture of a radiculopathy, not only the spinal cord injury worksheet
  it('radiculopathy covers L1-S1 (Bateman 2025) and C4-T1 (Hasan 2025); each cervical root leaves at the disc the tool names for it', () => {
    expect(Object.keys(RADICULOPATHY)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'S1', 'C4', 'C5', 'C6', 'C7', 'C8', 'T1']);
    for (const r of ['L1', 'L2', 'L3', 'L4', 'L5', 'S1']) expect(RADICULOPATHY[r].pain && !RADICULOPATHY[r].disc, r).toBe(true);
    // foot drop belongs to L5 here (the worksheet gives ankle dorsiflexion to L4 alone)
    expect(RADICULOPATHY.L5.weakness).toMatch(/^Ankle dorsiflexion/);
    expect(RADICULOPATHY.S1.reflex).toMatch(/Achilles/);
    for (const g of CERVICAL_GEOM.filter((x) => x.lesions)) {
      const root = affectedRoot(g.pair, 'foraminal');
      if (RADICULOPATHY[root]) expect(RADICULOPATHY[root].disc, root).toBe(g.pair.replace('-', '–'));
    }
    expect(STATEMENTS.radiculopathyLumbar.refIds).toEqual(['bateman2025']);
    expect(STATEMENTS.radiculopathyCervical.refIds).toEqual(['hasan2025']);
  });
  it('a central herniation (both tools) presses on no single root; at a lumbar disc the card cites cauda equina syndrome', () => {
    for (const region of ['lumbar', 'cervical'] as const) {
      expect(herniaZones(region)[0]).toEqual(['central', 'Central']);
      expect(HERNIA_ZONES[region]).toEqual(herniaZones(region));
    }
    expect(zoneRoot('L4-L5', 'central')).toBeNull();
    expect(zoneRoot('L4-L5', 'paracentral')).toBe('L5');
    expect(HERNIA_STATEMENTS.caudaEquina.refIds).toEqual(['aduri2026']);
    const p = spinePlan({ region: 'lumbar', level: 'L4', sel: null, lesion: { pair: 'L4-L5', zone: 'central', side: 'L' } });
    expect(p.looks.get('sp_root_l5')).toBe('primary');   // no root steps back or forward
    expect(spineScene.catalog.markers.has(p.markers[0].targetId)).toBe(true);
    const g = GEOM_BY_LEVEL.get('L4')!, m = LESION_MARKERS.find((x) => x.id === lesionMarkerId('L4-L5', 'central', 'L'))!;
    expect(m.mni.left[0]).toBeCloseTo((g.lesions!.L.paracentral[0] + g.lesions!.R.paracentral[0]) / 2, 5);
  });
  it('a lumbar paracentral extrusion migrated up past the disc’s upper margin names the exiting root too (Ikuta 2013)', () => {
    const x = (o: Partial<HerniaSpec>): HerniaSpec => ({ zone: 'paracentral', side: 'L', type: 'extrusion', sizeMm: 8, migrateMm: 0, ...o });
    expect(migratedToExiting(x({ migrateMm: 6 }), 'lumbar', 10)).toBe(true);
    expect(migratedToExiting(x({ migrateMm: 5 }), 'lumbar', 10)).toBe(false);    // still within the disc's height
    expect(migratedToExiting(x({ migrateMm: -8 }), 'lumbar', 10)).toBe(false);   // down: the traversing root alone
    expect(migratedToExiting(x({ migrateMm: 8, type: 'protrusion' }), 'lumbar', 10)).toBe(false);
    expect(migratedToExiting(x({ migrateMm: 8, zone: 'foraminal' }), 'lumbar', 10)).toBe(false);   // already the exiting root
    expect(migratedToExiting(x({ migrateMm: 8 }), 'cervical', 6)).toBe(false);
    expect(HERNIA_STATEMENTS.migrated.refIds).toEqual(['ahn2022', 'ikuta2013']);
  });
});

describe('thoracic region (phase 3a)', () => {
  it('is built: T1-T12 with their discs, roots and the canal contents; no ribs, no lumbar roots, no vessels', () => {
    const r = REGION.get('thoracic')!;
    expect(r.ready).toBe(true);
    expect(r.levels).toEqual(Array.from({ length: 12 }, (_, i) => `T${i + 1}`));
    for (let i = 1; i <= 12; i++) {
      for (const id of [`sp_t${i}`, `sp_root_t${i}`]) expect(r.structures, id).toContain(id);
    }
    expect(SP_MANIFEST.structures.filter((s) => s.category === 'rib')).toEqual([]);
    for (const id of ['sp_disc_c7_t1', 'sp_disc_t6_t7', 'sp_disc_t12_l1', 'sp_dural_sac']) expect(r.structures, id).toContain(id);
    expect(r.structures).not.toContain('sp_root_l4');
    expect(REGION.get('lumbar')!.structures).not.toContain('sp_root_t6');
  });
  it('measures the canal and disc height at every level; the foramen size is not reported (rib heads)', () => {
    expect(THORACIC_GEOM.map((g) => g.pair)).toEqual(['C7-T1', ...Array.from({ length: 11 }, (_, i) => `T${i + 1}-T${i + 2}`), 'T12-L1']);
    for (const g of THORACIC_GEOM) {
      expect(g.canal, g.pair).toBeTruthy();
      expect(g.canal!.area, g.pair).toBeGreaterThan(120);
      expect(g.canal!.area, g.pair).toBeLessThan(400);
      // (the calcified disc's height is its dense band's: see the test above)
      expect(g.discHeightMm, g.pair).toBeGreaterThan(1);
      expect(g.foramenMeasured, g.pair).toBe(false);
      expect([g.foramen.L, g.foramen.R]).toEqual([null, null]);
      expect(g.lesions, g.pair).toBeUndefined();
    }
    // T12-L1 sits in both chains; the level map takes the thoracic one
    expect(GEOM_BY_LEVEL.get('T12')!.foramenMeasured).toBe(false);
    expect(GEOM_BY_LEVEL.get('L4')!.foramen.L).toBeTruthy();
  });
  it('a thoracic level plan references only catalogue entries and keeps its vertebra solid', () => {
    setViewPrefs({ fadeOthers: true });
    const p = spinePlan({ region: 'thoracic', level: 'T6', sel: null });
    setViewPrefs({ fadeOthers: false });
    for (const id of [...p.looks.keys(), ...p.focusIds]) expect(spineScene.catalog.byId.has(id), id).toBe(true);
    expect(p.looks.get('sp_t6')).toBe('primary');
    expect(p.looks.get('sp_disc_t6_t7')).toBe('primary');
    expect(p.looks.get('sp_t3')).toBe('context');
    expect(decodeSpine('#/atlas?r=thoracic&lv=T6').level).toBe('T6');
  });
});

describe('thoracic dorsal approaches (phase 3c)', () => {
  it('the exposure table follows the order of the successive resections, per region; every statement is sourced', () => {
    expect(Object.keys(published.approachExposure)).toEqual(['T1-T2', 'T3-T6', 'T7-T10', 'T11-T12']);
    for (const ex of Object.values(published.approachExposure)) {
      const v = Object.values(ex);
      expect(v.length).toBe(5);
      v.slice(1).forEach((x, i) => expect(x).toBeGreaterThanOrEqual(v[i]));
    }
    expect(['T1', 'T2', 'T3', 'T6', 'T7', 'T10', 'T11', 'T12'].map(exposureRegion)).toEqual(['T1-T2', 'T1-T2', 'T3-T6', 'T3-T6', 'T7-T10', 'T7-T10', 'T11-T12', 'T11-T12']);
    for (const a of Object.values(APPROACHES)) expect(a.removes.refIds.length, a.id).toBeGreaterThan(0);
    for (const [k, st] of Object.entries(APPROACH_STATEMENTS)) if (k !== 'view') expect(st.refIds.length, k).toBeGreaterThan(0);
    // the views turn further to the side in the order of the resections
    const angles = Object.values(APPROACHES).map((a) => a.viewAngle);
    expect([...angles].sort((a, b) => a - b)).toEqual(angles);
  });
  it('an approach shows the disc, the sac and the level root, with the two vertebrae see-through; the link round-trips', () => {
    const s = decodeSpine('#/atlas?r=thoracic&lv=T6&ap=ctv.R');
    expect(s.approach).toEqual({ id: 'ctv', side: 'R' });
    expect(decodeSpine(encodeSpine(s)).approach).toEqual({ id: 'ctv', side: 'R' });
    const p = spinePlan(s);
    for (const id of [...p.looks.keys(), ...p.focusIds]) expect(spineScene.catalog.byId.has(id), id).toBe(true);
    expect([p.looks.get('sp_t6'), p.looks.get('sp_t7')]).toEqual(['context', 'context']);
    expect([p.looks.get('sp_disc_t6_t7'), p.looks.get('sp_dural_sac'), p.looks.get('sp_root_t6')]).toEqual(['primary', 'primary', 'primary']);
    expect(p.looks.get('sp_root_t8')).toBe('context');
    // roots outside the region stay hidden
    expect(p.looks.get('sp_root_l4')).toBe('hidden');
    // lumbar levels and unknown approaches have none
    expect(decodeSpine('#/atlas?r=lumbar&lv=L4&ap=ctv.R').approach).toBeNull();
    expect(decodeSpine('#/atlas?r=thoracic&lv=T6&ap=xx.R').approach).toBeNull();
  });
});

describe('cervical region (phase 2a)', () => {
  it('is built: C1-C7 with the discs C2-C3 to C7-T1, roots C1-C8, the vertebral artery and the neck', () => {
    const r = REGION.get('cervical')!;
    expect(r.levels).toEqual(['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7']);
    for (const id of ['sp_c1', 'sp_c7', 'sp_t1', 'sp_dural_sac', 'sp_disc_c2_c3', 'sp_disc_c7_t1', 'sp_root_c8', 'sp_root_c3', 'sp_root_c1', 'sp_root_c2', 'sp_vertebral_artery',
      'sp_cca_left', 'sp_ijv_right', 'sp_trachea', 'sp_esophagus', 'sp_thyroid', 'sp_larynx', 'sp_prevertebral_left', 'sp_scm_right']) {
      expect(r.structures, id).toContain(id);
    }
    // no thoracic roots and no lumbar structures in the neck
    expect(r.structures).not.toContain('sp_root_t1');
    expect(r.structures).not.toContain('sp_l1');
  });
  it('names the root that leaves below each level by the cervical rule (C8 between C7 and T1)', () => {
    expect(['C2', 'C5', 'C7', 'T4', 'L4'].map(exitingRoot)).toEqual(['C3', 'C6', 'C8', 'T4', 'L4']);
    expect(CERVICAL_GEOM.map((g) => g.pair)).toEqual(['C2-C3', 'C3-C4', 'C4-C5', 'C5-C6', 'C6-C7', 'C7-T1']);
    for (const g of CERVICAL_GEOM) {
      expect(g.foramenMeasured, g.pair).toBe(false);
      expect(g.canal!.width, g.pair).toBeGreaterThan(18);
      expect(g.canal!.depth, g.pair).toBeGreaterThan(10);
    }
    // C7-T1 is measured in both chains; the cervical entry is the one used
    expect(GEOM_BY_LEVEL.get('C7')).toBe(CERVICAL_GEOM[5]);
    for (const n of [3, 4, 5, 6, 7, 8]) expect(SP.get(`sp_root_c${n}`)!.derivation, `C${n}`).toContain('lower part of the');
  });
  it('the vertebral artery enters at a level where the foramina above it are all found; its sides are left and right', async () => {
    const order = ['C7', 'C6', 'C5', 'C4', 'C3'];
    for (const sd of ['L', 'R'] as const) {
      const e = VERTEBRAL_ARTERY.entry[sd];
      expect(order, sd).toContain(e);
      for (const lv of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'].slice(0, 7 - order.indexOf(e) - 1)) expect(VERTEBRAL_ARTERY.foramina[lv][sd], `${lv}${sd}`).toBeTruthy();
    }
    const m = await nodeMeans(SP.get('sp_vertebral_artery')!.file);
    expect(m.L[0]).toBeLessThan(m.R[0]);
    for (const k of ['vaSegments', 'vaEntry', 'vaGroove', 'vaHighRiding', 'cervicalRootRule', 'cervicalRootDisc', 'c1Root', 'c2Root', 'c2Ganglion', 'c2Drawn'] as const) expect(STATEMENTS[k].refIds.length, k).toBeGreaterThan(0);
  });
  it('the C1 and C2 roots are drawn by their own rules: each on its own side and off the schematic artery, C1 sideways in the groove under the lifted artery, the C2 ganglion at its measured size behind the joint', async () => {
    // (neither has an intervertebral foramen: pipeline/spine_build.py upper_cervical_roots, after the artery)
    for (const lv of ['C1', 'C2'] as const) {
      const st = SP.get(`sp_root_${lv.toLowerCase()}`)!;
      expect(st.schematic, lv).toBe(true);
      expect(st.derivation, lv).not.toContain('lower part of the');
      const m = await nodeMeans(st.file);
      expect(m.L[0], lv).toBeLessThan(m.R[0]);
      const u = PLACED.upperCervicalRoots[lv];
      // each leaves the sac on its own side: the left one's place left of the right one's, the mesh further out
      expect(u.L.leavesSac[0], lv).toBeLessThan(u.R.leavesSac[0]);
      expect(m.L[0], lv).toBeLessThan(u.L.leavesSac[0] + 1);
      expect(m.R[0], lv).toBeGreaterThan(u.R.leavesSac[0] - 1);
      for (const sd of ['L', 'R'] as const) expect(u[sd].rootToArteryMm, `${lv}${sd}`).toBeGreaterThanOrEqual(0);
    }
    // the C1 root above the C2 root, both above the C3 root
    const z = async (id: string) => (await nodeMeans(SP.get(id)!.file)).L[2];
    expect(await z('sp_root_c1')).toBeGreaterThan(await z('sp_root_c2'));
    expect(await z('sp_root_c2')).toBeGreaterThan(await z('sp_root_c3'));
    for (const sd of ['L', 'R'] as const) {
      const c1 = PLACED.upperCervicalRoots.C1[sd], c2 = PLACED.upperCervicalRoots.C2[sd], va = PLACED.vertebralArtery[sd];
      // the C1 root runs sideways in the artery's groove (the owner's correction of 2 December 2026: not back over the
      // arch): from near the sac out to beside the lateral mass, on the arch, straight below the artery, nothing of it
      // behind the arch's posterior edge, ending where the rule puts the groove's lateral end
      expect(c1.lateralEndFromMidlineMm - c1.medialEndFromMidlineMm, sd).toBeGreaterThan(8);
      expect(c1.lateralEndFromMidlineMm, sd).toBeGreaterThanOrEqual(c1.groovePointFromMidlineMm);
      expect(Math.abs(c1.lateralEnd[0] - c1.leavesSac[0]), sd).toBeGreaterThan(8);
      expect(Math.abs(c1.lateralEnd[1] - c1.leavesSac[1]), sd).toBeLessThan(4);     // (hardly backwards or forwards)
      expect(c1.offArchMm, sd).toBeLessThanOrEqual(1.5);
      expect(c1.besideArteryMm, sd).toBeLessThanOrEqual(2);
      expect(c1.arteryAboveMm, sd).toBeGreaterThan(0);
      expect(c1.behindArchMm, sd).toBeLessThanOrEqual(0.5);
      expect(c1.endToGrooveEndMm, sd).toBeLessThanOrEqual(1.5);
      expect(c1.belowSacEndMm, sd).toBeGreaterThanOrEqual(0);
      // the artery is lifted over it by what a 2-mm root and its two clearances of 0.4 mm need
      expect(c1.roomNeededMm, sd).toBeCloseTo(2.8, 5);
      expect(c1.roomUnderArteryMm, sd).toBeGreaterThanOrEqual(c1.roomNeededMm);
      expect(va.liftMm, sd).toBeCloseTo(2.5, 5);
      expect(va.overGrooveMm, sd).toBeGreaterThanOrEqual(2.8);
      // the C2 ganglion at Li C 2025's measured size, behind the joint's posterior margin, its inner end and its outer
      // end within the ranges Li C 2025 measured (1.9-5.8 mm from the sac, 6.1-12.2 mm from the artery); the dorsal
      // ramus ends on the bone; no ventral stub is drawn
      expect(c2.ganglionSizeMm, sd).toEqual([5.47, 4.54]);
      expect(c2.ganglionScale, sd).toBe(PLACED.ganglionScale[`C2${sd}`]);
      expect(c2.ganglionBehindJointMm, sd).toBeGreaterThan(0);
      expect(c2.innerEndToSacMm, sd).toBeGreaterThanOrEqual(1.9);
      expect(c2.innerEndToSacMm, sd).toBeLessThanOrEqual(5.8);
      expect(c2.outerEndToArteryMm, sd).toBeGreaterThanOrEqual(6.1);
      expect(c2.outerEndToArteryMm, sd).toBeLessThanOrEqual(12.2);
      expect(c2.gonTurnOffBoneMm, sd).toBeLessThanOrEqual(3);
      expect(c2, sd).not.toHaveProperty('ventralRamusMm');
    }
    expect(STATEMENTS.c2Drawn.text).toMatch(/ventral ramus and the muscle are not drawn/);
    expect(STATEMENTS.c1Drawn.text).not.toMatch(/back over the arch|behind it/);
    // the cards' rule for C3-C8 no longer speaks of C1 and C2 (Moreno 2021 writes "From C1 to C7" in a passage on the
    // middle and lower neck)
    expect(STATEMENTS.cervicalRootRule.text).toContain('from C3 to C7');
    expect(STATEMENTS.cervicalRootRule.text).not.toContain('from C1');
  });
  it('the foramina transversaria are given as the CT’s own bone leaves them, the drawn bone’s beside where it differs (C3)', () => {
    // (decision 8: the drawn bone's smoothing narrows a thin-walled foramen; the cards lead with the CT's measure)
    for (const [lv, fo] of Object.entries(VERTEBRAL_ARTERY.foramina)) {
      for (const sd of ['L', 'R'] as const) if (fo[sd]) expect(fo[sd]!.ct, `${lv}${sd}`).not.toBeNull();
    }
    const c3 = VERTEBRAL_ARTERY.foramina.C3;
    for (const sd of ['L', 'R'] as const) expect(c3[sd]!.ct!.area - c3[sd]!.area, sd).toBeGreaterThanOrEqual(5);
  });
  it('the anterior approach (ACDF) shows the disc, the carotid sheath, the viscera and the prevertebral muscles; the link round-trips', () => {
    const s = decodeSpine('#/atlas?r=cervical&lv=C5&ap=acdf.L');
    expect(s.approach).toEqual({ id: 'acdf', side: 'L' });
    expect(decodeSpine(encodeSpine(s)).approach).toEqual({ id: 'acdf', side: 'L' });
    // only at cervical levels; the dorsal approaches only at thoracic ones
    expect(decodeSpine('#/atlas?r=thoracic&lv=T6&ap=acdf.L').approach).toBeNull();
    expect(decodeSpine('#/atlas?r=cervical&lv=C5&ap=ctv.L').approach).toBeNull();
    const p = spinePlan(s);
    for (const id of [...p.looks.keys(), ...p.focusIds]) expect(spineScene.catalog.byId.has(id), id).toBe(true);
    expect([p.looks.get('sp_c5'), p.looks.get('sp_c6')]).toEqual(['context', 'context']);
    for (const id of ['sp_disc_c5_c6', 'sp_cca_left', 'sp_ijv_left', 'sp_trachea', 'sp_esophagus', 'sp_prevertebral_left', 'sp_vertebral_artery']) expect(p.looks.get(id), id).toBe('primary');
    expect(p.looks.get('sp_scm_left')).toBe('context');
    expect(p.looks.get('sp_root_c6')).toBe('context');
    for (const st of Object.values(ACDF_STATEMENTS)) for (const r of st.refIds) expect(SP_REFS.has(r), r).toBe(true);
    expect(['C2', 'C2-C3', 'C3', 'C3-C4', 'C4', 'C4-C5', 'C5', 'C5-C6', 'C6', 'C6-C7', 'C7', 'C7-T1', 'T1']).toContain(NECK_LANDMARKS.cricoidInferior.level);
  });
  it('a cervical level plan references only catalogue entries and draws the neck on its own layers', () => {
    const p = spinePlan({ region: 'cervical', level: 'C5', sel: null });
    for (const id of [...p.looks.keys(), ...p.focusIds]) expect(spineScene.catalog.byId.has(id), id).toBe(true);
    expect(p.looks.get('sp_c5')).toBe('primary');
    expect(p.looks.get('sp_disc_c5_c6')).toBe('primary');
    expect(p.looks.get('sp_trachea')).toBe('primary');
    expect(p.looks.get('sp_l4')).not.toBe('primary');
    expect(SP.get('sp_trachea')!.layer).toBe('viscera');
    expect(SP.get('sp_cca_left')!.layer).toBe('vessels');
  });
});

describe('spine craniocervical junction (its own CT)', () => {
  it('is a region of its own: the occiput, C1-C3, the canal contents and its two roots, nothing of the whole-spine CT, not even ghosted', () => {
    const r = REGION.get('ccj')!;
    expect(r.ready).toBe(true);
    expect(r.levels).toEqual([]);     // (no level, so no virtual screw and no drilling in this view)
    expect([...r.structures].sort()).toEqual(['sp_ccj_c1', 'sp_ccj_c2', 'sp_ccj_c3', 'sp_ccj_dural_sac', 'sp_ccj_occiput', 'sp_ccj_root_c1', 'sp_ccj_root_c2']);
    expect(r.description).toMatch(/C1 and C2 nerve roots \(schematic; no vertebral artery is drawn in this view\)/);
    const p = spinePlan({ ...defaultSpineState(), region: 'ccj' });
    for (const st of SP_MANIFEST.structures) expect(p.looks.get(st.id), st.id).toBe(r.structures.includes(st.id) ? 'primary' : 'hidden');
    // and the junction is never drawn with the other regions
    for (const reg of ['lumbar', 'thoracic', 'cervical'] as const) {
      const q = spinePlan({ ...defaultSpineState(), region: reg });
      for (const id of r.structures) expect(q.looks.get(id), `${reg} ${id}`).toBe('hidden');
    }
  });

  it('its measurements lie within the ranges of 500 adults; its landmarks are in place; each measurement is sourced', () => {
    const m = CCJ.measurements;
    const range: Record<string, [number, number]> = { adi: [0.36, 2.92], padi: [13.11, 26.81], mcrae: [28.53, 43.11], bdi: [1.66, 9.34], bai: [2.54, 11.34], cca: [116.03, 179.62] };
    for (const [k, [lo, hi]] of Object.entries(range)) { expect(m[k as 'adi'], k).toBeGreaterThanOrEqual(lo); expect(m[k as 'adi'], k).toBeLessThanOrEqual(hi); }
    expect(m.densBelowMcRae).toBeGreaterThan(0);
    const L = CCJ.landmarks;
    expect(Math.hypot(...L.densTip)).toBeLessThan(1);           // the origin
    expect(L.basion[1]).toBeGreaterThan(L.opisthion[1]);        // the basion in front of the opisthion
    expect(L.basion[2]).toBeGreaterThan(L.densTip[2]);          // and above the dens
    expect(Math.hypot(L.basion[1] - L.opisthion[1], L.basion[2] - L.opisthion[2])).toBeCloseTo(m.mcrae, 0);
    expect(Math.hypot(L.basion[1] - L.densTip[1], L.basion[2] - L.densTip[2])).toBeCloseTo(m.bdi, 0);
    expect(CCJ_MEASURES.map((x) => x.id).sort()).toEqual(['adi', 'bai', 'bdi', 'cca', 'mcrae', 'padi']);
    for (const x of CCJ_MEASURES) for (const st of [x.definition, x.normal]) expect(st.refIds.every((r) => SP_REFS.has(r)), x.id).toBe(true);
    // audit E-006, E-007, E-011: the usual limits, sourced; no unverified 19 mm
    const normal = Object.fromEntries(CCJ_MEASURES.map((x) => [x.id, x.normal]));
    expect(normal.adi.text).toMatch(/under 3 mm in adults and under 5 mm in children/);
    expect(normal.adi.refIds).toEqual(['fidan2026', 'li2025', 'yang2014']);
    expect(normal.padi.text).toMatch(/less than 14 mm predicts paralysis/);
    expect(normal.padi.text).not.toMatch(/19 mm/);
    for (const k of ['bdi', 'bai']) expect(normal[k].text, k).toMatch(/Harris’s limit on radiographs.*12 mm or less/);
    expect(normal.cca.refIds).toEqual(['fidan2026', 'botelho2013']);
    expect(CCJ.image.file).toBe('assets/spine/ccj_midsag.png');
  });

  it('its C1 and C2 roots are the cervical region\'s, drawn by the same rules without an artery: C1 sideways in the groove found on the bone, leaving between the occiput and the atlas; the C2 ganglion at its measured size behind the joint', async () => {
    // (pipeline/spine_ccj.py roots -> spine_build.upper_roots: one implementation for both CTs; no vertebral artery is
    // drawn in this view, the owner's decision of 2 December 2026)
    const R = CCJ.placed.upperCervicalRoots;
    const bones = await Promise.all(['sp_ccj_occiput', 'sp_ccj_c1', 'sp_ccj_c2', 'sp_ccj_c3'].map((id) => meshSoup(SP.get(id)!.file)));
    for (const lv of ['C1', 'C2'] as const) {
      const st = SP.get(`sp_ccj_root_${lv.toLowerCase()}`)!, cerv = SP.get(`sp_root_${lv.toLowerCase()}`)!;
      expect(st.schematic, lv).toBe(true);
      expect([st.category, st.layer, st.colour.token, st.region], lv).toEqual([cerv.category, cerv.layer, cerv.colour.token, 'ccj']);
      expect(st.level, lv).toBeUndefined();        // (as the junction's bones: nothing here is picked by level)
      expect(st.name, lv).toBe(`${lv} nerve root (junction CT)`);
      expect(st.derivation, lv).toMatch(/vertebral artery.* not drawn/);
      const m = await nodeMeans(st.file);
      expect(m.L[0], lv).toBeLessThan(0);
      expect(m.R[0], lv).toBeGreaterThan(0);
      const u = R[lv];
      expect(u.L.leavesSac[0], lv).toBeLessThan(u.R.leavesSac[0]);
      expect(m.L[0], lv).toBeLessThan(u.L.leavesSac[0] + 1);
      expect(m.R[0], lv).toBeGreaterThan(u.R.leavesSac[0] - 1);
      for (const sd of ['L', 'R'] as const) {
        // nothing is measured against an artery here, and each root lies out of the bone as drawn
        for (const k of ['rootToArteryMm', 'outerEndToArteryMm', 'roomUnderArteryMm', 'besideArteryMm']) expect(u[sd], `${lv}${sd}`).not.toHaveProperty(k);
        expect(CCJ.placed.rootInBoneMm[`${lv}${sd}`].root, `${lv}${sd}`).toBeLessThanOrEqual(0.5);
        expect(u[sd].rootToBoneMm, `${lv}${sd}`).toBeGreaterThanOrEqual(0);
      }
      // and out of the bones as they are shipped: no vertex of a root inside the occiput, the atlas, the axis or C3
      const soup = await meshSoup(st.file);
      for (const b of bones) expect(pointsInside(soup.P, b.P, b.T), lv).toBe(0);
    }
    expect(CCJ.placed.rootInBoneMm.C1L.ganglion).toBeUndefined();
    expect(CCJ.placed.ganglionScale).not.toHaveProperty('C1L');
    const z = async (id: string) => (await nodeMeans(SP.get(id)!.file)).L[2];
    expect(await z('sp_ccj_root_c1')).toBeGreaterThan(await z('sp_ccj_root_c2'));
    for (const sd of ['L', 'R'] as const) {
      const c1 = R.C1[sd], c2 = R.C2[sd];
      // the C1 root runs sideways in the groove as the bone shows it: the groove holds the point the artery's rule
      // takes on the arch, the lateral mass stands at least a root's thickness (2 mm) above its floor all along it,
      // the root lies on the arch with nothing of it behind the arch's posterior edge and ends at the groove's end
      const [g0, g1] = c1.grooveFromMidlineMm;
      expect(g1 - g0, sd).toBeGreaterThan(5);
      expect(g0, sd).toBeLessThanOrEqual(c1.groovePointFromMidlineMm);
      expect(g1, sd).toBeGreaterThanOrEqual(c1.groovePointFromMidlineMm);
      expect(c1.grooveWallMm[0], sd).toBeGreaterThanOrEqual(2);
      // it comes off the sac sideways onto the arch, medial of the groove, and runs through the groove to its end
      expect(c1.medialEndFromMidlineMm, sd).toBeLessThanOrEqual(g0);
      expect(c1.lateralEndFromMidlineMm, sd).toBe(g1);
      expect(c1.sacToGrooveMm, sd).toBeLessThan(3);
      expect(Math.abs(c1.medialEnd[1] - c1.leavesSac[1]), sd).toBeLessThan(1.5);    // (off the sac sideways, not backwards)
      expect(Math.abs(c1.lateralEnd[0] - c1.leavesSac[0]), sd).toBeGreaterThan(8);
      expect(c1.lateralEnd[1] - c1.leavesSac[1], sd).toBeGreaterThan(-1);           // (nothing of its course runs back
      expect(c1.lateralEnd[1] - c1.leavesSac[1], sd).toBeLessThan(6);               // over the arch; it ends further forward)
      expect(c1.offArchMm, sd).toBeLessThanOrEqual(1.5);
      expect(c1.behindArchMm, sd).toBeLessThanOrEqual(0.5);
      expect(c1.endToGrooveEndMm, sd).toBeLessThanOrEqual(1.5);
      // Singla 2023's ten cadavers: the groove's medial edge 17.2 (right) and 16.7 mm (left) from the midline
      expect(Math.abs(g0 - 17), sd).toBeLessThan(3);
      // this CT reaches the occipital bone: the root leaves the sac between the occiput above and the atlas below,
      // below the opisthion, where the sac's segmentation is still whole, and stays clear of the occiput
      expect(c1.belowSacEndMm, sd).toBeGreaterThan(3);
      expect(c1.exitToOcciputMm, sd).toBeGreaterThan(0);
      expect(c1.exitToAtlasMm, sd).toBeGreaterThan(0);
      expect(c1.rootToOcciputMm, sd).toBeGreaterThan(0.4);
      expect(c1.leavesSac[2], sd).toBeLessThan(CCJ.landmarks.opisthion[2]);
      // the C2 ganglion at Li C 2025's measured size behind the joint, its inner end within Li's range from the sac
      expect(c2.ganglionSizeMm, sd).toEqual([5.47, 4.54]);
      expect(c2.ganglionScale, sd).toBe(CCJ.placed.ganglionScale[`C2${sd}`]);
      expect(c2.ganglionBehindJointMm, sd).toBeGreaterThan(0);
      expect(c2.innerEndToSacMm, sd).toBeGreaterThanOrEqual(1.9);
      expect(c2.innerEndToSacMm, sd).toBeLessThanOrEqual(5.8);
      expect(c2.gonTurnOffBoneMm, sd).toBeLessThanOrEqual(3);
      expect(c2.gonTurn[2], sd).toBeLessThan(c2.ganglionCentre[2]);       // the dorsal ramus runs down
      expect(c2.gonTurn[1], sd).toBeLessThan(c2.ganglionCentre[1]);       // and back
    }
    // the texts: each view says what it shows of the C1 root's exit and of the artery
    expect(STATEMENTS.ccjC1Drawn.text).toMatch(/between the occipital bone above and the atlas’s posterior arch below/);
    expect(STATEMENTS.ccjC1Drawn.text).toMatch(/No vertebral artery is drawn in this view, so the groove is found on the bone alone/);
    expect(STATEMENTS.c1Drawn.text).toMatch(/is not shown here; the craniocervical view, from another CT that reaches the occipital bone, shows it\.$/);
    expect(STATEMENTS.ccjC2Drawn.text).toMatch(/the ventral ramus, the muscle and the vertebral artery are not drawn in this view\.$/);
    expect(STATEMENTS.c2Drawn.text).toMatch(/is a drawing choice; the ventral ramus and the muscle are not drawn\.$/);
    // (the two views' C2 texts are one text with two endings)
    expect(STATEMENTS.ccjC2Drawn.text.slice(0, 600)).toBe(STATEMENTS.c2Drawn.text.slice(0, 600));
    expect(STATEMENTS.grooveMedialEdge.refIds).toEqual(['singla2023']);
    expect(CCJ.note).toMatch(/no vertebral artery is drawn in this view/);
  });

  it('the measurement shown is in the link, and only in the junction', () => {
    const s = { ...defaultSpineState(), region: 'ccj' as const, measure: 'bdi' as const };
    expect(decodeSpine(encodeSpine(s)).measure).toBe('bdi');
    expect(decodeSpine('#/atlas?r=cervical&cm=bdi').measure).toBeNull();
    expect(decodeSpine('#/atlas?r=ccj&cm=nonsense').measure).toBeNull();
  });
});

// The site audit's E-012 to E-018 (the owner's choices of 16 November 2026).
describe('spine texts and sources (audit E-012 to E-018)', () => {
  const refs = SP_MANIFEST.references;
  const NOT_OPEN = 'Checked against its abstract: the full text is not open access.';

  it('E-012: C5 palsy is given by operation, not as an injury of the anterior approach', () => {
    const t = ACDF_STATEMENTS.nerves;
    expect(t.text).not.toMatch(/4\.6–10%/);
    expect(t.text).toMatch(/C5 palsy .* follows cervical decompression from the front or from behind/);
    expect(t.text).toMatch(/21,231 patients .* 4% after anterior decompression and fusion, against 6% after laminoplasty and 10% after laminectomy and fusion/);
    expect(t.refIds).toEqual(['hasan2025', 'muthu2026']);
  });

  it('E-013: a reference checked only against its abstract says so; the breach grades rest on the open paper that gives them', () => {
    const abstractOnly = ['merckaert2015', 'hasegawa1996', 'downs2011', 'lee2008', 'gertzbein1990', 'lehman2003', 'lehmankuklo2003', 'kshettry2015', 'tanaka2000', 'hong2008', 'bruneau2006'];
    for (const k of abstractOnly) expect(refs[k].citation.endsWith(NOT_OPEN), k).toBe(true);
    expect(refs.valenzuela2026.citation).toMatch(/Checked against its abstract\.$/);
    expect(refs.rupp2021.citation).toMatch(/the values shown come from its worksheet\. Free to read in PubMed Central\.$/);
    expect(refs.fardon2014.citation).toMatch(/Checked against its abstract; its definitions are given as two open reviews quote them \(Eslami 2026, Ahn 2022\)\.$/);
    // no other reference carries a note (Tudose 2026 is open at its publisher and was read there)
    const noted = Object.entries(refs).filter(([, r]) => /Checked against|Free to read/.test(r.citation)).map(([k]) => k).sort();
    expect(noted).toEqual([...abstractOnly, 'valenzuela2026', 'rupp2021', 'fardon2014'].sort());
    expect(STATEMENTS.grades.refIds).toEqual(['miyamoto2025', 'gertzbein1990']);
    expect(STATEMENTS.grades.text).toMatch(/A no breach, B up to 2 mm, C 2–4 mm, D 4–6 mm, E more than 6 mm/);
  });

  it('E-014: every listed reference is cited; the chord has published values, and the text says by how much this CT’s are longer', () => {
    // (Zindrick 1987 was cited nowhere and is gone; Fardon 2014 is cited for the terms)
    expect(refs.zindrick1987).toBeUndefined();
    expect(HERNIA_STATEMENTS.types.refIds).toContain('fardon2014');
    const dirs = ['src/spine', 'src/ui'].map((d) => new URL(`../../${d}/`, import.meta.url));
    const src = dirs.flatMap((d) => readdirSync(d).filter((f) => (d.pathname.endsWith('/ui/') ? f.startsWith('spine-') : true) && f.endsWith('.ts'))
      .map((f) => readFileSync(new URL(f, d), 'utf8'))).join('\n');
    const uncited = Object.keys(refs).filter((k) => !src.includes(`'${k}'`));
    expect(uncited).toEqual([]);
    // read from the papers' tables (pipeline/spine_published.py)
    expect(published.levels.L1.chordSaudi).toEqual({ meanSd: [49.18, 3.29], n: 300 });
    expect(published.levels.L5.chordSaudi).toEqual({ meanSd: [47.63, 3.45], n: 300 });
    expect(published.thoracic.T1.chordSoh).toEqual({ meanSd: [34.0, 4.6], n: 45 });
    expect(published.thoracic.T12.chordSoh).toEqual({ meanSd: [47.0, 4.6], n: 87 });
    // the statement's figures, from the data. The chord is measured as the two studies measure theirs (the owner's
    // choice of 17 November 2026: in the axial plane only; until then it ran along the fitted axis and was 12 to 19 mm
    // longer than the lumbar means): lumbar 2 to 11 mm above the mean, thoracic from 2 mm below it to 11 mm above
    const LUMBAR = ['L1', 'L2', 'L3', 'L4', 'L5'], THORACIC = Array.from({ length: 12 }, (_, i) => `T${i + 1}`);
    const peds = (levels: string[]) => levels.flatMap((lv) => (['L', 'R'] as const).map((sd) => ({ lv, sd, p: SCREW_LEVELS[lv].pedicle![sd] })));
    const lumPub = (lv: string) => (published.levels as Record<string, { chordSaudi: { meanSd: number[] } }>)[lv].chordSaudi.meanSd;
    const thoPub = (lv: string) => (published.thoracic as unknown as Record<string, { chordSoh: { meanSd: number[] } }>)[lv].chordSoh.meanSd;
    const span = (v: number[]) => [Math.min(...v), Math.max(...v)];
    const lum = peds(LUMBAR).map(({ lv, p }) => p.chord - lumPub(lv)[0]), tho = peds(THORACIC).map(({ lv, p }) => p.chord - thoPub(lv)[0]);
    expect(span(lum).map(Math.round)).toEqual([2, 11]);
    expect(span(tho).map(Math.round)).toEqual([-2, 11]);
    // in the studies' own standard deviations
    expect(Math.max(...peds(LUMBAR).map(({ lv, p }) => (p.chord - lumPub(lv)[0]) / lumPub(lv)[1])).toFixed(1)).toBe('3.4');
    expect(Math.max(...peds(THORACIC).map(({ lv, p }) => Math.abs(p.chord - thoPub(lv)[0]) / thoPub(lv)[1])).toFixed(1)).toBe('2.0');
    expect(STATEMENTS.publishedChord.text).toMatch(/the lumbar chord is 2 to 11 mm longer than the published mean, up to 3\.4 of that study’s standard deviations; the thoracic one lies from 2 mm below the mean to 11 mm above it, up to 2\.0 standard deviations/);
    // how much the chord changes with the line's height (the same line up to 2 mm lower and higher): each chord lies in
    // its band, and the bands are wide in the lumbar spine
    for (const { lv, sd, p } of peds([...THORACIC, ...LUMBAR, 'C7'])) {
      expect(p.chordBand[0], `${lv}${sd}`).toBeLessThanOrEqual(p.chord);
      expect(p.chordBand[1], `${lv}${sd}`).toBeGreaterThanOrEqual(p.chord);
    }
    const widths = (levels: string[]) => span(peds(levels).map(({ p }) => p.chordBand[1] - p.chordBand[0]));
    expect(widths(LUMBAR).map(Math.round)).toEqual([3, 12]);
    expect(widths(THORACIC).map((x) => x.toFixed(1))).toEqual(['0.4', '4.3']);
    expect(STATEMENTS.publishedChord.text).toMatch(/the chord changes by 3 to 12 mm at the lumbar levels and by 0\.4 to 4\.3 mm at the thoracic ones/);
    // the length along the fitted axis stays in the data (the thoracic anatomic start's path), off the card: in the
    // lumbar spine it is 2 to 13 mm longer than the chord
    expect(span(peds(LUMBAR).map(({ p }) => p.axisChord - p.chord)).map(Math.round)).toEqual([2, 13]);
    for (const { lv, sd, p } of peds(THORACIC)) expect(SCREW_LEVELS[lv].start.at![sd].chord, `${lv}${sd}`).toBe(p.axisChord);
    expect(STATEMENTS.pedicleMethod.text).toMatch(/in the vertebra’s own axial plane \(parallel to its upper endplate\) through the centre of the isthmus/);
    expect(STATEMENTS.pedicleMethod.text).toMatch(/it is not the length along the fitted axis/);
    expect(STATEMENTS.publishedChord.text).not.toMatch(/has not been worked out/);
    expect(STATEMENTS.publishedChord.text).toMatch(/do not read the measured chord as a screw length/);
    expect(STATEMENTS.publishedChord.refIds).toEqual(['soh2021', 'arockiaraj2025']);
  });

  it('E-015: a reference’s link is called what it is, and the two AO pages are two references', () => {
    expect(linkLabel(refs.hasan2025.url)).toBe('DOI');
    expect(linkLabel(refs.isncsci2019.url)).toBe('PDF');
    expect(linkLabel(refs.aosurgeryref.url)).toBe('Web page');
    expect(Object.values(refs).filter((r) => linkLabel(r.url) !== 'DOI').length).toBe(3);
    expect(refs.aosurgeryref.url).toMatch(/c2-pars-screw-insertion$/);
    expect(refs.aosurgeryrefpedicle.url).toMatch(/c2-pedicle-screw-insertion$/);
    expect(refs.aosurgeryref.citation).not.toMatch(/pedicle/);
    expect(TECHNIQUES.c2p.start.refIds).toContain('aosurgeryrefpedicle');
    expect(TECHNIQUES.c2p.size.refIds).toContain('aosurgeryrefpedicle');
    expect(TECHNIQUES.c2pars.start.refIds).toContain('aosurgeryref');
    expect(JSON.stringify(TECHNIQUES.c2p)).not.toMatch(/'aosurgeryref'|"aosurgeryref"/);
  });

  it('E-016: the caps on the C2 screws’ start lengths are said to be drawing choices', () => {
    for (const k of ['c2p', 'c2pars', 'c2tl'] as const) expect(TECHNIQUES[k].size.text, k).toMatch(/the cap is .*, a drawing choice and not a limit/);
  });

  it('E-017: abbreviations are written out and the lateral zone has one name', () => {
    expect(LAMINOPLASTY_STATEMENTS.angle.text).toMatch(/Japanese Orthopaedic Association, JOA, score/);
    expect(STATEMENTS.isncsci.text).toMatch(/International Standards for Neurological Classification of Spinal Cord Injury \(ISNCSCI\)/);
    expect(HERNIA_STATEMENTS.cervicalApproach.text).toMatch(/anterior cervical discectomy and fusion \(ACDF\)/);
    expect(ACDF_DRILL_STATEMENTS.drawn.text).toMatch(/anterior cervical discectomy and fusion \(ACDF\); the fusion \(cage, graft or plate\) is not drawn/);
    expect(LESION_ZONES.map(([, label]) => label)).toContain('Far lateral');
    expect(STATEMENTS.lesionLateral.text).toMatch(/^A foraminal or far lateral herniation .*“extreme lateral”/);
    expect(STATEMENTS.prevertebral.text).toMatch(/longus colli, a deep prevertebral muscle/);
  });

  it('E-018: the thoracic levels say what a disc herniation there compresses', () => {
    const t = HERNIA_STATEMENTS.thoracic;
    expect(t.text).toMatch(/0\.1–5% of all disc herniations.*below T7–T8, most often at T11–T12/);
    expect(t.text).toMatch(/Most are central or centrolateral.*30–70% are calcified.*in front of the spinal cord/);
    expect(t.text).toMatch(/71% had myelopathy and 64% radiculopathy \(42% both\)/);
    expect(t.text).toMatch(/the root of the upper vertebra.*T9–T10 herniation compressed the cord and the exiting T9 root/);
    expect(t.refIds).toEqual(['yurtluk2025', 'corazzelli2024', 'hamid2023', 'khan2026']);
    // the rule the card links by: the root of the upper vertebra leaves at the disc below it
    expect(exitingRoot('T9')).toBe('T9');
  });
});
