import type { ProcessFn } from '../types';
import { encodeImage } from '../_shared/image';
import { formatSize, pct } from '$lib/utils/formatSize';

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:img-compress] Starting', { file: file.name, size: file.size, values });
  const quality = Number(values.quality ?? 72) / 100;
  const ext = (file.name.match(/\.([^.]+)$/)?.[1] ?? 'jpg').toLowerCase();
  let fmt = String(values.format ?? 'keep');
  if (fmt === 'keep') fmt = ext === 'png' ? 'png' : ext === 'jpeg' ? 'jpg' : ext;

  console.log('[bento:img-compress] Re-encoding', { fmt, quality });
  onProgress?.(0.3, 'Re-encoding…');
  const out = await encodeImage(file, { fmt, quality });
  onProgress?.(1);
  const base = file.name.replace(/\.[^.]+$/, '');
  const outExt = fmt === 'jpg' ? 'jpg' : fmt;
  const delta = file.size > 0 ? Math.round((1 - out.size / file.size) * 100) : 0;
  console.log('[bento:img-compress] Done', {
    output: `${base}-min.${outExt}`,
    size: out.size,
    delta: `${delta}%`
  });
  return {
    blob: out,
    name: `${base}-min.${outExt}`,
    meta: `${pct(delta)} · ${formatSize(out.size)}`,
    cat: 'img'
  };
};

export default process;
