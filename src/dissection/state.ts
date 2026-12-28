import { DEFAULT_LEAD, type LayerKey } from '../state';
import { decodeOpacity, encodeOpacity, type ViewState } from '../viewer/scene';
import { decodeCamera, decodeHidden, decodeLayers, decodeMeasure, encodeCamera, encodeHidden, encodeLayers, encodeMeasure, hashOf, readHash } from '../viewlink';
import { DEFAULT_APPROACH, DISSECTION_APPROACH } from './index';

/**
 * The dissection page's view and its link, in the site's style (src/skullbase/state.ts):
 *   #/atlas?a=retrosigmoid&st=3&h=R&sp=1&t=1&c=…&sel=…&lb=0
 * a = the approach (none: the entry page listing the four approaches by station), st = its step (none: the approach's
 * overview), h = the side (R or L; a step is done on one side),
 * sp=1 = the specimen display (vault open, brain hidden; the prone approaches), cv=1 = the calvarium removed (the
 * supine approaches: the vault open, the brain hidden and the camera above, in one), t=1 = the "at the table" display (large type, big Previous /
 * Next, little chrome), c = the camera, sel = a structure or landmark picked,
 * lb=0 = no name labels, ly = layers, hid = structures hidden.
 */

export type DissectionPage = 'atlas' | 'sources' | 'credits';

export interface DissectionState extends ViewState {
  page: DissectionPage;
  /** the entry page: the four approaches listed by station (a link with no approach) */
  entry: boolean;
  approach: string;
  /** 1 = the first step; 0 = the approach's overview */
  step: number;
  /** the specimen display: the vault opened with the horizontal cut at a set height, the brain, brainstem and
   * cerebellum hidden (a lab's specimen has no brain) */
  specimen: boolean;
  /** the supine approaches' view with the calvarium removed: the specimen display and the camera above the open vault
   * in one (the prone approaches keep "Specimen" and "From inside") */
  calvarium: boolean;
  /** the "at the table" display: the 3D view, the step's title, what to do and its limits in large type, big Previous /
   * Next at the screen's lower edge, the side switch; the rest one tap away */
  table: boolean;
  labels: 'all' | 'off';
  cutAbove: number | null;
  morphs: Record<string, number>;
}

const PAGES: DissectionPage[] = ['atlas', 'sources', 'credits'];
const LAYER_CODES: [LayerKey, string][] = [['nuclei', 'b'], ['tracts', 'v'], ['cortex', 's'], ['targets', 'l']];

/** the cameras a link may name: the steps' presets and the view's own ('aim': the "from inside" or "from above" camera) */
export const DISSECTION_PRESETS = ['posteriorOblique', 'retrosigmoid', 'retrosigmoidLateral', 'lateral', 'axial', 'pterional', 'subtemporal', 'farLateralLow', 'aim'] as const;

export function defaultDissectionState(): DissectionState {
  return {
    page: 'atlas', entry: false, approach: DEFAULT_APPROACH, step: 0, specimen: false, calvarium: false, table: false, labels: 'all', hemi: 'R', cam: { preset: null },
    layers: {
      nuclei: { on: true, opacity: 1 },
      tracts: { on: true, opacity: 1 },
      cortex: { on: true, opacity: 1 },
      targets: { on: true, opacity: 1 },
      electrode: { on: false, opacity: 1 },
    },
    clip: { axial: { on: false, mm: 0 }, coronal: { on: false, mm: 0 }, sagittal: { on: false, mm: 0 } },
    cutSide: 'none', sliceSeq: 't1', lead: { ...DEFAULT_LEAD },
    sel: null, hidden: [], cutAbove: null, morphs: {},
  };
}

export function encodeDissection(s: DissectionState): string {
  const p = new URLSearchParams();
  // (the other pages have no view of their own: the bare page link)
  if (s.page !== 'atlas') return hashOf(s.page, p);
  if (!s.entry) {
    p.set('a', s.approach);
    if (s.step > 0) p.set('st', String(s.step));
  }
  p.set('h', s.hemi === 'L' ? 'L' : 'R');
  if (s.specimen) p.set('sp', '1');
  if (s.calvarium) p.set('cv', '1');
  if (s.table) p.set('t', '1');
  encodeCamera(p, s.cam);
  if (s.sel) p.set('sel', s.sel);
  if (s.labels === 'off') p.set('lb', '0');
  encodeLayers(p, s.layers, defaultDissectionState().layers, LAYER_CODES);
  encodeHidden(p, s.hidden);
  encodeOpacity(p, s.opacity);
  // (no Measure tool on this page yet; a link's measurement is kept as every section keeps one)
  encodeMeasure(p, s.measured);
  return hashOf(s.page, p);
}

/** A link read back. What depends on the approach, step, side and display (the cut, the brain's shape) is set by the
 * page's sanitize, which knows the model (src/dissection-main.ts). */
export function decodeDissection(hash: string): DissectionState {
  const s = defaultDissectionState();
  const { page, p } = readHash(hash, PAGES);
  s.page = page;
  // (no approach named: the entry page; one the module does not have: the default approach's overview, not its step of
  // that number, the review's MOD-7)
  s.entry = !p.has('a');
  const known = DISSECTION_APPROACH.get(p.get('a') ?? '');
  const a = known ?? DISSECTION_APPROACH.get(DEFAULT_APPROACH)!;
  s.approach = a.id;
  // (a step is digits only: '2abc' is no step)
  const st = p.get('st') ?? '';
  const n = /^\d+$/.test(st) ? parseInt(st, 10) : NaN;
  s.step = !s.entry && known && Number.isFinite(n) && n >= 1 && n <= a.steps.length ? n : 0;
  // (one side at a time: a link with both sides, or none, opens the side the shipped craniotomy is cut on)
  s.hemi = p.get('h') === 'L' ? 'L' : 'R';
  s.specimen = p.get('sp') === '1';
  s.calvarium = p.get('cv') === '1';
  s.table = p.get('t') === '1';
  decodeCamera(p, s, DISSECTION_PRESETS);
  const sel = p.get('sel');
  s.sel = sel && /^[a-z0-9_]+$/.test(sel) ? sel : null;
  s.labels = p.get('lb') === '0' ? 'off' : 'all';
  decodeLayers(p, s.layers, LAYER_CODES);
  s.hidden = decodeHidden(p);
  decodeOpacity(p, s);
  decodeMeasure(p, s);
  return s;
}
