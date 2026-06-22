import { PDFDocument, degrees, rgb } from 'pdf-lib';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { bytesToBlob } from '../_shared/blob';
import { embedTextFont, unsupportedChars } from '../_shared/pdfFont';

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:pdf-watermark] Starting', { file: file.name, size: file.size, values });
  const text = String(values.text ?? '').trim() || 'CONFIDENTIAL';
  const opacity = Math.min(1, Math.max(0.05, Number(values.opacity ?? 20) / 100));
  const size = Number(values.size ?? 60);

  const missing = await unsupportedChars(text, 'bold');
  if (missing.length)
    throw new Error(
      `These characters can't be drawn in the watermark font: ${missing.join(' ')} — try Latin-script text.`
    );

  const bytes = await file.arrayBuffer();
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  } catch {
    throw new Error('Could not read this PDF - is it valid and unencrypted?');
  }

  console.log('[bento:pdf-watermark] Stamping', { text, opacity, size });
  const font = await embedTextFont(doc, 'bold');
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    onProgress?.((i / pages.length) * 0.9, `Stamping page ${i + 1} of ${pages.length}…`);
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, size);
    page.drawText(text, {
      x: width / 2 - (textWidth / 2) * Math.cos(Math.PI / 4),
      y: height / 2 - (textWidth / 2) * Math.sin(Math.PI / 4),
      size,
      font,
      color: rgb(0.1, 0.1, 0.1),
      opacity,
      rotate: degrees(45)
    });
  });

  onProgress?.(0.95, 'Saving…');
  const out = await doc.save();
  onProgress?.(1);
  const blob = bytesToBlob(out, 'application/pdf');
  const baseName = file.name.replace(/\.pdf$/i, '');
  console.log('[bento:pdf-watermark] Done', {
    output: `${baseName}-watermarked.pdf`,
    pages: pages.length,
    size: blob.size
  });
  return {
    blob,
    name: `${baseName}-watermarked.pdf`,
    meta: `${pages.length} pages stamped · ${formatSize(blob.size)}`,
    cat: 'pdf'
  };
};

export default process;
