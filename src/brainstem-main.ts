import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import './styles.css';
import { SECTIONS } from './brand';
import { BS, DEFINITIONS, kindOf } from './brainstem';
import { NUCLEUS_SUMMARY } from './brainstem/content';
import { BS_GROUP } from './brainstem/groups';
import { decodeBs, encodeBs, settleSyndrome, type BsState } from './brainstem/state';
import { SYNDROMES } from './brainstem/syndromes';
import { BrainstemAtlasPage } from './ui/brainstem-atlas';
import { bsCreditsPage, bsSourcesPage } from './ui/brainstem-pages';
import { bootSection } from './ui/section';

function sanitize(s: BsState): BsState {
  if (!BS_GROUP.has(s.grp)) s.grp = 'overview';
  // (a lesion is not a structure to select: it has no card of its own)
  if (s.sel && (!BS.has(s.sel) || kindOf(s.sel) === 'lesion')) s.sel = null;
  return settleSyndrome(s);
}

bootSection({
  section: SECTIONS.find((s) => s.id === 'brainstem')!,
  nav: [['atlas', 'Atlas'], ['sources', 'Sources'], ['credits', 'Credits']],
  disclaimer: 'One model fitted to a template brain; nerves, nuclei and entry zones are approximate and individual anatomy varies. Not for surgical planning.',
  fromLink: (hash) => sanitize(decodeBs(hash)),
  pageOf: (hash) => decodeBs(hash).page,
  encode: encodeBs,
  sanitize,
  linkFields: { g: 'grp', sel: 'sel', ls: 'lesionSide', row: 'row' },
  atlas: (update) => new BrainstemAtlasPage(update),
  pages: () => ({ sources: bsSourcesPage(), credits: bsCreditsPage() }),
  atlasTitle: (s) => (s.sel ? (BS.get(s.sel)?.name ?? '') : BS_GROUP.get(s.grp)!.name),
  // (the text version of the view: each structure's definition, by name, as on its card, or what its card says it is)
  define: (id, name) => SYNDROMES.find((s) => s.lesion === id)?.drawing.text ?? DEFINITIONS[name]?.text ?? NUCLEUS_SUMMARY[id]?.[0].text,
  help: {
    rows: [
      ['1 – 5', 'Camera: front, back, side, back-oblique, from above'],
      ['H', 'Side: both → left → right'], ['S', 'Axial slice: on / off'],
      ['N', 'Name labels: hover → all → off'], ['M', 'Measure distance'], ['Esc', 'Release a pinned sign, close the card or stop measuring'], ['?', 'This help'],
    ],
    tap: 'a structure or entry zone',
  },
});
