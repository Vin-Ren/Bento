// Canvas helpers for image tools. Feature-detect OffscreenCanvas where useful;
// these run on the main thread (image ops are fast enough for the 720px UI).

/** Decode a Blob/File into an ImageBitmap (orientation-corrected where supported). */
export async function decodeBitmap(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    return await createImageBitmap(blob);
  }
}

/** Cap pixel dimensions to avoid tab-crashing canvases on huge inputs (§R6). */
export const MAX_CANVAS_DIM = 16384;

export interface DrawResult {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

export function makeCanvas(w: number, h: number): DrawResult {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.min(MAX_CANVAS_DIM, Math.round(w)));
  canvas.height = Math.max(1, Math.min(MAX_CANVAS_DIM, Math.round(h)));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get a 2D canvas context');
  return { canvas, ctx };
}

/** canvas.toBlob as a promise. Throws if the browser declines the mime. */
export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(`Could not encode ${type}`))),
      type,
      quality
    );
  });
}
