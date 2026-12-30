import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

/**
 * Decode the shipped (quantized, meshopt-compressed) GLBs and check them
 * against the manifest, so a broken transform in compression would fail here.
 */
export async function nodeMeans(file: string) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.readBinary(new Uint8Array(readFileSync(new URL(`../../public/${file}`, import.meta.url))));
  const out: Record<string, [number, number, number]> = {};
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    const prim = mesh.listPrimitives()[0];
    const acc = prim.getAttribute('POSITION')!;
    const el: number[] = [];
    const P: number[][] = [];
    for (let i = 0; i < acc.getCount(); i++) {
      acc.getElement(i, el);
      const [x, y, z] = el;
      P.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]);
    }
    const idx = prim.getIndices()!.getArray()!;
    const s = [0, 0, 0];
    let w = 0;
    if (prim.getMode() === 4) {
      // area-weighted triangle centroid (vertex density after decimation is uneven)
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [P[idx[t]], P[idx[t + 1]], P[idx[t + 2]]];
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
        for (let k = 0; k < 3; k++) s[k] += area * (a[k] + b[k] + c[k]) / 3;
        w += area;
      }
    } else {
      for (const p of P) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; }
      w = P.length;
    }
    out[node.getName()] = s.map((v) => v / w) as [number, number, number];
  }
  return out;
}

/** Each mesh node's extent along x (mm; x < 0 is the left): [min, max] by node name. */
export async function nodeExtentsX(file: string) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.readBinary(new Uint8Array(readFileSync(new URL(`../../public/${file}`, import.meta.url))));
  const out: Record<string, [number, number]> = {};
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    let lo = Infinity, hi = -Infinity;
    const el: number[] = [];
    for (const prim of mesh.listPrimitives()) {
      const acc = prim.getAttribute('POSITION')!;
      for (let i = 0; i < acc.getCount(); i++) {
        acc.getElement(i, el);
        const x = m[0] * el[0] + m[4] * el[1] + m[8] * el[2] + m[12];
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
    }
    out[node.getName()] = [lo, hi];
  }
  return out;
}

/** A shipped file's surface as one triangle soup: every mesh node's positions (mm, in the scene) and triangles; of the
 * nodes of one name only, where `only` gives one. */
export async function meshSoup(file: string, only?: string): Promise<{ P: Float64Array; T: Uint32Array }> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.readBinary(new Uint8Array(readFileSync(new URL(`../../public/${file}`, import.meta.url))));
  const P: number[] = [], T: number[] = [];
  const el: number[] = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || (only !== undefined && node.getName() !== only)) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const base = P.length / 3;
      const acc = prim.getAttribute('POSITION')!;
      for (let i = 0; i < acc.getCount(); i++) {
        acc.getElement(i, el);
        P.push(m[0] * el[0] + m[4] * el[1] + m[8] * el[2] + m[12], m[1] * el[0] + m[5] * el[1] + m[9] * el[2] + m[13], m[2] * el[0] + m[6] * el[1] + m[10] * el[2] + m[14]);
      }
      for (const i of prim.getIndices()!.getArray()!) T.push(base + i);
    }
  }
  return { P: Float64Array.from(P), T: Uint32Array.from(T) };
}

/**
 * How many of the points Q lie inside the closed surface (P, T): a ray along +x from each, counted by the parity of
 * the triangles it crosses (triangles bucketed by y and z, so each ray meets only the few in its cell). Points are
 * moved a hair off the lattice the files' quantization puts them on, so that a ray does not run along an edge.
 */
export function pointsInside(Q: Float64Array, P: Float64Array, T: Uint32Array, cell = 2): number {
  return insideMask(Q, P, T, cell).reduce((a, b) => a + b, 0);
}

/** Which of the points Q lie inside the closed surface (P, T): 1 inside, 0 outside, by pointsInside's rule. With `signed`
 * the crossings are counted by the way the triangles face (out against in) rather than by parity: for surfaces that lie
 * double in places, as a cut bone's patch over the bone it was cut from. */
export function insideMask(Q: Float64Array, P: Float64Array, T: Uint32Array, cell = 2, signed = false): Uint8Array {
  const nt = T.length / 3;
  let y0 = Infinity, z0 = Infinity, y1 = -Infinity, z1 = -Infinity, x0 = Infinity, x1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) {
    x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]);
    y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]);
    z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]);
  }
  const ny = Math.max(1, Math.ceil((y1 - y0) / cell)), nz = Math.max(1, Math.ceil((z1 - z0) / cell));
  const buckets: number[][] = Array.from({ length: ny * nz }, () => []);
  const cy = (y: number) => Math.min(ny - 1, Math.max(0, Math.floor((y - y0) / cell)));
  const cz = (z: number) => Math.min(nz - 1, Math.max(0, Math.floor((z - z0) / cell)));
  for (let t = 0; t < nt; t++) {
    const a = 3 * T[3 * t], b = 3 * T[3 * t + 1], c = 3 * T[3 * t + 2];
    const ya = cy(Math.min(P[a + 1], P[b + 1], P[c + 1])), yb = cy(Math.max(P[a + 1], P[b + 1], P[c + 1]));
    const za = cz(Math.min(P[a + 2], P[b + 2], P[c + 2])), zb = cz(Math.max(P[a + 2], P[b + 2], P[c + 2]));
    for (let j = ya; j <= yb; j++) for (let k = za; k <= zb; k++) buckets[j * nz + k].push(t);
  }
  const inside = new Uint8Array(Q.length / 3);
  for (let q = 0; q < Q.length; q += 3) {
    const x = Q[q], y = Q[q + 1] + 1.37e-4, z = Q[q + 2] + 0.71e-4;
    if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) continue;
    let crossings = 0, turns = 0;
    for (const t of buckets[cy(y) * nz + cz(z)]) {
      const a = 3 * T[3 * t], b = 3 * T[3 * t + 1], c = 3 * T[3 * t + 2];
      // the ray (x + s, y, z), s > 0, against the triangle: its (y, z) inside the triangle's projection, the hit ahead
      const ay = P[a + 1] - y, az = P[a + 2] - z, by = P[b + 1] - y, bz = P[b + 2] - z, cy_ = P[c + 1] - y, cz_ = P[c + 2] - z;
      const w0 = by * cz_ - bz * cy_, w1 = cy_ * az - cz_ * ay, w2 = ay * bz - az * by;
      if (!((w0 > 0 && w1 > 0 && w2 > 0) || (w0 < 0 && w1 < 0 && w2 < 0))) continue;
      const hit = (w0 * P[a] + w1 * P[b] + w2 * P[c]) / (w0 + w1 + w2);
      if (hit > x) { crossings++; turns += w0 > 0 ? 1 : -1; }
    }
    if (signed ? turns !== 0 : crossings % 2 === 1) inside[q / 3] = 1;
  }
  return inside;
}

/** Each mesh node's morph targets, by name (the mesh's extras.targetNames): the largest displacement in the world
 * (mm), and the mean displacement of the vertices it moves more than 0.1 mm. */
export async function nodeMorphs(file: string) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.readBinary(new Uint8Array(readFileSync(new URL(`../../public/${file}`, import.meta.url))));
  const out: Record<string, Record<string, { max: number; mean: [number, number, number] }>> = {};
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    const names = ((mesh.getExtras() as { targetNames?: string[] }).targetNames) ?? [];
    const prim = mesh.listPrimitives()[0];
    const per: Record<string, { max: number; mean: [number, number, number] }> = {};
    prim.listTargets().forEach((t, i) => {
      const acc = t.getAttribute('POSITION')!;
      const el: number[] = [];
      let max = 0, n = 0;
      const s = [0, 0, 0];
      for (let j = 0; j < acc.getCount(); j++) {
        acc.getElement(j, el);
        const [x, y, z] = el;   // (a displacement: the node's linear part only)
        const d = [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
        const len = Math.hypot(d[0], d[1], d[2]);
        max = Math.max(max, len);
        if (len > 0.1) { n++; for (let k = 0; k < 3; k++) s[k] += d[k]; }
      }
      per[names[i] ?? `#${i}`] = { max, mean: s.map((v) => (n ? v / n : 0)) as [number, number, number] };
    });
    out[node.getName()] = per;
  }
  return out;
}

/** A shipped file's surface as one triangle soup with one morph target's displacement per vertex (zero on a node that
 * does not carry it): P at rest, D the displacement at full (mm, in the scene), so the shape at a slider value t is
 * P + t·D, as the viewer blends it. */
export async function morphSoup(file: string, target: string): Promise<{ P: Float64Array; D: Float64Array; T: Uint32Array }> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.readBinary(new Uint8Array(readFileSync(new URL(`../../public/${file}`, import.meta.url))));
  const P: number[] = [], D: number[] = [], T: number[] = [];
  const el: number[] = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    const names = ((mesh.getExtras() as { targetNames?: string[] }).targetNames) ?? [];
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const base = P.length / 3;
      const acc = prim.getAttribute('POSITION')!;
      const k = names.indexOf(target);
      const t = k >= 0 ? prim.listTargets()[k]?.getAttribute('POSITION') ?? null : null;
      for (let i = 0; i < acc.getCount(); i++) {
        acc.getElement(i, el);
        P.push(m[0] * el[0] + m[4] * el[1] + m[8] * el[2] + m[12], m[1] * el[0] + m[5] * el[1] + m[9] * el[2] + m[13], m[2] * el[0] + m[6] * el[1] + m[10] * el[2] + m[14]);
        if (t) {
          t.getElement(i, el);   // (a displacement: the node's linear part only)
          D.push(m[0] * el[0] + m[4] * el[1] + m[8] * el[2], m[1] * el[0] + m[5] * el[1] + m[9] * el[2], m[2] * el[0] + m[6] * el[1] + m[10] * el[2]);
        } else D.push(0, 0, 0);
      }
      for (const i of prim.getIndices()!.getArray()!) T.push(base + i);
    }
  }
  return { P: Float64Array.from(P), D: Float64Array.from(D), T: Uint32Array.from(T) };
}

/**
 * Where a shipped streamline file crosses each of some axial planes: per side (its node), per plane, the crossing points
 * [x, y] (mm). The file's lines are pairs of points (LINES) or one strip each.
 */
export async function lineCrossings(file: string, zs: number[]): Promise<Record<string, [number, number][][]>> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.readBinary(new Uint8Array(readFileSync(new URL(`../../public/${file}`, import.meta.url))));
  const out: Record<string, [number, number][][]> = {};
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix(), el: number[] = [];
    const at: [number, number][][] = zs.map(() => []);
    for (const prim of mesh.listPrimitives()) {
      const acc = prim.getAttribute('POSITION')!;
      const P = Array.from({ length: acc.getCount() }, (_, i) => {
        acc.getElement(i, el);
        return [0, 1, 2].map((k) => m[k] * el[0] + m[4 + k] * el[1] + m[8 + k] * el[2] + m[12 + k]);
      });
      const mode = prim.getMode();
      if (mode !== 1 && mode !== 3) throw new Error(`${file}: not lines (mode ${mode})`);
      const idx = prim.getIndices()?.getArray() ?? P.map((_, i) => i);
      for (let i = 0; i + 1 < idx.length; i += mode === 1 ? 2 : 1) {
        const a = P[idx[i]], b = P[idx[i + 1]];
        zs.forEach((z, k) => {
          if ((a[2] - z) * (b[2] - z) >= 0) return;
          const t = (z - a[2]) / (b[2] - a[2]);
          at[k].push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
        });
      }
    }
    out[node.getName()] = at;
  }
  return out;
}

/**
 * The outlines in which a surface (P, T) crosses the plane where coordinate `axis` (0 x, 1 y, 2 z) is `at`: of each, the
 * middle of its points and their lowest and highest places. A tube crossed once gives one outline.
 */
export function outlinesAt(P: Float64Array, T: Uint32Array, axis: number, at: number): { mid: number[]; lo: number[]; hi: number[] }[] {
  const key = (i: number) => [0, 1, 2].map((d) => P[3 * i + d].toFixed(3)).join();
  const points = new Map<string, number[]>(), up = new Map<string, string>();
  const root = (k: string): string => { let r = k; while (up.get(r) !== r) r = up.get(r)!; return r; };
  for (let t = 0; t < T.length; t += 3) {
    const cut: string[] = [];
    for (const [i, j] of [[T[t], T[t + 1]], [T[t + 1], T[t + 2]], [T[t + 2], T[t]]]) {
      const a = P[3 * i + axis] - at, b = P[3 * j + axis] - at;
      if (a * b >= 0) continue;
      const k = [key(i), key(j)].sort().join('|');      // (the edge, shared by two triangles)
      if (!points.has(k)) { points.set(k, [0, 1, 2].map((d) => P[3 * i + d] + (a / (a - b)) * (P[3 * j + d] - P[3 * i + d]))); up.set(k, k); }
      cut.push(k);
    }
    if (cut.length === 2) up.set(root(cut[0]), root(cut[1]));
  }
  const by = new Map<string, number[][]>();
  for (const [k, q] of points) by.set(root(k), [...(by.get(root(k)) ?? []), q]);
  const each = (q: number[][], f: (v: number[]) => number) => [0, 1, 2].map((d) => f(q.map((x) => x[d])));
  return [...by.values()].map((q) => ({ mid: each(q, (v) => v.reduce((a, b) => a + b, 0) / v.length), lo: each(q, (v) => Math.min(...v)), hi: each(q, (v) => Math.max(...v)) }));
}

/** Each node of a shipped file on its own: its points (mm, in the scene), its indices and how they are drawn (1 lines, 4 triangles). */
export async function nodeArrays(file: string): Promise<Record<string, { P: Float64Array; I: Uint32Array; mode: number }>> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.readBinary(new Uint8Array(readFileSync(new URL(`../../public/${file}`, import.meta.url))));
  const out: Record<string, { P: Float64Array; I: Uint32Array; mode: number }> = {};
  for (const node of doc.getRoot().listNodes()) {
    const prim = node.getMesh()?.listPrimitives()[0];
    if (!prim) continue;
    const m = node.getWorldMatrix(), el: number[] = [], acc = prim.getAttribute('POSITION')!;
    const P = new Float64Array(3 * acc.getCount());
    for (let i = 0; i < acc.getCount(); i++) {
      acc.getElement(i, el);
      for (let k = 0; k < 3; k++) P[3 * i + k] = m[k] * el[0] + m[4 + k] * el[1] + m[8 + k] * el[2] + m[12 + k];
    }
    out[node.getName()] = { P, I: Uint32Array.from(prim.getIndices()!.getArray()!), mode: prim.getMode() };
  }
  return out;
}
