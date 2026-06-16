// svg-to-png - rasterize an SVG via an <img> element onto a 2D canvas. Uses the
// SVG's intrinsic aspect ratio (from width/height or viewBox); falls back to square
// when the SVG declares no size.
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { makeCanvas, canvasToBlob, MAX_CANVAS_DIM } from '../_shared/canvas';

const MIME: Record<string, string> = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' };

function loadSvg(file: File): Promise<{ img: HTMLImageElement; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const revoke = () => URL.revokeObjectURL(url);
    const img = new Image();
    img.onload = () => resolve({ img, revoke });
    img.onerror = () => {
      revoke();
      reject(new Error('Could not load this SVG - is the file valid?'));
    };
    img.src = url;
  });
}

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:svg-to-png] Starting', { file: file.name, size: file.size, values });
  const fmt = String(values.fmt ?? 'png');
  const white = String(values.bg ?? 'transparent') === 'white' || fmt === 'jpg';
  const mime = MIME[fmt] ?? 'image/png';

  onProgress?.(0.3, 'Loading SVG…');
  const { img, revoke } = await loadSvg(file);

  // Intrinsic size → aspect; default to a square when the SVG declares none.
  const iw = img.naturalWidth || img.width || 0;
  const ih = img.naturalHeight || img.height || 0;
  const aspect = iw > 0 && ih > 0 ? ih / iw : 1;

  const width = Math.max(1, Math.min(MAX_CANVAS_DIM, Math.round(Number(values.width ?? 1024))));
  const height = Math.max(1, Math.min(MAX_CANVAS_DIM, Math.round(width * aspect)));

  const { canvas, ctx } = makeCanvas(width, height);
  if (white) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.imageSmoothingQuality = 'high';
  try {
    ctx.drawImage(img, 0, 0, width, height);
  } finally {
    revoke();
  }

  console.log('[bento:svg-to-png] Rasterizing', { width, height, fmt, white });
  onProgress?.(0.8, 'Encoding…');
  let out: Blob;
  try {
    out = await canvasToBlob(canvas, mime, mime === 'image/png' ? undefined : 0.92);
  } catch {
    throw new Error('Could not rasterize - the SVG may reference external/cross-origin resources.');
  }
  onProgress?.(1);

  const ext = fmt === 'jpg' ? 'jpg' : fmt;
  const base = file.name.replace(/\.svg$/i, '');
  console.log('[bento:svg-to-png] Done', {
    output: `${base}.${ext}`,
    dims: `${width}×${height}`,
    size: out.size
  });
  return {
    blob: out,
    name: `${base}.${ext}`,
    meta: `${width}×${height} · ${formatSize(out.size)}`,
    cat: 'img'
  };
};

export default process;
