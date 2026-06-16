// Shared ffmpeg.wasm engine: one lazily-loaded instance, reused across runs.
//
// Cores are self-hosted under /ffmpeg/ (vendored, see scripts/vendor-ffmpeg.mjs).
// We prefer the multi-thread core when the page is cross-origin isolated (see
// $lib/coi) and fall back to single-thread otherwise -so the tools work on any
// host, just slower without isolation.
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import type { ProgressFn } from '../types';
import { parseTc, frameNote } from '$lib/utils/videoProgress';

let instance: FFmpeg | null = null;
let loading: Promise<FFmpeg> | null = null;
// Set after an MT exec crash so the next getFFmpeg() loads ST instead.
let forceST = false;

// Some mobile browser engines crash the MT wasm pthread core with "null function
// or function signature mismatch" (wasm indirect-call ABI mismatch). We can't
// detect this ahead of time, so instead we *attempt* MT, let the runFFmpeg crash
// handler fall back to ST, and persist a flag here so this device skips MT on
// every future run/session - it only ever pays the crash-and-retry cost once.
const MT_BROKEN_KEY = 'bento:ffmpeg-mt-broken';

function mtKnownBroken(): boolean {
  try {
    return localStorage.getItem(MT_BROKEN_KEY) === '1';
  } catch {
    return false; // storage blocked (private mode) - just try MT each session.
  }
}

/** Remember that the MT core failed on this device so we stop attempting it. */
export function markMtBroken(): void {
  forceST = true;
  try {
    localStorage.setItem(MT_BROKEN_KEY, '1');
  } catch {
    /* storage blocked - in-memory forceST still skips MT this session. */
  }
}

/** True when the multi-thread core can run (SharedArrayBuffer available). */
export const ffmpegMultithread = (): boolean => {
  if (forceST) return false;
  if (typeof globalThis === 'undefined') return false;
  if (!(globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated) return false;
  // Devices where MT previously crashed stay on the reliable ST core.
  if (mtKnownBroken()) return false;
  return true;
};

// ff.load() spawns a Web Worker but registers no worker.onerror, so anything that
// blocks the worker script (e.g. a missing COEP/CORP header under cross-origin
// isolation) makes load() hang forever instead of rejecting. Cap it so the tool
// surfaces a real error rather than an endless spinner.
const LOAD_TIMEOUT_MS = 45_000;

async function create(onLoadProgress?: (frac: number) => void): Promise<FFmpeg> {
  const mt = ffmpegMultithread();
  const dir = mt ? 'mt' : 'st';
  console.log(
    `[bento:ffmpeg] loading ${dir} core`,
    `(isolated=${(globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated},`,
    `cores=${typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : '?'})`
  );
  const base = new URL(`${import.meta.env.BASE_URL}ffmpeg/${dir}`, location.origin).href;

  const ff = new FFmpeg();
  // The wasm core is by far the largest download (tens of MB), so streaming its byte
  // progress stands in for "engine loading" and gives the bar a real fraction instead
  // of a dead spinner. The small JS shims are fetched plainly.
  const wasmURL = await toBlobURL(
    `${base}/ffmpeg-core.wasm`,
    'application/wasm',
    true,
    ({ received, total }) => onLoadProgress?.(total > 0 ? received / total : -1)
  );
  const load = ff.load({
    coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL,
    // The pthread worker only exists in the multi-thread build.
    ...(mt
      ? { workerURL: await toBlobURL(`${base}/ffmpeg-core.worker.js`, 'text/javascript') }
      : {})
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('Video engine failed to start (timed out loading ffmpeg).')),
      LOAD_TIMEOUT_MS
    );
  });
  try {
    await Promise.race([load, timeout]);
  } finally {
    clearTimeout(timer);
  }
  return ff;
}

/**
 * Get the shared FFmpeg instance, loading the core on first use. `onLoadProgress`
 * (0..1) reports the wasm-core download on that first load; later calls resolve
 * instantly (already cached) and never invoke it.
 */
export function getFFmpeg(onLoadProgress?: (frac: number) => void): Promise<FFmpeg> {
  if (instance) return Promise.resolve(instance);
  if (!loading) {
    // Drop the cached promise on failure so a retry (Try again) can reload.
    loading = create(onLoadProgress).then(
      (ff) => (instance = ff),
      (e) => {
        loading = null;
        throw e;
      }
    );
  }
  return loading;
}

export interface RunOpts {
  /** Input filename ffmpeg sees, e.g. "in.mp4". Extension can matter to demuxers. */
  inName: string;
  /** Output filename ffmpeg writes, e.g. "out.mp4". */
  outName: string;
  /** ffmpeg CLI args (excluding the leading "-i in" / output name -built here). */
  args: (inName: string, outName: string) => string[];
  /** Optional total input duration (seconds) so progress can be a real fraction. */
  onProgress?: ProgressFn;
}

/**
 * Transcode `file` with one ffmpeg invocation and return the output bytes.
 * Cleans up the in-memory FS afterwards so repeated runs don't leak.
 */
// Hard cap for ff.exec(): worker hangs (OOM crash on mobile) would otherwise
// spin forever. 5 min covers even very large files on slow hardware.
const EXEC_TIMEOUT_MS = 5 * 60 * 1000;

// If no ffmpeg log line arrives for this many ms after encoding starts, assume
// the worker was killed by the browser (mobile OOM) and surface a real error.
const STALL_TIMEOUT_MS = 45_000;

export async function runFFmpeg(file: Blob, opts: RunOpts, _retried = false): Promise<Uint8Array> {
  const ff = await getFFmpeg();
  const { inName, outName, args, onProgress } = opts;

  // Use the smoother time-based fraction from ffmpeg progress events (0..1).
  const onProg = ({ progress }: { progress: number }) => {
    onProgress?.(Math.max(0, Math.min(1, progress)));
  };
  if (onProgress) ff.on('progress', onProg);

  // Parse ffmpeg stderr log to extract frame counts and time-based progress.
  // This drives the "frame N / total" note and provides a reliable fraction
  // for formats where the progress event's value stays at 0 (unknown duration).
  let totalDuration: number | null = null;
  let videoFps: number | null = null;
  let totalFrames: number | null = null;
  let lastNote = '';
  // Always collect log lines so we can surface them on failure.
  const logLines: string[] = [];

  // Stall watchdog: reset on every log line; fires if the worker goes silent
  // (common when the mobile browser kills it due to memory pressure).
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  let stallReject: ((e: Error) => void) | null = null;
  const stallPromise = new Promise<never>((_, reject) => {
    stallReject = reject;
  });
  function resetStall() {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      const tail = logLines.slice(-5).join('\n');
      stallReject!(
        new Error(`Video encoding stalled - the browser may have run out of memory.\n${tail}`)
      );
    }, STALL_TIMEOUT_MS);
  }

  const onLog = ({ message }: { type: string; message: string }) => {
    logLines.push(message);
    resetStall();
    if (!onProgress) return;

    // Parse input container duration: "  Duration: 00:01:30.45, ..."
    if (!totalDuration) {
      const dm = message.match(/Duration:\s*([\d]+:[\d]{2}:[\d]{2}[.,][\d]+)/);
      if (dm) totalDuration = parseTc(dm[1]);
    }

    // Parse video stream fps: "    Stream #0:0...: Video: ..., 25 fps, ..."
    if (!videoFps && message.includes('Video:')) {
      const fm = message.match(/([\d]+(?:\.[\d]+)?)\s*fps/);
      if (fm) {
        videoFps = parseFloat(fm[1]);
        if (totalDuration) totalFrames = Math.round(totalDuration * videoFps);
      }
    }

    // Parse encode progress line: "frame= 500 fps= 25 q=28.0 ... time=00:00:20.00 ..."
    const frameM = message.match(/^frame=\s*([\d]+)/);
    if (frameM) {
      const currentFrame = parseInt(frameM[1]);
      // Time-based fraction is more reliable than the progress event for some formats.
      let frac = -1;
      const timeM = message.match(/time=([\d]+:[\d]{2}:[\d]{2}[.,][\d]+)/);
      if (timeM && totalDuration) {
        const t = parseTc(timeM[1]);
        if (t !== null) frac = Math.min(1, t / totalDuration);
      }
      const note = frameNote(currentFrame, totalFrames);
      if (note !== lastNote) {
        lastNote = note;
        onProgress(frac, note);
      }
    }
  };
  ff.on('log', onLog);

  try {
    await ff.writeFile(inName, await fetchFile(file));
    resetStall(); // start the watchdog as soon as encode begins
    const execTimeout = new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error('Video encoding timed out. Try a shorter clip or smaller file.')),
        EXEC_TIMEOUT_MS
      )
    );
    let exitCode: number;
    try {
      exitCode = await Promise.race([ff.exec(args(inName, outName)), execTimeout, stallPromise]);
    } catch (e) {
      // Worker crashed (null rejection from @ffmpeg/ffmpeg) or stalled.
      // Discard the dead instance so the next load starts fresh.
      instance = null;
      loading = null;
      const tail = logLines.slice(-5).join('\n');
      const stalled = e instanceof Error && e.message.startsWith('Video encoding stalled');
      const crashed = !(e instanceof Error); // null rejection = wasm worker crash
      // Auto-retry once with the ST core - it's slower but avoids MT wasm ABI
      // issues. A genuine worker crash means the MT core is incompatible with
      // this engine (notably some mobile browsers), so persist it and skip MT
      // from now on. A stall is usually transient (OOM on a big file), so only
      // force ST for this session without pinning the device permanently.
      if (!_retried && (crashed || stalled)) {
        console.warn('[bento:ffmpeg] exec failed, retrying with ST core:', e, '\n' + tail);
        if (crashed) markMtBroken();
        else forceST = true;
        opts.onProgress?.(-1, 'Retrying with compatible engine...');
        return runFFmpeg(file, opts, true);
      }
      if (e instanceof Error) throw new Error(`${e.message}\n${tail}`, { cause: e });
      console.error('[bento:ffmpeg] worker crashed:', e);
      throw new Error(`FFmpeg worker crashed.\n${tail}`, { cause: e });
    }
    if (exitCode !== 0) {
      const tail = logLines.slice(-8).join('\n');
      console.error('[bento:ffmpeg] exec failed (exit', exitCode, ')\n' + tail);
      throw new Error(`FFmpeg exited with code ${exitCode}.\n${tail}`);
    }
    const data = await ff.readFile(outName);
    return data as Uint8Array;
  } finally {
    clearTimeout(stallTimer);
    ff.off('progress', onProg);
    ff.off('log', onLog);
    // Best-effort cleanup; ignore "file not found" if exec failed early.
    await ff.deleteFile(inName).catch(() => {});
    await ff.deleteFile(outName).catch(() => {});
  }
}
