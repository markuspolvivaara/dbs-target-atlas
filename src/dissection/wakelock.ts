/**
 * Keeping the screen awake in the "at the table" display: the Screen Wake Lock API, asked for on entering the display
 * and again whenever the page becomes visible (a browser lets the lock go when the tab is hidden), let go on leaving
 * it. Where the API is missing, or the browser refuses (no secure context, a power saver, a policy), the page says so in
 * one plain line and the reader keeps the screen on. No video-loop tricks.
 */

/** 'off': not wanted; 'pending': asked for; 'on': held; 'unavailable': this browser has no wake lock; 'refused': it
 * would not give one */
export type AwakeState = 'off' | 'pending' | 'on' | 'unavailable' | 'refused';

interface Sentinel { released: boolean; release(): Promise<void>; addEventListener(t: 'release', fn: () => void): void }
interface WakeLockApi { request(type: 'screen'): Promise<Sentinel> }
export interface AwakeEnv {
  navigator: { wakeLock?: WakeLockApi };
  document: { visibilityState: string; addEventListener(t: 'visibilitychange', fn: () => void): void };
}

export class ScreenAwake {
  private want = false;
  private lock: Sentinel | null = null;
  private asking: Promise<void> | null = null;
  state: AwakeState = 'off';

  constructor(private onState: (s: AwakeState) => void = () => {}, private env: AwakeEnv = { navigator: navigator as unknown as AwakeEnv['navigator'], document }) {
    env.document.addEventListener('visibilitychange', () => { if (this.want && env.document.visibilityState === 'visible') void this.ask(); });
  }

  /** Wanted (the display is on) or not; asks for the lock, or lets it go. */
  set(on: boolean): void {
    if (on === this.want) return;
    this.want = on;
    if (on) void this.ask();
    else {
      const l = this.lock;
      this.lock = null;
      if (l && !l.released) void l.release().catch(() => {});
      this.setState('off');
    }
  }

  private setState(s: AwakeState): void {
    if (s === this.state) return;
    this.state = s;
    this.onState(s);
  }

  private ask(): Promise<void> {
    const api = this.env.navigator.wakeLock;
    if (!api || typeof api.request !== 'function') { this.setState('unavailable'); return Promise.resolve(); }
    if (this.lock && !this.lock.released) return Promise.resolve();
    if (this.asking) return this.asking;
    // (a hidden page is refused: it asks again when it becomes visible)
    if (this.env.document.visibilityState !== 'visible') return Promise.resolve();
    this.setState('pending');
    this.asking = api.request('screen').then((l) => {
      if (!this.want) { void l.release().catch(() => {}); return; }
      this.lock = l;
      l.addEventListener('release', () => { if (this.lock === l) { this.lock = null; if (this.want) this.setState('pending'); } });
      this.setState('on');
    }, () => { if (this.want) this.setState('refused'); }).finally(() => { this.asking = null; });
    return this.asking;
  }
}
