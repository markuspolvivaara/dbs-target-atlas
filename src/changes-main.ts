import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import './styles.css';
import { BRAND, SECTIONS, SITE_ROOT } from './brand';
import { CHANGELOG, changeMonths, type ChangeEntry, type ChangeKind } from './data/changelog';
import { h } from './ui/h';
import { siteHeader } from './ui/shell';
import { applyTheme, injectPaletteCss, resolvedTheme, storeTheme, storedTheme, type ThemePref } from './ui/theme';

/** The "What changed" page: what was corrected or added on the site, and when (src/data/changelog.ts). No 3D code. */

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

const KIND: Record<ChangeKind, string> = { correction: 'Corrected', addition: 'Added', site: 'The site' };
const where = (e: ChangeEntry) => {
  if (e.section === 'site') return h('span', {}, 'Whole site');
  const s = SECTIONS.find((x) => x.id === e.section)!;
  return h('a', { href: `${SITE_ROOT}${s.path}` }, s.name);
};
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const entry = (e: ChangeEntry) => h('li', { class: `change change-${e.kind}`, 'data-prs': e.prs.join(' ') },
  h('p', { class: 'change-meta' },
    h('time', { datetime: e.date }, day(e.date)), ' · ', where(e), ' · ', h('span', { class: 'tag' }, KIND[e.kind])),
  h('p', { class: 'change-text' }, e.text),
  h('p', { class: 'change-prs' }, ...e.prs.flatMap((n, i) => [i ? ', ' : '', h('a', { href: `${BRAND.repo}/pull/${n}`, rel: 'noopener' }, `pull request ${n}`)])));

const main = h('main', { id: 'main', class: 'page wrap changes' },
  h('h1', {}, 'What changed'),
  h('p', { class: 'lede' }, 'What was corrected or added on the site, and when. In each month the corrections of content come first, then what was added, then a line on the site itself. Each entry links to the pull request that gives the details.'),
  ...changeMonths(CHANGELOG).map((m) => h('section', { class: 'card', 'aria-labelledby': `m-${m.key}` },
    h('h2', { id: `m-${m.key}` }, m.label),
    h('ul', { class: 'refs changes-list' }, ...m.entries.map(entry)))),
  h('p', { class: 'aside' }, 'Earlier changes, from before November 2026, are in the project’s ', h('a', { href: `${BRAND.repo}/commits/main`, rel: 'noopener' }, 'history of commits'), '.'),
);

document.getElementById('app')!.append(
  h('a', { class: 'skip', href: '#main' }, 'Skip to content'),
  siteHeader({ section: null, nav: [], themeBtn }),
  main,
);
document.body.dataset.page = 'changes';
document.body.dataset.ready = '1';
