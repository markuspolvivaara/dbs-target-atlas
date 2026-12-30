import { beforeAll, describe, expect, it } from 'vitest';
import { ALL, BS, BS_REF, crossCheckBs, kindOf, LESIONS } from '../../src/brainstem';
import { BS_GROUP } from '../../src/brainstem/groups';
import { bsPlan, bsScene } from '../../src/brainstem/scene';
import { decodeBs, defaultBsState, encodeBs, settleSyndrome } from '../../src/brainstem/state';
import { LESION_NOTE, SYNDROME, SYNDROMES, syndromeOf, syndromeProblems, syndromeView } from '../../src/brainstem/syndromes';
import { sideWords, takeWords } from '../../src/ui/brainstem-syndrome';
import { lostFromLink } from '../../src/ui/linknote';
import { insideMask, meshSoup, nodeArrays } from './glb';

/**
 * The brainstem syndromes: a card's words and the lesion drawn for it hold each other, both ways. What a shape takes is
 * counted here again from the files the site serves, not read from the build's own table (bs-lesions.json).
 */
/** How far outside the brainstem's own files a shape's corners may lie (mm). The build cuts the shapes under the brainstem's
 * surface with the hairline gaps between its parts closed (brainstem_build.py SolidField `closed`); the files have them open. */
const OPEN_GAP_MM = 0.2;
const FIELDS = { g: 'grp', sel: 'sel', ls: 'lesionSide', row: 'row' };
type Soup = { P: Float64Array; T: Uint32Array };

describe('syndrome cards', () => {
  it('four syndromes, every sentence with a known source and an end', () => {
    expect(crossCheckBs()).toEqual([]);
    expect(SYNDROMES.map((s) => s.id)).toEqual(['weber', 'benedikt', 'millard_gubler', 'locked_in']);
    for (const s of SYNDROMES) {
      const claims = [s.line, ...s.what, ...s.often, ...s.cause, ...s.note, ...s.spares.map((x) => x.claim)];
      for (const c of claims) {
        expect(c.text, s.id).toMatch(/[.)]$/);
        expect(c.refIds.length, c.text).toBeGreaterThan(0);
      }
      for (const t of [s.drawing.text, ...(s.also ? [s.also.text] : []), LESION_NOTE]) expect(t, s.id).toMatch(/\.$/);
      for (const id of [...claims, ...s.rows, s.drawing].flatMap((c) => c.refIds)) expect(BS_REF.has(id), id).toBe(true);
      expect(new Set(s.rows.map((r) => r.id)).size, s.id).toBe(s.rows.length);
      for (const r of s.rows) expect(r.ids.length > 0 || r.label.includes('drawn on this site'), `${s.id} ${r.id}`).toBe(true);
      // one lesion across the midline: signs on both sides; a one-sided one never says "both"
      for (const r of s.rows) expect(r.side === 'both', `${s.id} ${r.id}`).toBe(s.midline);
    }
  });
  // the most important fact of the table: turned round, a card would teach the opposite. From the draft the owner approved.
  it('each sign is on the side the approved draft gives it', () => {
    expect(Object.fromEntries(SYNDROMES.map((s) => [s.id, Object.fromEntries(s.rows.map((r) => [r.id, r.side]))]))).toEqual({
      weber: { eye: 'same', pupil: 'same', limbs: 'opposite', face: 'opposite', rigidity: 'opposite' },
      benedikt: { eye: 'same', pupil: 'same', tremor: 'opposite', ataxia: 'opposite', limbs: 'opposite', face: 'opposite' },
      millard_gubler: { face: 'same', eye: 'same', limbs: 'opposite', speech: 'none', ataxia: 'opposite' },
      locked_in: { limbs: 'both', speech: 'both', gaze: 'both', vertical: 'both', awake: 'both', feeling: 'both' },
    });
  });
  it('says nothing any more of the third nerve drawn too far to the side', () => {
    expect(JSON.stringify(SYNDROMES)).not.toMatch(/too far to the side|corrected separately/);
  });
  it('the size a card gives is the size of the shape', () => {
    const said = /about (\d+) mm across, (\d+) mm from front to back and (\d+) mm high/;
    for (const s of SYNDROMES) {
      const m = said.exec(s.drawing.text)!;
      LESIONS.get(s.id)!.sizeMm.forEach((v, k) => expect(Math.abs(v - Number(m[k + 1])), `${s.id} ${k}: ${v}`).toBeLessThanOrEqual(0.6));
    }
  });
  it('card and shape agree, and the check sees it when they do not', () => {
    for (const s of SYNDROMES) expect(syndromeProblems(s, LESIONS.get(s.id)!.structures), s.id).toEqual([]);
    const s = SYNDROME.get('weber')!, takes = LESIONS.get('weber')!.structures;
    const wrong = (id: string, status: 'taken' | 'part' | 'spared') => syndromeProblems(s, { ...takes, [id]: { ...takes[id], status } }).length;
    expect(wrong('wm_cst', 'spared')).toBeGreaterThan(0);
    expect(wrong('wm_cst', 'part')).toBeGreaterThan(0);          // in part, and the row does not say so
    expect(wrong('rn', 'part')).toBeGreaterThan(0);              // named as spared
    expect(wrong('bs_t_ctt', 'part')).toBeGreaterThan(0);        // cut, and named nowhere
    expect(wrong('bs_aan_vta', 'spared')).toBeGreaterThan(0);    // named as cut besides, and spared
  });
  it('measured against every structure of the section but the brainstem itself, the entry zones and the arteries', () => {
    const want = ALL.map((s) => s.id).filter((id) => !['surface', 'sez', 'artery', 'lesion'].includes(kindOf(id)) && id !== 'bs_crus').sort();
    for (const [id, l] of LESIONS) expect(Object.keys(l.structures).sort(), id).toEqual(want);
  });
  it('the side of a sign is said with which side that is', () => {
    expect(sideWords({ side: 'same' }, 'L')).toBe('same (left)');
    expect(sideWords({ side: 'opposite' }, 'L')).toBe('opposite (right)');
    expect(sideWords({ side: 'opposite' }, 'R')).toBe('opposite (left)');
    expect(sideWords({ side: 'both' }, 'R')).toBe('both sides');
    expect(takeWords({ status: 'part', unit: 'lines', share: { L: 0.453, R: 0.78 } })).toBe('45 % (left) and 78 % (right) of its drawn lines');
    expect(takeWords({ status: 'taken', unit: 'course', share: { L: 0.33, R: 0.33 }, strands: { L: [3, 3], R: [3, 3] } })).toBe('all 3 main strands cut across; 33 % of its course inside the brainstem');
  });
});

describe('syndrome views and links', () => {
  it('draw the lesion and its structures on its own side, outlined, and change with the side', () => {
    for (const s of SYNDROMES) {
      const g = BS_GROUP.get(syndromeView(s.id))!;
      expect(syndromeOf(g.id)).toBe(s);
      const [l, r] = (['L', 'R'] as const).map((side) => bsPlan(g.id, null, side));
      expect(l.looks.get(s.lesion)).toBe('context');
      expect(l.outline).toEqual([s.lesion]);
      for (const id of s.rows.filter((x) => x.state === 'lost').flatMap((x) => x.ids)) expect(l.looks.get(id) === 'primary' || l.tracts.get(id) === 'key', `${s.id} ${id}`).toBe(true);
      for (const id of s.spares.flatMap((x) => x.ids)) expect(l.looks.get(id) === 'context' || l.tracts.get(id) === 'border', `${s.id} ${id}`).toBe(true);
      if (s.midline) { expect(l.onlySide).toBeUndefined(); continue; }
      expect([...l.onlySide!.keys()].sort()).toEqual([...g.key, ...g.context].sort());
      expect(new Set(l.onlySide!.values())).toEqual(new Set(['L']));
      expect(new Set(r.onlySide!.values())).toEqual(new Set(['R']));
      expect({ ...r, onlySide: null }).toEqual({ ...l, onlySide: null });
    }
    const st = defaultBsState();
    st.grp = 'syn_weber';
    expect(bsScene.planKey({ ...st, lesionSide: 'R' })).not.toBe(bsScene.planKey(st));
    // a sign pointed at or pinned is no new plan (Viewer.setPointed)
    expect(bsScene.planKey({ ...st, row: 'limbs' })).toBe(bsScene.planKey(st));
  });
  it('the lesion lies in a layer no section holds, so that no row of the Layers tab hides or fades it', () => {
    for (const s of SYNDROMES) {
      expect(BS.get(s.lesion)!.layer).toBe('lesion');
      expect(BS.get(s.lesion)!.schematic).toBe(true);
    }
    expect(Object.keys(defaultBsState().layers)).not.toContain('lesion');
  });
  it('the link holds the side and the pinned sign, and drops what the view does not have with a note', () => {
    const s = { ...defaultBsState(), grp: 'syn_benedikt', lesionSide: 'R' as const, row: 'tremor' };
    const hash = encodeBs(s);
    expect(hash).toContain('g=syn_benedikt&ls=R&row=tremor');
    expect(decodeBs(hash)).toEqual(s);
    expect(encodeBs({ ...s, lesionSide: 'L', row: null })).not.toMatch(/ls=|row=/);
    const lost = (h: string) => lostFromLink(h, decodeBs(h), FIELDS);
    expect(lost(hash)).toEqual([]);
    expect(lost('#/atlas?g=syn_weber&ls=L')).toEqual([]);                      // the default, said out loud
    expect(lost('#/atlas?g=syn_weber&row=tremor')).toEqual(['the sign “tremor”']);
    expect(lost('#/atlas?g=syn_locked_in&ls=R')).toEqual(['the side of the lesion “R”']);
    expect(lost('#/atlas?g=overview&ls=R&row=eye')).toEqual(['the side of the lesion “R”', 'the sign “eye”']);
    expect(settleSyndrome({ ...s, grp: 'tracts' })).toMatchObject({ lesionSide: 'L', row: null });
    expect(settleSyndrome({ ...s, grp: 'syn_weber' })).toMatchObject({ lesionSide: 'R', row: null });
  });
});

// ---------------------------------------------------------------- the shapes, from the files
const sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: number[]) => Math.hypot(a[0], a[1], a[2]);
const at = (P: Float64Array, i: number) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
const sum = (m: Uint8Array) => m.reduce((n, x) => n + x, 0);

/** Points every 0.25 mm along a node's lines, and the line each is of. */
function alongLines({ P, I }: { P: Float64Array; I: Uint32Array }) {
  const up = Int32Array.from({ length: P.length / 3 }, (_, i) => i);
  const root = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let k = 0; k < I.length; k += 2) up[root(I[k])] = root(I[k + 1]);
  const Q: number[] = [], own: number[] = [];
  for (let k = 0; k < I.length; k += 2) {
    const a = at(P, I[k]), d = sub(at(P, I[k + 1]), a), n = Math.max(1, Math.ceil(len(d) / 0.25));
    for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; Q.push(a[0] + t * d[0], a[1] + t * d[1], a[2] + t * d[2]); own.push(root(I[k])); }
  }
  return { Q: Float64Array.from(Q), own };
}

/** A nerve node's tubes, each as its rings (their corners' places) from one end to the other: triangles that share an edge
 * are of one tube, and from its farthest point each step along the edges reaches the next ring. */
function ringsOf({ P, I }: { P: Float64Array; I: Uint32Array }): number[][][][] {
  const key = new Map<string, number>(), V: number[][] = [];
  const id = Array.from({ length: P.length / 3 }, (_, i) => {
    const k = at(P, i).map((x) => x.toFixed(3)).join();
    if (!key.has(k)) { key.set(k, V.length); V.push(at(P, i)); }
    return key.get(k)!;
  });
  const T: number[][] = [];
  for (let t = 0; t < I.length; t += 3) { const f = [id[I[t]], id[I[t + 1]], id[I[t + 2]]]; if (new Set(f).size === 3) T.push(f); }
  const up = T.map((_, i) => i), edge = new Map<string, number>();
  const root = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  T.forEach((f, i) => f.forEach((a, k) => { const b = f[(k + 1) % 3], e = a < b ? `${a},${b}` : `${b},${a}`; if (edge.has(e)) up[root(i)] = root(edge.get(e)!); else edge.set(e, i); }));
  const tubes = new Map<number, number[][]>();
  T.forEach((f, i) => tubes.set(root(i), [...(tubes.get(root(i)) ?? []), f]));
  return [...tubes.values()].map((fs) => {
    const nb = new Map<number, Set<number>>();
    for (const f of fs) for (const a of f) for (const b of f) nb.set(a, (nb.get(a) ?? new Set()).add(b));
    const layers = (from: number) => {
      const seen = new Set([from]), out = [[from]];
      for (;;) {
        const next = [...new Set(out[out.length - 1].flatMap((a) => [...nb.get(a)!]))].filter((b) => !seen.has(b));
        if (!next.length) return out;
        next.forEach((b) => seen.add(b));
        out.push(next);
      }
    };
    // (from an end cap's middle: the last vertex reached from anywhere, then from there)
    const far = (from: number) => { const l = layers(from); return l[l.length - 1][0]; };
    return layers(far(far(fs[0][0]))).filter((r) => r.length > 2).map((r) => r.map((i) => V[i]));
  });
}

/** How far a point is from a surface (mm), to its triangles. */
function toSurface(q: number[], { P, T }: Soup): number {
  let best = Infinity;
  for (let t = 0; t < T.length; t += 3) {
    const a = at(P, T[t]), b = at(P, T[t + 1]), c = at(P, T[t + 2]);
    if ([0, 1, 2].some((k) => Math.min(a[k], b[k], c[k]) - q[k] > best || q[k] - Math.max(a[k], b[k], c[k]) > best)) continue;
    const ab = sub(b, a), ac = sub(c, a), aq = sub(q, a);
    const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]], nn = dot(n, n);
    const w = nn ? dot(n, [aq[1] * ac[2] - aq[2] * ac[1], aq[2] * ac[0] - aq[0] * ac[2], aq[0] * ac[1] - aq[1] * ac[0]]) / nn : -1;
    const v = nn ? dot(n, [ab[1] * aq[2] - ab[2] * aq[1], ab[2] * aq[0] - ab[0] * aq[2], ab[0] * aq[1] - ab[1] * aq[0]]) / nn : -1;
    if (w >= 0 && v >= 0 && w + v <= 1) { best = Math.min(best, Math.abs(dot(n, aq)) / Math.sqrt(nn)); continue; }
    for (const [o, e] of [[a, b], [b, c], [c, a]]) {
      const d = sub(e, o), u = Math.min(1, Math.max(0, dot(sub(q, o), d) / (dot(d, d) || 1)));
      best = Math.min(best, len(sub(q, [o[0] + u * d[0], o[1] + u * d[1], o[2] + u * d[2]])));
    }
  }
  return best;
}
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('the lesions as the site serves them', () => {
  const lesion = new Map<string, Record<string, { P: Float64Array; I: Uint32Array }>>();
  let body: Soup[] = [];
  const inBody = (Q: Float64Array) => { const m = new Uint8Array(Q.length / 3); for (const b of body) insideMask(Q, b.P, b.T).forEach((x, i) => { m[i] |= x; }); return m; };
  beforeAll(async () => {
    for (const s of SYNDROMES) lesion.set(s.id, await nodeArrays(BS.get(s.lesion)!.file));
    body = await Promise.all(['bs_midbrain', 'bs_crus', 'bs_pons', 'bs_medulla'].map((id) => meshSoup(BS.get(id)!.file)));
  });
  const inLesion = (Q: Float64Array, id: string, side: 'L' | 'R') => { const n = lesion.get(id)!, m = SYNDROME.get(id)!.midline ? n.R : n[side]; return insideMask(Q, m.P, m.I, 1); };

  it('each is one closed shape facing outwards, the right one the left one’s mirror image', () => {
    for (const s of SYNDROMES) {
      const n = lesion.get(s.id)!;
      expect(Object.keys(n).sort(), s.id).toEqual(s.midline ? ['R'] : ['L', 'R']);
      for (const [side, { P, I }] of Object.entries(n)) {
        const key = (i: number) => at(P, i).map((x) => x.toFixed(3)).join(), edges = new Map<string, number>();
        let vol = 0;
        for (let t = 0; t < I.length; t += 3) {
          const [a, b, c] = [I[t], I[t + 1], I[t + 2]], [A, B, C] = [a, b, c].map((i) => at(P, i));
          for (const [u, v] of [[a, b], [b, c], [c, a]]) edges.set(`${key(u)}|${key(v)}`, (edges.get(`${key(u)}|${key(v)}`) ?? 0) + 1);
          vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
        }
        for (const [e, k] of edges) expect([k, edges.get(e.split('|').reverse().join('|'))], `${s.id} ${side}`).toEqual([1, 1]);
        expect(Math.abs(vol / LESIONS.get(s.id)!.volumeMm3 - 1), `${s.id} ${side}: ${vol} mm³`).toBeLessThan(0.01);
      }
      if (s.midline) continue;
      const places = (P: Float64Array, sign: number) => Array.from({ length: P.length / 3 }, (_, i) => [sign * P[3 * i], P[3 * i + 1], P[3 * i + 2]]);
      const L = places(n.L.P, -1), R = places(n.R.P, 1);
      for (const q of L.filter((_, i) => i % 7 === 0)) expect(Math.min(...R.map((p) => len(sub(p, q)))), s.id).toBeLessThan(0.02);
    }
  });

  it('each lies inside the brainstem as drawn', () => {
    for (const s of SYNDROMES) {
      const { P } = lesion.get(s.id)!.R;
      const m = inBody(P);
      let far = 0;
      for (let i = 0; i < m.length; i++) {
        if (m[i]) continue;
        const q = at(P, i);
        far = Math.max(far, Math.min(...body.map((b) => toSurface(q, b))));
      }
      expect(far, s.id).toBeLessThan(OPEN_GAP_MM);
    }
  });

  it('each takes and spares what the build says, counted again', async () => {
    const rows: string[] = [];
    for (const id of Object.keys(LESIONS.get('weber')!.structures)) {
      const kind = kindOf(id), nodes = await nodeArrays(BS.get(id)!.file);
      const line = nodes.L?.mode === 1;
      // its points, by side: along its lines; along its middle, of each main strand; or through its volume
      let count: (syn: string, side: 'L' | 'R') => { share: number; cut?: [number, number] };
      if (line) {
        const L = { L: alongLines(nodes.L), R: alongLines(nodes.R) };
        const n = { L: new Set(L.L.own).size, R: new Set(L.R.own).size };
        count = (syn, side) => { const m = inLesion(L[side].Q, syn, side); return { share: new Set(L[side].own.filter((_, i) => m[i])).size / n[side] }; };
      } else if (kind === 'nerve') {
        const strands = { L: ringsOf(nodes.L), R: ringsOf(nodes.R) };
        const parts = (['L', 'R'] as const).map((sd) => strands[sd].map((rings) => {
          const c = rings.map((r) => [0, 1, 2].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length));
          const Q: number[] = [];
          c.slice(1).forEach((b, i) => { const d = sub(b, c[i]), k = Math.max(1, Math.round(len(d) / 0.1)); for (let j = 0; j < k; j++) Q.push(...c[i].map((x, q) => x + ((j + 0.5) / k) * d[q])); });
          const all = Float64Array.from(Q), m = inBody(all);
          return { rings: Float64Array.from(rings.flat(2)), size: rings.map((r) => r.length), inside: Float64Array.from([...all].filter((_, i) => m[Math.floor(i / 3)])) };
        }).filter((x) => x.inside.length / 3 > 80));       // (about 8 mm of its course inside: a main strand)
        const by = { L: parts[0], R: parts[1] };
        count = (syn, side) => {
          let cut = 0, inn = 0, of = 0;
          for (const x of by[side]) {
            const m = inLesion(x.rings, syn, side);
            let i = 0;
            if (x.size.some((k) => { i += k; return m.subarray(i - k, i).every((v) => v === 1); })) cut++;
            inn += sum(inLesion(x.inside, syn, side)); of += x.inside.length / 3;
          }
          return { share: of ? inn / of : 0, cut: [cut, by[side].length] };
        };
      } else {
        const s = await meshSoup(BS.get(id)!.file);
        const lo = [0, 1, 2].map((k) => { let v = Infinity; for (let i = k; i < s.P.length; i += 3) v = Math.min(v, s.P[i]); return v; });
        const hi = [0, 1, 2].map((k) => { let v = -Infinity; for (let i = k; i < s.P.length; i += 3) v = Math.max(v, s.P[i]); return v; });
        const step = Math.min(0.6, Math.max(0.12, Math.cbrt(((hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2])) / 60000)));
        const Q: number[] = [];
        for (let x = lo[0] + step / 2; x < hi[0]; x += step) for (let y = lo[1] + step / 2; y < hi[1]; y += step) for (let z = lo[2] + step / 2; z < hi[2]; z += step) Q.push(x, y, z);
        const all = Float64Array.from(Q), m = insideMask(all, s.P, s.T);
        const of = (sign: number) => { const q: number[] = []; m.forEach((v, i) => { if (v && all[3 * i] * sign > 0) q.push(all[3 * i], all[3 * i + 1], all[3 * i + 2]); }); return Float64Array.from(q); };
        const by = { L: of(-1), R: of(1) };
        expect(by.L.length + by.R.length, id).toBeGreaterThan(300);
        count = (syn, side) => ({ share: by[side].length ? sum(inLesion(by[side], syn, side)) / (by[side].length / 3) : 0 });
      }
      for (const s of SYNDROMES) {
        const says = LESIONS.get(s.id)!.structures[id], c = { L: count(s.id, 'L'), R: count(s.id, 'R') };
        const [a, b] = [c.L.share, c.R.share];
        const across = [c.L, c.R].every((x) => x.cut && x.cut[1] > 0 && x.cut[0] === x.cut[1]);
        const status = (kind === 'nerve' && Math.max(a, b) > 0 ? across : Math.min(a, b) >= 0.5) ? 'taken' : Math.max(a, b) <= 0.05 ? 'spared' : 'part';
        if (Math.max(a, b, says.share.L, says.share.R) > 0) rows.push(`${s.id} ${id}: ${a.toFixed(3)}/${b.toFixed(3)} here, ${says.share.L}/${says.share.R} in the build, ${status}`);
        expect(status, `${s.id} ${id}: ${a}/${b}, the build ${says.share.L}/${says.share.R}`).toBe(says.status);
        for (const sd of ['L', 'R'] as const) expect(Math.abs(c[sd].share - says.share[sd]), `${s.id} ${id} ${sd}: ${c[sd].share}, the build ${says.share[sd]}`).toBeLessThan(0.03);
        // (which tubes count as main strands is a matter of a few tenths of a millimetre for a nerve no lesion comes near)
        if (says.strands && Math.max(a, b) > 0) expect({ L: c.L.cut, R: c.R.cut }, `${s.id} ${id}`).toEqual(says.strands);
      }
    }
    // (LESION_COUNT=1 npx vitest run <this file> --silent=false --disable-console-intercept)
    if (process.env.LESION_COUNT) console.log(rows.join('\n'));
  }, 120_000);
});
