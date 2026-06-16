// pdf-rotate - rotate all pages (or a subset) by a multiple of 90° via pdf-lib.
// Rotation is additive to each page's existing rotation, so re-running compounds.
import { PDFDocument, degrees } from 'pdf-lib';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { bytesToBlob } from '../_shared/blob';
import { parseRanges } from '../_shared/ranges';

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:pdf-rotate] Starting', { file: file.name, size: file.size, values });
  const angle = ((Number(values.angle ?? 90) % 360) + 360) % 360;
  const rangeStr = String(values.pages ?? '').trim();

  onProgress?.(0.2, 'Reading…');
  let pdf: PDFDocument;
  try {
    pdf = await PDFDocument.load(await file.arrayBuffer());
  } catch {
    throw new Error('Could not read this PDF - is it valid and unencrypted?');
  }

  const pages = pdf.getPages();
  const count = pages.length;

  // Which 1-based pages to rotate (default: all).
  let targets: Set<number>;
  if (rangeStr) {
    targets = new Set<number>();
    for (const [a, b] of parseRanges(rangeStr, count)) {
      for (let p = a; p <= b; p++) targets.add(p);
    }
  } else {
    targets = new Set(Array.from({ length: count }, (_, i) => i + 1));
  }

  console.log('[bento:pdf-rotate] Rotating', { angle, pages: targets.size, total: count });
  onProgress?.(0.5, 'Rotating…');
  for (let i = 0; i < count; i++) {
    if (!targets.has(i + 1)) continue;
    const cur = pages[i].getRotation().angle;
    pages[i].setRotation(degrees((cur + angle) % 360));
  }

  onProgress?.(0.9, 'Saving…');
  const out = await pdf.save();
  onProgress?.(1);
  const blob = bytesToBlob(out, 'application/pdf');
  const base = file.name.replace(/\.pdf$/i, '');
  const n = targets.size;
  console.log('[bento:pdf-rotate] Done', {
    output: `${base}-rotated.pdf`,
    pagesRotated: n,
    size: blob.size
  });
  return {
    blob,
    name: `${base}-rotated.pdf`,
    meta: `${angle}° · ${n} of ${count} page${count === 1 ? '' : 's'} · ${formatSize(blob.size)}`,
    cat: 'pdf'
  };
};

export default process;
