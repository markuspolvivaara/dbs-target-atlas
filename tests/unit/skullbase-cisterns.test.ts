import { describe, expect, it, vi } from 'vitest';
import { meshSoup } from './glb';
import { CISTERN_IDS, CisternsSchema, crossCheckCisterns, CS_ID, measuredIn, type Cisterns } from '../../src/skullbase/cisterns';
import { CS_BORDERS, CS_EXPECTED, CS_REFS, CS_SOURCES } from '../../src/skullbase/cisterns-text';
import { APPROACH_REF } from '../../src/skullbase/approaches';
import report from '../../src/data/generated/sbv3-cisterns.json';
import manifestJson from '../../src/data/generated/sbv3-manifest.json';

/**
 * The three cisterns skull base v3 takes from its CT (pipeline/skullbase_v3_cisterns.py; the owner's decisions of
 * 14 December 2026), checked on the report and the files the site serves: the report's own checks (and that they catch
 * what they are for), each cistern on its own side of its border planes, the view, and the cards' references.
 */
type S = { id: string; name: string; category?: string; cistern?: string; file: string; centroid: Record<string, number[]> };
const manifest = manifestJson as unknown as { structures: S[] };
const R: Cisterns = CisternsSchema.parse(report);
const clone = (): Cisterns => JSON.parse(JSON.stringify(R)) as Cisterns;

describe('cisterns: the report and its checks', () => {
  it('passes its own checks on the manifest as shipped', () => {
    expect(R.fails).toEqual([]);
    expect(crossCheckCisterns(R, manifest.structures)).toEqual([]);
    for (const c of CISTERN_IDS) {
      const s = manifest.structures.find((x) => x.id === CS_ID[c])!;
      expect(s, c).toBeTruthy();
      expect(s.category).toBe('cistern');
      expect(s.cistern).toBe(c);
      expect(s.centroid.L[0]).toBeLessThan(0);
      expect(s.centroid.R[0]).toBeGreaterThan(0);
      expect(R.checks[c].volumeMl).toBeGreaterThan(0.1);
      expect(R.checks[c].volumeMl).toBeLessThan(2);
    }
    expect(manifest.structures.filter((s) => s.category === 'cistern').map((s) => s.id).sort()).toEqual(Object.values(CS_ID).sort());
  });
  it('the checks catch what they are for', () => {
    const bad = (f: (x: Cisterns) => void) => { const x = clone(); f(x); return crossCheckCisterns(x, manifest.structures); };
    expect(bad((x) => { x.checks.prepontine.fluidShare = 0.5; })).toEqual([expect.stringContaining('prepontine reads as fluid')]);
    expect(bad((x) => { x.checks.interpeduncular.tissueShare = 0.2; })).toEqual([expect.stringContaining('reads as tissue')]);
    expect(bad((x) => { x.checks.suprasellar.intoMm.bone = 1.2; })).toEqual([expect.stringContaining('enters the bone')]);
    expect(bad((x) => { x.checks.suprasellar.vesselsNervesMaxMm = 0.9; })).toEqual([expect.stringContaining('enters a vessel or nerve')]);
    expect(bad((x) => { x.checks.overlap['interpeduncular/prepontine'].depthMm = 0.4; })).toEqual([expect.stringContaining('overlap')]);
    expect(bad((x) => { x.checks.prepontine.outsideZoneMm = 0.3; })).toEqual([expect.stringContaining('beyond its borders')]);
    expect(bad((x) => { x.checks.suprasellar.watertight = false; })).toEqual([expect.stringContaining('not closed')]);
    expect(bad((x) => { x.checks.suprasellar.top!.chiasmHeight += 0.2; })).toEqual([expect.stringContaining('top')]);
    expect(bad((x) => { x.fails = ['x']; })).toEqual([expect.stringContaining('failures')]);
    expect(crossCheckCisterns(R, manifest.structures.filter((s) => s.id !== CS_ID.prepontine))).toEqual([expect.stringContaining('not in the manifest')]);
  });
  it('the suprasellar top: where the fluid ends, capped at the chiasm\'s height on this CT; the fluid above the cap left out', () => {
    const t = R.checks.suprasellar.top!;
    expect(t.fluidEdge + t.chiasmHeight).toBeCloseTo(1, 2);
    expect(t.fluidEdge).toBeGreaterThan(0.5);
    expect(R.top.chiasmZ).toBe(15.48);
    expect(R.leftOut.poolBMl).toBeLessThanOrEqual(R.leftOut.aboveCapMl);
    expect(Object.keys(report)).not.toContain('floor');
  });
  it('contents: measured, the stalk in the suprasellar cistern and the basilar artery in the prepontine', () => {
    expect(measuredIn('suprasellar', R).runs.map((x) => x.name)).toContain('Pituitary stalk');
    expect(measuredIn('prepontine', R).runs[0].name).toBe('Basilar artery');
    for (const c of CISTERN_IDS) for (const n of CS_EXPECTED[c]) expect(manifest.structures.some((s) => s.name === n), n).toBe(true);
  });
});

describe('cisterns: the shipped meshes', () => {
  it('each on its own side of its border planes, and under the cap at the chiasm\'s height', async () => {
    const r = R.rules;
    const p = r.points;
    const side = (n: number[], q: number[], v: number[]) => (v[0] - q[0]) * n[0] + (v[1] - q[1]) * n[1] + (v[2] - q[2]) * n[2];
    const tol = R.params.borderTolMm + 0.02;   // (the files' quantisation)
    for (const c of CISTERN_IDS) {
      const { P } = await meshSoup(`assets/skullbase-v3/${CS_ID[c]}.glb`);
      let worst = -Infinity;
      for (let i = 0; i < P.length; i += 3) {
        const v = [P[i], P[i + 1], P[i + 2]];
        const s1 = side(r.R1.normal, p.dorsum, v), s2 = side(r.R2.normal, p.dorsum, v);
        const x = c === 'suprasellar' ? r.suprasellarX : c === 'interpeduncular' ? r.interpeduncularX : r.prepontineX;
        const out = [x[0] - v[0], v[0] - x[1],
          c === 'suprasellar' ? -s1 : s1, c === 'prepontine' ? s2 : -s2,
          ...(c === 'prepontine' ? [r.R3.z - v[2]] : [v[2] - R.top.chiasmZ])];
        worst = Math.max(worst, ...out);
      }
      expect(worst, c).toBeLessThanOrEqual(tol);
    }
  });
});

describe('cisterns: the view and the cards', () => {
  it('v3: a system of its own, see-through, the only view that draws them', async () => {
    vi.resetModules();
    const g = globalThis as unknown as { document?: unknown };
    const had = 'document' in g;
    g.document = { querySelector: (q: string) => (q.includes('sb-model') ? { content: 'v3' } : null) };
    try {
      const I = await import('../../src/skullbase');
      const G = await import('../../src/skullbase/groups');
      expect(I.crossCheckSb()).toEqual([]);
      expect(G.crossCheckGroups()).toEqual([]);
      const v = G.SB_GROUP.get('cisterns')!;
      expect(v).toMatchObject({ kind: 'system', name: 'Cisterns', boneLook: 'shell' });
      const ids = Object.values(CS_ID);
      expect(v.structures).toEqual(expect.arrayContaining(ids));
      expect([...(v.ghost ?? [])].sort()).toEqual([...ids].sort());
      for (const o of G.SB_GROUPS) if (o.id !== 'cisterns') for (const id of ids) expect(o.structures.includes(id), `${o.id} draws ${id}`).toBe(false);
    } finally {
      if (!had) delete g.document;
    }
  });
  it('v1: no cisterns, no view', async () => {
    vi.resetModules();
    const G = await import('../../src/skullbase/groups');
    expect(G.SB_GROUP.has('cisterns')).toBe(false);
  });
  it('every claim cites references the section lists, and every reference added is cited', () => {
    const claims = [...Object.values(CS_BORDERS), ...Object.values(CS_SOURCES)].flat();
    const used = new Set(claims.flatMap((c) => c.refIds));
    for (const r of used) expect(APPROACH_REF.has(r), r).toBe(true);
    expect(CS_REFS.map((r) => r.id).filter((r) => !used.has(r))).toEqual([]);
    for (const r of CS_REFS) expect(r.pmcid, r.id).toMatch(/^PMC\d+$/);
  });
});
