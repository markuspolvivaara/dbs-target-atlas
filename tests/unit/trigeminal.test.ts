import { describe, expect, it, vi } from 'vitest';
import { meshSoup } from './glb';
import { NEEDLE_MIN_RADIUS_MM, needleRadiusMm, needleRoomText, TRIGEMINAL as TRIGEMINAL_V1, TrigeminalSchema, type Trigeminal } from '../../src/skullbase/trigeminal';
import { PERC_NOT_SHOWN, PERC_SECTIONS, PERC_SUMMARY, MVD_SECTIONS, V1_NO_MVD, V1_NO_PERC } from '../../src/skullbase/trigeminal-text';
import { crossCheckSb } from '../../src/skullbase';
import { SB_GROUP, SB_GROUPS, crossCheckGroups } from '../../src/skullbase/groups';
import { decodeSkull as decodeV1 } from '../../src/skullbase/state';
import { lostFromLink } from '../../src/ui/linknote';

/**
 * The trigeminal neuralgia views (module plan A3; the owner's decisions of 26 November 2026), checked on the files the
 * site serves: the root entry zone on the drawn nerve and pons (v3), the percutaneous needle clear of every bone mesh
 * along its whole length, through the foramen ovale and ending just above the trigeminal impression, along Härtel's axis
 * (the review of 30 November 2026, F1: it ended at the Meckel's cave landmark, about 36° too steep seen from the side),
 * v1 with neither view (the percutaneous one taken off it on 1 December 2026, the owner's decision: Härtel's axis cannot
 * be drawn on Z-Anatomy's bone), and the views' links.
 */
type V = [number, number, number];
type Manifest = { structures: { id: string; name: string; type: string; file: string; approach?: string; pushedFrom?: string }[] };
type Lm = { id: string; name: string; side: string; ras: V };

const sub = (a: readonly number[], b: readonly number[]): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(...sub(a, b));

/** the nearest distance from p to a triangle soup (brute force: the files here are small) */
function toMesh(p: readonly number[], { P, T }: { P: Float64Array; T: Uint32Array }): number {
  let best = Infinity;
  const v = (i: number): V => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  for (let t = 0; t < T.length; t += 3) {
    const a = v(T[t]), b = v(T[t + 1]), c = v(T[t + 2]);
    best = Math.min(best, dist(p, closestOnTriangle(p, a, b, c)));
  }
  return best;
}
/** Ericson's closest point on a triangle (Real-Time Collision Detection, 5.1.5) */
function closestOnTriangle(p: readonly number[], a: V, b: V, c: V): V {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  const at = (s: V, d: V, k: number): V => [s[0] + d[0] * k, s[1] + d[1] * k, s[2] + d[2] * k];
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return at(b, sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)));
  const den = 1 / (va + vb + vc);
  const sv = vb * den, sw = vc * den;
  return [a[0] + ab[0] * sv + ac[0] * sw, a[1] + ab[1] * sv + ac[1] * sw, a[2] + ab[2] * sv + ac[2] * sw];
}

/** Where along the segment from o to e (0..1) it crosses a triangle of the soup. */
function crossings(o: readonly number[], e: readonly number[], { P, T }: { P: Float64Array; T: Uint32Array }): number[] {
  const d = sub(e, o);
  const out: number[] = [];
  for (let t = 0; t < T.length; t += 3) {
    const a = 3 * T[t], b = 3 * T[t + 1], c = 3 * T[t + 2];
    const e1: V = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2: V = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const p: V = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = dot(e1, p);
    if (Math.abs(det) < 1e-14) continue;
    const tv: V = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]];
    const u = dot(tv, p) / det;
    if (u < 0 || u > 1) continue;
    const q: V = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]];
    const w = dot(d, q) / det;
    if (w < 0 || u + w > 1) continue;
    const s = dot(e2, q) / det;
    if (s >= 0 && s <= 1) out.push(s);
  }
  return out;
}
/** The generalised winding number of q about a triangle soup (the solid angles summed, van Oosterom and Strackee): about
 * 1 inside a closed surface, 0 outside. The skull's meshes are not all closed (v3's are cut where the CT ends, which
 * shifts the number by a smooth amount: about −0.25 round the foramen ovale), so this counts a point inside from 0.5. */
function winding(q: readonly number[], { P, T }: { P: Float64Array; T: Uint32Array }): number {
  let w = 0;
  for (let t = 0; t < T.length; t += 3) {
    const a = 3 * T[t], b = 3 * T[t + 1], c = 3 * T[t + 2];
    const ax = P[a] - q[0], ay = P[a + 1] - q[1], az = P[a + 2] - q[2];
    const bx = P[b] - q[0], by = P[b + 1] - q[1], bz = P[b + 2] - q[2];
    const cx = P[c] - q[0], cy = P[c + 1] - q[1], cz = P[c + 2] - q[2];
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), lc = Math.hypot(cx, cy, cz);
    const det = ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    const den = la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb;
    w += 2 * Math.atan2(det, den);
  }
  return w / (4 * Math.PI);
}

/** the section's modules as a page of the default model (v3) loads them */
async function v3Modules() {
  vi.resetModules();
  const g = globalThis as unknown as { document?: unknown };
  const had = 'document' in g;
  g.document = { querySelector: (q: string) => (q.includes('sb-model') ? { content: 'v3' } : null) };
  try {
    return { index: await import('../../src/skullbase'), groups: await import('../../src/skullbase/groups'), state: await import('../../src/skullbase/state'),
      trigeminal: await import('../../src/skullbase/trigeminal') };
  } finally {
    if (!had) delete g.document;
  }
}

const MODELS = [
  { model: 'v3', prefix: 'sbv3' },
  { model: 'zanatomy', prefix: 'sb' },
] as const;
const load = async (prefix: string) => ({
  T: TrigeminalSchema.parse((await import(`../../src/data/generated/${prefix}-trigeminal.json`)).default) as Trigeminal,
  manifest: (await import(`../../src/data/generated/${prefix}-manifest.json`)).default as unknown as Manifest,
  landmarks: (await import(`../../src/data/generated/${prefix}-landmarks.json`)).default as unknown as Lm[],
});
const file = (m: Manifest, name: string) => m.structures.find((s) => s.name === name && !s.pushedFrom && !s.approach)!.file;

describe('trigeminal neuralgia: the measured geometry', () => {
  it('both models’ files parse, each for its own model; v1 has neither the decompression nor the needle, and v3 has both', async () => {
    for (const { model, prefix } of MODELS) {
      const { T, landmarks } = await load(prefix);
      expect(T.model).toBe(model);
      // the points added are new
      for (const l of T.landmarks) expect(landmarks.some((x) => x.id === l.id), l.id).toBe(false);
    }
    expect((await load('sb')).T.mvd).toBeNull();
    expect((await load('sb')).T.needle).toBeNull();
    const n3 = (await load('sbv3')).T.needle!;
    expect(n3.boneCrossedMm).toBe(0);
    expect(n3.outerBelowCrossingMm).toBe(30);       // (40 until 5 December 2026: see the test of the CT below)
    expect((await load('sbv3')).T.mvd).not.toBeNull();
    // v1's right foramen ovale is its left one mirrored
    const v1 = await load('sb');
    const left = v1.landmarks.find((l) => l.name === 'Foramen ovale' && l.side === 'L')!;
    const right = v1.T.landmarks.find((l) => l.name === 'Foramen ovale' && l.side === 'R')!;
    for (const [k, x] of [-left.ras[0], left.ras[1], left.ras[2]].entries()) expect(right.ras[k]).toBeCloseTo(x, 2);
  });

  it('v3: the root entry zone lies on the drawn trigeminal nerve, where it meets the pons', async () => {
    const { T, manifest } = await load('sbv3');
    const rez = T.mvd!.rootEntry;
    const nerve = await meshSoup(file(manifest, 'Trigeminal nerve (V)'));
    const pons = await meshSoup(file(manifest, 'Pons'));
    expect(toMesh(rez, nerve)).toBeLessThan(1.5);
    expect(toMesh(rez, pons)).toBeLessThan(2);
    // the landmark marks the same point, on the right
    expect(T.landmarks.find((l) => l.id === 'lm_root_entry_zone_of_the_trigeminal_nerve_r')!.ras).toEqual(rez);
    // the camera inside the posterior fossa: closer to the root than any view through an opening, and above the craniotomy
    expect(T.mvd!.cameraToRootMm).toBeCloseTo(dist(T.mvd!.camera.position, rez), 1);
    expect(T.mvd!.camera.target).toEqual(rez);
    expect(T.mvd!.cameraToRootMm).toBeLessThan(45);
    expect(T.mvd!.camera.position[2]).toBeGreaterThan(rez[2] - T.mvd!.craniotomyBelowRootMm);
  }, 120_000);

  for (const { model, prefix } of MODELS.filter((m) => m.model === 'v3')) {
    it(`${model}: the needle crosses no bone, passes the foramen ovale and ends at its target`, async () => {
      const { T, manifest, landmarks } = await load(prefix);
      const n = T.needle!;
      const len = dist(n.outer, n.tip);
      expect(len).toBeCloseTo(n.tipBeyondCrossingMm + n.outerBelowCrossingMm, 0);
      // from the outer end to the tip it meets no surface of the shipped bone meshes, and every 0.25 mm along it lies
      // inside none of them (none tolerated). (A ray's parity, pointsInside, cannot be used: v3's sphenoid is not closed,
      // and rays from the foramen found it "inside" on 42 of the 208 points in one direction and outside in others.)
      const steps = Math.ceil(len / 0.25);
      const bones = manifest.structures.filter((s) => s.type === 'bone' && !s.approach && !s.pushedFrom);
      expect(bones.length).toBeGreaterThan(10);
      for (const b of bones) {
        const soup = await meshSoup(b.file);
        expect(crossings(n.outer, n.tip, soup), `${model}: ${b.name}`).toEqual([]);
        const inside: number[] = [];
        for (let i = 0; i <= steps; i++) {
          const q = n.outer.map((x, k) => x + (n.tip[k] - x) * (i / steps));
          if (winding(q, soup) >= 0.5) inside.push(i * len / steps);
        }
        expect(inside, `${model}: ${b.name}, mm from the outer end`).toEqual([]);
      }
      // the crossing on the line, within 2 mm of the foramen's centre, which lies near the foramen's label
      const d = sub(n.tip, n.outer).map((x) => x / len) as V;
      const off = sub(n.crossing, n.outer);
      const t = dot(off, d);
      expect(dist(n.crossing, n.outer.map((x, k) => x + d[k] * t))).toBeLessThan(0.05);
      expect(dist(n.crossing, n.ovaleCentre)).toBeLessThan(2);
      expect(dist(n.crossing, n.ovaleCentre)).toBeCloseTo(n.crossingFromCentreMm, 1);
      const label = [...landmarks, ...T.landmarks].find((l) => l.name === 'Foramen ovale' && l.side === 'R')!;
      expect(dist(n.ovaleCentre, label.ras)).toBeLessThan(2.5);
      // the tip: just above the trigeminal impression's middle (the tests below)
      expect(n.tipAt).toBe('the trigeminal impression');
      expect(dist(n.tip, n.impression.middle)).toBeCloseTo(n.impression.liftMm, 2);
      // the views: along the needle, aimed at the crossing from below it; the overview below the skull base, from the side
      expect(n.views.along.target).toEqual(n.crossing);
      const a = sub(n.views.along.position, n.crossing);
      expect(dot(a, d) / Math.hypot(...a)).toBeLessThan(-0.999);
      expect(n.views.overview.position[0]).toBeGreaterThan(100);
      expect(n.views.overview.position[2]).toBeLessThan(n.views.overview.target[2]);
    }, 300_000);
  }
});

describe('trigeminal neuralgia: the needle along Härtel’s axis', () => {
  /** a line pointing inward and up: its tilt toward the midline seen from the front, and backward seen from the side (°) */
  const tilts = (from: readonly number[], to: readonly number[]) => {
    const d = sub(to, from);
    return { medial: Math.atan2(-d[0], d[2]) * 180 / Math.PI, backward: Math.atan2(-d[1], d[2]) * 180 / Math.PI };
  };
  const angleBetween = (a: V, b: V) => Math.acos(Math.min(1, dot(a, b) / (Math.hypot(...a) * Math.hypot(...b)))) * 180 / Math.PI;

  it('v3: the tip lies just above the petrous apex under the nerve, near the porus and well behind the ganglion, not at the cave landmark', async () => {
    const { T, manifest, landmarks } = await load('sbv3');
    const n = T.needle!;
    const imp = n.impression;
    // straight above the impression's middle, by the stated lift
    expect(imp.liftMm).toBe(1.5);
    expect(n.tip[0]).toBeCloseTo(imp.middle[0], 2);
    expect(n.tip[1]).toBeCloseTo(imp.middle[1], 2);
    expect(n.tip[2] - imp.middle[2]).toBeCloseTo(imp.liftMm, 2);
    // the middle on the drawn bone's surface (v3 divides the petrous apex between its temporal and sphenoid meshes), and
    // so are the apex's two edges under the nerve, the front one in front of the middle and lower, the back one behind;
    // the middle half-way between them (the nerve runs almost straight back there)
    const bones = [await meshSoup(file(manifest, 'Temporal bone')), await meshSoup(file(manifest, 'Sphenoid bone'))];
    for (const q of [imp.middle, imp.front, imp.back]) expect(Math.min(...bones.map((b) => toMesh(q, b)))).toBeLessThan(0.3);
    expect(imp.front[1]).toBeGreaterThan(imp.middle[1] + 3);
    expect(imp.back[1]).toBeLessThan(imp.middle[1] - 3);
    expect(imp.front[2]).toBeLessThan(imp.middle[2]);
    expect(imp.runMm).toBeGreaterThan(6);
    expect(imp.runMm).toBeLessThan(14);
    expect(imp.middle[1]).toBeCloseTo((imp.front[1] + imp.back[1]) / 2, 0);
    // under the nerve, near the porus trigeminus (where the nerve crosses the petrous ridge)
    const nerve = await meshSoup(file(manifest, 'Trigeminal nerve (V)'));
    expect(toMesh(n.tip, nerve)).toBeLessThan(2.5);
    expect(n.tip[2]).toBeLessThan(T.mvd!.porus[2]);
    expect(dist(n.tip, T.mvd!.porus)).toBeCloseTo(imp.tipFromPorusMm, 1);
    expect(imp.tipFromPorusMm).toBeLessThan(4);
    // the old fault: the tip at the Meckel's cave landmark, almost straight above the foramen
    const cave = landmarks.find((l) => l.name === 'Meckel\'s cave' && l.side === 'R')!.ras;
    expect(dist(n.tip, cave)).toBeCloseTo(imp.tipFromCaveMm, 1);
    expect(imp.tipFromCaveMm).toBeGreaterThan(8);
    expect(n.tip[1]).toBeLessThan(cave[1] - 8);
    // well behind the drawn ganglion's centroid (its right half's vertices)
    const g = await meshSoup(file(manifest, 'Trigeminal ganglion'));
    let gy = 0, gn = 0;
    for (let i = 0; i < g.P.length; i += 3) if (g.P[i] > 0) { gy += g.P[i + 1]; gn++; }
    expect(gn).toBeGreaterThan(20);
    expect(n.tip[1]).toBeLessThan(gy / gn - 6);
  }, 120_000);

  it('v3: the needle’s direction is the axis’s: from the impression through the foramen’s centre, backward and up', async () => {
    const { T } = await load('sbv3');
    const n = T.needle!;
    const imp = n.impression;
    // the angles the file gives are those of its points
    const drawn = tilts(n.crossing, n.tip);
    expect(drawn.medial).toBeCloseTo(n.angles.medialDeg, 0);
    expect(drawn.backward).toBeCloseTo(n.angles.backwardDeg, 0);
    const axis = tilts(n.ovaleCentre, imp.middle);
    expect(axis.medial).toBeCloseTo(imp.axis.angles.medialDeg, 0);
    expect(axis.backward).toBeCloseTo(imp.axis.angles.backwardDeg, 0);
    // the drawn line against the axis itself (the impression's middle on the bone, the foramen's centre): the tip's lift
    // and any offset of the crossing are all that part them. (The old needle stood 16° backward, about 37° from this axis.)
    const off = angleBetween(sub(n.tip, n.crossing), sub(imp.middle, n.ovaleCentre));
    expect(off).toBeCloseTo(imp.axis.toNeedleDeg, 0);
    expect(off).toBeLessThan(8);
    expect(Math.abs(drawn.backward - axis.backward)).toBeLessThan(8);
    expect(Math.abs(drawn.medial - axis.medial)).toBeLessThan(8);
    // backward more than medial, and far from straight up
    expect(n.angles.backwardDeg).toBeGreaterThan(40);
    expect(n.angles.backwardDeg).toBeGreaterThan(n.angles.medialDeg);
    expect(n.angles.fromVerticalDeg).toBeGreaterThan(45);
  });

  // v1 (Z-Anatomy): the same rule finds a point on its petrous apex under its nerve, but from 1.5 mm above it no straight
  // line through its foramen ovale is clear of its bone (HANDOFF.md, "The percutaneous needle on Härtel's axis"), so the
  // owner took the view off v1 (1 December 2026): no needle in its file; what is left is its mirrored right foramen ovale
  // and that foramen's size, which no view of v1's shows
  it('v3: the needle ends short of the mandible and inside the CT’s data, and the view’s texts say what the build measures', async () => {
    const { T } = await load('sbv3');
    const n = T.needle!;
    // on the CT itself the drawn needle meets no bone (the model does not draw the mandible: carried on straight, the
    // line touches its inner edge; the needle ends before that and before the CT's data end)
    expect(n.ct.maxHU).toBeLessThan(n.ct.boneHU);
    expect(n.ct.carriedOnBoneAtMm).not.toBeNull();
    expect(n.outerBelowCrossingMm).toBeLessThan(n.ct.carriedOnBoneAtMm! - 2);
    expect(n.outerBelowCrossingMm).toBeLessThan(n.ct.dataEndMm!);
    // the texts' numbers are the build's
    expect(PERC_SUMMARY).toContain(`about ${Math.round(n.tipBeyondCrossingMm)} mm beyond the foramen`);
    expect(PERC_SUMMARY).toContain(`to ${n.outerBelowCrossingMm} mm below it`);
    expect(PERC_NOT_SHOWN).toContain(`the CT ends about ${Math.round(n.ct.dataEndMm!)} mm below the foramen`);
    expect(PERC_NOT_SHOWN).toContain(`The needle is drawn to ${n.outerBelowCrossingMm} mm below the foramen`);
    expect(PERC_NOT_SHOWN).toContain(`on this CT about ${Math.round(n.ct.carriedOnBoneAtMm!)} mm below it`);
    expect(PERC_NOT_SHOWN).toContain(`${T.ovale.areaMm2.toFixed(1)} of ${T.ovale.ct!.areaMm2.toFixed(1)} mm²`);
    const share = T.ovale.areaMm2 / T.ovale.ct!.areaMm2;          // "about a third"
    expect(share).toBeGreaterThan(0.27);
    expect(share).toBeLessThan(0.4);
    expect(PERC_NOT_SHOWN).toContain(`about ${Math.round(n.impression.tipFromCaveMm)} mm from the needle’s tip`);
    // the room round the line, as measured, and the shaft as drawn: never thinner than its least radius, so on this
    // foramen a little wider than its room, which the texts say (they do not call it "that thin")
    const r = needleRadiusMm(n);
    expect(r).toBe(Math.max(NEEDLE_MIN_RADIUS_MM, Math.min(0.45, n.clearanceMm)));
    expect(PERC_NOT_SHOWN).toContain(`${n.clearanceMm} mm at its tightest, less than the needle as drawn (${r} mm in radius)`);
    expect(r).toBeGreaterThan(n.clearanceMm);
    expect(needleRoomText(n)).toContain(`leaves ${n.clearanceMm} mm of room round the line at its tightest`);
    expect(needleRoomText(n)).toContain(`drawn ${r} mm in radius`);
    expect(needleRoomText(n)).toContain('a little wider than its room in the bone as drawn');
    expect(needleRoomText(n)).not.toContain('that thin');
  });

  it('v1: no needle is drawn on Z-Anatomy; its file keeps only the right foramen ovale’s point and size', async () => {
    const { T } = await load('sb');
    expect(T.needle).toBeNull();
    expect(T.mvd).toBeNull();
    expect(T.landmarks.map((l) => l.id)).toEqual(['lm_foramen_ovale_r']);
    expect(T.ovale.ct).toBeNull();
    expect(T.ovale.areaMm2).toBeGreaterThan(5);
  });
});

describe('trigeminal neuralgia: the views', () => {
  it('v1 (this file’s default model) has neither trigeminal neuralgia view; a link to either opens its default view, and its Sources text says why', () => {
    for (const id of ['trigeminal_mvd', 'trigeminal_percutaneous']) {
      expect(SB_GROUP.has(id), id).toBe(false);
      const s = decodeV1(`#/atlas?g=${id}&rs=100`);
      expect(s.grp, id).not.toBe(id);
      expect(s.grp, id).toBe(decodeV1('#/atlas').grp);
      // (the page's note on a link's lost view, ui/linknote.ts, compares the link's g with this)
      expect(lostFromLink(`#/atlas?g=${id}`, s, { g: 'grp' }), id).toEqual([`the view “${id}”`]);
    }
    // no view draws a needle, has the percutaneous card or labels the point the step still writes
    expect(SB_GROUPS.filter((g) => g.needle || g.info === 'percutaneous' || g.landmarks.includes('lm_foramen_ovale_r'))).toEqual([]);
    expect(TRIGEMINAL_V1?.needle).toBeNull();
    expect(crossCheckSb()).toEqual([]);
    expect(crossCheckGroups()).toEqual([]);
    // the reasons, in the decompression's words and the percutaneous route's
    expect(V1_NO_MVD).toMatch(/^There is no microvascular decompression view on this model: .* Skull base v3 shows the view\.$/);
    expect(V1_NO_PERC).toMatch(/^There is no percutaneous route view on this model: .* Skull base v3 shows the view\.$/);
    expect(V1_NO_PERC).toContain('12.6 mm above its petrous apex');
  });
  it('v3: the decompression opens with the cerebellum drawn back, and its link round-trips', async () => {
    const { groups: G, state: S, index: I, trigeminal: TN } = await v3Modules();
    expect(I.crossCheckSb()).toEqual([]);
    expect(G.crossCheckGroups()).toEqual([]);
    const s = S.decodeSkull('#/atlas?g=trigeminal_mvd&rs=100');
    expect(s.grp).toBe('trigeminal_mvd');
    expect(s.morphs).toEqual({ retrosigmoid: 1 });
    const link = S.encodeSkull(s);
    expect(link).toContain('g=trigeminal_mvd');
    expect(link).toContain('rs=100');
    expect(S.decodeSkull(link)).toEqual(s);
    // drawn through the retrosigmoid craniotomy, framed on the nerve, the root entry zone on its own side
    const mvd = G.SB_GROUP.get('trigeminal_mvd')!;
    const rs = G.SB_GROUP.get('retrosigmoid')!;
    expect(mvd.approach).toBe('mvd');
    expect(I.geomOf('mvd')).toBe(I.APPROACH_GEOM.retrosigmoid);
    expect(new Set(mvd.structures)).toEqual(new Set(rs.structures));
    expect(mvd.landmarks).toEqual(['lm_root_entry_zone_of_the_trigeminal_nerve_r']);
    expect(mvd.key!.map((id) => I.SB.get(id)!.name)).toEqual(['Trigeminal nerve (V)', 'Superior cerebellar artery (fitted course)', 'Superior cerebellar artery', 'Facial nerve (VII)', 'Vestibulocochlear nerve (VIII)']);
    expect(mvd.aim).toEqual(TN.TRIGEMINAL!.mvd!.camera);
    // the percutaneous route right after it, with the needle and its overview camera
    const ids = G.SB_GROUPS.map((g) => g.id);
    expect(ids.indexOf('trigeminal_percutaneous')).toBe(ids.indexOf('trigeminal_mvd') + 1);
    const perc = G.SB_GROUP.get('trigeminal_percutaneous')!;
    expect(perc.needle).toEqual(TN.TRIGEMINAL!.needle);
    expect(perc.aim).toEqual(TN.TRIGEMINAL!.needle!.views.overview);
    expect(perc.landmarks.map((id) => I.LM.get(id)!.name).sort()).toEqual(['Foramen lacerum', 'Foramen ovale', 'Foramen spinosum', 'Meckel\'s cave']);
    // the root entry zone is a landmark of the model's: its card, labels and "Measure positions from here"
    expect(I.LM.get('lm_root_entry_zone_of_the_trigeminal_nerve_l')?.side).toBe('L');
    // ... labelled in the decompression view only (not in the ear and temporal-bone views, which label every other point)
    const tn = new Set(TN.TRIGEMINAL!.landmarks.map((l) => l.id));
    expect(G.SB_GROUPS.filter((g) => g.landmarks.some((id) => tn.has(id))).map((g) => g.id)).toEqual(['trigeminal_mvd']);
  });
  it('the cards ask for the measured read-outs where the views have them', () => {
    expect(MVD_SECTIONS.map((x) => x.measured).filter(Boolean)).toEqual(['tnRoot']);
    expect(PERC_SECTIONS.map((x) => x.measured).filter(Boolean)).toEqual(['tnNeedle', 'tnOvale']);
  });
});
