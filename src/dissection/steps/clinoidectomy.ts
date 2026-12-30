import type { Approach, Step } from '../types';
import { both, dxBoth, find, lab, MISHRA, opt, OTA, piece, SEVGI, src, TAYEBI } from './common';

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
 * Drawn on the skull base module's pterional view (Skull base v3), the bone in four cumulative stages on either side
 * (milestone 4: src/dissection/bone.ts): the craniotomy from step 1 (the lab's steps begin after it), the lateral
 * sphenoid ridge drilled at step 2 with the side wall down to the middle fossa floor, the optic canal's roof (the clinoid's anterior root) at step 4, the anterior clinoid
 * process with the optic strut (its posterior root) at step 5, each outlined "to be removed" before. The `find` ids are
 * quoted from src/data/generated/sbv3-manifest.json, sbv3-landmarks.json and dissection-manifest.json; what the model
 * lacks is under `notShown` (gap list: .claude/dissection-module/gaps/REPORT.txt, rows S1.1 to S1.6).
 */

const CLINOID = find('Anterior clinoid process', ...both('anterior_clinoid_process'), ...piece('clinoidectomy', 'clinoid'));
const ROOF = find('Anterior root (optic canal roof)', ...dxBoth('anterior_root_of_the_anterior_clinoid_process'), ...piece('clinoidectomy', 'roof'));
const STRUT = find('Optic strut', ...dxBoth('optic_strut'));
const LATERAL_ROOT = find('Lateral root (lesser wing)', ...dxBoth('lateral_root_of_the_anterior_clinoid_process'));
const OPTIC_CANAL = find('Optic canal', ...both('optic_canal'));
const SOF = find('Superior orbital fissure', ...both('superior_orbital_fissure'));
const OPTIC_NERVE = find('Optic nerve', 'tb_optic_nerve_ii');
const CAROTID = find('Internal carotid artery', 'sb_internal_carotid_artery');
const TROCHLEAR = find('Trochlear nerve', 'tb_trochlear_nerve_iv');
const V1 = find('Ophthalmic nerve (V1)', 'tb_ophthalmic_nerve_v1');

const NO_SHEATH = 'The optic sheath and the falciform ligament: not in this model; the optic nerve is drawn.';

const steps: Omit<Step, 'id' | 'approach' | 'station'>[] = [
  {
    n: 1, title: 'The three attachments of the anterior clinoid',
    do: [
      src('Find the lesser sphenoid wing, the anterior root (roof of the optic canal) and the optic strut, which separates the optic canal from the superior orbital fissure.', [MISHRA, SEVGI, TAYEBI]),
      lab('Check CT for an interclinoid bridge, a caroticoclinoid foramen and air cells entering through a root.'),
    ],
    find: [find('Lesser sphenoid wing', ...both('lesser_wing')), LATERAL_ROOT, ROOF, STRUT, CLINOID, OPTIC_CANAL, SOF],
    limits: [src('Never force a fixed clinoid.', [MISHRA])],
    ifMissing: [],
    options: [],
    atRisk: [],
    camera: 'pterional', bone: 'craniotomy', morphs: { lift: 1 },
    notShown: [
      'An interclinoid bridge or a caroticoclinoid foramen: this skull shows neither, on either side (looked for on this CT’s bone).',
      'Air cells in the clinoid: not looked for on this CT.',
      'The pterional craniotomy: drawn done from step 1; the lab’s steps begin after it.',
    ],
  },
  {
    n: 2, title: 'The meningo-orbital band',
    do: [
      lab('Follow the sphenoid ridge to the lateral end of the superior orbital fissure.'),
      src('Expose both sides of the fold where temporal dura meets periorbita.', [MISHRA, TAYEBI], [{ ref: MISHRA, label: 'Fig. 2a' }]),
      src('Release it with a short cut at the bony margin.', [OTA, MISHRA]),
    ],
    // (the fissure's nerves at risk from a blade past the bony margin, Mishra 2017; the lacrimal nerve, the most
    // superficial, is not in the model: the review's CLI-4, the owner's decision of 16 December 2026)
    find: [find('Sphenoid ridge and temporal squama (drilled part)', ...piece('clinoidectomy', 'ridge')), find('Lesser sphenoid wing', ...both('lesser_wing')), SOF, TROCHLEAR, V1],
    limits: [
      src('Periorbita and orbital contents stay intact.', [OTA]),
      src('Stay clear of the neural compartment of the fissure.', [TAYEBI, MISHRA]),
    ],
    ifMissing: [lab('Find the fold’s attachment on bone and work under direct vision from above.')],
    options: [],
    atRisk: ['tb_trochlear_nerve_iv', 'tb_ophthalmic_nerve_v1'],
    camera: 'pterional', bone: 'ridge', morphs: { lift: 1 },
    notShown: [
      'The meningo-orbital band and the temporal dura: not in this model.',
      'The periorbita and the orbit’s soft tissue: not in this model.',
      'The lateral end of the superior orbital fissure and its compartments: not marked; the fissure’s one point lies where its nerves run closest together (its neural part), not at the lateral end where the band is cut.',
      'The lacrimal nerve (most superficial in the fissure, Mishra 2017) and the frontal nerve: not in this model.',
      'The sphenoid ridge: drilled here by the skull base module’s pterional rule (its lateral two-thirds, towards the clinoid’s tip), and with it the side wall down to the middle fossa floor; the rest is bone of the sphenoid as drawn.',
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
      V1, SOF,
      find('Maxillary nerve (V2)', 'tb_maxillary_nerve_v2'), find('Foramen rotundum', ...both('foramen_rotundum')),
      CLINOID, ROOF, STRUT, OPTIC_CANAL, OPTIC_NERVE,
    ],
    limits: [lab('Optic sheath undisturbed.')],
    ifMissing: [src('If the plane is lost, return to a recognisable dural edge.', [MISHRA])],
    options: [opt('In an operation for a craniopharyngioma, the optic sheath is opened to decompress the optic nerve.', [OTA], [{ ref: OTA, label: 'Fig. 4c' }])],
    atRisk: ['tb_optic_nerve_ii'],
    camera: 'pterional', bone: 'ridge', morphs: { lift: 1 },
    notShown: [
      'The temporal dura propria and the peel: not in this model; the skull base module draws the cavernous sinus’s walls by rule as one shell, its layers not apart, and not in this view.',
      NO_SHEATH,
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
    find: [ROOF, OPTIC_CANAL, OPTIC_NERVE, STRUT, SOF, CLINOID],
    limits: [],
    ifMissing: [],
    options: [],
    atRisk: ['tb_optic_nerve_ii'],
    camera: 'pterional', bone: 'roof', morphs: { lift: 1 },
    notShown: [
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
    find: [CLINOID, STRUT, CAROTID, OPTIC_NERVE, OPTIC_CANAL],
    limits: [lab('Never lever on the carotid or the optic sheath.')],
    ifMissing: [],
    options: [],
    atRisk: ['sb_internal_carotid_artery', 'tb_optic_nerve_ii'],
    camera: 'pterional', bone: 'clinoid', morphs: { lift: 1 },
    notShown: [
      'The clinoid’s air cells and their route to the sphenoid sinus: not looked for on this CT.',
      'The hollowed clinoid, its shell and the residual strut: not drawn as stages; the clinoid with the optic strut is drawn removed in one piece.',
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
      'The clinoidal space and the proximal and distal dural rings: the model draws no dural rings; the carotid there is highlighted, whole.',
    ],
  },
];

export const CLINOIDECTOMY: Approach = {
  id: 'clinoidectomy', name: 'Extradural anterior clinoidectomy', station: 'supine', view: 'transsylvian', geom: 'pterional',
  toRemoveNote: {
    ridge: 'The lateral sphenoid ridge that step {n} drills, with the side wall down to the middle fossa floor: outlined in this colour.',
    roof: 'The optic canal’s roof that step {n} removes: outlined in this colour.',
    clinoid: 'The anterior clinoid process with the optic strut that step {n} removes: outlined in this colour.',
  },
  // (the optic canal's roof and the clinoid lie under the clinoid's and the lesser wing's bone in the pterional view,
  // and the outline is the far side of a piece up to 20 mm deep: 40 mm shows them round their place in the opening, on
  // both sides; the viewer's 15 mm drew nothing at steps 2 and 3, the review's UI-1. Measured on the built site,
  // .claude/dissection-module/M6-FIX1-REPORT.txt, D1)
  toRemoveReachMm: { R: 40, L: 40 },
  // (the side's own clinoid: the skull base module's right-side piece framed the left side near the midline, MOD-3)
  frame: [...piece('clinoidectomy', 'clinoid'), 'tb_optic_nerve_ii'],
  steps: steps.map((s) => ({ ...s, id: `clinoidectomy-${s.n}`, approach: 'clinoidectomy', station: 'supine' })),
};
