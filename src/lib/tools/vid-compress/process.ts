import type { ProcessFn, ToolResult } from '../types';
import { getFFmpeg, runFFmpeg, ffmpegThreads } from '../_shared/ffmpeg';
import { canWebCodecsCompress, webcodecsCompress } from '../_shared/webcodecs';
import { formatSize, pct } from '$lib/utils/formatSize';

// Quality preset → x264 CRF (lower = better quality, larger file).
const CRF: Record<string, number> = { high: 23, balanced: 28, small: 32 };

/** Build the ToolResult from the compressed bytes (shared by both engines). */
function finalize(file: File, blob: Blob): ToolResult {
  const base = file.name.replace(/\.[^.]+$/, '');
  const delta = file.size > 0 ? Math.round((1 - blob.size / file.size) * 100) : 0;
  console.log('[bento:vid-compress] Done', {
    output: `${base}-min.mp4`,
    size: blob.size,
    delta: `${delta}%`
  });
  return {
    blob,
    name: `${base}-min.mp4`,
    meta: `${pct(delta)} · ${formatSize(blob.size)}`,
    cat: 'vid'
  };
}

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:vid-compress] Starting', { file: file.name, size: file.size, values });
  const quality = String(values.quality ?? 'balanced');
  const resolution = String(values.resolution ?? 'keep');
  const mute = !!values.mute;

  // Fast path: hardware-accelerated encode via WebCodecs. Far faster than the
  // wasm software encoder on both desktop and mobile, and it needs no engine
  // download. Falls through to ffmpeg.wasm if WebCodecs can't handle the input.
  if (await canWebCodecsCompress()) {
    try {
      console.log('[bento:vid-compress] Compressing via WebCodecs', { quality, resolution, mute });
      onProgress?.(0, 'Compressing…');
      const blob = await webcodecsCompress(file, {
        quality,
        resolution,
        mute,
        onProgress: (f, note) => onProgress?.(f, note ?? 'Compressing…')
      });
      onProgress?.(1);
      return finalize(file, blob);
    } catch (e) {
      console.warn('[bento:vid-compress] WebCodecs failed, falling back to ffmpeg:', e);
    }
  }

  // Fallback: ffmpeg.wasm. One continuous 0..1 bar across both stages - the
  // engine download is the first slice, the encode the rest. The first run pays
  // the download; later runs reuse the cached core and jump straight to encoding.
  const crf = CRF[quality] ?? 28;
  const ext = (file.name.match(/\.([^.]+)$/)?.[1] ?? 'mp4').toLowerCase();
  const inName = `input.${ext}`;
  const outName = 'output.mp4';

  const LOAD_W = 0.2;
  console.log('[bento:vid-compress] Loading ffmpeg engine');
  onProgress?.(0, 'Downloading engine…');
  await getFFmpeg((d) => onProgress?.(d * LOAD_W, 'Downloading engine…'));

  console.log('[bento:vid-compress] Compressing via ffmpeg', {
    crf,
    resolution,
    mute,
    threads: ffmpegThreads()
  });
  onProgress?.(LOAD_W, 'Compressing…');
  const data = await runFFmpeg(file, {
    inName,
    outName,
    onProgress: (f, note) => onProgress?.(LOAD_W + f * (1 - LOAD_W), note ?? 'Compressing…'),
    args: (i, o) => {
      // Explicit -threads: x264's auto-detection under wasm picks too few frame
      // threads, leaving most of the CPU idle. Frame threads parallelize across
      // the logical cores for near-linear speedup at this preset.
      const threads = ffmpegThreads();
      const a = [
        '-i',
        i,
        '-c:v',
        'libx264',
        '-threads',
        String(threads),
        '-preset',
        'veryfast',
        '-crf',
        String(crf)
      ];
      // Cap height without upscaling; keep both dims even (libx264 requires it).
      // trunc(…/2)*2 rounds down to the nearest even number so an odd source
      // height doesn't cause "height not divisible by 2" at encode time.
      if (resolution !== 'keep')
        a.push('-vf', `scale=trunc(iw/2)*2:trunc(min(${resolution},ih)/2)*2`);
      if (mute) a.push('-an');
      else a.push('-c:a', 'aac', '-b:a', '128k');
      // faststart moves the moov atom up front so the result streams/seeks well.
      a.push('-movflags', '+faststart', o);
      return a;
    }
  });
  onProgress?.(1);

  // Copy into a fresh ArrayBuffer-backed view (mt core bytes may be shared).
  return finalize(file, new Blob([new Uint8Array(data)], { type: 'video/mp4' }));
};

export default process;
