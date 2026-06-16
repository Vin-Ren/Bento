import type { ProcessFn } from '../types';
import { encodeImage, imageDimensions } from '../_shared/image';
import { formatSize } from '$lib/utils/formatSize';

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:img-resize] Starting', { file: file.name, size: file.size, values });
  onProgress?.(0.3, 'Decoding…');
  const src = await imageDimensions(file);
  const lock = values.lock !== false;
  const w = Math.max(1, Math.round(Number(values.w) || src.width));
  let h = Math.round(Number(values.h) || 0);
  if (lock || !h) h = Math.round(w * (src.height / src.width));

  const ext = (file.name.match(/\.([^.]+)$/)?.[1] ?? 'png').toLowerCase();
  const fmt = ext === 'jpeg' ? 'jpg' : ext;
  console.log('[bento:img-resize] Resizing', {
    from: `${src.width}×${src.height}`,
    to: `${w}×${h}`,
    fmt
  });
  const out = await encodeImage(file, { fmt, quality: 0.92, width: w, height: h });
  onProgress?.(1);
  const base = file.name.replace(/\.[^.]+$/, '');
  console.log('[bento:img-resize] Done', { output: `${base}-${w}x${h}.${fmt}`, size: out.size });
  return {
    blob: out,
    name: `${base}-${w}x${h}.${fmt === 'jpg' ? 'jpg' : fmt}`,
    meta: `${w} × ${h} px · ${formatSize(out.size)}`,
    cat: 'img'
  };
};

export default process;
