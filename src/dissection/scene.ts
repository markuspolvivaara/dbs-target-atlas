import type { V3 } from '../state';
import type { Look } from '../viewer/materials';
import type { SceneSource } from '../viewer/scene';
import { geomOf, kindOf, LM, SB } from '../skullbase';
import { FLOOR_CUT_MM, SB_GROUP } from '../skullbase/groups';
import { skullPlan, skullScene, type SkullPlan } from '../skullbase/scene';
import { DEFAULT_APPROACH, DISSECTION_APPROACH, stepOf } from './index';
import type { DissectionState } from './state';
import type { Approach, Step } from './types';

/**
 * The dissection page's 3D view, planned from a step's data on the skull base model (v3): the approach's own view in
 * the skull base module (skullPlan), then
 * - the step's landmarks highlighted (drawn in full, outlined and shown through what covers them, labelled by the page),
 *   everything else of the view dimmed but present (the 'context' look);
 * - the structures at risk in the one warning style (ScenePlan.warn);
 * - the bone: before the step that removes it the skull is whole, with the outline of the piece the next stage takes
 *   in the "to be removed" colour (ScenePlan.toRemove); from that step on the shipped craniotomy piece is drawn
 *   see-through as in the skull base module; on the left, where no craniotomy is cut, the skull is whole at every step;
 * - the specimen display: the brain, brainstem and cerebellum hidden, the vault opened with the skull base module's
 *   horizontal cut (FLOOR_CUT_MM, its "cut away above the cranial floor").
 */

export interface DissectionPlan extends SkullPlan { step: number }

/** the vault's cut in the specimen display: the skull base module's own cut-away above the cranial floor (mm above the
 * hypophysial fossa) */
export const SPECIMEN_CUT_MM = FLOOR_CUT_MM;

/** what the specimen display hides: a lab's specimen has no brain */
const BRAIN_KINDS = new Set(['brain', 'hindbrain', 'ventricle']);

const side = (s: Pick<DissectionState, 'hemi'>): 'L' | 'R' => (s.hemi === 'L' ? 'L' : 'R');

/** A find item's ids that this side shows: a landmark point of the other side is not, nor the craniotomy piece on the
 * side where none is cut. */
export function idsOnSide(ids: readonly string[], sd: 'L' | 'R', a: Approach): string[] {
  const removed = geomOf(a.id)?.removed;
  return ids.filter((id) => {
    const lm = LM.get(id);
    if (lm) return lm.side === sd || lm.side === 'M';
    if (id === removed) return sd === a.cutSide;
    return SB.has(id);
  });
}

/** The ids a step highlights (all steps' for the overview), on one side. */
export function findIds(a: Approach, step: Step | undefined, sd: 'L' | 'R'): string[] {
  const items = step ? step.find : a.steps.flatMap((x) => x.find);
  return [...new Set(items.flatMap((f) => idsOnSide(f.ids, sd, a)))];
}

/** The camera "from inside": from above the cut, in front of and medial to the step's opening, looking out at the
 * posterior fossa's wall (the vault open: the prone lab's second view). On the side shown; RAS mm. */
export function insideAim(focus: V3, sd: 'L' | 'R'): { position: V3; target: V3 } {
  const dir = [-0.55 * (sd === 'L' ? -1 : 1), 0.55, 0.63];
  const n = Math.hypot(...dir), dist = 120;
  return { target: focus, position: focus.map((v, i) => Math.round((v + (dir[i] / n) * dist) * 10) / 10) as V3 };
}

/** The centre of a set of structures and landmarks on one side (their centroids, as the viewer frames them). */
function centreOf(ids: string[], sd: 'L' | 'R'): V3 | null {
  const pts: V3[] = [];
  for (const id of ids) {
    const lm = LM.get(id);
    if (lm) { pts.push(lm.ras as V3); continue; }
    const c = SB.get(id)?.centroid?.[sd];
    if (c) pts.push(c as V3);
  }
  if (!pts.length) return null;
  return [0, 1, 2].map((i) => pts.reduce((t, p) => t + p[i], 0) / pts.length) as V3;
}

/**
 * The next stage of bone at a step, drawn "to be removed": before the step that takes it, on the side the craniotomy is
 * cut on (none on the overview, from that step on, or on the other side). For the retrosigmoid approach: steps 1 to 3
 * show the opening that step 4 takes.
 */
export function toRemoveOf(a: Approach, step: Step | undefined, sd: 'L' | 'R'): string[] {
  const geom = geomOf(a.id);
  if (!geom || !step || step.bone !== 'before' || sd !== a.cutSide) return [];
  // (the stage is the approach's next one: a later step removes it)
  return a.steps.some((x) => x.n > step.n && x.bone === 'removed') ? [geom.removed] : [];
}

export function dissectionPlan(s: DissectionState): DissectionPlan {
  const a = DISSECTION_APPROACH.get(s.approach) ?? DISSECTION_APPROACH.get(DEFAULT_APPROACH)!;
  const step = stepOf(a.id, s.step);
  const sd = side(s);
  const base = skullPlan(a.view, s.sel);
  const geom = geomOf(a.id);
  const looks = new Map<string, Look>(base.looks);
  const find = findIds(a, step, sd);
  const findSet = new Set(find);
  // the bone: whole before the craniotomy (the piece it takes outlined "to be removed") and on the side without one;
  // from the craniotomy on, as the skull base module's view draws it (cut bones, the piece removed see-through)
  const whole = (step?.bone ?? 'removed') === 'before' || sd !== a.cutSide;
  if (whole && geom) {
    for (const id of geom.bones) {
      looks.set(id, 'hidden');
      const w = SB.get(id)?.replaces;
      if (w) looks.set(w, 'primary');
    }
    looks.set(geom.removed, 'hidden');
  }
  const toRemove = toRemoveOf(a, step, sd);
  // the step's landmarks in full, the rest of the view dimmed but present (the bones stay as the specimen's)
  for (const [id, look] of looks) {
    const st = SB.get(id);
    if (!st || look === 'hidden' || st.type === 'bone' || id === geom?.removed) continue;
    looks.set(id, findSet.has(id) ? 'primary' : 'context');
  }
  for (const id of find) if (SB.has(id) && SB.get(id)!.type !== 'bone' && id !== geom?.removed) looks.set(id, 'primary');
  if (s.specimen) for (const [id] of looks) if (BRAIN_KINDS.has(kindOf(SB.get(id)!))) looks.set(id, 'hidden');
  const meshes = find.filter((id) => SB.has(id) && looks.get(id) !== 'hidden');
  const lms = find.filter((id) => LM.has(id));
  if (s.sel && LM.has(s.sel) && !lms.includes(s.sel)) lms.push(s.sel);
  // (framed on what the step draws in full; a step of bone and points only, on the approach's own region)
  const soft = meshes.filter((id) => SB.get(id)!.type !== 'bone');
  const focusIds = soft.length ? meshes : a.frame;
  const centre = centreOf(focusIds.length ? focusIds : lms, sd);
  return {
    ...base,
    title: step ? `${a.name}, step ${step.n}: ${step.title}` : `${a.name}: overview`,
    looks,
    markers: lms.map((id) => ({ targetId: id, primary: true })),
    camera: step?.camera ?? 'retrosigmoid',
    focusIds,
    minRadius: !step || step.bone === 'before' ? 80 : step.n === 4 ? 50 : 45,
    // (outlined and seen through bone; a selection takes their place while it is shown)
    outline: meshes.filter((id) => id !== geom?.removed && SB.get(id)?.type !== 'bone'),
    warn: (step?.atRisk ?? []).filter((id) => looks.get(id) && looks.get(id) !== 'hidden'),
    ...(toRemove.length ? { toRemove } : {}),
    ...(centre ? { aim: insideAim(centre, sd) } : {}),
    group: SB_GROUP.has(a.view) ? a.view : base.group,
    step: step?.n ?? 0,
  };
}

export const dissectionScene: SceneSource<DissectionState, DissectionPlan> = {
  catalog: skullScene.catalog,
  plan: dissectionPlan,
  planKey: (s) => `${s.approach}|${s.step}|${side(s)}|${s.specimen ? 'specimen' : 'brain'}|${s.sel}`,
};
