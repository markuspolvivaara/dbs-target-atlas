import type { Approach, Step } from '../types';
import { both, find, lab, LUZZI, opt, PAYMAN, SEVGI, SPECIMEN_NOTE, src } from './common';

/**
 * Prone 2: the far lateral approach, an extension of the retrosigmoid opening, seven steps (milestone 3 of the skull
 * base dissection module).
 *
 * The text is the lab programme's (the owner's prompt, .claude/dissection-module/PROMPT.md, "Prone 2"), cut into
 * sentences and otherwise kept as written: "posterior condylar canal" for the venous canal (the owner's wording), and
 * the vertebral artery's segment over C1 called "the V3 segment of the vertebral artery", the owner's phrase (his
 * decision of 15 December 2026: the wording test allows exactly that phrase and no other "V3"); step 7's question ("When does the condyle obscure a ventral target?") is left
 * out with the other questions (the owner's decision of 15 December 2026). A sentence is 'sourced' only where the
 * support map (.claude/dissection-module/refs/REPORT.txt, statements P2.1.1 to P2.7.4) marks it fully supported by the
 * papers read in full. Figures are cited by their label, checked in the saved texts (refs/texts/).
 *
 * Drawn on the skull base module's far lateral view (Skull base v3). Its piece of bone removed is drawn on its own,
 * not as an extension of the retrosigmoid piece, and takes the posterior third of the occipital condyle with it; the
 * cards say so. C1 is not in this model (PLAN.md section 10): steps 1 and 2 are text, with what they name under "Not
 * shown"; a craniocervical model comes in a later version. The `find` ids are quoted from
 * src/data/generated/sbv3-manifest.json and sbv3-landmarks.json; what the model lacks is under `notShown` (gap list:
 * .claude/dissection-module/gaps/REPORT.txt, rows P2.1 to P2.7).
 */

const VA = find('Vertebral artery (in this CT)', 'sb_vertebral_artery');
const REMOVED = find('Bone removed', 'sb_appr_far_lateral__removed');
const HYPOGLOSSAL_CANAL = find('Hypoglossal canal', ...both('hypoglossal_canal'));
const JUGULAR = find('Jugular foramen', ...both('jugular_foramen'));
const IX_XI = find('Glossopharyngeal, vagus and accessory nerves (IX–XI)', 'tb_glossopharyngeal_nerve_ix', 'tb_vagus_nerve_x', 'tb_accessory_nerve_xi');
const XII = find('Hypoglossal nerve (XII)', 'tb_hypoglossal_nerve_xii');

const LATER = 'C1, the suboccipital muscles and the vertebral artery over C1: a craniocervical model for this step comes in a later version.';
const VA_RIGHT = 'The V3 segment of the vertebral artery over C1: on the right this CT holds only the artery’s ascending part.';
const CONDYLE = 'The opening as drawn also takes the posterior third of the right occipital condyle (the skull base module’s far lateral view); this lab’s opening stops behind the condyle, which this version does not draw on its own.';
const NO_C1 = 'C1, its lateral mass and the atlanto-occipital joint: not in this model.';

const steps: Omit<Step, 'id' | 'approach' | 'station'>[] = [
  {
    n: 1, title: 'The suboccipital triangle',
    do: [
      src('Rectus capitis posterior major superomedially, superior oblique superolaterally, inferior oblique inferolaterally.', [LUZZI, SEVGI]),
      src('C1 posterior arch; the V3 segment of the vertebral artery; the C1 root against the artery.', [LUZZI, PAYMAN]),
      src('Suboccipital nerve (C1) and greater occipital nerve (C2).', [PAYMAN]),
    ],
    find: [VA],
    limits: [],
    ifMissing: [],
    options: [],
    atRisk: [],
    camera: 'farLateralLow', bone: 'before', morphs: {},
    notShown: [
      LATER,
      'The suboccipital triangle and its muscles: this model has no muscles.',
      'C1’s posterior arch: not in this CT, whose scan ends just below the foramen magnum.',
      VA_RIGHT,
      'The C1 root, the suboccipital nerve and the greater occipital nerve: not in this model.',
    ],
  },
  {
    n: 2, title: 'The vertebral artery over C1',
    do: [
      src('Horizontal V3 segment of the vertebral artery in the groove on the posterior arch; venous plexus; lateral mass and atlanto-occipital joint.', [PAYMAN, SEVGI]),
      lab('The groove may be bridged; check CT.'),
    ],
    find: [VA],
    limits: [],
    ifMissing: [lab('If the artery is missing, transected or unclear, leave the lateral arch alone.')],
    options: [],
    atRisk: ['sb_vertebral_artery'],
    camera: 'farLateralLow', bone: 'before', morphs: {},
    notShown: [
      LATER,
      'C1, its groove and lateral mass, and the atlanto-occipital joint: not in this model.',
      VA_RIGHT,
      'The venous plexus: not in this model.',
    ],
  },
  {
    n: 3, title: 'Extending the window to the foramen magnum',
    do: [
      src('Extend the retrosigmoid opening to the lateral rim.', [LUZZI]),
      src('Posterior aspect of the condyle and C1 lateral mass.', [SEVGI, LUZZI]),
      lab('In this lab a C1 hemilaminectomy is added only if a lower angle is needed.'),
    ],
    find: [REMOVED, find('Foramen magnum', 'lm_foramen_magnum'), VA],
    limits: [
      lab('Opposite side intact.'),
      lab('Verify the artery before any lateral arch work.'),
    ],
    ifMissing: [],
    options: [opt('A C1 hemilaminectomy as a standard part of the approach.', [LUZZI, PAYMAN])],
    atRisk: ['sb_vertebral_artery'],
    camera: 'farLateralLow', bone: 'removed', radius: 50, morphs: {},
    notShown: [
      'The lateral rim of the foramen magnum as a line: the foramen is marked by one point at its centre.',
      'The occipital condyle as a point: not marked on this model.',
      NO_C1,
      CONDYLE,
      'The opening is drawn on its own, not as an extension of the retrosigmoid one.',
    ],
  },
  {
    n: 4, title: 'Hypoglossal canal and jugular tubercle',
    do: [
      src('The canal runs between tubercle and condyle; tell it from the posterior condylar canal, which is venous and does not give the depth of the hypoglossal canal.', [PAYMAN, LUZZI]),
      lab('XII leaves through the hypoglossal canal, IX–XI through the jugular foramen.'),
      lab('Views: intracranial, from below, oblique.'),
    ],
    find: [HYPOGLOSSAL_CANAL, XII, JUGULAR, IX_XI],
    limits: [],
    ifMissing: [],
    options: [],
    atRisk: [],
    camera: 'farLateralLow', bone: 'removed', radius: 45, morphs: {},
    notShown: [
      'The jugular tubercle: not marked on this model.',
      'The posterior condylar canal: not marked on this model.',
      'The occipital condyle as a point: not marked on this model.',
    ],
  },
  {
    n: 5, title: 'Dural opening and vertebral entry',
    do: [
      lab('Posterior fossa dura and cervical dura; one ipsilateral flap around the sinus margins, including the marginal sinus.'),
      src('Keep the flap clear of the vertebral entry.', [LUZZI]),
      lab('Bone work is finished first.'),
    ],
    find: [find('Transverse sinus', 'tb_transverse_sinus'), find('Sigmoid sinus', 'tb_sigmoid_sinus'), VA],
    limits: [],
    ifMissing: [lab('With no intact dura, describe the flap only.')],
    options: [opt('The dura is opened with an S-shaped incision behind the vertebral artery down to C1, preserving the marginal sinus round the foramen magnum.', [SEVGI])],
    atRisk: ['sb_vertebral_artery'],
    camera: 'farLateralLow', bone: 'removed', radius: 50, morphs: {},
    notShown: [
      'The dura, the flap and the artery’s dural entry: the model has no dura.',
      'The marginal sinus: not in this model.',
    ],
  },
  {
    n: 6, title: 'Lower cranial nerves and vertebral artery',
    do: [
      src('Artery towards the medulla; accessory nerve and C1 roots.', [SEVGI, PAYMAN], [{ ref: PAYMAN, label: 'Fig. 9A' }]),
      lab('IX–XI; XII rootlets.'),
      lab('Compare the original and the extended viewing axes on one fixed bony target: a visible target need not admit two instruments.'),
    ],
    find: [find('Vertebral artery', 'sb_vertebral_artery'), find('Medulla', 'pf_medulla'), IX_XI, XII],
    limits: [],
    ifMissing: [],
    options: [],
    atRisk: ['sb_vertebral_artery'],
    camera: 'farLateralLow', bone: 'removed', radius: 45, morphs: { farLateral: 1 },
    notShown: [
      'The C1 roots: not in this model.',
      'The hypoglossal rootlets: the nerve is drawn as one tube.',
    ],
    specimenNote: SPECIMEN_NOTE,
  },
  {
    n: 7, title: 'Condylar extension (comparison only)',
    do: [
      src('Joint surface and hypoglossal canal before any extension.', [PAYMAN]),
      src('A constraint at the jugular tubercle is a different problem.', [LUZZI]),
    ],
    find: [HYPOGLOSSAL_CANAL, XII, REMOVED],
    limits: [],
    ifMissing: [],
    endpoint: [lab('Retrocondylar; condyle and joint intact.')],
    options: [opt('Drilling the posterior third of the condyle leaves the craniovertebral junction’s biomechanics unchanged; the posterior half is generally associated with instability and the need for fixation.', [LUZZI])],
    atRisk: [],
    camera: 'farLateralLow', bone: 'removed', radius: 45, morphs: { farLateral: 1 },
    notShown: [
      'The atlanto-occipital joint surface: not in this model.',
      'The jugular tubercle: not marked on this model.',
      CONDYLE,
    ],
  },
];

export const FAR_LATERAL: Approach = {
  id: 'farlateral', name: 'Far lateral approach', station: 'prone', view: 'far_lateral', geom: 'far_lateral', cutSide: 'R',
  toRemoveNote: 'The bone that step {n} removes, on this model with the posterior third of the condyle: outlined in this colour.',
  specimenNote: SPECIMEN_NOTE,
  frame: ['tb_sigmoid_sinus', 'tb_hypoglossal_nerve_xii'],
  steps: steps.map((s) => ({ ...s, id: `farlateral-${s.n}`, approach: 'farlateral', station: 'prone' })),
};
