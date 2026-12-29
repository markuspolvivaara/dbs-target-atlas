import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { insideMask, meshSoup } from './glb';

/**
 * The dissection module's burr holes lie on the bone their craniotomy step removes (the owner's check, December 2026):
 * every burr hole of every approach's craniotomy step, on both sides, within 2 mm of the piece as it is drawn (the
 * nearest surface of the shipped mesh; 0 inside it). pipeline/skullbase_v3_dissection.py stores each side's holes in
 * the craniotomy step's record; the pterional's keyhole (and any hole its flap does not reach) is moved onto the flap
 * by rule (pipeline/skullbase_v3_approach.py, hole_onto_flap, HOLE_REACH_MM). The skull base module's own craniotomies
 * are checked the same way by pipeline/skullbase_v3.py validate(); this module's pipeline has no checking step, so its
 * check runs here, on the files the page loads.
 */
const HOLE_REACH_MM = 2.0;
const read = (f: string) => JSON.parse(readFileSync(new URL(`../../src/data/generated/${f}`, import.meta.url), 'utf8')) as unknown;
type Stage = { id: string; bone: string | null; removed: string; burrHoles?: number[][]; burrHolesPlaced?: number[][]; burrHolesMovedMm?: number[] };
const DX = read('dissection-manifest.json') as { structures: { id: string; file: string }[]; approaches: Record<string, Record<'R' | 'L', { stages: Stage[] }>> };
const SB = read('sbv3-manifest.json') as { structures: { id: string; file: string }[] };
const FILE = new Map([...SB.structures, ...DX.structures].map((s) => [s.id, s.file]));

/** The distance from p to the triangle (a, b, c): to its plane where p's foot falls inside it, else to its nearest edge. */
function toTriangle(p: number[], P: Float64Array, ia: number, ib: number, ic: number): number {
  const a = [P[ia], P[ia + 1], P[ia + 2]], b = [P[ib], P[ib + 1], P[ib + 2]], c = [P[ic], P[ic + 1], P[ic + 2]];
  const sub = (u: number[], v: number[]) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  const dot = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
  const nn = Math.hypot(...n);
  if (nn > 0) {
    const h = dot(ap, n) / nn;
    const f = [p[0] - (h * n[0]) / nn, p[1] - (h * n[1]) / nn, p[2] - (h * n[2]) / nn];
    const d00 = dot(ab, ab), d01 = dot(ab, ac), d11 = dot(ac, ac), af = sub(f, a), d20 = dot(af, ab), d21 = dot(af, ac);
    const den = d00 * d11 - d01 * d01;
    const v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
    if (v >= 0 && w >= 0 && v + w <= 1) return Math.abs(h);
  }
  let best = Infinity;
  for (const [x, y] of [[a, b], [b, c], [c, a]]) {
    const e = sub(y, x);
    const t = Math.min(1, Math.max(0, dot(sub(p, x), e) / Math.max(dot(e, e), 1e-12)));
    best = Math.min(best, Math.hypot(p[0] - x[0] - t * e[0], p[1] - x[1] - t * e[1], p[2] - x[2] - t * e[2]));
  }
  return best;
}

/** How far each point lies from the closed surface (P, T): 0 inside it, else to its nearest triangle (mm). */
function fromSurface(points: number[][], P: Float64Array, T: Uint32Array): number[] {
  const inside = insideMask(Float64Array.from(points.flat()), P, T);
  return points.map((p, i) => {
    if (inside[i]) return 0;
    let d = Infinity;
    for (let t = 0; t < T.length; t += 3) d = Math.min(d, toTriangle(p, P, 3 * T[t], 3 * T[t + 1], 3 * T[t + 2]));
    return d;
  });
}

const CASES = Object.entries(DX.approaches).flatMap(([aid, sides]) => (['R', 'L'] as const).flatMap((sd) => {
  const st = sides[sd].stages.find((s) => s.id === 'craniotomy' && s.burrHoles?.length);
  return st ? [[`${aid} ${sd}`, st] as const] : [];
}));

describe('the dissection module\'s burr holes lie on the bone their craniotomy removes', () => {
  it('each approach with a pterional or retrosigmoid flap records its craniotomy\'s burr holes on both sides', () => {
    expect(CASES.map(([k]) => k).sort()).toEqual(['clinoidectomy L', 'clinoidectomy R', 'farlateral L', 'farlateral R', 'retrosigmoid L', 'retrosigmoid R']);
    for (const [k, st] of CASES.filter(([k]) => k.startsWith('clinoidectomy'))) {
      expect(st.burrHoles, k).toHaveLength(4);
      // (where the sources place them, and how far each was moved onto the flap: the same order)
      expect(st.burrHolesPlaced, k).toHaveLength(4);
      st.burrHoles!.forEach((h, i) => expect(Math.abs(Math.hypot(...h.map((x, j) => x - st.burrHolesPlaced![i][j])) - st.burrHolesMovedMm![i]), `${k} hole ${i + 1}`).toBeLessThan(0.15));
    }
  });

  it('the right temporal hole stays where the sources place it: the skull base pterional and orbitozygomatic, the dissection\'s right', () => {
    // (the hole rule leaves out only a flap's loose fragments, so the right flap, which has none, is read as drawn and its
    // temporal hole, 1.9 mm from the piece, is not moved: pipeline/skullbase_v3_approach.py, drawn_flap; the cards' words
    // for a moved hole are approved for the keyhole only, and the build stops on any other: pterional, mv)
    const AP = read('sbv3-approaches.json') as Record<string, { how: string; burrHoles: number[][]; burrHolesPlaced: number[][]; burrHolesMovedMm: number[] }>;
    const right = CASES.find(([k]) => k === 'clinoidectomy R')![1];
    for (const [k, rec] of [['pterional', AP.pterional], ['orbitozygomatic', AP.orbitozygomatic], ['clinoidectomy R', right]] as const) {
      expect(rec.burrHolesMovedMm![2], `${k}: the temporal hole`).toBe(0);
      expect(rec.burrHoles![2], `${k}: the temporal hole`).toEqual(rec.burrHolesPlaced![2]);
    }
    for (const k of ['pterional', 'orbitozygomatic']) expect(AP[k].how.split('then moved by rule').length - 1, k).toBe(1);
  });

  it('the left pterional flap keeps off the hollow behind the drawn brow', async () => {
    // (the space the scan's defacing blanked out, which the brow and rim drawn from the fitted model close in front: it is no
    // frontal sinus, and a flap that reached it would open a false pocket. The flap keeps 1.5 mm off it, as off the orbit
    // (pipeline/skullbase_v3_approach.py, pterional(), HOLE_ORBIT_MM). Ten points of the hollow (mm), spread over the part of
    // it that lies within 1 mm of the flap drawn without that rule (it then touches 326 voxels of the hollow, now none):
    // measured 29 December 2026. The bar leaves half a millimetre for the cut's smoothed edge: a test's bound)
    const HOLLOW = [[-40.6, 44.0, 36.9], [-44.1, 29.8, 22.7], [-46.6, 35.1, 32.5], [-40.0, 38.0, 32.9], [-48.1, 29.8, 28.5],
      [-42.0, 33.4, 28.0], [-44.4, 39.6, 34.9], [-43.1, 35.8, 30.8], [-45.0, 31.2, 25.9], [-41.1, 41.1, 34.9]];
    const st = CASES.find(([k]) => k === 'clinoidectomy L')![1];
    const { P, T } = await meshSoup(FILE.get(st.bone ?? st.removed)!);
    fromSurface(HOLLOW, P, T).forEach((x, i) => expect(x, `the hollow at ${JSON.stringify(HOLLOW[i])} lies ${x.toFixed(2)} mm from the flap`).toBeGreaterThan(1.0));
  }, 60_000);

  it.each(CASES)('%s: every burr hole within 2 mm of the piece', async (k, st) => {
    const file = FILE.get(st.bone ?? st.removed)!;
    const { P, T } = await meshSoup(file);
    const d = fromSurface(st.burrHoles!, P, T);
    d.forEach((x, i) => expect(x, `${k}: burr hole ${i + 1} ${JSON.stringify(st.burrHoles![i])} lies ${x.toFixed(2)} mm from ${file}`).toBeLessThanOrEqual(HOLE_REACH_MM));
  }, 60_000);
});
