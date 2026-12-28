import type { Approach, Step, StepOption } from '../types';
import { both, dxBoth, find, lab, NO_DURA, opt, piece, RR, SPECIMEN_NOTE, src } from './common';

/**
 * Prone 1: the retrosigmoid approach, six steps (milestone 1 of the skull base dissection module).
 *
 * The text is the lab programme's (the owner's prompt, .claude/dissection-module/PROMPT.md, "Prone 1"), cut into
 * sentences and otherwise kept as written. Each sentence's papers are those the support map found it in
 * (.claude/dissection-module/refs/REPORT.txt, statements P1.1.1 to P1.6.4), from the ten papers read in full only;
 * statements the map does not mark fully supported are the lab's own text (kind 'lab', the owner's decision of 15
 * December 2026). Figures and tables are cited by their label, checked in the saved texts (refs/texts/).
 * The `find` ids are quoted from src/data/generated/sbv3-manifest.json and sbv3-landmarks.json; what the model lacks
 * is listed under `notShown` (gap list: .claude/dissection-module/gaps/REPORT.txt, rows P1.1 to P1.6).
 */

export { SPECIMEN_NOTE };

const TRANSVERSE = find('Transverse sinus', 'tb_transverse_sinus');
const SIGMOID = find('Sigmoid sinus', 'tb_sigmoid_sinus');
const JUGULAR = find('Jugular foramen', ...both('jugular_foramen'));
const HYPOGLOSSAL_CANAL = find('Hypoglossal canal', ...both('hypoglossal_canal'));
const MEATUS = find('Internal acoustic meatus', ...both('internal_acoustic_meatus'));
const TRIGEMINAL = find('Trigeminal nerve', 'tb_trigeminal_nerve_v');
const REMOVED = find('Bone removed', 'sb_appr_retrosigmoid__removed', piece('retrosigmoid', 'craniotomy')[1]);
const TUBERCLE = find('Jugular tubercle', ...dxBoth('jugular_tubercle'));

/** Rodriguez Rubio 2021: the retrosigmoid approach normally exposes these two suboccipital muscles (P1.2.4's QUAL). */
const MUSCLES_OPTION: StepOption = {
  text: 'Two suboccipital muscles are normally exposed in the retrosigmoid approach: the obliquus capitis superior and rectus capitis posterior major.',
  refIds: [RR], fig: [{ ref: RR, label: 'Fig. 1B' }],
};

const steps: Omit<Step, 'id' | 'approach' | 'station'>[] = [
  {
    n: 1, title: 'Height of the window',
    do: [
      src('Mastoid tip and superior nuchal line; estimate the transverse and sigmoid sinuses.', [RR]),
      lab('A higher window for a trigeminal target, lower for the jugular foramen.'),
    ],
    find: [find('Mastoid tip', ...dxBoth('mastoid_tip')), TRANSVERSE, SIGMOID, find('Groove for transverse sinus', ...both('groove_for_transverse_sinus')), TRIGEMINAL, JUGULAR],
    limits: [
      lab('Reserve the lower occipital bone and the deep suboccipital muscles for the far lateral extension.'),
      lab('Work on the assigned side only.'),
    ],
    ifMissing: [],
    options: [],
    atRisk: [],
    camera: 'retrosigmoid', bone: 'before', morphs: {},
    notShown: [
      'The superior nuchal line: not placed; this model’s outer occipital surface (beyond the scan’s edge, the fitted model) does not show the ridge clearly enough to place it by rule.',
      'The suboccipital muscles: this model has no muscles.',
    ],
  },
  {
    n: 2, title: 'Retromastoid soft tissues',
    do: [
      lab('Plan one continuous incision around the working angle, the autopsy cuts and the later inferior extension.'),
      src('Occipital artery; expose mastoid and occipital bone.', [RR], [{ ref: RR, label: 'Fig. 1B' }]),
    ],
    find: [find('Mastoid and occipital bone', 'sb_temporal_bone', 'sb_occipital_bone')],
    limits: [lab('Keep rectus capitis posterior major, the obliques and the deep layers at C1 intact.')],
    ifMissing: [],
    options: [MUSCLES_OPTION],
    atRisk: [],
    camera: 'retrosigmoid', bone: 'before', morphs: {},
    notShown: [
      'The skin, the incision and the autopsy cuts.',
      'The occipital artery: not in this model.',
      'Rectus capitis posterior major, the obliques and the deep layers at C1: this model has no muscles, and C1 is only partly in its CT.',
    ],
  },
  {
    n: 3, title: 'The transverse–sigmoid junction',
    do: [
      src('Mark the inferior margin of the transverse sinus and the posterior margin of the sigmoid.', [RR]),
      src('Asterion and mastoid emissary foramen are clues, not fixes.', [RR, 'sevgi2026'], [{ ref: RR, label: 'Fig. 2' }, { ref: RR, label: 'Fig. 3' }]),
      lab('Verify from inside the open vault and record the error.'),
    ],
    find: [TRANSVERSE, SIGMOID, find('Groove for transverse sinus', ...both('groove_for_transverse_sinus'))],
    limits: [],
    ifMissing: [lab('If the saw cut removed the junction, trace the remaining grooves.')],
    options: [],
    atRisk: [],
    camera: 'retrosigmoid', bone: 'before', morphs: {},
    notShown: [
      'The asterion: not placed; this CT’s sutures are not traced, and the model’s division into bones is the fitted model’s.',
      'The mastoid emissary foramen: not found on this CT’s raw scan (searched for canals about 1.5 mm wide or wider); on the left, the scan’s edge cuts off part of the outer bone beside the upper sigmoid sinus and the junction.',
      'The junction as a point: it is where the two traced sinuses meet.',
      'The groove for the sigmoid sinus: not marked as a point; the traced sigmoid sinus lies in it.',
      'The saw cut of the vault: the specimen display opens the vault with a flat cut at a set height.',
    ],
  },
  {
    n: 4, title: 'Bone removal to the two sinus margins',
    do: [
      src('Below the transverse sinus, behind the sigmoid.', [RR, 'signoretti2025']),
      src('Note mastoid air cells.', [RR]),
      lab('Mark the original bony limits so the original viewing angle can be reproduced.'),
    ],
    find: [REMOVED, TRANSVERSE, SIGMOID],
    limits: [
      src('Do not mobilise the sinuses.', [RR]),
      lab('Mark the dural opening but defer it until the far lateral bone work is done.'),
    ],
    ifMissing: [],
    // (what the paper does beyond the lab's limit: the review's RET-1, the owner's decision of 16 December 2026)
    options: [opt('In the extended retrosigmoid approach the transverse and sigmoid sinuses are skeletonised and retracted; Y- or X-shaped dural flaps mobilise the sigmoid sinus forward and the transverse sinus upward.', [RR], [{ ref: RR, label: 'Fig. 4' }])],
    atRisk: ['tb_transverse_sinus', 'tb_sigmoid_sinus'],
    camera: 'retrosigmoid', bone: 'craniotomy', radius: 50, morphs: {},
    notShown: [
      'The mastoid air cells as their own structure: they are part of the bone as drawn.',
      NO_DURA,
    ],
  },
  {
    n: 5, title: 'Cranial nerve exits',
    do: [
      lab('Porus trigeminus; internal acoustic meatus (VII, VIII); jugular foramen (IX–XI); hypoglossal canal (XII).'),
      lab('The three neurovascular complexes with the superior cerebellar, anterior inferior and posterior inferior cerebellar arteries.'),
    ],
    find: [
      find('Porus trigeminus', ...dxBoth('porus_trigeminus')),
      MEATUS, JUGULAR, HYPOGLOSSAL_CANAL,
      TRIGEMINAL,
      find('Facial and vestibulocochlear nerves (VII, VIII)', 'tb_facial_nerve_vii', 'tb_vestibulocochlear_nerve_viii'),
      find('Glossopharyngeal, vagus and accessory nerves (IX–XI)', 'tb_glossopharyngeal_nerve_ix', 'tb_vagus_nerve_x', 'tb_accessory_nerve_xi'),
      find('Hypoglossal nerve (XII)', 'tb_hypoglossal_nerve_xii'),
      find('Superior cerebellar artery', 'sb_superior_cerebellar_artery', 'tb_superior_cerebellar_artery_fitted_course'),
      find('Anterior inferior cerebellar artery', 'tb_anterior_inferior_cerebellar_artery'),
      find('Posterior inferior cerebellar artery', 'sb_posterior_inferior_cerebellar_artery', 'tb_posterior_inferior_cerebellar_artery_fitted_course'),
    ],
    limits: [],
    ifMissing: [lab('A surviving foramen does not mean the nerve is present.')],
    options: [],
    atRisk: [],
    camera: 'retrosigmoidLateral', bone: 'craniotomy', morphs: { retrosigmoid: 1 },
    notShown: [
      NO_DURA,
    ],
  },
  {
    n: 6, title: 'Views through the opening',
    do: [
      src('Upper: trigeminal nerve, superior petrosal vein, tentorium.', ['sevgi2026'], [{ ref: 'sevgi2026', label: 'Fig. 6B' }]),
      lab('Lower: IX–XI to the jugular foramen, XII to its canal near the vertebral artery.'),
      lab('Name what is missing in a specimen without brain.'),
      lab('Trace the line from the window to the jugular tubercle.'),
      lab('The same bony target is used after the lower exposure.'),
    ],
    find: [
      TRIGEMINAL,
      find('Glossopharyngeal, vagus and accessory nerves (IX–XI)', 'tb_glossopharyngeal_nerve_ix', 'tb_vagus_nerve_x', 'tb_accessory_nerve_xi'),
      JUGULAR,
      find('Hypoglossal nerve (XII)', 'tb_hypoglossal_nerve_xii'),
      HYPOGLOSSAL_CANAL,
      TUBERCLE,
      find('Vertebral artery', 'sb_vertebral_artery'),
    ],
    limits: [],
    ifMissing: [],
    options: [],
    atRisk: [],
    camera: 'retrosigmoidLateral', bone: 'craniotomy', morphs: { retrosigmoid: 1 },
    notShown: [
      'The superior petrosal vein: not in this model.',
      'The tentorium: not drawn in this model.',
    ],
    specimenNote: SPECIMEN_NOTE,
  },
];

export const RETROSIGMOID: Approach = {
  id: 'retrosigmoid', name: 'Retrosigmoid approach', station: 'prone', view: 'retrosigmoid', geom: 'retrosigmoid',
  specimenNote: SPECIMEN_NOTE,
  frame: ['tb_transverse_sinus', 'tb_sigmoid_sinus'],
  steps: steps.map((s) => ({ ...s, id: `retrosigmoid-${s.n}`, approach: 'retrosigmoid', station: 'prone' })),
};
