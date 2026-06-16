import { describe, it, expect } from 'vitest';
import { ProgressEstimator, formatEta } from './progressEstimator';

// Drive the estimator with an explicit clock so the rAF-less logic is deterministic.
function run(steps: Array<{ raw: number; dtMs: number }>, t0 = 0) {
  const est = new ProgressEstimator();
  est.start(t0);
  let now = t0;
  let last = { progress: 0, eta: null as number | null };
  for (const s of steps) {
    est.setRaw(s.raw);
    now += s.dtMs;
    last = est.tick(now);
  }
  return { est, last, now };
}

describe('ProgressEstimator', () => {
  it('creeps forward while indeterminate (no callback)', () => {
    const a = run([{ raw: -1, dtMs: 1000 }]);
    expect(a.last.progress).toBeGreaterThan(0);
    // keeps moving on the next indeterminate tick…
    const more = a.est.tick(a.now + 1000);
    expect(more.progress).toBeGreaterThan(a.last.progress);
    // …but never reaches 100% on a guess.
    expect(more.progress).toBeLessThan(1);
    expect(more.eta).toBeNull();
  });

  it('eases toward a real fraction without overshooting it', () => {
    const { last } = run([
      { raw: 0.5, dtMs: 100 },
      { raw: 0.5, dtMs: 100 },
      { raw: 0.5, dtMs: 100 },
      { raw: 0.5, dtMs: 100 }
    ]);
    expect(last.progress).toBeGreaterThan(0);
    expect(last.progress).toBeLessThanOrEqual(0.5 + 1e-9);
  });

  it('never moves the bar backward when a new sub-stage resets its counter', () => {
    const est = new ProgressEstimator();
    est.start(0);
    let t = 0;
    est.setRaw(0.9);
    const high = est.tick((t += 500)).progress;
    est.setRaw(0.05); // new stage starts low
    t += 100;
    const after = est.tick(t).progress;
    expect(after).toBeGreaterThanOrEqual(high);
  });

  it('withholds the ETA during the warm-up (first noisy samples)', () => {
    const est = new ProgressEstimator();
    est.start(0);
    // ~0.5s of determinate progress — below the warm-up window.
    expect(est.tick(0).eta).toBeNull();
    est.setRaw(0.1);
    expect(est.tick(250).eta).toBeNull();
    est.setRaw(0.2);
    expect(est.tick(500).eta).toBeNull();
  });

  it('produces an ETA once it is making real progress', () => {
    const est = new ProgressEstimator();
    est.start(0);
    let t = 0;
    let eta: number | null = null;
    for (let i = 1; i <= 8; i++) {
      est.setRaw(i / 10);
      eta = est.tick((t += 250)).eta;
    }
    expect(eta).not.toBeNull();
    expect(eta!).toBeGreaterThan(0);
  });

  it('finish() snaps to 100%', () => {
    const est = new ProgressEstimator();
    est.start(0);
    est.setRaw(0.3);
    est.tick(500);
    est.finish();
    expect(est.tick(600).progress).toBe(1);
  });
});

describe('formatEta', () => {
  it('handles null, sub-second, seconds and minutes', () => {
    expect(formatEta(null)).toBe('estimating…');
    expect(formatEta(0.5)).toBe('almost done');
    expect(formatEta(12)).toBe('~12s left');
    expect(formatEta(95)).toBe('~1m 35s left');
    expect(formatEta(120)).toBe('~2m left');
  });

  it('quantizes longer estimates to 5s steps to stop flicker', () => {
    expect(formatEta(47)).toBe('~45s left'); // 47 -> 45
    expect(formatEta(23)).toBe('~23s left'); // under 30s stays exact
  });
});
