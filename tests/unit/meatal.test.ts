import { describe, expect, it } from 'vitest';
import { meshSoup } from './glb';
import sbv3Manifest from '../../src/data/generated/sbv3-manifest.json';
import sbv3Fit from '../../src/data/generated/sbv3-fit.json';
import sbv3Landmarks from '../../src/data/generated/sbv3-landmarks.json';

/** Skull base v3: the facial and vestibulocochlear nerves drawn through the internal acoustic meatus at the calibre
 * Reimann 2024 measured there (pipeline/skullbase_v3_meatal.py; the owner's choice of 14 December 2026). */
interface Meatal {
  porus: number[]; axis: number[]; endMm: number; splitMm: number; radiusMm: Record<string, number>;
  surfaceGapMinMm: Record<string, number>; bone: Record<string, Record<string, { innerInBone: number }>>;
  centresOutside: number; facialAnterosuperiorShare: number; turnMaxDeg: Record<string, number>; facialEndToSpecimenMm: number;
}
const MEATAL = (sbv3Fit as unknown as { meatal: Record<'R' | 'L', Meatal> }).meatal;
// Reimann 2024 (PMC10962875), cross-sections in the internal auditory canal: facial 1.04, vestibular 1.78, cochlear 1.23 mm²
const round = (a: number) => Math.sqrt(a / Math.PI);
const SOURCED = { VII: round(1.04), vestibular: round(1.78), cochlear: round(1.23), VIII: round(1.78 + 1.23) };
const ss = sbv3Manifest.structures as { id: string; name: string; file: string; tumourView?: string; derivation: string }[];

describe('v3: VII and VIII through the internal acoustic meatus', () => {
  it('the canal contents as one label are no longer drawn or listed', () => {
    expect(ss.filter((s) => s.name.startsWith('Nerves in the internal acoustic meatus'))).toEqual([]);
    const lm = (sbv3Landmarks as { name: string; from?: string[] }[]).filter((l) => l.name === 'Internal acoustic meatus');
    expect(lm).toHaveLength(2);
    for (const l of lm) expect(l.from ?? []).toEqual([]);
  });

  it('are drawn at the sourced calibre (the trunk derived), the same on both sides, and say so', () => {
    for (const side of ['R', 'L'] as const) {
      const r = MEATAL[side].radiusMm;
      for (const [n, want] of Object.entries(SOURCED)) expect(r[n], `${side} ${n}`).toBeCloseTo(want, 3);
    }
    const viii = ss.find((s) => s.id === 'tb_vestibulocochlear_nerve_viii')!;
    expect(viii.derivation).toMatch(/derived calibre, not a measured one/);
    expect(viii.derivation).toMatch(/Reimann 2024/);
    expect(ss.find((s) => s.id === 'tb_facial_nerve_vii')!.derivation).toMatch(/carried along the cisternal part unchanged/);
  });

  it('touch but never overlap, keep off the bone, stay in the canal, VII anterosuperior, no sharp turn', () => {
    for (const side of ['R', 'L'] as const) {
      const m = MEATAL[side];
      for (const [pair, gap] of Object.entries(m.surfaceGapMinMm)) expect(gap, `${side} ${pair}`).toBeGreaterThanOrEqual(0);
      for (const [n, parts] of Object.entries(m.bone)) for (const [p, b] of Object.entries(parts)) expect(b.innerInBone, `${side} ${n} ${p}`).toBe(0);
      expect(m.centresOutside, side).toBe(0);
      expect(m.facialAnterosuperiorShare, side).toBe(1);
      for (const [n, t] of Object.entries(m.turnMaxDeg)) expect(t, `${side} ${n}`).toBeLessThanOrEqual(30);
      expect(m.splitMm, side).toBeGreaterThan(0);
      expect(m.endMm, side).toBeGreaterThan(m.splitMm);
      expect(m.facialEndToSpecimenMm, side).toBeGreaterThan(0);
    }
  });

  it('no step at the porus: as shipped, each nerve is as thick just outside the meatus as just inside it', async () => {
    for (const [file, r] of [['assets/skullbase-v3/tb_facial_nerve_vii.cleared.glb', SOURCED.VII], ['assets/skullbase-v3/tb_vestibulocochlear_nerve_viii.cleared.glb', SOURCED.VIII]] as const) {
      const { P } = await meshSoup(file);
      for (const side of ['R', 'L'] as const) {
        const { porus: o } = MEATAL[side];
        // round each vertex within 4 mm of the porus (short of VIII's division) (every 7th), the vertices within 1.8 radii of it: the piece of tube
        // they make, its own direction and how far its vertices lie from that line through their mean (about r)
        const near: number[] = [];
        for (let i = 0; i < P.length; i += 3) if (Math.hypot(P[i] - o[0], P[i + 1] - o[1], P[i + 2] - o[2]) < 4) near.push(i);
        expect(near.length, `${file} ${side}: drawn through the porus`).toBeGreaterThan(20);
        for (const i0 of near.filter((_, k) => k % 7 === 0)) {
          const pts: number[][] = [];
          for (let i = 0; i < P.length; i += 3) if (Math.hypot(P[i] - P[i0], P[i + 1] - P[i0 + 1], P[i + 2] - P[i0 + 2]) < 1.8 * r) pts.push([P[i], P[i + 1], P[i + 2]]);
          const c = [0, 1, 2].map((k) => pts.reduce((a, p) => a + p[k], 0) / pts.length);
          // the piece's own direction (its longest spread: power iteration on the covariance), and how far its vertices
          // lie from that line through their mean: the tube's radius (a ring's corners at r)
          const C = [0, 1, 2].map((i) => [0, 1, 2].map((j) => pts.reduce((a, p) => a + (p[i] - c[i]) * (p[j] - c[j]), 0)));
          let v = [1, 1, 1];
          for (let it = 0; it < 50; it++) {
            const w = [0, 1, 2].map((i) => C[i][0] * v[0] + C[i][1] * v[1] + C[i][2] * v[2]);
            const n = Math.hypot(...w);
            v = w.map((x) => x / n);
          }
          const far = Math.max(...pts.map((p) => {
            const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
            const t = d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
            return Math.hypot(d[0] - t * v[0], d[1] - t * v[1], d[2] - t * v[2]);
          }));
          expect(far, `${file} ${side} near vertex ${i0 / 3}`).toBeLessThan(r * 1.5);
          expect(far, `${file} ${side} near vertex ${i0 / 3}`).toBeGreaterThan(r * 0.8);
        }
      }
    }
  });
});
