import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import './styles.css';
import { SECTIONS } from './brand';
import { definitionFor, LM, SB } from './skullbase';
import { DISSECTION_APPROACH, stepOf } from './dissection';
import { SPECIMEN_CUT_MM } from './dissection/scene';
import { decodeDissection, encodeDissection, type DissectionState } from './dissection/state';
import { DissectionAtlasPage } from './ui/dissection-atlas';
import { dissectionCreditsPage, dissectionSourcesPage } from './ui/dissection-pages';
import { bootSection } from './ui/section';

// The skull base dissection module: a Beta module (brand.ts), on the skull base model (v3).
const SECTION = SECTIONS.find((x) => x.id === 'dissection')!;

/** What follows from the approach, step, side and display: the vault's cut, the brain's shape, a selection the model has. */
function sanitize(s: DissectionState): DissectionState {
  const a = DISSECTION_APPROACH.get(s.approach)!;
  const step = s.entry ? undefined : stepOf(a.id, s.step);
  if (!step) s.step = 0;
  if (s.hemi !== 'L') s.hemi = 'R';
  if (s.sel && !SB.has(s.sel) && !LM.has(s.sel)) s.sel = null;
  s.cutAbove = s.specimen ? SPECIMEN_CUT_MM : null;
  // the cerebellum drawn back (the skull base module's retrosigmoid shape) where the step looks into the angle, on the
  // side with the craniotomy; a specimen has no brain to draw back
  s.morphs = step && s.hemi === a.cutSide && !s.specimen ? { ...step.morphs } : {};
  return s;
}

let page: DissectionAtlasPage | null = null;

bootSection({
  section: SECTION,
  nav: [['atlas', 'Steps'], ['sources', 'Sources'], ['credits', 'Credits']],
  disclaimer: 'A cadaver lab’s steps drawn on one adult’s CT with another person’s ear registered into it: positions are approximate, and a specimen differs from this model. Not for surgical planning.',
  fromLink: (hash) => sanitize(decodeDissection(hash)),
  pageOf: (hash) => decodeDissection(hash).page,
  encode: encodeDissection,
  sanitize,
  linkFields: { a: 'approach', sel: 'sel' },
  // each step, side and display chosen on the page is a history entry: Back returns to the step before
  historyFields: ['entry', 'approach', 'step', 'hemi', 'specimen', 'table'],
  atlas: (update) => (page = new DissectionAtlasPage(update)),
  // (the table display, and its wake lock, only on the atlas page)
  afterRender: (s) => page?.syncTable(s.page === 'atlas' && s.table),
  pages: () => ({ sources: dissectionSourcesPage(), credits: dissectionCreditsPage() }),
  atlasTitle: (s) => {
    if (s.entry) return `Approaches (${s.hemi === 'L' ? 'left' : 'right'})`;
    const a = DISSECTION_APPROACH.get(s.approach)!;
    const st = stepOf(a.id, s.step);
    return `${a.name}: ${st ? `step ${st.n}, ${st.title}` : 'overview'} (${s.hemi === 'L' ? 'left' : 'right'})`;
  },
  define: (_id, name) => definitionFor(name)?.text,
  help: {
    rows: [
      ['T', 'At the table (large type, big Previous and Next, the screen kept on) ↔ read through'],
      ['← →', 'At the table: the previous or next step (there the arrows do not turn the 3D view)'],
      ['Swipe', 'At the table, on the step’s text: left for the next step, right for the previous'],
      ['H', 'Side: right ↔ left'], ['S', 'Specimen display (vault open, brain hidden): on / off'], ['N', 'Name labels: on / off'],
      ['0', 'The step’s own view'], ['Esc', 'Clear the selection'], ['?', 'This help'],
    ],
    tap: 'a structure or landmark',
  },
});
