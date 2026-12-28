/**
 * A swipe on the "at the table" display's text: left for the next step, right for the previous one. Only a touch or a
 * pen (a mouse drag there selects text), only on the text (on the 3D view a drag turns the model), and only a clear
 * sideways stroke: long enough, quick enough, and much more across than up or down (a scroll of the text is not a step).
 */

export const SWIPE_MIN_PX = 60;
export const SWIPE_MAX_MS = 800;
/** across at least this many times up or down */
export const SWIPE_RATIO = 1.8;

/** -1: the previous step, 1: the next, 0: not a swipe. */
export function swipeStep(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  if (ms > SWIPE_MAX_MS || Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < SWIPE_RATIO * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

/** Calls `go` with -1 or 1 when a touch or pen stroke on `el` is a swipe. */
export function bindSwipe(el: HTMLElement, go: (d: -1 | 1) => void): void {
  let start: { x: number; y: number; t: number; id: number } | null = null;
  el.addEventListener('pointerdown', (e) => {
    start = e.pointerType === 'mouse' || !e.isPrimary ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
  });
  el.addEventListener('pointercancel', () => { start = null; });
  el.addEventListener('pointerup', (e) => {
    const s = start;
    start = null;
    if (!s || e.pointerId !== s.id) return;
    const d = swipeStep(e.clientX - s.x, e.clientY - s.y, e.timeStamp - s.t);
    if (d) go(d);
  });
}
