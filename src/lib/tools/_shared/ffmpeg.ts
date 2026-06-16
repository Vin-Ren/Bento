// Shared ffmpeg.wasm engine: one lazily-loaded instance, reused across runs.
//
// Cores are self-hosted under /ffmpeg/ (vendored, see scripts/vendor-ffmpeg.mjs).
// We prefer the multi-thread core when the page is cross-origin isolated (see
// $lib/coi) and fall back to single-thread otherwise — so the tools work on any
// host, just slower without isolation.
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import type { ProgressFn } from '../types';

let instance: FFmpeg | null = null;
let loading: Promise<FFmpeg> | null = null;

/** True when the multi-thread core can run (SharedArrayBuffer available). */
export const ffmpegMultithread = (): boolean =>
  typeof globalThis !== 'undefined' &&
  !!(globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated;

// ff.load() spawns a Web Worker but registers no worker.onerror, so anything that
// blocks the worker script (e.g. a missing COEP/CORP header under cross-origin
// isolation) makes load() hang forever instead of rejecting. Cap it so the tool
// surfaces a real error rather than an endless spinner.
const LOAD_TIMEOUT_MS = 45_000;

async function create(onLoadProgress?: (frac: number) => void): Promise<FFmpeg> {
  const mt = ffmpegMultithread();
  const dir = mt ? 'mt' : 'st';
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
  /** ffmpeg CLI args (excluding the leading "-i in" / output name — built here). */
  args: (inName: string, outName: string) => string[];
  /** Optional total input duration (seconds) so progress can be a real fraction. */
  onProgress?: ProgressFn;
}

/**
 * Transcode `file` with one ffmpeg invocation and return the output bytes.
 * Cleans up the in-memory FS afterwards so repeated runs don't leak.
 */
export async function runFFmpeg(file: Blob, opts: RunOpts): Promise<Uint8Array> {
  const ff = await getFFmpeg();
  const { inName, outName, args, onProgress } = opts;

  const onProg = ({ progress }: { progress: number }) => {
    // ffmpeg reports 0..1 (occasionally drifting past 1 near the end).
    onProgress?.(Math.max(0, Math.min(1, progress)));
  };
  if (onProgress) ff.on('progress', onProg);

  try {
    await ff.writeFile(inName, await fetchFile(file));
    await ff.exec(args(inName, outName));
    const data = await ff.readFile(outName);
    return data as Uint8Array;
  } finally {
    if (onProgress) ff.off('progress', onProg);
    // Best-effort cleanup; ignore "file not found" if exec failed early.
    await ff.deleteFile(inName).catch(() => {});
    await ff.deleteFile(outName).catch(() => {});
  }
}
