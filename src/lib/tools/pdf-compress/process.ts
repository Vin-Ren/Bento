import type { ProcessFn } from '../types';
import { formatSize, pct } from '$lib/utils/formatSize';
import { bytesToBlob } from '../_shared/blob';
import { PDFDocument } from 'pdf-lib';
import GsWorker from './gs.worker?worker';

// The engine download (~16 MB, first run) gets the first slice of the bar.
// The worker now streams real download progress; NOMINAL_LOAD_MS is a fallback
// for when content-length is absent (e.g., cached/compressed responses).
const LOAD_W = 0.2;
const NOMINAL_LOAD_MS = 8000;

const PRESET: Record<string, string> = { light: '/printer', balanced: '/ebook', strong: '/screen' };

function buildArgs(level: string, dpi: number): string[] {
  return [
    '-sDEVICE=pdfwrite',
    // 1.5+ enables compressed object/xref streams - 1.4 re-expands the file
    // structure and can make already-optimized PDFs larger.
    '-dCompatibilityLevel=1.5',
    `-dPDFSETTINGS=${PRESET[level] ?? '/ebook'}`,
    '-dDownsampleColorImages=true',
    `-dColorImageResolution=${dpi}`,
    '-dDownsampleGrayImages=true',
    `-dGrayImageResolution=${dpi}`,
    '-dColorImageDownsampleType=/Bicubic',
    '-dGrayImageDownsampleType=/Bicubic',
    '-dDetectDuplicateImages=true',
    '-dSubsetFonts=true',
    '-dCompressFonts=true',
    '-dNOPAUSE',
    '-dBATCH',
    '-sOutputFile=/output.pdf',
    '/input.pdf'
  ];
}

export const process: ProcessFn = async ({ file }, { values, onProgress, signal }) => {
  console.log('[bento:pdf-compress] Starting', { file: file.name, size: file.size, values });
  const level = String(values.level ?? 'balanced');
  const dpi = Number(values.dpi ?? 150);
  const gsBase = new URL(`${import.meta.env.BASE_URL}gs`, location.origin).href;

  let input: ArrayBuffer;
  try {
    input = await file.arrayBuffer();
  } catch {
    throw new Error('Could not read the file.');
  }

  // Page count gives the compression stage a real fraction. Best-effort: skip silently
  // for encrypted/odd PDFs (the page stage then falls back to the scaffold's estimate).
  let totalPages = 0;
  try {
    const doc = await PDFDocument.load(input, { updateMetadata: false });
    totalPages = doc.getPageCount();
  } catch {
    /* unknown total - fall back to indeterminate per-page progress */
  }

  console.log('[bento:pdf-compress] Loading Ghostscript', { level, dpi, totalPages });
  onProgress?.(0, 'Downloading Ghostscript (~16 MB)...');

  return new Promise((resolve, reject) => {
    const worker = new GsWorker();

    // Whether we've received at least one real download progress event from the worker.
    // If content-length is absent (cached/compressed response), fall back to timed creep.
    let hasDownloadProgress = false;

    // Fallback timed creep for when real download progress is unavailable.
    const loadStart = Date.now();
    let loadTimer: ReturnType<typeof setInterval> | undefined = setInterval(() => {
      if (hasDownloadProgress) return; // real progress takes over
      const f = Math.min(LOAD_W * 0.97, ((Date.now() - loadStart) / NOMINAL_LOAD_MS) * LOAD_W);
      onProgress?.(f, 'Downloading Ghostscript (~16 MB)...');
    }, 200);
    const stopLoadTimer = () => {
      if (loadTimer) {
        clearInterval(loadTimer);
        loadTimer = undefined;
      }
    };

    // Compression-phase fallback timer: advances the bar through the compression
    // range at a nominal pace so it never appears stuck when GS page events are
    // absent or sparse. Page events override this with accurate fractions via the
    // estimator's never-go-backward guarantee - the timer is just a floor.
    // Nominal: 1.5 s/page (minimum 6 s), capped at 90% so we never hit 100% early.
    let compressTimer: ReturnType<typeof setInterval> | undefined;
    let compressStart = 0;
    const NOMINAL_COMPRESS_MS = Math.max(6000, totalPages * 1500);
    const startCompressTimer = () => {
      compressStart = Date.now();
      compressTimer = setInterval(() => {
        const t = Math.min(0.9, (Date.now() - compressStart) / NOMINAL_COMPRESS_MS);
        // No note: don't overwrite page-specific status; just silently advance the bar.
        onProgress?.(LOAD_W + t * (1 - LOAD_W));
      }, 400);
    };
    const stopCompressTimer = () => {
      if (compressTimer) {
        clearInterval(compressTimer);
        compressTimer = undefined;
      }
    };

    const cleanup = () => {
      stopLoadTimer();
      stopCompressTimer();
      worker.terminate();
    };

    signal?.addEventListener('abort', () => {
      cleanup();
      reject(new Error('Cancelled.'));
    });

    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg.type === 'download') {
        // Real WASM download progress from the worker's ReadableStream fetch.
        hasDownloadProgress = true;
        const frac = (msg.frac as number) * LOAD_W;
        onProgress?.(frac, 'Downloading Ghostscript (~16 MB)...');
      } else if (msg.type === 'loaded') {
        // Anchor at LOAD_W (stops creep from overshooting) then start the
        // compression fallback timer so the bar keeps moving even when GS
        // doesn't emit parseable "Page N" lines.
        stopLoadTimer();
        onProgress?.(LOAD_W, 'Compressing...');
        startCompressTimer();
      } else if (msg.type === 'page') {
        stopLoadTimer();
        const p = msg.page as number;
        console.log(
          `[bento:pdf-compress] Compressing page ${p}${totalPages ? `/${totalPages}` : ''}`
        );
        if (totalPages > 0) {
          const frac = LOAD_W + Math.min(1, p / totalPages) * (1 - LOAD_W);
          onProgress?.(frac, `Compressing page ${p} of ${totalPages}...`);
        } else {
          onProgress?.(-1, `Compressing page ${p}...`);
        }
      } else if (msg.type === 'done') {
        cleanup();
        onProgress?.(1);
        console.log('[bento:pdf-compress] Done', {
          inputSize: file.size,
          outputSize: msg.out.byteLength
        });
        const out = bytesToBlob(new Uint8Array(msg.out), 'application/pdf');
        const baseName = file.name.replace(/\.pdf$/i, '');
        // Already-optimized PDFs can come back larger - never hand back a
        // bigger file; keep the original instead.
        if (file.size > 0 && out.size >= file.size) {
          resolve({
            blob: file,
            name: `${baseName}-min.pdf`,
            meta: `already optimized · ${formatSize(file.size)} · original kept`,
            cat: 'pdf'
          });
          return;
        }
        const delta = file.size > 0 ? Math.round((1 - out.size / file.size) * 100) : 0;
        resolve({
          blob: out,
          name: `${baseName}-min.pdf`,
          meta: `${pct(delta)} · ${formatSize(out.size)} · text preserved`,
          cat: 'pdf'
        });
      } else if (msg.type === 'error') {
        cleanup();
        reject(new Error(msg.message || 'Ghostscript failed.'));
      }
    };
    worker.onerror = (e) => {
      cleanup();
      reject(new Error(e.message || 'Ghostscript worker crashed.'));
    };

    worker.postMessage({ gsBase, inputBytes: input, args: buildArgs(level, dpi) }, [input]);
  });
};

export default process;
