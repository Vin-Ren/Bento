// vid-extract-audio — strip the video stream and re-encode the audio track.
// Uses ffmpeg.wasm; -vn drops all video, then encodes to the chosen format.
import type { ProcessFn } from '../types';
import { getFFmpeg, runFFmpeg } from '../_shared/ffmpeg';
import { formatSize } from '$lib/utils/formatSize';

const FORMATS: Record<string, { ext: string; mime: string; codec: string[] }> = {
  mp3: { ext: 'mp3', mime: 'audio/mpeg', codec: ['-c:a', 'libmp3lame', '-q:a', '2'] },
  m4a: { ext: 'm4a', mime: 'audio/mp4', codec: ['-c:a', 'aac', '-b:a', '192k'] },
  ogg: { ext: 'ogg', mime: 'audio/ogg', codec: ['-c:a', 'libvorbis', '-q:a', '5'] },
  wav: { ext: 'wav', mime: 'audio/wav', codec: ['-c:a', 'pcm_s16le'] }
};

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:vid-extract-audio] Starting', { file: file.name, size: file.size, values });
  const fmt = FORMATS[String(values.format ?? 'mp3')] ?? FORMATS.mp3;

  const ext = (file.name.match(/\.([^.]+)$/)?.[1] ?? 'mp4').toLowerCase();
  const inName = `input.${ext}`;
  const outName = `output.${fmt.ext}`;

  const LOAD_W = 0.2;
  onProgress?.(0, 'Downloading engine…');
  await getFFmpeg((d) => onProgress?.(d * LOAD_W, 'Downloading engine…'));

  onProgress?.(LOAD_W, 'Extracting…');
  const data = await runFFmpeg(file, {
    inName,
    outName,
    onProgress: (f) => onProgress?.(LOAD_W + f * (1 - LOAD_W), 'Extracting…'),
    args: (i, o) => ['-i', i, '-vn', ...fmt.codec, '-map_metadata', '-1', o]
  });
  onProgress?.(1);

  const blob = new Blob([new Uint8Array(data)], { type: fmt.mime });
  const base = file.name.replace(/\.[^.]+$/, '');
  console.log('[bento:vid-extract-audio] Done', {
    output: `${base}-audio.${fmt.ext}`,
    size: blob.size
  });
  return {
    blob,
    name: `${base}-audio.${fmt.ext}`,
    meta: formatSize(blob.size),
    cat: 'aud'
  };
};

export default process;
