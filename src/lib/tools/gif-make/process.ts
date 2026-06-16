// gif-make - images → one animated GIF via gifenc (tiny, pure-JS encoder).
// Each frame is drawn (contain-fit, centered on white) onto a canvas fixed to
// the first frame's dimensions, then quantized to a 256-colour palette.
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { bytesToBlob } from '../_shared/blob';

async function loadBitmap(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    throw new Error('Could not decode an image - GIF Maker needs PNG/JPEG/WebP frames.');
  }
}

export const process: ProcessFn = async ({ files }, { values, onProgress }) => {
  console.log('[bento:gif-make] Starting', { files: files.map((f) => f.name), values });
  if (files.length < 1) throw new Error('Add at least one image.');

  const fps = Math.max(1, Math.min(50, Number(values.fps) || 8));
  const delay = Math.round(1000 / fps);
  const widthCap = values.width === 'keep' ? 0 : Number(values.width) || 0;
  const repeat = values.loop !== false ? 0 : -1; // 0 = loop forever, -1 = play once

  onProgress?.(0, 'Decoding frames…');
  const first = await loadBitmap(files[0]);
  let w = first.width;
  let h = first.height;
  if (widthCap && w > widthCap) {
    h = Math.max(1, Math.round((h * widthCap) / w));
    w = widthCap;
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');

  const gif = GIFEncoder();
  for (let i = 0; i < files.length; i++) {
    const bmp = i === 0 ? first : await loadBitmap(files[i]);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    const s = Math.min(w / bmp.width, h / bmp.height);
    const dw = bmp.width * s;
    const dh = bmp.height * s;
    ctx.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh);
    bmp.close?.();

    const { data } = ctx.getImageData(0, 0, w, h);
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, w, h, { palette, delay, repeat });
    console.log(`[bento:gif-make] Encoded frame ${i + 1}/${files.length}`);
    onProgress?.((i + 1) / files.length, `Encoding ${i + 1} of ${files.length}…`);
  }
  gif.finish();

  const blob = bytesToBlob(gif.bytes(), 'image/gif');
  console.log('[bento:gif-make] Done', {
    frames: files.length,
    width: w,
    height: h,
    size: blob.size
  });
  return {
    blob,
    name: 'animation.gif',
    // Terminal: an animated GIF shouldn't auto-chain into frame-flattening tools.
    meta: `${files.length} frame${files.length === 1 ? '' : 's'} · ${w}×${h} · ${formatSize(blob.size)}`,
    cat: null
  };
};

export default process;
