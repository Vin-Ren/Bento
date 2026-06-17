// pdf-text - extract the embedded (selectable) text layer with pdfjs. Note: this
// reads real text, not pixels - scanned/image-only PDFs have no text to pull (that
// needs OCR). Lines are reconstructed from pdfjs' end-of-line markers.
// When no text layer is found, falls back to Tesseract OCR automatically.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker, OEM } from 'tesseract.js';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { makeCanvas } from '../_shared/canvas';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const T = new URL(`${import.meta.env.BASE_URL}tesseract`, location.origin).href;
const TESSDATA_CDN = 'https://tessdata.projectnaptha.com/4.0.0';

function preprocessForOcr(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const n = w * h;
  const gray = new Uint8Array(n);
  const hist = new Int32Array(256);
  for (let i = 0; i < n; i++) {
    const g = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
    gray[i] = g;
    hist[g]++;
  }
  const loTgt = n * 0.01;
  const hiTgt = n * 0.99;
  let acc = 0,
    lo = 0,
    hi = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc < loTgt) lo = v;
    if (acc < hiTgt) hi = v;
  }
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < n; i++) {
    const v = Math.min(255, Math.max(0, Math.round(((gray[i] - lo) / range) * 255)));
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
}

export const process: ProcessFn = async ({ file }, { values, onProgress, signal }) => {
  console.log('[bento:pdf-text] Starting', { file: file.name, size: file.size, values });
  const format = String(values.format ?? 'txt');
  const isMd = format === 'md';
  const breaks = String(values.breaks ?? 'lines');
  const headers = values.headers !== false;
  const forceOcr = values.force_ocr === true;

  const data = new Uint8Array(await file.arrayBuffer());
  let pdf;
  try {
    pdf = await pdfjs.getDocument({ data }).promise;
  } catch {
    throw new Error('Could not read this PDF.');
  }

  const sections: string[] = [];
  let charCount = 0;
  for (let i = 1; i <= pdf.numPages && !forceOcr; i++) {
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
          ? lines.map((l) => l.replace(/[ \t]+$/, '')).join('  \n')
          : lines.join('\n').replace(/[ \t]+$/gm, '');

    charCount += text.length;
    if (headers) text = isMd ? `## Page ${i}\n\n${text}` : `- Page ${i} -\n${text}`;
    sections.push(text);
  }

  // No selectable text layer, or user requested OCR mode — run Tesseract OCR.
  if (charCount === 0 || forceOcr) {
    const reason = forceOcr ? 'OCR mode enabled' : 'no text layer found';
    console.log(`[bento:pdf-text] ${reason}, running OCR`);
    onProgress?.(
      -1,
      forceOcr ? 'OCR mode — loading engine…' : 'No text layer — loading OCR engine…'
    );
    const lang = String(values.lang ?? 'eng');
    const langPath = lang === 'eng' ? `${T}/lang` : TESSDATA_CDN;
    const prog = { base: 0, span: 1 };
    const worker = await createWorker(lang, OEM.LSTM_ONLY, {
      workerPath: `${T}/worker.min.js`,
      corePath: `${T}/core`,
      langPath,
      logger: (m: { status: string; progress: number }) => {
        if (m.status === 'recognizing text')
          onProgress?.(prog.base + m.progress * prog.span, `OCR page…`);
      }
    });
    signal?.addEventListener('abort', () => void worker.terminate());
    try {
      sections.length = 0;
      for (let i = 1; i <= pdf.numPages; i++) {
        if (signal?.aborted) throw new Error('Cancelled.');
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 3 });
        const { canvas, ctx } = makeCanvas(viewport.width, viewport.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        preprocessForOcr(canvas);
        prog.base = (i - 1) / pdf.numPages;
        prog.span = 1 / pdf.numPages;
        console.log(`[bento:pdf-text] OCR page ${i}/${pdf.numPages}`);
        const { data: r } = await worker.recognize(canvas);
        let text = r.text.trim();
        if (headers) text = isMd ? `## Page ${i}\n\n${text}` : `- Page ${i} -\n${text}`;
        sections.push(text);
        charCount += text.length;
      }
    } finally {
      await worker.terminate();
    }

    if (charCount === 0) {
      throw new Error('No readable text found — try a clearer or higher-resolution scan.');
    }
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
