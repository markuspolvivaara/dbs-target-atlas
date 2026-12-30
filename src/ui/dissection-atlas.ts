import { geomOf, LM, SB } from '../skullbase';
import { SB_GROUP } from '../skullbase/groups';
import { legendRows } from '../skullbase/scene';
import { DISSECTION_APPROACH, DISSECTION_APPROACHES, DEFAULT_APPROACH, printRefIds, STATIONS, stepOf } from '../dissection';
import { boneOf, DX, DX_LM, dxKindOf } from '../dissection/bone';
import { CCJ, CCJ_ARTERY, CCJ_NOTE, RULE_NOTE } from '../dissection/ccj';
import { DISSECTION_REF } from '../dissection/references';
import { dissectionScene, idsOnSide, nextStageStep, TO_REMOVE_OUTLINE, toRemoveOf, type DissectionPlan } from '../dissection/scene';
import { encodeDissection, type DissectionState } from '../dissection/state';
import type { Approach, FigRef, RuleDrawn, Sentence, Step, StepOption } from '../dissection/types';
import { bindSwipe } from '../dissection/swipe';
import { ScreenAwake, type AwakeState } from '../dissection/wakelock';
import { Viewer, type PickInfo } from '../viewer/Viewer';
import { announce, h } from './h';
import { legendBox } from './legendbox';
import type { LegendGroup } from './textview';
import { tech } from './fold';
import { craniotomyHow, KIND_LABEL, KIND_PLURAL } from './skullbase-atlas';
import { bindSheetDrag, drawGizmo, keepFocus, layoutLabels, rovingToolbar, scrollHint, stageStatus, type LabelItem, viewButtons, viewFailed, watchOverlays } from './stage';
import { clear, eyeIcon } from './widgets';

type Update = (fn: (s: DissectionState) => void, opts?: { camera?: boolean }) => void;

const SIDE_NAME = { R: 'right', L: 'left' } as const;
/** the structures labelled at their point nearest the step's region (placeLabels) */
const LONG = new Set(['nerve', 'artery', 'vein']);
const STATION = { supine: 'Supine', prone: 'Prone' } as const;
const nameOf = (id: string) => SB.get(id)?.name ?? LM.get(id)?.name ?? CCJ.get(id)?.name ?? id;
const tokenOf = (id: string) => SB.get(id)?.colour.token ?? CCJ.get(id)?.colour.token ?? 'ctx';

/** The one line the table display says where the browser will not keep the screen awake. */
export const AWAKE_NOTE = 'This browser will not keep the screen on: set the screen to stay on yourself.';

/** What the "to be removed" note adds on a side whose steps' own view hides the outline under the bone round the
 * opening (Approach.toRemoveFromAbove). (The verifiers' V2 wording on batch 1, approved by the owner on 17 Dec 2026.) */
export const FROM_ABOVE_NOTE = 'On this side most of it lies under the bone below the opening in the step’s own view: it shows whole with Calvarium removed.';

/** The mark on a point this module locates on the CT itself (its card says how). */
export const LOCATED_NOTE = 'Located on this CT by rule: its place is approximate.';

/** The mark on a side's copy of a bone its stages cut: this model's bone, not drawn by rule (the review's MOD-2; since the brow
 * and the face come from a generic model, not all of it is this CT's: the owner's wording, 30 Dec 2026). */
export const COPY_NOTE = 'This model’s bone (this CT’s where the scan shows it, the fitted model’s elsewhere), divided into bones by the fitted model, with the bone this approach removes cut out of it.';

/** The mark on a piece of bone cut out by rule: a stage's piece, its "bone removed" twin, an outline-only piece. */
export const PIECE_NOTE = 'Cut out of this model’s bone by rule: its extent is illustrative.';

/** A card's mark for one of this module's own structures, by what it is (a guide keeps the rule-drawn one). */
const dxNote = (id: string): string => {
  const k = dxKindOf(id);
  return k === 'copy' ? COPY_NOTE : k === 'piece' ? PIECE_NOTE : RULE_NOTE;
};

/**
 * The skull base dissection's page: an approach's overview and its steps, one at a time, on the skull base model (v3)
 * with the shared viewer. The 3D view is planned from the step's data (src/dissection/scene.ts); the panel shows the
 * step's text with its sources, what the model does not show, and Previous / Next.
 */
export class DissectionAtlasPage {
  readonly el: HTMLElement;
  viewer!: Viewer<DissectionState, DissectionPlan>;
  private s!: DissectionState;
  private stage: HTMLElement;
  private panel: HTMLElement;
  private body = h('div', { class: 'pane dx-pane' });
  private tip = h('div', { class: 'tip', role: 'tooltip', hidden: true });
  private legend = h('ul', { class: 'legend3d' });
  private labels = h('div', { class: 'labels', 'aria-hidden': 'true' });
  private leaders = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private gizmo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private status = stageStatus(() => { void this.viewer.retryFailed(); });
  private sheetState: 'peek' | 'full' = 'peek';
  private lastKey = '';
  private lgGroups: LegendGroup[] = [];
  /** the "at the table" display: the step's text in large type, and the bar of Previous, the side and Next */
  private tblText = h('section', { class: 'dx-tbl-text', 'aria-label': 'Step, at the table', hidden: true, tabindex: -1 });
  private tblBar = h('nav', { class: 'dx-tbl-bar', 'aria-label': 'Steps and side, at the table', hidden: true });
  private awakeLine = h('p', { class: 'dx-awake', role: 'status', hidden: true });
  /** the approach on one printed page (shown only in print) */
  private printBox = h('section', { class: 'dx-print' });
  /** the screen kept on in the table display */
  private awake = new ScreenAwake((st) => this.showAwake(st));
  /** the table display is shown (the atlas page, with the link's t=1) */
  private tableOn = false;

  constructor(private update: Update) {
    this.stage = h('section', { class: 'stage', 'aria-label': '3D viewer' });
    this.panel = h('aside', { class: 'panel dx-panel', id: 'panel', tabindex: -1, 'aria-label': 'Steps', 'data-sheet': 'peek' });
    this.el = h('div', { class: 'atlas dissection' }, this.stage, this.panel, this.tblText, this.tblBar, this.printBox);
    this.buildStage();
    this.buildPanel();
    this.buildTable();
  }

  // ---------------------------------------------------------------- stage
  private buildStage(): void {
    const host = h('div', { class: 'viewer-host' });
    const toolbar = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'View' });
    // the side: always on the stage (the lab does the right side in the morning, the left in the afternoon)
    const sideGroup = h('div', { class: 'tgroup seg', role: 'group', 'aria-label': 'Side' },
      ...(['R', 'L'] as const).map((v) => h('button', {
        type: 'button', class: 'tbtn', 'data-hemi': v, 'aria-pressed': 'false', title: `${v === 'R' ? 'Right' : 'Left'} side (H switches)`, 'aria-label': `${v === 'R' ? 'Right' : 'Left'} side`,
        onclick: () => this.update((s) => { s.hemi = v; s.sel = null; s.cam = { preset: null }; }, { camera: true }),
      }, h('span', { class: 'long' }, v === 'R' ? 'Right' : 'Left'), h('span', { class: 'short', 'aria-hidden': 'true' }, v))));
    const display = h('div', { class: 'tgroup', role: 'group', 'aria-label': 'Display' },
      h('button', {
        type: 'button', class: 'tbtn', 'data-specimen': '', 'aria-pressed': 'false',
        title: 'Specimen display: the vault open, the brain, brainstem and cerebellum hidden (S)',
        onclick: () => this.update((s) => { s.specimen = !s.specimen; }),
      }, h('span', { class: 'long' }, 'Specimen'), h('span', { class: 'short', 'aria-hidden': 'true' }, 'Spec.')),
      // ("From inside" for the prone approaches, "From above" for the supine ones: its words are set by render)
      h('button', {
        type: 'button', class: 'tbtn', 'data-camera': 'inside',
        onclick: () => this.update((s) => { s.specimen = true; s.cam = { preset: 'aim' }; }, { camera: true }),
      }, h('span', { class: 'long' }), h('span', { class: 'short', 'aria-hidden': 'true' })),
      h('button', {
        type: 'button', class: 'tbtn', 'data-camera': 'step',
        title: 'The step’s own view (0)',
        onclick: () => this.resetView(),
      }, h('span', { class: 'long' }, 'Step view'), h('span', { class: 'short', 'aria-hidden': 'true' }, 'Step')));
    // the supine approaches' one view with the calvarium removed (the vault open, the brain hidden, the camera above, in
    // one tap); on the stage at the table too. The prone approaches keep "Specimen" and "From inside".
    const calvariumGroup = h('div', { class: 'tgroup dx-keep', role: 'group', 'aria-label': 'Calvarium', hidden: true }, h('button', {
      type: 'button', class: 'tbtn', 'data-calvarium': '', 'aria-pressed': 'false',
      title: 'Calvarium removed: the vault cut away, the brain hidden, looking down into the fossa on the side shown; tap again to return to the surgical view (S)',
      onclick: () => this.update((s) => { s.calvarium = !s.calvarium; s.specimen = false; s.cam = { preset: null }; }, { camera: true }),
    }, h('span', { class: 'long' }, 'Calvarium removed'), h('span', { class: 'short', 'aria-hidden': 'true' }, 'Calvarium')));
    const labelBtn = h('div', { class: 'tgroup' }, h('button', {
      type: 'button', class: 'tbtn', 'data-labels': '', 'aria-pressed': 'true', title: 'Name labels on or off (N)',
      onclick: () => this.update((s) => { s.labels = s.labels === 'off' ? 'all' : 'off'; }),
    }, 'Labels'));
    // the table display: one button, always first on the stage (in the table display the toolbar keeps only it, and the
    // view's reset and help)
    const tableGroup = h('div', { class: 'tgroup dx-keep' }, h('button', {
      type: 'button', class: 'tbtn dx-table-btn', 'data-table': '',
      onclick: () => this.setTable(!this.s.table),
    }));
    const view = viewButtons(() => this.resetView());
    view.classList.add('dx-keep');
    toolbar.append(tableGroup, sideGroup, calvariumGroup, display, labelBtn, view);
    this.gizmo.setAttribute('viewBox', '-40 -40 80 80');
    this.gizmo.setAttribute('class', 'gizmo');
    this.gizmo.setAttribute('aria-hidden', 'true');
    this.leaders.setAttribute('class', 'leaders');
    this.leaders.setAttribute('aria-hidden', 'true');
    const bottom = h('div', { class: 'stage-bottom' }, legendBox(this.legend, this.stage, () => this.viewer));
    this.stage.append(host, toolbar, this.leaders, this.labels, this.gizmo, bottom, this.tip, this.status.el);
    scrollHint(toolbar);
    // (at the table the arrows change the step, also after a click on the toolbar left the focus on it)
    rovingToolbar(toolbar, { arrows: () => !this.s?.table });
    this.viewer = new Viewer<DissectionState, DissectionPlan>(host, {
      hover: (info, x, y) => this.showTip(info, x, y),
      pick: (info) => { if (info.id && (info.kind === 'structure' || info.kind === 'marker')) this.update((s) => { s.sel = info.id; }); },
      readout: () => undefined,
      measure: () => undefined,
      cameraChanged: (pos, tgt) => this.update((s) => {
        s.cam = { preset: s.cam.preset, pos: [pos.x, pos.y, pos.z], tgt: [tgt.x, tgt.y, tgt.z] };
      }, { camera: false }),
      leadMoved: () => undefined,
      status: (t) => this.status.set(t),
      loadFailed: (names) => this.status.failed(names),
      lead: () => undefined,
      moving: (on) => this.stage.classList.toggle('moving', on),
      endoscope: () => undefined,
    }, dissectionScene);
    const origRender = this.viewer.renderer.render.bind(this.viewer.renderer);
    this.viewer.renderer.render = (sc, cam) => { origRender(sc, cam); this.placeLabels(); };
    watchOverlays(this.stage, () => this.viewer.invalidate());
  }

  private buildPanel(): void {
    const handle = h('button', {
      type: 'button', class: 'sheet-handle', 'aria-label': 'Expand or collapse panel', 'aria-expanded': 'false',
      onclick: () => this.setSheet(this.sheetState === 'peek' ? 'full' : 'peek'),
    }, h('span', { class: 'grip' }));
    bindSheetDrag(handle, (st) => this.setSheet(st));
    this.panel.append(handle, this.body);
  }

  private setSheet(st: 'peek' | 'full'): void {
    this.sheetState = st;
    this.panel.dataset.sheet = st;
    this.panel.querySelector('.sheet-handle')?.setAttribute('aria-expanded', String(st === 'full'));
  }

  // ---------------------------------------------------------------- render
  render(s: DissectionState, opts: { camera: boolean }): void {
    const prev = this.s;
    this.s = s;
    this.viewer.apply(s, { animateCamera: opts.camera }).then(() => this.renderLegend()).catch((e: unknown) => viewFailed(this.status, e));
    this.stage.querySelectorAll<HTMLButtonElement>('[data-hemi]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hemi === s.hemi)));
    this.stage.querySelector('[data-specimen]')?.setAttribute('aria-pressed', String(s.specimen));
    const aimBtn = this.stage.querySelector<HTMLButtonElement>('[data-camera="inside"]')!;
    aimBtn.toggleAttribute('data-active', s.cam.preset === 'aim');
    // (the supine approaches: one button, "Calvarium removed", in place of "Specimen" and "From above"; the prone ones
    // keep "Specimen" and "From inside")
    const supine = DISSECTION_APPROACH.get(s.approach)?.station === 'supine' && !s.entry;
    this.stage.querySelector<HTMLElement>('[data-calvarium]')!.parentElement!.hidden = !supine;
    this.stage.querySelector<HTMLElement>('[data-calvarium]')!.setAttribute('aria-pressed', String(s.calvarium));
    // (a step on the craniocervical model has no vault and no brain: neither the specimen display nor "From inside")
    const ccj = !s.entry && stepOf(s.approach, s.step)?.scene === 'ccj';
    this.stage.querySelector<HTMLElement>('[data-specimen]')!.hidden = supine || ccj;
    aimBtn.hidden = supine || ccj;
    aimBtn.dataset.aim = 'inside';
    aimBtn.title = 'From inside: the opening seen from within the open vault (turns the specimen display on)';
    aimBtn.querySelector('.long')!.textContent = 'From inside';
    aimBtn.querySelector('.short')!.textContent = 'Inside';
    this.stage.querySelector('[data-labels]')?.setAttribute('aria-pressed', String(s.labels !== 'off'));
    this.syncTable(s.table);
    const tbtn = this.stage.querySelector<HTMLButtonElement>('[data-table]')!;
    tbtn.textContent = s.table ? 'Read through' : 'At the table';
    tbtn.title = s.table ? 'Read through: the full text with its sources, the legend and the site’s menus (T)' : 'At the table: one step at a time in large type, big Previous and Next, the screen kept on (T)';
    const key = `${s.entry}|${s.approach}|${s.step}|${s.hemi}|${s.specimen}|${s.calvarium}|${s.sel}|${s.table}`;
    if (key !== this.lastKey || !prev) {
      const stepChanged = !prev || prev.step !== s.step || prev.approach !== s.approach || prev.entry !== s.entry;
      this.lastKey = key;
      // (the panel and the table's bar are drawn anew: the control that had the keyboard's focus takes it again)
      const used = this.focusedControl();
      this.renderPanel();
      this.renderTable();
      this.refocus(used);
      if (stepChanged) {
        this.body.scrollTop = 0; this.panel.scrollTop = 0; this.tblText.scrollTop = 0;
        if (prev) announce(this.heading(s));
      }
    }
  }

  /**
   * The control of the panel or the table's text or bar that has the keyboard's focus, by what it does (the step it
   * goes to, the side, the landmark it shows, the approach it opens), so that its twin in the panel drawn anew can take
   * the focus back (the review's MOD-4 and UI-8: focus fell back to the page after every Next).
   */
  private focusedControl(): { root: HTMLElement; sel: string; nav: boolean } | null {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) return null;
    for (const root of [this.body, this.tblBar, this.tblText]) {
      if (!root.contains(el)) continue;
      for (const attr of ['data-step', 'data-hemi', 'data-find', 'data-go', 'data-approach']) {
        const v = el.getAttribute(attr);
        if (v !== null) return { root, sel: `[${attr}="${CSS.escape(v)}"]`, nav: attr === 'data-step' && (v === 'prev' || v === 'next') };
      }
      return { root, sel: '', nav: false };
    }
    return null;
  }

  /** The focus back on the rebuilt twin of the control used; Previous for a Next that the last step disabled, and the
   * other way round; else the panel or the table's text itself, not the page. The panel is not scrolled to it (a new
   * step's text opens at its top). */
  private refocus(f: { root: HTMLElement; sel: string; nav: boolean } | null): void {
    if (!f || (document.activeElement instanceof HTMLElement && f.root.contains(document.activeElement))) return;
    const usable = (e: HTMLElement | null): e is HTMLElement => !!e && !(e as HTMLButtonElement).disabled && e.getClientRects().length > 0;
    const find = (sel: string) => (sel ? f.root.querySelector<HTMLElement>(sel) : null);
    let to: HTMLElement | null = find(f.sel);
    if (!usable(to) && f.nav) to = [find('[data-step="prev"]'), find('[data-step="next"]')].find(usable) ?? null;
    if (!usable(to)) to = f.root === this.body ? this.panel : f.root === this.tblText ? this.tblText : [...f.root.querySelectorAll<HTMLElement>('button')].find(usable) ?? null;
    to?.focus({ preventScroll: true });
  }

  /** what the page shows, in words: the approach, the step and the side */
  private heading(s: DissectionState): string {
    if (s.entry) return `The four approaches, ${SIDE_NAME[s.hemi === 'L' ? 'L' : 'R']} side`;
    const a = DISSECTION_APPROACH.get(s.approach)!;
    const st = stepOf(a.id, s.step);
    return `${a.name}, ${st ? `step ${st.n} of ${a.steps.length}: ${st.title}` : 'overview'}, ${SIDE_NAME[s.hemi === 'L' ? 'L' : 'R']} side`;
  }

  private go(step: number): void {
    this.update((s) => { s.entry = false; s.step = step; s.sel = null; s.cam = { preset: null }; }, { camera: true });
  }

  /** An approach's overview (or the entry page, with none). */
  private goApproach(id: string | null): void {
    this.update((s) => { s.entry = !id; if (id) s.approach = id; s.step = 0; s.sel = null; s.cam = { preset: null }; }, { camera: true });
  }

  private approachLink(a: Approach | null, text: string): HTMLElement {
    const href = encodeDissection({ ...this.s, entry: !a, approach: a?.id ?? this.s.approach, step: 0, sel: null, cam: { preset: null } });
    return h('a', { href, 'data-approach': a?.id ?? '', onclick: (e: Event) => { e.preventDefault(); this.goApproach(a?.id ?? null); } }, text);
  }

  /** The entry page: the four approaches by station, each with its steps' count and a link to its overview. */
  private entryCard(): HTMLElement {
    const sd = this.s.hemi === 'L' ? 'L' : 'R';
    return h('article', { class: 'card dx-step dx-entry', 'aria-labelledby': 'dx-title' },
      h('p', { class: 'eyebrow' }, `${DISSECTION_APPROACHES.length} approaches · ${SIDE_NAME[sd]} side`),
      h('h2', { id: 'dx-title' }, 'Approaches'),
      ...STATIONS.map((st) => h('section', { class: 'dx-station' },
        h('h3', {}, STATION[st]),
        h('ul', { class: 'dx-overview-list' }, ...DISSECTION_APPROACHES.filter((a) => a.station === st).map((a) => h('li', {},
          this.approachLink(a, a.name), h('p', { class: 'dx-landmarks' }, `${a.steps.length} steps`)))))));
  }

  /** The module's other pages at the top of the panel (shown on a phone, where the header's tabs have room for one or
   * two of the three: the review's UI-3). */
  private pagesLine(): HTMLElement {
    return h('p', { class: 'dx-pages' }, h('a', { href: '#/sources' }, 'Sources'), h('a', { href: '#/credits' }, 'Credits'));
  }

  private renderPanel(): void {
    const s = this.s;
    if (s.entry) {
      clear(this.body);
      this.body.append(h('div', { class: 'dx-top' }, this.pagesLine()), this.entryCard(), ...this.selectedCard());
      this.printBox.replaceChildren(...this.printEntry());
      return;
    }
    const a = DISSECTION_APPROACH.get(s.approach) ?? DISSECTION_APPROACH.get(DEFAULT_APPROACH)!;
    const step = stepOf(a.id, s.step);
    const nav = h('nav', { class: 'dx-steps', 'aria-label': 'Steps of the approach' },
      h('div', { class: 'dx-top' }, h('p', { class: 'dx-all' }, this.approachLink(null, 'All approaches')), this.pagesLine()),
      h('ol', {},
        h('li', {}, this.stepLink(a, 0, 'Overview')),
        ...a.steps.map((st) => h('li', {}, this.stepLink(a, st.n, `${st.n}. ${st.title}`)))));
    clear(this.body);
    this.body.append(nav, step ? this.stepCard(a, step) : this.overview(a), ...this.selectedCard());
    this.printBox.replaceChildren(...this.printSummary(a));
  }

  private stepLink(a: Approach, n: number, text: string): HTMLElement {
    const cur = this.s.step === n;
    const href = encodeDissection({ ...this.s, entry: false, approach: a.id, step: n, sel: null, cam: { preset: null } });
    return h('a', {
      href, class: 'dx-step-link', 'data-go': String(n), ...(cur ? { 'aria-current': 'step' } : {}),
      onclick: (e: Event) => { e.preventDefault(); this.go(n); },
    }, text);
  }

  /** A sentence with its sources and figures (the lab's own sentences have none and carry no mark). */
  private sentence(x: Sentence | StepOption): HTMLElement {
    const li = h('li', {}, x.text, ' ');
    li.append(refsWithFigs(x.refIds, x.fig ?? []));
    return li;
  }

  private sentences(list: Sentence[]): HTMLElement {
    return h('ul', { class: 'evidence dx-list' }, ...list.map((x) => this.sentence(x)));
  }

  private stepCard(a: Approach, step: Step, inTable = false): HTMLElement {
    const s = this.s;
    const sd = s.hemi === 'L' ? 'L' : 'R';
    const m = a.steps.length;
    const geom = geomOf(a.geom);
    const b = boneOf(a.id, sd);
    // (the pieces of bone the step names, on the side shown: how each is drawn on this model)
    const named = new Set(step.scene ? [] : step.find.flatMap((f) => idsOnSide(f.ids, sd, a, step)));
    const drawnHow = (b?.stages ?? []).filter((x) => (x.bone && named.has(x.bone)) || named.has(x.removed))
      .map((x) => (b?.shared && x.removed === geom?.removed && geom ? craniotomyHow(geom) : DX.get(x.bone ?? x.removed)?.derivation ?? ''))
      .concat((b?.outline ?? []).filter((o) => named.has(o.bone)).map((o) => DX.get(o.bone)?.derivation ?? '')).filter((x) => !!x);
    const specimenNote = step.specimenNote ?? (s.specimen && !step.scene ? a.specimenNote : undefined);
    const dl = h('dl', {},
      h('dt', {}, 'Do'), h('dd', {}, this.sentences(step.do)),
      h('dt', {}, 'Find'), h('dd', {}, this.findList(a, step)),
      step.limits.length ? [h('dt', {}, 'Limits'), h('dd', {}, this.sentences(step.limits))] : null,
      step.atRisk.length ? [h('dt', {}, 'At risk'), h('dd', {},
        h('p', {}, h('span', { class: 'dx-risk-swatch', 'aria-hidden': 'true' }), `${step.atRisk.map(nameOf).join(', ')}: drawn in the warning colour, also where bone covers them.`))] : null,
      ...this.toRemoveLine(a, step),
      step.ifMissing.length ? [h('dt', {}, 'If it is missing'), h('dd', {}, this.sentences(step.ifMissing))] : null,
      step.options.length ? [h('dt', {}, 'Optional'), h('dd', {}, h('ul', { class: 'evidence dx-list' }, ...step.options.map((o) => this.sentence(o))))] : null,
      step.endpoint?.length ? [h('dt', {}, 'Endpoint'), h('dd', {}, this.sentences(step.endpoint))] : null,
      specimenNote ? [h('dt', {}, 'Specimen'), h('dd', {}, this.sentences([specimenNote]))] : null,
      ...(step.drawn ?? []).map((d) => this.drawnBlock(d)),
      // "On this model": how the pieces of bone the step names are drawn, and what is measured of them (the skull base
      // module's own text for the craniotomy the right retrosigmoid shares with it); a piece named before the step that
      // takes it is still drawn as bone, hence "removes" (the review's CLI-5)
      step.bone !== 'before' && drawnHow.length
        ? tech('how-drawn', 'On this model: how the bone this approach removes is drawn', h('dd', {}, ...drawnHow.map((t) => h('p', {}, t)))) : null,
      h('dt', {}, 'Not shown'), h('dd', {}, h('ul', { class: 'dx-list' }, ...step.notShown.map((t) => h('li', {}, t)))));
    // (in the table display, the full step under its own title there: its text, sources and what is not shown)
    if (inTable) return h('div', { class: 'dx-step dx-tbl-full' }, dl);
    return h('article', { class: 'card dx-step', 'aria-labelledby': 'dx-title' },
      h('p', { class: 'eyebrow' }, `${STATION[a.station]} · ${a.name} · Step ${step.n} of ${m} · ${SIDE_NAME[sd]} side`),
      h('h2', { id: 'dx-title' }, step.title),
      this.modelNote(a, step, 'aside schematic-note'),
      dl,
      h('div', { class: 'tour-nav dx-nav' },
        h('button', { type: 'button', class: 'btn', 'data-step': 'prev', disabled: step.n <= 1, onclick: () => this.go(step.n - 1) }, 'Previous'),
        h('button', { type: 'button', class: 'btn', 'data-step': 'next', disabled: step.n >= m, onclick: () => this.go(step.n + 1) }, 'Next'),
        h('button', { type: 'button', class: 'linklike', 'data-step': 'overview', onclick: () => this.go(0) }, 'Overview')));
  }

  /** The line under a step's title: on the craniocervical model, that it is another person's CT. */
  private modelNote(_a: Approach, step: Step | undefined, cls: string): HTMLElement | null {
    return step?.scene === 'ccj' ? h('p', { class: `${cls} dx-ccj` }, CCJ_NOTE) : null;
  }

  /** What the step's model draws by rule: the skull base module's mark, its course with its sources, its width. */
  private drawnBlock(d: RuleDrawn): HTMLElement[] {
    return [h('dt', {}, 'Drawn by rule'), h('dd', { class: 'dx-drawn', 'data-drawn': d.id },
      h('p', {}, h('strong', {}, d.name), ' ', h('span', { class: 'aside schematic-note' }, RULE_NOTE)),
      this.sentences(d.course),
      h('p', { class: 'aside' }, d.width),
      ...(d.onModel ?? []).map((t) => h('p', {}, t)))];
  }

  /** Before the step that removes the next stage of bone: which step takes it, and that it is outlined. */
  private toRemoveLine(a: Approach, step: Step): HTMLElement[] {
    const p = this.toRemoveNote(a, step);
    return p ? [h('dt', {}, 'To be removed'), h('dd', {}, p)] : [];
  }

  private toRemoveNote(a: Approach, step: Step): HTMLElement | null {
    const sd = this.s.hemi === 'L' ? 'L' : 'R';
    if (!toRemoveOf(a, step, sd).length) return null;
    const by = nextStageStep(a, step)!;
    const text = (a.toRemoveNote?.[by.bone] ?? 'The bone that step {n} removes: outlined in this colour.').replace('{n}', String(by.n));
    // (where the steps' own view cannot show the outline honestly, the note says where it shows; not while the calvarium
    // is removed already, as the legend's row: the verifiers' R3 on batch 1)
    const above = !this.s.calvarium && a.toRemoveFromAbove?.includes(sd) ? ` ${FROM_ABOVE_NOTE}` : '';
    return h('p', { class: 'dx-remove' }, h('span', { class: 'dx-remove-swatch', 'aria-hidden': 'true' }), text + above);
  }

  /** The step's landmarks: each picks its structure or point on the side shown; those on no side here are said so. */
  private findList(a: Approach, step: Step): HTMLElement {
    const sd = this.s.hemi === 'L' ? 'L' : 'R';
    return h('ul', { class: 'dx-find' }, ...step.find.map((f) => {
      const ids = idsOnSide(f.ids, sd, a, step);
      if (!ids.length) return h('li', {}, f.label, ' ', h('span', { class: 'aside' }, `(not on the ${SIDE_NAME[sd]} side in this version)`));
      const sel = ids.includes(this.s.sel ?? '');
      return h('li', {}, h('button', {
        type: 'button', class: 'chip dx-find-btn', 'aria-pressed': String(sel), 'data-find': ids[0],
        title: `Show ${f.label} in the 3D view`,
        onclick: () => this.update((s) => { s.sel = sel ? null : ids[0]; }),
      }, f.label));
    }));
  }

  private overview(a: Approach): HTMLElement {
    const sd = this.s.hemi === 'L' ? 'L' : 'R';
    const ends = a.steps.flatMap((st) => st.endpoint ?? []);
    return h('article', { class: 'card dx-step dx-overview', 'aria-labelledby': 'dx-title' },
      h('p', { class: 'eyebrow' }, `${STATION[a.station]} · ${a.steps.length} steps · ${SIDE_NAME[sd]} side`),
      h('h2', { id: 'dx-title' }, a.name),
      h('ol', { class: 'dx-overview-list' }, ...a.steps.map((st) => h('li', {},
        h('a', { href: encodeDissection({ ...this.s, entry: false, step: st.n, sel: null, cam: { preset: null } }), 'data-go': String(st.n), onclick: (e: Event) => { e.preventDefault(); this.go(st.n); } }, st.title),
        h('p', { class: 'dx-landmarks' }, st.find.map((f) => f.label).join(' · '))))),
      ends.length ? h('dl', {}, h('dt', {}, 'Endpoint'), h('dd', {}, this.sentences(ends))) : null,
      h('p', { class: 'aside schematic-note' }, 'Illustrative: drawn by rule on one CT’s skull from the published descriptions, with a template brain; not planned for a patient.'),
      h('div', { class: 'tour-nav dx-nav' }, h('button', { type: 'button', class: 'btn', 'data-step': 'next', onclick: () => this.go(1) }, 'Start: step 1'),
        h('button', { type: 'button', class: 'linklike dx-print-btn', onclick: () => window.print() }, 'Print this approach on one page')));
  }

  /**
   * The approach on one printed page, from the same data: its steps with what to do, the landmarks, the limits and the
   * endpoint, each sentence with its sources as short labels (the lab's own sentences carry none), and the optional steps;
   * then the full citation of every paper a short label names. Shown only in print (the print styles hide the 3D view
   * and the rest of the page).
   */
  private printSummary(a: Approach): HTMLElement[] {
    const sd = this.s.hemi === 'L' ? 'L' : 'R';
    const short = (x: Sentence | StepOption): string => x.refIds.map((id) => DISSECTION_REF.get(id)?.shortLabel ?? id).join('; ');
    const lines = (label: string, list: (Sentence | StepOption)[]) => list.length ? h('p', { class: 'dx-pr-line' }, h('strong', {}, `${label}: `),
      ...list.flatMap((x, i) => [i ? ' ' : '', x.text, ...(x.refIds.length ? [' ', h('span', { class: 'dx-pr-src' }, `(${short(x)})`)] : [])])) : null;
    // (every paper a printed line names by its short label, the optional steps' too)
    const refs = printRefIds(a);
    return [
      h('h1', {}, `${a.name} · ${STATION[a.station]} · ${SIDE_NAME[sd]} side`),
      h('p', { class: 'dx-pr-note' }, 'Skull base dissection, Open Neuroanatomy Atlas. Teaching tool, not for surgical planning.'),
      h('ol', { class: 'dx-pr-steps' }, ...a.steps.map((st) => h('li', {},
        h('h2', {}, `${st.n}. ${st.title}`),
        lines('Do', st.do),
        h('p', { class: 'dx-pr-line' }, h('strong', {}, 'Find: '), st.find.map((f) => f.label).join(' · ')),
        lines('Limits', st.limits),
        lines('Optional', st.options),
        lines('Endpoint', st.endpoint ?? [])))),
      ...(refs.length ? [h('p', { class: 'dx-pr-refs' }, h('strong', {}, 'Sources: '), refs.map((id) => DISSECTION_REF.get(id)?.citation ?? id).join(' · '))] : [])];
  }

  /** The entry page on paper: the approaches by station, each with its steps (printing it gave a blank sheet: the
   * review's UI-6). */
  private printEntry(): HTMLElement[] {
    return [
      h('h1', {}, `Approaches · ${SIDE_NAME[this.s.hemi === 'L' ? 'L' : 'R']} side`),
      h('p', { class: 'dx-pr-note' }, 'Skull base dissection, Open Neuroanatomy Atlas. Teaching tool, not for surgical planning.'),
      ...STATIONS.flatMap((st) => [h('h2', { class: 'dx-pr-station' }, STATION[st]),
        h('ol', { class: 'dx-pr-steps' }, ...DISSECTION_APPROACHES.filter((a) => a.station === st).map((a) => h('li', {},
          h('h3', {}, `${a.name} (${a.steps.length} steps)`),
          h('p', { class: 'dx-pr-line' }, a.steps.map((x) => `${x.n}. ${x.title}`).join(' · ')))))])];
  }

  /** What was picked in the 3D view or the Find list: its name, and a link to it in the skull base atlas. */
  private selectedCard(): HTMLElement[] {
    const id = this.s.sel;
    const cc = id ? CCJ.get(id) : undefined;
    if (id && cc) {
      // (the craniocervical model: the Spine module's structures link to its junction view; the artery is this module's)
      return [h('section', { class: 'card sel dx-sel', 'aria-label': 'Selected' },
        h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => this.update((s) => { s.sel = null; }) }, '×'),
        h('p', { class: 'eyebrow' }, 'Selected'),
        h('h2', {}, cc.name),
        cc.schematic ? h('p', { class: 'aside schematic-note' }, id === CCJ_ARTERY ? RULE_NOTE : 'Schematic: drawn by rule on this CT’s bone.') : null,
        id === CCJ_ARTERY ? tech('how-drawn', 'How it is drawn', h('p', {}, cc.derivation))
          : h('p', {}, h('a', { href: `../spine/#/atlas?r=ccj&sel=${id}` }, 'Its card in the Spine module'), ' (the craniocervical junction: how it was made, sources).'))];
    }
    const dx = id ? DX.get(id) ?? DX_LM.get(id) : undefined;
    if (id && dx) {
      // (this module's own bone and points: how each is drawn or located, here; the skull base atlas has no card for them)
      const how = 'derivation' in dx ? dx.derivation : dx.how ?? '';
      return [h('section', { class: 'card sel dx-sel', 'aria-label': 'Selected' },
        h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => this.update((s) => { s.sel = null; }) }, '×'),
        h('p', { class: 'eyebrow' }, 'Selected'),
        h('h2', {}, nameOf(id)),
        h('p', { class: 'aside schematic-note' }, 'derivation' in dx ? dxNote(id) : LOCATED_NOTE),
        tech('how-drawn', 'derivation' in dx ? 'How it is drawn' : 'How it is located', h('p', {}, how)))];
    }
    if (!id || (!SB.has(id) && !LM.has(id))) return [];
    const a = DISSECTION_APPROACH.get(this.s.approach) ?? DISSECTION_APPROACH.get(DEFAULT_APPROACH)!;
    const href = `../skullbase/#/atlas?g=${SB_GROUP.has(a.view) ? a.view : 'floor'}&sel=${id}`;
    return [h('section', { class: 'card sel dx-sel', 'aria-label': 'Selected' },
      h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => this.update((s) => { s.sel = null; }) }, '×'),
      h('p', { class: 'eyebrow' }, 'Selected'),
      h('h2', {}, nameOf(id)),
      h('p', {}, h('a', { href }, 'Its card in the skull base atlas'), ' (definition, sources, how it was drawn).'))];
  }

  // ---------------------------------------------------------------- legend, labels
  private renderLegend(): void {
    keepFocus(this.legend, () => this.drawLegend());
  }

  legendGroups(): LegendGroup[] { return this.lgGroups; }

  private drawLegend(): void {
    const p = this.viewer.currentPlan();
    clear(this.legend);
    this.lgGroups = [];
    if (!p) return;
    const hidden = new Set(this.s.hidden);
    const row = (cls: string, token: string, text: string, ids: string[]) => {
      const off = ids.every((x) => hidden.has(x));
      return h('li', { class: off ? 'off' : '' },
        h('button', {
          type: 'button', class: 'eye', 'aria-pressed': String(!off), title: off ? 'Show' : 'Hide', 'aria-label': `${off ? 'Show' : 'Hide'} ${text}`,
          onclick: () => this.update((s) => { s.hidden = off ? s.hidden.filter((x) => !ids.includes(x)) : [...new Set([...s.hidden, ...ids])]; }),
        }, eyeIcon(!off)),
        h('span', { class: `sw ${cls}`, style: `--c: var(--c-${token})` }), h('span', { class: 'lg-text' }, text));
    };
    const bones = [...p.looks].filter(([id, l]) => l !== 'hidden' && (SB.get(id) ?? CCJ.get(id))?.type === 'bone').map(([id]) => id);
    if (bones.length) { this.legend.append(row('solid', 'sbBone', `Bones (${bones.length})`, bones)); this.lgGroups.push({ title: 'Bones', ids: bones }); }
    // the step's own: drawn in full (the rest of the view is dimmed)
    // (the next stage of bone has a row of its own, after the others: its outline, also while that is turned off)
    const rm = new Set(p.toRemoveRow ?? p.toRemove ?? []);
    // (the craniocervical model: its soft structures one row each, the step's own in full and the rest dimmed)
    const ccjSoft = [...p.looks].filter(([id, l]) => l !== 'hidden' && CCJ.get(id) && CCJ.get(id)!.type !== 'bone');
    for (const [id, l] of ccjSoft) {
      this.lgGroups.push({ title: nameOf(id), ids: [id] });
      this.legend.append(row(l === 'context' ? 'patch' : 'solid', l === 'context' ? 'ctx' : tokenOf(id), nameOf(id), [id]));
    }
    for (const row0 of legendRows(p, SB_GROUP.get(p.group))) {
      const ids = row0.ids.filter((x) => !rm.has(x)), listed = row0.listed.filter((x) => !rm.has(x));
      if (!listed.length) continue;
      const k = KIND_LABEL[row0.kind];
      this.lgGroups.push({ title: KIND_PLURAL[k] ?? k, ids: listed, also: ids });
      this.legend.append(row(k === 'Soft tissue' ? 'patch' : 'solid', tokenOf(listed[0]), `${KIND_PLURAL[k] ?? k} (${listed.length})`, ids));
    }
    const dimmed = [...p.looks].filter(([id, l]) => l === 'context' && SB.get(id) && SB.get(id)!.type !== 'bone').map(([id]) => id);
    if (dimmed.length) { this.legend.append(row('patch', 'ctx', `Dimmed: the rest of the view (${dimmed.length})`, dimmed)); this.lgGroups.push({ title: 'Dimmed', ids: dimmed }); }
    if (p.warn?.length) this.legend.append(row('solid', 'sbAtRisk', `At risk: warning colour (${p.warn.length})`, p.warn));
    // (its eye turns the outline off and on, never the piece of bone it outlines: that is the bone still drawn at this
    // step, the review's MOD-5)
    const fromAbove = !this.s.calvarium && !!DISSECTION_APPROACH.get(this.s.approach)?.toRemoveFromAbove?.includes(this.s.hemi === 'L' ? 'L' : 'R');
    if (rm.size) this.legend.append(row('outline', 'sbToRemove', `To be removed: outline (${rm.size})${fromAbove ? ', with Calvarium removed' : ''}`, [TO_REMOVE_OUTLINE]));
    if (p.markers.length) {
      this.legend.append(row('dot', 'ctx', `Landmarks (${p.markers.length})`, p.markers.map((m) => m.targetId)));
      this.lgGroups.push({ title: 'Landmarks', ids: p.markers.map((m) => m.targetId) });
    }
    if (this.s.hidden.length) this.legend.append(h('li', { class: 'lg-actions' }, h('button', { type: 'button', class: 'linklike', onclick: () => this.update((s) => { s.hidden = []; }) }, `Show all (${this.s.hidden.length} hidden)`)));
  }

  /** The step's landmarks named in the 3D view (the points and the structures drawn in full), and what is selected. */
  private placeLabels(): void {
    drawGizmo(this.gizmo, this.viewer.axesScreen());
    const p = this.viewer.currentPlan();
    const items: LabelItem[] = [];
    if (p && this.s && this.s.labels !== 'off') {
      const hidden = new Set(this.s.hidden);
      const a = DISSECTION_APPROACH.get(this.s.approach)!;
      const step = stepOf(a.id, this.s.step);
      const sd = this.s.hemi === 'L' ? 'L' : 'R';
      const have = new Set<string>();
      // (a nerve or vessel is labelled at its point nearest the region the step frames, not at its centroid: the facial
      // nerve's lies in the petrous bone, off its course in the cerebellopontine angle, the review's UI-10. On the
      // craniocervical steps the plan says which: the artery's centroid lies off the artery, C1's in its ring, the
      // verifiers' V3 on batch 1; and there at its nearest point the step's own view shows, not one hidden behind
      // another structure: the left artery's end in the dural sac, V3's follow-up)
      const ln = p.labelNear, aim = p.aim?.target;
      const near = (id: string) => (ln ? (ln.ids.includes(id) ? ln.at : undefined) : aim && LONG.has(SB.get(id)?.category ?? '') ? aim : undefined);
      const anchor = (id: string) => this.viewer.anchorFor(id, near(id), !!ln?.ids.includes(id));
      for (const f of step && !this.s.entry ? step.find : []) {
        const ids = idsOnSide(f.ids, sd, a, step).filter((id) => !hidden.has(id) && (LM.has(id) || (p.looks.get(id) ?? 'hidden') !== 'hidden'));
        const id = ids.find((x) => x === this.s.sel) ?? ids[0];
        if (!id || have.has(id)) continue;
        const at = anchor(id);
        if (!at) continue;
        have.add(id);
        // (a long name on two lines, never cut: the owner's names and their qualifiers in full, the review's UI-11)
        items.push({ id, text: f.label, ax: at.x, ay: at.y, cls: LM.has(id) ? 'mlabel' : 'slabel primary', wrap: true });
      }
      const sel = this.s.sel;
      if (sel && !have.has(sel)) {
        const at = anchor(sel);
        if (at) items.push({ id: sel, text: nameOf(sel), ax: at.x, ay: at.y, cls: LM.has(sel) ? 'mlabel' : 'slabel primary', wrap: true });
      }
    }
    layoutLabels(items, this.stage.clientWidth, this.stage.clientHeight, this.labels, this.leaders, [this.s?.sel]);
  }

  private showTip(info: PickInfo | null, x: number, y: number): void {
    if (!info) { this.tip.hidden = true; return; }
    const r = this.stage.getBoundingClientRect();
    this.tip.hidden = false;
    this.tip.textContent = info.name + (info.side && info.kind === 'structure' ? (info.side === 'L' ? ' (left)' : ' (right)') : '');
    this.tip.style.transform = `translate(${Math.round(x - r.left + 14)}px, ${Math.round(y - r.top + 14)}px)`;
  }

  private resetView(): void {
    this.update((s) => { s.cam = { preset: null }; }, { camera: true });
  }

  handleKey(e: KeyboardEvent): boolean {
    const k = e.key;
    // the table display: the arrows move between steps (they do not turn the 3D view there)
    if (this.s.table && (k === 'ArrowLeft' || k === 'ArrowRight')) { this.move(k === 'ArrowRight' ? 1 : -1); return true; }
    if (k === 't' || k === 'T') { this.setTable(!this.s.table); return true; }
    if (k === '0') { this.resetView(); return true; }
    if (k === 'h' || k === 'H') { this.update((s) => { s.hemi = s.hemi === 'L' ? 'R' : 'L'; s.sel = null; s.cam = { preset: null }; }, { camera: true }); return true; }
    if (k === 'n' || k === 'N') { this.update((s) => { s.labels = s.labels === 'off' ? 'all' : 'off'; }); return true; }
    if (k === 's' || k === 'S') {
      // (a step on the craniocervical model has neither display, and no button for one: the key does nothing there, so
      // that no display is turned on unseen, the review's MOD-8)
      if (!this.s.entry && stepOf(this.s.approach, this.s.step)?.scene === 'ccj') return false;
      // (the supine approaches: the calvarium removed, with its camera; the prone ones: the specimen display)
      const supine = !this.s.entry && DISSECTION_APPROACH.get(this.s.approach)?.station === 'supine';
      if (supine) this.update((s) => { s.calvarium = !s.calvarium; s.specimen = false; s.cam = { preset: null }; }, { camera: true });
      else this.update((s) => { s.specimen = !s.specimen; });
      return true;
    }
    if (k === 'Escape' && this.s.sel) { this.update((s) => { s.sel = null; }); return true; }
    return false;
  }

  onShow(): void { this.viewer.invalidate(); }

  // ---------------------------------------------------------------- at the table
  private buildTable(): void {
    bindSwipe(this.tblText, (d) => this.move(d));
  }

  private setTable(on: boolean): void {
    this.update((s) => { s.table = on; });
  }

  /** The previous (-1) or next (1) step, or the first from the overview; nothing past the ends (nor on the entry page). */
  private move(d: -1 | 1): void {
    if (this.s.entry) return;
    const a = DISSECTION_APPROACH.get(this.s.approach)!;
    const n = this.s.step + d;
    if (n < 0 || n > a.steps.length) return;
    this.go(n);
  }

  /** The page's look and the screen's wake lock follow the display (called by the frame on every render too: off on
   * another page). */
  syncTable(on: boolean): void {
    if (on === this.tableOn) return;
    this.tableOn = on;
    if (on) document.body.dataset.dxtable = '1';
    else delete document.body.dataset.dxtable;
    this.tblText.hidden = this.tblBar.hidden = !on;
    this.awake.set(on);
    this.viewer.invalidate();
  }

  private showAwake(st: AwakeState): void {
    const no = st === 'unavailable' || st === 'refused';
    this.awakeLine.hidden = !no;
    this.awakeLine.textContent = no ? AWAKE_NOTE : '';
    this.awakeLine.dataset.awake = st;
  }

  /** The step in large type: its title, what to do, its limits and, on the last step, its endpoint; the full step with
   * its sources one tap away; Previous, the side and Next at the screen's lower edge. */
  private renderTable(): void {
    if (!this.s.table) { clear(this.tblText); clear(this.tblBar); return; }
    const s = this.s;
    const a = DISSECTION_APPROACH.get(s.approach) ?? DISSECTION_APPROACH.get(DEFAULT_APPROACH)!;
    const step = stepOf(a.id, s.step);
    const sd = s.hemi === 'L' ? 'L' : 'R';
    const m = a.steps.length;
    const big = (title: string, list: Sentence[]) => list.length ? [h('h3', {}, title), h('ul', { class: 'dx-tbl-list' }, ...list.map((x) => h('li', {}, x.text)))] : [];
    // an option shows its paper as a short label (the table's text has no other marks)
    const optional = (list: StepOption[]) => list.length ? [h('h3', {}, 'Optional'), h('ul', { class: 'dx-tbl-list' }, ...list.map((o) => h('li', {}, o.text, ' ',
      h('span', { class: 'dx-tbl-src' }, `(${o.refIds.map((id) => DISSECTION_REF.get(id)?.shortLabel ?? id).join('; ')})`))))] : [];
    clear(this.tblText);
    if (s.entry) {
      // the entry page at the table: the approaches by station, as large links
      this.tblText.append(
        h('p', { class: 'eyebrow' }, `${DISSECTION_APPROACHES.length} approaches · ${SIDE_NAME[sd]} side`),
        h('h2', { class: 'dx-tbl-title' }, 'Approaches'), this.awakeLine,
        ...STATIONS.flatMap((st) => [h('h3', {}, STATION[st]), h('ol', { class: 'dx-tbl-list dx-tbl-overview' },
          ...DISSECTION_APPROACHES.filter((x) => x.station === st).map((x) => h('li', {}, h('button', { type: 'button', class: 'linklike', 'data-approach': x.id, onclick: () => this.goApproach(x.id) }, x.name))))]));
    } else this.tblText.append(
      h('p', { class: 'eyebrow' }, step ? `${a.name} · Step ${step.n} of ${m} · ${SIDE_NAME[sd]} side` : `${a.name} · ${m} steps · ${SIDE_NAME[sd]} side`),
      h('h2', { class: 'dx-tbl-title' }, step ? step.title : a.name),
      ...[this.modelNote(a, step, 'aside')].filter((x): x is HTMLElement => !!x),
      this.awakeLine,
      ...(step ? [
        ...big('Do', step.do),
        ...big('Limits', step.limits),
        ...optional(step.options),
        ...[this.toRemoveNote(a, step)].filter((x): x is HTMLElement => !!x),
        ...(step.n === m ? big('Endpoint', step.endpoint ?? []) : []),
        h('details', { class: 'dx-tbl-more' }, h('summary', {}, 'The full step: landmarks, sources, what is not shown'), this.stepCard(a, step, true)),
      ] : [h('ol', { class: 'dx-tbl-list dx-tbl-overview' }, ...a.steps.map((st) => h('li', {}, h('button', { type: 'button', class: 'linklike', 'data-go': String(st.n), onclick: () => this.go(st.n) }, st.title)))),
        h('p', {}, h('button', { type: 'button', class: 'linklike dx-tbl-all', onclick: () => this.goApproach(null) }, 'All approaches'))]));
    clear(this.tblBar);
    const sideBtn = (v: 'R' | 'L') => h('button', {
      type: 'button', class: 'dx-tbl-btn dx-tbl-side', 'data-hemi': v, 'aria-pressed': String(sd === v), 'aria-label': `${v === 'R' ? 'Right' : 'Left'} side`,
      onclick: () => this.update((x) => { x.hemi = v; x.sel = null; x.cam = { preset: null }; }, { camera: true }),
    }, v === 'R' ? 'Right' : 'Left');
    this.tblBar.append(
      h('button', { type: 'button', class: 'dx-tbl-btn', 'data-step': 'prev', disabled: s.step <= 0, onclick: () => this.move(-1) }, h('span', { 'aria-hidden': 'true' }, '‹ '), 'Previous'),
      h('div', { class: 'dx-tbl-sides', role: 'group', 'aria-label': 'Side' }, sideBtn('R'), sideBtn('L')),
      h('button', { type: 'button', class: 'dx-tbl-btn', 'data-step': 'next', disabled: s.entry || s.step >= m, onclick: () => this.move(1) }, 'Next', h('span', { 'aria-hidden': 'true' }, ' ›')));
  }
}

/** "(Rodriguez Rubio 2021, Fig. 7, Table 1; Sevgi 2026)": each paper linked, with the figures cited from it. */
export function refsWithFigs(ids: string[], figs: FigRef[]): DocumentFragment {
  const f = document.createDocumentFragment();
  if (!ids.length) return f;
  f.append('(');
  ids.forEach((id, i) => {
    const r = DISSECTION_REF.get(id);
    if (i) f.append('; ');
    if (!r) { f.append(id); return; }
    f.append(h('a', { class: 'src', href: r.url, target: '_blank', rel: 'noopener', title: r.citation }, r.shortLabel));
    const labels = figs.filter((x) => x.ref === id).map((x) => x.label);
    if (labels.length) f.append(`, ${labels.join(', ')}`);
  });
  f.append(')');
  return f;
}

