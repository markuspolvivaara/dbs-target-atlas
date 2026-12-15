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
 * sbv3-manifest.json (structures) or sbv3-landmarks.json (points; one id per side). It is highlighted, labelled and
 * can be clicked. What the model lacks is not a `find` item: it is in the step's `notShown`.
 */
export interface FindItem { label: string; ids: string[] }

/** How far the bone removal has gone at a step (cumulative). For the retrosigmoid approach there is one stage, the
 * shipped craniotomy piece: 'before' draws it in place, outlined as "to be removed"; 'removed' draws it see-through. */
export type BoneStage = 'before' | 'removed';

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
  /** only on the last step of an approach */
  endpoint?: Sentence[];
  /** one open discussion question, shown as plain text; none where the lab programme gives none */
  question?: string;
  options: StepOption[];
  /** structures at risk: drawn in the one warning style, also where bone covers them (ids as in `find`) */
  atRisk: string[];
  /** the camera the step opens with; a preset turns with the side (Viewer.goPreset) */
  camera: CameraPreset;
  /** the bone removal reached at this step */
  bone: BoneStage;
  /** the brain's shape at this step (a named morph target of the shipped model, 0..1), right side only */
  morphs: Record<string, number>;
  /** what the step names that the model does not have */
  notShown: string[];
  /** a lab statement about the specimen display that matters at this step (shown with the step) */
  specimenNote?: Sentence;
}

export interface Approach {
  id: string;
  name: string;
  station: 'supine' | 'prone';
  /** the skull base model's view this approach is drawn on (its craniotomy, its context) */
  view: string;
  /** the side the shipped craniotomy is cut on */
  cutSide: 'R';
  /** what the camera frames when a step's own landmarks are bone or points only (structure ids) */
  frame: string[];
  steps: Step[];
}
