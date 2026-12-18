import { CCJ_ARTERY } from '../ccj';
import type { Approach, RuleDrawn, Step } from '../types';
import { both, dxBoth, find, lab, LUZZI, opt, PAYMAN, piece, SEVGI, SPECIMEN_NOTE, src } from './common';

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
 * Drawn on the skull base module's far lateral view (Skull base v3), the bone in two stages on either side (milestone
 * 4: src/dissection/bone.ts): the retrosigmoid craniotomy and its extension to the foramen magnum, both drawn removed
 * from step 3 on; the extension is cut without the occipital condyle. The condyle's posterior third (the condylar
 * extension) is an outline only, drawn as bone and outlined where step 7 compares it; no step removes it, and no card
 * says it is removed. C1 is not in this model (PLAN.md section 10): steps 1
 * and 2 are drawn on the Spine module's craniocervical model instead (another adult's CT, in its own frame, not
 * registered to the skull base model: Step.scene 'ccj', src/dissection/ccj.ts), with the V3 segment of the vertebral
 * artery drawn on it by rule (milestone 5). The `find` ids of steps 3 to 7 are quoted from
 * src/data/generated/sbv3-manifest.json, sbv3-landmarks.json and dissection-manifest.json (this module's pieces and
 * points); what the model lacks is under `notShown` (gap list: .claude/dissection-module/gaps/REPORT.txt, rows P2.1 to
 * P2.7).
 */

const VA = find('Vertebral artery (in this CT)', 'sb_vertebral_artery');
const OPENING = find('Retrosigmoid opening (bone removed)', ...piece('farlateral', 'craniotomy'));
const EXTENSION = find('Extension to the foramen magnum (bone removed)', ...piece('farlateral', 'extension'));
const CONDYLE_PT = find('Occipital condyle', ...dxBoth('occipital_condyle'));
const TUBERCLE = find('Jugular tubercle', ...dxBoth('jugular_tubercle'));
const CONDYLAR = find('Condylar extension (outline only)', 'dx_farlateral_r__condyle', 'dx_farlateral_l__condyle');
const HYPOGLOSSAL_CANAL = find('Hypoglossal canal', ...both('hypoglossal_canal'));
const JUGULAR = find('Jugular foramen', ...both('jugular_foramen'));
const IX_XI = find('Glossopharyngeal, vagus and accessory nerves (IX–XI)', 'tb_glossopharyngeal_nerve_ix', 'tb_vagus_nerve_x', 'tb_accessory_nerve_xi');
const XII = find('Hypoglossal nerve (XII)', 'tb_hypoglossal_nerve_xii');

const POSTERIOR_CONDYLAR = 'The posterior condylar canal: not found on this CT’s raw scan (searched for canals about 1.5 mm wide or wider); on the left the floor under the lowest part of the sigmoid sinus is thin, and at its thinnest point a small opening cannot be ruled out; the bone as drawn closes it.';
const NO_C1 = 'C1, its lateral mass and the atlanto-occipital joint: not in this model as bones of their own (on the left the top of C1’s lateral mass is drawn fused to the condyle).';

// ---------------------------------------------------------------- steps 1 and 2: the craniocervical model
// (src/dissection/ccj.ts: the Spine module's junction model, another adult's CT, in its own frame; the ids quoted from
// src/data/generated/dissection-ccj.json)
const V3_FIND = find('V3 segment of the vertebral artery (drawn by rule)', CCJ_ARTERY);
const C1_ARCH = find('C1 posterior arch', 'sp_ccj_c1');
const C1_ROOT = find('C1 root', 'sp_ccj_root_c1');
const C2_ROOT = find('C2 root, its ganglion and dorsal ramus', 'sp_ccj_root_c2');
const NO_MUSCLES = 'The suboccipital muscles (rectus capitis posterior major, superior and inferior oblique) and the suboccipital triangle they form: not in this model.';

/**
 * The V3 segment of the vertebral artery as this model draws it by rule (pipeline/spine_ccj.py --artery). Each sentence
 * of its course rests on a paper read in full; the quotes are checked against the saved texts
 * (.claude/dissection-module/M5-REPORT.txt, section 3).
 */
const V3_DRAWN: RuleDrawn = {
  id: CCJ_ARTERY,
  name: 'The V3 segment of the vertebral artery',
  course: [
    src('From the transverse foramen of C2 up to the transverse foramen of C1.', [PAYMAN]),
    src('Out of the C1 foramen it turns posteromedially round the superior articular process of C1.', [PAYMAN]),
    src('It runs horizontally above the posterior arch of C1, in the groove on the arch.', [PAYMAN, SEVGI]),
    src('The suboccipital nerve (C1) runs beneath it, above the arch.', [PAYMAN]),
    src('It then pierces the dura at the lateral margin of the foramen magnum: the drawing stops at the dural sac.', [PAYMAN]),
  ],
  // TODO(verify): a drawing width, not a measurement: none of the ten papers gives the artery's calibre here
  // (pipeline/spine_ccj.py V3_RADIUS)
  width: 'Drawn 4 mm thick, thinner where the bone leaves less room: its width is not to scale.',
  // (measured on this CT's bone: no bone of C1 more than 2 mm above the groove's floor along the groove; M5-REPORT)
  onModel: ['On this model the groove is open: no bone of C1 bridges it (looked for along the groove on this CT’s bone).'],
};

const steps: Omit<Step, 'id' | 'approach' | 'station'>[] = [
  {
    n: 1, title: 'The suboccipital triangle',
    do: [
      src('Rectus capitis posterior major superomedially, superior oblique superolaterally, inferior oblique inferolaterally.', [LUZZI, SEVGI]),
      src('C1 posterior arch; the V3 segment of the vertebral artery; the C1 root against the artery.', [LUZZI, PAYMAN]),
      src('Suboccipital nerve (C1) and greater occipital nerve (C2).', [PAYMAN]),
    ],
    find: [C1_ARCH, V3_FIND, C1_ROOT, C2_ROOT],
    limits: [],
    ifMissing: [],
    options: [],
    // (at risk here too: the owner's decision of 16 December 2026)
    atRisk: [CCJ_ARTERY],
    camera: 'retrosigmoidLateral', bone: 'before', radius: 45, morphs: {},
    scene: 'ccj', drawn: [V3_DRAWN],
    notShown: [
      NO_MUSCLES,
      'The suboccipital nerve and the greater occipital nerve as nerves of their own: the C1 root is drawn without its rami, and the C2 root’s dorsal ramus to where the greater occipital nerve turns round the inferior oblique (schematic).',
      'The occipital artery: not in this model.',
    ],
  },
  {
    n: 2, title: 'The vertebral artery over C1',
    do: [
      src('Horizontal V3 segment of the vertebral artery in the groove on the posterior arch; venous plexus; lateral mass and atlanto-occipital joint.', [PAYMAN, SEVGI]),
      lab('The groove may be bridged; check CT.'),
    ],
    find: [V3_FIND, find('C1: posterior arch and lateral mass', 'sp_ccj_c1'), find('Occipital bone and condyle', 'sp_ccj_occiput'), C1_ROOT],
    limits: [],
    ifMissing: [lab('If the artery is missing, transected or unclear, leave the lateral arch alone.')],
    options: [],
    atRisk: [CCJ_ARTERY],
    camera: 'retrosigmoidLateral', bone: 'before', radius: 45, morphs: {},
    scene: 'ccj', drawn: [V3_DRAWN],
    notShown: [
      NO_MUSCLES,
      'The venous plexus round the artery: not in this model.',
      'The occipital artery: not in this model.',
      'The posterior atlanto-occipital membrane: not in this model.',
      'The joint’s capsule: the occipital condyle and C1’s lateral mass are drawn, with the gap between them.',
    ],
  },
  {
    n: 3, title: 'Extending the window to the foramen magnum',
    do: [
      src('Extend the retrosigmoid opening to the lateral rim.', [LUZZI]),
      src('Posterior aspect of the condyle and C1 lateral mass.', [SEVGI, LUZZI]),
      lab('In this lab a C1 hemilaminectomy is added only if a lower angle is needed.'),
    ],
    find: [EXTENSION, OPENING, find('Foramen magnum', 'lm_foramen_magnum'), CONDYLE_PT, VA],
    limits: [
      lab('Opposite side intact.'),
      lab('Verify the artery before any lateral arch work.'),
    ],
    ifMissing: [],
    options: [opt('A C1 hemilaminectomy as a standard part of the approach.', [LUZZI, PAYMAN])],
    atRisk: ['sb_vertebral_artery'],
    camera: 'farLateralLow', bone: 'extension', radius: 50, morphs: {},
    notShown: [
      'The lateral rim of the foramen magnum as a line: the foramen is marked by one point at its centre.',
      NO_C1,
    ],
  },
  {
    n: 4, title: 'Hypoglossal canal and jugular tubercle',
    do: [
      src('The canal runs between tubercle and condyle; tell it from the posterior condylar canal, which is venous and does not give the depth of the hypoglossal canal.', [PAYMAN, LUZZI]),
      lab('XII leaves through the hypoglossal canal, IX–XI through the jugular foramen.'),
      lab('Views: intracranial, from below, oblique.'),
    ],
    find: [HYPOGLOSSAL_CANAL, TUBERCLE, CONDYLE_PT, XII, JUGULAR, IX_XI],
    limits: [],
    ifMissing: [],
    options: [],
    atRisk: [],
    camera: 'farLateralLow', bone: 'extension', radius: 45, morphs: {},
    notShown: [
      POSTERIOR_CONDYLAR,
    ],
  },
  {
    n: 5, title: 'Dural opening and vertebral entry',
    do: [
      // (the owner's meaning, his draft B of the review's FAR-5, 16 December 2026)
      lab('Posterior fossa dura and cervical dura; one ipsilateral flap along the sinus margins; where it crosses the marginal sinus, the sinus is controlled.'),
      src('Keep the flap clear of the vertebral entry.', [LUZZI]),
      lab('Bone work is finished first.'),
    ],
    find: [find('Transverse sinus', 'tb_transverse_sinus'), find('Sigmoid sinus', 'tb_sigmoid_sinus'), VA],
    limits: [],
    ifMissing: [lab('With no intact dura, describe the flap only.')],
    options: [opt('The dura is opened with an S-shaped incision behind the vertebral artery down to C1, preserving the marginal sinus round the foramen magnum.', [SEVGI])],
    atRisk: ['sb_vertebral_artery'],
    camera: 'farLateralLow', bone: 'extension', radius: 50, morphs: {},
    notShown: [
      'The dura, the flap and the artery’s dural entry: not in this model.',
      'The marginal sinus: not in this model.',
    ],
  },
  {
    n: 6, title: 'Lower cranial nerves and vertebral artery',
    do: [
      // (Payman's Fig. 9: panel A the C1 and C2 rootlets, panel B the intradural vertebral artery and the lower cranial
      // nerves; checked in refs/texts/payman2022.txt, the review's FAR-1)
      src('Artery towards the medulla; accessory nerve and C1 roots.', [SEVGI, PAYMAN], [{ ref: PAYMAN, label: 'Fig. 9A, 9B' }]),
      lab('IX–XI; XII rootlets.'),
      lab('Compare the original and the extended viewing axes on one fixed bony target: a visible target need not admit two instruments.'),
    ],
    find: [find('Vertebral artery', 'sb_vertebral_artery'), find('Medulla', 'pf_medulla'), IX_XI, XII],
    limits: [],
    ifMissing: [],
    options: [],
    atRisk: ['sb_vertebral_artery'],
    camera: 'farLateralLow', bone: 'extension', radius: 45, morphs: { farLateral: 1 },
    notShown: [
      'The C1 roots: not in this model.',
      'The hypoglossal rootlets: the nerve is drawn as one tube.',
      'The accessory nerve’s spinal root, rising beside the upper cervical cord through the foramen magnum: not in this model; the nerve is drawn from the medulla to the jugular foramen.',
    ],
    specimenNote: SPECIMEN_NOTE,
  },
  {
    n: 7, title: 'Condylar extension (comparison only)',
    do: [
      src('Joint surface and hypoglossal canal before any extension.', [PAYMAN]),
      src('A constraint at the jugular tubercle is a different problem.', [LUZZI]),
    ],
    find: [CONDYLAR, HYPOGLOSSAL_CANAL, XII, TUBERCLE],
    limits: [],
    ifMissing: [],
    endpoint: [lab('Retrocondylar; condyle and joint intact.')],
    options: [opt('Drilling up to the posterior third of the condyle has no sequelae on the craniovertebral junction’s biomechanics; drilling the posterior half is generally associated with instability and the need for fixation.', [LUZZI])],
    atRisk: [],
    camera: 'farLateralLow', bone: 'extension', radius: 45, morphs: { farLateral: 1 },
    notShown: [
      'The atlanto-occipital joint surface: not shown as such. The scan ends at or just below the joint; the condyle’s underside as drawn is partly cut flat on the right and fused with the top of C1 on the left.',

    ],
  },
];

export const FAR_LATERAL: Approach = {
  id: 'farlateral', name: 'Far lateral approach', station: 'prone', view: 'far_lateral', geom: 'far_lateral',
  specimenNote: SPECIMEN_NOTE,
  frame: ['tb_sigmoid_sinus', 'tb_hypoglossal_nerve_xii'],
  steps: steps.map((s) => ({ ...s, id: `farlateral-${s.n}`, approach: 'farlateral', station: 'prone' })),
};
