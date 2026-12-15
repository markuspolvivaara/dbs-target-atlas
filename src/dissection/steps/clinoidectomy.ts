import type { Approach, Step } from '../types';
import { both, find, lab, MISHRA, opt, OTA, SEVGI, src, TAYEBI } from './common';

/**
 * Supine 1: the extradural anterior clinoidectomy, six steps (milestone 3 of the skull base dissection module).
 *
 * The text is the lab programme's (the owner's prompt, .claude/dissection-module/PROMPT.md, "Supine 1"), cut into
 * sentences and otherwise kept as written; the discussion question is left out (the owner's decision of 15 December
 * 2026). A sentence is 'sourced' only where the support map (.claude/dissection-module/refs/REPORT.txt, statements
 * S1.1.1 to S1.6.4) marks it fully supported by the papers read in full; S1.1.3 and S1.5.5 rest on Ota 2015, read only
 * as an abstract, for the part the sentence asks, so they are the lab's own text. Figures are cited by their label,
 * checked in the saved texts (refs/texts/).
 *
 * Drawn on the skull base module's pterional view (Skull base v3): its craniotomy with the sphenoid ridge drilled, as
 * that view opens, from step 1 (the lab's steps begin after the craniotomy); its anterior clinoid process piece taken
 * at step 5 and outlined "to be removed" before. The optic canal's roof and the optic strut are not pieces of their own
 * in this model. The `find` ids are quoted from src/data/generated/sbv3-manifest.json and sbv3-landmarks.json; what the
 * model lacks is under `notShown` (gap list: .claude/dissection-module/gaps/REPORT.txt, rows S1.1 to S1.6).
 */

const CLINOID = find('Anterior clinoid process', ...both('anterior_clinoid_process'), 'sb_appr_pterional__clinoid');
const OPTIC_CANAL = find('Optic canal', ...both('optic_canal'));
const SOF = find('Superior orbital fissure', ...both('superior_orbital_fissure'));
const OPTIC_NERVE = find('Optic nerve', 'tb_optic_nerve_ii');
const CAROTID = find('Internal carotid artery', 'sb_internal_carotid_artery');

const NO_ROOTS = 'The anterior root (the optic canal’s roof) and the optic strut as parts of their own: they are bone of the sphenoid as drawn, and the optic canal is marked by a point.';
const NO_SHEATH = 'The optic sheath and the falciform ligament: not in this model; the optic nerve is drawn.';

const steps: Omit<Step, 'id' | 'approach' | 'station'>[] = [
  {
    n: 1, title: 'The three attachments of the anterior clinoid',
    do: [
      src('Find the lesser sphenoid wing, the anterior root (roof of the optic canal) and the optic strut, which separates the optic canal from the superior orbital fissure.', [MISHRA, SEVGI, TAYEBI]),
      lab('Check CT for an interclinoid bridge, a caroticoclinoid foramen and air cells entering through a root.'),
    ],
    find: [find('Lesser sphenoid wing', ...both('lesser_wing')), CLINOID, OPTIC_CANAL, SOF],
    limits: [src('Never force a fixed clinoid.', [MISHRA])],
    ifMissing: [],
    options: [],
    atRisk: [],
    camera: 'pterional', bone: 'removed', morphs: { lift: 1 },
    notShown: [
      NO_ROOTS,
      'An interclinoid bridge, a caroticoclinoid foramen or air cells in the clinoid: not looked for on this CT.',
    ],
  },
  {
    n: 2, title: 'The meningo-orbital band',
    do: [
      lab('Follow the sphenoid ridge to the lateral end of the superior orbital fissure.'),
      src('Expose both sides of the fold where temporal dura meets periorbita.', [MISHRA, TAYEBI], [{ ref: MISHRA, label: 'Fig. 2a' }]),
      src('Release it with a short cut at the bony margin.', [OTA, MISHRA]),
    ],
    find: [find('Sphenoid ridge (drilled part)', 'sb_appr_pterional__ridge'), find('Lesser sphenoid wing', ...both('lesser_wing')), SOF],
    limits: [
      src('Periorbita and orbital contents stay intact.', [OTA]),
      src('Stay clear of the neural compartment of the fissure.', [TAYEBI, MISHRA]),
    ],
    ifMissing: [lab('Find the fold’s attachment on bone and work under direct vision from above.')],
    options: [],
    atRisk: [],
    camera: 'pterional', bone: 'removed', morphs: { lift: 1 },
    notShown: [
      'The meningo-orbital band and the temporal dura: the model has no dura.',
      'The periorbita and the orbit’s soft tissue: not in this model.',
      'The lateral end of the superior orbital fissure and the fissure’s compartments: the fissure is marked by one point.',
      'The sphenoid ridge: this model’s craniotomy drills its lateral part (the skull base module’s pterional view); the rest is bone of the sphenoid as drawn.',
    ],
  },
  {
    n: 3, title: 'A limited dural peel',
    do: [
      src('Peel the temporal dura propria only until the clinoid is defined.', [SEVGI, MISHRA], [{ ref: SEVGI, label: 'Fig. 2G' }]),
      lab('V1 to the fissure and V2 to foramen rotundum are orientation.'),
      src('Locate the optic canal roof and strut before taking more bone.', [TAYEBI]),
    ],
    find: [
      find('Ophthalmic nerve (V1)', 'tb_ophthalmic_nerve_v1'), SOF,
      find('Maxillary nerve (V2)', 'tb_maxillary_nerve_v2'), find('Foramen rotundum', ...both('foramen_rotundum')),
      CLINOID, OPTIC_CANAL, OPTIC_NERVE,
    ],
    limits: [lab('Optic sheath undisturbed.')],
    ifMissing: [src('If the plane is lost, return to a recognisable dural edge.', [MISHRA])],
    options: [opt('In an operation for a craniopharyngioma, the optic sheath is opened to decompress the optic nerve.', [OTA], [{ ref: OTA, label: 'Fig. 4c' }])],
    atRisk: ['tb_optic_nerve_ii'],
    camera: 'pterional', bone: 'removed', morphs: { lift: 1 },
    notShown: [
      'The temporal dura propria and the peel: the model has no dura.',
      NO_SHEATH,
      NO_ROOTS,
    ],
  },
  {
    n: 4, title: 'Optic canal unroofing',
    do: [
      src('Thin the roof with an irrigated diamond burr, intermittently.', [MISHRA]),
      lab('Lift the last shell away from the sheath.'),
      lab('Tell bony roof from falciform ligament and optic sheath.'),
      src('The strut still separates canal and fissure.', [MISHRA]),
    ],
    find: [OPTIC_CANAL, OPTIC_NERVE, SOF, CLINOID],
    limits: [],
    ifMissing: [],
    options: [],
    atRisk: ['tb_optic_nerve_ii'],
    camera: 'pterional', bone: 'removed', morphs: { lift: 1 },
    notShown: [
      'The optic canal’s roof taken away: not drawn in this version; this model’s clinoid piece leaves the roof and the strut in place.',
      NO_SHEATH,
    ],
  },
  {
    n: 5, title: 'Clinoid hollowing and optic strut removal',
    do: [
      src('Hollow the clinoid, thin the shell, check each attachment before mobilising a fragment.', [MISHRA]),
      src('Define the residual strut beside the carotid.', [MISHRA, OTA], [{ ref: OTA, label: 'Fig. 4b' }]),
      lab('An opened air cell: trace the route of pneumatisation to the sphenoid sinus.'),
    ],
    find: [CLINOID, CAROTID, OPTIC_NERVE, OPTIC_CANAL],
    limits: [lab('Never lever on the carotid or the optic sheath.')],
    ifMissing: [],
    options: [],
    atRisk: ['sb_internal_carotid_artery', 'tb_optic_nerve_ii'],
    camera: 'pterional', bone: 'clinoid', morphs: { lift: 1 },
    notShown: [
      'The optic strut and its residue as parts of their own: this model’s clinoid piece leaves the strut and the optic canal’s roof in place.',
      'The clinoid’s air cells and their route to the sphenoid sinus: not looked for on this CT.',
      NO_SHEATH,
    ],
  },
  {
    n: 6, title: 'The clinoidal space',
    do: [
      src('Proximal and distal dural rings with the clinoidal carotid between them; optic and oculomotor nerves; ophthalmic artery.', [MISHRA, SEVGI], [{ ref: MISHRA, label: 'Fig. 2c' }]),
    ],
    find: [CAROTID, OPTIC_NERVE, find('Oculomotor nerve', 'tb_oculomotor_nerve_iii'), find('Ophthalmic artery', 'sb_ophthalmic_artery')],
    limits: [],
    ifMissing: [],
    endpoint: [
      lab('Optic canal unroofed, clinoidal space open, distal ring intact.'),
      lab('No ring division, no cavernous sinus exploration.'),
    ],
    options: [opt('Dividing the proximal and distal dural rings mobilises the clinoidal carotid.', [MISHRA], [{ ref: MISHRA, label: 'Fig. 3a' }])],
    atRisk: ['sb_internal_carotid_artery'],
    camera: 'pterional', bone: 'clinoid', morphs: { lift: 1 },
    notShown: [
      'The clinoidal space and the proximal and distal dural rings: the model has no dura; the carotid there is highlighted, whole.',
      'The optic canal unroofed: not drawn in this version (see step 4).',
    ],
  },
];

export const CLINOIDECTOMY: Approach = {
  id: 'clinoidectomy', name: 'Extradural anterior clinoidectomy', station: 'supine', view: 'transsylvian', geom: 'pterional', cutSide: 'R',
  toRemoveNote: 'The anterior clinoid process that step {n} removes: outlined in this colour.',
  frame: ['sb_appr_pterional__clinoid', 'tb_optic_nerve_ii'],
  steps: steps.map((s) => ({ ...s, id: `clinoidectomy-${s.n}`, approach: 'clinoidectomy', station: 'supine' })),
};
