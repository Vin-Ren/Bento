// ocr - local text recognition with tesseract.js (English LSTM model). Images are
// recognized directly; PDFs are rendered to page canvases with pdfjs and OCR'd page
// by page. Engine + language data are self-hosted under /tesseract (no runtime CDN).
// Multiple workers run in parallel for batch jobs (one worker per concurrent file,
// up to min(4, hardwareConcurrency)).
import { createWorker, OEM } from 'tesseract.js';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { makeCanvas } from '../_shared/canvas';
import { zip } from '../_shared/zip';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const T = new URL(`${import.meta.env.BASE_URL}tesseract`, location.origin).href;

// English is self-hosted under /tesseract/lang; other languages fetch on first use.
const TESSDATA_CDN = 'https://tessdata.projectnaptha.com/4.0.0';

// Loading phase fraction: 0..RECOG_START = engine load, RECOG_START..1 = recognition.
const RECOG_START = 0.25;

// Tesseract fires these loading sub-phases in order, each reporting 0→1 independently.
// Map each to a slice of 0..1 so the bar advances without backward jumps.
const LOAD_PHASES: Record<string, [number, number]> = {
  'loading tesseract core': [0.0, 0.5],
  'initializing tesseract': [0.5, 0.6],
  'loading language traineddata': [0.6, 0.9],
  'initializing api': [0.9, 1.0]
};

/**
 * Preprocess a canvas for OCR: convert to grayscale + stretch contrast using the
 * 1st/99th-percentile of the luminance histogram. This substantially improves
 * accuracy on faint, yellowed, or low-contrast scans without over-sharpening.
 */
function preprocessForOcr(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const n = w * h;

  // Pass 1: grayscale + build luminance histogram
  const gray = new Uint8Array(n);
  const hist = new Int32Array(256);
  for (let i = 0; i < n; i++) {
    const g = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
    gray[i] = g;
    hist[g]++;
  }

  // Find 1st and 99th percentile to clip outliers before stretching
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

  // Pass 2: apply grayscale + contrast stretch
  for (let i = 0; i < n; i++) {
    const v = Math.min(255, Math.max(0, Math.round(((gray[i] - lo) / range) * 255)));
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
}

/** Convert an image Blob to a canvas (for preprocessing before Tesseract). */
function blobToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const { canvas, ctx } = makeCanvas(img.naturalWidth, img.naturalHeight);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not load image.'));
    };
    img.src = url;
  });
}

export const process: ProcessFn = async ({ file, files }, { values, onProgress, signal }) => {
  // Normalise: single-file tools pass files=[file]; multi-file passes the full array.
  const batch = files.length > 1 ? files : [file];
  console.log('[bento:ocr] Starting', { files: batch.map((f) => f.name), values });
  const lang = String(values.lang ?? 'eng');
  const langPath = lang === 'eng' ? `${T}/lang` : TESSDATA_CDN;
  const headers = values.headers !== false;

  // Cap workers at 4 and at batch size (no point spawning idle workers).
  const numWorkers = Math.min(4, navigator.hardwareConcurrency || 2, batch.length);
  console.log('[bento:ocr] Workers', { numWorkers, files: batch.length, lang });

  // Progress state — both arrays are shared across the async worker chains and
  // read synchronously in totalFrac(), so no race hazard in single-threaded JS.
  //
  // workerLoad[wi] = 0..1 fraction of the loading slice (0..RECOG_START)
  // fileRecog[fi]  = 0..1 fraction of the recognition slice per file
  const workerLoad = new Array<number>(numWorkers).fill(0);
  const fileRecog = new Array<number>(batch.length).fill(0);

  // Per-worker mutable state for the logger to locate progress within the right file/page.
  const workerState = Array.from({ length: numWorkers }, () => ({
    fileIdx: -1,
    pageIdx: 0, // 0-based page currently being recognized
    totalPages: 1
  }));

  function totalFrac(): number {
    const loadAvg = workerLoad.reduce((a, b) => a + b, 0) / numWorkers;
    const recogAvg = fileRecog.reduce((a, b) => a + b, 0) / batch.length;
    return loadAvg * RECOG_START + recogAvg * (1 - RECOG_START);
  }

  // Create all workers in parallel so loading phases overlap.
  const workers = await Promise.all(
    Array.from({ length: numWorkers }, (_, wi) =>
      createWorker(lang, OEM.LSTM_ONLY, {
        workerPath: `${T}/worker.min.js`,
        corePath: `${T}/core`,
        langPath,
        logger: (m: { status: string; progress: number }) => {
          if (m.status === 'recognizing text') {
            const { fileIdx, pageIdx, totalPages } = workerState[wi];
            if (fileIdx >= 0) {
              // Within a multi-page PDF: completed pages + current page progress.
              fileRecog[fileIdx] = (pageIdx + m.progress) / totalPages;
            }
            // No label on per-tick updates — the log dedup tracks stage prefixes and
            // parallel workers would write hundreds of alternating filename entries.
            // The labelled onProgress before each recognize() call handles the log.
            onProgress?.(totalFrac());
          } else {
            const phase = LOAD_PHASES[m.status];
            if (phase) {
              const [s, e] = phase;
              workerLoad[wi] = s + m.progress * (e - s);
              onProgress?.(totalFrac(), 'Loading OCR engine...');
            }
          }
        }
      })
    )
  );

  signal?.addEventListener('abort', () => void Promise.all(workers.map((w) => w.terminate())));

  try {
    // Distribute files round-robin across workers so no worker idles while another
    // has a queue. Each worker processes its slice sequentially.
    const chunks: number[][] = Array.from({ length: numWorkers }, () => []);
    for (let fi = 0; fi < batch.length; fi++) {
      chunks[fi % numWorkers].push(fi);
    }

    // Run all worker chunks in parallel; collect per-chunk results.
    const chunkResults = await Promise.all(
      workers.map(async (worker, wi) => {
        const results: { f: File; pages: string[] }[] = [];

        for (const fi of chunks[wi]) {
          if (signal?.aborted) throw new Error('Cancelled.');
          const f = batch[fi];
          workerState[wi].fileIdx = fi;
          const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
          const pages: string[] = [];

          if (isPdf) {
            const data = new Uint8Array(await f.arrayBuffer());
            let pdf;
            try {
              pdf = await pdfjs.getDocument({ data }).promise;
            } catch {
              throw new Error(`Could not read PDF: ${f.name}`);
            }
            workerState[wi].totalPages = pdf.numPages;
            for (let i = 1; i <= pdf.numPages; i++) {
              if (signal?.aborted) throw new Error('Cancelled.');
              const page = await pdf.getPage(i);
              // 3x scale ~225 dpi - meaningfully better than 2x for small or dense text
              const viewport = page.getViewport({ scale: 3 });
              const { canvas, ctx } = makeCanvas(viewport.width, viewport.height);
              await page.render({ canvasContext: ctx, viewport, canvas }).promise;
              preprocessForOcr(canvas);
              workerState[wi].pageIdx = i - 1; // 0-based before recognize fires
              console.log(`[bento:ocr] w${wi} recognizing ${f.name} page ${i}/${pdf.numPages}`);
              onProgress?.(
                totalFrac(),
                batch.length > 1 ? `OCR ${f.name} p${i}…` : `OCR page ${i} of ${pdf.numPages}…`
              );
              const { data: r } = await worker.recognize(canvas);
              fileRecog[fi] = i / pdf.numPages; // snap to exact value after page completes
              let text = r.text.trim();
              if (headers) text = `- Page ${i} -\n${text}`;
              pages.push(text);
            }
          } else {
            workerState[wi].totalPages = 1;
            workerState[wi].pageIdx = 0;
            const canvas = await blobToCanvas(f);
            preprocessForOcr(canvas);
            console.log(`[bento:ocr] w${wi} recognizing ${f.name}`);
            onProgress?.(totalFrac(), batch.length > 1 ? `OCR ${f.name}…` : 'Recognizing…');
            const { data: r } = await worker.recognize(canvas);
            fileRecog[fi] = 1;
            pages.push(r.text.trim());
          }

          results.push({ f, pages });
        }

        return results;
      })
    );

    // Reassemble in original file order (chunk results are per-worker, not per-file).
    const fileResults: { f: File; pages: string[] }[] = new Array(batch.length);
    for (let wi = 0; wi < numWorkers; wi++) {
      for (let ci = 0; ci < chunks[wi].length; ci++) {
        fileResults[chunks[wi][ci]] = chunkResults[wi][ci];
      }
    }

    onProgress?.(1);
    const isBatch = batch.length > 1;

    if (isBatch && values.merge) {
      // All files merged into a single .txt with filename separators.
      const sections: string[] = [];
      for (const { f, pages } of fileResults) {
        const txt = pages
          .join('\n\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        if (!txt) continue;
        sections.push(`=== ${f.name} ===\n${txt}`);
      }
      if (sections.length === 0)
        throw new Error('No readable text found - try clearer or higher-resolution scans.');
      const joined = sections.join('\n\n').trim() + '\n';
      const blob = new Blob([joined], { type: 'text/plain;charset=utf-8' });
      console.log('[bento:ocr] Done', { output: 'ocr-batch.txt', chars: joined.length });
      return {
        blob,
        name: 'ocr-batch.txt',
        meta: `${batch.length} files → ${formatSize(blob.size)} text`,
        cat: null
      };
    } else if (isBatch) {
      // Each input file becomes its own .txt inside a zip.
      const entries: { name: string; data: Uint8Array }[] = [];
      for (const { f, pages } of fileResults) {
        const txt =
          pages
            .join('\n\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim() + '\n';
        if (!txt.trim()) continue;
        const base = f.name.replace(/\.[^.]+$/, '');
        entries.push({ name: `${base}-ocr.txt`, data: new TextEncoder().encode(txt) });
      }
      if (entries.length === 0)
        throw new Error('No readable text found - try clearer or higher-resolution scans.');
      const blob = await zip(entries, 6);
      console.log('[bento:ocr] Done', { output: 'ocr-batch.zip', files: entries.length });
      return {
        blob,
        name: 'ocr-batch.zip',
        meta: `${batch.length} files → ${formatSize(blob.size)} zip`,
        cat: null
      };
    } else {
      const { f, pages } = fileResults[0];
      const joined =
        pages
          .join('\n\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim() + '\n';
      if (!joined.trim())
        throw new Error('No readable text found - try a clearer or higher-resolution scan.');
      const blob = new Blob([joined], { type: 'text/plain;charset=utf-8' });
      const base = f.name.replace(/\.[^.]+$/, '');
      const hasPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      console.log('[bento:ocr] Done', { output: `${base}-ocr.txt`, chars: joined.length });
      return {
        blob,
        name: `${base}-ocr.txt`,
        meta: `${hasPdf ? 'PDF' : 'image'} · ${formatSize(blob.size)} text`,
        cat: null
      };
    }
  } finally {
    await Promise.all(workers.map((w) => w.terminate()));
  }
};

export default process;
