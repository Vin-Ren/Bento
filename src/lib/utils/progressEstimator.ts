// Turns the raw (and often gappy) progress a tool reports into a smooth, always-moving
// bar plus a stable time-to-completion estimate.
//
// Why this exists: some engines report a real 0..1 fraction (ffmpeg exec, tesseract),
// some only report sparse stage notes with no number (ghostscript "page N"), and some
// give nothing at all while a wasm core downloads. A bare bar would sit dead during
// those phases. The estimator:
//
//   • eases the shown value toward the real fraction (no backward jumps, no stutter),
//   • when the fraction is unknown (-1), CREEPS toward a cap so the bar still advances
//     (a pure time-based estimate — "take the output and estimate" when the lib is silent),
//   • derives an ETA from the smoothed fill rate (EMA) so it doesn't jitter every tick.
//
// It holds no DOM/Svelte state — callers tick() it from a rAF/interval loop and render
// the returned { progress, eta }.

export interface EstimatorSample {
  /** Smoothed bar value, 0..1. */
  progress: number;
  /** Smoothed seconds-to-completion, or null while indeterminate / not yet estimable. */
  eta: number | null;
}

export class ProgressEstimator {
  private display = 0;
  private rawFrac = -1; // last reported fraction; <0 = indeterminate
  private lastT = 0;
  private lastDisplay = 0;
  private rateEMA: number | null = null; // bar units per second
  private etaEMA: number | null = null;
  private detTime = 0; // seconds spent with a real (determinate) fraction
  private done = false;
  private etaEverShown = false; // once true, keep showing a label instead of vanishing

  /** Hold back the ETA until we've watched real progress for this long (s) — early
   *  estimates from one or two samples are wildly noisy. */
  private readonly etaWarmup = 2.0;

  /** How high the indeterminate creep is allowed to climb before stalling. */
  private readonly creepCap = 0.92;
  /** Creep time constant (s): larger = slower approach to the cap. */
  private readonly creepTau = 3.5;

  /** Begin (or restart) a run. */
  start(now: number = performance.now()): void {
    this.display = 0;
    this.rawFrac = -1;
    this.lastT = now;
    this.lastDisplay = 0;
    this.rateEMA = null;
    this.etaEMA = null;
    this.detTime = 0;
    this.done = false;
    this.etaEverShown = false;
  }

  /** Report the latest raw fraction from the tool (-1 = indeterminate). */
  setRaw(frac: number): void {
    // Clamp; allow engines that drift slightly past 1 near the end.
    this.rawFrac = frac < 0 ? -1 : Math.min(1, frac);
  }

  /** Advance the model to `now` and read the smoothed progress + ETA. */
  tick(now: number = performance.now()): EstimatorSample {
    // Once finished, stay pinned at 100% — a late rAF tick must not pull it back.
    if (this.done) return { progress: 1, eta: 0 };

    const dt = Math.max(0, (now - this.lastT) / 1000);
    this.lastT = now;

    if (this.rawFrac >= 0) {
      // Ease toward the real fraction; only ever forward (a new sub-stage that resets
      // its own counter must not yank the bar backward).
      const target = this.rawFrac;
      if (target > this.display) {
        this.display += (target - this.display) * Math.min(1, dt * 8);
      }
    } else {
      // No signal: creep toward the cap so the bar keeps moving.
      this.display += (this.creepCap - this.display) * (1 - Math.exp(-dt / this.creepTau));
    }
    // Don't let easing show a literal 100% until finish() is called.
    if (this.display > 0.999) this.display = this.rawFrac >= 1 ? 1 : 0.999;

    if (dt > 0) {
      const inst = (this.display - this.lastDisplay) / dt;
      // alpha=0.12 gives ~5.5-tick half-life at 60 fps (~90 ms); was 0.2 (~50 ms) which was too jittery.
      this.rateEMA = this.rateEMA == null ? inst : this.rateEMA * 0.88 + inst * 0.12;
      this.lastDisplay = this.display;
      if (this.rawFrac >= 0) this.detTime += dt;
    }

    let eta: number | null = null;
    if (
      this.rawFrac >= 0 &&
      this.detTime >= this.etaWarmup && // ignore the noisy first samples
      this.rateEMA &&
      this.rateEMA > 1e-4 &&
      this.display < 0.999
    ) {
      const raw = Math.min((1 - this.display) / this.rateEMA, 60 * 60);
      // Asymmetric smoothing: fall slowly (0.15), rise even more slowly (0.05).
      // Old values (0.3 / 0.08) caused visible jumps; these keep a steadier countdown.
      if (this.etaEMA == null) {
        this.etaEMA = raw;
      } else {
        const a = raw < this.etaEMA ? 0.15 : 0.05;
        this.etaEMA = this.etaEMA * (1 - a) + raw * a;
      }
      eta = this.etaEMA;
      this.etaEverShown = true;
    } else if (this.etaEverShown && !this.done && this.rawFrac >= 0 && this.display > 0.5) {
      // ETA was shown but can't be computed now (rate too low, high progress, etc.).
      // Return a sub-1.5s sentinel so formatEta renders "almost done" instead of vanishing.
      eta = 0.5;
    }

    return { progress: this.display, eta };
  }

  /** Snap to complete and latch there. */
  finish(): void {
    this.display = 1;
    this.etaEMA = 0;
    this.done = true;
  }
}

/** Compact "time left" label, e.g. "~12s left", "~1m 20s left", "almost done".
 *  Quantizes anything over 30s to 5s steps so the last digit doesn't flicker. */
export function formatEta(sec: number | null): string {
  if (sec == null) return 'estimating…';
  if (sec < 1.5) return 'almost done';
  let s = Math.round(sec);
  if (s >= 30) s = Math.round(s / 5) * 5;
  if (s < 60) return `~${s}s left`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `~${m}m ${r}s left` : `~${m}m left`;
}
