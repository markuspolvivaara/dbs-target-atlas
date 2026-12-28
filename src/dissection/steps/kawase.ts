import type { Approach, Step } from '../types';
import { both, dxBoth, find, FLORES, lab, NGUYEN, opt, piece, RR, SEVGI, SIGNORETTI, src, TAYEBI } from './common';

/**
 * Supine 2: the anterior petrosectomy (Kawase), six steps (milestone 3 of the skull base dissection module).
 *
 * The text is the lab programme's (the owner's prompt, .claude/dissection-module/PROMPT.md, "Supine 2"), cut into
 * sentences and otherwise kept as written, with "V3" written out as the mandibular nerve (the owner's wording rule). A
 * sentence is 'sourced' only where the support map (.claude/dissection-module/refs/REPORT.txt, statements S2.1.1 to
 * S2.6.5) marks it fully supported by the papers read in full; S2.4.1 rests on Flores-Justa 2021 (the rhomboid's
 * limits and the structures at risk in the drilling), not on Salgado-Lopez 2022, read only as an abstract. Figures and
 * tables are cited by their label, checked in the saved texts (refs/texts/).
 *
 * Drawn on the skull base module's Kawase view (Skull base v3), the bone in two stages on either side (milestone 4:
 * src/dissection/bone.ts): the temporal craniotomy from step 1 (the lab's steps begin after it), the apex drilled within
 * the rhomboid at step 5, outlined "to be removed" before. The `find` ids are quoted from
 * src/data/generated/sbv3-manifest.json, sbv3-landmarks.json and dissection-manifest.json; what the model lacks is under
 * `notShown` (gap list: .claude/dissection-module/gaps/REPORT.txt, rows S2.1 to S2.6).
 */

const V3 = find('Mandibular nerve', 'tb_mandibular_nerve_v3');
const GSPN = find('Greater petrosal nerve', 'tb_greater_petrosal_nerve');
const GANGLION = find('Trigeminal ganglion', 'tb_trigeminal_ganglion');
const CAROTID = find('Petrous carotid', 'tb_internal_carotid_artery_petrous_and_lacerum_parts');
const MEATUS = find('Internal acoustic meatus', ...both('internal_acoustic_meatus'));
// (the nerves in the meatus are drawn as the facial and vestibulocochlear nerves themselves: their own entry, so the meatus' points are not framed on their whole courses)
const NERVES_VII_VIII = find('Facial and vestibulocochlear nerves', 'tb_facial_nerve_vii', 'tb_vestibulocochlear_nerve_viii');
const COCHLEA = find('Cochlea and labyrinth', 'tb_scala_tympani', 'tb_scala_vestibuli_vestibule_and_semicircular_canals');
const APEX = find('Petrous apex', ...both('apex_of_petrous_part'));
const RHOMBOID = find('Rhomboid outline', 'sb_appr_kawase__guide', 'dx_kawase_l__guide');
const RIDGE = find('Petrous ridge', ...dxBoth('petrous_ridge'));
const HIATUS = find('Hiatus of the greater petrosal nerve', ...dxBoth('hiatus_of_the_greater_petrosal_nerve'));
const IMPRESSION = find('Trigeminal impression', ...dxBoth('trigeminal_impression'));
const AT_RISK = ['tb_internal_carotid_artery_petrous_and_lacerum_parts', 'tb_scala_tympani', 'tb_scala_vestibuli_vestibule_and_semicircular_canals', 'tb_facial_nerve_vii', 'tb_vestibulocochlear_nerve_viii'];

/** the steps' framing on a wide, short stage (a tablet held upright at the table): the middle fossa, as steps 5 and 6
 * frame it, rather than the whole head (the review's UI-12) */
const WIDE = 45;

const NO_DURA = 'The dura: not in this model.';
// (the nerves stop short of the meatus' fundus on this model: the facial nerve's derivation gives the stretch not drawn;
// the review's KAW-9)
const MEATAL_NERVES = 'The facial and vestibulocochlear nerves at the lateral end of the internal acoustic meatus: this CT does not show the canal there, so they stop a few millimetres short of the fundus (facial nerve 4.9 mm right, 3.7 mm left).';
const NO_RIDGE = 'The petrous ridge as a line: marked by one point, its crest above the internal acoustic meatus.';
const EAR = 'The cochlea as its own structure: the model has the registered ear’s scala tympani, and its scala vestibuli drawn with the vestibule and the semicircular canals.';

const steps: Omit<Step, 'id' | 'approach' | 'station'>[] = [
  {
    n: 1, title: 'Foramina of the middle fossa floor',
    do: [
      src('Elevate temporal dura.', [FLORES, SIGNORETTI]),
      src('Middle meningeal artery at foramen spinosum; mandibular nerve at foramen ovale; V2 at foramen rotundum.', [TAYEBI]),
      src('Identify the artery before releasing dural tethering.', [SIGNORETTI, FLORES]),
    ],
    find: [
      find('Foramen spinosum', ...both('foramen_spinosum')), find('Middle meningeal artery', 'tb_middle_meningeal_artery'),
      find('Foramen ovale', ...both('foramen_ovale')), V3,
      find('Foramen rotundum', ...both('foramen_rotundum')), find('Maxillary nerve (V2)', 'tb_maxillary_nerve_v2'),
    ],
    limits: [],
    ifMissing: [lab('If the dural plane is gone, only the foramina remain.')],
    options: [],
    atRisk: [],
    camera: 'subtemporal', bone: 'craniotomy', radius: 80, wideRadius: WIDE, morphs: {},
    notShown: ['The temporal dura and its tethering: not in this model.'],
  },
  {
    n: 2, title: 'The greater petrosal nerve',
    do: [
      src('Find it at its hiatus and follow it towards foramen lacerum.', [NGUYEN, FLORES, TAYEBI]),
      src('Lift the dura from posterior to anterior and leave the nerve on the floor.', [SIGNORETTI, SEVGI]),
    ],
    find: [GSPN, HIATUS, find('Geniculate ganglion', ...both('geniculate_ganglion')), find('Facial nerve', 'tb_facial_nerve_vii'), find('Foramen lacerum', ...both('foramen_lacerum')), CAROTID],
    limits: [
      lab('Traction reaches the facial nerve at the geniculate ganglion.'),
      src('The horizontal petrous carotid lies deep to the nerve; the groove alone does not give its exact course.', [TAYEBI, FLORES]),
    ],
    ifMissing: [],
    options: [opt('Sometimes the greater petrosal nerve has to be cut to avoid injury to the facial nerve during the dural dissection.', [FLORES])],
    atRisk: ['tb_internal_carotid_artery_petrous_and_lacerum_parts'],
    camera: 'subtemporal', bone: 'craniotomy', radius: 80, wideRadius: WIDE, morphs: {},
    notShown: [
      'The sphenopetrosal groove: not marked on this model; the nerve is drawn by rule from the geniculate ganglion towards foramen lacerum, and its hiatus is where it leaves the bone as drawn.',
      NO_DURA,
    ],
  },
  {
    n: 3, title: 'Surface landmarks of the rhomboid',
    do: [
      src('Mandibular nerve and the trigeminal ganglion, the greater petrosal nerve, the arcuate eminence, the petrous ridge.', [SEVGI, NGUYEN], [{ ref: SEVGI, label: 'Fig. 3A' }]),
      lab('Project the internal acoustic meatus from its porus on the posterior face and check it from above.'),
    ],
    // (the arcuate eminence marked where this CT's bone lies over the registered ear's superior semicircular canal, the
    // rhomboid's own corner; the fitted model's eminence point lies 6 to 7 mm further forward: the review's KAW-2)
    find: [V3, GANGLION, GSPN, find('Arcuate eminence', ...both('bone_over_the_superior_semicircular_canal')), RIDGE, APEX, MEATUS, RHOMBOID],
    limits: [
      src('The 60° estimate between the greater petrosal nerve and the meatus varies, and the arcuate eminence does not reliably mark the superior semicircular canal.', [TAYEBI, NGUYEN, FLORES], [{ ref: NGUYEN, label: 'Table 4' }]),
      lab('If the projection is uncertain, limit the window.'),
    ],
    ifMissing: [],
    options: [],
    atRisk: [],
    camera: 'subtemporal', bone: 'craniotomy', radius: 80, wideRadius: WIDE, morphs: {},
    notShown: [
      'The rhomboid outline: drawn by the skull base module’s rule on this model’s landmarks (on the right, its Kawase view’s own), not a structure.',
      NO_RIDGE,
      'The superior semicircular canal on its own: the model draws the vestibule and the semicircular canals as one structure.',
      'The projection of the meatus onto the floor: not drawn; the meatus is marked at its opening, and the nerves in it are drawn, stopping a few millimetres short of its fundus.',
    ],
  },
  {
    n: 4, title: 'The limits, named before drilling',
    do: [
      src('Petrous ridge, mandibular nerve, carotid under the greater petrosal nerve, internal acoustic meatus, cochlea.', [FLORES]),
      lab('The cochlea lies in the angle between the greater petrosal nerve and the meatus, behind the carotid genu.'),
      src('Inferior petrosal sinus limits depth.', [SIGNORETTI, RR]),
    ],
    find: [RIDGE, APEX, V3, CAROTID, GSPN, MEATUS, NERVES_VII_VIII, COCHLEA, find('Inferior petrosal sinus', 'sb_inferior_petrosal_sinus'), RHOMBOID],
    limits: [
      src('Carotid and cochlea stay covered.', [SEVGI, FLORES]),
      lab('The meatus is not opened.'),
    ],
    ifMissing: [],
    options: [opt('The drilling unroofs the internal acoustic meatus and exposes its dura.', [FLORES, SEVGI], [{ ref: FLORES, label: 'Fig. 3D' }])],
    atRisk: AT_RISK,
    camera: 'subtemporal', bone: 'craniotomy', radius: 80, wideRadius: WIDE, morphs: {},
    notShown: [
      NO_RIDGE,
      'The carotid genu as a point: not marked; the petrous carotid is drawn whole.',
      EAR,
      MEATAL_NERVES,
    ],
  },
  {
    n: 5, title: 'Drilling the apex',
    do: [
      lab('Start medially at the trigeminal impression.'),
      src('Hollow under irrigation and expand to the confirmed limits.', [FLORES, SEVGI]),
      lab('Expand until posterior fossa dura appears anterior to the meatus.'),
    ],
    find: [find('Petrous apex drilled', ...piece('kawase', 'rhomboid')), IMPRESSION, APEX, GANGLION, CAROTID, MEATUS, NERVES_VII_VIII, COCHLEA],
    limits: [
      lab('A second observer confirms the posterior face with the drill stopped.'),
      lab('Stop at a smaller opening if the deep limits are unclear.'),
    ],
    ifMissing: [],
    options: [
      opt('The drilling starts between the greater petrosal nerve and the arcuate eminence.', [FLORES]),
      opt('The drilling starts at the petrous ridge and is expanded towards the trigeminal ganglion, along the greater petrosal nerve and towards the arcuate eminence.', [SEVGI]),
    ],
    atRisk: AT_RISK,
    camera: 'subtemporal', bone: 'rhomboid', radius: 45, morphs: {},
    notShown: [
      'The posterior fossa dura: not in this model.',
      MEATAL_NERVES,
    ],
  },
  {
    n: 6, title: 'Beyond the window (reference view only)',
    do: [
      src('Facial and vestibulocochlear nerves with the anterior inferior cerebellar artery.', [SEVGI], [{ ref: SEVGI, label: 'Fig. 3C' }]),
      src('Abducens nerve towards Dorello’s canal.', [RR, SEVGI], [{ ref: SEVGI, label: 'Fig. 3D' }]),
      // (the lab's: Rodriguez Rubio 2021 gives the limit for a petrous apicectomy through a retrosigmoid opening, the
      // review's KAW-4; the owner's decision of 16 December 2026)
      lab('The superior petrosal sinus and tentorium limit the view upwards.'),
      src('The trochlear nerve at the tentorial edge.', [TAYEBI, FLORES], [{ ref: TAYEBI, label: 'Fig. 6' }]),
    ],
    find: [
      NERVES_VII_VIII,
      find('Anterior inferior cerebellar artery', 'tb_anterior_inferior_cerebellar_artery'),
      find('Abducens nerve', 'tb_abducens_nerve_vi'),
      find('Dorello’s canal', ...dxBoth('dorello_s_canal')),
      find('Superior petrosal sinus', 'sb_superior_petrosal_sinus'),
      find('Trochlear nerve', 'tb_trochlear_nerve_iv'),
    ],
    limits: [],
    ifMissing: [],
    endpoint: [lab('Bony anterior petrosectomy to posterior fossa dura; dura, superior petrosal sinus and tentorium left in place.')],
    options: [
      opt('The superior petrosal sinus is ligated and the tentorium divided.', [FLORES, SIGNORETTI]),
      opt('The dura over the middle and posterior fossae is opened and the superior petrosal sinus ligated and divided.', [SEVGI], [{ ref: SEVGI, label: 'Fig. 3C' }, { ref: SEVGI, label: 'Fig. 3D' }]),
    ],
    atRisk: [],
    camera: 'subtemporal', bone: 'rhomboid', radius: 45, morphs: {},
    notShown: [
      'Dorello’s canal as a canal: marked by one point, where the abducens nerve as drawn passes the petrous apex.',
      'The tentorium and its edge: not drawn in this model.',
      NO_DURA,
      MEATAL_NERVES,
    ],
  },
];

export const KAWASE: Approach = {
  id: 'kawase', name: 'Anterior petrosectomy (Kawase)', station: 'supine', view: 'kawase', geom: 'kawase',
  toRemoveNote: { rhomboid: 'The petrous apex that step {n} drills, within the rhomboid: outlined in this colour.' },
  // (on the left the rhomboid lies below the window's lower edge in the subtemporal view: a reach long enough to show
  // it there drew it on the outer face of the zygomatic root and the squama; it shows with the calvarium removed. The
  // right shows its part within the window at the viewer's own reach. The review's UI-1; M6-FIX1-REPORT.txt, D1)
  toRemoveFromAbove: ['L'],
  frame: ['tb_trigeminal_ganglion', 'tb_greater_petrosal_nerve'],
  steps: steps.map((s) => ({ ...s, id: `kawase-${s.n}`, approach: 'kawase', station: 'supine' })),
};
