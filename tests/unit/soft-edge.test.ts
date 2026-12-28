import { describe, expect, it } from 'vitest';
import v3 from '../../src/data/generated/sbv3-approaches.json';
import v3Manifest from '../../src/data/generated/sbv3-manifest.json';
import { meshSoup } from './glb';

/**
 * The orbitozygomatic's smoothed cut edge reads its pieces' regions of space whole (the orbital box, the arch box and
 * the zygoma piece, air included: pipeline/skullbase_v3_approach.py, soft_edge()), so the thin bone inside them is taken
 * whole rather than left half taken and drawn as a comb of strips at the orbital roof's cut edge (December 2026).
 * The build measures the largest group of such half-taken bone inside the regions (half_taken(), voxels); the bound is
 * pipeline/skullbase_v3.py validate()'s, a check's bound and not anatomy: before the rule the group was 484 voxels,
 * after it 5. The removed piece, which now carries those thin plates, must still be a closed surface.
 */
const HALF_TAKEN_MAX_VOX = 20;
type Geom = { removed: string; measured?: Record<string, number> };
const oz = (v3 as unknown as Record<string, Geom>).orbitozygomatic;

describe('the orbitozygomatic: thin bone inside its pieces is taken whole', () => {
  it('no group of half-taken bone inside its pieces is larger than the bound', () => {
    const n = oz.measured?.halfTakenInSolidVox;
    expect(typeof n).toBe('number');
    expect(n!).toBeLessThanOrEqual(HALF_TAKEN_MAX_VOX);
  });

  it('the bone removed is a closed surface: every edge shared by exactly two triangles', async () => {
    const file = (v3Manifest as { structures: { id: string; file: string }[] }).structures.find((s) => s.id === oz.removed)!.file;
    const { T } = await meshSoup(file);
    const count = new Map<string, number>();
    for (let t = 0; t < T.length; t += 3) {
      for (const [a, b] of [[T[t], T[t + 1]], [T[t + 1], T[t + 2]], [T[t + 2], T[t]]]) {
        const k = a < b ? `${a},${b}` : `${b},${a}`;
        count.set(k, (count.get(k) ?? 0) + 1);
      }
    }
    expect(T.length / 3).toBeGreaterThan(1000);
    expect([...count.values()].filter((c) => c !== 2).length).toBe(0);
  });
});
