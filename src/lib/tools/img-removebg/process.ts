import type { ProcessFn } from '../types';
import { decodeBitmap, makeCanvas, canvasToBlob } from '../_shared/canvas';
import { formatSize } from '$lib/utils/formatSize';

// TODO(self-host): pull @imgly/background-removal-data into static/ and set
// config.publicPath to our origin so even the model fetch stays first-party
// (the image itself never leaves the browser either way).
export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  const { removeBackground } = await import('@imgly/background-removal');

  onProgress?.(-1, 'Loading background-removal model…');
  let cut: Blob;
  try {
    cut = await removeBackground(file, {
      output: { format: 'image/png' },
      progress: (key, current, total) => {
        if (total)
          onProgress?.(
            current / total,
            key.startsWith('fetch') ? 'Downloading model…' : 'Cutting out…'
          );
      }
    });
  } catch {
    throw new Error('Background removal failed - try a smaller image.');
  }

  const bg = String(values.bg ?? 'transparent');
  let out = cut;
  if (bg !== 'transparent') {
    const bmp = await decodeBitmap(cut);
    const { canvas, ctx } = makeCanvas(bmp.width, bmp.height);
    ctx.fillStyle = bg === 'white' ? '#ffffff' : '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0);
    bmp.close?.();
    out = await canvasToBlob(canvas, 'image/png');
  }

  onProgress?.(1);
  const baseName = file.name.replace(/\.[^.]+$/, '');
  return {
    blob: out,
    name: `${baseName}-cutout.png`,
    meta: `cutout · ${bg} bg · ${formatSize(out.size)}`,
    cat: 'img'
  };
};

export default process;
