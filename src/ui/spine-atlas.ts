import * as THREE from 'three';
import type { CameraPreset } from '../data/schema';
import type { Hemi } from '../state';
import { discBelow, LEVEL_ORDER, SP, SP_MANIFEST, SP_REFS, vertebraOf } from '../spine';
import {
  ACDF_STATEMENTS, APPROACH_STATEMENTS, APPROACHES, CCJ, CCJ_MEASURES, discRegion, exitingRoot, exposureRegion, GEOM_BY_LEVEL, HERNIA_STATEMENTS, herniaZones,
  NECK_LANDMARKS, PLACED, RADICULOPATHY, ROOT_FUNCTION, STATEMENTS, TECHNIQUES, VERTEBRAL_ARTERY, zoneRoot, type ApproachId, type CcjMeasure, type CcjMeasureId, type HerniaZone,
  type LevelGeom, type Statement,
} from '../spine/content';
import { bodyChart } from './body-chart';
import { ScrewPanel } from './spine-screw';
import { DRILL_TEXT, DrillPanel } from './spine-drill';
import { drillPairFor } from '../spine/drill';
import published from '../data/generated/spine-published.json';
import { SCREW_LEVELS } from '../spine/screw';
import { refLinksFrom } from './reflinks';
import { REGION, REGIONS } from '../spine/regions';
import { spineScene, type SpinePlan } from '../spine/scene';
import type { SpineState } from '../spine/state';
import { Viewer, type PickInfo } from '../viewer/Viewer';
import { announce, h, pointAt } from './h';
import { legendBox } from './legendbox';
import type { LegendGroup } from './textview';
import { citationPanel } from './citations';
import { figureControl } from './figure';
import { tech } from './fold';
import { structureBar } from './structurebar';
import { bindSheetDrag, drawGizmo, layoutLabels, type LabelItem, stageStatus, revealCard, viewButtons, scrollHint, watchOverlays, keepFocus, rovingToolbar, viewFailed } from './stage';
import { MeasureTool } from './measure';
import { chips, clear, eyeIcon, fmtMm } from './widgets';

type Update = (fn: (s: SpineState) => void, opts?: { camera?: boolean }) => void;
type SpineLayer = 'nuclei' | 'discs' | 'tracts' | 'vessels' | 'viscera';

const PRESETS: [CameraPreset, string, string, string][] = [
  ['lateral', 'Lateral', '1', 'Lat'], ['posteriorOblique', 'Post-oblique', '2', 'Obl'], ['coronal', 'Anterior', '3', 'Ant'],
  ['axial', 'From above', '4', 'Above'], ['inferior', 'From below', '5', 'Below'],
];
const LAYERS: [SpineLayer, string][] = [['nuclei', 'Bone'], ['discs', 'Discs'], ['tracts', 'Neural'], ['vessels', 'Vessels'], ['viscera', 'Viscera and muscles']];
/** list sections of the panel and legend, by category */
const GROUPS: [string, string, string[]][] = [
  ['bone', 'Bone', ['vertebra', 'bone']], ['disc', 'Discs', ['disc', 'calcification']], ['neural', 'Neural', ['neural']],
  ['root', 'Nerve roots (schematic)', ['root']], ['vessel', 'Vessels', ['vessel']],
  ['soft', 'Viscera and muscles', ['viscera', 'muscle']],
];
const nameOf = (id: string) => SP.get(id)?.name ?? id;
const tokenOf = (id: string) => SP.get(id)?.colour.token ?? 'ctx';

/** The 3D page of the spine section: regions, levels, structure cards, layers. */
/** Whether a structure is not drawn: hidden on its own, or on a layer that is off (the neck's vessels and viscera
 * start off). */
function offTest(s: SpineState): (id: string) => boolean {
  const hidden = new Set(s.hidden);
  return (id) => {
    const layer = SP.get(id)?.layer as keyof SpineState['layers'] | undefined;
    return hidden.has(id) || (!!layer && s.layers[layer]?.on === false);
  };
}
/** Show or hide structures from their eye buttons: showing also turns their layers on. */
function showIds(st: SpineState, ids: string[], on: boolean): void {
  if (!on) { st.hidden = [...new Set([...st.hidden, ...ids])]; return; }
  st.hidden = st.hidden.filter((x) => !ids.includes(x));
  for (const id of ids) {
    const layer = SP.get(id)?.layer as keyof SpineState['layers'] | undefined;
    if (layer && st.layers[layer] && !st.layers[layer]!.on) st.layers[layer]!.on = true;
  }
}

/** A camera in front of the disc and 20 deg (a drawing choice) towards the approach side, a little from above. */
function acdfCamera(g: LevelGeom, side: 'L' | 'R'): SpineState['cam'] {
  const t = g.discCentre;
  const a = (20 * Math.PI) / 180, sx = side === 'L' ? -1 : 1, d = 260;
  return { preset: null, pos: [t[0] + sx * d * Math.sin(a), t[1] + d * Math.cos(a), t[2] + 30], tgt: [...t] };
}

/** A camera behind the disc and `deg` towards the approach side, a little from above. */
function approachCamera(g: LevelGeom, deg: number, side: 'L' | 'R'): SpineState['cam'] {
  const t = g.discCentre;
  const a = (deg * Math.PI) / 180, sx = side === 'L' ? -1 : 1, d = 230;
  return { preset: null, pos: [t[0] + sx * d * Math.sin(a), t[1] - d * Math.cos(a), t[2] + 30], tgt: [...t] };
}

/** A measurement's value on the junction's CT, as the card gives it. */
/** one side of the C2 root as drawn, as far as the cervical view and the junction's share it (the junction has no
 * schematic artery, so no distance to one) */
interface C2Side { ganglionScale: number; ganglionSizeMm: [number, number]; innerEndToSacMm: number; outerEndToArteryMm?: number; ganglionBehindJointMm: number; dorsalRamusMm: number }

/** The C2 root's "Measured on this CT" sentence, for the cervical view and for the junction's (where no artery is
 * drawn: the ganglion's distance from one is left out and the sentence says so). */
function c2Measured(u: { L: C2Side; R: C2Side }): string {
  const lr = (l: number, r: number) => `${fmtMm(l)} and ${fmtMm(r)} mm`;
  const pct = (x: number) => `${Math.round(100 * x)}%`;
  const al = u.L.outerEndToArteryMm, ar = u.R.outerEndToArteryMm;
  return 'As drawn, left and right: the ganglion is '
    + (u.L.ganglionScale >= 1 && u.R.ganglionScale >= 1 ? `${u.L.ganglionSizeMm[0]} × ${u.L.ganglionSizeMm[1]} mm on both sides (its measured size)`
      : `${u.L.ganglionSizeMm[0]} × ${u.L.ganglionSizeMm[1]} mm and ${u.R.ganglionSizeMm[0]} × ${u.R.ganglionSizeMm[1]} mm (${pct(u.L.ganglionScale)} and ${pct(u.R.ganglionScale)} of its measured size, to fit the space as drawn)`)
    + `. Its inner end lies ${lr(u.L.innerEndToSacMm, u.R.innerEndToSacMm)} from the nearest point of the dural sac’s segmentation (Li C 2025: 3.65 mm, `
    + '1.9–5.8)'
    + (al !== undefined && ar !== undefined ? ` and its outer end ${lr(al, ar)} from the schematic artery (Li C 2025: 8.41 mm, 6.1–12.2)` : '')
    + `; its centre lies ${lr(u.L.ganglionBehindJointMm, u.R.ganglionBehindJointMm)} behind the joint’s posterior margin. From the ganglion’s outer end, the dorsal ramus is drawn `
    + `${lr(u.L.dorsalRamusMm, u.R.dorsalRamusMm)} long.`
    + (al !== undefined && ar !== undefined ? '' : ' No vertebral artery is drawn in this view, so the ganglion’s distance from one is not measured here.');
}

function ccjValue(x: CcjMeasure): string {
  const v = CCJ.measurements[x.id];
  if (x.unit === '°') return `${Math.round(v)}°`;
  const one = (n: number) => n.toFixed(1);
  if (x.id !== 'mcrae') return `${one(v)} mm`;
  const b = CCJ.measurements.densBelowMcRae;
  return `${one(v)} mm; the dens’s tip ${one(Math.abs(b))} mm ${b >= 0 ? 'below' : 'above'} it`;
}

/** The segments and points of a junction measurement (its landmarks, in the junction's midsagittal plane). */
function ccjLines(id: CcjMeasureId): { segs: [number[], number[]][]; pts: number[][] } {
  const L = CCJ.landmarks;
  const segs = {
    adi: [L.adi], padi: [L.padi], mcrae: [[L.basion, L.opisthion]], bdi: [[L.basion, L.densTip]],
    bai: [L.axialLine, [L.basion, L.axialLine[1]]], cca: [L.clivusLine, L.axialLine],
  }[id] as [number[], number[]][];
  return { segs, pts: [...(id === 'mcrae' ? [L.densTip] : []), ...segs.flat()] };
}

/** The midsagittal CT with a measurement's lines over it (an SVG on the image, in its pixels). */
function ccjFigure(id: CcjMeasureId | null): HTMLElement {
  const im = CCJ.image;
  const px = (p: number[]) => [(im.left - p[1]) * im.pxPerMm, (im.top - p[2]) * im.pxPerMm];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${im.width} ${im.height}`);
  svg.setAttribute('aria-hidden', 'true');
  if (id) {
    const { segs, pts } = ccjLines(id);
    for (const [a, b] of segs) {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      const [x1, y1] = px(a), [x2, y2] = px(b);
      Object.entries({ x1, y1, x2, y2 }).forEach(([k, v]) => l.setAttribute(k, v.toFixed(1)));
      svg.append(l);
    }
    for (const p of pts) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      const [cx, cy] = px(p);
      Object.entries({ cx, cy, r: 3 }).forEach(([k, v]) => c.setAttribute(k, v.toFixed(1)));
      svg.append(c);
    }
  }
  return h('figure', { class: 'ccj-fig' },
    h('div', { class: 'ccj-img' }, h('img', { src: `../${im.file}`, width: im.width, height: im.height, alt: 'Midsagittal CT of the craniocervical junction (anterior on the left)' }), svg),
    h('figcaption', { class: 'aside' }, `Midsagittal CT of this scan (${im.slab} mm slab, bone window), anterior on the left.`));
}

/** How much a value moves with the midsagittal plane moved up to 1 mm to either side. */
function ccjRange(x: CcjMeasure): string {
  const [lo, hi] = CCJ.range[x.id];
  const f = (v: number) => (x.unit === '°' ? `${Math.round(v)}°` : `${v.toFixed(1)} mm`);
  return lo === hi ? ' (the same with the plane moved up to 1 mm to either side)' : ` (${f(lo)} to ${f(hi)} with the plane moved up to 1 mm to either side)`;
}

/** The lines of a junction measurement drawn over the bone. */
function ccjObjects(id: CcjMeasureId): THREE.Object3D[] {
  const { segs, pts } = ccjLines(id);
  const mat = () => new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, opacity: 0.95 });
  const out: THREE.Object3D[] = [];
  const v = (p: number[]) => new THREE.Vector3(p[0], p[1], p[2]);
  for (const [a, b] of segs) {
    const A = v(a), Bv = v(b);
    const len = A.distanceTo(Bv);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, len, 12), mat());
    cyl.position.copy(A.clone().add(Bv).multiplyScalar(0.5));
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize());
    out.push(cyl);
  }
  for (const p of pts) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), mat());
    m.position.copy(v(p));
    out.push(m);
  }
  for (const o of out) { o.renderOrder = 7; o.userData.token = 'spCaution'; }
  return out;
}

export class SpineAtlasPage {
  readonly el: HTMLElement;
  viewer!: Viewer<SpineState, SpinePlan>;
  private s!: SpineState;
  private stage: HTMLElement;
  private panel: HTMLElement;
  private tabs: Record<string, HTMLElement> = {};
  private tabBtns: Record<string, HTMLButtonElement> = {};
  private tip = h('div', { class: 'tip', role: 'tooltip', hidden: true });
  private readout = h('div', { class: 'readout', 'aria-live': 'off' });
  private legend = h('ul', { class: 'legend3d' });
  private labels = h('div', { class: 'labels', 'aria-hidden': 'true' });
  private leaders = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private gizmo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private status = stageStatus(() => { void this.viewer.retryFailed(); });
  private sheetState: 'peek' | 'full' = 'peek';
  /** the toolbar's Measure tool (ui/measure.ts): its finished measurement is part of the view's state */
  private measure = new MeasureTool(() => this.viewer, { prompt: 'Click or tap two points on any structure.', distance: (mm) => `Distance ${mm} mm (in this CT)` },
    (m) => this.update((s) => { if (m) s.measured = m; else delete s.measured; }));
  private lastKey = '';
  private legendHover: string | null = null;
  private screw!: ScrewPanel;
  private drill!: DrillPanel;
  /** the drilling box: open or closed (null until the first level that has one) */
  private drillOpen: boolean | null = null;

  constructor(private update: Update) {
    this.stage = h('section', { class: 'stage', 'aria-label': '3D viewer' });
    this.panel = h('aside', { class: 'panel', id: 'panel', tabindex: -1, 'aria-label': 'Anatomy and tools', 'data-sheet': 'peek' });
    this.el = h('div', { class: 'atlas' }, this.stage, this.panel);
    this.buildStage();
    this.buildPanel();
    this.screw = new ScrewPanel(this.update, (objs) => this.viewer.setOverlay(objs), nameOf);
    this.drill = new DrillPanel(this.update, this.viewer);
  }

  // ---------------------------------------------------------------- stage
  private buildStage(): void {
    const host = h('div', { class: 'viewer-host' });
    const toolbar = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'View' });
    const presetGroup = h('div', { class: 'tgroup', role: 'group', 'aria-label': 'Camera presets' });
    for (const [p, label, key, short] of PRESETS) {
      presetGroup.append(h('button', {
        type: 'button', class: 'tbtn', 'data-preset': p, title: `${label} (${key})`, 'aria-label': label,
        onclick: () => this.update((s) => { s.cam = { preset: p }; }, { camera: true }),
      }, h('span', { class: 'long' }, label), h('span', { class: 'short', 'aria-hidden': 'true' }, short)));
    }
    const hemiGroup = h('div', { class: 'tgroup seg', role: 'group', 'aria-label': 'Side' });
    for (const [v, label, short] of [['L', 'Left', 'L'], ['both', 'Both', 'L+R'], ['R', 'Right', 'R']] as [Hemi, string, string][]) {
      hemiGroup.append(h('button', {
        type: 'button', class: 'tbtn', 'data-hemi': v, 'aria-pressed': 'false', title: `${label} side (H cycles)`, 'aria-label': `${label} side`,
        onclick: () => this.update((s) => { s.hemi = v; }),
      }, h('span', { class: 'long' }, label), h('span', { class: 'short', 'aria-hidden': 'true' }, short)));
    }
    const share = h('button', { type: 'button', class: 'tbtn', title: 'Copy a link to this exact view', onclick: () => { void this.copyLink(share); } }, 'Copy link');
    const labelGroup = h('div', { class: 'tgroup seg', role: 'group', 'aria-label': 'Name labels' },
      h('span', { class: 'tlabel' }, 'Labels'),
      ...([['all', 'All', 'Name the vertebrae of the region'], ['hover', 'Hover', 'Name only what you point at or select'], ['off', 'Off', 'No name labels']] as const)
        .map(([v, label, title]) => h('button', { type: 'button', class: 'tbtn', 'data-labels': v, 'aria-pressed': 'false', title: `${title} (N cycles)`, onclick: () => this.update((s) => { s.labels = v; }) }, label)));
    toolbar.append(presetGroup, hemiGroup, labelGroup, h('div', { class: 'tgroup' }, this.measure.btn, share,
      figureControl(() => ({ viewer: this.viewer, stage: this.stage, labels: this.labels, leaders: this.leaders, gizmo: this.gizmo, legend: this.legend }))), viewButtons(() => this.resetView()));
    this.gizmo.setAttribute('viewBox', '-40 -40 80 80');
    this.gizmo.setAttribute('class', 'gizmo');
    this.gizmo.setAttribute('aria-hidden', 'true');
    const bottom = h('div', { class: 'stage-bottom' },
      legendBox(this.legend, this.stage, () => this.viewer),
      h('div', { class: 'readout-box' }, this.measure.out, this.readout));
    this.leaders.setAttribute('class', 'leaders');
    this.leaders.setAttribute('aria-hidden', 'true');
    this.stage.append(host, toolbar, this.leaders, this.labels, this.gizmo, bottom, this.tip, this.status.el);
    scrollHint(toolbar);
    rovingToolbar(toolbar);
    this.readout.textContent = `${pointAt()} a structure for its position`;

    this.viewer = new Viewer<SpineState, SpinePlan>(host, {
      hover: (info, x, y) => this.showTip(info, x, y),
      pick: (info) => { if (info.id && info.kind === 'structure' && !this.pickLevel(info.id)) this.update((s) => { s.sel = s.sel === info.id ? null : info.id; }); },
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
    }, spineScene);
    const origRender = this.viewer.renderer.render.bind(this.viewer.renderer);
    this.viewer.renderer.render = (sc, cam) => { origRender(sc, cam); this.placeLabels(); };
    watchOverlays(this.stage, () => this.viewer.invalidate());
  }

  // ---------------------------------------------------------------- panel
  private buildPanel(): void {
    const handle = h('button', {
      type: 'button', class: 'sheet-handle', 'aria-label': 'Expand or collapse panel', 'aria-expanded': 'false',
      onclick: () => this.setSheet(this.sheetState === 'peek' ? 'full' : 'peek'),
    }, h('span', { class: 'grip' }));
    bindSheetDrag(handle, (st) => this.setSheet(st));
    const tablist = h('div', { class: 'ptabs', role: 'tablist', 'aria-label': 'Panel' });
    const names: [string, string][] = [['overview', 'Anatomy'], ['layers', 'Layers and cut']];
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
  render(s: SpineState, opts: { camera: boolean }): void {
    const prev = this.s;
    this.s = s;
    this.measure.sync(s.measured);
    this.viewer.apply(s, { animateCamera: opts.camera }).then(() => this.renderLegend()).catch((e: unknown) => viewFailed(this.status, e));
    this.stage.querySelectorAll<HTMLButtonElement>('[data-hemi]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hemi === s.hemi)));
    this.stage.querySelectorAll<HTMLButtonElement>('.toolbar [data-labels]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.labels === s.labels)));
    this.stage.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) => b.toggleAttribute('data-active', b.dataset.preset === s.cam.preset));
    const key = `${s.region}|${s.level}|${s.sel}|${s.drill}|${s.hidden.join(',')}|${JSON.stringify(s.lesion)}|${s.cut}|${s.screw?.tech}|${s.screw?.side}|${JSON.stringify(s.approach)}|${s.measure}|${Object.values(s.layers).map((l) => (l?.on ? 1 : 0)).join('')}`;
    if (key !== this.lastKey || !prev) { this.lastKey = key; this.renderOverview(); }
    this.screw.render(s);
    this.drill.render(s);
    this.drawCcj(s);
    this.renderLayers();
    if (prev && prev.sel !== s.sel && s.sel) this.selectTab('overview', false);
    // the card of what was just selected (or of a link's selection) is brought to the top of the panel
    if (s.sel && prev?.sel !== s.sel) revealCard(this.panel);
  }

  private ccjDrawn = '';
  /** the virtual screw's box: open or closed (null until the first level with a screw) */
  private screwOpen: boolean | null = null;
  /** The junction's selected measurement over the bone (after the screw panel, which shares the overlay). */
  private drawCcj(s: SpineState): void {
    const key = s.region === 'ccj' && s.measure ? s.measure : '';
    if (key === this.ccjDrawn) return;
    this.ccjDrawn = key;
    this.viewer.setOverlay(key ? ccjObjects(key as CcjMeasureId) : []);
  }

  private ccjCard(): HTMLElement {
    const s = this.s;
    const sel = CCJ_MEASURES.find((x) => x.id === s.measure);
    return h('article', { class: 'card ccj' },
      h('p', { class: 'eyebrow' }, 'Craniocervical junction'),
      h('h2', {}, 'Measurements in the midsagittal plane'),
      h('p', { class: 'aside' }, `Measured on this CT between landmarks within ${CCJ.slab} mm of its midsagittal plane: the basion and the opisthion, the tip and borders of the dens, the arches of C1, the back of the C2 body and the clivus (${Math.round(CCJ.clivusMm)} mm of it in the scan). Its slices are 1.25 mm thick, so heights are known to about a millimetre.`),
      chips<CcjMeasureId | 'none'>([['none', 'None'], ...CCJ_MEASURES.map((x): [CcjMeasureId, string] => [x.id, x.short])],
        s.measure ?? 'none', (v) => this.update((st) => { st.measure = v === 'none' ? null : v; }), { label: 'Measurement', cls: 'ccj-measures' }),
      ccjFigure(s.measure),
      sel ? h('div', { class: 'ccj-sel' },
        h('h3', {}, sel.name),
        h('p', { class: 'ccj-value' }, h('strong', {}, 'On this CT: '), ccjValue(sel), ccjRange(sel)),
        this.stmt(sel.definition), this.stmt(sel.normal)) : '',
      h('dl', { class: 'facts' }, ...CCJ_MEASURES.flatMap((x) => [h('dt', {}, x.name), h('dd', {}, ccjValue(x))])),
      h('p', { class: 'aside' }, 'For the screws and the vertebral artery at C1 and C2, see the cervical region; for the skull base itself, ',
        h('a', { href: '../skullbase/' }, 'the skull base section'), '.'));
  }

  private renderOverview(): void {
    const s = this.s;
    const pane = this.tabs.overview;
    const keep = [pane.scrollTop, this.panel.scrollTop];
    requestAnimationFrame(() => { pane.scrollTop = keep[0]; this.panel.scrollTop = keep[1]; });
    clear(pane);
    const r = REGION.get(s.region)!;
    pane.append(h('p', { class: 'chips-label' }, 'Region'),
      h('div', { class: 'chips grp-chips', role: 'group', 'aria-label': 'Region' }, ...REGIONS.map((x) => h('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(x.id === r.id), 'data-v': x.id, disabled: !x.ready,
        title: x.ready ? undefined : 'Not built yet', onclick: () => this.update((st) => {
          st.region = x.id; st.level = null; st.lesion = null; st.screw = null; st.approach = null; st.sel = null; st.measure = null; st.drill = null; st.distract = 0; st.hernia = null; st.cam = { preset: null };
          st.hemi = 'both';
          st.cutSide = 'none';
        }, { camera: true }),
      }, x.name, x.ready ? '' : ' (later)'))));
    if (r.levels.length) pane.append(h('p', { class: 'chips-label' }, 'Level'),
      chips<string>([['all', 'All'], ...r.levels.map((l): [string, string] => [l, l])], s.level ?? 'all',
        (v) => this.update((st) => { st.level = v === 'all' ? null : v; st.lesion = null; st.screw = null; st.approach = null; st.sel = null; st.drill = null; st.distract = 0; st.hernia = null; st.cam = { preset: null }; }, { camera: true }), { label: 'Level', cls: 'grp-chips level-chips' }));
    // the virtual screw: whenever the level has one, in a box of its own that starts closed
    if (s.level && SCREW_LEVELS[s.level]) {
      if (this.screwOpen === null) this.screwOpen = !!s.screw;   // open when a link brings a screw
      pane.append(h('details', {
        class: 'screw-box screw-panel', open: this.screwOpen || undefined,
        ontoggle: (e: Event) => { this.screwOpen = (e.target as HTMLDetailsElement).open; },
      }, h('summary', {}, 'Virtual screw', s.screw ? h('span', { class: 'screw-box-tech' }, ` · ${TECHNIQUES[s.screw.tech].name}, ${TECHNIQUES[s.screw.tech].midline ? 'midline' : s.screw.side === 'L' ? 'left' : 'right'}`) : ''), this.screw.el));
    }
    // drilling: a cervical or lumbar level and the one below, in a box of its own
    if (drillPairFor(s.level)?.region === s.region) {
      if (this.drillOpen === null) this.drillOpen = !!s.drill;
      pane.append(h('details', {
        class: 'screw-box drill-panel', open: this.drillOpen || s.drill || undefined,
        ontoggle: (e: Event) => { this.drillOpen = (e.target as HTMLDetailsElement).open; },
      }, h('summary', {}, 'Drilling', s.drill ? h('span', { class: 'screw-box-tech' }, ` · ${DRILL_TEXT[s.drill].summary}`) : ''), this.drill.el));
    }
    if (s.sel) pane.append(this.card(s.sel));
    else if (s.level) pane.append(this.levelCard(s.level));
    else if (r.id === 'ccj') pane.append(this.ccjCard());
    // structures of the region by category, each with a show / hide toggle
    const isOff = offTest(s);
    const show = (ids: string[], on: boolean) => this.update((st) => showIds(st, ids, on));
    const eye = (ids: string[], label: string) => {
      const off = ids.every(isOff);
      return h('button', { type: 'button', class: 'eye', 'aria-pressed': String(!off), title: off ? 'Show' : 'Hide', 'aria-label': `${off ? 'Show' : 'Hide'} ${label}`, onclick: () => show(ids, off) }, eyeIcon(!off));
    };
    const entry = (id: string) => h('span', { class: `sb-entry${isOff(id) ? ' off' : ''}` }, eye([id], nameOf(id)),
      h('button', {
        type: 'button', class: 'chip sb-item', 'aria-pressed': String(s.sel === id), 'data-id': id,
        onclick: () => { if (!this.pickLevel(id)) this.update((st) => { st.sel = st.sel === id ? null : id; }); },
      }, h('span', { class: 'swatch', style: `--c: var(--c-${tokenOf(id)})` }), nameOf(id)));
    for (const [, label, cats] of GROUPS) {
      // cranial to caudal (a disc by its upper level), then by name
      const rank = (id: string) => {
        const lv = (SP.get(id)?.level ?? '').split('-')[0];
        const i = LEVEL_ORDER.indexOf(lv === 'C8' ? 'C7' : lv);
        return i < 0 ? LEVEL_ORDER.length : i + (lv === 'C8' ? 0.5 : 0);
      };
      const ids = r.structures.filter((id) => cats.includes(SP.get(id)?.category ?? ''))
        .sort((a, b) => rank(a) - rank(b) || nameOf(a).localeCompare(nameOf(b)));
      if (!ids.length) continue;
      pane.append(h('div', { class: 'list-head' }, h('p', { class: 'chips-label' }, `${label} (${ids.length})`),
        h('span', { class: 'list-actions' },
          h('button', { type: 'button', class: 'linklike', onclick: () => show(ids, true) }, 'Show all'),
          h('button', { type: 'button', class: 'linklike', onclick: () => show(ids, false) }, 'Hide all'))),
        h('div', { class: 'chips wrap sb-list' }, ...ids.map(entry)));
    }
    const regionCard = h('article', { class: 'card' },
      h('p', { class: 'eyebrow' }, 'Region'),
      h('h2', {}, r.title),
      h('p', {}, r.description),
      h('p', { class: 'aside' }, r.id === 'ccj' ? CCJ.note : SP_MANIFEST.dataset.note));
    if (s.sel || s.level) pane.append(h('details', { class: 'more' }, h('summary', {}, `About the ${r.name.toLowerCase()} region`), regionCard));
    else pane.append(regionCard);
  }

  private stmt(st: Statement): HTMLElement {
    return h('p', {}, st.text, st.refIds.length ? ' ' : '', refLinksFrom(SP_REFS, st.refIds));
  }

  /** Clicking a vertebra of this region (in 3D or in the list) picks its level, as the level chips do (the level card
   * and the virtual screw) but leaves the camera where it is. Its own card stays one click away (the level card's Bone
   * link). Another region's vertebra, shown for context, opens its card instead. */
  private pickLevel(id: string): boolean {
    const st = SP.get(id);
    const level = st?.category === 'vertebra' ? st.level : id === 'sp_sacrum' ? 'S1' : undefined;
    if (!level || !REGION.get(this.s.region)!.levels.includes(level)) return false;
    if (this.s.level === level) { if (this.s.sel) this.update((x) => { x.sel = null; }); return true; }
    this.update((x) => { x.level = level; x.lesion = null; x.screw = null; x.approach = null; x.sel = null; });
    return true;
  }

  private link(id: string): HTMLElement {
    return h('button', { type: 'button', class: 'linklike', onclick: () => this.update((s) => { s.sel = id; }) }, nameOf(id));
  }

  private levelCard(level: string): HTMLElement {
    const v = vertebraOf(level);
    const d = discBelow(level);
    const g = GEOM_BY_LEVEL.get(level);
    const next = LEVEL_ORDER[LEVEL_ORDER.indexOf(level) + 1];
    const root = SP.get(`sp_root_${exitingRoot(level).toLowerCase()}`);
    const thoracic = level.startsWith('T');
    const cervical = level.startsWith('C');
    // the lumbar picture of an exiting and a traversing root at each disc; thoracic and cervical levels show the root
    // that leaves there
    const traversing = next && !thoracic && !cervical ? SP.get(`sp_root_${next.toLowerCase()}`) : undefined;
    const mm = (x: number) => `${fmtMm(x)} mm`;
    const fo = (sd: 'L' | 'R') => {
      const f = g?.foramen[sd];
      return f ? `${sd === 'L' ? 'Left' : 'Right'}: height ${mm(f.height)}, greatest antero-posterior extent ${mm(f.width)}, area ${Math.round(f.area)} mm²`
        : `${sd === 'L' ? 'Left' : 'Right'}: not captured by the measurement`;
    };
    return h('article', { class: 'card sel', style: '--accent: var(--c-spBone)' },
      h('p', { class: 'eyebrow' }, 'Level'),
      h('h2', {}, level),
      h('dl', {},
        v ? [h('dt', {}, 'Bone'), h('dd', {}, this.link(v.id))] : null,
        d ? [h('dt', {}, 'Disc below'), h('dd', {}, this.link(d.id), g?.discCalcified ? ` · ${mm(g.discHeightMm!)} high (the calcified band, measured)`
          : g?.discHeightMm ? ` · ${mm(g.discHeightMm)} high at its centre (measured)` : '',
          g?.discCalcified ? this.calcifiedDisc(g) : null,
          g ? h('p', {}, h('button', {
            type: 'button', class: 'chip disc-cut', 'aria-pressed': String(this.s.cut === 'disc'),
            onclick: () => this.update((s) => { s.cut = s.cut === 'disc' ? 'none' : 'disc'; if (s.cut === 'disc') s.cam = { preset: 'axial' }; }, { camera: this.s.cut !== 'disc' }),
          }, 'Cross-section at this disc, from above')) : null)] : null,
        g?.canal ? tech('canal-measured', 'Vertebral canal (measured)', h('dd', {}, g.canal.betweenPedicles
          ? `${mm(g.canal.width)} between the pedicles, ${mm(g.canal.depth)} front to back through its middle, ${Math.round(g.canal.area)} mm²: in the plane normal to the spine where the canal is narrowest between the pedicles`
          : `${mm(g.canal.width)} wide, ${mm(g.canal.depth)} deep, ${Math.round(g.canal.area)} mm², in planes through the body centre normal to the spine`)) : null,
        g && g.foramenMeasured === false && cervical ? [h('dt', {}, `Foramen ${g.pair}`), h('dd', {}, this.stmt(STATEMENTS.cervicalForamen))]
          : g && g.foramenMeasured === false ? [h('dt', {}, `Foramen ${g.pair}`), h('dd', {}, this.stmt(STATEMENTS.thoracicForamen),
          h('p', { class: 'aside' }, 'Its size is not given here: the measurement works on the vertebrae and discs alone, without the rib heads.'))]
          : g ? tech('foramen-measured', `Foramen ${g.pair} (measured)`, h('dd', {}, h('ul', { class: 'plain' }, h('li', {}, fo('L')), h('li', {}, fo('R'))))) : null,
        // the atlas: no disc and no foramen; its own root leaves above its posterior arch, the C2 root below it
        level === 'C1' && SP.has('sp_root_c1') && SP.has('sp_root_c2') ? [h('dt', {}, 'Roots at C1'), h('dd', {},
          h('p', {}, 'Above the posterior arch: ', this.link('sp_root_c1')),
          h('p', {}, 'Below it, behind the joint with the axis: ', this.link('sp_root_c2')),
          this.stmt(STATEMENTS.c1Root), this.stmt(STATEMENTS.c2Root))]
        : root || traversing ? [h('dt', {}, `${traversing ? 'Roots' : 'Root'} at ${g?.pair ?? level}`), h('dd', {},
          level === 'C2' && SP.has('sp_root_c2') ? h('p', {}, 'Above the axis, behind its joint with the atlas: ', this.link('sp_root_c2')) : null,
          root ? [h('p', {}, 'Exiting: ', this.link(root.id))] : null,
          traversing ? [h('p', {}, 'Traversing: ', this.link(traversing.id))] : null,
          this.stmt(thoracic ? STATEMENTS.thoracicNerve : cervical ? STATEMENTS.cervicalRootRule : STATEMENTS.rootRule))] : null,
        cervical ? tech('transverse-foramina-measured', 'Foramina transversaria (measured)', h('dd', {}, this.transverseForamina(level))) : null,
        g?.lesions ? [h('dt', {}, `Disc herniation at ${g.pair}`), h('dd', {}, this.lesionTool(g))] : null,
        // thoracic: no tool, a statement (what a herniation here compresses) with the structures it names
        thoracic && g ? [h('dt', {}, `Disc herniation at ${g.pair}`), h('dd', {},
          h('p', {}, 'A central or centrolateral one lies in front of the spinal cord, in the ', this.link('sp_dural_sac'),
            `; one further out can reach the root that leaves at this disc, ${exitingRoot(level)} (linked above).`),
          this.stmt(HERNIA_STATEMENTS.thoracic))] : null,
        SCREW_LEVELS[level]?.pedicle ? tech('pedicles-measured', 'Pedicles (measured) and published values', h('dd', {}, this.morphometry(level))) : null,
        SCREW_LEVELS[level]?.lateralMass ? tech('lateral-masses-measured', 'Lateral masses (measured)', h('dd', {}, this.lateralMasses(level))) : null,
        SCREW_LEVELS[level]?.isthmus ? tech('high-riding-measured', 'High-riding vertebral artery? (measured)', h('dd', {}, this.highRiding(level))) : null,
        level === 'C1' || level === 'C2' ? [h('dt', {}, 'Craniocervical junction'), h('dd', {},
          h('p', {}, 'The junction’s measurements (ADI, BDI, McRae’s line…) are in the ',
            h('button', { type: 'button', class: 'linklike', onclick: () => this.update((st) => {
              st.region = 'ccj'; st.level = null; st.screw = null; st.lesion = null; st.approach = null; st.sel = null; st.cam = { preset: null };
            }, { camera: true }) }, 'craniocervical region'),
            ' (another CT, which reaches the clivus); the occiput, the foramen magnum and the arteries and nerves above the atlas in the ',
            h('a', { href: '../skullbase/' }, 'skull base section'), '.'))] : null,
        // (not at a calcified disc: the approaches are shown on a disc of normal height)
        thoracic && g && !g.discCalcified ? [h('dt', {}, `Dorsal approach to the ${g.pair} disc`), h('dd', {}, this.approachTool(level, g))] : null,
        thoracic && g?.discCalcified ? [h('dt', {}, `Dorsal approach to the ${g.pair} disc`), h('dd', {},
          h('p', { class: 'aside' }, 'Not shown at this level: its disc is calcified and narrowed on this CT (see “Disc below”). The approaches are shown at the other thoracic levels.'))] : null,
        cervical && g ? [h('dt', {}, `Anterior approach to the ${g.pair} disc (as for an anterior cervical discectomy and fusion, ACDF)`), h('dd', {}, this.acdfTool(level, g))] : null));
  }

  /** A calcified disc (the T10-T11 disc of this CT): what the CT shows between the two bodies, measured, and how the
   * disc and its calcification are drawn. */
  private calcifiedDisc(g: LevelGeom): HTMLElement {
    const c = g.discCalcified!;
    const list = (xs: number[], f: (x: number) => string) => xs.map(f).join(' and ');
    return h('p', { class: 'aside calcified-disc' },
      'Calcified on this CT: in place of a dark disc between two end plates, the space between the two bodies is one dense band. '
      + `Its mean density on 16-mm circles across the line joining the bodies’ centres reaches ${Math.round(c.spaceHu)} HU `
      + `(${list(c.neighbourSpaceHu, (x) => String(Math.round(x)))} HU at the discs above and below, where the brightest part is an end plate), `
      + 'and across the spine it is a lumpy mass in the middle of the disc. '
      + `The disc is drawn by rule in that band, as thick as it is (${fmtMm(c.heightMm)} mm), and the two bodies are cut back to it: `
      + (c.chipMl !== undefined ? `the disc segmentation holds only a chip of it (${c.chipMl.toFixed(2)} ml), and ` : '')
      + 'the vertebra masks count the band as bone. '
      + `The calcification inside it is the CT’s own, where it is denser than 500 HU away from the bodies’ cortical rim (${c.calcificationMl.toFixed(2)} ml), drawn in bone colour inside the see-through disc.`);
  }

  /** The pedicles measured on this CT beside published values (spine_screw.py, spine_published.py). */
  private morphometry(level: string): HTMLElement {
    const ped = SCREW_LEVELS[level].pedicle!;
    const row = (label: string, l: string, r: string, p: string) => h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, l), h('td', {}, r), h('td', {}, p));
    const deg = (x: number) => `${x.toFixed(1)}°`;
    // the axis into the body, tilted cranially or caudally from the endplate plane
    const sag = (x: number) => (Math.abs(x) < 0.05 ? '0°' : `${Math.abs(x).toFixed(1)}° ${x > 0 ? 'cranial' : 'caudal'}`);
    const head = h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', { scope: 'col' }, 'Left'), h('th', { scope: 'col' }, 'Right'), h('th', { scope: 'col' }, 'Published')));
    const measured = (k: 'width' | 'height') => [`${fmtMm(ped.L[k])} mm`, `${fmtMm(ped.R[k])} mm`] as const;
    // dorsal cortex to anterior cortex in the vertebra's axial plane, as the studies beside it measure theirs
    const chord = (p: string) => row('Chord in the axial plane', `${fmtMm(ped.L.chord)} mm`, `${fmtMm(ped.R.chord)} mm`, p);
    // the same line a little lower and higher in the pedicle: how much the chord depends on where the image lies
    const band = (sd: 'L' | 'R') => `${fmtMm(ped[sd].chordBand[0])} to ${fmtMm(ped[sd].chordBand[1])} mm on the ${sd === 'L' ? 'left' : 'right'}`;
    const chordBand = h('p', { class: 'aside chord-band' },
      `The chord depends on the height of the line in the pedicle: for lines up to 2 mm below and above its centre it runs from ${band('L')} and from ${band('R')}.`);
    // several studies' means: their median, and each end of their range with the study that reported it (one study's
    // value can set an end)
    const spread = (o: Record<string, number>, f: (x: number) => string, unit: string) => {
      const e = Object.entries(o).sort((a, b) => a[1] - b[1]), v = e.map(([, x]) => x), n = v.length;
      const med = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
      const who = (x: number) => e.filter(([, y]) => y === x).map(([k]) => k).join(', ');
      return `median ${f(med)}${unit}; ${f(v[0])}${unit} (${who(v[0])}) to ${f(v[n - 1])}${unit} (${who(v[n - 1])}); ${n} studies`;
    };
    // a pedicle whose axis was fitted inside the published range, not freely: said under the table, with the free fit
    const held = (['L', 'R'] as const).filter((sd) => ped[sd].held).map((sd) => {
      const k = ped[sd].held!;
      return h('p', { class: 'aside held-note' },
        `${sd === 'L' ? 'Left' : 'Right'} pedicle: its axis is not the free fit. Fitted freely it converges ${deg(k.freeTransverseAngle)} (${sag(k.freeSagittalAngle)}), `
        + `outside the published study means, but the fit is flat here: the channel’s smallest clearance is ${k.freeClearance.toFixed(1)} mm along that axis and ${k.clearance.toFixed(1)} mm along this one, `
        + `a difference of ${(k.freeClearance - k.clearance).toFixed(1)} mm that this CT (0.72 mm voxels) does not resolve. `
        + `In review the axis was therefore fitted inside the published means (${k.to[0].toFixed(1)} to ${k.to[1].toFixed(1)}°); the width, height, chord and the anatomic start screw follow this axis.`);
    });
    if (level === 'C7') {
      // like with like: the outer width and height (Chanplakorn 2014) beside the measured ones; Jiang 2024's axis for the
      // angles and the length (its sagittal angle is to the image's horizontal, not shown; nor the earlier studies', whose
      // sign Jiang's table does not give)
      const pub = published.cervical.C7;
      const ax = pub.axisJiang, oc = pub.outerChanplakorn;
      const ms = ([m, sd]: number[]) => `${m.toFixed(1)} ± ${sd.toFixed(1)}`;
      const both = (k: 'length' | 'transverseAngle', unit: string) => `${ms(ax[k].L)}${unit} left, ${ms(ax[k].R)}${unit} right (n = ${ax.n})`;
      const outer = (k: 'width' | 'height') => `${ms(oc[k].L)} mm left, ${ms(oc[k].R)} mm right (outer, n = ${oc.n})`;
      return h('div', {},
        h('table', { class: 'morph' }, head,
          h('tbody', {},
            row('Width', ...measured('width'), outer('width')),
            row('Height', ...measured('height'), outer('height')),
            row('Transverse angle', deg(ped.L.transverseAngle), deg(ped.R.transverseAngle),
              `${both('transverseAngle', '°')}; earlier studies: ${spread(pub.studyMeans.transverseAngle, (x) => x.toFixed(1), '°')}`),
            row('Sagittal angle', sag(ped.L.sagittalAngle), sag(ped.R.sagittalAngle), '—'),
            chord(`screw length ${both('length', ' mm')}`))),
        chordBand, this.stmt(STATEMENTS.pedicleMethod), this.stmt(STATEMENTS.publishedC7));
    }
    if (level.startsWith('T')) {
      type StudyMeans = Record<'widthStudyMeans' | 'heightStudyMeans' | 'transverseAngleStudyMeans' | 'sagittalAngleStudyMeans', Record<string, number>>
        & { chordSoh: { meanSd: number[]; n: number } };
      const pub = (published.thoracic as Record<string, StudyMeans>)[level];
      const path = pub.chordSoh;
      const mmf = (x: number) => fmtMm(x);
      const degf = (x: number) => x.toFixed(1);
      return h('div', {},
        h('table', { class: 'morph' }, head,
          h('tbody', {},
            row('Width', ...measured('width'), spread(pub.widthStudyMeans, mmf, ' mm')),
            row('Height', ...measured('height'), spread(pub.heightStudyMeans, mmf, ' mm')),
            row('Transverse angle', deg(ped.L.transverseAngle), deg(ped.R.transverseAngle), spread(pub.transverseAngleStudyMeans, degf, '°')),
            row('Sagittal angle', sag(ped.L.sagittalAngle), sag(ped.R.sagittalAngle), spread(pub.sagittalAngleStudyMeans, degf, '°')),
            chord(`screw path length ${path.meanSd[0].toFixed(1)} ± ${path.meanSd[1].toFixed(1)} mm (MRI, ${path.n} vertebrae)`))),
        ...held, chordBand, this.stmt(STATEMENTS.pedicleMethod), this.stmt(STATEMENTS.publishedThoracic), this.stmt(STATEMENTS.publishedChord));
    }
    const pub = (published.levels as Record<string, (typeof published.levels)['L1']>)[level];
    const range = (o: Record<string, number>) => `${fmtMm(Math.min(...Object.values(o)))}–${fmtMm(Math.max(...Object.values(o)))} mm`;
    const ms = ([m, sd]: number[]) => `${m.toFixed(1)} ± ${sd.toFixed(1)}°`;
    const mx = pub.transverseAngleMexico;
    return h('div', {},
      h('table', { class: 'morph' }, head,
        h('tbody', {},
          row('Width', ...measured('width'), `${range(pub.widthRegionalMeans)} (regional means)`),
          row('Height', ...measured('height'), `${range(pub.heightRegionalMeans)} (regional means)`),
          row('Transverse angle', deg(ped.L.transverseAngle), deg(ped.R.transverseAngle),
            `${ms(mx.L)} left, ${ms(mx.R)} right (n = ${mx.n}); ${ms(pub.transverseAngleNigeria.meanSd)} (n = ${pub.transverseAngleNigeria.n})`),
          row('Sagittal angle', sag(ped.L.sagittalAngle), sag(ped.R.sagittalAngle), '—'),
          chord(`${pub.chordSaudi.meanSd[0].toFixed(1)} ± ${pub.chordSaudi.meanSd[1].toFixed(1)} mm (CT, n = ${pub.chordSaudi.n})`))),
      chordBand, this.stmt(STATEMENTS.pedicleMethod), this.stmt(STATEMENTS.published), this.stmt(STATEMENTS.publishedChord));
  }

  /** The C2 isthmus height and the bone over the vertebral artery's groove, beside the usual definition of a
   * high-riding artery. */
  private highRiding(level: string): HTMLElement {
    const m = SCREW_LEVELS[level].isthmus!;
    const row = (label: string, l: string, r: string) => h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, l), h('td', {}, r));
    const verdict = (sd: 'L' | 'R') => (m[sd].isthmusHeight <= 5 || m[sd].groove.height <= 2 ? 'high-riding by the definition' : 'not high-riding by the definition');
    return h('div', {},
      h('table', { class: 'morph' },
        h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', { scope: 'col' }, 'Left'), h('th', { scope: 'col' }, 'Right'))),
        h('tbody', {},
          row('Isthmus height (≤ 5 mm: high-riding)', `${fmtMm(m.L.isthmusHeight)} mm`, `${fmtMm(m.R.isthmusHeight)} mm`),
          row('Bone over the groove (≤ 2 mm: high-riding)', `${fmtMm(m.L.groove.height)} mm`, `${fmtMm(m.R.groove.height)} mm`),
          row('Foramen transversarium, lateral of the canal', `${fmtMm(m.L.groove.lateralOfCanal)} mm`, `${fmtMm(m.R.groove.lateralOfCanal)} mm`),
          row('On this CT', verdict('L'), verdict('R')))),
      this.stmt(STATEMENTS.hrva), this.stmt(STATEMENTS.hrvaMethod), this.stmt(STATEMENTS.vaHighRiding));
  }

  /** The lateral masses of a subaxial level as measured for the lateral mass screws (spine_screw.py). */
  private lateralMasses(level: string): HTMLElement {
    const lm = SCREW_LEVELS[level].lateralMass!;
    const row = (label: string, l: string, r: string) => h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, l), h('td', {}, r));
    const fac = (x: number[]) => x.map((a) => `${a.toFixed(0)}°`).join(' / ');
    return h('div', {},
      h('table', { class: 'morph' },
        h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', { scope: 'col' }, 'Left'), h('th', { scope: 'col' }, 'Right'))),
        h('tbody', {},
          row('Width of the posterior face', `${fmtMm(lm.L.width)} mm`, `${fmtMm(lm.R.width)} mm`),
          row('Height (facet line to facet line)', `${fmtMm(lm.L.height)} mm`, `${fmtMm(lm.R.height)} mm`),
          row('Facet joints, inclination (above / below)', fac(lm.L.facetInclination), fac(lm.R.facetInclination)))),
      this.stmt(STATEMENTS.lateralMassMethod));
  }

  /** The foramina transversaria of a cervical level, measured, and whether the vertebral artery runs through them
   * (inferred from their size: those that carry it are larger). */
  private transverseForamina(level: string): HTMLElement {
    const va = VERTEBRAL_ARTERY;
    const tf = va.foramina[level];
    const order = ['C7', 'C6', 'C5', 'C4', 'C3', 'C2', 'C1'];
    const side = (sd: 'L' | 'R') => {
      const f = tf?.[sd];
      const carries = order.indexOf(level) >= order.indexOf(va.entry[sd]);
      const name = sd === 'L' ? 'Left' : 'Right';
      if (!f) return `${name}: none found (the artery enters higher, at ${va.entry[sd]})`;
      // the schematic artery is 4 mm thick where there is room; where the foramen as drawn is narrower it is drawn thinner
      const drawn = va.drawnDiameter[sd][level];
      const thin = carries && drawn !== undefined && drawn < 3.95 ? `, drawn ${fmtMm(drawn)} mm thick here (the foramen as drawn is narrower than its 4 mm)` : '';
      // the CT's own bone first; the bone as drawn is a smoothed surface, which narrows a thin-walled foramen: its
      // area beside where it differs
      const m = f.ct ?? f;
      const drawnNote = f.ct && Math.abs(f.ct.area - f.area) >= 5
        ? ` (${Math.round(f.area)} mm² on the bone as drawn${f.area < f.ct.area ? ', whose smoothing narrows it' : ''})` : '';
      return `${name}: ${Math.round(m.area)} mm² enclosed, ${fmtMm(m.width)} × ${fmtMm(m.depth)} mm${drawnNote}; ${carries ? (level === va.entry[sd] ? 'the artery enters here (inferred)' : 'carries the artery (inferred)') : 'below the artery’s entry'}${thin}`;
    };
    return h('div', {},
      h('ul', { class: 'plain' }, h('li', {}, side('L')), h('li', {}, side('R'))),
      h('p', {}, this.link('sp_vertebral_artery')),
      this.stmt(STATEMENTS.vaEntry),
      level === 'C1' ? this.stmt(STATEMENTS.vaGroove) : '');
  }

  /** The anterior approach to a subaxial cervical disc: from either side, with the neck's vessels and viscera shown,
   * the landmarks' levels and the width between the vertebral arteries measured on this CT. */
  private acdfTool(level: string, g: LevelGeom): HTMLElement {
    const side = this.s.approach?.id === 'acdf' ? this.s.approach.side : null;
    const pick = chips<'none' | 'L' | 'R'>([['none', 'None'], ['L', 'From the left'], ['R', 'From the right']], side ?? 'none',
      (v) => this.update((st) => {
        st.approach = v === 'none' ? null : { id: 'acdf', side: v };
        if (st.approach) {
          st.layers.vessels = { ...(st.layers.vessels ?? { opacity: 1 }), on: true };
          st.layers.viscera = { ...(st.layers.viscera ?? { opacity: 0.6 }), on: true };
          st.cam = acdfCamera(g, v as 'L' | 'R');
        }
      }, { camera: v !== 'none' }), { label: 'Anterior approach', cls: 'acdf-chips' });
    const lm = NECK_LANDMARKS;
    const lvName = (x: string) => (x.includes('-') ? `the ${x.replace('-', '–')} disc` : x);
    const gap = VERTEBRAL_ARTERY.foramina[level]?.medialGap;
    const measured = h('ul', { class: 'plain' },
      h('li', {}, `On this CT the hyoid lies at ${lvName(lm.hyoid.level)}, the thyroid cartilage at ${lvName(lm.thyroidCartilage.level)}, the cricoid’s lower margin at ${lvName(lm.cricoidInferior.level)}.`),
      gap ? h('li', {}, `Between the foramina transversaria at ${level}: ${fmtMm(gap)} mm (medial edge to medial edge).`) : null);
    if (!side) return h('div', { class: 'approach' }, pick, h('p', { class: 'aside' }, 'Pick a side to see the approach from in front, with the carotid sheath, the trachea and oesophagus and the vertebral arteries.'), measured, this.stmt(ACDF_STATEMENTS.measured));
    return h('div', { class: 'approach' }, pick, measured,
      this.stmt(ACDF_STATEMENTS.plane), this.stmt(ACDF_STATEMENTS.side), this.stmt(ACDF_STATEMENTS.nerves),
      this.stmt(ACDF_STATEMENTS.landmarks), this.stmt(ACDF_STATEMENTS.approachByLandmark), this.stmt(ACDF_STATEMENTS.measured),
      this.stmt(ACDF_STATEMENTS.view));
  }

  /** Dorsal approaches to the thoracic disc below the level: what each removes, how much of the ventral canal it
   * exposes in cadavers, and a view from its side. */
  private approachTool(level: string, g: LevelGeom): HTMLElement {
    const a = this.s.approach && this.s.approach.id !== 'acdf' ? { id: this.s.approach.id, side: this.s.approach.side } : null;
    const set = (id: ApproachId | 'none', side: 'L' | 'R') => this.update((st) => {
      st.approach = id === 'none' ? null : { id, side };
      if (id !== 'none') st.cam = approachCamera(g, APPROACHES[id].viewAngle, side);
    }, { camera: id !== 'none' });
    const pick = chips<ApproachId | 'none'>([['none', 'None'], ...Object.values(APPROACHES).map((x): [ApproachId, string] => [x.id, x.name])], a?.id ?? 'none',
      (v) => set(v, a?.side ?? 'L'), { label: 'Approach', cls: 'approach-chips' });
    if (!a) {
      return h('div', { class: 'approach' }, pick,
        h('p', { class: 'aside' }, 'Pick an approach to see the disc from its side, what it removes and how much of the ventral canal it exposes.'),
        this.stmt(APPROACH_STATEMENTS.choice));
    }
    const region = exposureRegion(level);
    const ex = (published.approachExposure as Record<string, Record<string, number>>)[region];
    const steps: [string, string][] = [['laminectomy', 'Laminectomy'], ['medialFacetectomy', '50% medial facetectomy'], ['transpedicular', 'Transpedicular'],
      ['costotransversectomy', 'Costotransversectomy'], ['lateralExtracavitary', 'Lateral extracavitary']];
    const cur = APPROACHES[a.id].exposureStep;
    return h('div', { class: 'approach' }, pick,
      chips<'L' | 'R'>([['L', 'Left'], ['R', 'Right']], a.side, (v) => set(a.id, v), { label: 'Approach side', cls: 'approach-side' }),
      this.stmt(APPROACHES[a.id].removes),
      h('table', { class: 'morph exposure' },
        h('caption', {}, `Ventral canal exposed, ${region.replace('-', '–')} (cadavers)`),
        h('tbody', {}, ...steps.map(([k, label]) => h('tr', { class: k === cur ? 'cur' : '' },
          h('th', { scope: 'row' }, label), h('td', {}, `${ex[k].toFixed(1)}%`))))),
      this.stmt(APPROACH_STATEMENTS.exposure),
      this.stmt(APPROACH_STATEMENTS.adamkiewicz),
      this.stmt(APPROACH_STATEMENTS.choice),
      this.stmt(APPROACH_STATEMENTS.view));
  }

  /** Lesion-to-root: pick a herniation's kind and side at this disc; the affected root and its function follow (a central
   * one: no single root, the dural sac and what it holds). */
  private lesionTool(g: LevelGeom): HTMLElement {
    const les = this.s.lesion?.pair === g.pair ? this.s.lesion : null;
    const set = (zone: HerniaZone | null, side: 'L' | 'R') => this.update((s) => { s.lesion = zone ? { pair: g.pair, zone, side } : null; });
    const side = les?.side ?? 'L';
    // the neck has its own rule and its own zones (content.ts affectedRoot, lesionZones); a central one has no side
    const region = discRegion(g.pair);
    const neck = region === 'cervical';
    const wrap = h('div', { class: 'lesion' },
      h('div', { class: 'lesion-row' },
        chips<HerniaZone | 'none'>([['none', 'None'], ...herniaZones(region)], les?.zone ?? 'none', (v) => set(v === 'none' ? null : v, side), { label: 'Herniation kind', cls: 'lesion-kind' })),
      les?.zone === 'central' ? '' : h('div', { class: 'lesion-row' },
        chips<'L' | 'R'>([['L', 'Left'], ['R', 'Right']], les ? side : null, (v) => set(les?.zone ?? 'paracentral', v), { label: 'Herniation side', cls: 'lesion-side' })));
    if (!les) {
      wrap.append(h('p', { class: 'aside' }, 'Choose a kind and side to see which root it affects.'));
      return wrap;
    }
    const root = zoneRoot(g.pair, les.zone, region);
    if (!root) {
      wrap.append(
        h('p', { class: 'lesion-result' }, neck ? 'No single root: a central herniation presses on the dural sac and the cord in it.'
          : 'No single root: a central herniation presses on the dural sac and the cauda equina roots in it (not drawn).'),
        ...(neck ? [] : [this.stmt(HERNIA_STATEMENTS.caudaEquina)]),
        h('p', { class: 'aside' }, 'The pink marker is a schematic position on this CT, midway between the two paracentral ones. Real herniations vary in size and position.'));
      return wrap;
    }
    const est = les.zone === 'foraminal' && g.lesions![les.side].foraminalEstimated;
    wrap.append(
      h('p', { class: 'lesion-result' }, 'Affected root: ', this.link(`sp_root_${root.toLowerCase()}`),
        ` (${neck ? 'the root that leaves at this disc' : les.zone === 'paracentral' ? 'traversing' : 'exiting'}), ${les.side === 'L' ? 'left' : 'right'}.`),
      this.stmt(neck ? STATEMENTS.cervicalRootDisc : les.zone === 'paracentral' ? STATEMENTS.lesionParacentral : STATEMENTS.lesionLateral),
      h('p', { class: 'aside' }, `The pink marker is a schematic position on this CT${est ? '; this foramen was not captured by the measurement, so it is estimated' : ''}. Real herniations vary in size and position${neck ? '' : ', and a large one can reach both roots'}.`),
      ...this.rootFunction(root, les.side));
    return wrap;
  }

  /** What a root does: its picture in radiculopathy (L1-S1 and C4-T1, from two reviews' tables), then for L1-S1 what the
   * ISNCSCI worksheet lists for it, with its key sensory point on the chart. */
  private rootFunction(root: string, side: 'L' | 'R'): (HTMLElement | SVGSVGElement)[] {
    const r = RADICULOPATHY[root], f = ROOT_FUNCTION[root];
    const line = (k: string, v: string) => h('p', {}, h('strong', {}, `${k}: `), v);
    const out: (HTMLElement | SVGSVGElement)[] = [];
    if (r) out.push(h('p', { class: 'fn-head' }, h('strong', {}, 'In radiculopathy')),
      ...(r.disc ? [line('Leaves at disc', r.disc)] : []), ...(r.pain ? [line('Pain', r.pain)] : []),
      line('Sensory', r.sensory), line('Weakness', r.weakness), line('Reflex', r.reflex ?? 'none listed for this root'),
      this.stmt(r.disc ? STATEMENTS.radiculopathyCervical : STATEMENTS.radiculopathyLumbar));
    if (f) out.push(h('p', { class: 'fn-head' }, h('strong', {}, 'In the spinal cord injury standard (ISNCSCI)')),
      line('Key muscle', f.keyMuscle ?? 'none listed for this root on the worksheet'),
      ...(f.otherMovements.length ? [line('Other movements', f.otherMovements.join('; '))] : []),
      bodyChart(root, side),
      this.stmt(STATEMENTS.isncsci),
      this.stmt(STATEMENTS.dermatomes));
    return out;
  }

  private card(id: string): HTMLElement {
    const st = SP.get(id);
    const close = h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => this.update((s) => { s.sel = null; }) }, '×');
    if (!st) return h('p', {}, '');
    return h('article', { class: 'card sel', style: `--accent: var(--c-${st.colour.token})` }, close,
      h('p', { class: 'eyebrow' }, `${st.category ?? ''}${st.level ? ' · ' + st.level : ''}`.replace(/^./, (c) => c.toUpperCase())),
      h('h2', {}, h('span', { class: 'swatch', style: `--c: var(--c-${st.colour.token})` }), st.name),
      st.schematic ? h('p', { class: 'aside schematic-note' }, 'Schematic: drawn by rule from the anatomy and published descriptions, not segmented.') : null,
      h('dl', {},
        ...this.extra(st.id, st.category ?? '', st.level),
        ...tech('geometry', 'Geometry', h('dd', {}, st.derivation)),
        ...tech('source', 'Source', h('dd', {}, `${st.source}. `, h('a', { href: '#/credits' }, 'Licence and attribution')))));
  }

  /** The junction view's C1 and C2 root cards: the cervical cards' statements on the nerves, and this view's own
   * "how it is drawn" and what was measured of each root as drawn on this CT (pipeline/spine_ccj.py roots; no
   * vertebral artery is drawn in this view). */
  private junctionRoot(id: string): HTMLElement[] {
    const out: HTMLElement[] = [];
    const add = (dt: string, ...dd: (Element | string | null)[]) => out.push(h('dt', {}, dt), h('dd', {}, ...dd));
    const lr = (l: number, r: number) => `${fmtMm(l)} and ${fmtMm(r)} mm`;
    const roots = CCJ.placed.upperCervicalRoots;
    if (id === 'sp_ccj_root_c1') {
      const u = roots.C1;
      add('Course', this.stmt(STATEMENTS.c1Root));
      out.push(...tech('how-drawn', 'How it is drawn here', h('dd', {}, this.stmt(STATEMENTS.ccjC1Drawn))));
      out.push(...tech('measured', 'Measured on this CT', h('dd', {}, h('p', {},
        `As drawn, left and right: the root leaves the sac ${lr(u.L.belowSacEndMm, u.R.belowSacEndMm)} below the end of the sac’s segmentation; `
        + `there the sac’s wall lies ${lr(u.L.exitToOcciputMm, u.R.exitToOcciputMm)} from the occipital bone above and `
        + `${lr(u.L.exitToAtlasMm, u.R.exitToAtlasMm)} from the atlas below (to the bone as labelled on the CT). The root lies on the arch from `
        + `${fmtMm(u.L.medialEndFromMidlineMm)} to ${fmtMm(u.L.lateralEndFromMidlineMm)} mm from the midline on the left and from `
        + `${fmtMm(u.R.medialEndFromMidlineMm)} to ${fmtMm(u.R.lateralEndFromMidlineMm)} mm on the right, ${lr(u.L.inGrooveMm, u.R.inGrooveMm)} along its course. `
        + `The groove as the bone shows it runs from ${fmtMm(u.L.grooveFromMidlineMm[0])} to ${fmtMm(u.L.grooveFromMidlineMm[1])} mm from the midline on the left `
        + `and from ${fmtMm(u.R.grooveFromMidlineMm[0])} to ${fmtMm(u.R.grooveFromMidlineMm[1])} mm on the right; along it the lateral mass stands `
        + `${fmtMm(u.L.grooveWallMm[0])}–${fmtMm(u.L.grooveWallMm[1])} mm above its floor on the left and ${fmtMm(u.R.grooveWallMm[0])}–${fmtMm(u.R.grooveWallMm[1])} mm `
        + `on the right. The root’s surface lies at most ${lr(u.L.offArchMm, u.R.offArchMm)} off the arch and at least `
        + `${lr(u.L.rootToOcciputMm, u.R.rootToOcciputMm)} from the occipital bone.`), this.stmt(STATEMENTS.grooveMedialEdge))));
    } else {
      add('Course', this.stmt(STATEMENTS.c2Root));
      add('Ganglion', this.stmt(STATEMENTS.c2Ganglion));
      out.push(...tech('how-drawn', 'How it is drawn here', h('dd', {}, this.stmt(STATEMENTS.ccjC2Drawn))));
      out.push(...tech('measured', 'Measured on this CT', h('dd', {}, h('p', {}, c2Measured(roots.C2)))));
    }
    return out;
  }

  /** Sourced statements and measurements for a structure's card. */
  private extra(id: string, category: string, level?: string): HTMLElement[] {
    const out: HTMLElement[] = [];
    const add = (dt: string, ...dd: (Element | string | null)[]) => out.push(h('dt', {}, dt), h('dd', {}, ...dd));
    if (id === 'sp_ccj_root_c1' || id === 'sp_ccj_root_c2') return this.junctionRoot(id);
    const thoracic = (level ?? '').startsWith('T');
    const cervical = (level ?? '').startsWith('C');
    // a root's function (radiculopathy, and for L1-S1 the ISNCSCI worksheet), on the side of a herniation chosen for it
    const fn = () => {
      if (!level || !(ROOT_FUNCTION[level] || RADICULOPATHY[level])) return;
      const les = this.s.lesion && zoneRoot(this.s.lesion.pair, this.s.lesion.zone) === level ? this.s.lesion : null;
      add('Function', ...this.rootFunction(level, les?.side ?? 'L'));
    };
    // C1 and C2 have no intervertebral foramen and no disc: their own statements, how each is drawn and what was
    // measured of it as drawn (the last two folded: technical parts)
    const upper = level === 'C1' || level === 'C2';
    const lr = (l: number, r: number) => `${fmtMm(l)} and ${fmtMm(r)} mm`;
    if (category === 'root' && level === 'C1') {
      const u = PLACED.upperCervicalRoots.C1;
      add('Course', this.stmt(STATEMENTS.c1Root));
      out.push(...tech('how-drawn', 'How it is drawn here', h('dd', {}, this.stmt(STATEMENTS.c1Drawn))));
      out.push(...tech('measured', 'Measured on this CT', h('dd', {}, h('p', {},
        `As drawn, left and right: the root leaves the sac ${lr(u.L.sacToGrooveMm, u.R.sacToGrooveMm)} from the groove’s medial end, `
        + `${lr(u.L.belowSacEndMm, u.R.belowSacEndMm)} below the end of the sac’s segmentation, and runs in the groove for ${lr(u.L.inGrooveMm, u.R.inGrooveMm)}: `
        + `from ${fmtMm(u.L.medialEndFromMidlineMm)} to ${fmtMm(u.L.lateralEndFromMidlineMm)} mm from the midline on the left, from `
        + `${fmtMm(u.R.medialEndFromMidlineMm)} to ${fmtMm(u.R.lateralEndFromMidlineMm)} mm on the right. Its centre line lies within `
        + `${lr(u.L.besideArteryMm, u.R.besideArteryMm)} of straight below the artery’s, and its surface at most ${lr(u.L.offArchMm, u.R.offArchMm)} off the arch. `
        + `Along it the gap between the artery as drawn and the bone is at least ${lr(u.L.roomUnderArteryMm, u.R.roomUnderArteryMm)} `
        + `(the root and its two clearances need ${fmtMm(u.L.roomNeededMm)} mm).`))));
    }
    if (category === 'root' && level === 'C2') {
      const u = PLACED.upperCervicalRoots.C2;
      add('Course', this.stmt(STATEMENTS.c2Root));
      add('Ganglion', this.stmt(STATEMENTS.c2Ganglion));
      add('C1 lateral mass screw', this.stmt(TECHNIQUES.c1lm.note!));
      out.push(...tech('how-drawn', 'How it is drawn here', h('dd', {}, this.stmt(STATEMENTS.c2Drawn))));
      out.push(...tech('measured', 'Measured on this CT', h('dd', {}, h('p', {}, c2Measured(u)))));
    }
    if (category === 'root' && cervical && !upper) {
      add('Exit', this.stmt(STATEMENTS.cervicalRootRule));
      add('Root and disc', this.stmt(STATEMENTS.cervicalRootDisc));
      add('Rootlets', this.stmt(STATEMENTS.cervicalRootlets));
      fn();
    }
    if (category === 'root' && !cervical) add('Take-off', this.stmt(STATEMENTS.lumbarTakeoff));
    if (id === 'sp_vertebral_artery') {
      add('Course', this.stmt(STATEMENTS.vaSegments));
      add('Entry', `On this CT: the foramen of ${VERTEBRAL_ARTERY.entry.L} on the left and ${VERTEBRAL_ARTERY.entry.R} on the right (inferred from the foramina’s size).`, this.stmt(STATEMENTS.vaEntry));
      add('At the atlas', this.stmt(STATEMENTS.vaGroove));
      add('At the axis', this.stmt(STATEMENTS.vaHighRiding));
    }
    if (category === 'root' && thoracic) {
      add('Exit', this.stmt(STATEMENTS.thoracicNerve));
      add('Its foramen', this.stmt(STATEMENTS.thoracicForamen));
      fn();
    }
    if (category === 'root' && !thoracic && !cervical) {
      add('Exit', this.stmt(STATEMENTS.rootRule));
      add('Ganglion and take-off', this.stmt(STATEMENTS.ganglia));
      fn();
      const g = level ? GEOM_BY_LEVEL.get(level) : undefined;
      if (g && (g.foramen.L || g.foramen.R)) out.push(...tech('foramen-measured', `Its foramen (${g.pair}, measured)`, h('dd', {}, ['L', 'R'].map((sd) => {
        const f = g.foramen[sd as 'L' | 'R'];
        return f ? `${sd === 'L' ? 'left' : 'right'} ${fmtMm(f.height)} mm high` : `${sd === 'L' ? 'left' : 'right'} not captured`;
      }).join(', ') + '.')));
    }
    if (id === 'sp_dural_sac') add('What this is', this.stmt(STATEMENTS.sac));
    if (id.startsWith('sp_prevertebral')) add('What this is', this.stmt(STATEMENTS.prevertebral));
    return out;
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
    const p = this.viewer.currentPlan();
    clear(this.legend);
    this.lgGroups = [];
    if (!p) return;
    const isOff = offTest(this.s);
    const shown = [...p.looks].filter(([, l]) => l !== 'hidden' && l !== 'ghost').map(([id]) => id);
    for (const [, label, cats] of GROUPS) {
      const ids = shown.filter((id) => cats.includes(SP.get(id)?.category ?? ''));
      if (!ids.length) continue;
      this.lgGroups.push({ title: label, ids });
      const off = ids.every(isOff);
      this.legend.append(h('li', { class: off ? 'off' : '' },
        h('button', {
          type: 'button', class: 'eye', 'aria-pressed': String(!off), title: off ? 'Show' : 'Hide', 'aria-label': `${off ? 'Show' : 'Hide'} ${label}`,
          onclick: () => this.update((s) => showIds(s, ids, off)),
        }, eyeIcon(!off)),
        h('span', { class: 'sw solid', style: `--c: var(--c-${tokenOf(ids[0])})` }), h('span', { class: 'lg-text' }, `${label} (${ids.length})`)));
    }
    if (this.s.hidden.length) this.legend.append(h('li', { class: 'lg-actions' }, h('button', { type: 'button', class: 'linklike', onclick: () => this.update((s) => { s.hidden = []; }) }, `Show all (${this.s.hidden.length} hidden)`)));
  }

  private placeLabels(): void {
    drawGizmo(this.gizmo, this.viewer.axesScreen());
    const mode = this.s?.labels ?? 'hover';
    const items: LabelItem[] = [];
    const add = (id: string) => {
      if (items.some((x) => x.id === id)) return;
      const a = this.viewer.anchorFor(id);
      if (a) items.push({ id, text: SP.get(id)?.category === 'vertebra' ? SP.get(id)!.level! : nameOf(id), ax: a.x, ay: a.y, cls: 'slabel primary' });
    };
    if (mode === 'all') for (const id of REGION.get(this.s.region)!.structures) if (SP.get(id)?.category === 'vertebra' && !this.s.hidden.includes(id)) add(id);
    if (mode !== 'off') for (const id of [this.legendHover, this.s?.sel]) if (id) add(id);
    layoutLabels(items, this.stage.clientWidth, this.stage.clientHeight, this.labels, this.leaders, [this.legendHover, this.s?.sel]);
  }

  private showTip(info: PickInfo | null, x: number, y: number): void {
    if (!info || !info.id) { this.tip.hidden = true; return; }
    const r = this.stage.getBoundingClientRect();
    this.tip.hidden = false;
    this.tip.textContent = nameOf(info.id);
    this.tip.style.transform = `translate(${Math.round(x - r.left + 14)}px, ${Math.round(y - r.top + 14)}px)`;
  }

  private showReadout(ras: THREE.Vector3 | null): void {
    if (!ras) return;
    clear(this.readout);
    this.readout.append(h('span', { class: 'k' }, this.s.region === 'ccj' ? 'From the tip of the dens' : 'From the L5 body centre'), ` x ${fmtMm(ras.x)}  y ${fmtMm(ras.y)}  z ${fmtMm(ras.z)} mm`);
  }

  private async copyLink(btn: HTMLElement): Promise<void> {
    try { await navigator.clipboard.writeText(location.href); btn.textContent = 'Link copied'; announce('Link to this view copied'); }
    catch { window.prompt('Copy this link', location.href); }
    setTimeout(() => { btn.textContent = 'Copy link'; }, 1600);
  }

  // ---------------------------------------------------------------- layers and cut
  private renderLayers(): void {
    const pane = this.tabs.layers;
    const s = this.s;
    if (!pane.childElementCount) {
      const rows = LAYERS.map(([k, label]) => h('div', { class: 'layer', 'data-layer': k },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e: Event) => this.update((st) => { st.layers[k]!.on = (e.target as HTMLInputElement).checked; }) }), label),
        h('label', { class: 'range' }, h('span', { class: 'vh' }, `${label} opacity`),
          h('input', { type: 'range', min: 0, max: 1, step: 0.05, oninput: (e: Event) => this.update((st) => { st.layers[k]!.opacity = parseFloat((e.target as HTMLInputElement).value); }) }))));
      pane.append(h('h3', {}, 'Layers'), ...rows,
        h('fieldset', { class: 'seg-field' }, h('legend', {}, 'Cut away a side'),
          ...([['none', 'Nothing'], ['L', 'Left half'], ['R', 'Right half']] as const).map(([v, label]) =>
            h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'spcut', value: v, onchange: () => this.update((st) => { st.cutSide = v; }) }), label))),
        h('p', { class: 'aside' }, 'Cutting away a side opens the spinal canal and the foramina in a midsagittal view.'));
    }
    const regionIds = REGION.get(s.region)?.structures ?? [];
    for (const [k] of LAYERS) {
      const row = pane.querySelector<HTMLElement>(`[data-layer="${k}"]`)!;
      // the neck's vessels and soft tissue are drawn in the cervical region only, discs not in the junction
      row.hidden = (k === 'vessels' || k === 'viscera' || k === 'discs') && !regionIds.some((id) => SP.get(id)?.layer === k);
      (row.querySelector('input[type=checkbox]') as HTMLInputElement).checked = s.layers[k]!.on;
      (row.querySelector('input[type=range]') as HTMLInputElement).value = String(s.layers[k]!.opacity);
    }
    pane.querySelectorAll<HTMLInputElement>('input[name=spcut]').forEach((r) => { r.checked = r.value === s.cutSide; });
  }

  // ---------------------------------------------------------------- keyboard
  /** The camera back to where this view opens (the toolbar's Reset view, key 0). */
  private resetView(): void {
    this.update((s) => { s.cam = { preset: null }; }, { camera: true });
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === '0') { this.resetView(); return true; }
    const k = e.key;
    const preset = PRESETS.find((p) => p[2] === k);
    if (preset) { this.update((s) => { s.cam = { preset: preset[0] }; }, { camera: true }); return true; }
    if (k === 'h' || k === 'H') { this.update((s) => { s.hemi = s.hemi === 'both' ? 'L' : s.hemi === 'L' ? 'R' : 'both'; }); return true; }
    if (k === 'm' || k === 'M') { this.measure.toggle(); return true; }
    if (k === 'n' || k === 'N') { this.update((s) => { s.labels = s.labels === 'hover' ? 'all' : s.labels === 'all' ? 'off' : 'hover'; }); return true; }
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      const lv = REGION.get(this.s.region)!.levels;
      if (!lv.length) return false;
      const i = this.s.level ? lv.indexOf(this.s.level) : (k === 'ArrowUp' ? lv.length : -1);
      const j = Math.max(0, Math.min(lv.length - 1, i + (k === 'ArrowUp' ? -1 : 1)));
      this.update((s) => { s.level = lv[j]; s.lesion = null; s.screw = null; s.approach = null; s.sel = null; s.cam = { preset: null }; }, { camera: true });
      return true;
    }
    if (k === 'Escape') {
      if (this.measure.on) { this.measure.toggle(); return true; }
      if (this.s.sel) { this.update((s) => { s.sel = null; }); return true; }
      if (this.s.lesion) { this.update((s) => { s.lesion = null; }); return true; }
      if (this.s.approach) { this.update((s) => { s.approach = null; }); return true; }
      if (this.s.level) { this.update((s) => { s.level = null; }, { camera: true }); return true; }
    }
    return false;
  }

  onShow(): void { this.viewer.invalidate(); }
}
