import type { FigRef, FindItem, Sentence, StepOption } from '../types';

/**
 * What the four approaches' step files share: how a sentence is written as data, the reference ids they cite, and the
 * lab's statement for the specimen display.
 *
 * A sentence is `sourced` only where the support map (.claude/dissection-module/refs/REPORT.txt) marks it fully
 * supported by the papers read in full; partly supported, contradicted, "needs a source" and lab instructions are the
 * lab's own text, with no paper (the owner's decision of 15 December 2026). What a paper does beyond or differently
 * from the lab is an option, with its paper.
 */

export const src = (text: string, refIds: string[], fig?: FigRef[]): Sentence => ({ text, refIds, kind: 'sourced', ...(fig ? { fig } : {}) });
export const lab = (text: string): Sentence => ({ text, refIds: [], kind: 'lab' });
export const opt = (text: string, refIds: string[], fig?: FigRef[]): StepOption => ({ text, refIds, ...(fig ? { fig } : {}) });
/** a landmark point named for both sides (a step is done on either side) */
export const both = (name: string): string[] => [`lm_${name}_r`, `lm_${name}_l`];
export const find = (label: string, ...ids: string[]): FindItem => ({ label, ids });
/** a point this module locates on the CT, both sides (src/data/generated/dissection-manifest.json, its landmarks) */
export const dxBoth = (name: string): string[] => [`lm_dx_${name}_r`, `lm_dx_${name}_l`];
/** a stage's piece of bone, both sides (named as bone: from the step that takes it, its piece drawn removed) */
export const piece = (approach: string, stage: string): string[] => [`dx_${approach}_r__${stage}`, `dx_${approach}_l__${stage}`];

// the papers (the ten read in full; ids as the site has them, or this module's own: src/dissection/references.ts)
export const RR = 'rodriguezrubio2021';
export const SEVGI = 'sevgi2026';
export const SIGNORETTI = 'signoretti2025';
export const PAYMAN = 'payman2022';
export const LUZZI = 'luzzi2022';
export const FLORES = 'floresjusta2021';
export const TAYEBI = 'tayebimeybodi2023';
export const MISHRA = 'mishra2017';
export const OTA = 'ota2016';
export const NGUYEN = 'nguyenhd2026';

/** The lab's statement for the specimen display (the owner's prompt: say it plainly where it matters). */
export const SPECIMEN_NOTE: Sentence = lab('An empty posterior fossa exaggerates the working angle.');

/** What no step can show on today's model. */
export const NO_DURA = 'The dura and the dural opening: the model has no dura.';
