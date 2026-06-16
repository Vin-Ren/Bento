// img-to-pdf - embed one or more images into a single PDF via pdf-lib. JPEG and
// PNG embed directly; anything else (WebP/AVIF/…) is transcoded to PNG first.
import { PDFDocument } from 'pdf-lib';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { bytesToBlob } from '../_shared/blob';
import { encodeImage } from '../_shared/image';

// Page sizes in PDF points (72pt = 1in).
const PAGE_SIZES: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792]
};

export const process: ProcessFn = async ({ files }, { values, onProgress }) => {
  console.log('[bento:img-to-pdf] Starting', { files: files.map((f) => f.name), values });
  if (files.length === 0) throw new Error('Add at least one image.');
  const size = String(values.size ?? 'fit');
  const margin = Math.max(0, Number(values.margin ?? 0));

  const pdf = await PDFDocument.create();

  for (let i = 0; i < files.length; i++) {
    onProgress?.((i / files.length) * 0.95, `Adding image ${i + 1} of ${files.length}…`);
    const file = files[i];
    console.log(`[bento:img-to-pdf] Adding image ${i + 1}/${files.length}: ${file.name}`);
    const type = file.type.toLowerCase();

    let embedded;
    if (type === 'image/jpeg') {
      embedded = await pdf.embedJpg(await file.arrayBuffer());
    } else if (type === 'image/png') {
      embedded = await pdf.embedPng(await file.arrayBuffer());
    } else {
      // Transcode unsupported formats (webp/avif/gif/…) to PNG so pdf-lib can embed.
      const png = await encodeImage(file, { fmt: 'png' });
      embedded = await pdf.embedPng(await png.arrayBuffer());
    }

    const iw = embedded.width;
    const ih = embedded.height;

    if (size === 'fit') {
      const page = pdf.addPage([iw + margin * 2, ih + margin * 2]);
      page.drawImage(embedded, { x: margin, y: margin, width: iw, height: ih });
    } else {
      const [pw, ph] = PAGE_SIZES[size] ?? PAGE_SIZES.a4;
      const page = pdf.addPage([pw, ph]);
      const availW = pw - margin * 2;
      const availH = ph - margin * 2;
      const scale = Math.min(availW / iw, availH / ih, 1) || 1;
      const w = iw * scale;
      const h = ih * scale;
      page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
  }

  onProgress?.(0.97, 'Saving…');
  const out = await pdf.save();
  onProgress?.(1);
  const blob = bytesToBlob(out, 'application/pdf');
  const base = files.length === 1 ? files[0].name.replace(/\.[^.]+$/, '') : 'images';
  console.log('[bento:img-to-pdf] Done', {
    output: `${base}.pdf`,
    pages: pdf.getPageCount(),
    size: blob.size
  });
  return {
    blob,
    name: `${base}.pdf`,
    meta: `${pdf.getPageCount()} page${pdf.getPageCount() === 1 ? '' : 's'} · ${formatSize(blob.size)}`,
    cat: 'pdf'
  };
};

export default process;
