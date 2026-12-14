import type { CameraPreset } from '../data/schema';
import type { V3 } from '../state';
import type { Look } from '../viewer/materials';
import { APPROACHES, V1_NAMES, V1_TEXT } from './approaches';
import { CAVERNOUS } from './cavernous';
import { TUMOUR_FIT, TUMOURS, tumourGroupId, type TumourFamily } from './tumours';
import { APPROACH_GEOM, isApproachPart, kindOf, LANDMARKS, REGIONS, SB, SB_MANIFEST, SB_MODEL } from './index';
import { PERC_SUMMARY } from './trigeminal-text';
import { HERNIATION_SHELVED, TONSILLAR_SUMMARY } from './herniation-text';
import { TRIGEMINAL, type NeedlePath } from './trigeminal';
import { HERNIATION, HN_SAGITTAL_CUT_X, HN_TONSILLAR, hnPose } from './herniation';
import { CISTERNS } from './cisterns';
import { CISTERNS_SUMMARY } from './cisterns-text';

/**
 * Groups of the skull-base page, all derived from the model itself: measured neighbourhoods of key
 * landmarks, the vessel / nerve systems, and each bone with its labelled landmarks. Their descriptions
 * state how they were made; they carry no anatomical claims of their own.
 */
export interface SbGroup {
  id: string;
  kind: 'overview' | 'region' | 'system' | 'bone' | 'approach' | 'tumour' | 'herniation';
  name: string;
  description: string;
  /** structures drawn highlighted (bones solid, vessels and nerves as lines) */
  structures: string[];
  /** landmark ids drawn as points */
  landmarks: string[];
  camera: CameraPreset;
  hemi: 'L' | 'R' | 'both';
  /** default height (mm from the hypophysial fossa) above which everything is cut away; null = nothing */
  cutAbove: number | null;
  focus: V3 | null;
  radius: number;
  /** how the bones not in the group are drawn (default: context); the temporal-bone views see through them */
  boneLook?: Look;
  /** a surgical view: the approach drawn (its cut bones stand in for the whole ones) */
  approach?: string;
  /** structures whose centroids the camera frames (default: the group's bones, unless it has a focus point) */
  focusIds?: string[];
  /** a surgical view's shapes of the brain (named morph targets), each with its slider */
  morphs?: string[];
  /** the endoscopic endonasal view: the endoscope and the drilling of the sphenoid (skullbase/endonasal.ts) */
  endonasal?: boolean;
  /** structures of the group drawn see-through in their colour: a sinus round what it holds (ghost), its walls round it (shell) */
  ghost?: string[];
  shell?: string[];
  /** the sourced card the view carries (skullbase/approaches.ts, trigeminal-text.ts, herniation-text.ts) */
  info?: 'endonasal' | 'cavernous' | 'percutaneous' | 'tonsillar';
  /** structures (ids) the panel lists first, in order ("In focus") */
  key?: string[];
  /** camera 'aim': where the camera opens, exactly (a place measured on the model: the decompression's inside the
   * posterior fossa, the percutaneous route's overview) */
  aim?: { position: V3; target: V3 };
  /** the percutaneous route's needle, drawn by rule (ui/skullbase-needle.ts) */
  needle?: NeedlePath;
  /** a tumour's view: its family and grade (or site; skullbase/tumours.ts) */
  tumour?: { family: TumourFamily; grade: string };
  /** shapes of the brain the view opens with: a surgical view opens with every shape full on (the anatomy as the approach
   * exposes it, which its text describes; the sliders take it back to the brain at rest), and so does a tumour's view */
  morphDefault?: Record<string, number>;
  /** a section the view is cut at (everything on the normal's side of the point removed), while the reader keeps it on */
  section?: { normal: V3; point: V3 };
  /** a herniation view (v3): the shape it illustrates (its slider's morph target, which only its copies carry) */
  herniation?: 'tonsillar';
  /** a tumour view's parts moved by the tumour: [the part, its moved copy]; the copies hold the right half only, so
   * the part's left half is drawn beside them (the site audit's MC-18); not a copy that holds both (copySides) */
  keepLeft?: [string, string][];
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
// the model's whole bones, not a craniotomy's cut copies of them: those are drawn in their approach's view only (v1 has
// held them since its surgical views of 3 November; its floor and bone views drew them over the whole bones until
// 7 December, with the legend at "Bones (42)" on the floor; v3 leaves them out the same way, temporalGroups' bonesV3)
const bones = SB_MANIFEST.structures.filter((s) => s.type === 'bone' && !isApproachPart(s));
const ofKind = (k: string) => SB_MANIFEST.structures.filter((s) => kindOf(s) === k && !s.pushedFrom).map((s) => s.id);   // (not a tumour view's copy)
/** default lid: removes the calvaria so the cranial floor is seen from above */
export const FLOOR_CUT_MM = 22;

const BONE_GROUPS: [string, string[]][] = [
  ['All bones', [...new Set(bones.map((b) => b.name))]],
  ['Sphenoid bone', ['Sphenoid bone']], ['Temporal bone', ['Temporal bone']], ['Occipital bone', ['Occipital bone']],
  ['Frontal and ethmoid bones', ['Frontal bone', 'Ethmoid bone']], ['Parietal bone', ['Parietal bone']],
];

/** The foramina Skull base v3 locates on its CT. */
const FORAMINA = ['Optic canal', 'Superior orbital fissure', 'Foramen rotundum', 'Foramen ovale', 'Foramen spinosum', 'Foramen lacerum',
  'External opening of carotid canal', 'Internal acoustic meatus', 'Jugular foramen', 'Hypoglossal canal', 'Foramen magnum'];

/** The cranial floor's landmarks Skull base v3 puts on its CT (pipeline/skullbase_v3_floor.py), front to back. */
const FLOOR_POINTS = ['Foramen caecum of frontal bone', 'Sphenoidal yoke', 'Limbus of sphenoid', 'Lesser wing', 'Chiasmatic sulcus',
  'Tuberculum sellae', 'Anterior clinoid process', 'Hypophysial fossa', 'Dorsum sellae', 'Posterior clinoid process', 'Apex of petrous part',
  'Basilar part of occipital bone', 'Tegmen tympani', 'Arcuate eminence', 'Internal occipital protuberance', 'Groove for transverse sinus'];

/** Skull base v3's views: this CT's skull base with its anatomy made to fit it, the ears' contents seen through the bone. */
/** the structures the views list: not the parts of the fitted brain pushed aside by a tumour or moved by a herniation
 * view's shape (for that view only), nor what a herniation view draws for itself (McRae's line) */
const OWN = SB_MANIFEST.structures.filter((s) => !s.pushedFrom && !s.herniationView);
const PUSHED = SB_MANIFEST.structures.filter((s) => s.pushedFrom);
const HOLDS_LEFT = new Set(PUSHED.filter((s) => s.copySides?.includes('L')).map((s) => s.id));

/** v1 (Z-Anatomy) calls some of v3's structures by other names */
const ownName = (n: string) => (SB_MODEL === 'zanatomy' ? V1_NAMES[n] ?? n : n);

/** the model's own landmarks: the points the trigeminal neuralgia step adds (trigeminal.ts: v3's root entry zones, labelled
 * in the decompression view only; v1's mirrored right foramen ovale, which no view labels since v1 lost its percutaneous
 * view) are kept out of every other view, so that no other view's labels change */
const TN_LMS = new Set((TRIGEMINAL?.landmarks ?? []).map((l) => l.id));
const OWN_LMS = LANDMARKS.filter((l) => !TN_LMS.has(l.id));

/** The surgical views (v3, and v1 with v3's craniotomies cut on Z-Anatomy's skull): the craniotomy's cut bones (the
 * other bones whole), the bone removed, the right hemisphere of the brain (v3: the fitted template; v1: Z-Anatomy's own)
 * or the posterior fossa's contents, and the arteries and nerves the approach exposes. */
function surgicalGroups(): SbGroup[] {
  const byName = (...names: string[]) => OWN.filter((s) => names.map(ownName).includes(s.name)).map((s) => s.id);
  // (the points the trigeminal neuralgia views add are labelled in those views only)
  const lm = (tn: boolean, ...names: string[]) => (tn ? LANDMARKS : OWN_LMS).filter((l) => names.includes(l.name)).map((l) => l.id);
  const bones = OWN.filter((s) => s.type === 'bone' && !isApproachPart(s)).map((s) => s.id);
  const brainOf = (b: 'cerebrum' | 'hindbrain') => OWN
    .filter((s) => (b === 'cerebrum' ? kindOf(s) === 'brain' : ['hindbrain', 'ventricle'].includes(kindOf(s)))).map((s) => s.id);
  // (a view drawn through another's craniotomy looks its geometry up by that one's id; a view only some models have,
  // the microvascular decompression, is left out of the others)
  return APPROACHES.filter((a) => APPROACH_GEOM[a.geom ?? a.id] && (!a.models || a.models.includes(SB_MODEL))).map((a): SbGroup => {
    const geom = APPROACH_GEOM[a.geom ?? a.id];
    const replaced = new Set(geom.bones.map((id) => SB.get(id)?.replaces));
    // copies for this view only (the Kawase view's lifted temporal lobe) stand in for their parts
    const own = new Map(PUSHED.filter((s) => s.forView === a.view && s.replaces).map((s) => [s.replaces!, s.id]));
    const morphs = (SB_MODEL === 'zanatomy' ? V1_TEXT[a.id]?.morphs : undefined) ?? a.morphs;
    const hemi = a.hemi ?? (geom.side === 'M' ? 'both' : geom.side);
    // the decompression's camera: inside the posterior fossa, where the pipeline measured it (trigeminal.ts)
    const aim = a.camera === 'aim' && a.id === 'mvd' && TRIGEMINAL?.mvd ? TRIGEMINAL.mvd.camera : undefined;
    return {
      id: a.view, kind: 'approach', name: a.name, camera: (SB_MODEL === 'zanatomy' ? V1_TEXT[a.id]?.camera : undefined) ?? a.camera, hemi, cutAbove: null, boneLook: undefined,
      ...(aim ? { aim: { position: aim.position as V3, target: aim.target as V3 } } : {}),
      ...(a.key ? { key: [...new Set(a.key.flatMap((n) => byName(n)))] } : {}),
      // framed on the craniotomy and what it is for: the view looks in through the one onto the other
      focus: null, focusIds: [...(a.frameOpening === false ? [] : [geom.removed]), ...byName(...a.focus)], radius: a.radius ?? 60, approach: a.id, morphs,
      morphDefault: Object.fromEntries(morphs.filter((m) => a.opened?.includes(m) ?? true).map((m) => [m, 1])),
      description: SB_MODEL === 'zanatomy' ? V1_TEXT[a.id]?.summary ?? a.summary : a.summary,
      structures: [...bones.filter((id) => !replaced.has(id)), ...geom.bones, geom.removed, ...(geom.guides ?? []), ...(geom.clinoid ? [geom.clinoid] : []), ...(geom.ridge ? [geom.ridge] : []),
        ...[...brainOf(a.brain ?? 'cerebrum'), ...byName(...a.context, ...(SB_MODEL === 'zanatomy' ? V1_TEXT[a.id]?.add ?? [] : []))].map((id) => own.get(id) ?? id)]
        .filter((id) => !(SB_MODEL === 'zanatomy' && V1_TEXT[a.id]?.hide?.includes(SB.get(id)?.name ?? ''))),
      // (a view on another's craniotomy labels its own side only: the root entry zone is marked on both sides)
      landmarks: lm(a.id === 'mvd', ...(a.landmarks ?? [])).filter((id) => !a.geom || hemi === 'both' || [hemi, 'M'].includes(LANDMARKS.find((l) => l.id === id)!.side)),
    };
  });
}

/** Trigeminal neuralgia's percutaneous route (v3 only: on Z-Anatomy's bone Härtel's axis cannot be drawn, trigeminal-text.ts
 * V1_NO_PERC): the skull base seen from below and the side, the trigeminal nerve, its divisions and ganglion, the carotid,
 * the meningeal arteries and the cavernous sinus, and the needle along Härtel's trigeminal axis drawn by rule through the
 * right foramen ovale (pipeline/skullbase_trigeminal.py). Its card is the sourced one in trigeminal-text.ts (info
 * 'percutaneous'). */
function percutaneousGroup(): SbGroup | null {
  const needle = TRIGEMINAL?.needle;
  if (!needle) return null;
  const names = ['Trigeminal nerve (V)', 'Ophthalmic nerve (V1)', 'Maxillary nerve (V2)', 'Mandibular nerve (V3)', 'Trigeminal ganglion',
    'Internal carotid artery', 'Internal carotid artery (petrous and lacerum parts)', 'Middle meningeal artery', 'Accessory branch of middle meningeal artery',
    'Cavernous sinus', 'Walls of the cavernous sinus'];
  const byName = (...ns: string[]) => [...new Set(ns.flatMap((n) => OWN.filter((s) => s.name === n).map((s) => s.id)))];
  const lms = ['Foramen ovale', 'Meckel\'s cave', 'Foramen spinosum', 'Foramen lacerum'].flatMap((n) => LANDMARKS.filter((l) => l.name === n && l.side === 'R').map((l) => l.id));
  const bonesAll = OWN.filter((s) => s.type === 'bone' && !isApproachPart(s)).map((s) => s.id);
  return {
    id: 'trigeminal_percutaneous', kind: 'approach', name: 'Trigeminal neuralgia: percutaneous route', camera: 'aim', hemi: 'R', cutAbove: null,
    focus: null, focusIds: byName('Mandibular nerve (V3)'), radius: 40, info: 'percutaneous',
    description: PERC_SUMMARY,
    structures: [...bonesAll, ...byName(...names)],
    ghost: byName('Cavernous sinus'), shell: byName('Walls of the cavernous sinus'),
    landmarks: lms,
    key: byName('Trigeminal nerve (V)', 'Mandibular nerve (V3)', 'Trigeminal ganglion', ownName('Internal carotid artery (petrous and lacerum parts)')),
    aim: { position: needle.views.overview.position as V3, target: needle.views.overview.target as V3 },
    needle,
  };
}

/** Tonsillar herniation (v3 only; module plan A5, the owner's decisions of 26 November 2026): the posterior fossa's
 * contents with the vertebral, posterior and anterior inferior cerebellar arteries and the lower cranial nerves in this
 * CT's skull (see-through), the tonsils, the lower cerebellum and the arteries on them drawn as copies for this view only
 * (skullbase_v3_herniation.py), each with the morph target 'tonsillar' (0 the parts as they are, 1 the shape drawn by rule), and McRae's line drawn from the
 * basion to the opisthion. Seen from the left with the left half cut away (a sagittal section just left of the
 * midline), so that the right tonsil shows against the line; its card (herniation-text.ts) can turn to a view from
 * behind and below. An illustration, not a simulation. */
function herniationGroups(): SbGroup[] {
  const H = HERNIATION?.tonsillar;
  if (!H || HERNIATION_SHELVED) return [];
  const { view, name, morph, guide } = HN_TONSILLAR;
  const copies = new Map(PUSHED.filter((s) => s.herniationView === view && s.replaces).map((s) => [s.replaces!, s.id]));
  const byName = (...ns: string[]) => [...new Set(ns.flatMap((n) => OWN.filter((s) => s.name === n).map((s) => s.id)))];
  const fossa = OWN.filter((s) => ['hindbrain', 'ventricle'].includes(kindOf(s))).map((s) => s.id);
  // (the anterior inferior cerebellar artery and the lower cranial nerves too: the shape is cut short at every structure
  // near the copies, these among them, and enters none: sbv3-herniation.json structuresEntered)
  const vessels = byName('Vertebral artery', 'Basilar artery', 'Posterior inferior cerebellar artery', 'Posterior inferior cerebellar artery (fitted course)',
    'Anterior spinal artery', 'Anterior inferior cerebellar artery',
    'Glossopharyngeal nerve (IX)', 'Vagus nerve (X)', 'Accessory nerve (XI)', 'Hypoglossal nerve (XII)');
  const swap = (ids: string[]) => ids.map((id) => copies.get(id) ?? id);
  const guides = SB_MANIFEST.structures.filter((s) => s.herniationView === view && !s.pushedFrom).map((s) => s.id);
  return [{
    id: view, kind: 'herniation', name, herniation: 'tonsillar', info: 'tonsillar',
    camera: 'aim', aim: hnPose(H.cameras.sagittal),
    hemi: 'both', cutAbove: null, boneLook: 'shell', focus: null, radius: 40,
    focusIds: swap(byName('Tonsil of cerebellum', 'Medulla oblongata')),
    description: TONSILLAR_SUMMARY,
    structures: [...swap([...fossa, ...vessels]), ...guides],
    // (the medulla and the fourth ventricle see-through: McRae's line crosses the foramen magnum through the medulla, and
    // from the left the ventricle lies over the top of the tonsils)
    ghost: byName('Medulla oblongata', 'Fourth ventricle'),
    key: [...swap(byName('Tonsil of cerebellum', 'Medulla oblongata', 'Posterior inferior cerebellar artery (fitted course)', 'Vertebral artery')), ...guides.filter((id) => id === guide)],
    landmarks: [],
    morphs: [morph], morphDefault: { [morph]: 1 },
    // (the left half cut away just left of the midline: McRae's line, drawn on the CT's midline left of the frame's, kept whole)
    section: { normal: [-1, 0, 0], point: [HN_SAGITTAL_CUT_X, 0, 0] },
  }];
}

function temporalGroups(): SbGroup[] {
  const byName = (...names: string[]) => OWN.filter((s) => names.includes(s.name)).map((s) => s.id);
  // the ear's contents (OpenEar) and the greater petrosal nerve; a view never shows a branch without its parent vessel,
  // so the arteries (TopBrain's trunks, the traced carotid, the anchored small branches) are drawn together in their view
  const ear = OWN.filter((s) => s.dataset === 'openear' || s.name === 'Greater petrosal nerve').map((s) => s.id);
  const earWithCarotid = [...ear, ...byName('Internal carotid artery (petrous and lacerum parts)')];
  // the ear's points, named (as v1EarGroups' EAR_LMS): the rule "every landmark but the foramina" was written when the
  // model had no others, and from 26 to 29 October let in the floor's points, Meckel's caves and the fourth ventricle's
  // floor as they were added (51 points in the temporal-bone view for 16, 20 in each ear's for 8, until 7 December)
  const EAR_POINTS = ['Fundus of internal acoustic meatus', 'Geniculate ganglion', 'Second genu of facial nerve',
    "Distal end of the specimen's facial nerve", 'Oval window', 'Round window', 'Bone over the superior semicircular canal', 'Internal acoustic meatus'];
  const earLms = OWN_LMS.filter((l) => EAR_POINTS.includes(l.name));
  const lm = (...names: string[]) => OWN_LMS.filter((l) => names.includes(l.name)).map((l) => l.id);
  const gen = (side: 'L' | 'R') => OWN_LMS.find((l) => l.name === 'Geniculate ganglion' && l.side === side)?.ras as V3 | undefined;
  const FACIAL = ['Facial nerve (VII)', 'Chorda tympani', 'Greater petrosal nerve', 'Nerves in the internal acoustic meatus (VII, VIII)'];
  const arteries = OWN.filter((s) => kindOf(s) === 'artery').map((s) => s.id);
  const veins = OWN.filter((s) => kindOf(s) === 'vein').map((s) => s.id);
  const base = { boneLook: 'shell' as Look, cutAbove: null, hemi: 'both' as const };
  const nerves = OWN.filter((s) => kindOf(s) === 'nerve').map((s) => s.id);
  const bonesV3 = OWN.filter((s) => s.type === 'bone' && !isApproachPart(s)).map((s) => s.id);
  const surgical = surgicalGroups();
  const tumours = tumourGroups(surgical);
  // (the percutaneous route right after the decompression, the two trigeminal neuralgia views together)
  const perc = percutaneousGroup();
  const at = surgical.findIndex((x) => x.id === 'trigeminal_mvd');
  const surgicalViews = perc ? [...surgical.slice(0, at + 1), perc, ...surgical.slice(at + 1)] : surgical;
  return [
    {
      ...base, id: 'floor', kind: 'overview', name: 'Cranial floor', camera: 'axial', cutAbove: FLOOR_CUT_MM, focus: null, radius: 75, boneLook: undefined,
      description: `This CT’s skull base seen from above, everything over ${FLOOR_CUT_MM} mm cut away: the cranial nerves routed through its own foramina, the foramina and the floor’s landmarks (the clinoid processes, the sella, the petrous apex and others) located on it, and the temporal bones’ contents from a real ear. The arteries and veins have their own views.`,
      // (the ear's own nerves are among the nerves too: each once)
      structures: [...new Set([...bonesV3, ...nerves, ...ear])], landmarks: lm(...FORAMINA, ...FLOOR_POINTS),
    },
    {
      ...base, id: 'nerves', kind: 'system', name: 'Cranial nerves', camera: 'axial', cutAbove: FLOOR_CUT_MM, focus: null, radius: 75,
      description: 'The cranial nerves I–XII, each routed through this CT from the fitted model’s course so that it leaves the skull through the CT’s own foramen; the bone see-through.',
      structures: nerves, landmarks: lm(...FORAMINA),
    },
    {
      ...base, id: 'temporal', kind: 'overview', name: 'Temporal bones', camera: 'axial', cutAbove: 4, focus: null, radius: 70,
      description: 'Both temporal bones of one CT, seen from above with the vault cut away and the bone see-through: inside each, the facial nerve, the nerves of the internal acoustic meatus, the inner ear, the ossicles and the petrous carotid of a real ear (OpenEar specimen ALPHA) registered onto it.',
      structures: earWithCarotid, landmarks: earLms.map((l) => l.id),
    },
    ...(['R', 'L'] as const).map((side): SbGroup => ({
      ...base, id: `ear_${side.toLowerCase()}`, kind: 'region', name: side === 'R' ? 'Right temporal bone' : 'Left temporal bone',
      camera: 'lateral', hemi: side, focus: gen(side) ?? null, radius: 32,
      description: `The ${side === 'R' ? 'right' : 'left'} temporal bone from the side, the bone see-through.${side === 'L' ? ' The specimen is a right ear, mirrored here.' : ''}`,
      structures: earWithCarotid, landmarks: earLms.filter((l) => l.side === side).map((l) => l.id),
    })),
    {
      ...base, id: 'facial', kind: 'system', name: 'Facial nerve', camera: 'lateral', hemi: 'R', focus: gen('R') ?? null, radius: 30,
      description: 'The facial nerve through the temporal bone: from the internal acoustic meatus, its labyrinthine, tympanic and mastoid segments with the geniculate ganglion and the second genu, the chorda tympani and the greater petrosal nerve.',
      structures: byName(...FACIAL), landmarks: lm('Fundus of internal acoustic meatus', 'Geniculate ganglion', 'Second genu of facial nerve', "Distal end of the specimen's facial nerve"),
    },
    {
      ...base, id: 'inner_ear', kind: 'system', name: 'Inner ear', camera: 'lateral', hemi: 'R', focus: gen('R') ?? null, radius: 26,
      description: 'The perilymphatic spaces of the cochlea, vestibule and semicircular canals, with the nerves of the internal acoustic meatus and the oval and round windows.',
      structures: byName('Scala tympani', 'Scala vestibuli, vestibule and semicircular canals', 'Nerves in the internal acoustic meatus (VII, VIII)', 'Stapes'),
      landmarks: lm('Oval window', 'Round window', 'Bone over the superior semicircular canal', 'Fundus of internal acoustic meatus'),
    },
    {
      ...base, id: 'middle_ear', kind: 'system', name: 'Middle ear', camera: 'lateral', hemi: 'R', focus: gen('R') ?? null, radius: 26,
      description: 'The tympanic membrane and the ossicles, with the facial nerve’s tympanic segment above the oval window and the chorda tympani crossing the middle ear. The middle ear’s air space is not hollowed out of this CT’s bone as drawn, so the ossicles lie inside the drawn temporal bone.',
      structures: byName('Malleus', 'Incus', 'Stapes', 'Tympanic membrane', 'Chorda tympani', 'Facial nerve (VII)'), landmarks: lm('Oval window', 'Round window', 'Second genu of facial nerve'),
    },
    {
      ...base, id: 'arteries', kind: 'system', name: 'Arteries', camera: 'axial', focus: null, radius: 85,
      description: 'This CT’s own arteries: the circle of Willis and its branches from TopBrain’s expert labels of the angiogram, the carotid traced through the carotid canal and over the foramen lacerum, the cervical carotids from TotalSegmentator; the small branches this CT cannot show anchored to them (approximate). Show or hide each in the list.',
      structures: arteries, landmarks: [],
    },
    {
      ...base, id: 'veins', kind: 'system', name: 'Veins and dural sinuses', camera: 'posteriorOblique', focus: null, radius: 85,
      description: 'This CT’s own veins: the sigmoid and transverse sinuses traced through their enhanced lumen, the deep veins and the straight and superior sagittal sinuses from TopBrain’s labels, and the internal jugular veins from TotalSegmentator; the confluence of the sinuses is drawn where they meet, and short drawn segments join the vessels whose sources stop just short of one another.',
      structures: veins, landmarks: [],
    },
    ...surgicalViews,
    {
      ...base, id: 'endonasal', kind: 'approach', name: 'Endoscopic endonasal (transsphenoidal)', camera: 'frontolateral', hemi: 'both', focus: [0, 8, 0], radius: 45,
      boneLook: 'ghost', endonasal: true, info: 'endonasal',
      description: 'A 0° endoscope through one nostril to the sphenoid sinus and the sella: the lining of this CT’s nasal cavity and sinus as the scope sees it, and what lies behind its walls showing through where they are thin (the carotids, the optic nerves). The way is opened step by step (the sinus’s front wall, its septa, the sellar floor and the dura over it onto the hypophysis, modelled in this CT’s fossa, the tuberculum and planum, the upper clivus), each piece stopping short of the carotids and the nerves.',
      structures: byName('Internal carotid artery', 'Internal carotid artery (petrous and lacerum parts)', 'Optic nerve (II)', 'Optic chiasm', 'Adenohypophysis (anterior lobe)',
        'Neurohypophysis (posterior lobe)', 'Pituitary stalk', 'Cavernous sinus', 'Anterior intercavernous sinus', 'Posterior intercavernous sinus', 'Oculomotor nerve (III)', 'Trochlear nerve (IV)',
        'Abducens nerve (VI)', 'Trigeminal nerve (V)', 'Trigeminal ganglion', 'Ophthalmic artery', 'Basilar artery'),
      landmarks: lm('Optic canal'),
    },
    {
      ...base, id: 'cavernous', kind: 'system', name: 'Cavernous sinus', camera: 'anterolateral', hemi: 'R', radius: 40, info: 'cavernous',
      boneLook: 'ghost', cutAbove: 16,
      // (framed on the sinus itself)
      focus: CAVERNOUS.R.sinus.lo.map((v, i) => (v + CAVERNOUS.R.sinus.hi[i]) / 2) as V3, focusIds: byName('Cavernous sinus'),
      description: 'The right cavernous sinus modelled on this CT, see-through: the carotid in it (this CT’s own), the abducens nerve inside, the oculomotor, trochlear, ophthalmic and maxillary nerves in its lateral wall (re-routed through it in their order), the ten triangles round it as Chung 2016 defines them, and the veins that join it.',
      structures: byName('Cavernous sinus', 'Walls of the cavernous sinus', 'Internal carotid artery', 'Internal carotid artery (petrous and lacerum parts)', 'Ophthalmic artery',
        'Optic nerve (II)', 'Optic chiasm', 'Oculomotor nerve (III)', 'Trochlear nerve (IV)', 'Trigeminal nerve (V)', 'Ophthalmic nerve (V1)',
        'Maxillary nerve (V2)', 'Mandibular nerve (V3)', 'Trigeminal ganglion', 'Abducens nerve (VI)', 'Greater petrosal nerve',
        'Adenohypophysis (anterior lobe)', 'Neurohypophysis (posterior lobe)', 'Pituitary stalk', 'Anterior intercavernous sinus', 'Posterior intercavernous sinus',
        'Superior petrosal sinus', 'Inferior petrosal sinus', 'Superior ophthalmic vein', 'Inferior ophthalmic vein', 'Sphenoparietal sinus', 'Basilar venous plexus',
        ...OWN.filter((s) => kindOf(s) === 'triangle').map((s) => s.name)),
      ghost: byName('Cavernous sinus'), shell: byName('Walls of the cavernous sinus'),
      landmarks: lm('Superior orbital fissure', 'Foramen rotundum', 'Foramen ovale', 'Foramen lacerum', 'Optic canal'),
    },
    ...cisternGroups(),
    ...tumours,
    ...herniationGroups(),
  ];
}

/** The cisterns taken from this CT (v3 only; pipeline/skullbase_v3_cisterns.py, the owner's decisions of 14 December
 * 2026): a system of its own, so that the cisterns are drawn in no other view (hidden unless this view is chosen, or
 * added to another system with it); see-through, with the bone see-through and the vessels and nerves that run through or
 * past them. Each cistern's card (skullbase-atlas.ts) gives its rules, what was measured in it and what the sources say. */
function cisternGroups(): SbGroup[] {
  if (!CISTERNS) return [];
  const byName = (...ns: string[]) => [...new Set(ns.flatMap((n) => OWN.filter((s) => s.name === n).map((s) => s.id)))];
  const cs = OWN.filter((s) => kindOf(s) === 'cistern').map((s) => s.id);
  return [{
    id: 'cisterns', kind: 'system', name: 'Cisterns', camera: 'lateral', hemi: 'both', cutAbove: null, boneLook: 'shell', focus: null, radius: 35,
    focusIds: cs, description: CISTERNS_SUMMARY,
    structures: [...cs, ...byName('Basilar artery', 'Internal carotid artery', 'Posterior communicating artery', 'Posterior cerebral artery (P1–P2)',
      'Superior cerebellar artery', 'Anterior cerebral artery (A1–A2)', 'Anterior communicating artery', 'Optic nerve (II)', 'Optic chiasm', 'Optic tract',
      'Oculomotor nerve (III)', 'Trochlear nerve (IV)', 'Abducens nerve (VI)', 'Pituitary stalk')],
    ghost: cs, landmarks: [],
  }];
}

/** The tumours (v3, and v1 on Z-Anatomy's model): each grade (or site) a view of its own, drawn in the view that suits it;
 * the brain it pushes aside drawn as pushed for that view (copies that stand in for the parts, skullbase_v3_tumours.py). */
function tumourGroups(surgical: SbGroup[]): SbGroup[] {
  const byName = (...names: string[]) => OWN.filter((s) => names.includes(s.name)).map((s) => s.id);
  const base = { boneLook: 'shell' as Look, cutAbove: null, hemi: 'both' as const };
  const sbIds = new Set(OWN.map((s) => s.id));
  const pushedFor = (tag: string) => new Map(PUSHED.filter((s) => s.tumourView === tag && s.replaces).map((s) => [s.replaces!, s.id]));
  // the tumours drawn in one view (the Knosp grades: their coronal view) are framed alike, on all of them together, so
  // that going from one to another leaves the camera where it is (skullbase-atlas.ts pickGroup)
  const inView = (view: string | null) => TUMOURS.flatMap((t) => t.grades.filter((gr) => sbIds.has(gr.structure) && gr.view === view).map((gr) => gr.structure));
  const knospStructs = byName('Internal carotid artery', 'Internal carotid artery (petrous and lacerum parts)', 'Ophthalmic artery', 'Anterior cerebral artery',
    'Optic nerve (II)', 'Optic chiasm', 'Pituitary stalk', 'Cavernous sinus', 'Walls of the cavernous sinus', 'Oculomotor nerve (III)', 'Trochlear nerve (IV)',
    'Ophthalmic nerve (V1)', 'Maxillary nerve (V2)', 'Abducens nerve (VI)', 'Trigeminal ganglion', 'Anterior intercavernous sinus', 'Posterior intercavernous sinus', 'Knosp lines');
  return TUMOURS.flatMap((t) => t.grades.filter((gr) => sbIds.has(gr.structure)).map((gr): SbGroup => {
    const id = tumourGroupId(t.family, gr.id);
    const tag = t.family === 'knosp' ? '' : t.family === 'koos' ? `koos_${gr.structure.slice(-1)}` : `men_${gr.id}`;
    if (t.family === 'knosp') {
      const y0 = TUMOUR_FIT.knosp.planeY;
      return {
        ...base, id, kind: 'tumour', name: `Pituitary adenoma, Knosp ${gr.id}`, camera: 'coronal', hemi: 'both', cutAbove: null, boneLook: 'ghost',
        focus: null, focusIds: inView(null), radius: 24, description: t.summary,
        structures: [...knospStructs, gr.structure], landmarks: [], ghost: byName('Cavernous sinus'), shell: byName('Walls of the cavernous sinus'),
        tumour: { family: t.family, grade: gr.id }, section: { normal: [0, 1, 0], point: [0, y0, 0] },
      };
    }
    const host = surgical.find((x) => x.id === gr.view);
    if (!host) throw new Error(`tumour ${id}: no view ${gr.view}`);
    const swap = pushedFor(tag);
    return {
      ...host, id, kind: 'tumour', name: t.family === 'koos' ? `Vestibular schwannoma, Koos ${gr.id}` : `${gr.label} meningioma`,
      description: t.summary, focusIds: [...inView(gr.view), ...(host.focusIds ?? []).slice(0, 1)], radius: Math.max(host.radius, 55),
      structures: [...host.structures.map((x) => swap.get(x) ?? x), gr.structure], tumour: { family: t.family, grade: gr.id },
      keepLeft: host.structures.filter((x) => swap.has(x) && !HOLDS_LEFT.has(swap.get(x)!)).map((x): [string, string] => [x, swap.get(x)!]),
      // (opened onto the tumour: the cerebellum retracted, the frontal lobe lifted)
      morphDefault: { ...host.morphDefault },
    };
  }));
}

/** v1's temporal-bone views, as v3's: Z-Anatomy's own ear (its cochlea, vestibule and semicircular canals, ossicles,
 * tympanic membrane, facial and vestibulocochlear nerves), with the geniculate ganglion, the second genu, the oval window,
 * the bone over the superior canal and the greater petrosal nerve drawn by rule on it (skullbase_v1_ear.py). */
function v1EarGroups(): SbGroup[] {
  const byName = (...names: string[]) => OWN.filter((s) => names.includes(s.name)).map((s) => s.id);
  const lm = (...names: string[]) => OWN_LMS.filter((l) => names.includes(l.name)).map((l) => l.id);
  const gen = (side: 'L' | 'R') => OWN_LMS.find((l) => l.name === 'Geniculate ganglion' && l.side === side)?.ras as V3 | undefined;
  const EAR = ['Cochlea', 'Vestibule and semicircular canals', 'Malleus', 'Incus', 'Stapes', 'Tympanic membrane', 'Facial nerve (VII)',
    'Vestibulocochlear nerve (VIII)', 'Cochlear nerve', 'Vestibular nerve', 'Greater petrosal nerve', 'Internal carotid artery'];
  const EAR_LMS = ['Internal acoustic meatus', 'Stylomastoid foramen', 'Geniculate ganglion', 'Second genu of facial nerve', 'Oval window',
    'Bone over the superior semicircular canal', 'Arcuate eminence', 'Tegmen tympani', 'Apex of petrous part'];
  const base = { boneLook: 'shell' as Look, cutAbove: null, hemi: 'both' as const };
  const drawn = 'The geniculate ganglion, the second genu, the oval window, the bone over the superior canal and the greater petrosal nerve are drawn by rule on Z-Anatomy’s own ear and nerve, which do not have them.';
  return [
    {
      ...base, id: 'temporal', kind: 'overview', name: 'Temporal bones', camera: 'axial', cutAbove: 4, focus: null, radius: 70,
      description: `Both temporal bones of the Z-Anatomy model, seen from above with the vault cut away and the bone see-through: inside each, its facial and vestibulocochlear nerves, cochlea, vestibule and semicircular canals, ossicles and carotid. ${drawn}`,
      structures: byName(...EAR), landmarks: lm(...EAR_LMS),
    },
    ...(['R', 'L'] as const).map((side): SbGroup => ({
      ...base, id: `ear_${side.toLowerCase()}`, kind: 'region', name: side === 'R' ? 'Right temporal bone' : 'Left temporal bone',
      camera: 'lateral', hemi: side, focus: gen(side) ?? null, radius: 32,
      description: `The ${side === 'R' ? 'right' : 'left'} temporal bone of the Z-Anatomy model from the side, the bone see-through. ${drawn}`,
      structures: byName(...EAR), landmarks: OWN_LMS.filter((l) => EAR_LMS.includes(l.name) && l.side === side).map((l) => l.id),
    })),
    {
      ...base, id: 'facial', kind: 'system', name: 'Facial nerve', camera: 'lateral', hemi: 'R', focus: gen('R') ?? null, radius: 30,
      description: 'Z-Anatomy’s facial nerve through the temporal bone, from the internal acoustic meatus to the stylomastoid foramen (its chorda tympani drawn with it), with the geniculate ganglion at its first genu, the second genu (both drawn by rule on its course) and the greater petrosal nerve (drawn by rule).',
      structures: byName('Facial nerve (VII)', 'Greater petrosal nerve', 'Vestibulocochlear nerve (VIII)'),
      landmarks: lm('Internal acoustic meatus', 'Geniculate ganglion', 'Second genu of facial nerve', 'Stylomastoid foramen'),
    },
    {
      ...base, id: 'inner_ear', kind: 'system', name: 'Inner ear', camera: 'lateral', hemi: 'R', focus: gen('R') ?? null, radius: 26,
      description: 'Z-Anatomy’s cochlea and its vestibule with the semicircular canals, the cochlear and vestibular nerves and the stapes in the oval window (the window drawn by rule at the footplate’s centre).',
      structures: byName('Cochlea', 'Vestibule and semicircular canals', 'Cochlear nerve', 'Vestibular nerve', 'Vestibulocochlear nerve (VIII)', 'Stapes'),
      landmarks: lm('Oval window', 'Bone over the superior semicircular canal', 'Internal acoustic meatus'),
    },
    {
      ...base, id: 'middle_ear', kind: 'system', name: 'Middle ear', camera: 'lateral', hemi: 'R', focus: gen('R') ?? null, radius: 26,
      description: 'Z-Anatomy’s tympanic membrane and ossicles, with its facial nerve’s tympanic segment above the oval window (its chorda tympani is drawn with the facial nerve).',
      structures: byName('Malleus', 'Incus', 'Stapes', 'Tympanic membrane', 'Facial nerve (VII)'), landmarks: lm('Oval window', 'Second genu of facial nerve'),
    },
  ];
}

/** v1's cavernous sinus view, as v3's: Z-Anatomy's sinus, carotid and nerves, the walls and the ten triangles drawn by
 * rule on them (skullbase_v1_cavernous.py). */
function v1CavernousGroup(): SbGroup {
  const byName = (...names: string[]) => OWN.filter((s) => names.includes(s.name)).map((s) => s.id);
  const lm = (...names: string[]) => OWN_LMS.filter((l) => names.includes(l.name)).map((l) => l.id);
  return {
    id: 'cavernous', kind: 'system', name: 'Cavernous sinus', camera: 'anterolateral', hemi: 'R', radius: 40, info: 'cavernous',
    boneLook: 'ghost', cutAbove: 16,
    focus: CAVERNOUS.R.sinus.lo.map((v, i) => (v + CAVERNOUS.R.sinus.hi[i]) / 2) as V3, focusIds: byName('Cavernous sinus'),
    description: 'Z-Anatomy’s right cavernous sinus, see-through: its carotid in it, its oculomotor, trochlear, abducens and trigeminal nerves with the three divisions, the walls drawn round it by rule and the ten triangles round it as Chung 2016 defines them, drawn on its nerves and landmarks.',
    structures: byName('Cavernous sinus', 'Walls of the cavernous sinus', 'Internal carotid artery', 'Ophthalmic artery', 'Optic nerve (II)', 'Optic chiasm',
      'Oculomotor nerve (III)', 'Trochlear nerve (IV)', 'Trigeminal nerve (V)', 'Ophthalmic nerve (V1)', 'Maxillary nerve (V2)', 'Mandibular nerve (V3)',
      'Abducens nerve (VI)', 'Greater petrosal nerve', 'Adenohypophysis', 'Neurohypophysis', 'Pituitary stalk', 'Anterior intercavernous sinus', 'Posterior intercavernous sinus',
      'Superior petrosal sinus', 'Inferior petrosal sinus', 'Superior ophthalmic vein', 'Inferior ophthalmic vein',
      ...OWN.filter((s) => kindOf(s) === 'triangle').map((s) => s.name)),
    ghost: byName('Cavernous sinus'), shell: byName('Walls of the cavernous sinus'),
    landmarks: lm('Superior orbital fissure', 'Foramen rotundum', 'Foramen ovale', 'Foramen lacerum', 'Optic canal', 'Anterior clinoid process', 'Posterior clinoid process', 'Apex of petrous part'),
  };
}

/** v1's endoscopic endonasal view, as v3's: the Z-Anatomy model's nose, sphenoid sinus and sella as fields the burr cuts
 * (skullbase_v1_endonasal.py). */
function v1EndonasalGroup(): SbGroup {
  const byName = (...names: string[]) => OWN.filter((s) => names.includes(s.name)).map((s) => s.id);
  return {
    id: 'endonasal', kind: 'approach', name: 'Endoscopic endonasal (transsphenoidal)', camera: 'frontolateral', hemi: 'both', cutAbove: null,
    focus: [0, 8, 0], radius: 45, boneLook: 'ghost', endonasal: true, info: 'endonasal',
    description: 'A 0° endoscope through one side of the nose to the sphenoid sinus and the sella, on the Z-Anatomy model: its bare bone (it has no mucosa) as the scope sees it, and what lies behind thin walls showing through (the carotids, the optic nerves). The way is opened step by step (the sinus’s front wall, its septa, the sellar floor and the dura over it onto Z-Anatomy’s hypophysis, the tuberculum and planum, the upper clivus), each piece stopping short of the carotids and the nerves.',
    structures: byName('Internal carotid artery', 'Optic nerve (II)', 'Optic chiasm', 'Adenohypophysis', 'Neurohypophysis', 'Pituitary stalk', 'Cavernous sinus',
      'Anterior intercavernous sinus', 'Posterior intercavernous sinus', 'Oculomotor nerve (III)', 'Trochlear nerve (IV)', 'Abducens nerve (VI)',
      'Trigeminal nerve (V)', 'Ophthalmic artery', 'Basilar artery'),
    landmarks: OWN_LMS.filter((l) => l.name === 'Optic canal').map((l) => l.id),
  };
}

export const SB_GROUPS: SbGroup[] = SB_MODEL === 'v3' ? temporalGroups() : [
  // (v1: neither trigeminal neuralgia view: Z-Anatomy's root enters the front of the pons, and Härtel's axis cannot be
  // drawn on its bone, trigeminal-text.ts V1_NO_MVD, V1_NO_PERC)
  ...(SB_MODEL === 'zanatomy' ? surgicalGroups() : []),
  ...(SB_MODEL === 'zanatomy' ? v1EarGroups() : []),
  ...(SB_MODEL === 'zanatomy' ? [v1CavernousGroup(), v1EndonasalGroup()] : []),
  ...(SB_MODEL === 'zanatomy' ? tumourGroups(surgicalGroups()) : []),
  {
    id: 'floor', kind: 'overview', name: 'Cranial floor', camera: 'axial', hemi: 'both', cutAbove: FLOOR_CUT_MM, focus: null, radius: 75,
    description: `The cranial bones of the model with everything above ${FLOOR_CUT_MM} mm (over the hypophysial fossa) cut away, seen from above. Use the regions to see what passes each opening, and the bones for their labelled landmarks.`,
    structures: bones.map((b) => b.id), landmarks: [],
  },
  ...REGIONS.map((r): SbGroup => ({
    id: `near_${slug(r.landmark)}`, kind: 'region', name: `Around the ${r.landmark.toLowerCase()}`, camera: 'axial', hemi: 'both',
    cutAbove: Math.round(r.ras[2] + 12), focus: r.ras as V3, radius: Math.max(45, r.radiusMm + 25),
    description: `Every structure of the model that comes within ${r.radiusMm} mm of the ${r.landmark.toLowerCase()} landmark, measured from the model (nearest point of each bone, vessel or nerve). Distances are listed on each card.`,
    structures: r.structures.map((s) => s.id),
    landmarks: OWN_LMS.filter((l) => r.landmarks.includes(l.name)).map((l) => l.id),
  })),
  {
    id: 'nerves', kind: 'system', name: 'Cranial nerves', camera: 'axial', hemi: 'both', cutAbove: FLOOR_CUT_MM, focus: null, radius: 75,
    description: 'All cranial nerves of the model (I–XII) and their branches, cropped to the head. Show or hide each one in the list.',
    structures: ofKind('nerve'), landmarks: [],
  },
  {
    id: 'arteries', kind: 'system', name: 'Arteries', camera: 'axial', hemi: 'both', cutAbove: null, focus: null, radius: 85,
    description: `The arteries kept for skull-base teaching, by system: ${SB_MANIFEST.arterySystems.join(', ').toLowerCase()}. Other external carotid branches (to the face, scalp, jaw and nose), distal cortical branches and small orbital branches of the model are left out. Show or hide each one in the list.`,
    structures: ofKind('artery'), landmarks: [],
  },
  {
    id: 'veins', kind: 'system', name: 'Veins and dural sinuses', camera: 'posteriorOblique', hemi: 'both', cutAbove: null, focus: null, radius: 85,
    description: 'Veins and dural venous sinuses of the model inside the head, with the cavernous sinus as a surface.',
    structures: [...ofKind('vein'), ...SB_MANIFEST.structures.filter((s) => s.name === 'Cavernous sinus').map((s) => s.id)], landmarks: [],
  },
  ...BONE_GROUPS.map(([name, members]): SbGroup => ({
    id: `bone_${slug(name)}`, kind: 'bone', name, camera: 'axial', hemi: 'both', cutAbove: FLOOR_CUT_MM, focus: null, radius: 75,
    description: name === 'All bones'
      ? 'Every bone of the model with all its landmarks at once. Choose a single bone for fewer labels, or set Labels to Hover.'
      : `${members.join(' and ')} with the landmarks Z-Anatomy labels on ${members.length > 1 ? 'them' : 'it'}. The landmark list follows Z-Anatomy’s anatomical hierarchy (Terminologia Anatomica names).`,
    structures: bones.filter((b) => members.includes(b.name)).map((b) => b.id),
    landmarks: (name === 'All bones' ? OWN_LMS : OWN_LMS.filter((l) => members.includes(l.bone))).map((l) => l.id),
  })),
];
export const SB_GROUP = new Map(SB_GROUPS.map((g) => [g.id, g]));

/** A view lists each structure and each landmark once: a repeat shows twice in the panel and is counted twice in the
 * legend. Returns what is repeated, per view (empty when all is well). */
export function crossCheckGroups(): string[] {
  const errs: string[] = [];
  for (const g of SB_GROUPS) {
    for (const [what, ids] of [['structure', g.structures], ['landmark', g.landmarks], ['structure listed first', g.key ?? []]] as const) {
      const twice = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
      if (twice.length) errs.push(`view ${g.id}: ${what} listed twice: ${twice.join(', ')}`);
    }
    // what a view lists first, it draws
    for (const id of g.key ?? []) if (!g.structures.includes(id)) errs.push(`view ${g.id}: ${id} is listed first but not drawn`);
    // a view whose camera is placed by its data has that place
    if (g.camera === 'aim' && !g.aim) errs.push(`view ${g.id}: camera 'aim' without a place for it`);
    // what the needle's read-out names as near it, the view draws
    const drawn = new Set(g.structures.map((id) => SB.get(id)?.name));
    for (const n of g.needle?.nearest ?? []) if (!drawn.has(n.name)) errs.push(`view ${g.id}: the needle's read-out names ${n.name}, which the view does not draw`);
    // a herniation view's copies and guide are drawn in that view only; there, each copy stands in for its part, which
    // the view does not draw, and every part the view draws that has a copy for it is drawn as the copy
    for (const id of g.structures) {
      const s = SB.get(id);
      if (s?.herniationView && s.herniationView !== g.id) errs.push(`view ${g.id}: draws ${id}, which is for the view ${s.herniationView} only`);
    }
    if (g.kind === 'herniation') {
      const copies = PUSHED.filter((s) => s.herniationView === g.id);
      if (!copies.length) errs.push(`view ${g.id}: no copies`);
      for (const c of copies) {
        if (!g.structures.includes(c.id)) errs.push(`view ${g.id}: its copy ${c.id} is not drawn`);
        if (g.structures.includes(c.replaces ?? '')) errs.push(`view ${g.id}: draws ${c.replaces} beside its copy ${c.id}`);
        if (!c.morph) errs.push(`view ${g.id}: its copy ${c.id} has no morph target`);
      }
      if (!g.structures.some((id) => SB.get(id)?.category === 'guide' && SB.get(id)?.herniationView === g.id)) errs.push(`view ${g.id}: no guide`);
      if (!g.morphs?.length || g.morphs.some((m) => !g.morphDefault?.[m])) errs.push(`view ${g.id}: its shape does not open at full`);
    }
  }
  return errs;
}
/** the group a page opens on */
export const DEFAULT_GROUP = SB_GROUPS[0].id;

/** A view's own items (a surgical view's parts, a tumour, surgical or herniation view's moved copies, a herniation view's
 * guide) are drawn in the views that list them only: is this one such an item, and not in the view g? */
export function ownedElsewhere(id: string, g: SbGroup): boolean {
  const s = SB.get(id);
  return !!s && (isApproachPart(s) || !!s.pushedFrom || !!s.herniationView) && !g.structures.includes(id);
}
/** What a link's selection stands for in the view g: itself, or, for another view's own item, the part it is a copy of
 * (when g may show that part), or nothing (the viewer draws whatever is selected, so the item would show outside its view). */
export function selIn(sel: string | null, g: SbGroup): string | null {
  if (!sel || !ownedElsewhere(sel, g)) return sel;
  const part = SB.get(sel)?.replaces;
  return part && !ownedElsewhere(part, g) ? part : null;
}

/** Systems shown together: the first one's camera, side and focus; the others' structures and landmarks added to it. */
export function viewGroup(grp: string, also: readonly string[] = []): SbGroup {
  const g = SB_GROUP.get(grp) ?? SB_GROUP.get(DEFAULT_GROUP)!;
  const more = also.map((id) => SB_GROUP.get(id)).filter((x): x is SbGroup => !!x && x.kind === 'system' && g.kind === 'system' && x.id !== g.id);
  if (!more.length) return g;
  const all = [g, ...more];
  return {
    ...g,
    name: all.map((x) => x.name).join(' + '),
    description: all.map((x) => x.description).join(' '),
    structures: [...new Set(all.flatMap((x) => x.structures))],
    landmarks: [...new Set(all.flatMap((x) => x.landmarks))],
    focus: null,
    radius: Math.max(...all.map((x) => x.radius)),
  };
}

/** The cut-away height for systems shown together: the least restrictive of theirs (none if any has none). */
export function combinedCut(ids: readonly string[]): number | null {
  const cuts = ids.map((id) => SB_GROUP.get(id)?.cutAbove ?? null);
  return cuts.some((c) => c === null) ? null : Math.max(...(cuts as number[]));
}
