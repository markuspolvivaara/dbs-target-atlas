import * as THREE from 'three';
import type { CameraPreset, ManifestStructure } from '../data/schema';
import type { Hemi, LayerKey } from '../state';
import { APPROACH_GEOM, definitionFor, geomOf, isApproachPart, kindOf, LANDMARKS, LM, NOT_YET_SHOWN, REGIONS, SB, SB_MANIFEST, SB_MODEL, V1_FIT, V3_FIT, type Landmark, type SbModel } from '../skullbase';
import { NEEDLE_ID, NEEDLE_NAME, needleRoomText, TRIGEMINAL } from '../skullbase/trigeminal';
import { PERC_NOT_SHOWN, PERC_SECTIONS } from '../skullbase/trigeminal-text';
import { HERNIATION, HERNIATION_SHELVED, hnMm as mm2, hnPose, type Tonsillar } from '../skullbase/herniation';
import { TONSILLAR_NOT_SHOWN, TONSILLAR_SECTIONS } from '../skullbase/herniation-text';
import { CISTERN_IDS, CISTERNS, measuredIn, type CisternId } from '../skullbase/cisterns';
import { CISTERN_NOTE, CISTERNS_NOT_SHOWN, CS_BORDERS, CS_EXPECTED, CS_SOURCES } from '../skullbase/cisterns-text';
import { NEEDLE_TOKEN, needleObjects } from './skullbase-needle';
import { APPROACH, APPROACH_REF, CAVERNOUS_INFO, ENDONASAL_INFO, INSULA, triangleClaims, V1_CAVERNOUS_NOT_SHOWN, V1_ENDONASAL_NOT_SHOWN, V1_TEXT, type ApproachClaim, type ApproachSection } from '../skullbase/approaches';
import { measuredOn, TUMOUR_FAMILY, TUMOURS, tumourGroupId, type TumourFamily } from '../skullbase/tumours';
import { CAVERNOUS } from '../skullbase/cavernous';
import { TB_NOTES, TB_NOTES_V3, TB_REF } from '../skullbase/temporal';
import { encodeSkull, stepState } from '../skullbase/state';
import { TOUR, TOURS, type Tour } from '../skullbase/tours';
import { combinedCut, FLOOR_CUT_MM, SB_GROUP, SB_GROUPS, viewGroup, type SbGroup } from '../skullbase/groups';
import { legendRows, oneEach, skullScene, withParts, type SkullPlan } from '../skullbase/scene';
import type { SkullState } from '../skullbase/state';
import { Viewer, type PickInfo } from '../viewer/Viewer';
import { announce, h, pointAt, touch } from './h';
import { legendBox } from './legendbox';
import type { LegendGroup } from './textview';
import { citationPanel } from './citations';
import { figureControl } from './figure';
import { tech } from './fold';
import { structureBar } from './structurebar';
import { bindSheetDrag, drawGizmo, layoutLabels, type LabelItem, stageStatus, revealCard, viewButtons, scrollHint, watchOverlays, keepFocus, rovingToolbar, viewFailed } from './stage';
import { MeasureTool } from './measure';
import { chips, clear, eyeIcon, fmtMm, jumpRow } from './widgets';
import { landmarkLabel, offsetWords } from './relative';
import { refLinksFrom } from './reflinks';
import { FORAMEN_CONTENTS, FORAMEN_REF, PASSAGES } from '../skullbase/foramina';
import { EndonasalPanel } from './skullbase-endonasal';

type Update = (fn: (s: SkullState) => void, opts?: { camera?: boolean }) => void;

const PRESETS: [CameraPreset, string, string, string][] = [
  ['axial', 'From above', '1', 'Above'], ['inferior', 'From below', '2', 'Below'], ['lateral', 'Lateral', '3', 'Lat'],
  ['coronal', 'Anterior', '4', 'Ant'], ['posteriorOblique', 'Post-oblique', '5', 'Obl'],
  ...(SB_MODEL === 'v3' ? [['anterolateral', 'Surgical (anterolateral)', '6', 'Surg'] as [CameraPreset, string, string, string]] : []),
];
const LAYERS: [LayerKey, string][] = [['nuclei', 'Bones'], ['tracts', 'Vessels and nerves'], ['cortex', 'Soft tissue'], ['targets', 'Landmarks']];
export const KIND_LABEL = { bone: 'Bone', soft: 'Soft tissue', artery: 'Artery', vein: 'Vein or dural sinus', nerve: 'Nerve', labyrinth: 'Inner ear', ossicle: 'Ossicle', membrane: 'Membrane', ...(SB_MODEL === 'zanatomy'
    // (v1's brain, hindbrain and ventricle are Z-Anatomy's own, in its own skull: nothing fitted)
    ? { brain: 'Brain', hindbrain: 'Cerebellum and brainstem', ventricle: 'Ventricle' }
    : { brain: 'Brain (fitted template)', hindbrain: 'Cerebellum and brainstem (fitted model)', ventricle: 'Ventricle (fitted model)' }), removed: 'Bone removed', triangle: 'Surgical triangle', tumour: 'Tumour (drawn by rule)', guide: 'Guide line', cistern: 'Cistern (from this CT)' } as const;
export const KIND_PLURAL: Record<string, string> = { 'Cistern (from this CT)': 'Cisterns (from this CT)', 'Tumour (drawn by rule)': 'Tumour (drawn by rule)', 'Guide line': 'Guide lines', 'Surgical triangle': 'Surgical triangles', 'Soft tissue': 'Soft tissue', Artery: 'Arteries', 'Vein or dural sinus': 'Veins and dural sinuses', Nerve: 'Nerves', Ossicle: 'Ossicles', Membrane: 'Membranes' };
const GROUP_ROWS: [SbGroup['kind'], string][] = SB_MODEL === 'v3'
  ? [['overview', 'Overview'], ['region', 'Each side'], ['system', 'Systems'], ['approach', 'Surgical views'], ['tumour', 'Tumours'], ['herniation', 'Herniation']]
  : SB_MODEL === 'zanatomy'
  ? [['overview', 'Overview'], ['region', 'Regions'], ['system', 'Systems'], ['approach', 'Surgical views'], ['tumour', 'Tumours'], ['bone', 'Bones and their landmarks']]
  : [['overview', 'Overview'], ['region', 'Regions'], ['system', 'Systems'], ['bone', 'Bones and their landmarks']];
/** the three models of the section: page folder and chip label */
const MODELS: [SbModel, string, string][] = [['v3', 'skullbase', 'Skull base'], ['zanatomy', 'skullbase-v1', 'Skull base v1 (Z-Anatomy)'], ['ct', 'skullbase-ct', 'Skull base v2 (CT)']];
const SIDE_NAME = { R: 'right', L: 'left' } as const;
/** the tonsillar view's sides whose depth the bone as drawn set (shorter than the design depth), by name */
const shortSides = (t: NonNullable<Tonsillar>) => (['L', 'R'] as const).filter((x) => t.sideDepths?.[x].setBy === 'noClearPath').map((x) => SIDE_NAME[x]);
/** the surgical views' shapes: slider label, key, and what full means on this model; a switch (toggle) is on or off: the
 * anterior clinoidectomy takes the view's own piece of the clinoid process (drawn as bone, or as bone removed); a
 * herniation view's shape (scope 'herniation') is an illustration, and its label says so */
const MORPH_UI: Record<string, { label: string; key: string; toggle?: boolean; scope?: 'herniation'; note: (g?: SbGroup) => string | null }> = {
  tonsillar: {
    label: 'Tonsillar herniation (illustration, not a simulation)', key: 'x', scope: 'herniation', note: () => {
      const t = HERNIATION?.tonsillar;
      if (!t) return null;
      const f = t.tonsilTips.full, short = shortSides(t);
      return `At 100 % the tonsils’ lowest points lie ${fmtMm(f.L.belowLineMm)} mm (left) and ${fmtMm(f.R.belowLineMm)} mm (right) below McRae’s line, each down to a depth chosen to show the shape (${fmtMm(t.descentMm)} mm)${short.length ? `, or, where the occipital bone as drawn cuts its way down first, only as far as it can go (the ${short.join(' and the ')} here)` : ''}, against the back of the medulla; the rest of the cerebellum follows less the further it lies from them (none ${fmtMm(t.params.reachMm)} mm away), each point stopping short of the bone and of every structure near it. At 0 % the posterior fossa is as fitted; in between, the two are blended, which is not a grade, a pressure or a time course. The posterior inferior cerebellar arteries are moved with the tonsils (copies drawn in this view only); the brainstem, the fourth ventricle, the other arteries and the nerves stay.`;
    },
  },
  ridge: {
    label: 'Sphenoid ridge drilled', key: 'd', toggle: true, note: (g) => {
      const wall = SB_MODEL === 'v3';     // (v3's drilling takes the side wall below the opening too; v1's does not)
      const geom = g?.approach ? geomOf(g.approach) : undefined;
      return geom?.ridgeMl ? `On (as the view opens), the lateral sphenoid ridge is drawn drilled: the ridge between the anterior and middle fossae to two-thirds of the way to the anterior clinoid process, and the opening’s edge where the ridge starts${wall ? ' and the side wall below the opening down to the middle fossa floor' : ''} (${fmtMm(geom.ridgeMl)} ml on this model, drawn by rule). Off, that bone is drawn back, the ridge ${wall ? 'and the side wall ' : ''}intact.` : null;
    },
  },
  clinoid: {
    label: 'Anterior clinoidectomy (extradural)', key: 'a', toggle: true, note: (g) => {
      const geom = g?.approach ? geomOf(g.approach) : undefined;
      return geom?.clinoidMl ? `When on, the anterior clinoid process is drawn taken: the rest of the sphenoid ridge from where this view’s drilling stops to the process’s tip, and the bone round the tip (${fmtMm(geom.clinoidMl)} ml on this model, drawn by rule). The optic canal’s roof and the optic strut, which are drilled to free it, are not drawn taken.` : null;
    },
  },
  open: {
    label: 'Open the Sylvian fissure', key: 'o', note: () => {
      const b = V3_FIT.brain;
      return b ? `At 100 % the fissure’s lips are ${fmtMm(b.params.openFrontalMm)} mm higher (frontal and parietal) and ${fmtMm(b.params.openTemporalMm)} mm lower (temporal) than at rest; the insula and the brain beyond ${fmtMm(b.params.openRoiMm)} mm stay put. The middle cerebral artery’s branches on the frontal and parietal opercula rise with them.` : null;
    },
  },
  lift: {
    label: 'Lift the frontal lobe', key: 'l', note: () => {
      const b = V3_FIT.brain;
      return b ? `At 100 % the frontal lobe’s orbital surface is ${fmtMm(b.params.liftMm)} mm higher along a corridor over the orbital roof, from the anterior clinoid process forward to the frontal pole (fading out ${fmtMm(b.params.liftReachMm)} mm from it); the front of the insula rises up to ${Math.round(b.params.liftInsulaShare * 100)} % of that; the temporal lobe stays.` : null;
    },
  },
  lsoLift: {
    label: 'Lift the frontal lobe', key: 'l', note: () => {
      const b = V3_FIT.brain;
      return b ? `At 100 % the frontal lobe’s orbital surface is ${fmtMm(b.params.lsoLiftMm)} mm higher along this approach’s corridor, from the anterior clinoid process out over the lateral orbital roof to under the craniotomy’s lower edge (fading out ${fmtMm(b.params.liftReachMm)} mm from it); the front of the insula rises up to ${Math.round(b.params.liftInsulaShare * 100)} % of that; the temporal lobe stays.` : null;
    },
  },
  interhemispheric: {
    label: 'Hold the right hemisphere off the falx', key: 'i', note: () => {
      const b = V3_FIT.brain;
      return b ? `At 100 % the right hemisphere’s medial surface, the cingulate gyrus with it, is ${fmtMm(b.params.interhemisphericMm)} mm further from the midline over the craniotomy’s length (fading out ${fmtMm(b.params.interhemisphericFadeMm)} mm beyond it), the shift falling to none ${fmtMm(b.params.interhemisphericReachMm)} mm out; the corpus callosum, the medial wall and the left hemisphere stay. The arteries in the fissure stay where the CT shows them.` : null;
    },
  },
  retrosigmoid: {
    label: 'Draw the cerebellum back', key: 'r', note: () => {
      const p = V3_FIT.pfossa;
      return p ? `At 100 % the right cerebellar hemisphere is drawn ${fmtMm(p.params.rsMm)} mm away from the corridor along the back of the petrous bone (from the internal acoustic meatus out through the craniotomy, just inside its corner at the sinuses’ junction), the movement falling to none ${fmtMm(p.params.rsReachMm)} mm from it (it cannot fold the cerebellum); the cerebellum is then ${fmtMm(p.retrosigmoid.meatusToCerebellumMm.moved)} mm from the meatus, ${fmtMm(p.retrosigmoid.meatusToCerebellumMm.rest)} mm at rest. The brainstem, the nerves and the arteries stay.` : null;
    },
  },
  farLateral: {
    label: 'Lift the tonsil and biventral lobule', key: 'f', note: () => {
      const p = V3_FIT.pfossa;
      const f = p?.farLateral;
      if (!p || !f) return null;
      const gap = f.vertebralGapMm ? ` They are then ${fmtMm(f.vertebralGapMm.lifted)} mm from the vertebral artery, ${fmtMm(f.vertebralGapMm.rest)} mm at rest.` : '';
      return `At 100 % the right tonsil and biventral lobule are ${fmtMm(p.params.flMm)} mm higher and ${fmtMm(p.params.flMm * p.params.flMedial)} mm nearer the midline, the rest of the right hemisphere following less the further it lies from them (none ${fmtMm(p.params.flReachMm)} mm away; it cannot fold the cerebellum).${gap} The posterior inferior cerebellar artery’s course on the cerebellum moves with it; the vermis, the left side, the brainstem, the nerves and the vertebral artery stay.`;
    },
  },
  farLateralBack: {
    label: 'Retract the cerebellum backwards', key: 'b', note: () => {
      const p = V3_FIT.pfossa;
      const f = p?.farLateralBack;
      if (!p || !f) return null;
      return `At 100 % the right tonsil, biventral lobule and inferior semilunar lobule (the hemisphere’s lower outer corner) are up to ${fmtMm(p.params.flBackMm)} mm further back, each point stopping short of the occipital bone, the rest of the right hemisphere following less the further it lies from them (none ${fmtMm(p.params.flReachMm)} mm away); the tonsil and biventral lobule are then ${fmtMm(f.medullaGapMm.back)} mm from the medulla, ${fmtMm(f.medullaGapMm.rest)} mm at rest. A view aid, not a step the sources describe: with the lift on too, the cerebellum can be held where no retractor would hold it. The posterior inferior cerebellar artery’s course on the cerebellum moves with it.`;
    },
  },
  subtemporal: {
    // (its numbers come with the craniotomy, on either model: skullbase_v3.py, temporal_lobe_shape)
    label: 'Lift the temporal lobe', key: 'l', note: (g) => {
      const k = g?.approach ? geomOf(g.approach)?.measured : undefined;
      return k?.liftedMaxMm ? `At 100 % the temporal lobe’s under surface is ${fmtMm(k.liftedMaxMm)} mm higher under the middle of the flap: less in front of and behind it (about 60 % of that ${fmtMm(k.liftSpanMm)} mm away), less higher up (about a third of it ${fmtMm(k.liftFallMm)} mm above the middle fossa floor), and none within 8 mm of the midline. The arteries and nerves at the tentorial edge stay where they are.` : null;
    },
  },
  telovelar: {
    label: 'Draw the tonsils apart, lift the vermis', key: 't', note: () => {
      const p = V3_FIT.pfossa;
      return p ? `At 100 % each tonsil is ${fmtMm(p.params.tvMm)} mm further out to its side (and a little up), the rest of the hemisphere following less the further it lies from the tonsil (none ${fmtMm(p.params.tvReachMm)} mm away); and the nodule and uvula are lifted ${fmtMm(p.params.tvVermisMm)} mm up and back off the roof of the fourth ventricle, the rest of the cerebellum following less with distance (none ${fmtMm(p.params.tvVermisReachMm)} mm away). The brainstem and fourth ventricle stay, and so do the arteries.` : null;
    },
  },
};

/** The help's rows for the surgical views, from MORPH_UI (the audit's P1-19: the help listed five of the keys, and only
 * on the default model): each key once, with what it does in each view that has it. */
export function surgicalKeyRows(): [string, string][] {
  const by = new Map<string, string[]>();
  // (a herniation view's shapes only on the model that has them: v3)
  const herniationKey = (k: string) => Object.values(MORPH_UI).some((m) => m.scope === 'herniation' && m.key.toUpperCase() === k);
  for (const m of Object.values(MORPH_UI)) {
    if (m.scope === 'herniation' && (!HERNIATION || HERNIATION_SHELVED)) continue;
    const k = m.key.toUpperCase();
    by.set(k, [...new Set([...(by.get(k) ?? []), m.label.charAt(0).toLowerCase() + m.label.slice(1)])]);
  }
  return [
    ...[...by].sort(([a], [b]) => a.localeCompare(b)).map(([k, labels]): [string, string] => [k, `${herniationKey(k) ? 'Herniation view' : 'Surgical view'}: ${labels.join('; ')} (on / off)`]),
    ['[  ]', HERNIATION && !HERNIATION_SHELVED ? 'Surgical or herniation view: its first shape by a tenth' : 'Surgical view: its first shape by a tenth'],
  ];
}
/** a list of sourced notes */
const notesOf = (name: string) => [...(TB_NOTES[name] ?? []), ...(SB_MODEL === 'v3' ? TB_NOTES_V3[name] ?? [] : [])];
const notesList = (name: string) => notesOf(name).length
  ? h('ul', { class: 'evidence' }, ...notesOf(name).map((c) => h('li', {}, c.text, ' ', refLinksFrom(TB_REF, c.refIds))))
  : null;
const nameOf = (id: string) => SB.get(id)?.name ?? LM.get(id)?.name ?? id;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
/** Nerves grouped by cranial nerve (I-XII); within one, the nerve itself first, then its branches by name. */
function byCranialNerve(ids: string[]): [number, string[]][] {
  const groups = new Map<number, string[]>();
  for (const id of ids) {
    const cn = SB.get(id)?.cranialNerve ?? 13;
    groups.set(cn, [...(groups.get(cn) ?? []), id]);
  }
  const trunkFirst = (cn: number) => (a: string, b: string) => {
    const t = (id: string) => (/\([IVX]+\)$/.test(nameOf(id)) && cn <= 12 ? 0 : 1);
    return t(a) - t(b) || nameOf(a).localeCompare(nameOf(b));
  };
  return [...groups].sort(([a], [b]) => a - b).map(([cn, m]) => [cn, m.sort(trunkFirst(cn))]);
}
/** A cranial nerve's name as the model gives it ('Trigeminal nerve' from 'Trigeminal nerve (V)'). */
function cnName(cn: number, members: string[]): string {
  const trunk = members.find((id) => nameOf(id).endsWith(`(${ROMAN[cn - 1]})`));
  if (trunk) return nameOf(trunk).replace(/\s*\([IVX]+\)$/, '');
  return members.length === 1 ? nameOf(members[0]) : `Cranial nerve ${ROMAN[cn - 1] ?? ''}`;
}

/** A nerve (I-XII) or an artery system with its members; trunk: one member is the nerve or artery itself. */
interface Subgroup { num: string; title: string; members: string[]; trunk: boolean }
function subgroups(kind: 'nerve' | 'artery', ids: string[]): Subgroup[] {
  if (kind === 'nerve') {
    return byCranialNerve(ids).map(([cn, m]) => ({
      num: cn <= 12 ? ROMAN[cn - 1] : '', title: cnName(cn, m), members: m,
      trunk: m.some((id) => nameOf(id).endsWith(`(${ROMAN[cn - 1]})`)),
    }));
  }
  // arteries by system, in the order the manifest gives; the system's own artery first
  const order = SB_MANIFEST.arterySystems;
  const by = new Map<string, string[]>();
  for (const id of ids) {
    const k = SB.get(id)?.system ?? '';
    by.set(k, [...(by.get(k) ?? []), id]);
  }
  // the system's own artery: its name, or its name with a segment ('Middle cerebral artery (M1 segment)')
  const own = (id: string, k: string) => nameOf(id) === k || nameOf(id).startsWith(`${k} (`);
  return [...by].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b)).map(([k, m]) => ({
    num: '', title: k, trunk: m.some((id) => own(id, k)),
    members: m.sort((a, b) => Number(!own(a, k)) - Number(!own(b, k)) || nameOf(a).localeCompare(nameOf(b))),
  }));
}
const subLabel = (g: Subgroup) => {
  const n = g.members.length - 1;
  const extra = !n ? '' : g.trunk ? ` (+${n} branch${n > 1 ? 'es' : ''})` : ` (${g.members.length})`;
  return `${g.num ? g.num + ' ' : ''}${g.title}${extra}`;
};
const tokenOf = (id: string) => SB.get(id)?.colour.token ?? 'ctx';

/** The 3D page of the skull-base section: groups, structure and landmark cards, layers and the cut-away. */
/** A vessel or nerve of the Z-Anatomy model whose tube runs inside the model's bone meshes: how much, how deep, where
 * (pipeline/skullbase_v1_inbone.py), and why (the model's bones have few canals and grooves). */
export function inBoneNote(b: { share: number; deepestMm: number; bones: string[] }): string {
  const pct = Math.round(100 * b.share);
  const bones = b.bones.map((n) => `the ${n.toLowerCase()}`);
  const where = bones.length > 1 ? `${bones.slice(0, -1).join(', ')} and ${bones[bones.length - 1]}` : bones[0] ?? 'a bone';
  const much = pct >= 1 ? `${pct}% of this tube’s surface lies more than 0.5 mm inside` : 'A short stretch of this tube lies inside';
  return `${much} ${where} as Z-Anatomy draws ${bones.length > 1 ? 'them' : 'it'} (up to ${b.deepestMm.toFixed(1)} mm deep). `
    + 'Z-Anatomy draws its vessels and nerves and its bones separately, and its bones have few of the canals and grooves they run in: what is shown is the curve as drawn, not a course through a canal.';
}

/** A fitted nerve of Skull base v2 where it crosses the skull base, measured on the CT (pipeline/skullbase_ct_openings.py):
 * how much of it runs through the bone shown or a sinus's air, and how far the default model's nerve, routed through the
 * CT's openings, lies from it there. */
export function atOpeningNote(o: NonNullable<ManifestStructure['atOpening']>): string {
  const sides = [['R', 'right'], ['L', 'left']] as const;
  const side = (s: 'R' | 'L', word: string) => {
    const r = o[s];
    const parts = [
      r.boneMm >= 0.5 ? `${fmtMm(r.boneMm)} mm through the bone shown (${r.solidMm >= 0.5 ? `${fmtMm(r.solidMm)} mm of it` : 'none of it'} at 400 HU or more)` : '',
      r.airMm >= 0.5 ? `${fmtMm(r.airMm)} mm through the air of a sinus` : '',
    ].filter(Boolean);
    return `on the ${word}, ${parts.length ? parts.join(' and ') : 'clear of both'}`;
  };
  const apart = sides.filter(([s]) => o[s].boneMm + o[s].airMm >= 0.5 && o[s].apartMm !== null)
    .map(([s, word]) => `${fmtMm(o[s].apartMm!)} mm on the ${word}`).join(' and ');
  const thin = sides.some(([s]) => o[s].boneMm - o[s].solidMm >= 0.5);
  return `Over the first ${o.stretchMm} mm of its fitted course, from inside the skull to just past its base: ${sides.map(([s, w]) => side(s, w)).join('; ')}. `
    + (thin ? 'Bone shown below 400 HU is what this model’s rules add: thin bone next to solid bone (down to 170 HU, which takes in some of the contrast in the veins beside it) and the walls of the sinuses. ' : '')
    + 'Z-Anatomy’s curve, fitted onto this skull, does not follow the CT’s own canals. The default model routes this nerve through them on the same CT'
    + (apart ? `; where this course is in bone or air, that route lies a median ${apart} from it.` : '.');
}

/** How a surgical view's craniotomy is drawn and how much bone it removes, as the pipeline measured it on the model (its
 * "How the craniotomy is drawn" fold; the skull base dissection's steps show the same text) */
export function craniotomyHow(geom: NonNullable<ReturnType<typeof geomOf>>): string {
  return `${geom.how} Bone removed: ${geom.removedMl} ml (right side), drawn see-through.`;
}

export class SkullbaseAtlasPage {
  readonly el: HTMLElement;
  viewer!: Viewer<SkullState, SkullPlan>;
  private s!: SkullState;
  private stage: HTMLElement;
  private panel: HTMLElement;
  private tabs: Record<string, HTMLElement> = {};
  private tabBtns: Record<string, HTMLButtonElement> = {};
  private tip = h('div', { class: 'tip', role: 'tooltip', hidden: true });
  private readout = h('div', { class: 'readout', 'aria-live': 'off' });
  private legend = h('ul', { class: 'legend3d' });
  private labels = h('div', { class: 'labels', 'aria-hidden': 'true' });
  private leaders = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private legendHover: string | null = null;
  /** The legend's groups shown row by row (nerves, arteries); the others are folded (not part of the link). */
  private legendUnfolded = new Set<string>();
  private gizmo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private status = stageStatus(() => { void this.viewer.retryFailed(); });
  private sheetState: 'peek' | 'full' = 'peek';
  /** the toolbar's Measure tool (ui/measure.ts): its finished measurement is part of the view's state */
  private measure = new MeasureTool(() => this.viewer, { prompt: 'Click or tap two points on any bone, vessel or nerve.', distance: (mm) => `Distance ${mm} mm (in this model)` },
    (m) => this.update((s) => { if (m) s.measured = m; else delete s.measured; }));
  private lastKey = '';
  /** the view and whether its needle is hidden, as last drawn */
  private needleKey = '';
  /** the endoscopic endonasal view's scope and drilling (Skull base v3) */
  private endonasal!: EndonasalPanel;

  constructor(private update: Update) {
    this.stage = h('section', { class: 'stage', 'aria-label': '3D viewer' });
    this.panel = h('aside', { class: 'panel', id: 'panel', tabindex: -1, 'aria-label': 'Anatomy and tools', 'data-sheet': 'peek' });
    this.el = h('div', { class: 'atlas' }, this.stage, this.panel);
    this.buildStage();
    this.buildPanel();
  }

  // ---------------------------------------------------------------- stage
  private buildStage(): void {
    const host = h('div', { class: 'viewer-host' });
    const toolbar = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'View' });
    const presetGroup = h('div', { class: 'tgroup', role: 'group', 'aria-label': 'Camera presets' });
    for (const [p, label, key, short] of PRESETS) {
      presetGroup.append(h('button', {
        type: 'button', class: 'tbtn', 'data-preset': p, title: `${label} (${key})`, 'aria-label': label,
        onclick: () => this.update((s) => { s.cam = { preset: p }; }, { camera: true }),
      }, h('span', { class: 'long' }, label), h('span', { class: 'short', 'aria-hidden': 'true' }, short)));
    }
    const hemiGroup = h('div', { class: 'tgroup seg', role: 'group', 'aria-label': 'Side' });
    for (const [v, label, short] of [['L', 'Left', 'L'], ['both', 'Both', 'L+R'], ['R', 'Right', 'R']] as [Hemi, string, string][]) {
      hemiGroup.append(h('button', {
        type: 'button', class: 'tbtn', 'data-hemi': v, 'aria-pressed': 'false', title: `${label} side (H cycles)`, 'aria-label': `${label} side`,
        onclick: () => this.update((s) => { s.hemi = v; }),
      }, h('span', { class: 'long' }, label), h('span', { class: 'short', 'aria-hidden': 'true' }, short)));
    }
    const share = h('button', { type: 'button', class: 'tbtn', title: 'Copy a link to this exact view', onclick: () => { void this.copyLink(share); } }, 'Copy link');
    const labelGroup = h('div', { class: 'tgroup seg', role: 'group', 'aria-label': 'Name labels' },
      h('span', { class: 'tlabel' }, 'Labels'),
      ...([['all', 'All', 'Label landmarks and, in regions, vessels and nerves'], ['hover', 'Hover', 'Label only what you point at, select or hover in the legend'], ['off', 'Off', 'No name labels']] as const)
        .map(([v, label, title]) => h('button', { type: 'button', class: 'tbtn', 'data-labels': v, 'aria-pressed': 'false', title: `${title} (N cycles)`, onclick: () => this.update((s) => { s.labels = v; }) }, label)));
    toolbar.append(presetGroup, hemiGroup, labelGroup, h('div', { class: 'tgroup' }, this.measure.btn, share,
      figureControl(() => ({ viewer: this.viewer, stage: this.stage, labels: this.labels, leaders: this.leaders, gizmo: this.gizmo, legend: this.legend }))), viewButtons(() => this.resetView()));
    this.gizmo.setAttribute('viewBox', '-40 -40 80 80');
    this.gizmo.setAttribute('class', 'gizmo');
    this.gizmo.setAttribute('aria-hidden', 'true');
    const bottom = h('div', { class: 'stage-bottom' },
      legendBox(this.legend, this.stage, () => this.viewer),
      h('div', { class: 'readout-box' }, this.measure.out, this.readout));
    this.leaders.setAttribute('class', 'leaders');
    this.leaders.setAttribute('aria-hidden', 'true');
    this.stage.append(host, toolbar, this.leaders, this.labels, this.gizmo, bottom, this.tip, this.status.el);
    scrollHint(toolbar);
    rovingToolbar(toolbar);
    this.readout.textContent = `${pointAt()} a structure for its position`;

    this.viewer = new Viewer<SkullState, SkullPlan>(host, {
      hover: (info, x, y) => this.showTip(info, x, y),
      pick: (info) => { if (info.id && (info.kind === 'structure' || info.kind === 'marker')) this.update((s) => { s.sel = info.id; }); },
      readout: (ras) => this.showReadout(ras),
      measure: (pts) => this.measure.picked(pts),
      cameraChanged: (pos, tgt) => this.update((s) => {
        s.cam = { preset: s.cam.preset, pos: [pos.x, pos.y, pos.z], tgt: [tgt.x, tgt.y, tgt.z] };
      }, { camera: false }),
      leadMoved: () => undefined,
      status: (t) => this.status.set(t),
      loadFailed: (names) => this.status.failed(names),
      lead: () => undefined,
      moving: (on) => this.stage.classList.toggle('moving', on),
      endoscope: () => this.endonasal?.scopeMoved(),
    }, skullScene);
    // (the scope and the pieces go into the view's state as the camera does: the address follows, the page is not drawn again)
    this.endonasal = new EndonasalPanel(this.viewer, (e) => this.update((s) => { s.endo = e; }, { camera: false }));
    const origRender = this.viewer.renderer.render.bind(this.viewer.renderer);
    this.viewer.renderer.render = (sc, cam) => { origRender(sc, cam); this.placeLabels(); };
    watchOverlays(this.stage, () => this.viewer.invalidate());
  }

  // ---------------------------------------------------------------- panel
  private buildPanel(): void {
    const handle = h('button', {
      type: 'button', class: 'sheet-handle', 'aria-label': 'Expand or collapse panel', 'aria-expanded': 'false',
      onclick: () => this.setSheet(this.sheetState === 'peek' ? 'full' : 'peek'),
    }, h('span', { class: 'grip' }));
    bindSheetDrag(handle, (st) => this.setSheet(st));
    const tablist = h('div', { class: 'ptabs', role: 'tablist', 'aria-label': 'Panel' });
    const names: [string, string][] = [['overview', 'Anatomy'], ['layers', 'Layers and cut']];
    for (const [id, label] of names) {
      const b = h('button', {
        type: 'button', role: 'tab', class: 'ptab', id: `ptab-${id}`, 'aria-controls': `pane-${id}`,
        'aria-selected': id === 'overview' ? 'true' : 'false', tabindex: id === 'overview' ? 0 : -1,
        onclick: () => this.selectTab(id),
        onkeydown: (e: Event) => {
          const k = (e as KeyboardEvent).key;
          if (k !== 'ArrowRight' && k !== 'ArrowLeft') return;
          e.preventDefault();
          const n = names[(names.findIndex(([x]) => x === id) + 1) % names.length][0];
          this.selectTab(n); this.tabBtns[n].focus();
        },
      }, label) as HTMLButtonElement;
      this.tabBtns[id] = b;
      tablist.append(b);
      this.tabs[id] = h('div', { class: 'pane', role: 'tabpanel', id: `pane-${id}`, 'aria-labelledby': `ptab-${id}`, hidden: id !== 'overview' });
    }
    this.panel.append(handle, tablist, ...Object.values(this.tabs));
    citationPanel(this.panel);
    structureBar(this.viewer, this.stage, (fn) => this.update(fn));
    scrollHint(tablist);
  }

  private selectTab(id: string, expand = true): void {
    for (const [k, b] of Object.entries(this.tabBtns)) {
      b.setAttribute('aria-selected', String(k === id));
      b.tabIndex = k === id ? 0 : -1;
      this.tabs[k].hidden = k !== id;
    }
    if (expand && this.sheetState === 'peek' && window.matchMedia('(max-width: 899px)').matches) this.setSheet('full');
  }

  private setSheet(st: 'peek' | 'full'): void {
    this.sheetState = st;
    this.panel.dataset.sheet = st;
    this.panel.querySelector('.sheet-handle')?.setAttribute('aria-expanded', String(st === 'full'));
  }

  // ---------------------------------------------------------------- render
  render(s: SkullState, opts: { camera: boolean }): void {
    const prev = this.s;
    this.s = s;
    this.measure.sync(s.measured);
    // the percutaneous route's needle, drawn by rule over the view (hid=tn_needle hides it), on its own side only
    const ng = SB_GROUP.get(s.grp)?.needle;
    const showNeedle = !!ng && !s.hidden.includes(NEEDLE_ID) && (s.hemi === 'both' || s.hemi === ng.side);
    const nk = `${s.grp}|${showNeedle}`;
    if (nk !== this.needleKey) {
      this.needleKey = nk;
      this.viewer.setOverlay(ng && showNeedle ? needleObjects(ng) : []);
    }
    this.viewer.apply(s, { animateCamera: opts.camera }).then(() => this.renderLegend()).catch((e: unknown) => viewFailed(this.status, e));
    this.endonasal.render(s);
    this.stage.querySelectorAll<HTMLButtonElement>('[data-hemi]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hemi === s.hemi)));
    this.stage.querySelectorAll<HTMLButtonElement>('.toolbar [data-labels]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.labels === s.labels)));
    this.stage.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) => b.toggleAttribute('data-active', b.dataset.preset === s.cam.preset));
    const key = `${s.grp}|${s.also.join(',')}|${s.sel}|${s.hidden.join(',')}|${s.from}|${s.tour}|${s.ts}`;
    // a tour's new step: the panel back at its top, where the tour's card is (not at the step's selected card)
    const tourStep = !!s.tour && (!prev || prev.tour !== s.tour || prev.ts !== s.ts);
    if (tourStep) {
      this.tourTop = true;
      // (said to a screen reader: the focus stays on the button pressed, which says only "Next")
      const tour = TOUR.get(s.tour!)!;
      announce(`Step ${s.ts} of ${tour.steps.length}: ${tour.steps[s.ts - 1].title}`);
    }
    if (key !== this.lastKey || !prev) { this.lastKey = key; this.renderOverview(); }
    // the surgical view's sliders follow the state (keys move them too)
    for (const slider of this.tabs.overview.querySelectorAll<HTMLInputElement>('input[data-morph]')) {
      const v = Math.round((s.morphs[slider.dataset.morph!] ?? 0) * 100);
      if (slider.type === 'checkbox') { slider.checked = v >= 50; continue; }
      if (Number(slider.value) === v) continue;
      slider.value = String(v);
      if (slider.dataset.illustration) slider.setAttribute('aria-valuetext', `${v} % of the illustrated shape`);
      const out = slider.parentElement?.querySelector('output');
      if (out) out.textContent = `${v} %`;
    }
    // the view's section switch follows the state too (the herniation card's camera buttons turn the cut off and on)
    const sec = this.tabs.overview.querySelector<HTMLInputElement>('#sb-section');
    if (sec) sec.checked = s.section;
    this.renderLayers();
    if (prev && prev.sel !== s.sel && s.sel) this.selectTab('overview', false);
    // the card of what was just selected (or of a link's selection) is brought to the top of the panel
    if (s.sel && prev?.sel !== s.sel && !tourStep) revealCard(this.panel);
  }

  /** The overview is drawn at its top once (a tour's step), not where the reader had scrolled it. */
  private tourTop = false;

  private pickGroup(id: string): void {
    const from = SB_GROUP.get(this.s.grp), g = SB_GROUP.get(id)!;
    // from one tumour to another drawn in the same view, the camera and the sliders stay as the reader left them (the
    // tumours of a view are framed alike: groups.ts)
    const keep = !!(from?.tumour && g.tumour && from.approach === g.approach);
    this.update((st) => {
      st.grp = id; st.also = []; st.hemi = g.hemi; st.cutAbove = g.cutAbove; st.hidden = []; delete st.opacity; st.sel = null;
      if (!keep) { st.cam = { preset: null }; st.morphs = { ...(g.morphDefault ?? {}) }; st.section = true; }
    }, keep ? {} : { camera: true });
  }

  /** Systems combine: with a system shown, a tap adds another or removes one (the last one stays); from any other view
   * a system opens on its own. The view keeps its camera; the cut-away becomes the least restrictive of the systems'. */
  private toggleSystem(id: string): void {
    if (SB_GROUP.get(this.s.grp)?.kind !== 'system') { this.pickGroup(id); return; }
    this.update((st) => {
      const shown = [st.grp, ...st.also];
      if (shown.includes(id)) {
        if (shown.length === 1) return;
        const rest = shown.filter((x) => x !== id);
        st.grp = rest[0]; st.also = rest.slice(1);
      } else {
        st.also = [...st.also, id];
        const cut = combinedCut([st.grp, ...st.also]);
        st.cutAbove = cut === null || st.cutAbove === null ? null : Math.max(st.cutAbove, cut);
      }
    });   // (not { camera: false }: that marks an update from the camera, which is not re-rendered)
  }

  private renderOverview(): void {
    const s = this.s;
    const pane = this.tabs.overview;
    // the lists re-render on every toggle: keep the reader's place
    const keep = this.tourTop ? [0, 0] : [pane.scrollTop, this.panel.scrollTop];
    this.tourTop = false;
    requestAnimationFrame(() => { pane.scrollTop = keep[0]; this.panel.scrollTop = keep[1]; });
    // the pane is drawn again, and the button that had the focus goes with it: where the keyboard was is noted, and the
    // focus put back below (the review of 2026-11-30, R1-6 and R1-7: it fell to the top of the page after "Measure
    // positions from here", and after leaving or finishing a tour)
    const had = document.activeElement instanceof HTMLElement && pane.contains(document.activeElement) ? document.activeElement : null;
    const hadFocus = had?.classList.contains('from-here') ? 'from' : had?.closest('.tour-card') ? 'tour' : null;
    clear(pane);
    // the two models: the same view in the other one (its page, this link)
    // v1 and v2 share their views; the temporal-bone model has its own (a view one does not have opens the default)
    const other = (dir: string) => `../${dir}/${encodeSkull({ ...s, sel: null })}`;
    // (at the foot of the panel, after the view and its card: on a phone the sheet opened on the chooser and its note,
    // with no anatomy in sight: the audit's UI-22; the model shown is no link, the others are: P1-27)
    const modelBlock = [h('p', { class: 'chips-label' }, 'Model'),
      h('div', { class: 'chips model-chips', role: 'group', 'aria-label': 'Model' },
        ...MODELS.map(([m, dir, label]) => m === SB_MODEL
          ? h('span', { class: 'chip', 'aria-pressed': 'true', 'aria-current': 'page', 'data-v': m }, label)
          : h('a', { class: 'chip', href: other(dir), 'aria-pressed': 'false', 'data-v': m }, label))),
      h('p', { class: 'aside model-note' }, SB_MODEL === 'v3'
        ? 'The CT of v2 with its anatomy made to fit it: cranial nerves routed through its own foramina, sinuses traced in it, and a real ear’s structures (OpenEar specimen ALPHA) registered into each temporal bone.'
        : SB_MODEL === 'ct'
        ? 'Bone and the labelled vessels from one head CT angiogram; the cranial nerves, the other vessels and the landmark names fitted onto it from the Z-Anatomy model (approximate).'
        : 'The Z-Anatomy model (BodyParts3D). The detailed model shows a real CT’s bone and vessels.')];
    const g = viewGroup(s.grp, s.also);
    const shownSystems = SB_GROUP.get(s.grp)?.kind === 'system' ? [s.grp, ...s.also] : [];
    // the parts the jump row at the top leads to (the audit's UI-22), noted as they are made
    const jumps: Record<string, HTMLElement | null> = { views: null, opening: null, endoscope: null, shown: null, selected: null, about: null };
    const firstChild = pane.childElementCount;
    for (const [kind, label] of GROUP_ROWS) {
      if (kind === 'tumour') {     // one chip per kind of tumour; its grades (or sites) in a row of their own
        const fams = TUMOURS.filter((t) => SB_GROUPS.some((x) => x.tumour?.family === t.family));
        if (!fams.length) continue;
        const cur = SB_GROUP.get(s.grp)?.tumour?.family ?? null;
        pane.append(h('p', { class: 'chips-label' }, label),
          chips(fams.map((t): [TumourFamily, string] => [t.family, t.short]), cur, (f) => {
            const first = SB_GROUPS.find((x) => x.tumour?.family === f);
            if (first) this.pickGroup(first.id);
          }, { label, cls: 'grp-chips' }));
        const g0 = SB_GROUP.get(s.grp);
        if (g0?.tumour) {
          const fam = TUMOUR_FAMILY.get(g0.tumour.family)!;
          const grades = fam.grades.filter((x) => SB_GROUP.has(tumourGroupId(fam.family, x.id)));
          pane.append(h('p', { class: 'chips-label' }, fam.scale),
            chips(grades.map((x): [string, string] => [tumourGroupId(fam.family, x.id), x.label]), s.grp, (v) => this.pickGroup(v), { label: fam.scale, cls: 'grp-chips grade-chips' }));
          if (g0.section) {
            const id = 'sb-section';
            pane.append(h('label', { class: 'check', for: id },
              h('input', { type: 'checkbox', id, checked: s.section, onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked; this.update((st) => { st.section = on; }); } }),
              ' Cut at the coronal section (the Knosp lines’ plane)'));
          }
        }
        continue;
      }
      const items = SB_GROUPS.filter((x) => x.kind === kind).map((x): [string, string] => [x.id, x.name]);
      if (!items.length) continue;
      pane.append(kind === 'system'
        ? h('p', { class: 'chips-label' }, label, h('span', { class: 'chips-hint' }, touch() ? ' · tap to combine' : ' · click to combine'))
        : h('p', { class: 'chips-label' }, label),
      kind === 'system'
        ? chips(items, shownSystems, (v) => this.toggleSystem(v), { label, cls: 'grp-chips' })
        : chips(items, s.grp, (v) => this.pickGroup(v), { label, cls: 'grp-chips' }));
    }
    jumps.views = pane.children[firstChild] as HTMLElement ?? null;
    if ((g.kind === 'approach' && !g.endonasal && g.morphs?.length) || ((g.kind === 'tumour' || g.kind === 'herniation') && g.morphs?.length)) pane.append(jumps.opening = this.openingSliders(g));
    // a herniation view's cut (the left half removed, so that the right tonsil shows against McRae's line)
    if (g.kind === 'herniation' && g.section) {
      const id = 'sb-section';
      pane.append(h('label', { class: 'check', for: id },
        h('input', { type: 'checkbox', id, checked: s.section, onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked; this.update((st) => { st.section = on; }); } }),
        ' Cut away the left half (a sagittal section just left of the midline)'));
    }
    // (the audit's UI-13: the endoscope's place and the pieces taken away are in the view's state, SkullState.endo; the
    // bone drilled away is voxels, which no link can hold)
    if (g.endonasal) pane.append(jumps.endoscope = this.endonasal.el, h('p', { class: 'aside' }, 'A copied link keeps where the endoscope is and the pieces taken away, not the bone drilled away with the burr.'));
    const boneIds = g.structures.filter((id) => SB.get(id)?.type === 'bone');
    const hidden = new Set(s.hidden);
    const btn = (id: string, extra = '') => h('button', {
      type: 'button', class: 'chip sb-item', 'aria-pressed': String(s.sel === id), 'data-id': id,
      onclick: () => this.update((st) => { st.sel = st.sel === id ? null : id; }),
    }, h('span', { class: 'swatch', style: `--c: var(--c-${LM.has(id) ? 'ctx' : tokenOf(id)})` }), nameOf(id), extra);
    const show = (ids: string[], on: boolean) => this.update((st) => { st.hidden = on ? st.hidden.filter((x) => !ids.includes(x)) : [...new Set([...st.hidden, ...ids])]; });
    const eye = (ids: string[], label: string) => {
      const off = ids.every((x) => hidden.has(x));
      return h('button', {
        type: 'button', class: 'eye', 'aria-pressed': String(!off), title: off ? 'Show' : 'Hide', 'aria-label': `${off ? 'Show' : 'Hide'} ${label}`,
        onclick: () => show(ids, off),
      }, eyeIcon(!off));
    };
    const region = g.kind === 'region' ? REGIONS.find((r) => `near_${r.landmark.toLowerCase().replace(/[^a-z0-9]+/g, '_')}` === g.id) : undefined;
    const dist = (id: string) => region?.structures.find((x) => x.id === id)?.distanceMm;
    // (a tumour view's moved copy: its eye shows and hides its part's half drawn beside it too, as the legend's does)
    const entry = (id: string) => h('span', { class: `sb-entry${hidden.has(id) ? ' off' : ''}` }, eye(withParts([id], g), nameOf(id)),
      btn(id, dist(id) !== undefined ? ` · ${fmtMm(dist(id)!)} mm` : ''));
    const listHead = (label: string, ids: string[]) => h('div', { class: 'list-head' }, h('p', { class: 'chips-label' }, `${label} (${ids.length})`),
      h('span', { class: 'list-actions' },
        h('button', { type: 'button', class: 'linklike', onclick: () => show(withParts(ids, g), true) }, 'Show all'),
        h('button', { type: 'button', class: 'linklike', onclick: () => show(withParts(ids, g), false) }, 'Hide all')));
    // vessels, nerves and soft tissue: one list per kind; cranial nerves (I-XII) and artery systems each under
    // their own heading
    const beforeLists = pane.childElementCount;
    // what the view is about, listed first (the trigeminal neuralgia views: the nerve, the arteries beside it): also in
    // the lists by kind below
    if (g.key?.length) pane.append(h('p', { class: 'chips-label' }, 'In focus'), h('div', { class: 'chips wrap sb-list sb-focus' }, ...g.key.map(entry)));
    for (const k of ['cistern', 'tumour', 'guide', 'brain', 'removed', 'nerve', 'labyrinth', 'ossicle', 'membrane', 'artery', 'vein', 'triangle', 'soft'] as const) {
      const ids = g.structures.filter((id) => { const st = SB.get(id); return st && st.type !== 'bone' && kindOf(st) === k; });
      if (!ids.length) continue;
      pane.append(listHead(KIND_PLURAL[KIND_LABEL[k]] ?? KIND_LABEL[k], ids));
      if (k !== 'nerve' && k !== 'artery') { pane.append(h('div', { class: 'chips wrap sb-list' }, ...ids.map(entry))); continue; }
      const nums = k === 'nerve';
      for (const sg of subgroups(k, ids)) {
        if (sg.members.length === 1) { // no separate branches: one row
          pane.append(h('div', { class: `cn-head single${nums ? '' : ' no-num'}` }, nums ? h('span', { class: 'cn-num' }, sg.num) : null, entry(sg.members[0])));
          continue;
        }
        pane.append(h('div', { class: `cn-head${nums ? '' : ' no-num'}` }, nums ? h('span', { class: 'cn-num' }, sg.num) : null, eye(withParts(sg.members, g), sg.title),
          h('span', {}, sg.trunk ? `${sg.title} and branches` : sg.title)),
          h('div', { class: `chips wrap sb-list cn-list${nums ? '' : ' no-num'}` }, ...sg.members.map(entry)));
      }
    }
    if (boneIds.length && g.kind !== 'overview') pane.append(h('p', { class: 'chips-label' }, 'Bones'), h('div', { class: 'chips wrap sb-list' }, ...boneIds.map((id) => btn(id))));
    if (g.landmarks.length) pane.append(h('p', { class: 'chips-label' }, `Landmarks (${g.landmarks.length})`), h('div', { class: 'chips wrap sb-list' }, ...g.landmarks.map((id) => btn(id))));
    jumps.shown = pane.children[beforeLists] as HTMLElement ?? null;
    if (s.sel) pane.append(jumps.selected = this.card(s.sel));
    const groupCard = h('article', { class: 'card' },
      h('p', { class: 'eyebrow' }, GROUP_ROWS.find(([k]) => k === g.kind)![1]),
      h('h2', {}, g.name),
      h('p', {}, g.description),
      g.kind === 'overview' && SB_MODEL === 'v3' ? this.fitReport() : null,
      g.kind === 'approach' && g.approach ? this.approachBody(g.approach) : null,
      g.tumour ? this.tumourBody(g) : null,
      g.info ? this.infoBody(g.info) : null,
      g.kind === 'overview' && SB_MODEL !== 'v3' ? [
        SB_MODEL === 'ct'
          ? h('p', { class: 'aside' }, 'Not yet shown in this model (Z-Anatomy does not label these; the first model locates the foramina from what passes through them): ', NOT_YET_SHOWN.join(', '), '.')
          : h('p', { class: 'aside' }, 'Z-Anatomy does not label the superior orbital fissure, internal acoustic meatus, stylomastoid and jugular foramina, carotid canal, foramen lacerum or cribriform plate: they are located here from where the nerves and vessels that pass through them cross the bone (each card says how). Not yet shown: ', NOT_YET_SHOWN.join(', '), '.'),
        h('p', { class: 'aside' }, `One adult male model (BodyParts3D), simplified by Z-Anatomy. Its head is larger than the CT head of the other two models: its cranial cavity, as measured here, holds ${V1_FIT.brain.cavityMl.toLocaleString('en')} ml. Positions are millimetres from the model’s hypophysial fossa landmark; this is not MNI space and does not match the DBS and white-matter sections. Vessels and nerves are drawn with the calibre Z-Anatomy models, which is not measured.`),
      ] : null);
    if (s.sel) pane.append(jumps.about = h('details', { class: 'more' }, h('summary', {}, `About ${g.name}`), groupCard));
    else pane.append(jumps.about = groupCard);
    pane.append(...modelBlock);
    const row = jumpRow([['Views', jumps.views], [g.kind === 'herniation' ? 'Shape' : 'Opening', jumps.opening], ['Endoscope', jumps.endoscope], ['Shown in this view', jumps.shown],
      ['Selected', jumps.selected], ['About this view', jumps.about], ['Model', modelBlock[0]]]);
    if (row) pane.prepend(row);
    const tc = this.tourCard();
    if (tc) {
      pane.prepend(tc);
      // (after a step the panel is drawn again: the focus back on the button pressed; after "Take the tour", on Next)
      if (this.tourFocus) { const b = tc.querySelector<HTMLElement>(`[data-tour="${this.tourFocus}"]:not([disabled])`) ?? tc.querySelector<HTMLElement>('[data-tour="next"]'); b?.focus(); }
    } else if (hadFocus === 'tour') {
      // the tour was left from its card (Leave, Finish, Escape): to the button that starts it again; with a structure
      // selected the view's card, which holds it, is folded: to its heading then; without either, to the panel. Each is
      // tried in turn: what lies in a closed fold takes no focus, though it has a place in the layout (so its
      // `offsetParent` does not tell)
      const start = pane.querySelector<HTMLElement>('.tour-start');
      for (const to of [start, start?.closest('details')?.querySelector<HTMLElement>('summary'), this.panel]) {
        to?.focus();
        if (to && document.activeElement === to) break;
      }
    }
    this.tourFocus = null;
    // ("Measure positions from here" and its way back are one button, drawn again with the other wording)
    if (hadFocus === 'from') pane.querySelector<HTMLElement>('.from-here')?.focus();
  }

  /** Where the focus goes after a step: the tour's button just pressed (it is drawn again). */
  private tourFocus: string | null = null;

  /** Show a tour's step: the view its link holds, the tour kept in the link (the camera moves to the view's). The whole
   * view: what the step's link does not hold (a measurement, a structure's own opacity) does not stay from the view
   * before, as the labels, the layers, the side and the hidden structures never did. */
  private goStep(tour: Tour, n: number): void {
    const v = stepState(tour, n);
    if (!v) return;
    this.update((s) => { for (const k of Object.keys(s)) delete (s as unknown as Record<string, unknown>)[k]; Object.assign(s, v); }, { camera: true });
  }

  /** The tour being played: its title, the step and its sentence with sources, Previous and Next, and a way out. */
  private tourCard(): HTMLElement | null {
    const tour = this.s.tour ? TOUR.get(this.s.tour) : undefined;
    if (!tour) return null;
    const n = this.s.ts, m = tour.steps.length, step = tour.steps[n - 1];
    const leave = () => this.update((s) => { s.tour = null; s.ts = 1; });
    const go = (k: number, which: string) => { this.tourFocus = which; this.goStep(tour, k); };
    return h('section', { class: 'card tour-card', 'aria-label': `Tour: ${tour.title}` },
      h('p', { class: 'eyebrow' }, 'Tour'),
      h('h2', {}, tour.title),
      // (said to a screen reader by render(), through the page's live region: this paragraph is made anew at every step,
      // and a live region that arrives filled is not read out)
      h('p', { class: 'tour-step' }, h('strong', {}, `Step ${n} of ${m}: ${step.title}`)),
      h('p', {}, step.text, ' ', refLinksFrom(APPROACH_REF, step.refIds)),
      h('div', { class: 'tour-nav' },
        h('button', { type: 'button', class: 'btn', 'data-tour': 'prev', disabled: n <= 1, onclick: () => go(n - 1, 'prev') }, 'Previous'),
        n < m
          ? h('button', { type: 'button', class: 'btn', 'data-tour': 'next', onclick: () => go(n + 1, 'next') }, 'Next')
          : h('button', { type: 'button', class: 'btn', 'data-tour': 'next', onclick: () => leave() }, 'Finish'),
        h('button', { type: 'button', class: 'linklike', 'data-tour': 'leave', title: 'Leave the tour (Esc); the view stays', onclick: () => leave() }, 'Leave the tour')));
  }

  private card(id: string): HTMLElement {
    const close = h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => this.update((s) => { s.sel = null; }) }, '×');
    const lm = LM.get(id);
    const st = SB.get(id);
    const def = definitionFor(lm ? lm.name : st?.name ?? '');
    const defBlock = def
      ? [h('dt', {}, 'Definition'), h('dd', {}, h('p', {}, def.text), h('p', { class: 'aside' }, 'From Wikipedia (CC BY-SA 3.0), as shipped with Z-Anatomy; not checked against the literature. ',
        def.edited ? `Changed here: ${def.edited} ` : null,
        def.url ? h('a', { href: def.url, target: '_blank', rel: 'noopener' }, 'Source page') : null))]
      : [h('dt', {}, 'Definition'), h('dd', {}, 'Z-Anatomy ships no definition for this structure.')];
    const regions = REGIONS.filter((r) => lm ? r.landmarks.includes(lm.name) : r.structures.some((x) => x.id === id))
      .map((r) => `${r.landmark}${lm ? '' : ` (${fmtMm(r.structures.find((x) => x.id === id)!.distanceMm)} mm)`}`);
    if (lm) return this.landmarkCard(lm, close, defBlock, regions);
    if (!st) return h('p', {}, '');
    const k = kindOf(st);
    if (k === 'cistern') return this.cisternCard(st, close);
    if (k === 'tumour' || k === 'guide') {
      return h('article', { class: 'card sel', style: `--accent: var(--c-${st.colour.token})` }, close,
        h('p', { class: 'eyebrow' }, KIND_LABEL[k]),
        h('h2', {}, h('span', { class: 'swatch', style: `--c: var(--c-${st.colour.token})` }), st.name),
        h('p', { class: 'aside schematic-note' }, 'Drawn by rule, not a patient’s.'),
        h('dl', {}, ...tech('geometry', 'Geometry', h('dd', {}, `${st.source}. ${st.derivation} `, h('a', { href: '#/credits' }, 'Licence and attribution')))));
    }
    if (st.approach || k === 'brain' || k === 'hindbrain' || k === 'ventricle') {
      const ap = st.approach ? APPROACH.get(st.approach) : undefined;
      return h('article', { class: 'card sel', style: `--accent: var(--c-${st.colour.token})` }, close,
        h('p', { class: 'eyebrow' }, ap ? `${KIND_LABEL[k]} · ${ap.name}` : KIND_LABEL[k]),
        h('h2', {}, h('span', { class: 'swatch', style: `--c: var(--c-${st.colour.token})` }), st.name),
        k === 'brain' ? h('p', { class: 'aside schematic-note' }, SB_MODEL === 'zanatomy' ? 'Z-Anatomy’s own cortex (BodyParts3D, one adult), not a patient’s.' : 'A template brain fitted into this skull and its arteries, not this patient’s own: the gyri and sulci are the template’s.') : null,
        k === 'hindbrain' || k === 'ventricle' ? h('p', { class: 'aside schematic-note' }, SB_MODEL === 'zanatomy' ? 'Z-Anatomy’s own model (BodyParts3D, one adult), not a patient’s.' : 'One adult’s anatomical model (Z-Anatomy) fitted into this skull and around its arteries, not this patient’s own.') : null,
        st.herniationView ? h('p', { class: 'aside schematic-note' }, 'Drawn moved in this view, by rule, with the slider: an illustration, not a simulation.') : null,
        h('dl', {},
          k === 'removed' && st.approach ? [h('dt', {}, 'Volume'), h('dd', {}, `${APPROACH_GEOM[st.approach]?.removedMl} ml, measured on the model.`)] : null,
          k === 'brain' && st.name === 'Insula' ? [h('dt', {}, 'Notes'), h('dd', {}, this.claims(INSULA))] : null,
          (k === 'hindbrain' || k === 'ventricle') && definitionFor(st.name) ? [h('dt', {}, 'Definition'), h('dd', {}, h('p', {}, definitionFor(st.name)!.text),
            h('p', { class: 'aside' }, 'From Wikipedia (CC BY-SA 3.0), as shipped with Z-Anatomy; not checked against the literature.'))] : null,
          ...tech('geometry', 'Geometry', h('dd', {}, `${st.source}. ${st.derivation} `, h('a', { href: '#/credits' }, 'Licence and attribution')))));
    }
    return h('article', { class: 'card sel', style: `--accent: var(--c-${st.colour.token})` }, close,
      h('p', { class: 'eyebrow' }, KIND_LABEL[k]),
      h('h2', {}, h('span', { class: 'swatch', style: `--c: var(--c-${st.colour.token})` }), st.name),
      st.fitted ? h('p', { class: 'aside schematic-note' }, 'Approximate position: carried over from the Z-Anatomy model fitted onto this CT’s skull.') : '',
      st.schematic ? h('p', { class: 'aside schematic-note' }, 'Drawn by rule, not segmented: its course is illustrative.') : '',
      st.herniationView ? h('p', { class: 'aside schematic-note' }, 'Drawn moved in this view, by rule, with the slider: an illustration, not a simulation.') : '',
      h('dl', {}, ...(k === 'triangle' ? [] : defBlock),
        // a surgical triangle: what it holds or leads to, and for the anterior five what each route shows through it
        k === 'triangle' && triangleClaims(id).length ? [h('dt', {}, 'Contents'), h('dd', {}, this.claims(triangleClaims(id)))] : null,
        notesList(st.name) ? [h('dt', {}, 'Notes'), h('dd', {}, notesList(st.name))] : null,
        SB_MODEL === 'v3' ? this.measured(st.name) : null,
        regions.length ? tech('near-measured', 'Near (measured in the model)', h('dd', {}, regions.join('; '))) : null,
        st.inBone ? tech('in-bone-measured', 'In the model’s bone (measured)', h('dd', {}, inBoneNote(st.inBone))) : null,
        st.atOpening ? tech('at-skull-base-measured', 'At the skull base (measured on this CT)', h('dd', {}, atOpeningNote(st.atOpening), ' ',
          h('a', { href: `../skullbase/#/atlas?g=floor&sel=${st.atOpening.routedId}` }, 'See the routed nerve in the default model'))) : null,
        st.type === 'bone' ? [h('dt', {}, 'Labelled landmarks'), h('dd', {}, `${LANDMARKS.filter((l) => l.bone === st.name).length}; open the bone’s group to see them.`)] : null,
        ...tech('geometry', 'Geometry', h('dd', {}, `${st.source}. ${st.derivation} `, h('a', { href: '#/credits' }, 'Licence and attribution')))));
  }

  /** A cistern taken from this CT (v3): that it is the CT's fluid with its borders by rule, the rules with their sources,
   * what was measured running through it, what the sources list and the measurement does not find, its volume and how
   * much of it reads as fluid, the suprasellar top's shares, and what this CT does not show (cisterns-text.ts). */
  private cisternCard(st: ManifestStructure, close: HTMLElement): HTMLElement {
    const c = (CISTERN_IDS as readonly string[]).includes(String(st.cistern)) ? (st.cistern as CisternId) : null;
    const k = c && CISTERNS ? CISTERNS.checks[c] : null;
    const pct = (x: number) => `${Math.round(x * 100)} %`;
    // (the report's own figures, as it gives them: 0.279 ml, 15.48 mm)
    const num = (x: number) => String(x).replace('-', '−');
    const m = c ? measuredIn(c) : { runs: [], touches: [] };
    const found = new Set(m.runs.map((x) => x.name));
    const missing = c ? CS_EXPECTED[c].filter((n) => !found.has(n)) : [];
    const unlisted = c ? m.runs.map((x) => x.name).filter((n) => !CS_EXPECTED[c].includes(n)) : [];
    const side = (x: { L?: number; R?: number }) => [x.L ? `left ${fmtMm(x.L)}` : '', x.R ? `right ${fmtMm(x.R)}` : ''].filter(Boolean).join(', ');
    const t = k?.top;
    return h('article', { class: 'card sel', style: `--accent: var(--c-${st.colour.token})` }, close,
      h('p', { class: 'eyebrow' }, KIND_LABEL.cistern),
      h('h2', {}, h('span', { class: 'swatch', style: `--c: var(--c-${st.colour.token})` }), st.name),
      h('p', { class: 'aside schematic-note' }, CISTERN_NOTE),
      h('dl', {},
        c ? [h('dt', {}, 'Its borders (rules)'), h('dd', {}, this.claims(CS_BORDERS[c]))] : null,
        c === 'suprasellar' && t ? [h('dt', {}, 'Its top (measured on this model)'), h('dd', {},
          `Where the fluid ends on this CT (${pct(t.fluidEdge)} of its upper surface), capped level at the chiasm’s height on this CT, ${num(CISTERNS!.top.chiasmZ)} mm, for the rest (${pct(t.chiasmHeight)}).`)] : null,
        [h('dt', {}, 'What runs through it (measured on this model)'), h('dd', {},
          m.runs.length ? h('ul', { class: 'evidence' }, ...m.runs.map((x) => h('li', {}, `${x.name}: ${fmtMm(x.mm)} mm of its centre line (${side(x)})`))) : h('p', {}, 'Nothing measured.'),
          m.touches.length ? h('p', { class: 'aside' }, `At its edge (under ${fmtMm(CISTERNS?.params.runsMinMm ?? 2)} mm): ${m.touches.map((x) => `${x.name} ${fmtMm(x.mm)} mm`).join('; ')}.`) : null,
          missing.length ? h('p', { class: 'aside' }, `Listed by the sources but not measured running through it on this model: ${missing.join('; ')}.`) : null,
          unlisted.length ? h('p', { class: 'aside' }, `Measured in this model; not listed by the sources: ${unlisted.join('; ')}.`) : null,
          h('p', { class: 'aside' }, `A structure counts where at least half of a ring round its centre line, ${fmtMm(CISTERNS?.params.ringMm ?? 1)} mm outside it, lies in the cistern; the model’s arteries, nerves and the pituitary stalk are measured, not its veins.`))],
        c ? [h('dt', {}, 'What the sources say'), h('dd', {}, this.claims(CS_SOURCES[c]))] : null,
        k ? [h('dt', {}, 'Volume'), h('dd', {}, `${num(k.volumeMl)} ml as drawn; ${pct(k.fluidShare)} of it reads under ${num(CISTERNS!.params.fluidHU)} HU on this CT (blurred by ${num(CISTERNS!.params.blurMm)} mm).`)] : null,
        [h('dt', {}, 'Not drawn'), h('dd', {}, CISTERNS_NOT_SHOWN)],
        ...tech('geometry', 'Geometry', h('dd', {}, `${st.source}. ${st.derivation} `, h('a', { href: '#/credits' }, 'Licence and attribution')))));
  }

  private claims(cl: ApproachClaim[]): HTMLElement {
    return h('ul', { class: 'evidence' }, ...cl.map((c) => h('li', {}, c.text, ' ', refLinksFrom(APPROACH_REF, c.refIds))));
  }

  /** The surgical view's sliders: one per shape of the brain it offers (named morph targets of the brain and of the
   * arteries that move with it). */
  private openingSliders(g: SbGroup): HTMLElement {
    const slider = (name: string) => {
      const ui = MORPH_UI[name];
      const id = `sb-m-${name}`;
      if (ui.toggle) {      // a switch: on or off
        const box = h('input', {
          type: 'checkbox', id, checked: (this.s.morphs[name] ?? 0) >= 0.5, 'aria-describedby': `${id}-note`, 'data-morph': name,
          onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked; this.update((st) => { st.morphs = { ...st.morphs, [name]: on ? 1 : 0 }; }); },
        });
        const note = ui.note(g);
        return [h('label', { for: id, class: 'chips-label open-toggle' }, box, ` ${ui.label} (${ui.key.toUpperCase()})`),
          note ? h('p', { class: 'aside', id: `${id}-note` }, note) : null];
      }
      const pct = Math.round((this.s.morphs[name] ?? 0) * 100);
      const out = h('output', { for: id, class: 'open-out' }, `${pct} %`);
      const ill = ui.scope === 'herniation';
      const input = h('input', {
        type: 'range', id, min: 0, max: 100, step: 1, value: pct, 'aria-describedby': `${id}-note`, 'data-morph': name,
        ...(ill ? { 'data-illustration': '1', 'aria-valuetext': `${pct} % of the illustrated shape` } : {}),
        oninput: (e: Event) => {
          const v = Number((e.target as HTMLInputElement).value);
          out.textContent = `${v} %`;
          if (ill) input.setAttribute('aria-valuetext', `${v} % of the illustrated shape`);
          this.update((st) => { st.morphs = { ...st.morphs, [name]: v / 100 }; });
        },
      });
      const note = ui.note(g);
      return [h('label', { for: id, class: 'chips-label' }, `${ui.label} (${ui.key.toUpperCase()})`), h('div', { class: 'open-row' }, input, out),
        note ? h('p', { class: 'aside', id: `${id}-note` }, note) : null];
    };
    return h('div', { class: 'open-slider' }, ...(g.morphs ?? []).flatMap(slider),
      g.kind === 'herniation'
        ? h('p', { class: 'aside' }, 'An illustration, not a simulation: the shape is drawn by rule to show where the tissue goes and what it presses on; its amount is chosen, not computed from pressure or tissue mechanics.')
        : h('p', { class: 'aside' }, 'Illustrative shapes, not measured retractions. The arteries stay where they are, except on the brain being moved, which they follow.'));
  }

  /** A sourced view's card with no craniotomy (the endonasal, cavernous sinus and percutaneous views): what the sources
   * say, what is measured on this model, and what is not shown (the endonasal view's drawing and measures are in its
   * panel, with the scope). */
  private infoBody(which: 'endonasal' | 'cavernous' | 'percutaneous' | 'tonsillar'): (HTMLElement | null)[] {
    if (which === 'percutaneous') return this.percutaneousBody();
    if (which === 'tonsillar') return this.tonsillarBody();
    const info = which === 'endonasal' ? ENDONASAL_INFO : CAVERNOUS_INFO;
    const c = CAVERNOUS;
    return [
      h('dl', {},
        ...info.sections.map((x) => [h('dt', {}, x.title), h('dd', {}, this.claims(x.claims))]),
        which === 'cavernous' ? tech('measured', 'Measured on this model', h('dd', {}, h('ul', { class: 'plain' },
          h('li', {}, `The sinus as ${SB_MODEL === 'zanatomy' ? 'Z-Anatomy models it' : 'modelled'}: ${Math.round(c.R.sinus.mm3)} mm³ on the right, ${Math.round(c.L.sinus.mm3)} mm³ on the left (the carotid in it included).`),
          h('li', {}, `The cavernous carotid, from the foramen lacerum to its anterior bend: ${fmtMm(c.R.carotid.lengthMm)} mm on the right, ${fmtMm(c.L.carotid.lengthMm)} mm on the left (along its centre line).`)))) : null,
        ...tech('not-shown', 'Not shown', h('dd', {}, SB_MODEL === 'zanatomy' ? (which === 'cavernous' ? V1_CAVERNOUS_NOT_SHOWN : V1_ENDONASAL_NOT_SHOWN) : info.notShown))),
      h('p', { class: 'aside schematic-note' }, which === 'endonasal'
        ? (SB_MODEL === 'zanatomy'
          ? 'Illustrative: the Z-Anatomy model’s nasal cavity and sphenoid sinus, a scope and a burr drawn by rule from the published descriptions; not planned for a patient.'
          : 'Illustrative: one CT’s nasal cavity and sphenoid sinus, a scope and a burr drawn by rule from the published descriptions; not planned for a patient.')
        : SB_MODEL === 'zanatomy'
        ? 'Illustrative: Z-Anatomy’s sinus, carotid and nerves, with the walls and the triangles drawn by rule round them from the published descriptions; not measured on a dissection.'
        : 'Illustrative: the sinus, its walls, the nerves’ course through it and the triangles are drawn by rule round what one CT shows, from the published descriptions; not measured on a dissection.'),
    ];
  }

  /** What a trigeminal neuralgia card's section asks for, measured on this model (trigeminal.ts): no published figure
   * (those are in the claims). */
  private tnMeasured(m: ApproachSection['measured']): HTMLElement | null {
    const T = TRIGEMINAL;
    if (!T || (m !== 'tnRoot' && m !== 'tnNeedle' && m !== 'tnOvale')) return null;
    const items: string[] = [];
    if (m === 'tnRoot') {
      const r = T.mvd;
      if (!r) return null;
      items.push(`The root’s cisternal course, from where the drawn nerve meets the pons (the root entry zone, marked, at ${r.rootEntry.map(fmtMm).join(', ')} mm from the hypophysial fossa) to the porus trigeminus (taken as the nerve’s point nearest the superior petrosal sinus): ${fmtMm(r.cisternalMm)} mm along the nerve.`);
      for (const a of [...r.arteries].sort((x, y) => x.toRootMm - y.toRootMm)) items.push(`${a.name}: ${fmtMm(a.toRootMm)} mm from the root, ${a.where}.`);
      for (const n of r.nerves) items.push(`${n.name}: leaves the brainstem ${fmtMm(n.fromRootMm)} mm from the root entry zone, ${fmtMm(n.belowMm)} mm below it.`);
      items.push(`The camera sits inside the posterior fossa, ${fmtMm(r.cameraToRootMm)} mm from the root entry zone, looking along the petrous ridge at it; with the cerebellum drawn back it sees ${Math.round(r.rootVisiblePct)} % of the camera-facing surface of the root’s first 10 mm. This model’s craniotomy, cut for the retrosigmoid view, lies lower: its centre ${fmtMm(r.craniotomyBelowRootMm)} mm below the root entry zone.`);
    } else if (m === 'tnNeedle') {
      const n = T.needle;
      if (!n) return null;
      const along = (at: number) => (Math.abs(at) < 0.05 ? 'at the crossing' : Math.abs(at + n.tipBeyondCrossingMm) < 0.05 ? 'at the tip'
        : at < 0 ? `${fmtMm(-at)} mm above the crossing, along the line` : `${fmtMm(at)} mm below the crossing`);
      const imp = n.impression;
      items.push(`The line from its tip (${fmtMm(imp.liftMm)} mm above the middle of ${n.tipAt}) to where it crosses the foramen ovale: ${fmtMm(n.tipBeyondCrossingMm)} mm; from there to its outer end: ${fmtMm(n.outerBelowCrossingMm)} mm. It crosses the foramen ${n.crossingFromCentreMm < 0.05 ? 'through its centre' : `${fmtMm(n.crossingFromCentreMm)} mm from its centre`}.`);
      items.push(`The impression’s middle is placed on the bone under the trigeminal nerve, half-way along the ${fmtMm(imp.runMm)} mm over which the nerve crosses the petrous apex. The tip lies ${fmtMm(imp.tipFromPorusMm)} mm from the porus trigeminus and ${fmtMm(imp.tipFromCaveMm)} mm from the Meckel’s cave landmark.`);
      items.push(`Pointing inward and up, it lies ${fmtMm(n.angles.fromVerticalDeg)}° from the vertical, tilted ${fmtMm(n.angles.medialDeg)}° toward the midline seen from the front and ${fmtMm(n.angles.backwardDeg)}° backward seen from the side (in this model’s own axes, not the Frankfort plane).`);
      items.push(`Its direction against the axis: the line from the impression’s middle on the bone itself through the foramen’s centre is tilted ${fmtMm(imp.axis.angles.medialDeg)}° toward the midline and ${fmtMm(imp.axis.angles.backwardDeg)}° backward, and the drawn line, its tip lifted off the bone, lies ${fmtMm(imp.axis.toNeedleDeg)}° from it. (That line itself would cross ${fmtMm(imp.axis.boneCrossedMm)} mm of the bone as drawn.)`);
      items.push(`Bone crossed from the outer end to the tip: ${fmtMm(n.boneCrossedMm)} mm.`);
      if (n.nearest.length) items.push(`Within 6 mm of the line: ${[...n.nearest].sort((x, y) => x.atMm - y.atMm).map((x) => `${x.name} ${fmtMm(x.mm)} mm away (${along(x.atMm)})`).join('; ')}.`);
      items.push(`Seen from the side, the line passes ${fmtMm(n.lateralAim.lineAheadOfMeatusMm)} mm in front of the bony ear canal at the height of the articular eminence, which lies ${fmtMm(n.lateralAim.eminenceAheadOfMeatusMm)} mm in front of it.`);
      items.push(`Seen along the needle from below, ${fmtMm(n.openingSeenAlongMm2)} mm² of the opening is clear.`);
    } else {
      const o = T.ovale;
      items.push(`The foramen as drawn: ${fmtMm(o.lengthMm)} × ${fmtMm(o.widthMm)} mm, ${fmtMm(o.areaMm2)} mm² (${o.how}).`);
      if (o.ct) items.push(`As the CT itself shows it: ${fmtMm(o.ct.lengthMm)} × ${fmtMm(o.ct.widthMm)} mm, ${fmtMm(o.ct.areaMm2)} mm² (${o.ct.how}).`);
    }
    return h('div', { class: 'aside tn-measured', 'data-measured': m },
      h('p', {}, h('strong', {}, 'Measured on this model')), h('ul', { class: 'plain' }, ...items.map((t) => h('li', {}, t))));
  }

  /** The percutaneous route's card: the buttons that move the camera onto the needle and back, what the sources say with
   * what this model measures, how the needle is drawn and what is not shown. */
  private percutaneousBody(): (HTMLElement | null)[] {
    const n = TRIGEMINAL?.needle;
    const cam = (pose: { position: number[]; target: number[] } | null) => this.update((s) => {
      s.cam = pose ? { preset: null, pos: pose.position as [number, number, number], tgt: pose.target as [number, number, number] } : { preset: null };
    }, { camera: true });
    return [
      n ? h('p', { class: 'tn-buttons' },
        h('button', { type: 'button', class: 'btn', 'data-tn': 'along', onclick: () => cam(n.views.along) }, 'Look along the needle'), ' ',
        h('button', { type: 'button', class: 'btn', 'data-tn': 'overview', onclick: () => cam(null) }, 'Back to the overview')) : null,
      h('dl', {},
        ...PERC_SECTIONS.map((x) => [h('dt', {}, x.title), h('dd', {}, this.claims(x.claims), this.tnMeasured(x.measured))]),
        ...tech('how-drawn', 'How the needle is drawn', h('dd', {},
          `By rule (pipeline/skullbase_trigeminal.py): a straight line from its tip, ${fmtMm(n?.impression.liftMm ?? 0)} mm above the middle of the trigeminal impression, out through the centre of the right foramen ovale and on ${fmtMm(n?.outerBelowCrossingMm ?? 0)} mm below it. The impression’s middle is placed on this CT’s bone under the trigeminal nerve’s centre line, where the nerve crosses the petrous apex: between the apex’s front edge, where the bone falls away to the carotid canal, and its back edge, where it falls away to the posterior fossa, the point of the bone’s surface below the middle of that run. The tip is lifted off the bone so that the line clears it. ${n ? needleRoomText(n) : ''} Drawn over the bone where the bone hides it; the ring marks where it crosses the foramen.`)),
        ...tech('not-shown', 'Not shown', h('dd', {}, PERC_NOT_SHOWN))),
      h('p', { class: 'aside schematic-note' }, 'Illustrative: a needle drawn by rule on one CT’s skull from the published descriptions; not planned for a patient.'),
    ];
  }

  /** What the tonsillar herniation card's section asks for, measured on this model (herniation.ts): McRae's line, the
   * tonsils' lowest points against it, their gap to the medulla, the bone; no published figure (those are in the claims). */
  private hnMeasured(m: ApproachSection['measured']): HTMLElement | null {
    const t = HERNIATION?.tonsillar;
    if (!t || m !== 'hnTonsillar') return null;
    const tip = (x: { belowLineMm: number }) => (Math.abs(x.belowLineMm) < 0.05 ? 'on the line' : x.belowLineMm > 0 ? `${fmtMm(x.belowLineMm)} mm below it` : `${fmtMm(-x.belowLineMm)} mm above it`);
    const r = t.tonsilTips.rest, f = t.tonsilTips.full;
    const pcts = t.params.checkedAt.map((x) => `${Math.round(x * 100)} %`);
    const g = t.medullaGapBelowLineMm;
    const avg = (f.L.belowLineMm + f.R.belowLineMm) / 2;
    const items = [
      `McRae’s line, from the basion to the opisthion as drawn on this CT’s occipital bone: ${fmtMm(t.mcraeLengthMm)} mm.`,
      `The tonsils’ lowest points, measured square to the line: at rest the left ${tip(r.L)}, the right ${tip(r.R)}; at full (the slider at 100 %) the left ${tip(f.L)}, the right ${tip(f.R)}: ${fmtMm(avg)} mm on average. The depth the rule aims for is ${fmtMm(t.descentMm)} mm${(['L', 'R'] as const).filter((x) => t.blocked?.[x]).map((x) => { const b = t.blocked![x]; return `; the ${SIDE_NAME[x]} goes ${fmtMm(t.sideDepths![x].designMm)} mm, as deep as it can, its lowest point’s way down crossing the bone as drawn (${fmtMm(b.clearMm)} mm of ${fmtMm(b.uncutMm)} mm clear; at rest it lies ${fmtMm(b.boneGapAtRestMm)} mm from the bone)`; }).join('')}.`,
      `The tonsils’ nearest approach to the back of the medulla: ${mm2(t.medullaGapMm.rest)} mm at rest, ${mm2(t.medullaGapMm.full)} mm at full; at full the part of each below McRae’s line lies ${mm2(g.L)} mm (left) and ${mm2(g.R)} mm (right) from it; never inside it (the least gap at the slider values checked, ${mm2(t.medullaGapMm.minAnyT)} mm).`,
      t.boneVerticesAnyT === 0 && t.pathsCrossingAnything === 0 && t.boneMeshGapMinMm >= t.params.boneGapMm - 0.01
        ? `No point of the moved copies enters the bone as drawn at ${pcts.slice(0, -1).join(', ')} or ${pcts[pcts.length - 1]} that was not in it at rest: each stays at least ${mm2(t.boneMeshGapMinMm)} mm from the bone meshes drawn here; the posterior inferior cerebellar arteries stay outside the moved tonsils${t.picaOutsideTonsilsAnyT ? '' : ' (not everywhere)'}.`
        : `${t.boneVerticesAnyT} points of the moved copies enter the bone as drawn at some slider value.`,
    ];
    return h('div', { class: 'aside tn-measured', 'data-measured': m },
      h('p', {}, h('strong', {}, 'Measured on this model')), h('ul', { class: 'plain' }, ...items.map((x) => h('li', {}, x))));
  }

  /** The tonsillar herniation view's card: the buttons that turn the camera to the view from behind and below and back,
   * what the sources say with what this model measures, how the shape is drawn and what is not shown. */
  private tonsillarBody(): (HTMLElement | null)[] {
    const t = HERNIATION?.tonsillar;
    if (!t) return [];
    const p = t.params;
    // (from behind the cut is off, so that both tonsils show; from the side it is on again)
    const cam = (pose: { position: number[]; target: number[] } | null) => this.update((s) => {
      s.cam = pose ? { preset: null, pos: pose.position as [number, number, number], tgt: pose.target as [number, number, number] } : { preset: null };
      s.section = !pose;
    }, { camera: true });
    const moved = [...t.copies].sort((a, b) => b.maxMoveMm - a.maxMoveMm).map((c) => `${c.name.charAt(0).toLowerCase()}${c.name.slice(1)} ${fmtMm(c.maxMoveMm)} mm`).join(', ');
    // (the neighbours a copy already crosses at rest, by copy: 'the tonsil of cerebellum with the fourth ventricle and the pons')
    const lc = (n: string) => `${n.charAt(0).toLowerCase()}${n.slice(1)}`;
    const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
    const byCopy = new Map<string, string[]>();
    for (const k of Object.keys(p.wallsTouched).sort()) {
      const [a, b] = k.split(' x ').map((x) => SB.get(x.split(' ')[0])?.name ?? x.split(' ')[0]);
      const l = byCopy.get(a) ?? [];
      if (!l.includes(`the ${lc(b)}`)) l.push(`the ${lc(b)}`);
      byCopy.set(a, l);
    }
    const touched = [...byCopy].map(([a, bs]) => `the ${lc(a)} with ${list(bs)}`).join('; ');
    // (copies that overlap at rest: no point of either comes newly inside the other, each way on its own)
    const copiesOk = Object.values(p.copiesCrossing).every((c) => c.rule === 'same part' || (c.rule === 'inside' ? (c.newlyInsideMax ?? 1) === 0 : c.max <= c.rest));
    // (the vermis's two halves are one part: not held apart, their crossings only reported)
    const halvesCross = Object.values(p.copiesCrossing).some((c) => c.rule === 'same part' && c.max > c.rest);
    return [
      h('p', { class: 'tn-buttons' },
        h('button', { type: 'button', class: 'btn', 'data-hn': 'posterior', title: `From behind the foramen magnum and ${p.posteriorElevationDeg}° below it, looking up at the tonsils (the cut off)`, onclick: () => cam(hnPose(t.cameras.posterior)) }, 'View from behind and below'), ' ',
        h('button', { type: 'button', class: 'btn', 'data-hn': 'sagittal', onclick: () => cam(null) }, 'Back to the view from the side')),
      h('dl', {},
        ...TONSILLAR_SECTIONS.map((x) => [h('dt', {}, x.title), h('dd', {}, this.claims(x.claims), this.hnMeasured(x.measured))]),
        ...tech('how-drawn', 'How the shape is drawn', h('dd', {},
          h('p', {}, `By rule (pipeline/skullbase_v3_herniation.py), on copies of the parts it moves, drawn in this view only; the parts themselves, as every other view draws them, do not change. One displacement field moves every copy: the tonsils go down along the back of the medulla (the line fitted through its hindmost points), turned forward by ${fmtMm(p.canalTilt)} mm for each mm down (a choice: their way down runs ${Math.round(Math.atan2(p.down[1], -p.down[2]) * 180 / Math.PI)}° forward of straight down, so that they pass in under the foramen magnum’s posterior rim), ${fmtMm(p.forwardMm)} mm towards the basion, and ${Math.round(p.squeeze * 100)} % narrower towards the canal’s midline, the depth along the canal solved for each side so that its lowest point lies ${fmtMm(t.descentMm)} mm below McRae’s line at full, or, where the bone as drawn cuts that side’s way down first, as deep as it reaches, to the nearest ${(t.depthStepMm ?? 0.25) === 0.25 ? 'quarter of a millimetre' : `${t.depthStepMm} mm`} (${t.sideDepths ? (['L', 'R'] as const).map((x) => `${SIDE_NAME[x]} ${fmtMm(t.sideDepths![x].designMm)} mm below the line, ${fmtMm(t.sideDepths![x].descentAlongCanalMm)} mm along the canal`).join('; ') + '; the two blended across the midline' : `${fmtMm(p.descentAlongCanalMm)} mm along the canal`}); the part of each tonsil that ends below the line is pressed further towards the basion, by as much as brings it against the back of the medulla. The hemispheres and the vermis follow less the further they lie from the tonsils (none ${fmtMm(p.reachMm)} mm away). The posterior inferior cerebellar arteries move with the cerebellum they lie on, held where they leave the vertebral arteries. At most: ${moved}.`),
          h('p', {}, `Every structure of the model near the copies (${p.wallsChecked} meshes: the bones, the brainstem and the fourth ventricle, the cerebellar peduncles, the arteries, veins and nerves) stays where it is and is a wall: each moved point’s straight path is traced against it and cut short ${mm2(p.boneGapMm)} mm from the bone as drawn, ${mm2(p.vertebralGapMm)} mm from the vertebral arteries and ${mm2(p.stemGapMm)} mm from everything else, the medulla, the pons and the fourth ventricle among them (${p.pointsCutShort.toLocaleString('en')} points cut short; a point that starts nearer than its gap hardly comes nearer). Its neighbours are held back with it, no point moving more than a point held plus ${mm2(p.behindSlope)} mm for each mm it lies behind it on the way the tonsils move, ${mm2(p.aheadSlope)} for each mm ahead of it and ${mm2(p.sideSlope)} beside it, and the checks below hold back ${p.pointsHeldByChecks.toLocaleString('en')} more.${touched ? ` Where a copy already crosses a neighbour at rest, as the fitted parts do (${touched}), it crosses it no more at any slider value checked${copiesOk ? `, and where two copies already overlap at rest no point of one comes inside the other that was not inside it at rest${halvesCross ? ' (the vermis’s two halves, one part, apart: they cross each other a little more as it moves)' : ''}` : ''}.` : ''}`),
          h('p', {}, `The slider blends the two shapes in a straight line, so each is checked at ${p.checkedAt.length} values, ${p.checkedAt.map((x) => `${Math.round(x * 100)} %`).join(', ')}: ${t.trianglesTurnedOver === 0 ? 'no triangle of the moved tonsils, hemispheres or vermis turns over' : `${t.trianglesTurnedOver} triangles of the moved tonsils, hemispheres or vermis turn over`}, ${p.trianglesNearlyTurnedOver === 0 ? 'none but slivers' : `${p.trianglesNearlyTurnedOver} triangles other than slivers`} thinner than ${String(p.sliverMm)} mm ${p.trianglesNearlyTurnedOver === 1 ? 'comes' : 'come'} within ${String(p.flipMarginMm)} mm of turning over, and no two neighbouring points of a copy (within 2 mm of each other) close by more than ${mm2(t.slopeMax)} mm for each mm between them at rest (at ${mm2(p.closingLimit)} they would meet at full): the moved tissue does not fold or turn inside out. It is stretched and sheared (up to ${fmtMm(p.stretchMax)} mm per mm: the tonsils are drawn out into pegs), and on the arteries’ tubes ${p.tubeTrianglesTurnedOver} small triangles turn over, their rings intact. These are measured on the moves as computed; the site’s files round each point by up to about 0.01 mm, which can turn over a few of the thinnest tissue slivers and about as many again of the tubes’ small triangles.`))),
        ...tech('mcrae-line', 'McRae’s line', h('dd', {}, SB_MANIFEST.structures.find((s) => s.id === 'hn_mcrae_line')?.derivation ?? '')),
        ...tech('not-shown', 'Not shown', h('dd', {}, TONSILLAR_NOT_SHOWN))),
      h('p', { class: 'aside schematic-note' }, 'Illustrative: a shape drawn by rule on one CT with an anatomical model fitted into it; not a simulation of pressure or tissue, and not a patient’s.'),
    ];
  }

  /** The surgical view's card: the sourced description, what this model measures, and how it was drawn here (a view on
   * another view's craniotomy, the microvascular decompression's, through that one's geometry). */
  private approachBody(aid: string): HTMLElement[] {
    const ap = APPROACH.get(aid);
    const geom = geomOf(aid);
    const v1 = SB_MODEL === 'zanatomy';
    // (v1: Z-Anatomy's own brain, nothing fitted: none of the CT's measures)
    const b = v1 ? undefined : V3_FIT.brain;
    if (!ap || !geom) return [];
    const pctOf = (x: number) => `${Math.round(x * 100)} %`;
    const measured = (m: ApproachSection['measured']) => {
      if (m === 'tnRoot' || m === 'tnNeedle' || m === 'tnOvale') return this.tnMeasured(m);
      if (!b || !m) return null;
      if (m === 'm1') return h('p', { class: 'aside' }, `On this CT: the M1 segment as TopBrain labels it measures ${fmtMm(b.m1LengthMm.R)} mm on the right (${fmtMm(b.m1LengthMm.L)} mm on the left), along its centre line. TopBrain’s labels stop at M3, so the cortical (M4) branches are not shown.`);
      if (m === 'kawase') {
        const k = geom.measured;
        return k ? h('p', { class: 'aside' }, `On this model: the arcuate eminence lies ${fmtMm(k.aeToGgMm)} mm from the geniculate ganglion, that ${fmtMm(k.ggToMeetMm)} mm from where the greater petrosal nerve meets V3, that ${fmtMm(k.meetToApexMm)} mm from the petrous apex, and the apex ${fmtMm(k.apexToAeMm)} mm (straight) from the eminence. Bone drilled within the rhomboid: ${k.drilledMl} ml; the flap about ${Math.round(k.flapMm2)} mm².`) : null;
      }
      if (m === 'tonsils') {
        const p = V3_FIT.pfossa;
        return p ? h('p', { class: 'aside' }, `In this model the tonsils lie ${fmtMm(p.telovelar.tonsilToMedullaMm.rest)} mm from the medulla at their closest, ${fmtMm(p.telovelar.tonsilToMedullaMm.moved)} mm when drawn apart; the uvula and nodule ${fmtMm(p.telovelar.uvulaToMedullaMm.rest)} mm, ${fmtMm(p.telovelar.uvulaToMedullaMm.moved)} mm when lifted.`) : null;
      }
      const third = b.aca.a3.includes('third');
      const sides = b.aca.a3.filter((x) => x !== 'third').map((x) => (x === 'R' ? 'the right' : 'the left'));
      return h('p', { class: 'aside' }, `On this CT TopBrain labels an A3 segment on ${sides.join(' and ') || 'neither side'}${third ? `, and a third anterior cerebral artery (A2 and A3) between the two, ${b.aca.thirdA2ToAcomMm === 0 ? 'its A2 starting at the anterior communicating artery (the labels touch), as the accessory (median) artery the sources describe does' : `its A2 starting ${fmtMm(b.aca.thirdA2ToAcomMm ?? 0)} mm from the anterior communicating artery`}` : ''}. The labels stop at A3, so the callosomarginal and cortical branches are not shown.`);
    };
    // a teaching tour through this approach's views, where there is one for this model
    const tour = TOURS.find((t) => t.approach === aid && t.model === SB_MODEL);
    return [
      ...(tour && this.s.tour !== tour.id ? [h('p', {}, h('button', { type: 'button', class: 'btn tour-start', onclick: () => { this.tourFocus = 'next'; this.goStep(tour, 1); } }, `Take the tour: ${tour.title}`))] : []),
      h('dl', {},
        ...ap.sections.map((x) => [h('dt', {}, x.title), h('dd', {}, this.claims(x.claims), measured(x.measured))]),
        ...tech('how-drawn', ap.geom && ap.geom !== ap.id ? `How the craniotomy is drawn (the ${APPROACH.get(ap.geom)?.name.toLowerCase() ?? ap.geom}’s)` : 'How the craniotomy is drawn', h('dd', {}, craniotomyHow(geom))),
        v1 ? tech('how-fitted', ap.brain === 'hindbrain' ? 'The cerebellum and brainstem' : 'The brain', h('dd', {}, ap.brain === 'hindbrain'
          ? `Z-Anatomy’s own (BodyParts3D), nothing fitted: where they reached into or through this model’s bone (out of its cranial cavity) or into the arteries it draws (${V1_FIT.pfossa.clear.inBoneBefore} and ${V1_FIT.pfossa.clear.inVesselBefore} of their points), pushed clear (${V1_FIT.pfossa.clear.inBoneAfter} and ${V1_FIT.pfossa.clear.inVesselAfter} left, at most ${fmtMm(V1_FIT.pfossa.clear.maxMovedMm)} mm moved). Its folia and lobules are the model’s.`
          : `Z-Anatomy’s own cortex (BodyParts3D), nothing fitted: its gyrus and sulcus patches (which overlap and cut through one another) remade as closed surfaces, the temporal lobe apart from the rest, each part keeping its lobe; the opercula are found along its middle cerebral artery’s course in the fissure, and with no insular cortex in the model, the opened fissure’s floor is its white matter; where it reached into this model’s bone (${V1_FIT.brain.clear.R.inBoneWayBefore} points on the right), pushed 1 mm inside the cranial cavity by a smooth field in small steps (${V1_FIT.brain.clear.R.inBoneWayAfter} left, at most ${fmtMm(V1_FIT.brain.clear.R.maxMovedMm)} mm moved). The cavity is this model’s skull, rasterised (${Math.round(V1_FIT.brain.cavityMl)} ml).`)) : null,
        !v1 && ap.brain === 'hindbrain' && V3_FIT.pfossa ? tech('how-fitted', 'How the cerebellum and brainstem are fitted', h('dd', {}, (() => {
          const p = V3_FIT.pfossa!;
          return `Z-Anatomy’s model (one adult) carried onto this CT by the fit of that model to its bones, then deformed smoothly to fit its posterior fossa: the hull ${fmtMm(p.params.tableGapMm)} mm inside the cavity behind the petrous bones (median error ${fmtMm(p.fit.tableMedianMm)} mm), this patient’s basilar, vertebral, posterior cerebral, superior and posterior inferior cerebellar arteries and great cerebral vein (of Galen) outside it (${pctOf(p.fit.before.vesselInsideShare)} of their centre-line points inside before, ${pctOf(p.fit.vesselInsideShare)} after), and the cisterns this CT shows along the bone outside it too. ${p.fit.vertebralOffMedullaMaxMm != null ? `This patient’s vertebral arteries are held on the medulla where they ascend on it, and more loosely below that, where they come up through the foramen magnum (none more than ${fmtMm(p.fit.vertebralOffMedullaMaxMm)} mm off the brainstem’s surface as fitted), the fit’s only hold on the medulla’s place in the foramen magnum. ` : ''}The tentorium over it is a surface through this CT’s own transverse sinuses, straight sinus and petrous ridges, its free edge drawn by rule round the midbrain (see Sources): the cerebellum’s upper surface is fitted up to it, except in front beside the pons, where the cisterns under the free edge hold the trigeminal nerve and the superior cerebellar artery, and it is a wall to the cerebellum as the bone is. The vertices still in an artery’s or the bone’s way were then pushed clear (${p.clear.inVesselAfter} left within an artery’s reach). Its folia and lobules are the model’s.`;
        })())) : null,
        b && ap.brain !== 'hindbrain' ? tech('how-fitted', 'How the brain is fitted', h('dd', {},
          `A template (the Lead-DBS MNI 2009b pial surface), deformed smoothly to fit this skull: its hull ${fmtMm(b.params.tableGapMm)} mm inside the cranial cavity (median error ${fmtMm(b.fit.tableMedianMm)} mm), every artery this CT labels outside the cortex (${pctOf(b.fit.vesselInCortexShare)} of their centre-line points still inside it before the final clearance, none after), the M2 segments on the insula (median ${fmtMm(b.fit.m2InsulaMedianMmR)} mm on the right) and the M3 segments in the Sylvian fissure (median ${fmtMm(b.fit.m3FissureMedianMmR)} mm). So the template’s fissure lies where this patient’s middle cerebral artery runs, but its gyri are the template’s.`)) : null,
        ...tech('not-shown', 'Not shown', h('dd', {}, v1 ? V1_TEXT[aid]?.notShown ?? ap.notShown : ap.notShown))),
      v1 ? h('p', { class: 'aside schematic-note' }, 'Illustrative: drawn by rule on one anatomical model’s skull (Z-Anatomy) from the published descriptions, with its own brain; not planned for a patient.') : h('p', { class: 'aside schematic-note' }, 'Illustrative: drawn by rule on one CT’s skull from the published descriptions, with a template brain; not planned for a patient.'),
    ];
  }

  /** A tumour's card: the grade (or site) and what the sources say, how it measures on this model, and its approach. */
  private tumourBody(g: SbGroup): HTMLElement[] {
    const t = g.tumour!;
    const fam = TUMOUR_FAMILY.get(t.family)!;
    const gr = fam.grades.find((x) => x.id === t.grade)!;
    const host = g.approach ? APPROACH.get(g.approach) : undefined;
    return [
      h('dl', {},
        h('dt', {}, t.family === 'meningioma' ? 'The site' : 'This grade'), h('dd', {}, this.claims([gr.definition])),
        gr.notes?.length ? [h('dt', {}, 'Its approach'), h('dd', {}, this.claims(gr.notes))] : null,
        ...fam.sections.map((x) => [h('dt', {}, x.title), h('dd', {}, this.claims(x.claims))]),
        ...tech('drawn-on-model', 'Drawn on this model', h('dd', {}, h('ul', { class: 'plain' }, ...measuredOn(t.family, t.grade).map((x) => h('li', {}, x))))),
        host ? [h('dt', {}, 'The view'), h('dd', {}, `Drawn in the ${host.name.toLowerCase()} view of this model: `, h('a', { href: `#/atlas?g=${host.view}` }, 'open it without the tumour'), '.')] : null,
        h('dt', {}, 'Every grade'), h('dd', {}, h('a', { href: `#/grading` }, 'The Grading page'), ' has the table.'),
        ...tech('not-shown', 'Not shown', h('dd', {}, fam.notShown))),
      h('p', { class: 'aside schematic-note' }, `Illustrative: a tumour drawn by rule on ${SB_MODEL === 'v3' ? 'one CT' : 'one model'}, not a patient’s; the brain pushed aside by it is a shape, not a simulation of the tissue.`),
    ];
  }

  /** A foramen's contents, one row each: the usual or a variable passage, whether this model draws it (not modelled
   *  is not absent), the evidence. */
  private passages(name: string): HTMLElement {
    const has = (n: string) => SB_MANIFEST.structures.some((s) => s.name === n && !isApproachPart(s));
    return h('div', {},
      h('table', { class: 'passages' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Structure'), h('th', {}, 'Passage'), h('th', {}, 'In this model'), h('th', {}, 'Evidence'))),
        h('tbody', {}, ...PASSAGES[name].map((p) => h('tr', {},
          h('td', {}, p.structure),
          h('td', {}, p.passage === 'usual' ? 'usual' : `variable${p.note ? `: ${p.note}` : ''}`),
          h('td', {}, p.model.some(has) ? `drawn${p.model[0] !== p.structure ? ` (as its “${p.model[0]}”)` : ''}` : 'not modelled'),
          h('td', {}, refLinksFrom(FORAMEN_REF, p.refIds)))))),
      h('p', { class: 'aside' }, 'Not modelled does not mean absent. Drawn means the model has the structure, along its own course.'));
  }

  private landmarkCard(lm: Landmark, close: HTMLElement, defBlock: unknown[], regions: string[]): HTMLElement {
    const bone = SB_MANIFEST.structures.find((s) => s.name === lm.bone && !isApproachPart(s));
    return h('article', { class: 'card sel', style: '--accent: var(--c-ctx)' }, close,
      h('p', { class: 'eyebrow' }, 'Landmark'),
      h('h2', {}, lm.name),
      h('dl', {},
        h('dt', {}, bone && bone.type !== 'bone' ? 'On' : 'Bone'), h('dd', {}, bone ? h('button', { type: 'button', class: 'linklike', onclick: () => this.update((s) => { s.sel = bone.id; }) }, lm.bone) : lm.bone, lm.part ? ` · ${lm.part}` : ''),
        ...(defBlock as HTMLElement[]),
        regions.length ? [h('dt', {}, 'In regions'), h('dd', {}, regions.join('; '))] : null,
        h('dt', {}, 'Position'), h('dd', {}, this.fromButton(lm), ' ', `${lm.ras.map(fmtMm).join(', ')} mm (right, anterior, superior of the hypophysial fossa)${SB_MODEL === 'v3' ? '' : `; ${fmtMm(lm.distanceToBoneMm)} mm from the bone surface`}.`),
        lm.how && SB_MODEL !== 'v3' ? [
          h('dt', {}, 'What passes through'), h('dd', {}, h('ul', { class: 'evidence' }, ...(FORAMEN_CONTENTS[lm.name] ?? []).map((c) => h('li', {}, c.text, ' ', refLinksFrom(FORAMEN_REF, c.refIds))))),
          ...tech('how-located', 'How it was located', h('dd', {}, lm.how, ' Nerves, vessels and bone are all the Z-Anatomy model’s.')),
        ] : null,
        lm.how && SB_MODEL === 'v3' ? tech('how-located', 'How it was located', h('dd', {}, lm.how, ' The bone is this CT’s.')) : null,
        lm.placed ? tech('how-placed', 'How it was placed', h('dd', {}, lm.placed)) : null,
        PASSAGES[lm.name] ? [h('dt', {}, 'Passing through'), h('dd', {}, this.passages(lm.name))] : null,
        notesList(lm.name) ? [h('dt', {}, 'Notes'), h('dd', {}, notesList(lm.name))] : null,
        SB_MODEL === 'v3' ? this.measured(lm.name, lm.side === 'L' ? 'L' : 'R') : null,
        SB_MODEL === 'v3' ? this.crossCheck(lm) : null,
        lm.how || lm.placed ? null : tech('source', 'Source', h('dd', {}, SB_MODEL === 'v3'
          ? `${lm.boneFrom[0].toUpperCase()}${lm.boneFrom.slice(1)} (registered onto this CT; how is on the Sources page).`
          : SB_MODEL === 'ct'
          ? 'Z-Anatomy label point, fitted onto this CT’s skull with the model (approximate) and moved onto its bone where it lay on it.'
          : 'Z-Anatomy label point, anchored to the bone in the model.'))));
  }

  /** The read-out measured from this landmark, or from the fossa again. */
  private fromButton(lm: Landmark): HTMLElement {
    const on = this.s.from === lm.id;
    return h('button', { type: 'button', class: 'linklike from-here', 'aria-pressed': String(on),
      onclick: () => this.update((s) => { s.from = on ? null : lm.id; }) },
    on ? 'Positions are measured from here (from the fossa again)' : 'Measure positions from here');
  }

  /** v3: what this model measures for a structure or landmark, next to the published values on its notes. */
  private measured(name: string, side?: 'L' | 'R'): HTMLElement[] | null {
    const sides = side ? [side] : (['R', 'L'] as const);
    const seg = V3_FIT.facialSegmentsMm, rel = V3_FIT.relationsMm;
    let rows: string[] = [];
    if (name === 'Facial nerve (VII)') rows = sides.map((sd) => `${SIDE_NAME[sd]}: labyrinthine ${fmtMm(seg[sd].labyrinthine)} mm, tympanic ${fmtMm(seg[sd].tympanic)} mm, mastoid ${fmtMm(seg[sd].mastoid)} mm; second genu ${seg[sd].secondGenuAngle}°`);
    else if (name === 'Geniculate ganglion') rows = sides.map((sd) => `${SIDE_NAME[sd]}: ${fmtMm(rel[sd].geniculateToCochlea)} mm from the cochlea, ${fmtMm(rel[sd].geniculateToSuperiorCanal)} mm from the top of the superior semicircular canal`);
    else if (name === 'Greater petrosal nerve') rows = sides.map((sd) => `${SIDE_NAME[sd]}: drawn ${fmtMm(rel[sd].gspnLength)} mm long; its centre line comes within ${fmtMm(rel[sd].gspnToCarotid)} mm of the carried-over petrous carotid`);
    let aside = 'Measured on the registered specimen (centre lines and nearest surfaces), so they are this ear’s values, not averages.';
    const tg = V3_FIT.trigeminal;
    if (name === 'Trigeminal ganglion' && tg) {
      // (the ganglion is drawn by rule: what the rule's fit leaves over is stated here, each division's drawn length beside the published mean)
      const short: Record<string, string> = { 'Ophthalmic nerve (V1)': 'V1', 'Maxillary nerve (V2)': 'V2', 'Mandibular nerve (V3)': 'V3' };
      rows = sides.map((sd) => `${SIDE_NAME[sd]}: ` + Object.entries(tg[sd].divisions)
        .map(([n, d]) => `${short[n] ?? n} ${d.drawnMm.toFixed(1)} mm from the ganglion to the ${d.foramen.toLowerCase()} (published mean ${d.publishedMm.toFixed(1)} mm)`).join(', ')
        + `; it stands ${Math.round(tg[sd].tiltDeg)}° from level`);
      aside = `Drawn by rule, not traced: a crescent of the published mean size (${tg.R.lengthMm} × ${tg.R.widthMm} × ${tg.R.thickMm} mm), placed where the three divisions’ straight lengths come nearest the published means (Chaware 2023); a crescent of that size cannot meet all three on this CT. As drawn it lies in front of the petrous apex’s upper face, which the root crosses behind it, its hind margin at about the apex’s front edge: on the slope of the sphenoid bone beside the cavernous sinus and partly over the carotid canal, which has no bony roof under it on this CT. The drawing does not show it in a depression of the apex.`;
    }
    if (!rows.length) return null;
    return tech('measured', 'On this model', h('dd', {}, h('ul', { class: 'evidence' }, ...rows.map((r) => h('li', {}, r))),
      h('p', { class: 'aside' }, aside)));
  }

  /** v3: where two other OpenEar ears, registered the same way, put this landmark. */
  private crossCheck(lm: Landmark): HTMLElement[] | null {
    const side = lm.side === 'L' ? 'L' : 'R';
    const rows = Object.entries(V3_FIT.crossCheck[side] ?? {}).map(([spec, r]) => r.failed || !r.distanceMm
      ? `${spec}: its registration failed on this side (correlation ${r.correlation}), so it is not compared`
      : r.distanceMm[lm.name] !== undefined ? `${spec}: ${fmtMm(r.distanceMm[lm.name])} mm away` : null).filter((r): r is string => !!r);
    if (!rows.some((r) => r.includes('mm away'))) return null;
    return tech('another-ear', 'Another ear', h('dd', {}, h('ul', { class: 'evidence' }, ...rows.map((r) => h('li', {}, r))),
      h('p', { class: 'aside' }, 'Two other OpenEar specimens registered onto this CT the same way: how far from this point their own landmark falls.')));
  }

  /** v3 overview: how well the specimen fits each ear. */
  private fitReport(): HTMLElement {
    const f = V3_FIT.fit;
    return h('div', {},
      h('p', { class: 'aside' }, 'Registration (pipeline/skullbase_v3.py): ',
        (['R', 'L'] as const).map((sd) => `${SIDE_NAME[sd]} ear: correlation of bone ${f[sd].correlation}, scale ${f[sd].scale}${f[sd].mirrored ? ', mirrored' : ''}; the meatus’ contents fall at ${f[sd].checksHU['Nerves in the internal acoustic meatus (VII, VIII)']} HU (fluid) and the carotid at ${f[sd].checksHU['Internal carotid artery (petrous part)']} HU (the contrast-filled lumen) on the CT`).join('. '), '.'),
      h('p', { class: 'aside' }, 'The bone and the TopBrain vessels are this CT’s; the facial nerve, the meatus’ nerves, the inner ear, ossicles, tympanic membrane and petrous carotid are the specimen’s, which is a different person: expect a millimetre or two of difference from where this patient’s own are. The greater petrosal nerve is drawn by rule.'));
  }

  // ---------------------------------------------------------------- legend, labels, readout
  /** (drawn again on every change: the keyboard keeps its place in it) */
  private renderLegend(): void {
    keepFocus(this.legend, () => this.drawLegend());
  }

  /** the legend's rows that stand for several structures, as drawn last (the text version of the view is grouped by them) */
  private lgGroups: LegendGroup[] = [];
  legendGroups(): LegendGroup[] { return this.lgGroups; }

  private drawLegend(): void {
    const p = this.viewer.currentPlan();
    clear(this.legend);
    this.lgGroups = [];
    if (!p) return;
    const hidden = new Set(this.s.hidden);
    const grp = SB_GROUP.get(this.s.grp);
    const row = (cls: string, token: string, text: string, ids: string[]) => {
      const off = ids.every((x) => hidden.has(x));
      return h('li', { class: off ? 'off' : '' },
        h('button', {
          type: 'button', class: 'eye', 'aria-pressed': String(!off), title: off ? 'Show' : 'Hide', 'aria-label': `${off ? 'Show' : 'Hide'} ${text}`,
          onclick: () => this.update((s) => { s.hidden = off ? s.hidden.filter((x) => !ids.includes(x)) : [...new Set([...s.hidden, ...ids])]; }),
        }, eyeIcon(!off)),
        h('span', { class: `sw ${cls}`, style: `--c: var(--c-${token})` }), h('span', { class: 'lg-text' }, text));
    };
    const bones = [...p.looks].filter(([id, l]) => l !== 'hidden' && SB.get(id)?.type === 'bone').map(([id]) => id);
    if (this.s.layers.nuclei.on && bones.length) { this.legend.append(row('solid', 'sbBone', `Bones (${bones.length})`, bones)); this.lgGroups.push({ title: 'Bones', ids: bones }); }
    // (a tumour view's part and its moved copy, the part's left half drawn beside the copy, are one structure: the row
    // counts and lists the copy, and its eye shows and hides both; scene.ts legendRows)
    for (const { kind, listed, ids } of legendRows(p, grp)) {
      const k = KIND_LABEL[kind];
      this.lgGroups.push({ title: KIND_PLURAL[k] ?? k, ids: listed, also: ids });
      const top = row(k === 'Soft tissue' ? 'patch' : 'solid', tokenOf(listed[0]), `${KIND_PLURAL[k] ?? k} (${listed.length})`, ids);
      this.legend.append(top);
      if (k !== KIND_LABEL.nerve && k !== KIND_LABEL.artery) continue;
      // each cranial nerve (I-XII) and each artery system on its own row, with its branches: folded under the group
      // until asked for, so that the legend starts short (the audit's UI-14)
      const subs = subgroups(k === KIND_LABEL.nerve ? 'nerve' : 'artery', listed);
      const open = this.legendUnfolded.has(k);
      const what = k === KIND_LABEL.nerve ? `${subs.length} nerves` : `${subs.length} artery systems`;
      top.append(h('button', {
        type: 'button', class: 'lg-fold', 'aria-expanded': String(open),
        'aria-label': open ? `Fold the ${what}` : `Show the ${what} one by one`, title: open ? `Fold the ${what}` : `Show the ${what} one by one`,
        onclick: () => { if (open) this.legendUnfolded.delete(k); else this.legendUnfolded.add(k); this.renderLegend(); },
      }, open ? '▾' : '▸'));
      if (!open) continue;
      for (const sg of subs) {
        const r = row('solid', tokenOf(sg.members[0]), subLabel(sg), withParts(sg.members, grp));
        r.classList.add('lg-sub');
        this.legend.append(r);
      }
    }
    if (p.markers.length && this.s.layers.targets.on) {
      this.legend.append(row('dot', 'ctx', `Landmarks (${p.markers.length})`, p.markers.map((m) => m.targetId)));
      this.lgGroups.push({ title: 'Landmarks', ids: p.markers.map((m) => m.targetId) });
    }
    // the percutaneous route's needle (drawn by the page over the view, ui/skullbase-needle.ts)
    if (grp?.needle) this.legend.append(row('solid', NEEDLE_TOKEN, NEEDLE_NAME, [NEEDLE_ID]));
    if (this.s.hidden.length) this.legend.append(h('li', { class: 'lg-actions' }, h('button', { type: 'button', class: 'linklike', onclick: () => this.update((s) => { s.hidden = []; }) }, `Show all (${oneEach(this.s.hidden, grp).length} hidden)`)));
  }

  private placeLabels(): void {
    drawGizmo(this.gizmo, this.viewer.axesScreen());
    const mode = this.s?.labels ?? 'hover';
    const items: LabelItem[] = [];
    const have = new Set<string>();
    const add = (id: string, text: string, ax: number, ay: number, cls: string) => { if (!have.has(id)) { have.add(id); items.push({ id, text, ax, ay, cls }); } };
    if (mode === 'all') {
      for (const m of this.viewer.markerScreen()) add(m.id, LM.get(m.id)?.name ?? '', m.x, m.y, 'mlabel');
      // vessels and nerves are named in the regions (in the system groups there would be too many)
      if (SB_GROUP.get(this.s.grp)?.kind === 'region') for (const p of this.viewer.structureScreen()) if (SB.get(p.id)?.type === 'tube') add(p.id, nameOf(p.id), p.x, p.y, 'slabel primary');
    }
    if (mode !== 'off') for (const id of [this.legendHover, this.s?.sel]) {
      if (!id || have.has(id)) continue;
      const a = this.viewer.anchorFor(id);
      if (a) add(id, nameOf(id), a.x, a.y, LM.has(id) ? 'mlabel' : 'slabel primary');
    }
    layoutLabels(items, this.stage.clientWidth, this.stage.clientHeight, this.labels, this.leaders, [this.legendHover, this.s?.sel]);
  }

  private showTip(info: PickInfo | null, x: number, y: number): void {
    if (!info) { this.tip.hidden = true; return; }
    const r = this.stage.getBoundingClientRect();
    this.tip.hidden = false;
    this.tip.textContent = info.name + (info.side && info.kind === 'structure' ? (info.side === 'L' ? ' (left)' : ' (right)') : '');
    this.tip.style.transform = `translate(${Math.round(x - r.left + 14)}px, ${Math.round(y - r.top + 14)}px)`;
  }

  private showReadout(ras: THREE.Vector3 | null): void {
    if (!ras) return;
    clear(this.readout);
    // (from a landmark the reader chose: in its card or in the Layers tab; the roadmap's "coordinate readout relative to a
    // chosen landmark")
    const from = this.s.from ? LM.get(this.s.from) : undefined;
    if (from) this.readout.append(h('span', { class: 'k' }, `From ${landmarkLabel(from)}`), ` ${offsetWords(ras, from.ras as [number, number, number])}`);
    else this.readout.append(h('span', { class: 'k' }, 'From the hypophysial fossa'), ` x ${fmtMm(ras.x)}  y ${fmtMm(ras.y)}  z ${fmtMm(ras.z)} mm`);
  }

  private async copyLink(btn: HTMLElement): Promise<void> {
    try { await navigator.clipboard.writeText(location.href); btn.textContent = 'Link copied'; announce('Link to this view copied'); }
    catch { window.prompt('Copy this link', location.href); }
    setTimeout(() => { btn.textContent = 'Copy link'; }, 1600);
  }

  // ---------------------------------------------------------------- layers and cut
  private renderLayers(): void {
    const pane = this.tabs.layers;
    const s = this.s;
    if (!pane.childElementCount) {
      const rows = LAYERS.map(([k, label]) => h('div', { class: 'layer', 'data-layer': k },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e: Event) => this.update((st) => { st.layers[k].on = (e.target as HTMLInputElement).checked; }) }), label),
        h('label', { class: 'range' }, h('span', { class: 'vh' }, `${label} opacity`),
          h('input', { type: 'range', min: 0, max: 1, step: 0.05, oninput: (e: Event) => this.update((st) => { st.layers[k].opacity = parseFloat((e.target as HTMLInputElement).value); }) }))));
      const out = h('output', { class: 'mm', 'data-k': 'cz-out' });
      pane.append(h('h3', {}, 'Layers'), ...rows,
        h('p', { class: 'aside' }, 'Lower the bone opacity to see vessels and nerves inside the canals.'),
        h('h3', {}, 'Cut away'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-k': 'cz-on', onchange: (e: Event) => this.update((st) => { st.cutAbove = (e.target as HTMLInputElement).checked ? (st.cutAbove ?? FLOOR_CUT_MM) : null; }) }), 'Remove everything above a height'),
        h('label', { class: 'range wide' }, h('span', {}, 'z = ', out, ' (from the hypophysial fossa)'),
          h('input', { type: 'range', min: -60, max: 90, step: 1, 'data-k': 'cz', oninput: (e: Event) => this.update((st) => { st.cutAbove = parseFloat((e.target as HTMLInputElement).value); }) })),
        h('fieldset', { class: 'seg-field' }, h('legend', {}, 'Cut away a side'),
          ...([['none', 'Nothing'], ['L', 'Left half'], ['R', 'Right half']] as const).map(([v, label]) =>
            h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'sbcut', value: v, onchange: () => this.update((st) => { st.cutSide = v; }) }), label))),
        h('h3', {}, 'Position read-out'),
        h('label', { class: 'select' }, h('span', {}, 'Measure positions from '),
          h('select', { 'data-k': 'from', onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; this.update((st) => { st.from = v || null; }); } },
            h('option', { value: '' }, 'The hypophysial fossa (the model’s origin)'),
            ...[...LANDMARKS].sort((a, b) => landmarkLabel(a).localeCompare(landmarkLabel(b))).map((l) => h('option', { value: l.id }, landmarkLabel(l))))),
        h('p', { class: 'aside' }, 'Point at a structure: the read-out gives its distance from the landmark, right or left, in front or behind, above or below (the patient’s directions), and in a straight line.'));
    }
    for (const [k] of LAYERS) {
      const row = pane.querySelector(`[data-layer="${k}"]`)!;
      (row.querySelector('input[type=checkbox]') as HTMLInputElement).checked = s.layers[k].on;
      (row.querySelector('input[type=range]') as HTMLInputElement).value = String(s.layers[k].opacity);
    }
    (pane.querySelector('[data-k=cz-on]') as HTMLInputElement).checked = s.cutAbove !== null;
    const cz = pane.querySelector('[data-k=cz]') as HTMLInputElement;
    cz.disabled = s.cutAbove === null;
    cz.value = String(s.cutAbove ?? FLOOR_CUT_MM);
    (pane.querySelector('[data-k=cz-out]') as HTMLOutputElement).textContent = s.cutAbove === null ? 'off' : `${fmtMm(s.cutAbove)} mm`;
    pane.querySelectorAll<HTMLInputElement>('input[name=sbcut]').forEach((r) => { r.checked = r.value === s.cutSide; });
    (pane.querySelector('[data-k=from]') as HTMLSelectElement).value = s.from ?? '';
  }

  // ---------------------------------------------------------------- keyboard
  /** The camera back to where this view opens (the toolbar's Reset view, key 0). */
  private resetView(): void {
    this.update((s) => { s.cam = { preset: null }; }, { camera: true });
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === '0') { this.resetView(); return true; }
    const k = e.key;
    const preset = PRESETS.find((p) => p[2] === k);
    if (preset) { this.update((s) => { s.cam = { preset: preset[0] }; }, { camera: true }); return true; }
    if (k === 'h' || k === 'H') { this.update((s) => { s.hemi = s.hemi === 'both' ? 'L' : s.hemi === 'L' ? 'R' : 'both'; }); return true; }
    if (k === 'm' || k === 'M') { this.measure.toggle(); return true; }
    if (k === 'n' || k === 'N') { this.update((s) => { s.labels = s.labels === 'hover' ? 'all' : s.labels === 'all' ? 'off' : 'hover'; }); return true; }
    if (k === 'c' || k === 'C') { this.update((s) => { s.cutAbove = s.cutAbove === null ? FLOOR_CUT_MM : null; }); return true; }
    // a surgical view: each shape's key opens or closes it; [ and ] step the first one by a tenth
    const morphs = SB_GROUP.get(this.s.grp)?.morphs ?? [];
    const hit = morphs.find((n) => MORPH_UI[n].key === k.toLowerCase());
    if (hit) { this.update((s) => { s.morphs = { ...s.morphs, [hit]: (s.morphs[hit] ?? 0) > 0 ? 0 : 1 }; }); return true; }
    if (morphs.length && (k === '[' || k === ']')) {
      const n = morphs[0];
      this.update((s) => { s.morphs = { ...s.morphs, [n]: Math.min(1, Math.max(0, Math.round(((s.morphs[n] ?? 0) + (k === ']' ? 0.1 : -0.1)) * 10) / 10)) }; });
      return true;
    }
    if (k === 'Escape') {
      if (this.measure.on) { this.measure.toggle(); return true; }
      if (this.s.tour) { this.update((s) => { s.tour = null; s.ts = 1; }); return true; }
      if (this.s.sel) { this.update((s) => { s.sel = null; }); return true; }
    }
    return false;
  }

  onShow(): void { this.viewer.invalidate(); }
}
