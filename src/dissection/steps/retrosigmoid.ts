import type { Approach, FigRef, FindItem, Sentence, Step, StepOption } from '../types';

/**
 * Prone 1: the retrosigmoid approach, six steps (milestone 1 of the skull base dissection module).
 *
 * The text is the lab programme's (the owner's prompt, .claude/dissection-module/PROMPT.md, "Prone 1"), cut into
 * sentences and otherwise kept as written. Each sentence's papers are those the support map found it in
 * (.claude/dissection-module/refs/REPORT.txt, statements P1.1.1 to P1.6.4), from the ten papers read in full only;
 * statements the map marks as the lab's own instruction, or whose supported part is not what the sentence asks, are
 * kind 'lab'. Figures and tables are cited by their label, checked in the saved texts (refs/texts/).
 * The `find` ids are quoted from src/data/generated/sbv3-manifest.json and sbv3-landmarks.json; what the model lacks
 * is listed under `notShown` (gap list: .claude/dissection-module/gaps/REPORT.txt, rows P1.1 to P1.6).
 */

const src = (text: string, refIds: string[], fig?: FigRef[]): Sentence => ({ text, refIds, kind: 'sourced', ...(fig ? { fig } : {}) });
const lab = (text: string): Sentence => ({ text, refIds: [], kind: 'lab' });
const both = (name: string): string[] => [`lm_${name}_r`, `lm_${name}_l`];
const find = (label: string, ...ids: string[]): FindItem => ({ label, ids });

const RR = 'rodriguezrubio2021';

const TRANSVERSE = find('Transverse sinus', 'tb_transverse_sinus');
const SIGMOID = find('Sigmoid sinus', 'tb_sigmoid_sinus');
const JUGULAR = find('Jugular foramen', ...both('jugular_foramen'));
const HYPOGLOSSAL_CANAL = find('Hypoglossal canal', ...both('hypoglossal_canal'));
const MEATUS = find('Internal acoustic meatus', ...both('internal_acoustic_meatus'));
const TRIGEMINAL = find('Trigeminal nerve', 'tb_trigeminal_nerve_v');
const REMOVED = find('Bone removed', 'sb_appr_retrosigmoid__removed');

/** Rodriguez Rubio 2021: the retrosigmoid approach normally exposes these two suboccipital muscles (P1.2.4's QUAL). */
const MUSCLES_OPTION: StepOption = {
  text: 'Two suboccipital muscles are normally exposed in the retrosigmoid approach: the obliquus capitis superior and rectus capitis posterior major.',
  refIds: [RR], fig: [{ ref: RR, label: 'Fig. 1B' }],
};

/** The lab's statement for the specimen display (the owner's prompt: say it plainly where it matters). */
export const SPECIMEN_NOTE: Sentence = lab('An empty posterior fossa exaggerates the working angle.');

/** What no step of this approach can show on today's model. */
const NO_DURA = 'The dura and the dural opening: the model has no dura.';

const steps: Omit<Step, 'id' | 'approach' | 'station'>[] = [
  {
    n: 1, title: 'Height of the window',
    do: [
      src('Mastoid tip and superior nuchal line; estimate the transverse and sigmoid sinuses.', [RR]),
      src('A higher window for a trigeminal target, lower for the jugular foramen.', [RR], [{ ref: RR, label: 'Fig. 7' }, { ref: RR, label: 'Table 1' }]),
    ],
    find: [TRANSVERSE, SIGMOID, find('Groove for transverse sinus', ...both('groove_for_transverse_sinus')), TRIGEMINAL, JUGULAR],
    limits: [
      lab('Reserve the lower occipital bone and the deep suboccipital muscles for the far lateral extension.'),
      lab('Work on the assigned side only.'),
    ],
    ifMissing: [],
    options: [],
    atRisk: [],
    camera: 'retrosigmoid', bone: 'before', morphs: {},
    notShown: [
      'The mastoid tip and the superior nuchal line as points: the bone is drawn, the landmarks are not marked on this model.',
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
      'The asterion and the mastoid emissary foramen: not marked on this model.',
      'The junction as a point: it is where the two traced sinuses meet.',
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
    options: [],
    atRisk: ['tb_transverse_sinus', 'tb_sigmoid_sinus'],
    camera: 'retrosigmoid', bone: 'removed', morphs: {},
    notShown: [
      'The mastoid air cells as their own structure: they are part of the bone as drawn.',
      NO_DURA,
    ],
  },
  {
    n: 5, title: 'Cranial nerve exits',
    do: [
      src('Porus trigeminus; internal acoustic meatus (VII, VIII); jugular foramen (IX–XI); hypoglossal canal (XII).', [RR, 'payman2022'], [{ ref: RR, label: 'Table 1' }]),
      src('The three neurovascular complexes with the superior cerebellar, anterior inferior and posterior inferior cerebellar arteries.', [RR], [{ ref: RR, label: 'Table 1' }]),
    ],
    find: [
      MEATUS, JUGULAR, HYPOGLOSSAL_CANAL,
      TRIGEMINAL,
      find('Facial and vestibulocochlear nerves (VII, VIII)', 'tb_facial_nerve_vii', 'tb_vestibulocochlear_nerve_viii', 'tb_nerves_in_the_internal_acoustic_meatus_vii_viii'),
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
    camera: 'retrosigmoidLateral', bone: 'removed', morphs: { retrosigmoid: 1 },
    notShown: [
      'The porus trigeminus as a point: the trigeminal nerve is drawn through it.',
      NO_DURA,
    ],
  },
  {
    n: 6, title: 'Views through the opening',
    do: [
      src('Upper: trigeminal nerve, superior petrosal vein, tentorium.', ['sevgi2026'], [{ ref: 'sevgi2026', label: 'Fig. 6B' }]),
      src('Lower: IX–XI to the jugular foramen, XII to its canal near the vertebral artery.', ['sevgi2026', RR], [{ ref: 'sevgi2026', label: 'Fig. 6A' }, { ref: RR, label: 'Table 1' }]),
      lab('Name what is missing in a specimen without brain.'),
      src('Trace the line from the window to the jugular tubercle.', [RR], [{ ref: RR, label: 'Table 1' }]),
      lab('The same bony target is used after the lower exposure.'),
    ],
    find: [
      TRIGEMINAL,
      find('Glossopharyngeal, vagus and accessory nerves (IX–XI)', 'tb_glossopharyngeal_nerve_ix', 'tb_vagus_nerve_x', 'tb_accessory_nerve_xi'),
      JUGULAR,
      find('Hypoglossal nerve (XII)', 'tb_hypoglossal_nerve_xii'),
      HYPOGLOSSAL_CANAL,
      find('Vertebral artery', 'sb_vertebral_artery'),
    ],
    limits: [],
    ifMissing: [],
    options: [],
    atRisk: [],
    camera: 'retrosigmoidLateral', bone: 'removed', morphs: { retrosigmoid: 1 },
    notShown: [
      'The superior petrosal vein: not in this model.',
      'The tentorium: not drawn in this model.',
      'The jugular tubercle: not marked on this model.',
    ],
    specimenNote: SPECIMEN_NOTE,
  },
];

export const RETROSIGMOID: Approach = {
  id: 'retrosigmoid', name: 'Retrosigmoid approach', station: 'prone', view: 'retrosigmoid', cutSide: 'R',
  frame: ['tb_transverse_sinus', 'tb_sigmoid_sinus'],
  steps: steps.map((s) => ({ ...s, id: `retrosigmoid-${s.n}`, approach: 'retrosigmoid', station: 'prone' })),
};
