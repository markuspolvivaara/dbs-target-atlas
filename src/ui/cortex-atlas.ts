import * as THREE from 'three';
import { SITE_ROOT } from '../brand';
import { endsOn, type EndHere } from '../data/ends';
import type { CameraPreset } from '../data/schema';
import type { Hemi } from '../state';
import { CTX, CTX_REFS, DBS_PARCEL, DK_NAMES, FN_GROUPS, FUNCTIONS, LABEL, LOBE, LOBES, MEDIAL_WALL, METHOD, shortName, type CtxDefinition, type CtxLabel, type FnGroupId, type LobeId } from '../cortex';
import { cortexScene, REGION_TOKEN, viewLabels, type CortexPlan } from '../cortex/scene';
import { dominanceNote, fixedSide, heldSideTitle, synOpens, type ColourMode, type CortexState } from '../cortex/state';
import { DOMINANCE_PARAGRAPH, type DominanceKind } from '../cortex/dominance';
import { VIEW, VIEWS, type ViewId } from '../cortex/views';
import { REGION, REGION_TRACT, REGIONS, regionTract, type RegionPart, type SurgicalRegion } from '../cortex/regions';
import { SYN_GROUPS, SYNDROME, SYNDROMES, type Claim, type Syndrome } from '../cortex/syndromes';
import { Viewer, type PickInfo } from '../viewer/Viewer';
import { announce, h } from './h';
import { legendBox } from './legendbox';
import type { LegendGroup } from './textview';
import { citationPanel } from './citations';
import { figureControl } from './figure';
import { tech } from './fold';
import { structureBar } from './structurebar';
import { refLinksFrom } from './reflinks';
import { bindSheetDrag, buildSlicesPane, syncSlicesPane, drawGizmo, layoutLabels, type LabelItem, stageStatus, revealCard, viewButtons, scrollHint, watchOverlays, keepFocus, rovingToolbar, viewFailed } from './stage';
import { MeasureTool } from './measure';
import { chips, clear, eyeIcon, fmtMm } from './widgets';

type Update = (fn: (s: CortexState) => void, opts?: { camera?: boolean }) => void;

const PRESETS: [CameraPreset, string, string, string][] = [
  ['lateral', 'Lateral', '1', 'Lat'], ['medial', 'Medial', '2', 'Med'], ['inferior', 'Basal', '3', 'Bas'],
  ['axial', 'Superior', '4', 'Sup'], ['coronal', 'Anterior', '5', 'Ant'],
];
const VIEW_WORD: Record<string, string> = { S: 'superior', A: 'anterior', L: 'lateral', P: 'posterior', M: 'medial', I: 'inferior' };
const KIND_LABEL: Record<CtxLabel['kind'], string> = { gyrus: 'Gyrus', sulcus: 'Sulcus', 'gyrus and sulcus': 'Gyrus and sulcus', pole: 'Pole' };
const pct = (x: number) => `${Math.round(x * 100)}%`;
const lobeName = (id: LobeId) => LOBE.get(id)!.name;
const tokenOf = (id: string) => CTX.get(id)?.colour.token ?? 'cortex';

/** The 3D page of the cortex section: views, lobes, label cards and the pial / inflated surface. */
export class CortexAtlasPage {
  readonly el: HTMLElement;
  viewer!: Viewer<CortexState, CortexPlan>;
  private s!: CortexState;
  private stage: HTMLElement;
  private panel: HTMLElement;
  private tabs: Record<string, HTMLElement> = {};
  private tabBtns: Record<string, HTMLButtonElement> = {};
  private tip = h('div', { class: 'tip', role: 'tooltip', hidden: true });
  private readout = h('div', { class: 'readout', 'aria-live': 'off' });
  private legend = h('ul', { class: 'legend3d' });
  private labels = h('div', { class: 'labels', 'aria-hidden': 'true' });
  private surfLabels = h('div', { class: 'labels surf-labels', 'aria-hidden': 'true' });
  private leaders = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private legendHover: string | null = null;
  private gizmo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private status = stageStatus(() => { void this.viewer.retryFailed(); });
  private sheetState: 'peek' | 'full' = 'peek';
  /** the toolbar's Measure tool (ui/measure.ts): its finished measurement is part of the view's state */
  private measure = new MeasureTool(() => this.viewer, { title: 'Measure distance between two points on the pial surface (M)', prompt: 'Click or tap two points on the pial surface (straight-line distance).', distance: (mm) => `Distance ${mm} mm (straight line, template brain: about 5 to 12 % longer than in an average adult brain)` },
    (m) => this.update((s) => { if (m) s.measured = m; else delete s.measured; }));
  private lastKey = '';

  constructor(private update: Update) {
    this.stage = h('section', { class: 'stage', 'aria-label': '3D viewer' });
    this.panel = h('aside', { class: 'panel', id: 'panel', tabindex: -1, 'aria-label': 'Anatomy and tools', 'data-sheet': 'peek' });
    this.el = h('div', { class: 'atlas' }, this.stage, this.panel);
    this.buildStage();
    this.buildPanel();
  }

  // ---------------------------------------------------------------- stage
  private buildStage(): void {
    const host = h('div', { class: 'viewer-host' });
    const toolbar = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'View' });
    const presetGroup = h('div', { class: 'tgroup', role: 'group', 'aria-label': 'Camera presets' });
    for (const [p, label, key, short] of PRESETS) {
      presetGroup.append(h('button', {
        type: 'button', class: 'tbtn', 'data-preset': p, title: `${label} (${key})`, 'aria-label': label,
        onclick: () => this.update((s) => { s.cam = { preset: p }; if (p === 'medial' && s.hemi === 'both') s.hemi = 'L'; }, { camera: true }),
      }, h('span', { class: 'long' }, label), h('span', { class: 'short', 'aria-hidden': 'true' }, short)));
    }
    const hemiGroup = h('div', { class: 'tgroup seg', role: 'group', 'aria-label': 'Hemisphere' });
    for (const [v, label, short] of [['L', 'Left', 'L'], ['both', 'Both', 'L+R'], ['R', 'Right', 'R']] as [Hemi, string, string][]) {
      hemiGroup.append(h('button', {
        type: 'button', class: 'tbtn', 'data-hemi': v, 'aria-pressed': 'false', title: `${label} hemisphere (H cycles)`, 'aria-label': `${label} hemisphere`,
        onclick: () => this.update((s) => { s.hemi = v; }),
      }, h('span', { class: 'long' }, label), h('span', { class: 'short', 'aria-hidden': 'true' }, short)));
    }
    const surfGroup = h('div', { class: 'tgroup seg', role: 'group', 'aria-label': 'Surface' },
      ...([[0, 'Pial', 'The brain surface as it is (pial surface)'], [1, 'Inflated', 'Smoothed so the sulci open up; light = gyral crown, dark = sulcal depth']] as const)
        .map(([v, label, title]) => h('button', { type: 'button', class: 'tbtn', 'data-inflate': String(v), 'aria-pressed': 'false', title: `${title} (I toggles)`, onclick: () => this.setInflate(v) }, label)));
    const share = h('button', { type: 'button', class: 'tbtn', title: 'Copy a link to this exact view', onclick: () => { void this.copyLink(share); } }, 'Copy link');
    const labelGroup = h('div', { class: 'tgroup seg', role: 'group', 'aria-label': 'Name labels' },
      h('span', { class: 'tlabel' }, 'Labels'),
      ...([['all', 'All', 'Name every highlighted label that faces you'], ['hover', 'Hover', 'Name only what you point at, select or hover in the list'], ['off', 'Off', 'No name labels']] as const)
        .map(([v, label, title]) => h('button', { type: 'button', class: 'tbtn', 'data-labels': v, 'aria-pressed': 'false', title: `${title} (N cycles)`, onclick: () => this.update((s) => { s.labels = v; }) }, label)));
    toolbar.append(presetGroup, hemiGroup, surfGroup, labelGroup, h('div', { class: 'tgroup' }, this.measure.btn, share,
      figureControl(() => ({ viewer: this.viewer, stage: this.stage, labels: this.labels, leaders: this.leaders, gizmo: this.gizmo, legend: this.legend }))), viewButtons(() => this.resetView()));
    this.gizmo.setAttribute('viewBox', '-40 -40 80 80');
    this.gizmo.setAttribute('class', 'gizmo');
    this.gizmo.setAttribute('aria-hidden', 'true');
    const bottom = h('div', { class: 'stage-bottom' },
      legendBox(this.legend, this.stage, () => this.viewer),
      h('div', { class: 'readout-box' }, this.measure.out, this.readout));
    this.leaders.setAttribute('class', 'leaders');
    this.leaders.setAttribute('aria-hidden', 'true');
    this.stage.append(host, toolbar, this.surfLabels, this.leaders, this.labels, this.gizmo, bottom, this.tip, this.status.el);
    scrollHint(toolbar);
    rovingToolbar(toolbar);
    this.readout.textContent = 'Point at the surface for its MNI position';

    this.viewer = new Viewer<CortexState, CortexPlan>(host, {
      hover: (info, x, y) => this.showTip(info, x, y),
      pick: (info) => { if (info.id && info.kind === 'structure') this.update((s) => { s.sel = s.sel === info.id ? null : info.id; }); },
      readout: (ras) => this.showReadout(ras),
      measure: (pts) => this.measure.picked(pts),
      cameraChanged: (pos, tgt) => this.update((s) => {
        s.cam = { preset: s.cam.preset, pos: [pos.x, pos.y, pos.z], tgt: [tgt.x, tgt.y, tgt.z] };
      }, { camera: false }),
      leadMoved: () => undefined,
      status: (t) => this.status.set(t),
      loadFailed: (names) => this.status.failed(names),
      lead: () => undefined,
      moving: (on) => this.stage.classList.toggle('moving', on),
    }, cortexScene);
    const origRender = this.viewer.renderer.render.bind(this.viewer.renderer);
    this.viewer.renderer.render = (sc, cam) => { origRender(sc, cam); this.placeLabels(); };
    watchOverlays(this.stage, () => this.viewer.invalidate());
  }

  private setInflate(v: number): void {
    // (a surgical region's tracts are drawn on the pial surface only: they do not follow the inflated one)
    if (v && this.s?.region) return;
    if (v && this.measure.on) this.measure.toggle();
    this.update((s) => { s.inflate = v; });
  }

  // ---------------------------------------------------------------- panel
  private buildPanel(): void {
    const handle = h('button', {
      type: 'button', class: 'sheet-handle', 'aria-label': 'Expand or collapse panel', 'aria-expanded': 'false',
      onclick: () => this.setSheet(this.sheetState === 'peek' ? 'full' : 'peek'),
    }, h('span', { class: 'grip' }));
    bindSheetDrag(handle, (st) => this.setSheet(st));
    const tablist = h('div', { class: 'ptabs', role: 'tablist', 'aria-label': 'Panel' });
    const names: [string, string][] = [['overview', 'Anatomy'], ['display', 'Display'], ['slices', 'Slices']];
    for (const [id, label] of names) {
      const b = h('button', {
        type: 'button', role: 'tab', class: 'ptab', id: `ptab-${id}`, 'aria-controls': `pane-${id}`,
        'aria-selected': id === 'overview' ? 'true' : 'false', tabindex: id === 'overview' ? 0 : -1,
        onclick: () => this.selectTab(id),
        onkeydown: (e: Event) => {
          const k = (e as KeyboardEvent).key;
          if (k !== 'ArrowRight' && k !== 'ArrowLeft') return;
          e.preventDefault();
          const n = names[(names.findIndex(([x]) => x === id) + 1) % names.length][0];
          this.selectTab(n); this.tabBtns[n].focus();
        },
      }, label) as HTMLButtonElement;
      this.tabBtns[id] = b;
      tablist.append(b);
      this.tabs[id] = h('div', { class: 'pane', role: 'tabpanel', id: `pane-${id}`, 'aria-labelledby': `ptab-${id}`, hidden: id !== 'overview' });
    }
    this.panel.append(handle, tablist, ...Object.values(this.tabs));
    citationPanel(this.panel);
    structureBar(this.viewer, this.stage, (fn) => this.update(fn));
    scrollHint(tablist);
  }

  private selectTab(id: string, expand = true): void {
    for (const [k, b] of Object.entries(this.tabBtns)) {
      b.setAttribute('aria-selected', String(k === id));
      b.tabIndex = k === id ? 0 : -1;
      this.tabs[k].hidden = k !== id;
    }
    if (expand && this.sheetState === 'peek' && window.matchMedia('(max-width: 899px)').matches) this.setSheet('full');
  }

  private setSheet(st: 'peek' | 'full'): void {
    this.sheetState = st;
    this.panel.dataset.sheet = st;
    this.panel.querySelector('.sheet-handle')?.setAttribute('aria-expanded', String(st === 'full'));
  }

  // ---------------------------------------------------------------- render
  render(s: CortexState, opts: { camera: boolean }): void {
    const prev = this.s;
    this.s = s;
    this.measure.sync(s.measured);
    this.viewer.apply(s, { animateCamera: opts.camera }).then(() => this.renderLegend()).catch((e: unknown) => viewFailed(this.status, e));
    // (a region or syndrome tied to one hemisphere is drawn on that side only, as its card says: the other choices are off)
    const fixed = fixedSide(s);
    const held = heldSideTitle(s);
    this.stage.querySelectorAll<HTMLButtonElement>('[data-hemi]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.hemi === s.hemi));
      b.disabled = !!fixed && b.dataset.hemi !== fixed;
      b.title = b.disabled ? held : `${b.getAttribute('aria-label')} (H cycles)`;
      // (the toolbar's one tab stop is not left on a button that is now off)
      if (b.disabled && b.tabIndex === 0) { b.tabIndex = -1; this.stage.querySelector<HTMLButtonElement>(`[data-hemi="${fixed}"]`)!.tabIndex = 0; }
    });
    this.stage.querySelectorAll<HTMLButtonElement>('.toolbar [data-labels]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.labels === s.labels)));
    this.stage.querySelectorAll<HTMLButtonElement>('[data-inflate]').forEach((b) => {
      b.setAttribute('aria-pressed', String(Number(b.dataset.inflate) === s.inflate));
      // (a surgical region is drawn on the pial surface only: its tracts do not follow the inflated one)
      if (b.dataset.inflate === '1') { b.disabled = !!s.region; b.title = s.region ? 'A surgical region is shown on the pial surface: the tracts do not follow the inflated one' : 'Smoothed so the sulci open up; light = gyral crown, dark = sulcal depth (I toggles)'; }
    });
    this.stage.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) => b.toggleAttribute('data-active', b.dataset.preset === s.cam.preset));
    this.measure.btn.disabled = s.inflate > 0;
    const key = `${s.view}|${s.lobe}|${s.fn}|${s.syn}|${s.region}|${s.sel}|${s.colour}`;
    if (key !== this.lastKey || !prev) { this.lastKey = key; this.renderOverview(); }
    this.renderDisplay();
    this.renderSlices();
    if (prev && prev.sel !== s.sel && s.sel) this.selectTab('overview', false);
    // the card of what was just selected (or of a link's selection) is brought to the top of the panel
    if (s.sel && prev?.sel !== s.sel) revealCard(this.panel);
    // (and a syndrome's or a surgical region's card, when one is chosen)
    else if (s.syn && prev?.syn !== s.syn) revealCard(this.panel, '.syn-card');
    else if (s.region && prev?.region !== s.region) revealCard(this.panel, '.region-card');
  }

  private pickView(id: ViewId): void {
    this.update((st) => {
      const v = VIEW.get(id)!;
      st.view = id; st.hemi = v.hemi; st.cam = { preset: null }; st.sel = null; st.syn = null; st.region = null; st.hidden = []; delete st.opacity;
    }, { camera: true });
  }

  private renderOverview(): void {
    const s = this.s;
    const pane = this.tabs.overview;
    clear(pane);
    const v = VIEW.get(s.view)!;
    pane.append(h('p', { class: 'chips-label' }, 'View'),
      chips(VIEWS.map((x) => [x.id, x.name]), v.id, (id) => this.pickView(id), { label: 'View', cls: 'grp-chips' }));
    pane.append(h('p', { class: 'chips-label' }, 'Lobe'),
      chips<string>([['all', 'All'], ...LOBES.map((l): [string, string] => [l.id, l.name])], s.lobe ?? 'all',
        (id) => this.update((st) => { st.lobe = id === 'all' ? null : (id as LobeId); st.sel = null; st.syn = null; st.region = null; }), { label: 'Lobe', cls: 'grp-chips lobe-chips' }));
    pane.append(h('p', { class: 'chips-label' }, 'Function'),
      chips<string>([['none', 'None'], ...FN_GROUPS.map((g): [string, string] => [g.id, g.name])], s.fn ?? 'none',
        (id) => this.update((st) => { st.fn = id === 'none' ? null : (id as FnGroupId); st.sel = null; st.syn = null; st.region = null; }), { label: 'Function', cls: 'grp-chips fn-chips' }));
    if (s.fn) pane.append(this.fnCard(s.fn));
    // syndromes, by group: choosing one draws its usual cortex on the side the sources give, from its camera
    pane.append(h('p', { class: 'chips-label' }, 'Syndrome'));
    for (const g of SYN_GROUPS) {
      const of = SYNDROMES.filter((x) => x.group === g.id);
      if (!of.length) continue;
      pane.append(h('p', { class: 'chips-sublabel' }, g.name),
        chips<string>(of.map((x): [string, string] => [x.id, x.name]), s.syn, (id) => this.pickSyndrome(id), { label: g.name, cls: 'grp-chips syn-chips' }));
    }
    const sy = s.syn ? SYNDROME.get(s.syn) : undefined;
    if (sy) pane.append(this.synCard(sy));
    // surgical regions (glioma surgery): the cortex to spare and the tracts under it, drawn together
    pane.append(h('p', { class: 'chips-label' }, 'Surgical region'),
      chips<string>(REGIONS.map((x): [string, string] => [x.id, x.name]), s.region, (id) => this.pickRegion(id), { label: 'Surgical region', cls: 'grp-chips region-chips' }));
    const rg = s.region ? REGION.get(s.region) : undefined;
    if (rg) pane.append(this.regionCard(rg));
    const ids = viewLabels(s);
    const btn = (id: string) => h('button', {
      type: 'button', class: 'chip sb-item', 'aria-pressed': String(s.sel === id), 'data-id': id,
      onclick: () => this.update((st) => { st.sel = st.sel === id ? null : id; }),
      onmouseenter: () => { this.legendHover = id; this.viewer.invalidate(); },
      onmouseleave: () => { this.legendHover = null; this.viewer.invalidate(); },
    }, h('span', { class: 'swatch', style: this.swatchStyle(id) }), shortName(id));
    // (a syndrome or region drawn only by HMAT areas lists no gyri: its card lists what is drawn)
    const what = rg ? 'region' : sy ? 'syndrome' : null;
    if (ids.length || !what) pane.append(h('p', { class: 'chips-label' }, what ? `Gyri and sulci drawn for this ${what} (${ids.length})` : `Gyri and sulci in this view (${ids.length})`),
      h('div', { class: 'chips wrap sb-list' }, ...ids.map(btn)));
    if (s.sel) pane.append(s.sel === MEDIAL_WALL ? this.medialWallCard() : regionTract(s.region, s.sel) ? this.tractCard(s.sel) : this.card(s.sel));
    const viewCard = h('article', { class: 'card' },
      h('p', { class: 'eyebrow' }, 'View'),
      h('h2', {}, `${v.name} view`),
      h('p', {}, v.description),
      h('p', { class: 'aside' }, 'Labels: the Destrieux parcellation of FreeSurfer (its file aparc.a2009s; the paper is Destrieux et al. 2010), run on the MNI 2009b template brain shipped with Lead-DBS. One template, not an individual brain: the pattern of sulci varies between people.'));
    const lobeCard = s.lobe ? this.lobeCard(s.lobe) : null;
    if (s.sel) pane.append(h('details', { class: 'more' }, h('summary', {}, `About the ${v.name.toLowerCase()} view`), viewCard, lobeCard));
    else pane.append(...(lobeCard ? [lobeCard] : []), viewCard);
  }

  private swatchStyle(id: string): string {
    const l = LABEL.get(id);
    return this.s.colour === 'atlas' && l ? `--c: ${l.atlasColour}` : `--c: var(--c-${tokenOf(id)})`;
  }

  private defBlock(def: CtxDefinition | null, what: string): HTMLElement[] {
    if (!def) return [h('dt', {}, 'Definition'), h('dd', {}, `Z-Anatomy ships no definition for ${what}.`)];
    const edits = def.edits ?? [];
    // a text written here where Z-Anatomy ships none, from the paper it cites (the site audit's B-014)
    if (def.refIds) return [h('dt', {}, 'Definition'), h('dd', {}, h('p', {}, def.text),
      h('p', { class: 'aside def-own' }, `Written for this atlas from ${def.source} (full text): Z-Anatomy ships no definition for ${what}. `, refLinksFrom(CTX_REFS, def.refIds)))];
    return [h('dt', {}, def.scope ? `About ${def.scope}` : 'Definition'), h('dd', {}, h('p', {}, def.text),
      h('p', { class: 'aside' }, `From Wikipedia (CC BY-SA 3.0), as shipped with Z-Anatomy; not checked against the literature${edits.length ? ', except as corrected below' : ''}. `,
        def.url ? h('a', { href: def.url, target: '_blank', rel: 'noopener' }, 'Source page') : null),
      // a text changed here says so, with what it said before and why (the licence asks for changes to be indicated)
      ...edits.map((e) => h('p', { class: 'aside def-edit' }, e.to
        ? `Corrected here: “${e.from.trim()}” now reads “${e.to}”. ${e.why}.`
        : `Corrected here: “${e.from.replace(/^[\s,;]+/, '')}” is left out. ${e.why}.`)))];
  }

  private card(id: string): HTMLElement {
    const close = h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => this.update((s) => { s.sel = null; }) }, '×');
    const l = LABEL.get(id);
    if (!l) return h('p', {}, '');
    const link = (to: string, text: string) => h('button', { type: 'button', class: 'linklike', onclick: () => this.update((s) => { s.sel = to; }) }, text);
    const lobes = l.lobes.map((x) => `${lobeName(x.lobe).toLowerCase()} ${pct(x.share)}`).join(', ');
    const borders = l.borders.filter((b) => b.id !== MEDIAL_WALL);
    return h('article', { class: 'card sel', style: `--accent: var(--c-${tokenOf(id)})` }, close,
      // the lobe it is shown with first, then any other lobe holding a quarter of it
      h('p', { class: 'eyebrow' }, `${KIND_LABEL[l.kind]} · ${[l.lobe, ...l.lobes.map((x) => x.lobe).filter((x) => x !== l.lobe)].map((x) => lobeName(x)).join(' / ')}`),
      h('h2', {}, h('span', { class: 'swatch', style: this.swatchStyle(id) }), shortName(id)),
      h('p', { class: 'aside' }, `Destrieux name: ${l.name} (${l.short}).`),
      h('dl', {},
        ...this.defBlock(l.definition, 'this label'),
        h('dt', {}, 'Seen on'), h('dd', {}, `${l.views.map((v) => VIEW_WORD[v]).join(', ')} views (Destrieux et al. 2010, Table 1).`),
        h('dt', {}, 'Lobe'), h('dd', {},
          l.lobeBy === 'name' ? `Shown with the ${lobeName(l.lobe).toLowerCase()}, as its Destrieux name places it. ` : '',
          `Measured: ${lobes} of its surface, by the Desikan-Killiany regions it overlaps, grouped into lobes as in Klein & Tourville 2012.`),
        borders.length ? tech('borders-measured', 'Borders (measured)', h('dd', {}, h('ul', { class: 'plain' },
          ...borders.map((b) => h('li', {}, link(b.id, shortName(b.id)), ` · ${pct(b.share)} of its outline`))))) : null,
        l.dk.length ? tech('dk-regions-measured', 'Desikan-Killiany regions (measured)', h('dd', {}, h('ul', { class: 'plain' },
          ...l.dk.map((r) => h('li', {}, `${DK_NAMES[r.region]}: ${pct(r.labelInRegion)} of this label (${pct(r.regionInLabel)} of that region)`))))) : null,
        l.parcels.length ? tech('dbs-areas-measured', 'DBS section’s cortical areas (measured)', h('dd', {}, h('ul', { class: 'plain' },
          ...l.parcels.map((p) => h('li', {}, `${DBS_PARCEL.get(p.id)!.name}: ${pct(p.labelInParcel)} of this label lies in it; ${pct(p.parcelInLabel)} of that area lies here`))),
          h('p', { class: 'aside' }, 'Overlap only: the DBS section’s motor areas come from HMAT (Mayka 2006), the cingulate and orbitofrontal ones from Desikan-Killiany; neither is the same thing as a Destrieux gyrus or sulcus.'))) : null,
        ...this.tractEnds(id),
        h('dt', {}, 'Surface area'), h('dd', {}, `Left ${fmtMm(l.areaCm2.L)} cm², right ${fmtMm(l.areaCm2.R)} cm² on this template; mean left ${fmtMm(l.paperAreaCm2.L)}, right ${fmtMm(l.paperAreaCm2.R)} cm² in the 12 manually labelled brains of Destrieux et al. 2010 (Table 1). The two are not directly comparable: this template’s surface is simplified, and on it the gyri come out larger and the sulci smaller than the paper’s means.`),
        ...tech('source', 'Source', h('dd', {}, 'Destrieux et al. 2010 parcellation (FreeSurfer aparc.a2009s) on the Lead-DBS template surface. ', h('a', { href: '#/credits' }, 'Licence and attribution')))));
  }

  /** The white-matter tracts whose streamlines end on this label (pipeline/wm_ends.py, the site audit's B-007): per
   * tract end, the share of its ends at the cortex that fall here, by side, linked to the tract's card. */
  private tractEnds(id: string): HTMLElement[] {
    const by = new Map<string, EndHere[]>();
    for (const e of endsOn(id)) {
      const k = `${e.tract}|${e.end ?? ''}`;
      by.set(k, [...(by.get(k) ?? []), e]);
    }
    if (!by.size) return [];
    const side = (es: EndHere[], sd: 'L' | 'R') => es.find((e) => e.side === sd);
    return tech('tract-ends-here-measured', 'Tracts whose streamlines end here (measured)',
      h('dd', {}, h('ul', { class: 'plain tract-ends-here' }, ...[...by.values()].map((es) => h('li', {},
        h('a', { href: `${SITE_ROOT}tracts/#/atlas?sel=${es[0].tract}` }, es[0].name), es[0].end ? `, ${es[0].end} end` : '', ': ',
        (['L', 'R'] as const).filter((sd) => side(es, sd)).map((sd) => `${sd === 'L' ? 'left' : 'right'} ${pct(side(es, sd)!.share)}`).join(', ')))),
      h('p', { class: 'aside' }, 'Of a tract end’s streamline ends at the cortex, the share on this label: measured by this project’s pipeline on the bundles of the ',
        h('a', { href: `${SITE_ROOT}tracts/` }, 'white-matter section'), ' (HCP-1065 atlas). Where the streamlines of an averaged bundle end, not where a tract connects: a tract’s card says why.')));
  }

  private medialWallCard(): HTMLElement {
    const close = h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => this.update((s) => { s.sel = null; }) }, '×');
    return h('article', { class: 'card sel', style: '--accent: var(--c-cortex)' }, close,
      h('p', { class: 'eyebrow' }, 'Not cortex'),
      h('h2', {}, 'Medial wall'),
      h('p', {}, 'The part of the medial surface the Destrieux parcellation leaves unlabelled. In Destrieux et al. 2010 this “Medial_wall” groups non-cortical structures on the midline, including the hippocampus, thalamus, ventricles and corpus callosum, and is left out of their measurements.'));
  }

  /** A syndrome (again: none): its areas, on its side, from its camera; the view that camera belongs to (for the opercula
   * and the view card), no lobe, function or selection. */
  private pickSyndrome(id: string): void {
    this.update((st) => {
      if (st.syn === id) { st.syn = null; return; }
      const sy = SYNDROME.get(id)!;
      st.syn = id; st.fn = null; st.lobe = null; st.region = null; st.sel = null; st.hidden = []; delete st.opacity;
      const o = synOpens(sy);
      st.view = o.view; st.hemi = o.hemi; st.cam = { preset: sy.camera };
    }, { camera: true });
  }

  /** A card's line on hemispheric dominance, under its heading (in sight, not in a folded part): on which side the
   * syndrome or region is shown, which dominance that rests on and how often it holds, each sentence with its sources
   * (cortex/dominance.ts; sentences that share their sources are followed by them once). Nothing for a syndrome of both
   * or of either side. */
  private dominanceLine(item: { dominance?: DominanceKind }): HTMLElement | null {
    const note = dominanceNote(item);
    if (!note.length) return null;
    const same = (a: string[], b: string[] | undefined) => !!b && a.join() === b.join();
    return h('p', { class: 'aside side-note' }, ...note.map((c, i) => [i ? ' ' : '', c.text,
      same(c.refIds, note[i + 1]?.refIds) ? '' : [' ', refLinksFrom(CTX_REFS, c.refIds)]]).flat(2));
  }

  /** The folded part "Hemispheric dominance" of a card that has the line: the figures behind it, one wording for all
   * cards, each clause with its sources; a figure that a source read reports from a paper that could not be read is
   * said to be reported there. */
  private dominancePart(item: { dominance?: DominanceKind }): HTMLElement[] {
    if (!item.dominance) return [];
    const links = (ids: string[]) => refLinksFrom(CTX_REFS, ids, false);
    return tech('dominance', 'Hemispheric dominance', h('dd', {}, h('p', {}, ...DOMINANCE_PARAGRAPH.map((sentence, i) => [i ? ' ' : '',
      ...sentence.map((c) => [c.text, ' (', c.refIds.length ? links(c.refIds) : '',
        c.reportedIn ? [c.refIds.length ? '; ' : '', c.what ? `${c.what} ` : '', 'as reported in ', links(c.reportedIn)] : c.what ? ['; ', c.what] : '', ')']),
      '.']).flat(4))));
  }

  private synCard(sy: Syndrome): HTMLElement {
    const close = h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => this.update((s) => { s.syn = null; }) }, '×');
    const claims = (cs: Claim[]) => cs.map((c, i) => [i ? ' ' : '', c.text, ' ', refLinksFrom(CTX_REFS, c.refIds)]).flat();
    const pick = (to: string) => h('button', { type: 'button', class: 'linklike', onclick: () => this.update((s) => { s.sel = to; }) }, shortName(to));
    const side = sy.side === 'L' ? 'the left hemisphere' : sy.side === 'R' ? 'the right hemisphere' : sy.camera === 'medial' ? 'either hemisphere (the left is shown)' : 'both hemispheres';
    const fns = (sy.fns ?? []).map((x) => ({ f: FUNCTIONS.find((f) => f.id === x.id)!, why: x.why }));
    return h('article', { class: 'card syn-card' }, close,
      h('p', { class: 'eyebrow' }, `Syndrome · ${SYN_GROUPS.find((g) => g.id === sy.group)!.name}`),
      h('h2', {}, sy.name),
      this.dominanceLine(sy),
      h('dl', {},
        h('dt', {}, 'What it is'), h('dd', {}, h('p', {}, ...claims(sy.signs))),
        h('dt', {}, 'Where'), h('dd', {}, h('p', {}, ...claims(sy.areas))),
        sy.firmness.length ? [h('dt', {}, 'How firm the tie is'), h('dd', {}, h('p', {}, ...claims(sy.firmness)))] : null,
        sy.tracts.length ? [h('dt', {}, 'Tracts named'), h('dd', {}, h('p', {}, ...sy.tracts.map((t, i) => [i ? ', ' : '', h('a', { href: `${SITE_ROOT}tracts/#/atlas?sel=${t.id}` }, t.name)]).flat(), ' (white-matter section).'))] : null,
        ...this.dominancePart(sy),
        ...tech('drawn-here', 'Drawn here', h('dd', {}, h('ul', { class: 'plain syn-labels' },
          ...sy.labels.map((l) => h('li', {}, pick(l.id), ` · ${l.why}`)),
          // the HMAT areas: drawn in their own colours, as in the Function selector (no card of their own)
          ...fns.map(({ f, why }) => h('li', {}, h('span', { class: 'swatch', style: `--c: var(--c-${f.token})` }), h('strong', {}, f.name), ` · ${why}`))),
          h('p', { class: 'aside' }, `On ${side}. `, sy.labels.length ? 'The Destrieux labels nearest to the areas the sources name: an approximation, not the extent of a lesion. ' : '',
            fns.length ? ['The ', fns.map(({ f }) => f.name.replace(/ \(.*\)$/, '').replace(/^./, (c) => c.toLowerCase())).join(' and the '),
              ` ${fns.length > 1 ? 'are' : 'is'} drawn as the Human Motor Area Template maps ${fns.length > 1 ? 'them' : 'it'}, a group-level map from functional imaging `, refLinksFrom(CTX_REFS, ['mayka2006']), '. '] : '',
            'Lesions that cause a syndrome differ in size and place from patient to patient, and one template brain is not anyone’s map.')))));
  }

  /** A surgical region (again: none): its areas and tracts on its side, from its view and camera, on the pial surface;
   * no syndrome, function, lobe or selection. */
  private pickRegion(id: string): void {
    this.update((st) => {
      if (st.region === id) { st.region = null; st.sel = null; return; }
      const rg = REGION.get(id)!;
      st.region = id; st.syn = null; st.fn = null; st.lobe = null; st.sel = null; st.hidden = []; delete st.opacity;
      st.view = rg.view; st.hemi = rg.side; st.cam = { preset: rg.camera }; st.inflate = 0;
    }, { camera: true });
  }

  private regionCard(rg: SurgicalRegion): HTMLElement {
    const close = h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => this.update((s) => { s.region = null; s.sel = null; }) }, '×');
    const pick = (to: string, text: string) => h('button', { type: 'button', class: 'linklike', onclick: () => this.update((s) => { s.sel = to; }) }, text);
    const why = (x: RegionPart) => [` · ${x.why}`, x.refIds?.length ? [' ', refLinksFrom(CTX_REFS, x.refIds)] : ''].flat();
    const side = rg.side === 'L' ? 'the left hemisphere' : rg.side === 'R' ? 'the right hemisphere' : 'both hemispheres';
    return h('article', { class: 'card syn-card region-card' }, close,
      h('p', { class: 'eyebrow' }, 'Surgical region · glioma surgery'),
      h('h2', {}, rg.name),
      this.dominanceLine(rg),
      h('dl', {},
        // (a paragraph a finding: these parts are long)
        ...([['Mapped there', rg.mapped], ['After resection', rg.deficits], ['Transient or lasting', rg.course], ['How firm the evidence is', rg.limits]] as const)
          .map(([dt, cs]) => [h('dt', {}, dt), h('dd', {}, ...cs.map((c) => h('p', {}, c.text, ' ', refLinksFrom(CTX_REFS, c.refIds))))]).flat(),
        ...this.dominancePart(rg),
        ...tech('drawn-here', 'Drawn here', h('dd', {}, h('ul', { class: 'plain syn-labels' },
          ...rg.labels.map((l) => h('li', {}, pick(l.id, shortName(l.id)), ...why(l))),
          ...rg.fns.map((x) => { const f = FUNCTIONS.find((g) => g.id === x.id)!; return h('li', {}, h('span', { class: 'swatch', style: `--c: var(--c-${f.token})` }), h('strong', {}, f.name), ...why(x)); }),
          ...rg.tracts.map((t) => h('li', {}, h('span', { class: t.dashed ? 'sw line alt' : 'sw line', style: `--c: var(--c-${REGION_TRACT.get(t.id)!.colour.token})` }), pick(t.id, t.name), ...why(t)))),
          h('p', { class: 'aside' }, `On ${side}. Its areas are drawn see-through and the rest of the cortex as a ghost, so that the tracts beneath show. `,
            rg.labels.length ? 'The gyri and sulci are the Destrieux labels nearest to what the sources name, whole labels where the sources often mean a part of one. ' : '',
            rg.fns.some((x) => FUNCTIONS.find((f) => f.id === x.id)!.basis === 'hmat') ? ['The motor areas are the Human Motor Area Template’s, a group-level map from functional imaging ', refLinksFrom(CTX_REFS, ['mayka2006']), '. '] : '',
            rg.fns.some((x) => x.id === 'ctx_fn_broca') ? 'Broca’s area is drawn as the Function selector draws it: the opercular and triangular parts of the inferior frontal gyrus. ' : '',
            'The tracts are the ', h('a', { href: `${SITE_ROOT}tracts/` }, 'white-matter section'), '’s: streamlines of the HCP-1065 group atlas, not a patient’s tracts. ',
            rg.tracts.some((t) => t.id === 'wm_or') ? 'The optic radiation’s front loop (Meyer’s loop) is not in the drawn bundle. ' : '',
            'A tumour displaces and infiltrates all of this, and in surgery function is found by mapping, not by anatomy: a teaching view, not a plan.')))));
  }

  /** A surgical region's tract, picked in the view or the card: why the region draws it, and its own card in the
   * white-matter section. */
  private tractCard(id: string): HTMLElement {
    const rg = REGION.get(this.s.region!)!;
    const t = rg.tracts.find((x) => x.id === id)!;
    const meta = REGION_TRACT.get(id)!;
    const close = h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => this.update((s) => { s.sel = null; }) }, '×');
    return h('article', { class: 'card sel tract-card', style: `--accent: var(--c-${meta.colour.token})` }, close,
      h('p', { class: 'eyebrow' }, 'Tract · white-matter section'),
      h('h2', {}, h('span', { class: 'sw line', style: `--c: var(--c-${meta.colour.token})` }), t.name),
      h('p', {}, `In the ${rg.name.toLowerCase()} region: ${t.why}`, t.refIds?.length ? [' ', refLinksFrom(CTX_REFS, t.refIds)] : '', '.'),
      h('p', { class: 'aside' }, 'Streamlines of the HCP-1065 group atlas, as the white-matter section draws them: not a patient’s tract. ',
        h('a', { href: `${SITE_ROOT}tracts/#/atlas?sel=${id}` }, 'Its card in the white-matter section'), ', with its course, connections and sources.'));
  }

  private fnCard(id: FnGroupId): HTMLElement {
    const g = FN_GROUPS.find((x) => x.id === id)!;
    const areas = FUNCTIONS.filter((f) => f.group === id);
    const one = (n: number) => n.toFixed(1);
    return h('article', { class: 'card fn-card' },
      h('p', { class: 'eyebrow' }, 'Function'),
      h('h2', {}, g.name),
      h('ul', { class: 'fn-areas' }, ...areas.map((f) => h('li', {},
        h('span', { class: 'swatch', style: `--c: var(--c-${f.token})` }), h('strong', {}, f.name),
        ` · ${one(f.areaCm2.L)} cm² left, ${one(f.areaCm2.R)} cm² right on this surface`,
        f.labels.length ? h('span', { class: 'aside' }, ` (${f.labels.map(shortName).join(', ')})`) : ''))),
      h('p', {}, g.text, ' ', refLinksFrom(CTX_REFS, g.refIds)),
      h('p', { class: 'aside' }, areas.some((f) => f.basis !== 'hmat')
        ? 'Approximations of functional territories, not measured borders: drawn from anatomical labels (gyri and sulci), whose borders are not those of the cytoarchitectonic or functional areas. One template brain, not an individual’s map: in a patient these areas are located by imaging or mapping, not by anatomy alone.'
        : 'A group-level template from a meta-analysis of functional imaging, drawn on one template brain: not an individual’s functional map. In a patient these areas are located by imaging or mapping, not by anatomy alone.'));
  }

  private lobeCard(id: LobeId): HTMLElement {
    const lb = LOBE.get(id)!;
    return h('article', { class: 'card', style: `--accent: var(--c-${lb.token})` },
      h('p', { class: 'eyebrow' }, 'Lobe'),
      h('h2', {}, h('span', { class: 'swatch', style: `--c: var(--c-${lb.token})` }), lb.name),
      h('dl', {}, ...this.defBlock(lb.definition, 'this lobe'),
        h('dt', {}, 'Labels'), h('dd', {}, `${lb.labels.length} Destrieux labels have at least 25% of their surface in this lobe (by Desikan-Killiany region, lobes as in Klein & Tourville 2012), or are named after it; a label on a lobe boundary belongs to both lobes.`)));
  }

  // ---------------------------------------------------------------- legend, labels, readout
  /** (drawn again on every change: the keyboard keeps its place in it) */
  private renderLegend(): void {
    keepFocus(this.legend, () => this.drawLegend());
  }

  /** the legend's rows that stand for several structures, as drawn last (the text version of the view is grouped by them) */
  private lgGroups: LegendGroup[] = [];
  legendGroups(): LegendGroup[] { return this.lgGroups; }

  private drawLegend(): void {
    clear(this.legend);
    this.lgGroups = [];
    const s = this.s;
    const hidden = new Set(s.hidden);
    const row = (style: string, text: string, ids: string[], kind: 'patch' | 'line' | 'line alt' = 'patch') => {
      const off = ids.length > 0 && ids.every((x) => hidden.has(x));
      return h('li', { class: off ? 'off' : '' },
        ids.length ? h('button', {
          type: 'button', class: 'eye', 'aria-pressed': String(!off), title: off ? 'Show' : 'Hide', 'aria-label': `${off ? 'Show' : 'Hide'} ${text}`,
          onclick: () => this.update((st) => { st.hidden = off ? st.hidden.filter((x) => !ids.includes(x)) : [...new Set([...st.hidden, ...ids])]; }),
        }, eyeIcon(!off)) : h('span', { class: 'eye-space' }),
        h('span', { class: `sw ${kind}`, style }), h('span', { class: 'lg-text' }, text));
    };
    const rg = s.region ? REGION.get(s.region) : undefined;
    if (rg) {
      // a surgical region: its areas (see-through), its tracts, and the ghosted rest
      for (const l of rg.labels) this.legend.append(row(`--c: var(--c-${REGION_TOKEN})`, shortName(l.id), [l.id]));
      for (const x of rg.fns) { const f = FUNCTIONS.find((g) => g.id === x.id)!; this.legend.append(row(`--c: var(--c-${f.token})`, f.name, [f.id])); }
      for (const t of rg.tracts) this.legend.append(row(`--c: var(--c-${REGION_TRACT.get(t.id)!.colour.token})`, t.name, [t.id], t.dashed ? 'line alt' : 'line'));
      this.legend.append(h('li', { class: 'lg-note' }, `${rg.name}: its areas see-through, the rest of the cortex a ghost, the tracts drawn through them`));
      if (s.hidden.length) this.legend.append(h('li', { class: 'lg-actions' }, h('button', { type: 'button', class: 'linklike', onclick: () => this.update((st) => { st.hidden = []; }) }, `Show all (${s.hidden.length} hidden)`)));
      return;
    }
    if (s.fn) {
      for (const f of FUNCTIONS.filter((x) => x.group === s.fn)) this.legend.append(row(`--c: var(--c-${f.token})`, f.name, [f.id]));
    } else if (s.colour === 'lobe') {
      // a label is coloured by the lobe holding most of it
      const coloured = new Set(viewLabels(s));
      for (const lb of LOBES) {
        const ids = [...LABEL.values()].filter((l) => l.lobe === lb.id).map((l) => l.id);
        this.legend.append(row(`--c: var(--c-${lb.token})`, lb.name, ids));
        // (for the text version: the lobe's labels the view draws in the lobe's colour; the others are grey)
        this.lgGroups.push({ title: lb.name, ids: ids.filter((id) => coloured.has(id)) });
      }
    } else if (s.colour === 'atlas') {
      this.legend.append(row('--c: conic-gradient(#dc143c, #ffd700, #3cb371, #4169e1, #9932cc, #dc143c)', 'Destrieux atlas colours (FreeSurfer colour table)', []));
    } else {
      this.legend.append(row('--c: var(--c-cortex)', 'Plain: only the selected label is coloured', []));
    }
    if (s.syn) {
      const sy = SYNDROME.get(s.syn)!;
      // (its HMAT areas in their own colours, as in the Function selector)
      for (const x of sy.fns ?? []) {
        const f = FUNCTIONS.find((g) => g.id === x.id)!;
        this.legend.append(row(`--c: var(--c-${f.token})`, f.name, [f.id]));
      }
      this.legend.append(h('li', { class: 'lg-note' }, `${sy.name}: its areas in colour, the rest grey`));
    }
    this.legend.append(row('--c: var(--c-cortex)', 'Medial wall (unlabelled)', [MEDIAL_WALL]));
    this.legend.append(h('li', { class: 'lg-note' }, 'Shading: light = gyral crown, dark = sulcal depth'));
    if (s.hidden.length) this.legend.append(h('li', { class: 'lg-actions' }, h('button', { type: 'button', class: 'linklike', onclick: () => this.update((st) => { st.hidden = []; }) }, `Show all (${s.hidden.length} hidden)`)));
  }

  private placeLabels(): void {
    drawGizmo(this.gizmo, this.viewer.axesScreen());
    const mode = this.s?.labels ?? 'hover';
    // "All": names written on the surface at each facing label's anchor, larger labels first, skipping overlaps
    clear(this.surfLabels);
    if (mode === 'all') {
      const W = this.stage.clientWidth;
      const pts = this.viewer.surfaceScreen().filter((p) => p.look === 'primary' && p.id !== this.s.sel)
        .sort((a, b) => (LABEL.get(b.id)?.areaCm2[b.side] ?? 0) - (LABEL.get(a.id)?.areaCm2[a.side] ?? 0));
      const boxes: { x0: number; x1: number; y0: number; y1: number }[] = [];
      for (const p of pts) {
        const text = shortName(p.id);
        const w = Math.min(170, text.length * 6.8 + 10), hh = 16;
        const b = { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - hh / 2, y1: p.y + hh / 2 };
        if (b.x0 < 0 || b.x1 > W || b.y0 < 44) continue;
        if (boxes.some((q) => b.x0 < q.x1 && b.x1 > q.x0 && b.y0 < q.y1 && b.y1 > q.y0)) continue;
        boxes.push(b);
        const el = h('span', { class: 'onsurf' }, text);
        el.style.transform = `translate(${Math.round(b.x0)}px, ${Math.round(b.y0)}px)`;
        el.style.width = `${Math.round(w)}px`;
        this.surfLabels.append(el);
      }
    }
    const items: LabelItem[] = [];
    if (mode !== 'off') for (const id of [this.legendHover, this.s?.sel]) {
      if (!id || items.some((x) => x.id === id)) continue;
      const a = this.viewer.anchorFor(id);
      if (a) items.push({ id, text: shortName(id), ax: a.x, ay: a.y, cls: 'slabel primary' });
    }
    layoutLabels(items, this.stage.clientWidth, this.stage.clientHeight, this.labels, this.leaders, [this.legendHover, this.s?.sel]);
  }

  private showTip(info: PickInfo | null, x: number, y: number): void {
    if (!info || !info.id) { this.tip.hidden = true; return; }
    const r = this.stage.getBoundingClientRect();
    this.tip.hidden = false;
    this.tip.textContent = shortName(info.id) + (info.side ? (info.side === 'L' ? ' (left)' : ' (right)') : '');
    this.tip.style.transform = `translate(${Math.round(x - r.left + 14)}px, ${Math.round(y - r.top + 14)}px)`;
  }

  private showReadout(ras: THREE.Vector3 | null): void {
    if (!ras) return;
    clear(this.readout);
    if (this.s.inflate > 0) { this.readout.textContent = 'Inflated surface: positions are not MNI coordinates'; return; }
    this.readout.append(h('span', { class: 'k' }, 'MNI'), ` x ${fmtMm(ras.x)}  y ${fmtMm(ras.y)}  z ${fmtMm(ras.z)} mm`);
  }

  private async copyLink(btn: HTMLElement): Promise<void> {
    try { await navigator.clipboard.writeText(location.href); btn.textContent = 'Link copied'; announce('Link to this view copied'); }
    catch { window.prompt('Copy this link', location.href); }
    setTimeout(() => { btn.textContent = 'Copy link'; }, 1600);
  }

  // ---------------------------------------------------------------- display
  /** MRI template slices (the roadmap: slices under every MNI section), drawn over the pial surface only. */
  private renderSlices(): void {
    const pane = this.tabs.slices;
    if (!pane.childElementCount) {
      buildSlicesPane<CortexState>(pane, this.update, {
        cut: 'Removes the cortex on that side of the midline (x = 0), as the Display tab’s cut-away does. The slices stay whole.',
        seq: 'ICBM 2009b nonlinear asymmetric templates, the template whose pial surface this section shows. Each sequence loads the first time it is chosen.',
        footer: 'Slices show the ICBM 2009b nonlinear asymmetric templates: 0.5 mm inside a subcortical box, 1.5 mm elsewhere.',
      });
      pane.prepend(h('p', { class: 'aside inflated-note', hidden: true }, 'The slices are not drawn over the inflated surface: its points have left the template’s positions, so no slice lines up with it. Switch to the pial surface to see them.'));
    }
    syncSlicesPane(pane, this.s);
    (pane.querySelector('.inflated-note') as HTMLElement).hidden = !(this.s.inflate > 0.001);
  }

  private renderDisplay(): void {
    const pane = this.tabs.display;
    const s = this.s;
    if (!pane.childElementCount) {
      const modes: [ColourMode, string, string][] = [
        ['lobe', 'By lobe', 'each label in the colour of the lobe holding most of it (cingulate and circular insular labels: the lobe their name gives)'],
        ['atlas', 'Atlas colours', 'each label in its own colour (FreeSurfer’s Destrieux colour table)'],
        ['plain', 'Plain', 'grey surface; only the selected label is coloured'],
      ];
      pane.append(h('h3', {}, 'Colour'),
        h('fieldset', { class: 'seg-field' }, h('legend', { class: 'vh' }, 'Colour'),
          ...modes.map(([v, label, note]) => h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'ctxcol', value: v, onchange: () => this.update((st) => { st.colour = v; }) }), h('span', {}, h('strong', {}, label), ` · ${note}`)))),
        h('h3', {}, 'Surface'),
        h('label', { class: 'range wide' }, h('span', {}, 'Opacity'),
          h('input', { type: 'range', min: 0.1, max: 1, step: 0.05, 'data-k': 'op', oninput: (e: Event) => this.update((st) => { st.layers.cortex.opacity = parseFloat((e.target as HTMLInputElement).value); }) })),
        h('fieldset', { class: 'seg-field' }, h('legend', {}, 'Cut away a hemisphere'),
          ...([['none', 'Nothing'], ['L', 'Left'], ['R', 'Right']] as const).map(([v, label]) =>
            h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'ctxcut', value: v, onchange: () => this.update((st) => { st.cutSide = v; }) }), label))),
        h('p', { class: 'aside' }, `The inflated surface is computed for this site by smoothing the pial surface (${this.methodNote()}); it is not FreeSurfer’s inflated surface, and positions on it are not MNI coordinates.`));
    }
    pane.querySelectorAll<HTMLInputElement>('input[name=ctxcol]').forEach((r) => { r.checked = r.value === s.colour; });
    pane.querySelectorAll<HTMLInputElement>('input[name=ctxcut]').forEach((r) => { r.checked = r.value === s.cutSide; });
    (pane.querySelector('[data-k=op]') as HTMLInputElement).value = String(s.layers.cortex.opacity);
  }

  private methodNote(): string {
    return `${METHOD.inflateIterations} steps, each moving every vertex halfway toward the average of its neighbours, keeping the overall size`;
  }

  // ---------------------------------------------------------------- keyboard
  /** The camera back to where this view opens (the toolbar's Reset view, key 0), on the side the view opens with (the
   * medial camera shows one hemisphere, so it changes the side). */
  private resetView(): void {
    this.update((s) => { s.cam = { preset: null }; s.hemi = VIEW.get(s.view)!.hemi; }, { camera: true });
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === '0') { this.resetView(); return true; }
    const k = e.key;
    const preset = PRESETS.find((p) => p[2] === k);
    if (preset) { this.update((s) => { s.cam = { preset: preset[0] }; if (preset[0] === 'medial' && s.hemi === 'both') s.hemi = 'L'; }, { camera: true }); return true; }
    if (k === 'h' || k === 'H') { this.update((s) => { s.hemi = s.hemi === 'both' ? 'L' : s.hemi === 'L' ? 'R' : 'both'; }); return true; }
    if (k === 'i' || k === 'I') { this.setInflate(this.s.inflate ? 0 : 1); return true; }
    if ((k === 'm' || k === 'M') && !this.s.inflate) { this.measure.toggle(); return true; }
    if (k === 'n' || k === 'N') { this.update((s) => { s.labels = s.labels === 'hover' ? 'all' : s.labels === 'all' ? 'off' : 'hover'; }); return true; }
    if (k === 'Escape') {
      if (this.measure.on) { this.measure.toggle(); return true; }
      if (this.s.sel) { this.update((s) => { s.sel = null; }); return true; }
    }
    return false;
  }

  onShow(): void { this.viewer.invalidate(); }
}
