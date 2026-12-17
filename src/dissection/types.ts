import type { CameraPreset } from '../data/schema';

/**
 * The skull base dissection module's content, as data: one record per step of an approach, kept apart from the code
 * that draws it (src/ui/dissection-atlas.ts). The fields are the owner's prompt's "One step, as data" with the plan's
 * additions (.claude/dissection-module/PLAN.md, sections 2 and 9): every sentence says whether it rests on a paper or
 * is the lab's own rule, a step lists what a paper does beyond the lab's limit as an option with its paper, and what
 * the model lacks is listed under "Not shown".
 */

/** A figure or table of a paper, cited by its label (the picture itself is never copied onto the site). */
export interface FigRef { ref: string; label: string }

/**
 * One sentence of a step. `sourced`: it rests on the papers in `refIds` (at least one); `lab`: the lab programme's
 * own instruction or limit, with no paper. It is the step's default text and is shown with no mark (the `kind` field is for
 * the tests and the data only).
 */
export interface Sentence {
  text: string;
  refIds: string[];
  fig?: FigRef[];
  kind: 'sourced' | 'lab';
}

/** What a paper does beyond the lab's limit, shown as an optional choice with its paper (never as the rule). */
export interface StepOption { text: string; refIds: string[]; fig?: FigRef[] }

/**
 * A landmark of the step: its name as the step says it, and the model's ids that stand for it, quoted exactly from
 * sbv3-manifest.json (structures) or sbv3-landmarks.json (points; one id per side), or, on a step drawn on the
 * craniocervical model (Step.scene 'ccj'), from dissection-ccj.json. It is highlighted, labelled and
 * can be clicked. What the model lacks is not a `find` item: it is in the step's `notShown`.
 */
export interface FindItem { label: string; ids: string[] }

/**
 * How far the bone removal has gone at a step (cumulative), on both sides: 'before', the skull whole; else the last
 * stage of the approach taken by this step, by its id in src/data/generated/dissection-manifest.json (src/dissection/
 * bone.ts: the clinoidectomy's 'craniotomy', 'ridge', 'roof', 'clinoid'; the Kawase approach's 'craniotomy', 'rhomboid';
 * the retrosigmoid's 'craniotomy'; the far lateral's 'craniotomy', 'extension'). The pieces taken are drawn see-through
 * as in the skull base module's views; the next one is outlined "to be removed" before the step that takes it.
 */
export type BoneStage = string;

/**
 * A structure a step's model draws by rule, with its course in sentences that rest on the papers (shown with the
 * skull base module's mark for a structure drawn by rule) and how wide it is drawn.
 */
export interface RuleDrawn {
  /** the structure's id in the step's model */
  id: string;
  /** its name as the card says it */
  name: string;
  course: Sentence[];
  /** how thick it is drawn, and that this is not to scale where no paper gives a figure */
  width: string;
  /** what was looked for on this model's own CT, said as such */
  onModel?: string[];
}

export interface Step {
  /** `<approach>-<n>` */
  id: string;
  approach: string;
  station: 'supine' | 'prone';
  /** 1 = the first */
  n: number;
  title: string;
  /** one to three short instructions */
  do: Sentence[];
  find: FindItem[];
  /** what must stay covered or intact, and the stop rule */
  limits: Sentence[];
  /** what to do when the specimen lacks the structure or the plane */
  ifMissing: Sentence[];
  /** only on the last step of an approach, and only where the lab programme gives one */
  endpoint?: Sentence[];
  options: StepOption[];
  /** structures at risk: drawn in the one warning style, also where bone covers them (ids as in `find`) */
  atRisk: string[];
  /** the camera the step opens with; a preset turns with the side (Viewer.goPreset) */
  camera: CameraPreset;
  /** the bone removal reached at this step */
  bone: BoneStage;
  /** how far round its landmarks the camera frames (mm; default 80 before the craniotomy, 45 after) */
  radius?: number;
  /** ... on a wide, short stage (width at least 1.5 times its height: a tablet held upright at the table), in the table
   * display only: the step's region rather than the whole head (left out: `radius`) */
  wideRadius?: number;
  /** the brain's shape at this step (a named morph target of the shipped model, 0..1), right side only (MORPH_SIDE) */
  morphs: Record<string, number>;
  /** what the step names that the model does not have */
  notShown: string[];
  /** a lab statement about the specimen display that matters at this step (shown with the step) */
  specimenNote?: Sentence;
  /** the model the step is drawn on: none, the skull base model; 'ccj', the Spine module's craniocervical model, from
   * another person's CT, shown on its own (the far lateral approach's steps 1 and 2: src/dissection/ccj.ts) */
  scene?: 'ccj';
  /** what the step's model draws by rule, with its course and sources */
  drawn?: RuleDrawn[];
}

export interface Approach {
  id: string;
  name: string;
  station: 'supine' | 'prone';
  /** the skull base model's view this approach is drawn on (its craniotomy, its context) */
  view: string;
  /** the skull base approach whose craniotomy pieces the steps draw (src/skullbase/approaches.ts; geomOf) */
  geom: string;
  /** the line that says what the "to be removed" outline is, before the step that takes it, by the stage that step
   * reaches (`{n}`: that step's number); without one: "The bone that step {n} removes: outlined in this colour." */
  toRemoveNote?: Record<string, string>;
  /** the lab's statement for the specimen display, shown with every step while it is on (the prone approaches: the
   * empty posterior fossa) */
  specimenNote?: Sentence;
  /** what the camera frames when a step's own landmarks are bone or points only (structure ids; a piece of this
   * module's bone named for both sides, as in `find`, frames the side shown) */
  frame: string[];
  /** how far nearer the camera the "to be removed" outline is depth-tested, per side (mm), where the next stage lies
   * deeper under the bone in front of it in the steps' own view than the viewer's default (15 mm) reaches; kept short of
   * the skull's width, so that the outline never shows through the whole head */
  toRemoveReachMm?: Partial<Record<'L' | 'R', number>>;
  /** the sides on which the next stage lies hidden under the bone round the opening in the steps' own view, so that its
   * outline shows only with the calvarium removed (a longer reach would draw it on the skull's outer face): their note
   * and legend row say where it shows */
  toRemoveFromAbove?: ('L' | 'R')[];
  steps: Step[];
}
