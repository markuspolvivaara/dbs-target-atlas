import { describe, expect, it } from 'vitest';
import { parsePrefs } from '../../src/viewer/viewprefs';
import { legendShift } from '../../src/ui/legendbox';

describe('view options kept in the browser', () => {
  it('reads back what was stored, and puts defaults for anything missing or unknown', () => {
    expect(parsePrefs({})).toEqual({ fadeOthers: false, legend: 'float', legendShut: false });
    expect(parsePrefs(null)).toEqual({ fadeOthers: false, legend: 'float', legendShut: false });
    expect(parsePrefs({ fadeOthers: true, legend: 'dock', legendShut: true })).toEqual({ fadeOthers: true, legend: 'dock', legendShut: true });
    // (a value from a newer or broken page)
    expect(parsePrefs({ legend: 'left', legendShut: 'yes', fadeOthers: 1 })).toEqual({ fadeOthers: false, legend: 'float', legendShut: false });
  });
});

// the review of 2026-11-30, R1-2: the open legend moved the picture's centre right by half its width whatever the
// stage's size, and in a 1024 × 768 window the skull left the stage's right edge
describe('the legend’s shift of the picture', () => {
  // (the stage of a W × H window: the panel is 410 px wide, 470 from 1400 px; the header and the notice take about 83 px)
  it('half the legend’s width where the stage has the room beside the framed square, less or none where it has not', () => {
    // a wide stage (1920 × 1080): half the legend's width
    expect(legendShift(250, 1450, 997)).toBe(125);
    expect(legendShift(380, 1450, 997)).toBe(190);
    // 1440 × 900 and 1280 × 800: as far as the room goes
    expect(legendShift(250, 970, 817)).toBe(76.5);
    expect(legendShift(250, 870, 717)).toBe(76.5);
    expect(legendShift(120, 870, 717)).toBe(60);
    // 1024 × 768: the stage is higher than wide, the model is framed to its width: no room, no shift
    expect(legendShift(250, 614, 685)).toBe(0);
    expect(legendShift(250, 700, 700)).toBe(0);
  });
  it('never pushes the square the camera frames the model in past the stage’s right edge, and never moves it left', () => {
    for (const w of [360, 614, 700, 870, 970, 1200, 1450, 2400]) for (const hh of [300, 685, 717, 817, 997, 1300]) for (const lw of [0, 90, 250, 380]) {
      const s = legendShift(lw, w, hh);
      expect(s, `${lw} on ${w}×${hh}`).toBeGreaterThanOrEqual(0);
      expect(s, `${lw} on ${w}×${hh}`).toBeLessThanOrEqual(lw / 2);
      // the framed square's right edge: the stage's middle, the shift, half the square's side
      expect(w / 2 + s + Math.min(w, hh) / 2, `${lw} on ${w}×${hh}`).toBeLessThanOrEqual(w);
    }
  });
});
