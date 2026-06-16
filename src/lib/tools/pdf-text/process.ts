// pdf-text - extract the embedded (selectable) text layer with pdfjs. Note: this
// reads real text, not pixels - scanned/image-only PDFs have no text to pull (that
// needs OCR). Lines are reconstructed from pdfjs' end-of-line markers.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:pdf-text] Starting', { file: file.name, size: file.size, values });
  const format = String(values.format ?? 'txt');
  const isMd = format === 'md';
  const breaks = String(values.breaks ?? 'lines');
  const headers = values.headers !== false;

  const data = new Uint8Array(await file.arrayBuffer());
  let pdf;
  try {
    pdf = await pdfjs.getDocument({ data }).promise;
  } catch {
    throw new Error('Could not read this PDF.');
  }

  const sections: string[] = [];
  let charCount = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    onProgress?.((i - 1) / pdf.numPages, `Reading page ${i} of ${pdf.numPages}…`);
    console.log(`[bento:pdf-text] Reading page ${i}/${pdf.numPages}`);
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();

    const lines: string[] = [];
    let line = '';
    for (const item of content.items) {
      if (!('str' in item)) continue;
      line += item.str;
      if (item.hasEOL) {
        lines.push(line);
        line = '';
      }
    }
    if (line) lines.push(line);

    let text =
      breaks === 'flow'
        ? lines
            .join(' ')
            .replace(/[ \t]{2,}/g, ' ')
            .trim()
        : isMd
          ? // two trailing spaces = Markdown hard break (preserves line layout)
            lines.map((l) => l.replace(/[ \t]+$/, '')).join('  \n')
          : lines.join('\n').replace(/[ \t]+$/gm, '');

    charCount += text.length;
    if (headers) text = isMd ? `## Page ${i}\n\n${text}` : `- Page ${i} -\n${text}`;
    sections.push(text);
  }

  onProgress?.(0.98, 'Saving…');
  const joined =
    sections
      .join('\n\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n';
  const blob = new Blob([joined], {
    type: isMd ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8'
  });
  onProgress?.(1);

  if (charCount === 0) {
    throw new Error('No selectable text found - this looks like a scanned/image PDF (needs OCR).');
  }

  const base = file.name.replace(/\.pdf$/i, '');
  console.log('[bento:pdf-text] Done', {
    output: `${base}.${isMd ? 'md' : 'txt'}`,
    pages: pdf.numPages,
    chars: charCount
  });
  return {
    blob,
    name: `${base}.${isMd ? 'md' : 'txt'}`,
    meta: `${pdf.numPages} page${pdf.numPages === 1 ? '' : 's'} · ${formatSize(blob.size)}`,
    cat: null
  };
};

export default process;
