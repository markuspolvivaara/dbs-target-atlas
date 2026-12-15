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
  const step = stepOf(a.id, s.step);
  if (!step) s.step = 0;
  if (s.hemi !== 'L') s.hemi = 'R';
  if (s.sel && !SB.has(s.sel) && !LM.has(s.sel)) s.sel = null;
  s.cutAbove = s.specimen ? SPECIMEN_CUT_MM : null;
  // the cerebellum drawn back (the skull base module's retrosigmoid shape) where the step looks into the angle, on the
  // side with the craniotomy; a specimen has no brain to draw back
  s.morphs = step && s.hemi === a.cutSide && !s.specimen ? { ...step.morphs } : {};
  return s;
}

bootSection({
  section: SECTION,
  nav: [['atlas', 'Steps'], ['sources', 'Sources'], ['credits', 'Credits']],
  disclaimer: 'A cadaver lab’s steps drawn on one adult’s CT with another person’s ear registered into it: positions are approximate, and a specimen differs from this model. Not for surgical planning.',
  fromLink: (hash) => sanitize(decodeDissection(hash)),
  pageOf: (hash) => decodeDissection(hash).page,
  encode: encodeDissection,
  sanitize,
  linkFields: { a: 'approach', sel: 'sel' },
  atlas: (update) => new DissectionAtlasPage(update),
  pages: () => ({ sources: dissectionSourcesPage(), credits: dissectionCreditsPage() }),
  atlasTitle: (s) => {
    const a = DISSECTION_APPROACH.get(s.approach)!;
    const st = stepOf(a.id, s.step);
    return `${a.name}: ${st ? `step ${st.n}, ${st.title}` : 'overview'} (${s.hemi === 'L' ? 'left' : 'right'})`;
  },
  define: (_id, name) => definitionFor(name)?.text,
  help: {
    rows: [
      ['H', 'Side: right ↔ left'], ['S', 'Specimen display (vault open, brain hidden): on / off'], ['N', 'Name labels: on / off'],
      ['0', 'The step’s own view'], ['Esc', 'Clear the selection'], ['?', 'This help'],
    ],
    tap: 'a structure or landmark',
  },
});
