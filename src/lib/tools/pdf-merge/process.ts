// pdf-merge - real client-side merge via pdf-lib (per reference/pdf_merger.html).
import { PDFDocument } from 'pdf-lib';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { bytesToBlob } from '../_shared/blob';

export const process: ProcessFn = async ({ files }, { onProgress }) => {
  console.log('[bento:pdf-merge] Starting', { files: files.map((f) => f.name) });
  if (files.length < 2) throw new Error('Add at least two PDFs to merge.');

  const merged = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    onProgress?.((i / files.length) * 0.9, `Merging ${i + 1} of ${files.length}…`);
    console.log(`[bento:pdf-merge] Merging file ${i + 1}/${files.length}: ${files[i].name}`);
    const bytes = await files[i].arrayBuffer();
    let src: PDFDocument;
    try {
      src = await PDFDocument.load(bytes);
    } catch {
      throw new Error(`Could not read "${files[i].name}" - is it a valid, unencrypted PDF?`);
    }
    const pages = await merged.copyPages(src, src.getPageIndices());
    pages.forEach((p) => merged.addPage(p));
  }

  onProgress?.(0.95, 'Saving…');
  const out = await merged.save();
  onProgress?.(1);
  const blob = bytesToBlob(out, 'application/pdf');
  console.log('[bento:pdf-merge] Done', { pages: merged.getPageCount(), size: blob.size });
  return {
    blob,
    name: 'merged.pdf',
    meta: `${merged.getPageCount()} pages · ${formatSize(blob.size)}`,
    cat: 'pdf'
  };
};

export default process;
