import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import './styles.css';
import { assetUrl, BRAND, SECTIONS, sectionGroups, SITE_ROOT } from './brand';
import { h } from './ui/h';
import { disclaimerNote, siteHeader } from './ui/shell';
import { applyTheme, injectPaletteCss, resolvedTheme, storeTheme, storedTheme, type ThemePref } from './ui/theme';

/** Home page of the Open Neuroanatomy Atlas: introduction and the sections. Light: no 3D code. */

// Links shared before the site had sections (…/#/atlas?…) belong to the DBS section: on a fresh load, and on a hash
// change on an open home page. (An inline script in index.html did the first; a strict content security policy forbids
// it: the audit's P2S-20.)
const LEGACY = /^#\/(atlas|imaging|coords|refs|credits|settings)\b/;
const toDbs = () => { if (LEGACY.test(location.hash)) location.replace(`${SITE_ROOT}dbs/${location.hash}`); };
toDbs();
window.addEventListener('hashchange', toDbs);

injectPaletteCss();
let theme: ThemePref = storedTheme();
applyTheme(theme);

const themeBtn = h('button', { type: 'button', class: 'theme-btn', onclick: () => {
  const r = resolvedTheme(theme);
  theme = theme === 'system' ? (r === 'dark' ? 'light' : 'dark') : theme === 'light' ? 'dark' : 'system';
  storeTheme(theme); applyTheme(theme); label();
} });
function label() {
  themeBtn.textContent = theme === 'system' ? 'Theme: auto' : theme === 'light' ? 'Theme: light' : 'Theme: dark';
  themeBtn.setAttribute('aria-label', `Colour theme: ${theme}. Change theme`);
}
label();

// (no Settings link: it opened the DBS section's page of indications, not settings of the site; the theme button is in
// the header: the audit's UI-19)
const nav: HTMLElement[] = [];

// each module's card: the whole card is the link, over a view of the module itself (public/assets/home/<id>.webp)
const card = (s: (typeof SECTIONS)[number]) => {
  const live = s.status === 'live';
  // absolute: a url() inside a custom property resolves against the stylesheet that uses it, not this page
  const style = `--img: url('${new URL(assetUrl(`assets/home/${s.id}.webp`), location.href).href}')`;
  const body = [
    h('h2', {}, s.name, live ? null : h('span', { class: 'badge' }, 'Coming soon')),
    h('p', {}, s.summary),
    live ? h('span', { class: 'open', 'aria-hidden': 'true' }, `Open ${s.name} →`) : h('p', { class: 'aside' }, 'In development.'),
  ];
  return live
    ? h('a', { class: 'section-card', 'data-section': s.id, href: `${SITE_ROOT}${s.path}`, style }, ...body)
    : h('article', { class: 'section-card soon', 'data-section': s.id, style }, ...body);
};
const groups = sectionGroups();
const cards = groups.main.map(card);
const altCards = groups.alt.map(card);
const betaCards = groups.beta.map(card);

const main = h('main', { id: 'main', class: 'home wrap' },
  h('h1', {}, BRAND.name),
  h('p', { class: 'lede' }, BRAND.tagline),
  h('div', { class: 'section-grid' }, ...cards),
  altCards.length ? h('section', { class: 'alt-versions', 'aria-labelledby': 'alt-title' },
    h('h2', { id: 'alt-title' }, 'Alternative versions'),
    h('p', { class: 'aside' }, 'Earlier versions of a section, kept for comparison.'),
    h('div', { class: 'section-grid' }, ...altCards)) : null,
  // modules still being built, after the others
  betaCards.length ? h('section', { class: 'beta-modules', 'aria-labelledby': 'beta-title' },
    h('h2', { id: 'beta-title' }, 'Beta'),
    h('p', { class: 'aside' }, 'Modules still being built. Their content is incomplete and has not been fully reviewed.'),
    h('div', { class: 'section-grid' }, ...betaCards)) : null,
  h('section', { class: 'card about' },
    h('h2', {}, 'About'),
    h('p', {}, 'All 3D anatomy comes from published atlases, converted by an open pipeline and checked against its sources. Every clinical statement links to its reference.'),
    h('p', {}, 'The code is open source under GPL-3.0. The anatomical data carry their sources’ own licences (GPL-3.0 with a non-commercial request, CC BY-SA 4.0, CC BY 4.0, non-commercial data terms): see each section’s Credits. ', h('a', { href: BRAND.repo, target: '_blank', rel: 'noopener' }, 'Source code'), '.'),
    h('p', {}, 'Data, licences and credits: ', ...SECTIONS.flatMap((s, i) => [i ? ' · ' : '', h('a', { href: `${SITE_ROOT}${s.path}#/credits` }, s.name)]), '.'),
    h('p', {}, 'What was corrected or added, and when: ', h('a', { href: `${SITE_ROOT}changes/` }, 'What changed'), '.')),
);

// who made it, and how to reach him
const CONTACT = 'markus.polvivaara@pm.me';
const footer = h('footer', { class: 'site-footer' },
  h('p', {}, 'Made by Markus Polvivaara, neurosurgeon, Tampere University Hospital, Finland.'),
  h('p', {}, 'Contact: ', h('a', { href: `mailto:${CONTACT}` }, CONTACT)));

document.getElementById('app')!.append(
  h('a', { class: 'skip', href: '#main' }, 'Skip to content'),
  siteHeader({ section: null, nav, themeBtn }),
  // (most sections are one person's CT, not the MNI template: the audit's UI-27)
  disclaimerNote('Atlas-based group anatomy (MNI 2009b) and single-patient CT anatomy; individual anatomy varies. Not for surgical planning.'),
  main,
  footer,
);
document.body.dataset.page = 'home';
document.body.dataset.ready = '1';
