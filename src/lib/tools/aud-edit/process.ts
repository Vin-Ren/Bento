// aud-edit - light audio editing via the shared ffmpeg.wasm engine.
// Trim (input seek + duration), gain (volume), fade in/out (afade), and a
// container/codec convert. Re-encodes in all cases so filters always apply.
import type { ProcessFn } from '../types';
import { getFFmpeg, runFFmpeg } from '../_shared/ffmpeg';
import { formatSize } from '$lib/utils/formatSize';

const FORMATS: Record<string, { ext: string; mime: string; codec: string[] }> = {
  mp3: { ext: 'mp3', mime: 'audio/mpeg', codec: ['-c:a', 'libmp3lame', '-q:a', '2'] },
  wav: { ext: 'wav', mime: 'audio/wav', codec: ['-c:a', 'pcm_s16le'] },
  m4a: {
    ext: 'm4a',
    mime: 'audio/mp4',
    // +faststart moves the moov atom to the front so the .m4a streams/seeks and
    // is accepted by stricter players instead of needing the whole file first.
    codec: ['-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart']
  },
  ogg: { ext: 'ogg', mime: 'audio/ogg', codec: ['-c:a', 'libvorbis', '-q:a', '5'] }
};

/** Parse "mm:ss", "h:mm:ss", or plain seconds → seconds. Blank/invalid = null. */
export function parseTime(value: unknown): number | null {
  const str = String(value ?? '').trim();
  if (!str) return null;
  const parts = str.split(':').map((p) => parseFloat(p));
  if (parts.some((n) => Number.isNaN(n))) return null;
  const sec = parts.reduce((acc, p) => acc * 60 + p, 0);
  return sec >= 0 ? sec : null;
}

/** Read clip duration via an <audio> element so fades/trim can be placed. */
function probeDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    a.preload = 'metadata';
    const done = (d: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(d) && d > 0 ? d : 0);
    };
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(0);
    a.src = url;
  });
}

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:aud-edit] Starting', { file: file.name, size: file.size, values });
  const fmt = FORMATS[String(values.format ?? 'mp3')] ?? FORMATS.mp3;
  const gain = Number(values.gain) || 0;
  const fadeIn = Math.max(0, Number(values.fadeIn) || 0);
  const fadeOut = Math.max(0, Number(values.fadeOut) || 0);

  const total = await probeDuration(file);
  let start = parseTime(values.start) ?? 0;
  let end = parseTime(values.end);
  if (start < 0) start = 0;
  if (total > 0) {
    if (start >= total) start = 0;
    if (end == null || end > total) end = total;
  }
  if (end != null && end <= start) throw new Error('Trim end must be after the start.');
  const dur = end != null ? end - start : total > start ? total - start : 0;

  const filters: string[] = [];
  if (gain !== 0) filters.push(`volume=${gain}dB`);
  if (fadeIn > 0) filters.push(`afade=t=in:st=0:d=${fadeIn}`);
  if (fadeOut > 0 && dur > 0) {
    filters.push(`afade=t=out:st=${Math.max(0, dur - fadeOut).toFixed(3)}:d=${fadeOut}`);
  }

  const ext = (file.name.match(/\.([^.]+)$/)?.[1] ?? 'mp3').toLowerCase();
  const inName = `input.${ext}`;
  const outName = `output.${fmt.ext}`;

  // One continuous bar: engine download (first slice) then the transcode (the rest).
  const LOAD_W = 0.2;
  console.log('[bento:aud-edit] Loading ffmpeg engine');
  onProgress?.(0, 'Downloading engine…');
  await getFFmpeg((d) => onProgress?.(d * LOAD_W, 'Downloading engine…'));

  onProgress?.(LOAD_W, 'Processing…');
  console.log('[bento:aud-edit] Processing audio', { format: fmt.ext, gain, fadeIn, fadeOut, dur });
  let data: Uint8Array;
  try {
    data = await runFFmpeg(file, {
      inName,
      outName,
      onProgress: (f) => onProgress?.(LOAD_W + f * (1 - LOAD_W), 'Processing…'),
      args: (i, o) => {
        const a: string[] = [];
        if (start > 0) a.push('-ss', String(start)); // input seek (fast + accurate enough)
        a.push('-i', i);
        if (end != null && dur > 0) a.push('-t', String(dur));
        if (filters.length) a.push('-af', filters.join(','));
        a.push('-map_metadata', '-1', ...fmt.codec, o);
        return a;
      }
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (/does not contain any stream|Output file is empty|matches no streams/i.test(msg))
      throw new Error('This file has no audio track to edit.', { cause: e });
    throw e;
  }
  onProgress?.(1);

  const blob = new Blob([new Uint8Array(data)], { type: fmt.mime });
  const base = file.name.replace(/\.[^.]+$/, '');
  const lead = dur > 0 ? `${dur.toFixed(1)}s · ` : '';
  console.log('[bento:aud-edit] Done', { output: `${base}-edit.${fmt.ext}`, size: blob.size });
  return {
    blob,
    name: `${base}-edit.${fmt.ext}`,
    meta: `${lead}${formatSize(blob.size)}`,
    cat: 'aud'
  };
};

export default process;
