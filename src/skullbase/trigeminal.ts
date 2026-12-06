import { z } from '../zod';
import { SB_MODEL } from './model';

/**
 * The trigeminal neuralgia views' geometry, measured on each model by pipeline/skullbase_trigeminal.py
 * (src/data/generated/sbv3-trigeminal.json, sb-trigeminal.json; v2 has none): the points they add as landmarks, the
 * microvascular decompression's root entry zone, camera and neighbours (v3 only: on Z-Anatomy the root enters the front of
 * the pons, which hides it from the retrosigmoid side), and the percutaneous needle along Härtel's trigeminal axis, from
 * just above the middle of the trigeminal impression (found by rule on the bone under the nerve) out through the right
 * foramen ovale, with the foramen's measured size (v3 only too, the owner's decision of 1 December 2026: Z-Anatomy's nerve
 * runs 12.6 mm above its petrous apex, and no straight line from the apex below it through its foramen ovale clears its
 * bone; v1's file keeps its right foramen ovale's landmark and size, which no view of v1's shows).
 * Coordinates are each model's own mm (x right, y front, z up). Loaded with the page's own model
 * chunk (data-v3.ts, data-v1.ts), so a page does not ship the other model's file.
 */
const V3 = z.tuple([z.number(), z.number(), z.number()]);
const Pose = z.object({ position: V3, target: V3 });
/** a point the views add (index.ts LandmarkSchema's shape; index.ts parses it again with that schema) */
const TnLandmark = z.object({
  id: z.string().regex(/^lm_[a-z0-9_]+$/), name: z.string(), bone: z.string(), part: z.string().nullable(), ras: V3,
  side: z.enum(['L', 'R', 'M']), boneFrom: z.string(), distanceToBoneMm: z.number(), placed: z.string().min(1),
});
const Mvd = z.object({
  side: z.literal('R'),
  /** where the trigeminal nerve as drawn meets the pons */
  rootEntry: V3,
  /** the nerve's point nearest the superior petrosal sinus, and the length along the nerve from the root entry to it */
  porus: V3, cisternalMm: z.number(),
  /** inside the posterior fossa along the petrous ridge, aimed at the root entry */
  camera: Pose, cameraToRootMm: z.number(),
  /** share of the camera-facing surface of the root's first 10 mm the camera sees (the retrosigmoid shape at 1), % */
  rootVisiblePct: z.number(),
  /** from the root entry down to the centre of the retrosigmoid opening */
  craniotomyBelowRootMm: z.number(),
  arteries: z.array(z.object({ name: z.string(), toRootMm: z.number(), where: z.string() })).min(1),
  nerves: z.array(z.object({ name: z.string(), fromRootMm: z.number(), belowMm: z.number() })),
});
/** a line pointing inward and up, in the model's axes: from the vertical; toward the midline seen from the front; backward
 * seen from the side */
const Angles = z.object({ fromVerticalDeg: z.number(), medialDeg: z.number(), backwardDeg: z.number() });
const Needle = z.object({
  side: z.literal('R'),
  outer: V3, crossing: V3, tip: V3,
  tipAt: z.literal('the trigeminal impression'),
  /** the trigeminal impression's middle, by rule: the point of the bone's upper surface below the middle of
   * the trigeminal nerve's run across the petrous apex, from the apex's front edge to its back edge (runMm along the nerve);
   * the tip liftMm straight above it, and how far the tip lies from the porus trigeminus and the Meckel's cave landmark;
   * the axis itself (from the middle on the bone through the foramen's centre): its angles, its angle to the drawn needle
   * and the bone as drawn it would cross */
  impression: z.object({
    middle: V3, liftMm: z.number().positive(), front: V3, back: V3, runMm: z.number().positive(),
    tipFromPorusMm: z.number(), tipFromCaveMm: z.number(),
    axis: z.object({ angles: Angles, toNeedleDeg: z.number().min(0), boneCrossedMm: z.number().min(0) }),
  }),
  ovaleCentre: V3, crossingFromCentreMm: z.number(),
  tipBeyondCrossingMm: z.number(), outerBelowCrossingMm: z.number(),
  angles: Angles,
  boneCrossedMm: z.number(),
  /** the largest radius of a rod along it that no bone enters (the drawn shaft is no thicker), mm */
  clearanceMm: z.number().positive(),
  /** within 6 mm: atMm along the line from the crossing, positive outward (down), negative inward (up) */
  nearest: z.array(z.object({ name: z.string(), mm: z.number(), atMm: z.number() })),
  lateralAim: z.object({ lineAheadOfMeatusMm: z.number(), eminenceAheadOfMeatusMm: z.number() }),
  views: z.object({ along: Pose, overview: Pose }),
  openingSeenAlongMm2: z.number(),
  /** the CT itself along the line (bone: above boneHU): the highest value along the drawn needle; where the line, carried on
   * straight past its outer end, first meets CT bone, and where the CT's data end (mm below the crossing; null: neither) */
  ct: z.object({ boneHU: z.number(), maxHU: z.number(), carriedOnBoneAtMm: z.number().nullable(), dataEndMm: z.number().nullable() }),
});
const Size = z.object({ lengthMm: z.number(), widthMm: z.number(), areaMm2: z.number(), how: z.string().min(1) });
export const TrigeminalSchema = z.object({
  model: z.enum(['v3', 'zanatomy']),
  landmarks: z.array(TnLandmark),
  mvd: Mvd.nullable(),
  /** the percutaneous needle (v3; null on v1, which has no such view) */
  needle: Needle.nullable(),
  ovale: Size.extend({ side: z.literal('R'), ct: Size.nullable() }),
});
export type Trigeminal = z.infer<typeof TrigeminalSchema>;
export type NeedlePath = NonNullable<Trigeminal['needle']>;
export type MvdGeometry = NonNullable<Trigeminal['mvd']>;

const PAGE = SB_MODEL === 'v3' ? await import('./data-v3') : SB_MODEL === 'zanatomy' ? await import('./data-v1') : null;
/** The page's model's trigeminal neuralgia geometry (null on v2). */
export const TRIGEMINAL: Trigeminal | null = PAGE ? TrigeminalSchema.parse(PAGE.default.trigeminal) : null;

/** The needle as the legend, the text version and a link's hid= name it. */
/** the drawn shaft's radius, mm: a 0.9 mm needle's, or the room the bone as drawn leaves round the line where that is
 * less, but never under NEEDLE_MIN_RADIUS_MM (thinner it could not be seen): where the room is smaller still, the shaft is
 * drawn a little wider than its room, and the texts say so (needleRoomText) */
export const NEEDLE_RADIUS_MM = 0.45;
export const NEEDLE_MIN_RADIUS_MM = 0.15;
export const needleRadiusMm = (n: NeedlePath): number => Math.max(NEEDLE_MIN_RADIUS_MM, Math.min(NEEDLE_RADIUS_MM, n.clearanceMm));
/** the room round the line and how thick the needle is drawn, for the view's texts (a draft: the owner's wording) */
export function needleRoomText(n: NeedlePath): string {
  const r = needleRadiusMm(n);
  return `The bone as drawn leaves ${n.clearanceMm} mm of room round the line at its tightest. `
    + (r <= n.clearanceMm ? `The needle is drawn that thin (${r} mm in radius).`
      : `The needle is drawn ${r} mm in radius, the thinnest it is drawn: a little wider than its room in the bone as drawn, which shows only about a third of the CT’s opening.`);
}
export const NEEDLE_ID = 'tn_needle';
export const NEEDLE_NAME = 'Needle path (drawn by rule)';
