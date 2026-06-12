import { decodeBitmap, makeCanvas, canvasToBlob } from './canvas';

export const IMG_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif'
};

export interface EncodeOpts {
  fmt: string;
  quality?: number; // 0..1
  width?: number;
  height?: number;
}

export async function encodeImage(blob: Blob, opts: EncodeOpts): Promise<Blob> {
  const bmp = await decodeBitmap(blob);
  const w = opts.width ?? bmp.width;
  const h = opts.height ?? bmp.height;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();

  const mime = IMG_MIME[opts.fmt] ?? 'image/png';
  const quality = mime === 'image/png' ? undefined : opts.quality;
  try {
    const out = await canvasToBlob(canvas, mime, quality);
    // Some browsers silently fall back to PNG for unsupported encodes.
    if (mime !== 'image/png' && out.type === 'image/png') {
      throw new Error(
        `${opts.fmt.toUpperCase()} encoding isn’t supported in this browser - try WebP or JPG.`
      );
    }
    return out;
  } catch (e) {
    if (e instanceof Error && e.message.includes('isn’t supported')) throw e;
    throw new Error(
      `Could not encode ${opts.fmt.toUpperCase()} in this browser - try WebP or JPG.`,
      {
        cause: e
      }
    );
  }
}

export async function imageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  const bmp = await decodeBitmap(blob);
  const dims = { width: bmp.width, height: bmp.height };
  bmp.close?.();
  return dims;
}
