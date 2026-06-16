import type { ProcessFn } from '../types';
import { decodeBitmap, makeCanvas, canvasToBlob } from '../_shared/canvas';
import { IMG_MIME } from '../_shared/image';
import { formatSize } from '$lib/utils/formatSize';

interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:img-crop] Starting', { file: file.name, size: file.size, values });
  const c = (values.crop as NormRect) ?? { x: 0, y: 0, w: 1, h: 1 };
  console.log('[bento:img-crop] Cropping', { rect: c });
  onProgress?.(0.3, 'Cropping…');
  const bmp = await decodeBitmap(file);

  const sx = Math.max(0, Math.round(c.x * bmp.width));
  const sy = Math.max(0, Math.round(c.y * bmp.height));
  const sw = Math.max(1, Math.min(bmp.width - sx, Math.round(c.w * bmp.width)));
  const sh = Math.max(1, Math.min(bmp.height - sy, Math.round(c.h * bmp.height)));

  const { canvas, ctx } = makeCanvas(sw, sh);
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, sw, sh);
  bmp.close?.();

  const ext = (file.name.match(/\.([^.]+)$/)?.[1] ?? 'png').toLowerCase();
  const fmt = ext === 'jpeg' ? 'jpg' : ext;
  const mime = IMG_MIME[fmt] ?? 'image/png';
  const out = await canvasToBlob(canvas, mime, mime === 'image/png' ? undefined : 0.92);
  onProgress?.(1);
  const base = file.name.replace(/\.[^.]+$/, '');
  console.log('[bento:img-crop] Done', {
    output: `${base}-crop.${fmt}`,
    dims: `${sw}×${sh}`,
    size: out.size
  });
  return {
    blob: out,
    name: `${base}-crop.${fmt === 'jpg' ? 'jpg' : fmt}`,
    meta: `${sw} × ${sh} px · ${formatSize(out.size)}`,
    cat: 'img'
  };
};

export default process;
