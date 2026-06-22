import { PDFDocument, rgb } from 'pdf-lib';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { bytesToBlob } from '../_shared/blob';
import { embedTextFont, unsupportedChars } from '../_shared/pdfFont';

function today(): string {
  return new Date()
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    .toUpperCase();
}

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:pdf-sign] Starting', { file: file.name, size: file.size, values });
  const name = String(values.name ?? '').trim();
  if (!name) throw new Error('Type a name to sign with.');
  const missing = await unsupportedChars(name, 'italic');
  if (missing.length)
    throw new Error(
      `These characters can't be drawn in the signature font: ${missing.join(' ')} — try a Latin-script name.`
    );

  const bytes = await file.arrayBuffer();
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes);
  } catch {
    throw new Error('Could not read this PDF - is it valid and unencrypted?');
  }

  console.log('[bento:pdf-sign] Signing', {
    name,
    page: values.page ?? 'all',
    date: !!values.date
  });
  onProgress?.(0.4, 'Signing…');
  const font = await embedTextFont(doc, 'italic');
  const meta = await embedTextFont(doc, 'regular');

  const pages = doc.getPages();
  let targets = pages;
  if (values.page === 'first') targets = [pages[0]];
  else if (values.page === 'last') targets = [pages[pages.length - 1]];

  for (const page of targets) {
    const size = 22;
    const x = 48;
    const y = 64;
    page.drawText(name, { x, y: y + 16, size, font, color: rgb(0.1, 0.1, 0.1) });
    page.drawLine({
      start: { x, y: y + 10 },
      end: { x: x + Math.max(160, font.widthOfTextAtSize(name, size)), y: y + 10 },
      thickness: 1,
      color: rgb(0.1, 0.1, 0.1)
    });
    const tag = `SIGNED${values.date ? ` · ${today()}` : ''}`;
    page.drawText(tag, { x, y: y - 4, size: 8, font: meta, color: rgb(0.44, 0.43, 0.4) });
  }

  onProgress?.(0.9, 'Saving…');
  const out = await doc.save();
  onProgress?.(1);
  const blob = bytesToBlob(out, 'application/pdf');
  const base = file.name.replace(/\.pdf$/i, '');
  console.log('[bento:pdf-sign] Done', { output: `${base}-signed.pdf`, size: blob.size });
  return {
    blob,
    name: `${base}-signed.pdf`,
    meta: `signed by ${name} · ${formatSize(blob.size)}`,
    cat: 'pdf'
  };
};

export default process;
