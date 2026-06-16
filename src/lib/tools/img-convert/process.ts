import type { ProcessFn } from '../types';
import { encodeImage } from '../_shared/image';
import { formatSize, pct } from '$lib/utils/formatSize';

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:img-convert] Starting', { file: file.name, size: file.size, values });
  const to = String(values.to ?? 'webp');
  const quality = Number(values.quality ?? 82) / 100;
  console.log('[bento:img-convert] Converting', { to, quality });
  onProgress?.(0.3, 'Decoding…');
  const out = await encodeImage(file, { fmt: to, quality });
  onProgress?.(1);
  const base = file.name.replace(/\.[^.]+$/, '');
  const ext = to === 'jpg' ? 'jpg' : to;
  const delta = file.size > 0 ? Math.round((1 - out.size / file.size) * 100) : 0;
  console.log('[bento:img-convert] Done', {
    output: `${base}.${ext}`,
    size: out.size,
    delta: `${delta}%`
  });
  return {
    blob: out,
    name: `${base}.${ext}`,
    meta: `${pct(delta)} · ${formatSize(out.size)}`,
    cat: 'img'
  };
};

export default process;
