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
const DX = read('dissection-manifest.json') as { structures: { id: string; file: string; replaces?: string }[]; approaches: Record<string, Record<'R' | 'L', { copies: string[]; stages: Stage[] }>> };
const SB = read('sbv3-manifest.json') as { structures: { id: string; file: string; type: string; approach?: string }[] };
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

  describe('the left pterional opening keeps off the hollow behind the drawn brow', () => {
    // (the space the scan's defacing blanked out, which the brow and rim drawn from the fitted model close in front: it is no
    // frontal sinus, and an opening that reached it would open a false pocket. The flap and the drilled ridge both keep 1.5 mm
    // off it, as off the orbit (pipeline/skullbase_v3_approach.py, pterional(), HOLE_ORBIT_MM). Ten points of the hollow (mm),
    // spread over the part of it that lies within 1 mm of the flap drawn without that rule: measured 29 December 2026)
    const HOLLOW = [[-40.6, 44.0, 36.9], [-44.1, 29.8, 22.7], [-46.6, 35.1, 32.5], [-40.0, 38.0, 32.9], [-48.1, 29.8, 28.5],
      [-42.0, 33.4, 28.0], [-44.4, 39.6, 34.9], [-43.1, 35.8, 30.8], [-45.0, 31.2, 25.9], [-41.1, 41.1, 34.9]];
    const L = DX.approaches.clinoidectomy.L;
    const OPENING = [[-52, 20, 26], [-46, 26, 28]];

    it('the flap and the ridge as drawn lie more than 1 mm from it', async () => {
      // (the bar leaves half a millimetre for the cut's smoothed edge: a test's bound)
      for (const id of ['craniotomy', 'ridge']) {
        const st = L.stages.find((x) => x.id === id)!;
        const { P, T } = await meshSoup(FILE.get(st.bone ?? st.removed)!);
        fromSurface(HOLLOW, P, T).forEach((x, i) => expect(x, `the hollow at ${JSON.stringify(HOLLOW[i])} lies ${x.toFixed(2)} mm from the ${id}`).toBeGreaterThan(1.0));
      }
    }, 60_000);

    it('no passage leads from it through the bone left standing, every stage removed', async () => {
      // (the bone kept, not the pieces: in the first build of the new face the pieces kept off the hollow while the leaf of
      // bone between was worn through, a slit about 1 to 2.4 mm wide beside the keyhole. A box round the leaf (z 24 to 42),
      // read every 0.4 mm: the air joined to the hollow inside the box must not reach the air of the opening. Rays run to the
      // left, out of the skull: x is negated, insideMask's rays run along +x)
      const replaced = new Set(DX.structures.filter((s) => L.copies.includes(s.id)).map((s) => s.replaces));
      const files = [...L.copies.map((id) => FILE.get(id)!), ...SB.structures.filter((s) => s.type === 'bone' && !s.approach && !replaced.has(s.id)).map((s) => s.file)];
      const V: number[] = [], F: number[] = [];
      for (const f of files) {
        const { P, T } = await meshSoup(f);
        const base = V.length / 3;
        for (let i = 0; i < P.length; i += 3) V.push(-P[i], P[i + 1], P[i + 2]);
        for (const t of T) F.push(base + t);
      }
      const LO = [-56, 16, 24], N = [55, 80, 45], STEP = 0.4;
      const Q = new Float64Array(3 * N[0] * N[1] * N[2]);
      const at = (i: number, j: number, k: number) => (i * N[1] + j) * N[2] + k;
      for (let i = 0; i < N[0]; i++) for (let j = 0; j < N[1]; j++) for (let k = 0; k < N[2]; k++) Q.set([-(LO[0] + i * STEP), LO[1] + j * STEP, LO[2] + k * STEP], 3 * at(i, j, k));
      // (each point by the majority of five rays a tenth of a millimetre apart, counted by the way the faces look: the bones
      // are meshes that meet at sutures, and a cut bone's patch lies double over the bone in places)
      const VP = Float64Array.from(V), FP = Uint32Array.from(F), votes = new Uint8Array(Q.length / 3);
      for (const [dy, dz] of [[0, 0], [0.1, 0.03], [-0.1, -0.03], [0.03, -0.1], [-0.03, 0.1]]) {
        const inside = insideMask(Q.map((x, i) => x + (i % 3 === 1 ? dy : i % 3 === 2 ? dz : 0)), VP, FP, 2, true);
        for (let i = 0; i < votes.length; i++) votes[i] += inside[i];
      }
      const bone = votes.map((n) => (n >= 3 ? 1 : 0));
      const seen = new Uint8Array(bone.length);
      const cell = (p: number[]) => p.map((x, a) => Math.round((x - LO[a]) / STEP));
      const stack = [cell([-43, 40, 34])];      // (in the hollow, far from its walls)
      for (const [i, j, k] of stack) { expect(bone[at(i, j, k)], 'the hollow is air').toBe(0); seen[at(i, j, k)] = 1; }
      while (stack.length) {
        const c = stack.pop()!;
        for (let a = 0; a < 3; a++) for (const d of [-1, 1]) {
          const n = [...c];
          n[a] += d;
          if (n[a] < 0 || n[a] >= N[a]) continue;
          const q = at(n[0], n[1], n[2]);
          if (!bone[q] && !seen[q]) { seen[q] = 1; stack.push(n); }
        }
      }
      // (the opening: where the flap and the ridge were, a point inside each)
      for (const p of OPENING) expect(bone[at(...(cell(p) as [number, number, number]))], `${JSON.stringify(p)} lies in the opening`).toBe(0);
      for (const p of OPENING) expect(seen[at(...(cell(p) as [number, number, number]))], `the hollow is open to the opening at ${JSON.stringify(p)}`).toBe(0);
    }, 120_000);
  });

  describe.each([['L', -1], ['R', 1]] as const)('the drilling step takes the side wall down to the middle fossa floor: %s', (side, sx) => {
    // (pipeline/skullbase_v3_approach.py, squama_to_floor(); the owner's choice of 29 December 2026. Points (mm) read off the
    // build's voxels on that day; `sx` turns them so that insideMask's rays, along +x, leave the skull at once)
    const D = DX.approaches.clinoidectomy[side];
    // deep in the wall taken, within 4 mm of the cut's lowest voxel, from over the arch's root (y -4) to the front (y 20)
    const WALL = side === 'L' ? [[-53, -3.9, -3.5], [-51.3, 1.7, -2], [-47.9, 7.9, 1.2], [-45.9, 13.8, 4.8], [-39.4, 19.8, 8.3]]
      : [[54.2, -4, -7], [51.5, 1.9, -8.3], [51.3, 7.8, -3.8], [49.6, 14, 1.1], [42.3, 20, 5.2]];
    // bone 1.5 to 3 mm under the cut: the arch's root in the outer part, the roof over the joint in the inner
    const ROOT = side === 'L' ? [[-52, -5, -6.2], [-57.5, -5, -6.5], [-52, -3, -6.8], [-57.5, -3, -7.2], [-50.5, -1, -7], [-55, -1, -7.2], [-47, 1, -6.9], [-53.5, 1, -7.3], [-45, 3, -6.4], [-52, 3, -7.9]]
      : [[53, -5, -11.7], [58.5, -5, -11.4], [51.5, -3, -11.6], [57, -3, -11.7], [51, -1, -11.3], [49.5, 1, -12.6], [47, 3, -11.9]];
    // the two spaces near the cut that hold air on the raw CT (218 mm3 in the left root, 20 mm3 in the right): a point of the
    // space, and the taken bone's nearest voxel
    const LIDS = side === 'L' ? [[[-55, -7.8, -3.3], [-55.1, -7.4, -2.6]], [[-54.7, -4.8, -5.8], [-54.7, -4.4, -5.2]], [[-55, -7.1, -4.2], [-55.2, -6.3, -3.5]], [[-54.5, -6.4, -5], [-54.2, -5.5, -4.4]]]
      : [[[56.9, -6.6, -10.8], [56.8, -6.3, -10.2]], [[55.5, -6.7, -11.9], [55.7, -5.9, -10.2]]];
    const turn = (Q: number[][]) => Float64Array.from(Q.flatMap(([x, y, z]) => [sx * x, y, z]));
    const kept = async () => {
      const replaced = new Set(DX.structures.filter((s) => D.copies.includes(s.id)).map((s) => s.replaces));
      const files = [...D.copies.map((id) => FILE.get(id)!), ...SB.structures.filter((s) => s.type === 'bone' && !s.approach && !replaced.has(s.id)).map((s) => s.file)];
      const V: number[] = [], F: number[] = [];
      for (const f of files) {
        const { P, T } = await meshSoup(f);
        const base = V.length / 3;
        for (let i = 0; i < P.length; i += 3) V.push(sx * P[i], P[i + 1], P[i + 2]);
        for (const t of T) F.push(base + t);
      }
      return [Float64Array.from(V), Uint32Array.from(F)] as const;
    };

    it('the wall goes with the drilled ridge, not with the flap; the arch\'s root and the bone over the joint stay; no air cell is opened', async () => {
      const [P, T] = await kept();
      const inBone = (Q: number[][]) => [...insideMask(turn(Q), P, T, 2, true)];
      expect(inBone(WALL), 'the wall below the opening is gone').toEqual(WALL.map(() => 0));
      for (const [id, want] of [['ridge', 1], ['craniotomy', 0]] as const) {
        const m = await meshSoup(FILE.get(D.stages.find((x) => x.id === id)!.bone!)!);
        const V = m.P.map((x, i) => (i % 3 ? x : sx * x));
        expect([...insideMask(turn(WALL), V, m.T, 2, true)], `the wall in the ${id}'s piece`).toEqual(WALL.map(() => want));
      }
      expect(inBone(ROOT), 'the bone under the cut stands').toEqual(ROOT.map(() => 1));
      // (from the air cell to 1 mm past the taken bone's edge, every 0.05 mm: at least half a millimetre of bone between)
      LIDS.forEach(([c, t], i) => {
        const n = Math.hypot(...t.map((x, k) => x - c[k])), N = Math.round((n + 1) / 0.05);
        const line = Array.from({ length: N }, (_, k) => c.map((x, a) => x + ((t[a] - x) / n) * k * 0.05));
        expect(inBone(line).reduce((a, b) => a + b, 0) * 0.05, `the lid of the air cell at ${JSON.stringify(LIDS[i][0])}`).toBeGreaterThan(0.5);
      });
    }, 60_000);

    it('the drilled piece keeps off the orbit', async () => {
      // (points of the real orbit's soft tissue on the raw CT, those nearest the wall taken, 7.9 mm from it or more; the bar
      // leaves half a millimetre of the rule's 1.5 for the cut's smoothed edge, as the hollow's test above)
      const ORBIT = side === 'L' ? [[-29.2, 25.8, 8.9], [-31.6, 27.1, 12], [-25.8, 23.1, 9.7], [-33.1, 29.4, 8.7], [-28.3, 24.4, 12.8], [-22.5, 20.8, 4.5], [-32.4, 26.9, 15.9], [-34.7, 29.9, 13.7]]
        : [[33, 27.4, 7.7], [35.7, 28.4, 10.6], [36.9, 28, 14.7], [36.4, 25.2, -4.6], [31.1, 24.7, 10.2], [33.7, 25.6, 13.6], [29.4, 25, 6.6], [29.6, 21, 10]];
      const { P, T } = await meshSoup(FILE.get(D.stages.find((x) => x.id === 'ridge')!.bone!)!);
      fromSurface(ORBIT, P, T).forEach((x, i) => expect(x, `the orbit at ${JSON.stringify(ORBIT[i])} lies ${x.toFixed(2)} mm from the drilled piece`).toBeGreaterThan(1.0));
    }, 60_000);

    it('above the wall, the drilled piece keeps the surface it had before the wall was added', async () => {
      // (points (mm) on the piece as it was before, read off that build's mesh on 30 December 2026: the first eight where the
      // first build with the wall had pits and knobs, 0.8 to 1.9 mm off, because the ridge's edge by the pterion was sealed as
      // if it were a pinhole beside the larger opening (Skull.soft(), in_parts); the others spread over the rest. The bar, 0.3 mm,
      // is the test's own)
      const BEFORE = side === 'L' ? [[-48.1, 24.2, 27.6], [-48.4, 26.5, 28.5], [-49.1, 24.7, 29.3], [-46.6, 23.6, 26.6], [-48, 25.3, 29], [-48.5, 25.4, 27.7], [-48.7, 24.6, 28.3], [-47.4, 24.2, 26.7],
        [-41.2, 22.1, 24.5], [-22.1, 14.2, 16.4], [-45.8, 19.2, 14], [-31.8, 20.7, 17.6], [-46.7, 22.8, 34.6], [-39.4, 25.5, 16.2], [-32.7, 23.3, 25.9], [-45.5, 28.2, 28.3]]
        : [[52.3, 27.5, 27.2], [53.7, 20.5, 22.4], [50.8, 23.3, 20.6], [53.2, 23.7, 25.3], [50.6, 28.5, 25.9], [53.4, 21.5, 24.5], [52.1, 21.6, 21.3], [53, 25.4, 26.7],
          [49, 26.4, 21.4], [22.5, 13.4, 14.1], [34.8, 20.5, 20.1], [50.3, 17.3, 27.6], [41, 26.7, 14.1], [43.7, 19.1, 21.5], [28.4, 20.1, 14], [47.5, 22.5, 14]];
      // (the skull base module's pterional, on the right, draws the same piece)
      for (const id of [D.stages.find((x) => x.id === 'ridge')!.bone!, ...(side === 'R' ? ['sb_appr_pterional__ridge'] : [])]) {
        const { P, T } = await meshSoup(FILE.get(id)!);
        for (const q of BEFORE) {
          let d = Infinity;
          for (let t = 0; t < T.length; t += 3) d = Math.min(d, toTriangle(q, P, 3 * T[t], 3 * T[t + 1], 3 * T[t + 2]));
          expect(d, `${id}: its surface at ${JSON.stringify(q)}`).toBeLessThan(0.3);
        }
      }
    }, 60_000);

    it('from the side, the opening\'s edge lies at the floor in front of the temporal burr hole', async () => {
      // (the middle fossa floor's lowest point 35 to 72 mm from the midline, at y 2, 8, 14 and 20, read off the build's voxels
      // of the cranial cavity: a line straight in from the side 3 mm above it meets no bone of the wall, from the arch's
      // inner side to the cavity. Before 29 December 2026 the edge stood 4 to 10 mm above the floor there)
      const FLOOR = side === 'L' ? [[2, -6.2, 60], [8, -2.2, 56], [14, 1.5, 53], [20, 8, 48]] : [[2, -12.1, 60], [8, -7.6, 56], [14, -1.9, 55], [20, 3.1, 52]];
      const [P, T] = await kept();
      for (const [y, z, out] of FLOOR) {
        const line = Array.from({ length: 2 * (out - 38) + 1 }, (_, k) => [out - k * 0.5, y, z + 3]);
        const hit = [...insideMask(Float64Array.from(line.flat()), P, T, 2, true)];
        expect(line.filter((_, k) => hit[k]).map((q) => q[0]), `y ${y}: bone on the line 3 mm over the floor`).toEqual([]);
      }
    }, 60_000);
  });

  it.each(CASES)('%s: every burr hole within 2 mm of the piece', async (k, st) => {
    const file = FILE.get(st.bone ?? st.removed)!;
    const { P, T } = await meshSoup(file);
    const d = fromSurface(st.burrHoles!, P, T);
    d.forEach((x, i) => expect(x, `${k}: burr hole ${i + 1} ${JSON.stringify(st.burrHoles![i])} lies ${x.toFixed(2)} mm from ${file}`).toBeLessThanOrEqual(HOLE_REACH_MM));
  }, 60_000);
});
