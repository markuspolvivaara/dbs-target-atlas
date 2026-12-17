import ccjJson from '../data/generated/dissection-ccj.json';
import { ManifestStructureSchema, type ManifestStructure } from '../data/schema';
import { z } from '../zod';

/**
 * The craniocervical model the far lateral approach's first two steps are drawn on (milestone 5 of the skull base
 * dissection module): the Spine module's junction model, from another adult's CT (VerSe sub-gl090, CC BY-SA 4.0), with
 * the V3 segment of the vertebral artery drawn on it by rule. Read from src/data/generated/dissection-ccj.json, which
 * pipeline/spine_ccj.py --artery writes: copies of the junction's entries in the Spine module's manifest, and the
 * artery's own. Its frame is that CT's (RAS mm from the tip of the dens): it is shown as a scene of its own, never
 * with the skull base model, and is not registered to it.
 */

const CcjSchema = z.object({
  generatedBy: z.string(),
  note: z.string(),
  structures: z.array(ManifestStructureSchema),
  artery: z.object({ radiusMm: z.number(), found: z.record(z.string(), z.unknown()) }),
});

export const CCJ_DATA = CcjSchema.parse(ccjJson);
export const CCJ_STRUCTURES: ManifestStructure[] = CCJ_DATA.structures;
export const CCJ = new Map(CCJ_STRUCTURES.map((s) => [s.id, s]));

/** the artery drawn by rule on this model */
export const CCJ_ARTERY = 'sp_ccj_vertebral_artery';

/** The structures of this model labelled at their point nearest the step's framing centre that the step's own view
 * shows (DissectionPlan.labelNear), whose centroid lies off them: the artery, long and curved (its label pointed at C1's
 * bone), and C1, a ring (its label pointed into the spinal canal). Measured on far lateral steps 1 and 2, both sides:
 * the roots' and the occiput's centroids lie on them in these views, and the roots' points nearest the centre lie under
 * C1's arch; the left artery's nearest point, its end, lies behind the dural sac in step 1's view, so the point is the
 * nearest one seen (.claude/dissection-module/M6-FIX3-REPORT.txt, V3 and its follow-up). */
export const CCJ_LABEL_NEAR: ReadonlySet<string> = new Set([CCJ_ARTERY, 'sp_ccj_c1']);

/** The one line a step on this model says (and the Sources and Credits pages say at more length). */
export const CCJ_NOTE = 'Drawn on another person’s CT: the Spine module’s craniocervical model, in its own frame, not the skull base model of the other steps.';

/** The skull base module's mark for a structure drawn by rule (src/ui/skullbase-atlas.ts, a structure's card). */
export const RULE_NOTE = 'Drawn by rule, not segmented: its course is illustrative.';
