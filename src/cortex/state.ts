import type { CameraPreset } from '../data/schema';
import { DEFAULT_LEAD } from '../state';
import type { ViewState } from '../viewer/scene';
import { decodeOpacity, encodeOpacity } from '../viewer/scene';
import { decodeCamera, decodeMeasure, encodeMeasure, decodeClip, decodeHemi, decodeHidden, encodeCamera, encodeClip, encodeHemi, encodeHidden, hashOf, readHash } from '../viewlink';
import type { FnGroupId, LobeId } from './index';
import { FN_GROUPS, LOBE } from './index';
import { VIEW, type ViewId } from './views';
import { REGION } from './regions';
import { SYNDROME, type Claim, type Syndrome } from './syndromes';
import { DOMINANCE_NOTE, type DominanceKind } from './dominance';
import type { Hemi } from '../state';
import { defaultLabels, labelsFrom, labelsParam } from '../labels';

export type CortexPage = 'atlas' | 'sources' | 'credits';
export type ColourMode = 'lobe' | 'atlas' | 'plain';

/** Cortex section state; the viewer reads the ViewState part (including inflate). */
export interface CortexState extends ViewState {
  page: CortexPage;
  view: ViewId;
  /** highlight only this lobe's labels within the view */
  lobe: LobeId | null;
  /** functional areas drawn over the labels (motor, language...), or none */
  fn: FnGroupId | null;
  /** a syndrome whose usual cortex is drawn instead of the view's labels (src/cortex/syndromes.ts), or none */
  syn: string | null;
  /** a surgical region whose cortex and tracts are drawn together (src/cortex/regions.ts), or none */
  region: string | null;
  colour: ColourMode;
  labels: 'all' | 'hover' | 'off';
  inflate: number;
}

export const CTX_PRESETS: CameraPreset[] = ['lateral', 'medial', 'inferior', 'axial', 'coronal'];

export function defaultCortexState(): CortexState {
  return {
    page: 'atlas', view: 'lateral', lobe: null, fn: null, syn: null, region: null, colour: 'lobe', hemi: 'both', cam: { preset: null },
    layers: {
      // (tracts: only a surgical region draws any)
      nuclei: { on: false, opacity: 1 }, tracts: { on: true, opacity: 1 },
      cortex: { on: true, opacity: 1 },
      targets: { on: false, opacity: 1 }, electrode: { on: false, opacity: 1 },
    },
    labels: defaultLabels(),
    clip: { axial: { on: false, mm: 0 }, coronal: { on: false, mm: 0 }, sagittal: { on: false, mm: 0 } },
    cutSide: 'none', sliceSeq: 't1', lead: { ...DEFAULT_LEAD },
    sel: null, hidden: [], inflate: 0,
  };
}

/** Where a syndrome opens: the view its camera belongs to (for the opercula and the view card) and its side (the medial
 * camera shows one hemisphere: a syndrome of either side is shown on the left). The chips and a link without a view use it. */
export function synOpens(sy: Syndrome): { view: ViewId; hemi: Hemi } {
  return {
    view: sy.camera === 'medial' ? 'medial' : sy.camera === 'inferior' ? 'basal' : 'lateral',
    hemi: sy.camera === 'medial' && sy.side === 'both' ? 'L' : sy.side,
  };
}

/** The one hemisphere a chosen surgical region or syndrome is tied to, or null. Its labels exist on both sides of the
 * template, so on the other side the same colours would be drawn under a card that says "On the left hemisphere": while
 * it is chosen the side is held (the toolbar, the H key, Reset view and a link's `h=` cannot change it). A syndrome of
 * both or of either side leaves the side free. */
export function fixedSide(s: Pick<CortexState, 'syn' | 'region'>): 'L' | 'R' | null {
  const side = (s.region ? REGION.get(s.region) : undefined)?.side ?? (s.syn ? SYNDROME.get(s.syn) : undefined)?.side;
  return side === 'L' || side === 'R' ? side : null;
}

/** The sentences of a card's line on hemispheric dominance (cortex/dominance.ts), or none: a syndrome of both or of
 * either side. */
export function dominanceNote(item: { dominance?: DominanceKind } | undefined): Claim[] {
  return item?.dominance ? DOMINANCE_NOTE[item.dominance] : [];
}

/** Why the other hemisphere choices are off while a one-sided region or syndrome is chosen (their title): its name and
 * side, then the first sentence of its card's line on dominance, so that the tooltip and the card agree; '' when the
 * side is free. */
export function heldSideTitle(s: Pick<CortexState, 'syn' | 'region'>): string {
  const side = fixedSide(s);
  const item = (s.region ? REGION.get(s.region) : undefined) ?? (s.syn ? SYNDROME.get(s.syn) : undefined);
  if (!side || !item) return '';
  const held = `${item.name} is shown on the ${side === 'L' ? 'left' : 'right'} hemisphere only`;
  const first = dominanceNote(item)[0]?.text;
  return first ? `${held}. ${first}` : held;
}

// #/atlas?v=lateral&lobe=frontal&syn=neglect&sel=ctx_g_precentral&h=B&c=lateral&inf=1&col=a&lb=a&co=-12&seq=t2
// #/atlas?v=insular&r=insula&sel=wm_uf&h=L&c=lateral
const PAGES: CortexPage[] = ['atlas', 'sources', 'credits'];

export function encodeCortex(s: CortexState): string {
  const p = new URLSearchParams();
  if (s.page === 'atlas') {
    p.set('v', s.view);
    if (s.lobe) p.set('lobe', s.lobe);
    if (s.fn) p.set('f', s.fn);
    if (s.syn) p.set('syn', s.syn);
    if (s.region) p.set('r', s.region);
    if (s.sel) p.set('sel', s.sel);
    encodeHemi(p, s.hemi);
    encodeCamera(p, s.cam);
    if (s.inflate) p.set('inf', '1');
    if (s.colour !== 'lobe') p.set('col', s.colour === 'atlas' ? 'a' : 'p');
    { const lbv = labelsParam(s.labels); if (lbv) p.set('lb', lbv); }
    if (s.cutSide !== 'none') p.set('cut', s.cutSide);
    encodeClip(p, s.clip);
    if (s.sliceSeq !== 't1') p.set('seq', s.sliceSeq);
    if (s.layers.cortex.opacity !== 1) p.set('op', s.layers.cortex.opacity.toFixed(2));
    encodeHidden(p, s.hidden);
    encodeOpacity(p, s.opacity);
    encodeMeasure(p, s.measured);
  }
  return hashOf(s.page, p);
}

/** Decode a hash; settings a link leaves out come from its view's defaults. */
export function decodeCortex(hash: string): CortexState {
  const s = defaultCortexState();
  const { page, p } = readHash(hash, PAGES);
  s.page = page;
  const v = VIEW.get(p.get('v') as ViewId) ?? VIEW.get('lateral')!;
  s.view = v.id; s.hemi = v.hemi;
  const lobe = p.get('lobe');
  s.lobe = lobe && LOBE.has(lobe as LobeId) ? (lobe as LobeId) : null;
  const fn = p.get('f');
  s.fn = FN_GROUPS.some((g) => g.id === fn) ? (fn as FnGroupId) : null;
  const syn = p.get('syn');
  // (a syndrome and a function group are not drawn together: the syndrome wins)
  s.syn = syn && SYNDROME.has(syn) ? syn : null;
  if (s.syn) s.fn = null;
  // (a surgical region is drawn alone: it wins over a syndrome, a function group and a lobe; a link without a view or a
  // side opens the region's, and its tracts are drawn on the pial surface only)
  const rg = REGION.get(p.get('r') ?? '');
  s.region = rg ? rg.id : null;
  if (rg) {
    s.syn = null; s.fn = null; s.lobe = null;
    if (!p.has('v')) s.view = rg.view;
    s.hemi = rg.side;
  }
  // (a syndrome likewise: a link without a view or a side opens the syndrome's, as its chip does)
  const sy = s.syn ? SYNDROME.get(s.syn) : undefined;
  if (sy) {
    const o = synOpens(sy);
    if (!p.has('v')) s.view = o.view;
    s.hemi = o.hemi;
  }
  s.sel = p.get('sel');
  decodeHemi(p, s);
  // (the side of a one-sided region or syndrome is not the link's to change: see fixedSide)
  s.hemi = fixedSide(s) ?? s.hemi;
  decodeCamera(p, s, CTX_PRESETS);
  s.inflate = p.get('inf') === '1' && !rg ? 1 : 0;
  const col = p.get('col');
  s.colour = col === 'a' ? 'atlas' : col === 'p' ? 'plain' : 'lobe';
  const lb = p.get('lb');
  s.labels = labelsFrom(lb);
  const cut = p.get('cut');
  s.cutSide = cut === 'L' || cut === 'R' ? cut : 'none';
  decodeClip(p, s.clip);
  const seq = p.get('seq');
  s.sliceSeq = seq === 't2' || seq === 'pd' ? seq : 't1';
  const op = parseFloat(p.get('op') ?? '');
  if (Number.isFinite(op)) s.layers.cortex.opacity = Math.min(1, Math.max(0.1, op));
  s.hidden = decodeHidden(p);
  decodeOpacity(p, s);
  decodeMeasure(p, s);
  return s;
}
