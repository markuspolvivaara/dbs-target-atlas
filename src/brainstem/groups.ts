import type { CameraPreset } from '../data/schema';
import { BS_MANIFEST, DBS_NUCLEI, ofKind, OWN_TRACTS, TRACTS } from './index';
import { SYNDROMES, syndromeView, type BsSyndrome } from './syndromes';

/**
 * Views of the brainstem page. Each draws some structures highlighted (`key`) and others faintly for orientation
 * (`context`); the brainstem's surface is drawn solid where the view is about its surface (the entry zones) and
 * see-through where it is about what lies inside.
 */
export interface BsGroup {
  id: string;
  kind: 'overview' | 'inside' | 'zones' | 'syndrome';
  name: string;
  description: string;
  key: string[];
  context: string[];
  /** how the brainstem's own surface is drawn */
  surface: 'solid' | 'shell' | 'ghost';
  camera: CameraPreset;
  radius: number;
  /** safe entry zones: the part of the brainstem they lie on */
  region?: 'midbrain' | 'pons' | 'floor' | 'medulla';
}

const FEATURES = ofKind('feature');
const CSF = ofKind('csf');
const NERVES = ofKind('nerve');
const ARTERIES = ofKind('artery');
const zonesIn = (r: string) => BS_MANIFEST.structures.filter((s) => s.category === 'sez' && s.bsRegion === r).map((s) => s.id);

/** A syndrome's view: its lesion and the structures of the signs that are lost, with what the card names as spared drawn
 * faintly. From the front, where a left and a right lesion are seen equally well, framed at the lesion's height. */
const syndromeGroup = (s: BsSyndrome): BsGroup => {
  const of = (lost: boolean) => s.rows.filter((r) => (r.state === 'lost') === lost).flatMap((r) => r.ids);
  const key = [...new Set(of(true))];
  return {
    id: syndromeView(s.id), kind: 'syndrome', name: s.name, camera: 'coronal', radius: 28, surface: 'shell', description: s.line.text,
    key: [s.lesion, ...key], context: [...new Set([...of(false), ...s.spares.flatMap((x) => x.ids)])].filter((id) => !key.includes(id)),
  };
};

export const BS_GROUPS: BsGroup[] = [
  {
    id: 'overview', kind: 'overview', name: 'Brainstem and cranial nerves', camera: 'coronal', radius: 48, surface: 'solid',
    description: 'The midbrain, pons and medulla with their surface features and cranial nerves III–XII where they leave the brainstem. Use the views below for what lies inside and for the safe entry zones.',
    key: [...FEATURES, ...NERVES], context: [],
  },
  {
    id: 'cn_nuclei', kind: 'inside', name: 'Cranial nerve nuclei', camera: 'posterior', radius: 45, surface: 'shell',
    description: 'The nuclei of cranial nerves III–XII inside the see-through brainstem, with the nerves. The nuclei are simple shapes for their position and extent, most of them the model’s, some moved or drawn anew where atlases have them: approximate.',
    key: [...ofKind('cnNucleus'), ...NERVES], context: CSF,
  },
  {
    id: 'arousal', kind: 'inside', name: 'Ascending arousal network', camera: 'sagittal', radius: 42, surface: 'shell',
    description: 'The ten brainstem nuclei of the Harvard Ascending Arousal Network atlas 2.0, annotated on ex vivo MRI with histology, in MNI space.',
    key: ofKind('aan'), context: [...CSF, 'rn', 'snr', 'snc'],
  },
  {
    id: 'tracts', kind: 'inside', name: 'Tracts and deep nuclei', camera: 'sagittal', radius: 55, surface: 'ghost',
    description: 'The long tracts and cerebellar peduncles of the brainstem from the white-matter section (HCP-1065 tractography, drawn as streamlines), with the red nucleus, substantia nigra, subthalamic nucleus and dentate nucleus from the DBS section’s atlases. Four tracts that atlas lacks are drawn from an earlier atlas of the same group (HCP-YA), every streamline it has for them: the medial longitudinal fasciculus, the central tegmental tract, the spinothalamic tract and the lateral lemniscus. In the pons these four and the medial lemniscus have been moved to where anatomical atlases have them. The HCP-YA atlas ends near z = −50 mm, about where the pons meets the medulla; below that only the medial lemniscus and the spinothalamic tract are drawn on, by rule. Each one’s card says how it is drawn. Choose a tract and the others fade back, so that it can be seen among them.',
    key: [...TRACTS, ...OWN_TRACTS, ...DBS_NUCLEI.filter((x) => x !== 'thal')], context: ['thal'],
  },
  {
    id: 'arteries', kind: 'overview', name: 'Arteries', camera: 'coronal', radius: 50, surface: 'solid',
    description: 'The vertebral and basilar arteries and their branches next to the brainstem, from the model: approximate, and arteries vary between people.',
    key: ARTERIES, context: NERVES,
  },
  {
    id: 'sez_all', kind: 'zones', name: 'All safe entry zones', camera: 'sagittal', radius: 48, surface: 'solid',
    description: 'Every safe entry zone drawn here, on the brainstem’s surface (the perioculomotor line lies inside the peduncle for now). Choose a part of the brainstem for its zones, or a zone for what the sources say about it.',
    key: ofKind('sez'), context: [...NERVES, ...FEATURES],
  },
  {
    id: 'sez_midbrain', kind: 'zones', name: 'Midbrain', camera: 'posteriorOblique', radius: 32, surface: 'solid', region: 'midbrain',
    description: 'Entry zones of the midbrain: in front beside the oculomotor nerve, on its side, and above and below the colliculi.',
    key: zonesIn('midbrain'), context: [...NERVES, ...FEATURES, ...ARTERIES],
  },
  {
    id: 'sez_pons', kind: 'zones', name: 'Ventral pons', camera: 'coronal', radius: 34, surface: 'solid', region: 'pons',
    description: 'Entry zones on the front and side of the pons, next to the oculomotor and trigeminal nerves.',
    key: zonesIn('pons'), context: [...NERVES, ...FEATURES, ...ARTERIES],
  },
  {
    id: 'sez_floor', kind: 'zones', name: 'Floor of the fourth ventricle', camera: 'posterior', radius: 30, surface: 'solid', region: 'floor',
    description: 'Entry zones on the floor of the fourth ventricle, around the facial colliculus. The ventricle itself is hidden in this view. Under the floor lie the abducens, facial and hypoglossal nuclei and, beside the midline, the medial longitudinal fasciculus, the medial border of the suprafacial and infrafacial triangles (from the HCP-YA atlas, moved in the pons to where Rushmore 2020 has it; the atlas ends near z = −50 mm, so it is not drawn under the lower, medullary part of the floor). Choose one in this view’s card to see it through the floor; the fasciculus is drawn only then, with the others.',
    key: zonesIn('floor'), context: [...FEATURES, ...ofKind('cnNucleus').filter((id) => /abducens|facial|hypoglossal/.test(id)), 'bs_t_mlf'],
  },
  {
    id: 'sez_medulla', kind: 'zones', name: 'Medulla', camera: 'posteriorOblique', radius: 32, surface: 'solid', region: 'medulla',
    description: 'Entry zones of the medulla: around the olive in front and at the side, and the sulci on its back below the obex.',
    key: zonesIn('medulla'), context: [...NERVES, ...FEATURES, ...ARTERIES],
  },
  ...SYNDROMES.map(syndromeGroup),
];
export const BS_GROUP = new Map(BS_GROUPS.map((g) => [g.id, g]));
