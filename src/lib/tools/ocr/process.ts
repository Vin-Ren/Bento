// ocr - local text recognition with tesseract.js (English LSTM model). Images are
// recognized directly; PDFs are rendered to page canvases with pdfjs and OCR'd page
// by page. Engine + language data are self-hosted under /tesseract (no runtime CDN).
import { createWorker, OEM } from 'tesseract.js';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { makeCanvas } from '../_shared/canvas';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const T = new URL(`${import.meta.env.BASE_URL}tesseract`, location.origin).href;

// English is self-hosted under /tesseract/lang; other languages fetch on first use.
const TESSDATA_CDN = 'https://tessdata.projectnaptha.com/4.0.0';

export const process: ProcessFn = async ({ file }, { values, onProgress, signal }) => {
  const lang = String(values.lang ?? 'eng');
  const langPath = lang === 'eng' ? `${T}/lang` : TESSDATA_CDN;
  const headers = values.headers !== false;
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

  // The recognize() pass reports 0..1 through the logger; map it into the current
  // page's slice of the overall bar so multi-page PDFs advance smoothly.
  const prog = { base: 0, span: 1, label: 'Recognizing…' };

  onProgress?.(-1, 'Loading OCR engine (first run ~18 MB)…');
  const worker = await createWorker(lang, OEM.LSTM_ONLY, {
    workerPath: `${T}/worker.min.js`,
    corePath: `${T}/core`,
    langPath,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text')
        onProgress?.(prog.base + m.progress * prog.span, prog.label);
    }
  });
  signal?.addEventListener('abort', () => void worker.terminate());

  try {
    const sections: string[] = [];

    if (isPdf) {
      const data = new Uint8Array(await file.arrayBuffer());
      let pdf;
      try {
        pdf = await pdfjs.getDocument({ data }).promise;
      } catch {
        throw new Error('Could not read this PDF.');
      }
      for (let i = 1; i <= pdf.numPages; i++) {
        if (signal?.aborted) throw new Error('Cancelled.');
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 2 }); // ~150dpi - enough for OCR
        const { canvas, ctx } = makeCanvas(viewport.width, viewport.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        prog.base = (i - 1) / pdf.numPages;
        prog.span = 1 / pdf.numPages;
        prog.label = `OCR page ${i} of ${pdf.numPages}…`;
        const { data: r } = await worker.recognize(canvas);
        let text = r.text.trim();
        if (headers) text = `- Page ${i} -\n${text}`;
        sections.push(text);
      }
    } else {
      prog.base = 0;
      prog.span = 1;
      const { data: r } = await worker.recognize(file);
      sections.push(r.text.trim());
    }

    const joined =
      sections
        .join('\n\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim() + '\n';
    if (joined.trim().length === 0) {
      throw new Error('No readable text found - try a clearer or higher-resolution scan.');
    }
    const blob = new Blob([joined], { type: 'text/plain;charset=utf-8' });
    onProgress?.(1);
    const base = file.name.replace(/\.[^.]+$/, '');
    const src = isPdf ? 'PDF' : 'image';
    return {
      blob,
      name: `${base}-ocr.txt`,
      meta: `${src} · ${formatSize(blob.size)} text`,
      cat: null
    };
  } finally {
    await worker.terminate();
  }
};

export default process;
