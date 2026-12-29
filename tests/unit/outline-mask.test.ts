import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyLook, outlineMaskBit, outlineMaskMaterial, outlineMaterial, rimMaterial, solidMaterial, type OutlineUniforms } from '../../src/viewer/materials';

// Fault 4 (7 December 2026): the outline of a see-through structure is masked by the structure's own silhouette in the
// stencil buffer, and that of a cut solid one by where its own back faces are seen. The browser test
// (audit-fixes.spec.ts, "fault 4") checks the picture; these check the settings.
const u: OutlineUniforms = { uOutlinePx: { value: 1.5 }, uResolution: { value: new THREE.Vector2(100, 100) } };

describe('selection outline stencil mask', () => {
  it('gives each see-through outlined structure its own bit, eight of them, shared round after the eighth', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(outlineMaskBit)).toEqual([1, 2, 4, 8, 16, 32, 64, 128]);
    expect(outlineMaskBit(8)).toBe(1);
    expect(outlineMaskBit(9)).toBe(2);
  });

  it('marks the silhouette: only its bit written, no colour, no depth written or tested', () => {
    const m = outlineMaskMaterial(4);
    expect([m.colorWrite, m.depthWrite, m.depthTest, m.transparent]).toEqual([false, false, false, false]);
    expect([m.stencilWrite, m.stencilFunc, m.stencilWriteMask, m.stencilZPass]).toEqual([true, THREE.AlwaysStencilFunc, 4, THREE.ReplaceStencilOp]);
    expect([m.stencilFail, m.stencilZFail]).toEqual([THREE.KeepStencilOp, THREE.KeepStencilOp]);
    // (Replace writes the reference masked by the write mask: the bit itself)
    expect(m.stencilRef & m.stencilWriteMask).toBe(4);
  });

  it('marks a cut solid structure where its own back faces are seen: back faces only, depth-tested strictly nearer, nothing written but the bit', () => {
    const m = outlineMaskMaterial(2, 'back');
    expect([m.side, m.depthTest, m.depthFunc, m.depthWrite, m.colorWrite, m.polygonOffset]).toEqual([THREE.BackSide, true, THREE.LessDepth, false, false, false]);
    expect([m.stencilWrite, m.stencilFunc, m.stencilWriteMask, m.stencilZPass, m.stencilZFail, m.stencilFail]).toEqual([true, THREE.AlwaysStencilFunc, 2, THREE.ReplaceStencilOp, THREE.KeepStencilOp, THREE.KeepStencilOp]);
    // (the see-through mask is the default: both sides, no depth test)
    const all = outlineMaskMaterial(2);
    expect([all.side, all.depthTest]).toEqual([THREE.DoubleSide, false]);
  });

  it('draws a masked outline only where its bit is not set, and writes nothing to the stencil', () => {
    const m = outlineMaterial(new THREE.Color('#0b1620'), u, 1, 4);
    expect([m.stencilWrite, m.stencilFunc, m.stencilRef, m.stencilFuncMask, m.stencilWriteMask]).toEqual([true, THREE.NotEqualStencilFunc, 4, 4, 0]);
    expect([m.stencilFail, m.stencilZFail, m.stencilZPass]).toEqual([THREE.KeepStencilOp, THREE.KeepStencilOp, THREE.KeepStencilOp]);
  });

  it('leaves a solid structure’s outline as it was: no stencil test', () => {
    const plain = outlineMaterial(new THREE.Color('#0b1620'), u, 1);
    expect(plain.stencilWrite).toBe(false);
    // the same shader either way (the mask is render state, not a program)
    expect(plain.customProgramCacheKey()).toBe(outlineMaterial(new THREE.Color('#0b1620'), u, 1, 4).customProgramCacheKey());
  });
});

// The pterional view's drilled piece, drawn back as bone by its switch, shares its surface with the see-through bone removed:
// at the same depth the two showed as a mottled pattern (30 December 2026)
describe('a see-through piece on the surface of a solid one', () => {
  it('is set a hair behind it, and only while it is see-through', () => {
    const grey = new THREE.Color(0x888888);
    const mesh = new THREE.Mesh(), mats = { solid: solidMaterial(grey), rim: rimMaterial(grey) };
    applyLook(mesh, mats, 'ghost', 1, grey, grey);
    expect([mats.solid.polygonOffset, mats.solid.polygonOffsetFactor, mats.solid.polygonOffsetUnits]).toEqual([true, 1, 1]);
    applyLook(mesh, mats, 'primary', 1, grey, grey);
    expect([mats.solid.polygonOffset, mats.solid.polygonOffsetFactor, mats.solid.polygonOffsetUnits]).toEqual([false, 0, 0]);
  });
});
