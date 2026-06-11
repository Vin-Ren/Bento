// Rasterize the first page(s) of a PDF blob to PNG object URLs for preview.
// pdfjs is imported here so callers can lazy-load this module (keeps pdfjs out
// of the landing/shared bundle — only fetched when a preview is actually shown).
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfThumb {
  url: string;
  label: string;
}

export async function renderPdfThumbs(
  blob: Blob,
  opts: { pages?: number; width?: number } = {}
): Promise<{ thumbs: PdfThumb[]; total: number }> {
  const maxPages = opts.pages ?? 3;
  const targetW = opts.width ?? 360;
  const data = new Uint8Array(await blob.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const total = pdf.numPages;
  const thumbs: PdfThumb[] = [];

  for (let i = 1; i <= Math.min(maxPages, total); i++) {
    const page = await pdf.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: targetW / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const url = await new Promise<string>((resolve) =>
      canvas.toBlob((b) => resolve(URL.createObjectURL(b!)), 'image/png')
    );
    thumbs.push({ url, label: `p${i}` });
  }
  return { thumbs, total };
}
