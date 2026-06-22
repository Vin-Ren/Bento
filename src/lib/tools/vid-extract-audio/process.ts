// vid-extract-audio — strip the video stream and re-encode the audio track.
// Uses ffmpeg.wasm; -vn drops all video, then encodes to the chosen format.
import type { ProcessFn } from '../types';
import { getFFmpeg, runFFmpeg } from '../_shared/ffmpeg';
import { formatSize } from '$lib/utils/formatSize';

const FORMATS: Record<string, { ext: string; mime: string; codec: string[] }> = {
  mp3: { ext: 'mp3', mime: 'audio/mpeg', codec: ['-c:a', 'libmp3lame', '-q:a', '2'] },
  m4a: {
    ext: 'm4a',
    mime: 'audio/mp4',
    // +faststart moves the moov atom to the front so the .m4a streams/seeks and
    // is accepted by stricter players instead of needing the whole file first.
    codec: ['-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart']
  },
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
  let data: Uint8Array;
  try {
    data = await runFFmpeg(file, {
      inName,
      outName,
      onProgress: (f) => onProgress?.(LOAD_W + f * (1 - LOAD_W), 'Extracting…'),
      args: (i, o) => ['-i', i, '-vn', ...fmt.codec, '-map_metadata', '-1', o]
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    // -vn with no audio stream → ffmpeg writes nothing and exits non-zero.
    if (/does not contain any stream|Output file is empty|matches no streams/i.test(msg))
      throw new Error('This video has no audio track — there’s nothing to extract.', { cause: e });
    throw e;
  }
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
