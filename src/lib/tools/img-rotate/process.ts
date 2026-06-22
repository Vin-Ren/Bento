// img-rotate - rotate (0/90/180/270°) and/or mirror an image on a 2D canvas,
// re-encoding to the input's own format (PNG fallback for formats canvas can't write).
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { decodeBitmap, makeCanvas, canvasToBlob } from '../_shared/canvas';

const EXT_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif'
};

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:img-rotate] Starting', { file: file.name, size: file.size, values });
  const angle = ((Number(values.angle ?? 0) % 360) + 360) % 360;
  const flip = String(values.flip ?? 'none');
  if (angle % 90 !== 0) throw new Error('Rotation must be a multiple of 90°.');

  onProgress?.(0.3, 'Decoding…');
  const bmp = await decodeBitmap(file);
  const swap = angle === 90 || angle === 270;
  const cw = swap ? bmp.height : bmp.width;
  const ch = swap ? bmp.width : bmp.height;
  const { canvas, ctx } = makeCanvas(cw, ch);

  // Re-encode in the source format where the browser supports it; PNG otherwise.
  const ext = (file.name.match(/\.([^.]+)$/)?.[1] ?? 'png').toLowerCase();
  const mime = EXT_MIME[ext] ?? (file.type || 'image/png');
  const quality = mime === 'image/png' ? undefined : 0.92;

  // JPEG has no alpha: fill white first so a transparent source doesn't rotate
  // onto a black background. Done in the identity transform, before the rotate.
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.scale(flip === 'h' ? -1 : 1, flip === 'v' ? -1 : 1);
  ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  bmp.close?.();

  console.log('[bento:img-rotate] Rotating', { angle, flip, dims: `${cw}×${ch}` });
  onProgress?.(0.8, 'Encoding…');
  const out = await canvasToBlob(canvas, mime, quality);
  // Browsers silently emit PNG for formats they can't encode - keep the name honest.
  const outExt = out.type === 'image/png' && mime !== 'image/png' ? 'png' : ext;

  onProgress?.(1);
  const base = file.name.replace(/\.[^.]+$/, '');
  console.log('[bento:img-rotate] Done', { output: `${base}-rot.${outExt}`, size: out.size });
  return {
    blob: out,
    name: `${base}-rot.${outExt}`,
    meta: `${cw}×${ch} · ${formatSize(out.size)}`,
    cat: 'img'
  };
};

export default process;
