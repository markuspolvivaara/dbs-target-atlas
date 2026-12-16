import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import './styles.css';
import { SECTIONS } from './brand';
import { definitionFor, LM, SB } from './skullbase';
import { DEFAULT_APPROACH, DISSECTION_APPROACH, stepOf } from './dissection';
import { CCJ } from './dissection/ccj';
import { CALVARIUM_CUT_MM, MORPH_SIDE, SPECIMEN_CUT_MM } from './dissection/scene';
import { decodeDissection, encodeDissection, type DissectionState } from './dissection/state';
import { DissectionAtlasPage } from './ui/dissection-atlas';
import { dissectionCreditsPage, dissectionSourcesPage } from './ui/dissection-pages';
import { bootSection } from './ui/section';

// The skull base dissection module: a Beta module (brand.ts), on the skull base model (v3).
const SECTION = SECTIONS.find((x) => x.id === 'dissection')!;

/** What follows from the approach, step, side and display: the vault's cut, the brain's shape, a selection the model has. */
function sanitize(s: DissectionState): DissectionState {
  // (the entry page is the default approach's overview, as its link reads back: the approach shown before it is not
  // kept, the review's MOD-6)
  if (s.entry) s.approach = DEFAULT_APPROACH;
  const a = DISSECTION_APPROACH.get(s.approach)!;
  const step = s.entry ? undefined : stepOf(a.id, s.step);
  if (!step) s.step = 0;
  if (s.hemi !== 'L') s.hemi = 'R';
  // (a step on the craniocervical model selects its structures; any other view the skull base model's)
  const ccj = step?.scene === 'ccj';
  if (s.sel && !(ccj ? CCJ.has(s.sel) : SB.has(s.sel) || LM.has(s.sel))) s.sel = null;
  // the two displays belong to the stations: the supine approaches have the calvarium removed (an older link's sp=1 on
  // one is the same view), the prone ones the specimen display; the entry page has neither
  if (s.entry) s.calvarium = false;
  else if (a.station === 'supine') { s.calvarium = s.calvarium || s.specimen; s.specimen = false; }
  else s.calvarium = false;
  // (the craniocervical model has no vault to open: no cut on its steps, whatever the display; and no "from inside"
  // camera: a link's c=aim there would fall back to a view from below, the review's MOD-8)
  s.cutAbove = ccj ? null : s.calvarium ? CALVARIUM_CUT_MM : s.specimen ? SPECIMEN_CUT_MM : null;
  if (ccj && s.cam.preset === 'aim') s.cam = { preset: null };
  // the cerebellum drawn back (the skull base module's retrosigmoid shape) where the step looks into the angle: the
  // shipped model's shapes are the right side's; a specimen has no brain to draw back
  s.morphs = step && !ccj && s.hemi === MORPH_SIDE && !s.specimen && !s.calvarium ? { ...step.morphs } : {};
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
  historyFields: ['entry', 'approach', 'step', 'hemi', 'specimen', 'calvarium', 'table'],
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
      ['H', 'Side: right ↔ left'], ['S', 'Specimen display (prone approaches) or Calvarium removed (supine approaches): on / off'], ['N', 'Name labels: on / off'],
      ['0', 'The step’s own view'], ['Esc', 'Clear the selection'], ['?', 'This help'],
    ],
    tap: 'a structure or landmark',
  },
});
