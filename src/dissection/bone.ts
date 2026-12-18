import dxJson from '../data/generated/dissection-manifest.json';
import { ManifestStructureSchema, type ManifestStructure } from '../data/schema';
import { LandmarkSchema, LM, SB, type Landmark } from '../skullbase';
import { z } from '../zod';

/**
 * The bone removal of the four approaches on both sides and in stages, and the landmark points the steps name that the
 * skull base model does not have (milestone 4 of the skull base dissection module). Read from
 * src/data/generated/dissection-manifest.json, which pipeline/skullbase_v3_dissection.py writes: on this CT's skull,
 * by the skull base module's own rules for its craniotomies, each side from its own landmarks and sinuses.
 *
 * Per approach and side: `copies`, the bones its stages cut (that side's half only: the page shows one side at a time),
 * each standing in for its whole bone once a stage is reached; `stages`, the pieces in the order the steps take them,
 * each as bone (`bone`, drawn as bone until its stage) and as bone removed (`removed`, the same mesh drawn see-through);
 * `outline`, pieces that are only ever outlined (the far lateral's condylar extension). The right retrosigmoid shares the
 * skull base module's own pieces (`shared`).
 */

const MeasuredSchema = z.record(z.string(), z.unknown());
const StageSchema = z.object({ id: z.string(), name: z.string(), bone: z.string().nullable(), removed: z.string(), measured: MeasuredSchema });
const OutlineSchema = z.object({ id: z.string(), name: z.string(), bone: z.string(), measured: MeasuredSchema });
const SideSchema = z.object({
  copies: z.array(z.string()).min(1),
  shared: z.string().optional(),
  stages: z.array(StageSchema).min(1),
  outline: z.array(OutlineSchema),
  guide: z.string().optional(),
  info: z.unknown(),
});
const DxSchema = z.object({
  generatedBy: z.string(),
  note: z.string(),
  structures: z.array(ManifestStructureSchema),
  approaches: z.record(z.string(), z.object({ R: SideSchema, L: SideSchema })),
  located: z.unknown(),
  landmarks: z.array(LandmarkSchema),
  checks: z.record(z.string(), z.unknown()),
});

export type DxStage = z.infer<typeof StageSchema>;
export type DxSide = z.infer<typeof SideSchema>;
export const DX_DATA = DxSchema.parse(dxJson);
export const DX_STRUCTURES: ManifestStructure[] = DX_DATA.structures;
export const DX = new Map(DX_STRUCTURES.map((s) => [s.id, s]));
export const DX_LANDMARKS: Landmark[] = DX_DATA.landmarks;
export const DX_LM = new Map(DX_LANDMARKS.map((l) => [l.id, l]));

/** One side of an approach's bone removal (undefined for an approach the module draws no stages for). */
export function boneOf(approach: string, sd: 'L' | 'R'): DxSide | undefined {
  return DX_DATA.approaches[approach]?.[sd];
}

/** An approach's stages, in the order the steps reach them (the same on both sides). */
export function stageIds(approach: string): string[] {
  return boneOf(approach, 'R')?.stages.map((x) => x.id) ?? [];
}

/** The side a piece of this module's bone stands on (its copies, pieces and guides carry one side's node only). */
const SIDE_OF = new Map<string, 'L' | 'R'>();
for (const sides of Object.values(DX_DATA.approaches)) {
  for (const sd of ['L', 'R'] as const) {
    const b = sides[sd];
    for (const id of [...b.copies, ...b.stages.flatMap((x) => [x.bone, x.removed]), ...b.outline.map((x) => x.bone), ...(b.guide ? [b.guide] : [])]) {
      if (id && DX.has(id)) SIDE_OF.set(id, sd);
    }
  }
}
export const dxSideOf = (id: string): 'L' | 'R' | undefined => SIDE_OF.get(id) ?? (DX_LM.get(id)?.side as 'L' | 'R' | undefined);

/**
 * What one of this module's structures is, for the mark on its card (the review's MOD-2): a side's `copy` of a bone its
 * stages cut (this CT's own bone), a `piece` cut out of that bone by rule (a stage's piece, as bone or as bone removed,
 * or a piece only ever outlined), or a `guide` drawn by rule (the left Kawase rhomboid's outline).
 */
export type DxKind = 'copy' | 'piece' | 'guide';
const KIND_OF = new Map<string, DxKind>();
for (const sides of Object.values(DX_DATA.approaches)) {
  for (const sd of ['L', 'R'] as const) {
    const b = sides[sd];
    for (const id of b.copies) KIND_OF.set(id, 'copy');
    for (const id of [...b.stages.flatMap((x) => [x.bone, x.removed]), ...b.outline.map((x) => x.bone)]) if (id) KIND_OF.set(id, 'piece');
    if (b.guide) KIND_OF.set(b.guide, 'guide');
  }
}
export const dxKindOf = (id: string): DxKind | undefined => (DX.has(id) ? KIND_OF.get(id) : undefined);

/** For a stage piece drawn as bone: its stage, approach and side (so a step's Find can name it by the one id). */
export const PIECE_OF = new Map<string, { approach: string; sd: 'L' | 'R'; stage: DxStage }>();
for (const [approach, sides] of Object.entries(DX_DATA.approaches)) {
  for (const sd of ['L', 'R'] as const) for (const stage of sides[sd].stages) if (stage.bone) PIECE_OF.set(stage.bone, { approach, sd, stage });
}

/**
 * The structures and points of this module's own made known to the skull base module's lookups (SB, LM) on the
 * dissection page, so that the shared code that names, colours, lists and labels a structure by its id (the legend's
 * rows, the labels, the cards) treats them as the model's own. The skull base page never loads this file: its maps
 * stay as they are. Called once, by the dissection's scene.
 */
let registered = false;
export function registerDissectionData(): void {
  if (registered) return;
  registered = true;
  for (const s of DX_STRUCTURES) if (!SB.has(s.id)) SB.set(s.id, s);
  for (const l of DX_LANDMARKS) if (!LM.has(l.id)) LM.set(l.id, l);
}
