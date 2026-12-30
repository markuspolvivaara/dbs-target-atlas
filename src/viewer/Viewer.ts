import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import type { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { CameraPreset, ManifestStructure } from '../data/schema';
import type { Axis, ExtraLayerKey, Hemi, LayerKey } from '../state';
import { loadStructure, type LineAsset, type MeshAsset } from './assets';
import { Lead, contactCentres, trajectoryDir } from './lead';
import { applyLook, lineMaterial, LOOK_OPACITY, outlineMaskBit, outlineMaskMaterial, outlineMaterial, rimMaterial, solidMaterial, xrayMaterial, type Look, type MeshMaterials, type OutlineUniforms } from './materials';
import { onViewPrefs, viewPrefs } from './viewprefs';
import { geometryOf, RayGridCache, type RayHit } from './endoray';
import { fastRaycast } from './pickbvh';
import { Endoscope, type EndoMesh } from './endoscope';
import type { Catalog, SceneSource, ScenePlan, TractRole, ViewState } from './scene';
import { Slices } from './slices';

type Side = 'L' | 'R';
type Palette = Record<string, string>;

interface MeshItem { kind: 'mesh'; meta: ManifestStructure; nodes: Partial<Record<Side, THREE.Mesh>>; mats: MeshMaterials; look: Look; layer: LayerKey | ExtraLayerKey; surface: boolean; faded?: boolean;
  /** one node, R, lying across the midline: a midline structure kept whole, drawn whichever side is shown */
  midline?: boolean }
interface LineItem { kind: 'lines'; meta: ManifestStructure; nodes: Partial<Record<Side, LineSegments2>>; mat: LineMaterial; role: TractRole | null; centroid: Partial<Record<Side, THREE.Vector3>> }
type Item = MeshItem | LineItem;

export interface PickInfo {
  id: string | null; name: string; ras: THREE.Vector3; side: Side | null; kind: 'structure' | 'slice' | 'lead' | 'marker' | 'tool';
  /** seen through the endoscope: how far behind the ventricle's wall it lies (mm) */
  behindMm?: number;
  /** ... through the thin floor of the third ventricle */
  throughFloor?: boolean;
}

type V3t = [number, number, number];
/** An endoscope in the scene (RAS millimetres): where its tip is, which way it looks and which way is up on screen;
 * whether its view is the big one (the 3D view then an inset) or the inset; each structure's role (the ventricles'
 * walls, what lies in them, what lies behind the walls; null: not drawn) and colour in its view; the thin floor. */
export interface EndoscopeConfig {
  tip: V3t; dir: V3t; up: V3t;
  big: boolean;
  role(id: string, category: string | undefined): EndoMesh['role'] | null;
  /** a structure drawn with its own look in the endoscope's view */
  look?(id: string): EndoMesh['look'];
  /** a body under the wall shown as the wall bulging white over it, not drawn itself (and picked before what lies
   * around it): its meshes taken as spheres */
  bulge?(id: string): boolean;
  colour(id: string): string;
  /** RAS: the thin floor's middle, its front-to-back axis and half-length, its half-width side to side (mm) */
  floor: { centre: V3t; ap: V3t; radiusMm: number; radiusLatMm: number; lambdaMm: number } | null;
  /** meshes a tool draws (in the scene's frame) that the endoscope shows too, with an id and a name for picking (the
   * walls the drilling cuts) */
  extra?(): { id: string; name: string; mesh: EndoMesh }[];
  /** whether the tip is in the cavity, where the caller knows it better than rays to the walls can tell */
  inside?(): boolean;
  /** x-ray vision: structures (behind ones) drawn over the view whatever lies in front of them, in this colour (CSS) */
  xray?(id: string): string | null;
}

/** A tool that takes the left button over the 3D view (the view then turns with the right button, pans with it and
 * Shift): it is given the pointer's ray in the scene's own frame (RAS mm), or null when the pointer leaves. */
export interface PointerTool {
  hover(ray: THREE.Ray | null, e?: PointerEvent): void;
  down(ray: THREE.Ray, e?: PointerEvent): void;
  drag(ray: THREE.Ray, e?: PointerEvent): void;
  up(e?: PointerEvent): void;
  /** whether it takes this pointer (any button; without it, the left button everywhere): the rest goes to the view as
   * when no tool is set. `inEndoscope`: over the endoscope's view. */
  wants?(e: PointerEvent, inEndoscope: boolean): boolean;
  /** the wheel over the endoscope's view (the 3D view's zoom then does not get it) */
  wheel?(deltaY: number): void;
}

export interface ViewerEvents {
  hover(info: PickInfo | null, clientX: number, clientY: number): void;
  pick(info: PickInfo): void;
  readout(ras: THREE.Vector3 | null): void;
  measure(points: THREE.Vector3[]): void;
  cameraChanged(pos: THREE.Vector3, tgt: THREE.Vector3): void;
  leadMoved(depth: number): void;
  status(text: string | null): void;
  /** the structures of the view that could not be loaded changed (names; empty when all is well) */
  loadFailed?(names: string[]): void;
  lead(contacts: Record<Side, THREE.Vector3[]> | null): void;
  /** The camera starts / stops moving (orbit, pan, zoom or preset animation). */
  moving(active: boolean): void;
  /** the endoscope's tip went into or out of the ventricles (or that became known: the walls loaded) */
  endoscope?(inside: boolean): void;
}

const DEG = Math.PI / 180;
/** a layer the section's state does not have is drawn */
const SHOWN = { on: true, opacity: 1 };
/** the structure types drawn as meshes whenever a view's plan gives them a look (tracts and the DBS cortex have their own rules) */
const MESH_TYPES = new Set(['nucleus', 'target', 'bone', 'soft', 'surface', 'tube']);
const RAS_TO_WORLD = new THREE.Matrix4().makeRotationX(-Math.PI / 2); // (x, y, z) RAS -> (x, z, -y) three
/** in the endoscope's view, what lies this close behind a wall is what the pointer is on (it shows through) */
/** a tap this near a marker's centre selects the marker (CSS pixels; half a 44 px finger target) */
const TAP_MARKER_PX = 22;
/** a label anchored where its structure is seen (anchorFor's `seen`) has its structure under the whole dot and round
 * it: this far from the anchor every way (px; twice the dot's radius, ui/stage.ts layoutLabels), not on its edge */
const LABEL_SEEN_PX = 4;
/** the most points of a structure tried, nearest first, for one seen there (anchorFor's `seen`) */
const SEEN_TRIES = 4000;
/** a mesh drawn at or under this opacity is looked through when picking (the context and shell looks, a layer turned down) */
const SEE_THROUGH_OPACITY = 0.5;
/** the keyboard in the 3D view: a turn per key press, a move as a share of the camera's distance, a zoom step */
const KEY_TURN = Math.PI / 18, KEY_MOVE = 0.06, KEY_ZOOM = 1.15;
let viewers = 0;
const ENDO_PICK_BEHIND_MM = 3;
/** ... and through the thin floor of the third ventricle, this close: what lies under it can be named before it is opened */
const ENDO_PICK_FLOOR_MM = 14;

/** How long a lost WebGL context may take to come back before the stage offers a reload (ms). */
const CONTEXT_WAIT_MS = 5000;
/** a plan's structures at risk (ScenePlan.warn): the palette token of their warning style, and its halo's width (the
 * selection's is 2.4 times the outline's unit) */
const WARN_TOKEN = 'sbAtRisk';
const WARN_WIDTH = 3.6;
/** a plan's next stage of bone (ScenePlan.toRemove): the palette token of its outline, and the outline's width */
const REMOVE_TOKEN = 'sbToRemove';
const REMOVE_WIDTH = 3;
/** ... and how far nearer the camera its outline is depth-tested (mm): more than the bone it is cut flush from is thick
 * round it, so that the bone's own surface does not hide it, less than the distance to other bone in front of it, so
 * that the outline does not show through the skull (seen "from inside" the open vault, milestone 2's open item) */
const REMOVE_NEARER_MM = 15;

/** Shared 3D viewer. What to draw comes from the section's SceneSource (catalogue + planner). */
/** True when this browser can give the 3D viewer a WebGL context. */
export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** The WebGL renderer, or, where WebGL cannot start (disabled, blocked or lost), an inert stand-in with the same surface
 * the viewer uses, and a note in the stage: the rest of the page (cards, lists, sources, credits) works without it. */
/** Free the GPU buffers of an object taken out of the scene for good: the geometry and materials of every mesh, line
 * and point cloud under it (the markers, the measure and the overlays are made anew on each redraw). */
function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const g = o as THREE.Mesh | THREE.Line | THREE.Points;
    if (!('geometry' in g) || !g.geometry) return;
    g.geometry.dispose();
    for (const mt of [g.material].flat()) mt?.dispose();
  });
}

function makeRenderer(host: HTMLElement): THREE.WebGLRenderer {
  if (webglAvailable()) {
    try {
      // (a stencil buffer: the outline of a see-through selected structure is masked by its silhouette, see showSelection)
      return new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true, stencil: true });
    } catch { /* fall through to the stand-in */ }
  }
  const el = document.createElement('canvas');
  const note = document.createElement('div');
  note.className = 'no-webgl';
  note.setAttribute('role', 'note');
  note.textContent = 'The 3D view needs WebGL, which this browser could not start (it may be turned off, blocked or not supported). The lists, cards, sources and credits still work. Turning on hardware acceleration in the browser’s settings usually brings WebGL back.';
  host.appendChild(note);
  document.body.dataset.webgl = 'off';
  const noop = () => undefined;
  const stub = {
    domElement: el, autoClear: true, localClippingEnabled: false,
    setPixelRatio: noop, getPixelRatio: () => 1, setSize: noop, setViewport: noop, setScissor: noop, setScissorTest: noop,
    render: noop, clear: noop, dispose: noop, setClearColor: noop, setAnimationLoop: noop, compile: noop,
    // (what the endoscope views call: the audit's P1-17)
    getClearColor: (c: THREE.Color) => c.set(0xffffff), getClearAlpha: () => 1, setClearAlpha: noop,
    setRenderTarget: noop, getRenderTarget: () => null,
    getDrawingBufferSize: (v: THREE.Vector2) => v.set(1, 1),
  };
  return stub as unknown as THREE.WebGLRenderer;
}

export class Viewer<S extends ViewState = ViewState, P extends ScenePlan = ScenePlan> {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  /** All anatomy lives here, in MNI RAS millimetres. */
  readonly root = new THREE.Group();
  private items = new Map<string, Item>();
  private markerGroup = new THREE.Group();
  private measureGroup = new THREE.Group();
  /** objects a section draws itself (the spine's virtual screw); coloured by palette token, cut like the anatomy */
  private overlayGroup = new THREE.Group();
  /** a pointer tool's own objects, in the scene's frame (the tool adds, updates and disposes them) */
  readonly toolGroup = new THREE.Group();
  private tool: PointerTool | null = null;
  private toolDown = false;
  private leads: Record<Side, Lead> = { L: new Lead('L'), R: new Lead('R') };
  readonly slices: Slices;
  private palette: Palette = {};
  private ghost = new THREE.Color('#9aa5b1');
  private plan: P | null = null;
  private state: S | null = null;
  private needsRender = true;
  private anim: { t0: number; dur: number; p0: THREE.Vector3; p1: THREE.Vector3; t0v: THREE.Vector3; t1v: THREE.Vector3 } | null = null;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private hoverQueued = false;
  private lastPointer: PointerEvent | null = null;
  private measuring = false;
  private measurePts: THREE.Vector3[] = [];
  private drag: { side: Side; startDepth: number; axis2d: THREE.Vector2; pxPerMm: number; x: number; y: number } | null = null;
  private clipPlanes: THREE.Plane[] = [];
  private markerTargets = new Map<string, THREE.Vector3>();
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private disposed = false;
  private loadingCount = 0;
  /** loads under way, by structure id (a second request for the same structure waits for the first) */
  private pending = new Map<string, Promise<Item | null>>();
  /** of the loads started since the viewer was last idle: how many, and how many have ended (the status line's count) */
  private loadTotal = 0;
  private loadDone = 0;
  /** structures of the view whose file could not be loaded: id -> name, kept until a retry succeeds or the view changes */
  private failed = new Map<string, string>();
  /** the loads of the view applied last (the page waits for the first view's before it reports ready) */
  private applied: Promise<unknown> = Promise.resolve();
  private restyleQueued = false;
  private applySeq = 0;
  private moveTimer = 0;
  /** morph targets by name (a glTF mesh's extras.targetNames: the skull base's surgical shapes); an unnamed target 0
   * (the cortex's inflated surface) is '0' and follows inflate. Current values and running animations. */
  private morph: Record<string, number> = {};
  private morphAnim = new Map<string, { t0: number; from: number; to: number }>();
  /** colour of the inside of cortical surfaces, seen through cut-aways and hidden labels */
  private interior = { value: new THREE.Color('#7d858e') };
  /** the selected structure's look: a dark ring with a light halo outside it (reads on light and dark backgrounds and
   * on any structure's colour), and the x-ray of its covered parts in its own colour */
  private outlineU: OutlineUniforms = { uOutlinePx: { value: 1.5 }, uResolution: { value: new THREE.Vector2(1, 1) } };
  private selMats = {
    halo: outlineMaterial(new THREE.Color('#ffffff'), this.outlineU, 2.4),
    ring: outlineMaterial(new THREE.Color('#0b1620'), this.outlineU, 1),
    xray: xrayMaterial(),
  };
  /** the outlines drawn, one set per stencil bit (made when first needed): the masks (a see-through structure's
   * silhouette, a cut solid one's visible back faces) and the halo and ring drawn only outside them */
  private selMasked: { all: THREE.MeshBasicMaterial; back: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial; ring: THREE.MeshBasicMaterial }[] = [];
  /** the same for a see-through structure over the tracts (ScenePlan.veil) */
  private veilMasked: typeof this.selMasked = [];
  private selOverlays: THREE.Mesh[] = [];
  /** the x-rays of outlined structures after the first, each in its structure's own colour */
  private selXrays: THREE.MeshBasicMaterial[] = [];
  /** the warning style of a plan's structures at risk (ScenePlan.warn): a wider halo in the palette's warning colour
   * round the dark ring, and the x-ray of their covered parts in that colour (so that they show through bone) */
  private warnMats = { halo: outlineMaterial(new THREE.Color('#c2410c'), this.outlineU, WARN_WIDTH) };
  private warnMasked: { all: THREE.MeshBasicMaterial; back: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial; ring: THREE.MeshBasicMaterial }[] = [];
  /** the outline of a plan's next stage of bone (ScenePlan.toRemove), one per stencil bit: its silhouette marked, then a
   * band in the palette's "to be removed" colour round it, depth-tested REMOVE_NEARER_MM nearer the camera (the piece
   * lies flush in the bone it is cut from, whose surface would hide a plainly depth-tested outline) */
  private removeMasked: { all: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial }[] = [];
  /** a label's anchor on a structure nearest a place (anchorFor's `near`), by structure, side and place */
  private nearCache = new Map<string, THREE.Vector3>();
  /** a label's anchor on a structure nearest a place among the points the view framed last shows it at (anchorFor's
   * `seen`), by structure, side, place, view and stage size (null: none seen); emptied when what is drawn changes */
  private seenCache = new Map<string, THREE.Vector3 | null>();
  /** the preset framed last: whether it was framed wide (ScenePlan.wideRadius), and the camera's place and target it
   * gave (world); see reframeOnResize */
  private framed: { preset: CameraPreset; wide: boolean; pos: THREE.Vector3; tgt: THREE.Vector3 } | null = null;
  private unsubPrefs: () => void;
  private endo: Endoscope | null = null;
  private endoCfg: EndoscopeConfig | null = null;
  private endoInside = false;
  /** whether the tip's place must be found again (the pose, the shapes or the loaded meshes changed) */
  private endoDirty = true;
  /** the endoscope's rays: against the walls and what lies in the cavity (each frame), and against all it shows (picks) */
  private endoSeen = new RayGridCache();
  /** the names of the meshes a tool adds to the endoscope's view */
  private extraNames = new Map<string, string>();
  private endoPick = new RayGridCache();
  private endoColours = new Map<string, THREE.Color>();
  private endoReported = false;
  /** the angiogram view (vascular section): meshes whose geometry carries _arrival and _dwell (shares of the angiogram's
   * length) fade in as contrast reaches them and wash out after their dwell, drawn in one dark ink over a light ground
   * without depth (so vessels in front of each other add up, as on a radiograph); uT: the time, as a share */
  private dsa = { on: false, uOn: { value: 0 }, uT: { value: 0 }, uFade: { value: 0.03 }, uInk: { value: new THREE.Color('#121212') },
    ground: new THREE.Color('#d9d9d4'), themeGround: new THREE.Color('#ffffff') };

  private readonly cat;

  constructor(private host: HTMLElement, private ev: ViewerEvents, private source: SceneSource<S, P>) {
    this.cat = source.catalog;
    // (without WebGL the page still works: an inert renderer stands in, and the stage says why it is empty)
    this.renderer = makeRenderer(host);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.localClippingEnabled = true;
    host.appendChild(this.renderer.domElement);
    // an application to assistive technology: its keys reach the page (handleKey), and it says which they are
    this.renderer.domElement.setAttribute('role', 'application');
    this.renderer.domElement.setAttribute('aria-roledescription', '3D view');
    this.renderer.domElement.tabIndex = 0;
    const keys = document.createElement('span');
    keys.id = `view-keys-${++viewers}`;
    keys.className = 'vh';
    keys.textContent = 'Arrow keys turn the view; with Shift they move it; plus and minus zoom; 0 puts it back. The structures are listed in the legend and in the panel.';
    host.appendChild(keys);
    this.renderer.domElement.setAttribute('aria-describedby', keys.id);
    this.watchContext();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.5, 2000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    // (the glide after a drag is motion: off for readers who ask for reduced motion)
    this.controls.enableDamping = !this.reducedMotion;
    this.controls.dampingFactor = 0.12;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 15;
    this.controls.maxDistance = 900;
    // damping keeps the view drifting after release: the camera is reported at release and again where it comes to
    // rest, so that a link copied after a flick holds the view the reader sees
    let gliding = false;
    const report = () => this.ev.cameraChanged(this.toRas(this.camera.position), this.toRas(this.controls.target));
    const settle = () => {
      clearTimeout(this.moveTimer);
      this.moveTimer = window.setTimeout(() => {
        if (gliding) { gliding = false; report(); }
        this.ev.moving(false);
      }, 300);
    };
    this.controls.addEventListener('change', () => {
      this.invalidate();
      if (gliding) settle();
    });
    this.controls.addEventListener('end', () => {
      report();
      gliding = this.controls.enableDamping;
      settle();
    });
    this.controls.addEventListener('start', () => { gliding = false; clearTimeout(this.moveTimer); this.ev.moving(true); });

    this.root.matrixAutoUpdate = false;
    this.root.matrix.copy(RAS_TO_WORLD);
    this.root.updateMatrixWorld(true);
    this.scene.add(this.root);
    this.root.add(this.markerGroup, this.measureGroup, this.overlayGroup, this.toolGroup, this.leads.L.group, this.leads.R.group);
    this.slices = new Slices(this.cat.volumes, this.root, () => { this.ev.status(null); this.invalidate(); });
    this.root.add(this.slices.group);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x5a6470, 1.4);
    this.scene.add(hemi);
    const head = new THREE.DirectionalLight(0xffffff, 1.6);
    head.position.set(0.3, 0.6, 1);
    this.camera.add(head);
    this.scene.add(this.camera);
    // (a shift asked for since the last frame is taken as the scene is drawn: see setViewShift)
    this.scene.onBeforeRender = () => { if (this.drawnShift !== this.viewShift) this.applyViewShift(); };

    // (a section's plan may follow the setting too)
    this.unsubPrefs = onViewPrefs(() => { if (this.state) this.plan = this.source.plan(this.state); this.restyle(); });
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.bindPointer();
    this.loop();
  }

  // ---------------------------------------------------------------- a lost WebGL context
  /** A browser can take the WebGL context away (a tab long in the background, a driver reset, many 3D tabs) and give it
   * back later. three.js rebuilds its state on the restore event, but this viewer draws on demand, so nothing asked
   * for a frame and the stage stayed blank until the reader touched it; while the context was gone nothing said so.
   * Now: a note while it is lost, a frame as soon as it is back, and if it does not come back within
   * CONTEXT_WAIT_MS, the note offers to reload the page. */
  private lostNote: HTMLElement | null = null;
  private lostTimer = 0;
  private watchContext(): void {
    const el = this.renderer.domElement;
    el.addEventListener('webglcontextlost', () => {
      if (this.disposed || this.lostNote) return;
      const note = document.createElement('div');
      note.className = 'no-webgl webgl-lost';
      note.setAttribute('role', 'status');
      note.textContent = 'The 3D view was interrupted. Restoring it…';
      this.host.appendChild(note);
      this.lostNote = note;
      this.lostTimer = window.setTimeout(() => {
        if (this.lostNote !== note) return;
        const again = document.createElement('button');
        again.type = 'button';
        again.className = 'chip';
        again.textContent = 'Reload the page';
        again.addEventListener('click', () => window.location.reload());
        note.textContent = 'The 3D view was interrupted and has not come back. The lists, cards, sources and credits still work. ';
        note.appendChild(again);
      }, CONTEXT_WAIT_MS);
    });
    el.addEventListener('webglcontextrestored', () => {
      window.clearTimeout(this.lostTimer);
      this.lostNote?.remove();
      this.lostNote = null;
      if (this.disposed) return;
      this.resize();        // (the drawing buffer is new: sizes, the outline's resolution; it also asks for a frame)
    });
  }

  // ---------------------------------------------------------------- frame
  invalidate(): void { this.needsRender = true; }

  private loop = () => {
    if (this.disposed) return;
    requestAnimationFrame(this.loop);
    if (this.anim) {
      const k = Math.min(1, (performance.now() - this.anim.t0) / this.anim.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.camera.position.lerpVectors(this.anim.p0, this.anim.p1, e);
      this.controls.target.lerpVectors(this.anim.t0v, this.anim.t1v, e);
      if (k >= 1) { this.anim = null; this.ev.cameraChanged(this.toRas(this.camera.position), this.toRas(this.controls.target)); this.ev.moving(false); }
      this.needsRender = true;
    }
    for (const [name, a] of [...this.morphAnim]) {
      const k = Math.min(1, (performance.now() - a.t0) / 800);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.setMorph(name, a.from + (a.to - a.from) * e);
      if (k >= 1) this.morphAnim.delete(name);
    }
    if (this.controls.update()) this.needsRender = true;
    if (this.needsRender) {
      this.needsRender = false;
      if (this.endoCfg) this.renderEndoscope();
      else this.renderer.render(this.scene, this.camera);
    }
  };

  private viewShift = 0;
  /** the shift the camera's projection has: the one the picture on screen was drawn with (see setViewShift) */
  private drawnShift = 0;
  /**
   * Move the picture's centre `px` pixels to the right (0: centred), so that the model's middle sits in the middle
   * of what an overlay on the left (the legend) leaves free. The camera, its target and the link are unchanged; only
   * the projection is offset, so picking and the labels follow it.
   *
   * The camera takes the new shift when the scene is next drawn (the scene's onBeforeRender), not at once: the legend's
   * box asks for it between frames, as its rows change its width, and until the next frame the picture on screen and
   * its labels keep the shift they were drawn with, so a pick there (a hover, a click) goes by them too. Taken at once,
   * a pick in between went by a picture not yet drawn: on a slow machine a frame can take 0.4 s, and a pick at a label's
   * dot then gave what lay 8 px beside it (the craniocervical labels' check on pull request 97's CI).
   */
  setViewShift(px: number): void {
    const v = Math.round(px);
    if (v === this.viewShift) return;
    this.viewShift = v;
    this.invalidate();
  }

  private applyViewShift(): void {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.drawnShift = this.viewShift;
    // (not with an endoscope: the 3D view is then drawn in a rectangle of its own, with its own aspect)
    if (this.viewShift && !this.endoCfg) this.camera.setViewOffset(w, h, -this.viewShift, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.applyViewShift();
    this.reframeOnResize();
    for (const it of this.items.values()) if (it.kind === 'lines') it.mat.resolution.set(w, h);
    this.renderer.getDrawingBufferSize(this.outlineU.uResolution.value);
    this.outlineU.uOutlinePx.value = 1.5 * this.renderer.getPixelRatio();
    this.invalidate();
  }

  private toRas(world: THREE.Vector3): THREE.Vector3 { return this.root.worldToLocal(world.clone()); }
  private toWorld(ras: THREE.Vector3): THREE.Vector3 { return this.root.localToWorld(ras.clone()); }

  // ---------------------------------------------------------------- theme
  setTheme(palette: Palette, background: string, ghost: string): void {
    this.palette = palette;
    this.dsa.themeGround.set(background);
    this.scene.background = new THREE.Color(this.dsa.on ? this.dsa.ground : background);
    this.ghost.set(ghost);
    this.interior.value.set(palette.cortex ?? '#c4cbd3').multiplyScalar(0.62);
    this.leads.L.shaftMat.color.set(palette.electrode); this.leads.R.shaftMat.color.set(palette.electrode);
    if (this.plan) this.updateMarkers();
    this.recolourOverlay();
    this.restyle();
  }

  // ---------------------------------------------------------------- overlay
  /** Replace the section's own objects (in the scene's RAS millimetres). A mesh or line whose userData.token names a
   * palette token takes that colour, now and on theme changes. A mesh with userData.pick (a name) can be pointed at: its
   * hover tip says that name (PickInfo kind 'tool'); one with userData.drawn (an id) counts as drawn (shownIds). */
  setOverlay(objects: THREE.Object3D[]): void {
    // (lines too: the ventricles' catheter and endoscope draw THREE.Line overlays, the audit's P1-28)
    for (const c of [...this.overlayGroup.children]) { this.overlayGroup.remove(c); disposeTree(c); }
    for (const o of objects) this.overlayGroup.add(o);
    this.recolourOverlay();
    this.clipOverlay();
    this.invalidate();
  }

  private recolourOverlay(): void {
    this.overlayGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      const token = m.userData?.token as string | undefined;
      // (lines too: the ventricles' dashed catheter line kept three.js's white)
      if ((m.isMesh || (o as THREE.Line).isLine) && token && this.palette[token]) for (const mt of [m.material].flat()) (mt as THREE.MeshStandardMaterial).color?.set(this.palette[token]);
    });
    this.invalidate();
  }

  private clipOverlay(): void {
    this.overlayGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) for (const mt of [m.material].flat()) mt.clippingPlanes = this.clipPlanes;
    });
  }

  private colour(meta: ManifestStructure): THREE.Color {
    return new THREE.Color(this.palette[meta.colour.token] ?? meta.colour.light);
  }

  // ---------------------------------------------------------------- loading
  private ensure(id: string): Promise<Item | null> {
    const have = this.items.get(id);
    if (have) return Promise.resolve(have);
    const meta = this.cat.byId.get(id);
    if (!meta) return Promise.resolve(null);
    let p = this.pending.get(id);
    if (!p) {
      p = this.load(meta).finally(() => this.pending.delete(id));
      this.pending.set(id, p);
    }
    return p;
  }

  private async load(meta: ManifestStructure): Promise<Item | null> {
    this.loadingCount++;
    this.loadTotal++;
    this.reportLoading();
    try {
      const asset = await loadStructure(meta.file);
      const it = asset.kind === 'mesh' ? this.makeMeshItem(meta, asset) : this.makeLineItem(meta, asset);
      this.items.set(meta.id, it);
      this.endoDirty = true;
      if (this.failed.delete(meta.id)) this.reportFailed();
      // the scene builds up as its parts arrive
      this.queueRestyle();
      return it;
    } catch (e) {
      console.error(e);
      // said in the status line until a retry succeeds: a view with a part missing must not look complete
      this.failed.set(meta.id, meta.name);
      this.reportFailed();
      return null;
    } finally {
      this.loadingCount--;
      this.loadDone++;
      if (this.loadingCount === 0) { this.loadTotal = 0; this.loadDone = 0; }
      this.reportLoading();
    }
  }

  private reportLoading(): void {
    this.ev.status(!this.loadingCount ? null : this.loadTotal > 1 ? `Loading anatomy: ${this.loadDone} of ${this.loadTotal}` : 'Loading anatomy…');
  }

  private reportFailed(): void {
    this.ev.loadFailed?.([...this.failed.values()]);
  }

  /** The structures of the view that could not be loaded (ids). */
  failedIds(): string[] {
    return [...this.failed.keys()];
  }

  /** Try again to load what could not be loaded (the status line's Retry button). */
  async retryFailed(): Promise<void> {
    await Promise.all([...this.failed.keys()].map((id) => this.ensure(id)));
    this.restyle();
  }

  /** Redraw with what has arrived, once per frame at most. */
  private queueRestyle(): void {
    if (this.restyleQueued) return;
    this.restyleQueued = true;
    requestAnimationFrame(() => { this.restyleQueued = false; this.restyle(); });
  }

  private makeMeshItem(meta: ManifestStructure, a: MeshAsset): MeshItem {
    const c = this.colour(meta);
    const mats = { solid: solidMaterial(c), rim: rimMaterial(c) };
    const surface = meta.type === 'surface';
    // a tumour (skull base) cut at a section shows its inside in its own colour, darker, so the cut reads as solid; so
    // does a herniation view's moved copy (the tonsils cut by its sagittal section), drawn in that view only
    const cutShown = meta.category === 'tumour' || (!!meta.herniationView && meta.type !== 'tube');
    const nodes: MeshItem['nodes'] = {};
    for (const side of ['L', 'R'] as Side[]) {
      const m0 = a.sides[side];
      if (!m0) continue;
      // a file another structure already took (the skull base dissection's piece of bone and its "bone removed" twin load
      // one file): this one gets an object of its own, the geometry shared, so that each keeps its own look, visibility
      // and name when picked (one object for both: the one styled last decided how both were drawn, the review's MOD-1)
      const taken = typeof m0.userData.id === 'string' && m0.userData.id !== meta.id;
      const m = taken ? m0.clone(false) : m0;
      m.userData = { id: meta.id, side };
      m.visible = false;
      // cortical labels carry sulcal-depth shading as vertex colours and the inflated surface as morph target 0
      if (m.geometry.getAttribute('color')) mats.solid.vertexColors = true;
      if (m.geometry.getAttribute('_arrival')) this.dsaMaterial(mats.solid);
      // cut-away surfaces (insular view, hidden labels, clip planes) show their inside, in one flat colour so an
      // opening reads as a cut into the brain rather than a view through it
      if (cutShown && mats.solid.side !== THREE.DoubleSide) {
        mats.solid.side = THREE.DoubleSide;
        mats.solid.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <color_fragment>', '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb *= 0.72;');
        };
        mats.solid.customProgramCacheKey = () => 'solid-cut';
      } else if (surface && mats.solid.side !== THREE.DoubleSide) {
        mats.solid.side = THREE.DoubleSide;
        mats.solid.onBeforeCompile = (sh) => {
          sh.uniforms.uInterior = this.interior;
          sh.fragmentShader = sh.fragmentShader
            .replace('void main() {', 'uniform vec3 uInterior;\nvoid main() {')
            .replace('#include <color_fragment>', '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb = uInterior;');
        };
        mats.solid.customProgramCacheKey = () => 'cortex-interior';
      }
      for (const [name, i] of Object.entries(m.morphTargetDictionary ?? {})) if (m.morphTargetInfluences) m.morphTargetInfluences[i] = this.morph[name] ?? 0;
      // picked through a tree of its triangles, built the first time it is picked (pickbvh.ts)
      m.raycast = fastRaycast;
      nodes[side] = m;
      this.root.add(m);
    }
    // bone meshes share the 'nuclei' layer, soft-tissue meshes the 'cortex' layer and vessel / nerve tubes the
    // 'tracts' layer (skull-base section); cortical labels (cortex section) use the 'cortex' layer
    const layer: LayerKey | ExtraLayerKey = meta.layer ?? (meta.type === 'cortex' || meta.type === 'soft' || surface ? 'cortex'
      : meta.type === 'tube' ? 'tracts' : meta.type === 'target' ? 'targets' : 'nuclei');
    // (a midline structure kept whole in its R node, a sinus or the basilar artery: hidden with Side = Left until the
    // site audit's MC-17)
    let midline = false;
    if (nodes.R && !nodes.L) {
      const r = nodes.R;
      r.updateMatrix();
      r.geometry.computeBoundingBox();
      const b = r.geometry.boundingBox!.clone().applyMatrix4(r.matrix);
      midline = b.min.x < -1 && b.max.x > 1;
    }
    return { kind: 'mesh', meta, nodes, mats, look: 'hidden', layer, surface, midline };
  }

  /** The angiogram's fade on a mesh's material (see `dsa`): off, the material is as it was. */
  private dsaMaterial(m: THREE.MeshStandardMaterial): void {
    const u = this.dsa;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uDsaOn: u.uOn, uDsaT: u.uT, uDsaFade: u.uFade, uDsaInk: u.uInk });
      sh.vertexShader = sh.vertexShader
        .replace('void main() {', 'attribute float _arrival;\nattribute float _dwell;\nvarying float vArr;\nvarying float vDw;\nvoid main() {\n  vArr = _arrival; vDw = _dwell;');
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform float uDsaOn;\nuniform float uDsaT;\nuniform float uDsaFade;\nuniform vec3 uDsaInk;\nvarying float vArr;\nvarying float vDw;\nvoid main() {')
        .replace('#include <dithering_fragment>', /* glsl */ `#include <dithering_fragment>
  if (uDsaOn > 0.5) {
    float a = smoothstep(vArr, vArr + uDsaFade, uDsaT) * (1.0 - smoothstep(vArr + vDw, vArr + vDw + 4.0 * uDsaFade, uDsaT));
    if (a < 0.02) discard;
    float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
    gl_FragColor = vec4(uDsaInk, a * (0.18 + 0.55 * facing));
  }`);
    };
    m.customProgramCacheKey = () => 'dsa';
  }

  /** The angiogram view: on or off, and its time (s) of its length (s). */
  setDsa(on: boolean, tS: number, lengthS: number): void {
    const was = this.dsa.on;
    this.dsa.on = on;
    this.dsa.uOn.value = on ? 1 : 0;
    this.dsa.uT.value = tS / lengthS;
    this.dsa.uFade.value = 0.3 / lengthS;
    if (on !== was) {
      this.scene.background = new THREE.Color(on ? this.dsa.ground : this.dsa.themeGround);
      this.restyle();
    }
    this.invalidate();
  }

  /** Set the morph target of this name on every mesh that has it (0..1). */
  private setMorph(name: string, v: number): void {
    this.morph[name] = v;
    this.endoDirty = true;
    for (const it of this.items.values()) {
      if (it.kind !== 'mesh') continue;
      for (const m of Object.values(it.nodes)) {
        const i = m?.morphTargetDictionary?.[name];
        if (i !== undefined && m?.morphTargetInfluences) m.morphTargetInfluences[i] = v;
      }
    }
    this.needsRender = true;
  }

  /** Swap a surface's index between all faces and the faces left after removing the opercula (flagged per vertex). */
  private setOpercula(m: THREE.Mesh, cut: boolean): void {
    const g = m.geometry;
    const u = m.userData as { fullIndex?: THREE.BufferAttribute; cutIndex?: THREE.BufferAttribute };
    if (!u.fullIndex) {
      const oper = g.getAttribute('_oper');
      const idx = g.getIndex();
      if (!oper || !idx) return;
      u.fullIndex = idx;
      const keep: number[] = [];
      for (let f = 0; f < idx.count; f += 3) {
        let n = 0;
        for (let k = 0; k < 3; k++) if (oper.getX(idx.getX(f + k)) > 0.5) n++;
        if (n === 0) keep.push(idx.getX(f), idx.getX(f + 1), idx.getX(f + 2));
      }
      u.cutIndex = new THREE.BufferAttribute(new Uint32Array(keep), 1);
    }
    const want = cut ? u.cutIndex! : u.fullIndex;
    if (g.getIndex() !== want) g.setIndex(want);
  }

  private makeLineItem(meta: ManifestStructure, a: LineAsset): LineItem {
    const mat = lineMaterial(this.colour(meta), 1.6, false);
    mat.resolution.set(this.host.clientWidth, this.host.clientHeight);
    const nodes: LineItem['nodes'] = {};
    for (const side of ['L', 'R'] as Side[]) {
      const g = a.sides[side];
      if (!g) continue;
      const l = new LineSegments2(g, mat);
      l.userData = { id: meta.id, side };
      l.visible = false;
      nodes[side] = l;
      this.root.add(l);
    }
    return { kind: 'lines', meta, nodes, mat, role: null, centroid: a.centroid };
  }

  /** Resolves when the structures of the view applied last have arrived (or failed): the page's first view is then
   * complete. Nothing is loaded here: a view loads what it draws (see apply), not the section's whole catalogue. */
  async preload(): Promise<void> {
    await this.applied;
    this.restyle();
  }

  /** The mesh structures a plan draws: every one whose look is not hidden (a cortical surface without a look is drawn
   * muted). Layers and the legend's eyes are not counted, so switching them on shows the structure at once. */
  private drawn(p: P): string[] {
    const out: string[] = [];
    for (const m of this.cat.structures) {
      if (!MESH_TYPES.has(m.type)) continue;
      if ((p.looks.get(m.id) ?? (m.type === 'surface' ? 'muted' : 'hidden')) !== 'hidden') out.push(m.id);
    }
    return out;
  }

  // ---------------------------------------------------------------- state
  async apply(s: S, opts: { animateCamera: boolean }): Promise<void> {
    const seq = ++this.applySeq;
    const prev = this.state;
    this.state = structuredClone(s);
    const planChanged = !prev || this.source.planKey(prev) !== this.source.planKey(s);
    if (planChanged) this.plan = this.source.plan(s);
    const p = this.plan!;
    const focusMeta = s.sel ? this.cat.byId.get(s.sel) : undefined;
    const needed = [...new Set([
      // what the view draws, and nothing else of the catalogue
      ...this.drawn(p),
      ...[...p.tracts.keys()],
      // (a next stage of bone is outlined even while its piece is not drawn: ScenePlan.toRemove)
      ...(p.toRemove ?? []),
      // a structure selected from the index or legend is shown even if the view does not include it
      ...(focusMeta ? [focusMeta.id] : []),
      ...(s.layers.cortex.on && p.parcels.size ? ['cortex', ...p.parcels.keys()] : []),
      ...(s.layers.cortex.on && !p.parcels.size && (p.cortex || this.items.has('cortex')) ? ['cortex'] : []),
    ])];
    // what could not be loaded for an earlier view and is not part of this one is no longer missing
    const stale = [...this.failed.keys()].filter((id) => !needed.includes(id));
    if (stale.length) { for (const id of stale) this.failed.delete(id); this.reportFailed(); }
    const loads = Promise.all(needed.map((id) => this.ensure(id)));
    this.applied = loads;
    // the view is set up at once with what is already here; the rest is drawn as it arrives (ensure)
    this.updateMarkers();
    this.updateClip();
    this.restyle();
    this.updateLead();
    for (const f of this.applyListeners) f(this.state);
    const initial = !prev;
    const want: Record<string, number> = { '0': s.inflate ?? 0, ...(s.morphs ?? {}) };
    for (const name of Object.keys(this.morph)) if (!(name in want)) want[name] = 0;
    for (const [name, to] of Object.entries(want)) {
      const cur = this.morph[name] ?? 0;
      if (to === (this.morphAnim.get(name)?.to ?? cur)) continue;
      // a slider's small steps follow at once; a toggle (pial / inflated, open / closed) animates
      if (initial || this.reducedMotion || Math.abs(to - cur) <= 0.15) { this.morphAnim.delete(name); this.setMorph(name, to); }
      else this.morphAnim.set(name, { t0: performance.now(), from: cur, to });
    }
    if (s.cam.pos && s.cam.tgt && (initial || opts.animateCamera)) {
      this.setCamera(new THREE.Vector3(...s.cam.pos), new THREE.Vector3(...s.cam.tgt), !initial);
    } else if (opts.animateCamera || (planChanged && !s.cam.pos) || (prev && prev.hemi !== s.hemi && !s.cam.pos)) {
      this.goPreset(s.cam.preset ?? p.camera, !initial && opts.animateCamera);
    } else if (planChanged) this.reframeOnResize();
    this.renderer.domElement.setAttribute('aria-label', this.describe());
    this.invalidate();
    await loads;
    if (seq !== this.applySeq) return; // superseded while loading
    this.restyle();
    this.renderer.domElement.setAttribute('aria-label', this.describe());
  }

  /** the structures pointed at from the page (setPointed); null: none, [] a sign with nothing drawn */
  private pointed: string[] | null = null;

  /** Light these structures as a selected one is and fade the rest, whatever the viewer's setting, while the page points at
   * them (a row of a brainstem syndrome's table); null: as before. What the plan outlines and a see-through shell round the
   * rest are never faded. Nothing is selected or loaded, and the plan and the camera stay as they are. */
  setPointed(ids: string[] | null): void {
    if ((ids?.join() ?? null) === (this.pointed?.join() ?? null)) return;
    this.pointed = ids ? [...ids] : null;
    this.restyle();
  }

  /** Outline these mesh structures (the selected one, or a plan's) and show their covered parts through what covers
   * them (children of their meshes sharing their geometry and morph targets, so they follow the shapes and visibility;
   * not pickable). */
  private showSelection(ids: string[], warn: string[] = [], remove: string[] = []): void {
    for (const o of this.selOverlays) o.removeFromParent();
    this.selOverlays = [];
    for (const m of this.selXrays) m.dispose();
    this.selXrays = [];
    for (const m of Object.values(this.selMats)) m.clippingPlanes = this.clipPlanes;
    // the warning style's colour, from the theme's palette (a plan's structures at risk, ScenePlan.warn)
    const warnColour = new THREE.Color(this.palette[WARN_TOKEN] ?? '#c2410c');
    this.warnMats.halo.color.copy(warnColour);
    this.warnMats.halo.clippingPlanes = this.clipPlanes;
    let masked = 0;
    const outline = (id: string, first: boolean, atRisk: boolean) => {
      const it = this.items.get(id);
      if (!it || it.kind !== 'mesh') return;
      let xray = this.selMats.xray;
      if (!first || atRisk) { xray = xray.clone(); xray.clippingPlanes = this.clipPlanes; this.selXrays.push(xray); }
      // (a structure at risk shows through what covers it in the warning colour; a selected one in its own)
      xray.color.copy(atRisk ? warnColour : this.colour(it.meta));
      // the outline's far side shows wherever nothing of the structure stands in front of it: over the whole silhouette
      // of a see-through structure (it writes no depth), and in the opening of a solid one that a cut (a clipping plane)
      // opens. There the outline is drawn only outside a mask in the stencil buffer, marked first (order 6): the
      // see-through structure's silhouette, or where the cut solid's own back faces are what is seen. An uncut solid
      // keeps the plain outline: its back faces are hidden but for stray edge samples at its silhouette and the seams
      // of its halves, which a mask would also take out of the outline, changing its rim by a few pixels.
      const see = Object.values(it.nodes).some((n) => n && [n.material].flat().some((m) => m.transparent));
      let set: { mask: THREE.MeshBasicMaterial | null; halo: THREE.MeshBasicMaterial; ring: THREE.MeshBasicMaterial } = { mask: null, halo: atRisk ? this.warnMats.halo : this.selMats.halo, ring: this.selMats.ring };
      if (see || this.clipPlanes.length) {
        const i = masked++ % 8, bit = outlineMaskBit(i);
        // (over the tracts, which are drawn after what is opaque: its outline must be drawn after them)
        const over = !atRisk && !!this.plan?.veil?.has(id);
        const cache = atRisk ? this.warnMasked : over ? this.veilMasked : this.selMasked;
        const sets = (cache[i] ??= {
          all: outlineMaskMaterial(bit, 'all'),
          back: outlineMaskMaterial(bit, 'back'),
          halo: outlineMaterial(atRisk ? warnColour : this.selMats.halo.color, this.outlineU, atRisk ? WARN_WIDTH : 2.4, bit),
          ring: outlineMaterial(this.selMats.ring.color, this.outlineU, 1, bit),
        });
        if (atRisk) sets.halo.color.copy(warnColour);
        if (over) { sets.halo.transparent = sets.ring.transparent = true; sets.halo.color.copy(this.selMats.halo.color); sets.ring.color.copy(this.selMats.ring.color); }
        for (const m of Object.values(sets)) m.clippingPlanes = this.clipPlanes;
        set = { mask: see ? sets.all : sets.back, halo: sets.halo, ring: sets.ring };
      }
      for (const node of Object.values(it.nodes)) {
        if (!node) continue;
        const layers: [THREE.Material, number][] = [...(set.mask ? [[set.mask, 6] as [THREE.Material, number]] : []), [set.halo, 7], [set.ring, 8], [xray, 9]];
        for (const [mat, order] of layers) {
          const o = new THREE.Mesh(node.geometry, mat);
          o.morphTargetInfluences = node.morphTargetInfluences;
          o.morphTargetDictionary = node.morphTargetDictionary;
          o.renderOrder = order;
          o.raycast = () => {};
          node.add(o);
          this.selOverlays.push(o);
        }
      }
    };
    // (a structure at risk keeps its warning style when it is also one of the plan's outlined ones)
    ids.filter((id) => !warn.includes(id)).forEach((id, i) => outline(id, i === 0, false));
    for (const id of warn) outline(id, false, true);
    // the next stage of bone: a band round its silhouette in its own colour (no x-ray: it is part of the bone's surface).
    // Its overlays stand beside its mesh, not in it, so that they are drawn when the piece itself is not (its bone drawn
    // whole); on the sides the view shows.
    const removeColour = new THREE.Color(this.palette[REMOVE_TOKEN] ?? '#b81476');
    for (const id of remove) {
      const it = this.items.get(id);
      if (!it || it.kind !== 'mesh') continue;
      const i = masked++ % 8, bit = outlineMaskBit(i);
      const set = (this.removeMasked[i] ??= { all: outlineMaskMaterial(bit, 'all'), halo: outlineMaterial(removeColour, this.outlineU, REMOVE_WIDTH, bit, REMOVE_NEARER_MM) });
      set.halo.color.copy(removeColour);
      // (a plan whose piece lies deeper under the bone in front of it, in its own view, gives a longer reach)
      (set.halo.userData.uNearer as { value: number }).value = this.plan?.toRemoveReachMm ?? REMOVE_NEARER_MM;
      for (const m of Object.values(set)) m.clippingPlanes = this.clipPlanes;
      for (const [side, node] of Object.entries(it.nodes) as [Side, THREE.Mesh | undefined][]) {
        if (!node?.parent || !this.sideVisible(side)) continue;
        node.updateMatrix();
        for (const [mat, order] of [[set.all, 6], [set.halo, 7]] as [THREE.Material, number][]) {
          const o = new THREE.Mesh(node.geometry, mat);
          o.morphTargetInfluences = node.morphTargetInfluences;
          o.morphTargetDictionary = node.morphTargetDictionary;
          o.matrixAutoUpdate = false;
          o.matrix.copy(node.matrix);
          o.renderOrder = order;
          o.raycast = () => {};
          node.parent.add(o);
          this.selOverlays.push(o);
        }
      }
    }
  }

  private sideVisible(side: Side): boolean {
    const h: Hemi = this.state?.hemi ?? 'both';
    return h === 'both' || h === side;
  }

  /** Visible and not on the half removed by the left/right cut (markers and labels are not clipped by geometry). */
  private sideShown(side: Side): boolean {
    return this.sideVisible(side) && this.state?.cutSide !== side;
  }

  private restyle(): void {
    // (what is drawn, and so what a label's anchor is seen at, may change here: anchorFor's `seen`)
    this.seenCache.clear();
    if (!this.state || !this.plan) return;
    const s = this.state, p = this.plan;
    const hidden = new Set(s.hidden);
    // focus: a selected structure (not a marker) is emphasised: outlined and shown through what covers it, and, if the
    // viewer's setting asks for it, everything else fades back
    const focus = s.sel && this.cat.byId.has(s.sel) && s.sel !== 'cortex' ? s.sel : null;
    // (with what is drawn as one structure with it: a skull base tumour view's moved copy and its part's other half)
    // (what the page points at takes the selection's place while it does: setPointed)
    const pointed = this.pointed?.length ? this.pointed : null;
    const focusSet = new Set(pointed ?? (focus ? [focus, ...(p.together?.get(focus) ?? [])] : []));
    const fade = !!pointed || viewPrefs().fadeOthers;
    const focusOn = !!pointed || !!focus;
    // a selected tract fades the other tracts back whatever the setting: a tract cannot be outlined or shown through
    // the tracts that cover it, as a mesh is, and tracts are drawn running through one another
    const fadeTracts = fade || (!pointed && !!focus && this.cat.byId.get(focus)?.type === 'tract');
    for (const it of this.items.values()) {
      if (it.kind === 'mesh' && it.surface) {
        // cortical labels stay opaque: a selection mutes the others instead of fading them
        let look: Look = p.looks.get(it.meta.id) ?? 'muted';
        const focused = focusSet.has(it.meta.id);
        if (focused) look = 'primary';
        else if (fade && focusOn && look === 'primary') look = 'muted';
        if (hidden.has(it.meta.id)) look = 'hidden';
        const layer = s.layers[it.layer] ?? SHOWN;
        const op = (layer.on ? layer.opacity : 0) * (s.opacity?.[it.meta.id] ?? 1);
        const hex = p.colours?.get(it.meta.id);
        const tok = p.tokens?.get(it.meta.id);
        const c = hex ? new THREE.Color(hex) : tok && this.palette[tok] ? new THREE.Color(this.palette[tok]) : this.colour(it.meta);
        const neutral = new THREE.Color(this.palette.cortex ?? '#c4cbd3');
        // see-through surfaces (a plan's surfaceOpacity): the coloured ones fade by it, and all are drawn front faces
        // only, so that what lies beneath shows rather than the surfaces' insides
        const see = p.surfaceOpacity ?? 1;
        const side3 = see < 1 ? THREE.FrontSide : THREE.DoubleSide;
        if (it.mats.solid.side !== side3) it.mats.solid.side = side3;
        for (const side of ['L', 'R'] as Side[]) {
          const m = it.nodes[side];
          if (!m) continue;
          applyLook(m, it.mats, look, look === 'ghost' || focused ? op : op * see, neutral, c);
          // (drawn after the tracts, at order 4, so that a see-through area veils the tracts beneath it rather than the
          // tracts being drawn over it)
          if (see < 1 && look === 'primary' && !focused) m.renderOrder = 5;
          this.setOpercula(m, !!p.cutOpercula);
          if (!this.sideVisible(side)) m.visible = false;
        }
        it.look = look;
        it.mats.solid.emissive.copy(focused ? c.clone().multiplyScalar(0.35) : new THREE.Color(0x000000));
        it.mats.solid.clippingPlanes = this.clipPlanes;
      } else if (it.kind === 'mesh') {
        let look: Look = 'hidden';
        if (it.meta.type !== 'cortex') look = p.looks.get(it.meta.id) ?? 'hidden';
        else if (it.meta.id === 'cortex') look = 'ghost';
        else if (it.meta.type === 'cortex') look = p.parcels.has(it.meta.id) ? 'context' : 'hidden';
        const layer = s.layers[it.layer] ?? SHOWN;
        let op = layer.on ? layer.opacity : 0;
        const focused = focusSet.has(it.meta.id);
        if (focused) { look = 'primary'; op = 1; }
        if (hidden.has(it.meta.id)) look = 'hidden';
        if (it.meta.id === 'cortex') op *= 1.1;
        // landmark volumes (optic tract) must read clearly next to the target
        if (this.cat.landmarks.has(it.meta.id) && look === 'context') op = Math.min(1, op * 2.2);
        if (it.meta.type === 'cortex' && it.meta.id !== 'cortex' && look === 'context') op = Math.min(1, op * 1.6);
        // a tract drawn as a shell (white-matter section) must hold its own among the streamlines round it
        if (it.meta.shell && look === 'context') op = Math.min(1, op * 1.6);
        it.faded = fade && focusOn && !focused && look !== 'ghost' && look !== 'hidden'
          && !(pointed && (look === 'shell' || p.outline?.includes(it.meta.id)));
        if (it.faded) op *= 0.3;
        // (a see-through structure over the tracts, at its own opacity: ScenePlan.veil)
        const veil = look === 'context' ? p.veil?.get(it.meta.id) : undefined;
        if (veil !== undefined) op *= veil / LOOK_OPACITY.context;
        // (the structure's own opacity: also on a selected one, which is drawn whole otherwise)
        op *= s.opacity?.[it.meta.id] ?? 1;
        const c = this.colour(it.meta);
        for (const side of ['L', 'R'] as Side[]) {
          const m = it.nodes[side];
          if (!m) continue;
          applyLook(m, it.mats, look, op, it.meta.id === 'cortex' ? new THREE.Color(this.palette.cortex ?? '#c4cbd3') : this.ghost, c);
          if (veil !== undefined) m.renderOrder = 5;
          if (!this.sideVisible(side) && !it.midline) m.visible = false;
          const only = p.onlySide?.get(it.meta.id);
          if (only && only !== side) m.visible = false;
        }
        it.look = look;
        it.mats.solid.emissive.copy(focused ? c.clone().multiplyScalar(0.45) : new THREE.Color(0x000000));
        it.mats.solid.clippingPlanes = this.clipPlanes;
        it.mats.rim.clippingPlanes = this.clipPlanes;
        // the angiogram: no depth (what lies in front adds up, as on a radiograph), over everything else
        const dsaMesh = Object.values(it.nodes).some((m) => m?.geometry.getAttribute('_arrival'));
        it.mats.solid.depthTest = !(this.dsa.on && dsaMesh);
        if (this.dsa.on && dsaMesh) {
          it.mats.solid.transparent = true;
          it.mats.solid.depthWrite = false;
          for (const m of Object.values(it.nodes)) if (m) m.renderOrder = 5;
        }
      } else {
        const focused = focusSet.has(it.meta.id);
        const role = p.tracts.get(it.meta.id) ?? (focused ? 'key' : null);
        it.role = role;
        const layer = s.layers.tracts;
        const on = !hidden.has(it.meta.id) && !!role && ((layer.on && layer.opacity > 0.001) || focused);
        it.mat.color.set(this.colour(it.meta));
        const response = it.meta.role === 'response';
        it.mat.opacity = (role === 'border' ? p.borderOpacity ?? 0.22 : role === 'alt' ? 0.6 : response ? 0.32 : 0.62) * layer.opacity;
        it.mat.linewidth = role === 'border' ? 1 : role === 'alt' ? 1.2 : response ? 1 : 1.4;
        if (focused) { it.mat.opacity = 1; it.mat.linewidth = 3; }
        else if (focusOn && fadeTracts) {
          it.mat.opacity *= 0.25;
          // (a dense tract at a quarter still covers the sign pointed at: no brighter than the plan's faint ones)
          if (pointed && p.borderOpacity !== undefined) it.mat.opacity = Math.min(it.mat.opacity, p.borderOpacity * layer.opacity);
        }
        it.mat.opacity *= s.opacity?.[it.meta.id] ?? 1;
        const dashed = role === 'alt';
        if (it.mat.dashed !== dashed) { it.mat.dashed = dashed; it.mat.needsUpdate = true; }
        it.mat.clippingPlanes = this.clipPlanes;
        for (const side of ['L', 'R'] as Side[]) {
          const l = it.nodes[side];
          if (!l) continue;
          if (dashed && !l.userData.dist) { l.computeLineDistances(); l.userData.dist = true; }
          l.visible = on && this.sideVisible(side) && (p.onlySide?.get(it.meta.id) ?? side) === side;
          l.renderOrder = 4;
        }
      }
    }
    const planned = (p.outline ?? []).filter((id) => !hidden.has(id) && !focusSet.has(id));
    this.showSelection(pointed ? [...pointed.filter((id) => !hidden.has(id)), ...planned] : focus ? [...focusSet] : planned, (p.warn ?? []).filter((id) => !hidden.has(id) && !focusSet.has(id)),
      (p.toRemove ?? []).filter((id) => !hidden.has(id) && !focusSet.has(id)));
    this.markerGroup.visible = s.layers.targets.on;
    for (const m of this.markerGroup.children) {
      const side = m.userData.side as Side;
      m.visible = this.sideShown(side) && !hidden.has(m.userData.marker);
      m.scale.setScalar(s.sel === m.userData.marker ? 1.8 : 1);
      const mat = (m as THREE.Mesh).material as THREE.Material;
      mat.opacity = (m.userData.primary ? 1 : 0.9) * s.layers.targets.opacity * (s.opacity?.[m.userData.marker as string] ?? 1);
      mat.transparent = mat.opacity < 1 || !m.userData.primary;
    }
    this.invalidate();
  }

  // ---------------------------------------------------------------- markers
  private updateMarkers(): void {
    for (const c of [...this.markerGroup.children]) { this.markerGroup.remove(c); disposeTree(c); }
    this.markerTargets.clear();
    const p = this.plan!;
    const accent = new THREE.Color(this.palette[p.accent] ?? '#14253a');
    for (const m of p.markers) {
      const t = this.cat.markers.get(m.targetId);
      if (!t) continue;
      const own = t.token ? this.palette[t.token] : undefined;
      const colour = new THREE.Color(own ?? this.palette[this.cat.byId.get(t.structureId)?.colour.token ?? p.accent] ?? accent);
      for (const side of (t.sides ?? ['L', 'R']) as Side[]) {
        const pos = new THREE.Vector3(...(side === 'L' ? t.mni.left : t.mni.right));
        const geo = new THREE.SphereGeometry(t.radius ?? (m.primary ? 0.9 : 0.8), 24, 16);
        const mat = m.primary
          // primary markers use the ink colour so they stand out against their (same-coloured) target, unless they
          // have a colour of their own
          ? new THREE.MeshBasicMaterial({ color: own ? colour : new THREE.Color(this.palette.ctx ?? '#14253a') })
          : rimMaterial(colour);
        // markers often sit inside a solid target: draw them on top so they stay visible
        mat.depthTest = false;
        mat.depthWrite = false;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos);
        mesh.userData = { marker: t.id, side, primary: m.primary };
        mesh.renderOrder = 6;
        this.markerGroup.add(mesh);
        if (m.primary && !this.markerTargets.has(side)) this.markerTargets.set(side, pos);
        if (!m.primary) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.12, 8, 32), new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthTest: false }));
          ring.renderOrder = 6;
          ring.position.copy(pos);
          ring.userData = { marker: t.id, side, primary: false, ring: true };
          this.markerGroup.add(ring);
        }
      }
    }
  }

  /** Primary target per side (RAS), used for the lead and camera focus. */
  targetFor(side: Side): THREE.Vector3 | null {
    return this.markerTargets.get(side) ?? null;
  }

  /** Screen positions for labels of highlighted nuclei (primary / alternative), one per structure; tracts too if the plan asks. */
  structureScreen(): { id: string; x: number; y: number; look: Look }[] {
    const out: { id: string; x: number; y: number; look: Look }[] = [];
    if (!this.plan || !this.state) return out;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (this.plan.labelTracts && this.state.layers.tracts.on) {
      for (const [id, role] of this.plan.tracts) {
        if (role !== 'key' || this.state.hidden.includes(id)) continue;
        const it = this.items.get(id);
        if (it?.kind !== 'lines') continue;
        const side: Side = this.sideShown('L') ? 'L' : 'R';
        const c = it.centroid[side];
        if (!c || !this.sideShown(side)) continue;
        const v = this.toWorld(c.clone()).project(this.camera);
        if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
        out.push({ id, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, look: 'primary' });
      }
    }
    for (const [id, look] of this.plan.looks) {
      // (a tract drawn as a shell is named as the streamline tracts are)
      const shell = look === 'context' && this.plan.labelTracts && !!this.cat.byId.get(id)?.shell;
      if (look !== 'primary' && look !== 'alt' && !shell) continue;
      if (this.state.hidden.includes(id)) continue;
      const it = this.items.get(id);
      if (!(this.state.layers[it?.kind === 'mesh' ? it.layer : 'nuclei'] ?? SHOWN).on) continue;
      const m = this.cat.byId.get(id);
      if (!m || m.type === 'cortex' || m.type === 'tract' || !m.centroid) continue;
      const side: Side = shell ? (this.sideShown('L') ? 'L' : 'R') : this.sideShown('R') ? 'R' : 'L';
      if (!this.sideShown(side)) continue;
      const v = this.toWorld(new THREE.Vector3(...m.centroid[side])).project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      out.push({ id, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, look: shell ? 'primary' : look });
    }
    return out;
  }

  /** The point of a mesh structure or tract, on one side, nearest a place (RAS mm), from its loaded geometry (null before it has
   * arrived); kept, as the shapes do not change. */
  private nearestOn(id: string, side: Side, near: readonly number[]): THREE.Vector3 | null {
    const key = `${id}|${side}|${near.join(',')}`;
    const have = this.nearCache.get(key);
    if (have) return have;
    const it = this.items.get(id);
    const node = it?.nodes[side];
    // (a streamline's points: where each of its pieces starts)
    const pos = node?.geometry.getAttribute(it?.kind === 'lines' ? 'instanceStart' : 'position');
    if (!node || !pos) return null;
    node.updateMatrix();
    const v = new THREE.Vector3(), q = new THREE.Vector3(...near), best = new THREE.Vector3();
    let d = Infinity;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(node.matrix);
      const e = v.distanceToSquared(q);
      if (e < d) { d = e; best.copy(v); }
    }
    if (d === Infinity) return null;
    this.nearCache.set(key, best);
    return best;
  }

  /** The point of a mesh structure, on one side, nearest a place (RAS mm) among the points where the view framed last
   * (goPreset: a step's own view, whatever the camera does since) shows that structure: where the viewer's pick, a click
   * or hover there, gives it, under the whole of a label's dot and round it (LABEL_SEEN_PX). So a label is not put on a
   * part of it hidden behind another structure (the dissection's craniocervical steps: the drawn artery's end inside the
   * dural sac, the verifiers' V3 follow-up). Null while anything is loading, without a framed view, or when no point is
   * seen there (the caller then takes the nearest point); kept until what is drawn, the view framed or the stage's size
   * changes. */
  private nearestSeen(id: string, side: Side, near: readonly number[]): THREE.Vector3 | null {
    const f = this.framed;
    if (!f || this.loadingCount) return null;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const r1 = (v: THREE.Vector3) => v.toArray().map((x) => x.toFixed(1)).join(',');
    const key = `${id}|${side}|${near.join(',')}|${r1(f.pos)}|${r1(f.tgt)}|${w}x${h}`;
    const have = this.seenCache.get(key);
    if (have !== undefined) return have;
    const it = this.items.get(id);
    const node = it?.kind === 'mesh' ? it.nodes[side] : undefined;
    const pos = node?.geometry.getAttribute('position');
    if (!node || !pos || !node.visible || !w || !h) return null;
    node.updateMatrix();
    // the structure's points nearest the place first
    const q = new THREE.Vector3(...near), v = new THREE.Vector3();
    const d2 = new Float64Array(pos.count);
    for (let i = 0; i < pos.count; i++) d2[i] = v.fromBufferAttribute(pos, i).applyMatrix4(node.matrix).distanceToSquared(q);
    const order = Array.from({ length: pos.count }, (_, i) => i).sort((a, b) => d2[a] - d2[b]);
    // the view framed last, as its camera saw it (the camera alone, not its head light)
    const cam = this.camera.clone(false);
    cam.position.copy(f.pos);
    cam.up.copy(this.camera.up);
    cam.lookAt(f.tgt);
    cam.updateMatrixWorld();
    const ndc = new THREE.Vector2();
    const shows = (x: number, y: number) => {
      this.raycaster.setFromCamera(ndc.set(x, y), cam);
      const hit = this.pickWith(false);
      return hit?.kind === 'structure' && hit.id === id && hit.side === side;
    };
    const ox = 2 * LABEL_SEEN_PX / w, oy = 2 * LABEL_SEEN_PX / h;
    let found: THREE.Vector3 | null = null;
    let last = -1;
    for (const i of order.slice(0, SEEN_TRIES)) {
      // (a point shared by several vertices, the same distance, is tried once)
      if (d2[i] === last) continue;
      last = d2[i];
      const ras = v.fromBufferAttribute(pos, i).applyMatrix4(node.matrix).clone();
      const p = this.toWorld(ras).project(cam);
      if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue;
      if (shows(p.x, p.y) && shows(p.x + ox, p.y) && shows(p.x - ox, p.y) && shows(p.x, p.y + oy) && shows(p.x, p.y - oy)) { found = ras; break; }
    }
    this.seenCache.set(key, found);
    return found;
  }

  /** Screen anchor for a label: a marker's position, or a structure's centroid on a shown side; with `near` (RAS mm), a
   * mesh structure's point nearest that place instead (a long nerve whose centroid lies off its course in the view: the
   * dissection's labels, the review's UI-10), and with `seen` too, its nearest point that the view framed last shows
   * (nearestSeen; the nearest point if none is seen). `on`: the side to take (left out: the right where it is shown). */
  anchorFor(id: string, near?: readonly number[], seen = false, on?: Side): { x: number; y: number } | null {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const proj = (world: THREE.Vector3) => {
      const v = world.project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return null;
      return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h };
    };
    const marks = this.markerGroup.children.filter((m) => m.userData.marker === id && !m.userData.ring && m.visible);
    if (marks.length) {
      const m = marks.find((x) => x.userData.side === 'R') ?? marks[0];
      return proj(m.getWorldPosition(new THREE.Vector3()));
    }
    const side: Side = on ?? (this.sideShown('R') ? 'R' : 'L');
    if (!this.sideShown(side)) return null;
    const sa = this.surfaceAnchor(id, side);
    if (sa) return proj(this.toWorld(sa.pos));
    const at = near ? (seen ? this.nearestSeen(id, side, near) : null) ?? this.nearestOn(id, side, near) : null;
    if (at) return proj(this.toWorld(at));
    const meta = this.cat.byId.get(id);
    if (!meta?.centroid) return null;
    return proj(this.toWorld(new THREE.Vector3(...meta.centroid[side])));
  }

  /** A cortical label's anchor at the current pial-to-inflated morph, and whether it faces the camera. */
  private surfaceAnchor(id: string, side: Side): { pos: THREE.Vector3; facing: boolean } | null {
    const a = this.cat.anchors?.get(id)?.[side];
    if (!a) return null;
    const t = this.morph['0'] ?? 0;
    const pos = new THREE.Vector3(...a.pial).lerp(new THREE.Vector3(...a.inflated), t);
    const n = new THREE.Vector3(...a.nPial).lerp(new THREE.Vector3(...a.nInflated), t).normalize();
    const eye = this.toRas(this.camera.position);
    return { pos, facing: n.dot(eye.sub(pos)) > 0 };
  }

  /** Screen positions of the drawn cortical labels' anchors that face the camera (one side: right if shown). */
  surfaceScreen(): { id: string; x: number; y: number; look: Look; side: Side }[] {
    const out: { id: string; x: number; y: number; look: Look; side: Side }[] = [];
    if (!this.state?.layers.cortex.on) return out;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    for (const it of this.items.values()) {
      if (it.kind !== 'mesh' || !it.surface || it.look === 'hidden') continue;
      for (const side of ['L', 'R'] as Side[]) {
        if (!this.sideShown(side) || !it.nodes[side]) continue;
        const a = this.surfaceAnchor(it.meta.id, side);
        if (!a || !a.facing || !this.notClipped(this.toWorld(a.pos))) continue;
        const v = this.toWorld(a.pos).project(this.camera);
        if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
        out.push({ id: it.meta.id, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, look: it.look, side });
      }
    }
    return out;
  }

  markerScreen(): { id: string; side: Side; x: number; y: number; primary: boolean }[] {
    const out: { id: string; side: Side; x: number; y: number; primary: boolean }[] = [];
    if (!this.markerGroup.visible) return out;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    for (const m of this.markerGroup.children) {
      if (!m.visible || m.userData.ring) continue;
      const v = m.getWorldPosition(new THREE.Vector3()).project(this.camera);
      if (v.z > 1) continue;
      out.push({ id: m.userData.marker, side: m.userData.side, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, primary: m.userData.primary });
    }
    return out;
  }

  // ---------------------------------------------------------------- clipping + slices
  private updateClip(): void {
    const s = this.state!;
    const planes: THREE.Plane[] = [];
    let anyOn = false;
    // (the cortex section's inflated surface has left the template's positions: no slice lines up with it)
    const inflated = (s.inflate ?? 0) > 0.001;
    for (const axis of ['axial', 'coronal', 'sagittal'] as Axis[]) {
      const c = s.clip[axis];
      this.slices.update(axis, c.on && !inflated, c.mm);
      if (c.on && !inflated) anyOn = true;
    }
    // cut at the midline (x = 0): clipPlane(flip=false) keeps x <= 0, i.e. removes the patient's right half.
    // Only structures are cut; the slice images stay whole so that half shows the slice unobstructed.
    if (s.cutSide !== 'none') planes.push(this.slices.clipPlane('sagittal', 0, s.cutSide === 'L'));
    // lift off everything above a height (skull base: the calvaria and brain-level vessels)
    if (s.cutAbove !== undefined && s.cutAbove !== null) planes.push(this.slices.clipPlane('axial', s.cutAbove, false));
    if (s.cutPlane) {
      const n = new THREE.Vector3(...s.cutPlane.normal).normalize();
      // three.js keeps the side where normal . x + constant >= 0: here the side away from the given normal
      planes.push(new THREE.Plane(n.clone().negate(), n.dot(new THREE.Vector3(...s.cutPlane.point))).applyMatrix4(this.root.matrixWorld));
    }
    const seqName = { t1: 'T1', t2: 'T2', pd: 'PD' }[s.sliceSeq];
    if (anyOn && this.slices.current !== s.sliceSeq && this.slices.status !== 'loading') {
      this.ev.status(`Loading ${seqName} slices…`);
      this.slices.ensureLoaded(s.sliceSeq).catch(() => this.ev.status(`Could not load the ${seqName} template.`));
    } else if (anyOn && this.slices.status === 'loading') {
      // a different sequence was picked while one was loading: queue it
      this.slices.ensureLoaded(s.sliceSeq).catch(() => this.ev.status(`Could not load the ${seqName} template.`));
    }
    this.clipPlanes = planes;
    this.leads.L.setClipping(planes); this.leads.R.setClipping(planes);
    this.clipOverlay();
  }

  // ---------------------------------------------------------------- lead
  private updateLead(): void {
    const s = this.state!;
    const on = s.layers.electrode.on;
    const contacts: Record<Side, THREE.Vector3[]> = { L: [], R: [] };
    let any = false;
    for (const side of ['L', 'R'] as Side[]) {
      const t = this.targetFor(side);
      const lead = this.leads[side];
      lead.group.visible = on && !!t && this.sideVisible(side);
      if (!t) continue;
      const g = lead.update(t, s.lead);
      contacts[side] = g.centres;
      any = true;
    }
    this.ev.lead(on && any ? contacts : null);
    this.invalidate();
  }

  // ---------------------------------------------------------------- camera
  private frame(): { centre: THREE.Vector3; radius: number; wide: boolean } {
    const p = this.plan!;
    const pts: THREE.Vector3[] = [];
    for (const side of ['L', 'R'] as Side[]) {
      if (!this.sideVisible(side)) continue;
      const t = this.targetFor(side);
      if (t) pts.push(t);
      for (const id of p.focusIds) {
        const c = this.cat.byId.get(id)?.centroid;
        if (c) pts.push(new THREE.Vector3(...c[side]));
      }
    }
    if (!pts.length) pts.push(new THREE.Vector3(0, -12, -2));
    const centre = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(pts.length);
    // (a wide, short stage frames the plan's region, where it gives one: a whole head fitted to its height leaves the
    // region small and the sides of the stage empty, the review's UI-12)
    const wide = this.framesWide();
    let radius = (wide ? p.wideRadius : p.minRadius) ?? 14;
    for (const q of pts) radius = Math.max(radius, q.distanceTo(centre) + 10);
    // cortical areas in view need a wider frame
    if (this.state?.layers.cortex.on && p.parcels.size) radius = Math.max(radius, 55);
    return { centre, radius, wide };
  }

  goPreset(preset: CameraPreset, animate: boolean): void {
    if (!this.plan) return;
    this.framed = null;
    const { centre, radius, wide } = this.frame();
    const hemi = this.state?.hemi ?? 'both';
    const sideSign = hemi === 'L' ? -1 : 1;
    let dir: THREE.Vector3;
    switch (preset) {
      // coronal: seen from the front (patient's right on screen left)
      case 'coronal': dir = new THREE.Vector3(0, 1, 0.12); break;
      // sagittal: seen from the patient's left, so anterior is on screen left
      case 'sagittal': dir = new THREE.Vector3(-1, 0, 0.08); break;
      // axial: seen from above with anterior up (camera nudged posterior so the orbit keeps anterior at the top)
      case 'axial': dir = new THREE.Vector3(0, -0.05, 1); break;
      case 'posteriorOblique': dir = new THREE.Vector3(0.65 * sideSign, -0.8, 0.55); break;
      // lateral: the shown hemisphere from outside (both: from the left); medial: from the midline
      case 'lateral': dir = new THREE.Vector3(hemi === 'R' ? 1 : -1, 0, 0.08); break;
      case 'medial': dir = new THREE.Vector3(hemi === 'R' ? -1 : 1, 0, 0.08); break;
      // inferior: from below, anterior up on screen (camera nudged anterior so the orbit keeps anterior at the top)
      case 'inferior': dir = new THREE.Vector3(0, 0.05, -1); break;
      // posterior: from behind and a little above (the floor of the fourth ventricle faces back and up)
      case 'posterior': dir = new THREE.Vector3(0, -1, 0.35); break;
      // anterolateral: the shown side from in front, the side and above, along a pterional craniotomy
      case 'anterolateral': dir = new THREE.Vector3(0.8 * sideSign, 0.4, 0.45); break;
      // frontolateral: more from in front and above (the ventricles' frontal ventriculostomy)
      case 'frontolateral': dir = new THREE.Vector3(0.55 * sideSign, 0.75, 0.5); break;
      // supraorbital: down a lateral supraorbital craniotomy's corridor, over the lateral orbital roof to the carotid and
      // optic nerve (the mean clear line of sight from them out through that opening, with the frontal lobe lifted)
      case 'supraorbital': dir = new THREE.Vector3(0.64 * sideSign, 0.52, 0.57); break;
      // vertex: from above and a little behind, down the interhemispheric fissure
      case 'vertex': dir = new THREE.Vector3(0.05 * sideSign, -0.3, 1); break;
      // suboccipital: from behind and below, up into the cerebellomedullary fissure
      case 'suboccipital': dir = new THREE.Vector3(0, -1, -0.95); break;
      // retrosigmoid: from behind the sigmoid sinus and a little below, along the back of the petrous bone into the
      // cerebellopontine angle (Skull base v3's retrosigmoid view, the cerebellum drawn back, framed between the trigeminal
      // and vestibulocochlear nerves): a direction that keeps the porus acusticus and the facial and vestibulocochlear
      // nerves' cisternal course in clear sight past the bone, the sinuses and the cerebellum
      case 'retrosigmoid': dir = new THREE.Vector3(0.45 * sideSign, -0.77, -0.45); break;
      // retrosigmoidLevel: from behind the sigmoid sinus nearly level with the porus (Skull base v1: the line from
      // Z-Anatomy's internal acoustic meatus out through the retrosigmoid craniotomy cut on its skull, which lies higher
      // on this skull than on v3's CT, so v3's view from below meets the mastoid)
      case 'retrosigmoidLevel': dir = new THREE.Vector3(0.6 * sideSign, -0.78, -0.15); break;
      // orbitozygomatic: as the pterional view but from lower down, up under the frontal lobe past the removed orbital rim
      case 'orbitozygomatic': dir = new THREE.Vector3(0.8 * sideSign, 0.5, 0.12); break;
      // farLateral: from behind, the side and below, along the side of the medulla to the front of the foramen magnum
      // subtemporal: from the side and above, under the lifted temporal lobe down onto the middle fossa floor (Kawase)
      case 'subtemporal': dir = new THREE.Vector3(0.97 * sideSign, -0.08, 0.22); break;
      // subtemporalLow: from the side, a little behind and below, along the middle fossa floor under the lifted temporal
      // lobe to the tentorial edge (the subtemporal view; chosen by eye from renders of both models, November 2026: from
      // above the floor hides the incisura, from lower the zygomatic arch and the mastoid stand in the way)
      case 'subtemporalLow': dir = new THREE.Vector3(0.97 * sideSign, -0.12, -0.18); break;
      case 'farLateral': dir = new THREE.Vector3(0.5 * sideSign, -0.82, -0.28); break;
      // Skull base v3's surgical views (v1 keeps the presets above): each the direction, near the opening's own axis,
      // from which the default camera saw the most of the structures the view's text names, its shapes full on (a search
      // of 642 directions in the site audit of November 2026, findings AP-01 to AP-03), chosen by eye from renders.
      // pterional: lower than anterolateral, under the lifted frontal lobe to the carotid and the optic nerve
      case 'pterional': dir = new THREE.Vector3(0.89 * sideSign, 0.39, 0.24); break;
      // orbitozygomaticFront: more from in front than orbitozygomatic, past the removed orbital rim
      case 'orbitozygomaticFront': dir = new THREE.Vector3(0.65 * sideSign, 0.70, 0.30); break;
      // vertexFront: from above and a little in front, down the flap's axis (two thirds of it lie in front of the
      // coronal suture) to the pericallosal arteries
      case 'vertexFront': dir = new THREE.Vector3(0.13 * sideSign, 0.36, 0.92); break;
      // retrosigmoidLateral: as retrosigmoid but more from the side, further into the cerebellopontine angle
      case 'retrosigmoidLateral': dir = new THREE.Vector3(0.59 * sideSign, -0.69, -0.43); break;
      // farLateralLow: steeper from below than farLateral, past the lifted tonsil to the vertebral artery and the lower
      // cranial nerves on the side of the medulla
      case 'farLateralLow': dir = new THREE.Vector3(0.35 * sideSign, -0.52, -0.78); break;
      // aim: exactly where the plan puts it (a place measured on the model); from below without one
      case 'aim': {
        const a = this.plan.aim;
        if (a) { this.setCamera(new THREE.Vector3(...a.position), new THREE.Vector3(...a.target), animate); return; }
        dir = new THREE.Vector3(0, 0.05, -1);
        break;
      }
      case 'surgeon': {
        const side: Side = hemi === 'L' ? 'L' : 'R';
        const l = this.state!.lead;
        dir = trajectoryDir(l.ring, l.tilt, side);
        const t = this.targetFor(side);
        if (t) { this.setCamera(t.clone().addScaledVector(dir, this.distFor(radius * 0.8)), t, animate); return; }
        break;
      }
    }
    dir.normalize();
    const pos = centre.clone().addScaledVector(dir, this.distFor(radius));
    this.setCamera(pos, centre, animate);
    // (what was framed, and whether wide: see reframeOnResize)
    this.framed = { preset, wide, pos: this.toWorld(pos), tgt: this.toWorld(centre) };
  }

  /** Whether the view is framed on the plan's wide-stage radius: the plan gives one (ScenePlan.wideRadius) and the stage
   * is at least 1.5 times as wide as high. */
  private framesWide(): boolean {
    return this.plan?.wideRadius !== undefined && this.camera.aspect >= 1.5;
  }

  /** When the wide framing comes or goes (the stage turns wide or back: the dissection's table display, which lays the
   * page out anew after the step's view was framed; or a new plan gives a wide-stage radius or drops it: the table
   * display turned on or off), the view is framed again, if the camera is still where the preset put it. Where no plan
   * gives one (every other section), nothing is framed again. */
  private reframeOnResize(): void {
    const f = this.framed;
    if (!f || this.framesWide() === f.wide) return;
    const pos = this.anim ? this.anim.p1 : this.camera.position, tgt = this.anim ? this.anim.t1v : this.controls.target;
    if (pos.distanceTo(f.pos) < 0.5 && tgt.distanceTo(f.tgt) < 0.5) this.goPreset(f.preset, false);
  }

  private distFor(radius: number): number {
    const fov = this.camera.fov * DEG;
    const aspect = Math.min(1, this.camera.aspect);
    return radius / Math.sin(fov / 2) / Math.max(0.6, aspect) * 0.9;
  }

  /** pos / target in RAS */
  setCamera(posRas: THREE.Vector3, tgtRas: THREE.Vector3, animate: boolean): void {
    const p1 = this.toWorld(posRas), t1 = this.toWorld(tgtRas);
    if (!animate || this.reducedMotion) {
      this.anim = null;
      this.camera.position.copy(p1); this.controls.target.copy(t1);
      this.controls.update();
      this.ev.cameraChanged(posRas, tgtRas);
    } else {
      this.anim = { t0: performance.now(), dur: 700, p0: this.camera.position.clone(), p1, t0v: this.controls.target.clone(), t1v: t1 };
      this.ev.moving(true);
    }
    this.invalidate();
  }

  /** Give the left button to a tool (null: back to turning the view). */
  setPointerTool(t: PointerTool | null): void {
    if (this.tool && this.toolDown) this.tool.up();
    this.tool = t;
    this.toolDown = false;
    this.controls.mouseButtons = t ? { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.renderer.domElement.style.cursor = t ? 'none' : '';
    this.renderer.domElement.oncontextmenu = t ? (e) => e.preventDefault() : null;
  }

  /** The ray under a point of the canvas, in the scene's frame (RAS mm). */
  private rasRay(clientX: number, clientY: number): THREE.Ray {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.camera.updateMatrixWorld();   // (the view may not have been drawn since the camera last moved)
    const er = this.endoscopeRects();
    const x = clientX - r.left, y = clientY - r.top;
    const inRect = (q: DOMRect) => x >= q.x && x <= q.x + q.width && y >= q.y && y <= q.y + q.height;
    const ndcIn = (q: DOMRect) => new THREE.Vector2(((x - q.x) / q.width) * 2 - 1, -((y - q.y) / q.height) * 2 + 1);
    if (er && this.endo && (er.endo.width < r.width ? inRect(er.endo) : !inRect(er.overview))) {
      // through the endoscope's lens: its image is distorted, the ray is the undistorted view's
      this.endo.camera.updateMatrixWorld();
      this.raycaster.setFromCamera(Endoscope.undistort(ndcIn(er.endo), er.endo.width, er.endo.height), this.endo.camera);
    } else if (er) {
      // the 3D view, drawn in its own rectangle (its aspect as drawn there)
      const asp = this.camera.aspect;
      this.camera.aspect = er.overview.width / er.overview.height;
      this.camera.updateProjectionMatrix();
      this.raycaster.setFromCamera(ndcIn(er.overview), this.camera);
      this.camera.aspect = asp;
      this.camera.updateProjectionMatrix();
    } else this.raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    const o = this.toRas(this.raycaster.ray.origin);
    const d = this.toRas(this.raycaster.ray.origin.clone().add(this.raycaster.ray.direction)).sub(o).normalize();
    return new THREE.Ray(o, d);
  }

  // ---------------------------------------------------------------- picking
  setMeasuring(on: boolean): void {
    this.measuring = on;
    if (!on) { this.measurePts = []; this.drawMeasure(); }
    this.renderer.domElement.style.cursor = on ? 'crosshair' : '';
  }

  /** A measurement's points from the view's state (a link's, or none), drawn as picked ones are (ui/measure.ts). */
  setMeasure(pts: THREE.Vector3[]): void {
    this.measurePts = pts.map((q) => q.clone());
    this.drawMeasure();
  }

  private pickables(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const it of this.items.values()) {
      for (const n of Object.values(it.nodes)) {
        if (!n || !n.visible) continue;
        if (it.kind === 'mesh' && (it.look === 'ghost' || it.look === 'hidden' || it.faded) && it.meta.id !== 'cortex') continue;
        out.push(n);
      }
    }
    // ghosted nuclei (and structures faded back round a selection) remain pickable but rank after highlighted ones
    for (const it of this.items.values()) if (it.kind === 'mesh' && (it.look === 'ghost' || it.faded) && it.meta.id !== 'cortex') for (const n of Object.values(it.nodes)) if (n?.visible) out.push(n);
    out.push(...this.markerGroup.children.filter((m) => m.visible && this.markerGroup.visible));
    this.overlayGroup.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.pick && o.visible) out.push(o); });
    out.push(...this.slices.pickables());
    for (const l of Object.values(this.leads)) if (l.group.visible) out.push(l.group);
    return out;
  }

  pick(clientX: number, clientY: number, withLines: boolean): PickInfo | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const er = this.endoscopeRects();
    if (er) {
      // the endoscope's view: picked through its eye; the 3D view (full or inset): through the ordinary camera
      const x = clientX - r.left, y = clientY - r.top;
      const inEndo = x >= er.endo.x && x <= er.endo.right && y >= er.endo.y && y <= er.endo.bottom;
      const inOverview = x >= er.overview.x && x <= er.overview.right && y >= er.overview.y && y <= er.overview.bottom;
      if (inEndo && (this.endoCfg!.big ? !inOverview : true)) {
        if (!this.endoInside) return null;
        return this.pickEndo(Endoscope.undistort(new THREE.Vector2(((x - er.endo.x) / er.endo.width) * 2 - 1, -((y - er.endo.y) / er.endo.height) * 2 + 1),
          er.endo.width, er.endo.height));
      }
      const a = this.camera.aspect;
      this.camera.aspect = er.overview.width / er.overview.height;
      this.camera.updateProjectionMatrix();
      this.pointer.set(((x - er.overview.x) / er.overview.width) * 2 - 1, -((y - er.overview.y) / er.overview.height) * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      this.camera.aspect = a;
      this.camera.updateProjectionMatrix();
      return this.pickWith(withLines);
    }
    this.pointer.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.pickWith(withLines);
  }

  /** The marker drawn nearest a tap, within TAP_MARKER_PX of it (not in the endoscope's views, which pick their own way). */
  private nearMarker(clientX: number, clientY: number): PickInfo | null {
    if (this.endoscopeRects()) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const x = clientX - r.left, y = clientY - r.top;
    let best: { id: string; side: Side; d: number } | null = null;
    for (const m of this.markerScreen()) {
      const d = Math.hypot(m.x - x, m.y - y);
      if (d <= TAP_MARKER_PX && (!best || d < best.d)) best = { id: m.id, side: m.side, d };
    }
    const t = best && this.cat.markers.get(best.id);
    if (!best || !t) return null;
    return { id: best.id, name: t.label, ras: new THREE.Vector3(...(best.side === 'L' ? t.mni.left : t.mni.right)), side: best.side, kind: 'marker' };
  }

  private pickWith(withLines: boolean): PickInfo | null {
    this.raycaster.params.Line2 = { threshold: 6 } as never;
    (this.raycaster as unknown as { camera: THREE.Camera }).camera = this.camera;
    const objs = this.pickables().filter((o) => withLines || !(o as LineSegments2).isLineSegments2);
    const hits = this.raycaster.intersectObjects(objs, true).filter((h) => this.notClipped(h.point));
    if (!hits.length) return null;
    // prefer: lead > marker > highlighted structures > see-through ones > faded > cortex/ghost > slice
    const rank = (h: THREE.Intersection) => {
      const o = h.object;
      if (o.userData.lead) return 0;
      if (o.userData.marker) return 1;
      if (o.userData.pick) return 1.5;
      if (o.userData.slice) return 5;
      const it = this.items.get(o.userData.id);
      if (!it) return 4;
      if (it.kind === 'lines') return 2;
      if (it.meta.id === 'cortex') return 4;
      // faded back round a selection: still seen, so before ghosts (the skull base's removed bone, barely drawn: a
      // click into an opening goes to what lies beyond it); faded bone, seen through, after what it encloses
      if (it.kind === 'mesh' && it.faded) return it.meta.type === 'bone' ? 3.2 : 3;
      if (it.look === 'ghost') return 3.5;
      // (one drawn over the tracts is seen before the shells round it, though it lies inside them: ScenePlan.veil)
      if (this.plan?.veil?.has(it.meta.id)) return 2.5;
      // a see-through shell or context (the temporal bone round the ossicles, the brainstem round its nuclei) is looked
      // through, not at: whatever is drawn solid along the ray comes first, the shell itself only where nothing is
      const m = it.kind === 'mesh' ? it.mats.solid : null;
      return m && (o as THREE.Mesh).material === m && m.transparent && m.opacity <= SEE_THROUGH_OPACITY ? 2.6 : 2;
    };
    const first = (hs: THREE.Intersection[]) => hs.reduce((a, b) => (rank(b) < rank(a) || (rank(b) === rank(a) && b.distance < a.distance) ? b : a));
    let best = first(hits);
    // a see-through structure drawn over the tracts (ScenePlan.veil): a click on it means it, as pointing does, not a
    // tract under it, which may be one drawn faintly
    if (this.plan?.veil && this.items.get(best.object.userData.id)?.kind === 'lines') {
      const solid = hits.filter((h) => this.items.get(h.object.userData.id)?.kind !== 'lines');
      const over = solid.length ? first(solid) : null;
      if (over && this.plan.veil.has(over.object.userData.id as string)) best = over;
    }
    const ras = this.toRas(best.point);
    const o = best.object;
    if (o.userData.marker) {
      const t = this.cat.markers.get(o.userData.marker);
      return { id: o.userData.marker, name: t?.label ?? '', ras, side: o.userData.side, kind: 'marker' };
    }
    if (o.userData.lead) return { id: null, name: `Lead (${o.userData.lead === 'L' ? 'left' : 'right'})`, ras, side: o.userData.lead, kind: 'lead' };
    if (o.userData.pick) return { id: null, name: String(o.userData.pick), ras, side: null, kind: 'tool' };
    if (o.userData.slice) return { id: null, name: `${o.userData.slice} slice`, ras, side: ras.x < 0 ? 'L' : 'R', kind: 'slice' };
    const it = this.items.get(o.userData.id);
    return { id: o.userData.id, name: it?.meta.name ?? '', ras, side: o.userData.side, kind: 'structure' };
  }

  private notClipped(world: THREE.Vector3): boolean {
    return this.clipPlanes.every((p) => p.distanceToPoint(world) >= -1e-3);
  }

  private bindPointer(): void {
    const el = this.renderer.domElement;
    let down: { x: number; y: number; t: number } | null = null;
    const takes = (e: PointerEvent) => !!this.tool && (this.tool.wants ? this.tool.wants(e, this.inEndoscope(e.clientX, e.clientY)) : e.button <= 0);
    el.addEventListener('pointerdown', (e) => {
      if (this.tool && takes(e)) {
        this.toolDown = true;
        try { el.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
        this.tool.down(this.rasRay(e.clientX, e.clientY), e);
        return;
      }
      if (this.tool && !this.tool.wants) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
      const hit = this.state?.layers.electrode.on ? this.pick(e.clientX, e.clientY, false) : null;
      if (hit?.kind === 'lead' && hit.side) this.beginDrag(hit.side, e);
    });
    el.addEventListener('pointermove', (e) => {
      if (this.tool && (this.toolDown || takes(e))) {
        const ray = this.rasRay(e.clientX, e.clientY);
        if (this.toolDown) this.tool.drag(ray, e); else this.tool.hover(ray, e);
        return;
      }
      if (this.tool && !this.tool.wants) return;
      if (this.tool) this.tool.hover(null, e);
      if (this.drag) { this.onDrag(e); return; }
      this.lastPointer = e;
      if (!this.hoverQueued) {
        this.hoverQueued = true;
        requestAnimationFrame(() => {
          this.hoverQueued = false;
          const pe = this.lastPointer;
          if (!pe || this.anim) return;
          // a button held down turns the view (or pans it): no hover then, and no pick on every frame of it
          if (pe.buttons) { if (pe.pointerType === 'mouse') this.ev.hover(null, pe.clientX, pe.clientY); return; }
          const hit = this.pick(pe.clientX, pe.clientY, false);
          this.ev.readout(hit ? hit.ras : null);
          if (pe.pointerType === 'mouse') this.ev.hover(hit && hit.kind !== 'slice' ? hit : null, pe.clientX, pe.clientY);
        });
      }
    });
    // the wheel over the endoscope's view goes to the tool (before the 3D view's controls see it)
    el.addEventListener('wheel', (e) => {
      if (!this.tool?.wheel || !this.inEndoscope(e.clientX, e.clientY)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.tool.wheel(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1));
    }, { capture: true, passive: false });
    el.addEventListener('contextmenu', (e) => { if (this.tool?.wants && this.inEndoscope(e.clientX, e.clientY)) e.preventDefault(); });
    el.addEventListener('pointerleave', () => { this.ev.hover(null, 0, 0); if (this.tool && !this.toolDown) this.tool.hover(null); });
    el.addEventListener('pointerup', (e) => {
      if (this.tool && this.toolDown) { this.toolDown = false; this.tool.up(e); return; }
      if (this.tool && !this.tool.wants) return;
      if (this.drag) { this.endDrag(); return; }
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 6) return;
      let hit = this.pick(e.clientX, e.clientY, true);
      // a finger is not a pointer: on a phone a landmark's dot is a few pixels wide, so a tap beside one means it
      if (e.pointerType !== 'mouse' && !this.measuring && hit?.kind !== 'marker' && hit?.kind !== 'lead') hit = this.nearMarker(e.clientX, e.clientY) ?? hit;
      if (this.measuring) {
        if (!hit) return;
        if (this.measurePts.length >= 2) this.measurePts = [];
        this.measurePts.push(hit.ras.clone());
        this.drawMeasure();
        this.ev.measure([...this.measurePts]);
        return;
      }
      if (hit) { this.ev.readout(hit.ras); this.ev.pick(hit); }
    });
  }

  private beginDrag(side: Side, e: PointerEvent): void {
    const t = this.targetFor(side);
    if (!t || !this.state) return;
    const { centres, dir } = contactCentres(t, this.state.lead, side);
    const a = this.toWorld(centres[0]).project(this.camera);
    const b = this.toWorld(centres[0].clone().add(dir.clone().multiplyScalar(10))).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    const axis2d = new THREE.Vector2((b.x - a.x) * r.width / 2, -(b.y - a.y) * r.height / 2);
    const pxPerMm = axis2d.length() / 10;
    if (pxPerMm < 0.5) return; // looking straight down the lead: drag would be unstable
    this.drag = { side, startDepth: this.state.lead.depth, axis2d: axis2d.normalize(), pxPerMm, x: e.clientX, y: e.clientY };
    this.controls.enabled = false;
    this.renderer.domElement.setPointerCapture(e.pointerId);
  }

  private onDrag(e: PointerEvent): void {
    const d = this.drag!;
    const along = (e.clientX - d.x) * d.axis2d.x + (e.clientY - d.y) * d.axis2d.y;
    // moving toward the entry (along +dir) makes the lead shallower
    const depth = Math.max(-15, Math.min(15, d.startDepth - along / d.pxPerMm));
    this.ev.leadMoved(Math.round(depth * 10) / 10);
  }

  private endDrag(): void { this.drag = null; this.controls.enabled = true; }

  private drawMeasure(): void {
    for (const c of [...this.measureGroup.children]) { this.measureGroup.remove(c); disposeTree(c); }
    const col = new THREE.Color(this.palette.ctx ?? '#14253a');
    for (const p of this.measurePts) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), new THREE.MeshBasicMaterial({ color: col, depthTest: false }));
      m.position.copy(p); m.renderOrder = 10;
      this.measureGroup.add(m);
    }
    if (this.measurePts.length === 2) {
      const g = new THREE.BufferGeometry().setFromPoints(this.measurePts);
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: col, depthTest: false }));
      l.renderOrder = 10;
      this.measureGroup.add(l);
    }
    this.invalidate();
  }

  /** Screen-space direction (unit, y down) of the RAS +x/+y/+z axes, plus whether each points toward the viewer. */
  axesScreen(): Record<'R' | 'A' | 'S', { x: number; y: number; toward: boolean }> {
    const inv = this.camera.matrixWorldInverse;
    const out = {} as Record<'R' | 'A' | 'S', { x: number; y: number; toward: boolean }>;
    const axes: ['R' | 'A' | 'S', THREE.Vector3][] = [['R', new THREE.Vector3(1, 0, 0)], ['A', new THREE.Vector3(0, 1, 0)], ['S', new THREE.Vector3(0, 0, 1)]];
    for (const [k, v] of axes) {
      const d = v.applyMatrix4(RAS_TO_WORLD).transformDirection(inv);
      out[k] = { x: d.x, y: -d.y, toward: d.z > 0 };
    }
    return out;
  }

  measureScreen(): { x: number; y: number } | null {
    if (this.measurePts.length !== 2) return null;
    const mid = this.measurePts[0].clone().add(this.measurePts[1]).multiplyScalar(0.5);
    const v = this.toWorld(mid).project(this.camera);
    return { x: (v.x + 1) / 2 * this.host.clientWidth, y: (1 - v.y) / 2 * this.host.clientHeight };
  }

  // ---------------------------------------------------------------- misc
  /** The keyboard in the 3D view: the arrow keys turn it, with Shift they move it, + and - zoom. The page calls this
   * when the canvas has focus and the section has no use of its own for the key. */
  handleKey(e: KeyboardEvent): boolean {
    if (!this.state || this.endoCfg?.big) return false;
    const k = e.key;
    const arrow = k === 'ArrowLeft' ? [-1, 0] : k === 'ArrowRight' ? [1, 0] : k === 'ArrowUp' ? [0, 1] : k === 'ArrowDown' ? [0, -1] : null;
    const zoom = k === '+' || k === '=' ? 1 / KEY_ZOOM : k === '-' || k === '_' ? KEY_ZOOM : 0;
    if (!arrow && !zoom) return false;
    this.anim = null; // a key takes the camera over from a preset's animation
    const tgt = this.controls.target, off = this.camera.position.clone().sub(tgt);
    if (zoom) {
      off.setLength(Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, off.length() * zoom)));
    } else if (e.shiftKey) {
      // move what is drawn the way the arrow points: the camera and its centre go the other way, across the screen
      const step = off.length() * KEY_MOVE;
      tgt.addScaledVector(new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0), -arrow![0] * step);
      tgt.addScaledVector(new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1), -arrow![1] * step);
    } else {
      // turn, as a drag does: left and right about the vertical, up and down over the top (never through the poles)
      const sph = new THREE.Spherical().setFromVector3(off);
      sph.theta += arrow![0] * KEY_TURN;
      sph.phi = Math.max(0.02, Math.min(Math.PI - 0.02, sph.phi - arrow![1] * KEY_TURN));
      off.setFromSpherical(sph);
    }
    this.camera.position.copy(tgt).add(off);
    this.camera.lookAt(tgt);
    this.controls.update();
    this.ev.cameraChanged(this.toRas(this.camera.position), this.toRas(this.controls.target));
    this.invalidate();
    return true;
  }

  describe(): string {
    const p = this.plan;
    if (!p) return '3D atlas';
    // (a long list is no label: the first few names, then how many more; all are in the legend and the panel)
    const names = (ids: string[]) => ids.slice(0, 6).map((id) => this.cat.byId.get(id)?.name ?? id).join(', ') + (ids.length > 6 ? ` and ${ids.length - 6} more` : '');
    const prim = [...p.looks].filter(([, l]) => l === 'primary').map(([id]) => id);
    const alt = [...p.looks].filter(([, l]) => l === 'alt').map(([id]) => id);
    return `3D atlas, ${p.title}. Highlighted: ${names(prim)}.` +
      (alt.length ? ` Alternatives: ${names(alt)}.` : '') +
      (p.tracts.size ? ` Tracts: ${names([...p.tracts.keys()])}.` : '') +
      (p.parcels.size ? ` Cortex: ${names([...p.parcels.keys()])}.` : '') +
      ' All are listed in the text version of this view (a link at the top of the page) and in the panel.';
  }

  currentPlan(): P | null { return this.plan; }

  /** The structures and markers this viewer can draw (names, for the text version of the view). */
  catalogue(): Catalog { return this.cat; }

  /** How many structures are on their way now (the text version of the view says so, and is completed once preload()
   * resolves). */
  loadingNow(): number { return this.loadingCount; }

  /** The structures drawn now (any of their halves visible): what "Show only this" hides but one of. */
  shownIds(): string[] {
    const items = [...this.items.values()].filter((it) => Object.values(it.nodes).some((n) => n?.visible)).map((it) => it.meta.id);
    const marks = this.markerGroup.visible ? this.markerGroup.children.filter((m) => m.visible).map((m) => m.userData.marker as string) : [];
    // what the section draws by rule (the skull base's needle), by the id its plan lists it under (ScenePlan.drawn)
    const drawn: string[] = [];
    this.overlayGroup.traverse((o) => { if (o.userData.drawn && o.visible) drawn.push(o.userData.drawn as string); });
    return [...new Set([...items, ...marks, ...drawn])];
  }

  /** A structure with what is drawn as one with it (ScenePlan.together: a skull base tumour view's moved copy and its
   * part's other half): what the structure bar hides the rest around and sets the opacity of. */
  together(id: string): string[] { return [id, ...(this.plan?.together?.get(id) ?? [])]; }

  /** A structure's name, for the structure bar (null when the catalogue does not have it). */
  nameOf(id: string): string | null { return this.cat.byId.get(id)?.name ?? this.cat.markers.get(id)?.label ?? this.plan?.drawn?.find((d) => d.id === id)?.name ?? null; }

  /** Call `f` after every state the page applies (the structure bar follows the selection with it). */
  onApply(f: (s: ViewState) => void): void { this.applyListeners.push(f); }
  private applyListeners: ((s: ViewState) => void)[] = [];

  snapshot(): string { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }

  /** The largest scale the view can be drawn at for "Save image": the GPU's largest drawing area over the view's size
   * on screen (0 without WebGL). */
  maxCaptureScale(): number {
    if (document.body.dataset.webgl === 'off') return 0;
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    const gl = this.renderer.getContext();
    const dims = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
    const rb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
    return Math.min(Math.min(dims[0], rb) / w, Math.min(dims[1], rb) / h);
  }

  /** The view as it is now, drawn at `scale` times its size on screen (CSS pixels), on a canvas of its own, for "Save
   * image"; the view on screen is drawn again at its own size afterwards. Lines (tracts) keep their thickness relative
   * to the view; the outline of a selection is scaled with it. Null without WebGL. */
  capture(scale: number): HTMLCanvasElement | null {
    const max = this.maxCaptureScale();
    if (!max) return null;
    const k = Math.min(scale, max);
    const pr = this.renderer.getPixelRatio();
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(k);
    this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(this.outlineU.uResolution.value);
    this.outlineU.uOutlinePx.value = 1.5 * k;
    if (this.endoCfg) this.renderEndoscope();
    else this.renderer.render(this.scene, this.camera);
    const src = this.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    out.getContext('2d')!.drawImage(src, 0, 0);
    this.renderer.setPixelRatio(pr);
    this.resize();
    return out;
  }

  /** What the view draws now, for an image's caption: the source and licence of every structure shown (each pair once,
   * in the catalogue's order), and whether MRI template slices are shown. */
  drawnCredits(): { items: { source: string; licence: string }[]; templateSlices: boolean } {
    const seen = new Set<string>();
    const items: { source: string; licence: string }[] = [];
    for (const it of this.items.values()) {
      const on = Object.values(it.nodes).some((n) => n?.visible);
      if (!on) continue;
      const key = `${it.meta.source}\u0000${it.meta.licence}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ source: it.meta.source, licence: it.meta.licence });
    }
    const templateSlices = Object.keys(this.cat.volumes).length > 0 && this.slices.group.children.some((c) => c.visible);
    return { items, templateSlices };
  }

  isIdle(): boolean { return this.loadingCount === 0 && !this.anim && !this.morphAnim.size && this.slices.status !== 'loading'; }

  dispose(): void { this.disposed = true; this.unsubPrefs(); this.endo?.dispose(); this.renderer.dispose(); }

  // ---------------------------------------------------------------- endoscope
  /** Show an endoscope's view (null: the ordinary 3D view only). While its view is the big one, dragging does not turn
   * the 3D view (the page steers the scope instead). */
  setEndoscope(cfg: EndoscopeConfig | null): void {
    const had = !!this.endoCfg;
    this.endoCfg = cfg;
    if (had !== !!cfg) this.applyViewShift();   // (no shift while the 3D view is drawn in a rectangle of its own)
    if (cfg && !this.endo) this.endo = new Endoscope();
    this.controls.enabled = !cfg?.big;
    if (cfg) {
      this.endo!.setPose({ tip: this.toWorld(new THREE.Vector3(...cfg.tip)), dir: this.dirWorld(cfg.dir), up: this.dirWorld(cfg.up) });
      this.endo!.setFloor(cfg.floor ? { centre: this.toWorld(new THREE.Vector3(...cfg.floor.centre)), radiusMm: cfg.floor.radiusMm,
        ap: this.dirWorld(cfg.floor.ap), lat: this.dirWorld([1, 0, 0]), radiusLatMm: cfg.floor.radiusLatMm,
        lambdaMm: cfg.floor.lambdaMm, up: this.dirWorld([0, 0, 1]) } : null);
      this.endoDirty = true;
    }
    this.invalidate();
  }

  /** Whether the endoscope's tip is inside the ventricles (rays from it meet their walls from inside). */
  endoscopeInside(): boolean { return !!this.endoCfg && this.endoInside; }

  /** Whether a point on the screen is over the endoscope's view. */
  inEndoscope(clientX: number, clientY: number): boolean {
    const r = this.endoscopeRects();
    if (!r) return false;
    const h = this.host.getBoundingClientRect();
    const x = clientX - h.left, y = clientY - h.top;
    const inside = (q: DOMRect) => x >= q.x && x <= q.x + q.width && y >= q.y && y <= q.y + q.height;
    return inside(r.endo) && !(this.endoCfg!.big && inside(r.overview));
  }

  /** Where the endoscope's view and the 3D view are drawn, CSS pixels from the host's top left. */
  endoscopeRects(): { endo: DOMRect; overview: DOMRect } | null {
    if (!this.endoCfg) return null;
    const W = this.host.clientWidth, H = this.host.clientHeight;
    const s = Math.round(Math.min(W, H) * (W < 600 ? 0.42 : 0.34));
    const inset = new DOMRect(W - s - 12, H - s - 12, s, s);
    const full = new DOMRect(0, 0, W, H);
    return this.endoCfg.big ? { endo: full, overview: inset } : { endo: inset, overview: full };
  }

  private dirWorld(d: V3t): THREE.Vector3 {
    return new THREE.Vector3(...d).applyMatrix4(RAS_TO_WORLD).normalize();
  }

  private xrayColours = new Map<string, THREE.Color>();
  /** (one colour object for each, the endoscope keeping a material for each) */
  private xrayColour(css: string | null | undefined): THREE.Color | undefined {
    if (!css) return undefined;
    let c = this.xrayColours.get(css);
    if (!c) { c = new THREE.Color(css); this.xrayColours.set(css, c); }
    return c;
  }

  private endoMeshes(): { meshes: EndoMesh[]; ids: string[] } {
    const cfg = this.endoCfg!;
    const hidden = new Set(this.state?.hidden ?? []);
    const meshes: EndoMesh[] = [], ids: string[] = [];
    for (const it of this.items.values()) {
      if (it.kind !== 'mesh') continue;
      const role = cfg.role(it.meta.id, it.meta.category);
      const nodes = Object.values(it.nodes).filter((n): n is THREE.Mesh => !!n);
      if (!role) { meshes.push({ nodes, colour: new THREE.Color(), role: 'behind', visible: false }); ids.push(it.meta.id); continue; }
      let c = this.endoColours.get(it.meta.id);
      if (!c) { c = new THREE.Color(cfg.colour(it.meta.id)); this.endoColours.set(it.meta.id, c); }
      const look = this.plan?.looks.get(it.meta.id) ?? 'hidden';
      meshes.push({ nodes, colour: c, role, visible: look !== 'hidden' && !hidden.has(it.meta.id), look: cfg.look?.(it.meta.id), bulge: cfg.bulge?.(it.meta.id), xray: this.xrayColour(cfg.xray?.(it.meta.id)) });
      ids.push(it.meta.id);
    }
    for (const x of cfg.extra?.() ?? []) { meshes.push(x.mesh); ids.push(x.id); this.extraNames.set(x.id, x.name); }
    return { meshes, ids };
  }

  private tipInside(): boolean {
    const shown = this.endoMeshes().meshes.filter((m) => m.visible);
    const walls = new Set(shown.filter((m) => m.role === 'wall').flatMap((m) => m.nodes));
    if (!walls.size) return false;
    const grid = this.endoSeen.get([...walls, ...shown.filter((m) => m.role === 'inside').flatMap((m) => m.nodes)]);
    const isWall = (n: THREE.Mesh) => walls.has(n);
    const tip = this.endo!.camera.position;
    let inside = 0, n = 0;
    const dists: number[] = [], facing: number[] = [];
    for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as V3t[]) {
      const dir = new THREE.Vector3(...d);
      const h = grid.cast(tip, dir, { accept: isWall })[0];
      if (!h) continue;
      n++;
      dists.push(h.distance);
      if (h.normal.dot(dir) > 0) inside++;
    }
    // the exposure: for what the lens sees (rays over its field, the walls and what lies in the cavity)
    const cam = this.endo!.camera;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), upv = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    for (const a of [-0.6, -0.3, 0, 0.3, 0.6]) for (const b of [-0.6, -0.3, 0, 0.3, 0.6]) {
      if (a * a + b * b > 0.4) continue;
      const h = grid.cast(tip, fwd.clone().addScaledVector(right, a).addScaledVector(upv, b).normalize())[0];
      if (h) facing.push(h.distance);
    }
    // as a camera meters: by the light that comes back (as 1/d² from the light at the tip), so what is near brings
    // the exposure down and does not burn out
    if (facing.length) this.endo!.setExposure(1 / Math.sqrt(facing.reduce((s, d) => s + 1 / Math.max(d, 0.5) ** 2, 0) / facing.length));
    else if (dists.length) this.endo!.setExposure(dists.sort((a, b) => a - b)[Math.floor(dists.length / 2)]);
    if (this.endoCfg?.inside) return this.endoCfg.inside();
    return n > 0 && inside > n / 2;
  }

  private renderEndoscope(): void {
    if (document.body.dataset.webgl === 'off') return;
    if (this.endoDirty) {
      this.endoDirty = false;
      const was = this.endoInside;
      this.endoInside = this.tipInside();
      if (was !== this.endoInside || !this.endoReported) { this.endoReported = true; this.ev.endoscope?.(this.endoInside); }
    }
    const rects = this.endoscopeRects()!;
    const H = this.host.clientHeight;
    const gl = (r: DOMRect) => new THREE.Vector4(r.x, H - r.y - r.height, r.width, r.height);
    const { meshes } = this.endoMeshes();
    // the bodies drawn as bulges of the wall: each mesh as a sphere, as the shapes stand now
    this.endo!.setBulges(meshes.filter((m) => m.visible && m.bulge).flatMap((m) => m.nodes).slice(0, 2).map((n) => {
      const g = geometryOf(n.geometry), V = g.base.slice();
      g.morphs.forEach((D, k) => { const w = n.morphTargetInfluences?.[k] ?? 0; if (w) for (let i = 0; i < V.length; i++) V[i] += w * D[i]; });
      n.updateWorldMatrix(true, false);
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < V.length; i += 3) pts.push(new THREE.Vector3(V[i], V[i + 1], V[i + 2]).applyMatrix4(n.matrixWorld));
      const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length);
      return { centre: c, radiusMm: pts.reduce((a, p) => a + p.distanceTo(c), 0) / pts.length };
    }));
    // (and the selection's outline and x-ray: the endoscope draws the structures its own way)
    const others = [this.markerGroup, this.measureGroup, this.overlayGroup, this.leads.L.group, this.leads.R.group, this.slices.group, ...this.selOverlays];
    const drawOverview = (r: DOMRect, clear: boolean) => {
      const v = gl(r);
      const a = this.camera.aspect;
      this.camera.aspect = r.width / r.height;
      this.camera.updateProjectionMatrix();
      this.renderer.setScissorTest(true);
      this.renderer.setScissor(v.x, v.y, v.z, v.w);
      this.renderer.setViewport(v.x, v.y, v.z, v.w);
      const ac = this.renderer.autoClear;
      this.renderer.autoClear = clear;
      if (!clear) this.renderer.clear(true, true);
      this.renderer.render(this.scene, this.camera);
      this.renderer.autoClear = ac;
      this.camera.aspect = a;
      this.camera.updateProjectionMatrix();
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, this.host.clientWidth, H);
    };
    if (this.endoCfg!.big) {
      this.endo!.render(this.renderer, this.scene, meshes, gl(rects.endo), this.endoInside, others);
      drawOverview(rects.overview, false);
    } else {
      drawOverview(rects.overview, true);
      this.endo!.render(this.renderer, this.scene, meshes, gl(rects.endo), this.endoInside, others);
    }
    this.renderer.setViewport(0, 0, this.host.clientWidth, H);
  }

  /** What the pointer is on in the endoscope's view: what lies in the ventricles, else what shows through the wall
   * (within ENDO_PICK_BEHIND_MM behind it), else the wall. */
  private pickEndo(ndc: THREE.Vector2): PickInfo | null {
    const { meshes, ids } = this.endoMeshes();
    const roleOf = new Map<THREE.Object3D, { role: EndoMesh['role']; id: string; front: boolean }>();
    meshes.forEach((m, i) => { if (m.visible) for (const n of m.nodes) roleOf.set(n, { role: m.role, id: ids[i], front: !!m.bulge }); });
    this.raycaster.setFromCamera(ndc, this.endo!.camera);
    const hits = this.endoPick.get([...roleOf.keys()] as THREE.Mesh[]).cast(this.raycaster.ray.origin, this.raycaster.ray.direction, { all: true });
    if (!hits.length) return null;
    const wall = hits.find((h) => roleOf.get(h.node)!.role === 'wall');
    const inner = hits.find((h) => roleOf.get(h.node)!.role === 'inside');
    // what shows through the wall: the first structure beyond it (one crossing the cavity in front of it is not drawn)
    // (one drawn in front of the others there, if the ray meets it)
    const beyond = hits.filter((h) => roleOf.get(h.node)!.role === 'behind' && (!wall || h.distance >= wall.distance - 0.2));
    const behind = beyond.find((h) => roleOf.get(h.node)!.front) ?? beyond[0];
    let best = wall ?? behind ?? hits[0], behindMm: number | undefined;
    const floor = !!wall && this.onFloor(wall);
    if (inner && (!wall || inner.distance < wall.distance)) best = inner;
    else if (behind && wall && behind.distance - wall.distance < (floor ? ENDO_PICK_FLOOR_MM : ENDO_PICK_BEHIND_MM)) {
      best = behind; behindMm = Math.max(0, behind.distance - wall.distance);
    }
    const id = roleOf.get(best.node)!.id;
    return { id, name: this.items.get(id)?.meta.name ?? this.extraNames.get(id) ?? '', ras: this.toRas(best.point), side: best.node.userData.side ?? null, kind: 'structure', behindMm,
      throughFloor: behindMm !== undefined && floor };
  }

  /** Whether a hit on a wall is on the thin floor of the third ventricle: near its middle, facing down. */
  private onFloor(h: RayHit): boolean {
    const f = this.endoCfg?.floor;
    if (!f) return false;
    const p = this.toRas(h.point);
    const v = p.sub(new THREE.Vector3(...f.centre)), ap = new THREE.Vector3(...f.ap).normalize();
    const a = v.dot(ap), s = v.x, up = v.clone().addScaledVector(ap, -a).setX(0).length();
    if (Math.hypot(a / f.radiusMm, s / f.radiusLatMm, up / f.radiusMm) > 1.1) return false;
    const nr = h.normal.clone().applyMatrix4(new THREE.Matrix4().copy(RAS_TO_WORLD).invert());
    return nr.normalize().z < -0.3;                      // its outward normal points down
  }

  /** A structure's vertices (RAS mm), for distances. */
  structurePoints(id: string): THREE.Vector3[] {
    const it = this.items.get(id);
    if (!it || it.kind !== 'mesh') return [];
    const out: THREE.Vector3[] = [];
    this.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    for (const n of Object.values(it.nodes)) {
      if (!n) continue;
      n.updateMatrixWorld(true);
      const m = new THREE.Matrix4().multiplyMatrices(inv, n.matrixWorld);
      const p = n.geometry.getAttribute('position');
      // with the shapes as drawn now (glTF morph targets are relative)
      const morphs = (n.geometry.morphAttributes.position ?? []).map((a, k) => [a, n.morphTargetInfluences?.[k] ?? 0] as const).filter(([, w]) => w > 0);
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
        for (const [a, w] of morphs) v.add(new THREE.Vector3(a.getX(i), a.getY(i), a.getZ(i)).multiplyScalar(w));
        out.push(v.applyMatrix4(m));
      }
    }
    return out;
  }
}
