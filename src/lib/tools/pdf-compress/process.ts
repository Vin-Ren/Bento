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
// Page events only cover the processing phase. GS's finalization pass (output
// writing, dedup scan, xref table) emits no events and can take 15-30% of total
// time. Reserve the last 20% of the compression window for it so the bar keeps
// moving instead of stalling near 85%.
const PAGE_FRAC = 0.8;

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
    '-dDownsampleMonoImages=true',
    `-dMonoImageResolution=${dpi}`,
    '-dMonoImageDownsampleType=/Subsample',
    '-dColorImageDownsampleType=/Bicubic',
    '-dGrayImageDownsampleType=/Bicubic',
    '-dAutoRotatePages=/None',
    // Only worth the cost on 'strong' — hashing every image across the whole PDF
    // happens silently during finalization and adds 15-60 s on image-heavy files.
    // Most authoring tools already deduplicate images, so the saving is near-zero
    // for 'light' and 'balanced'.
    ...(level === 'strong' ? ['-dDetectDuplicateImages=true'] : []),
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

  // Where the bar sits once all page events are received (before finalization).
  const compressEnd = LOAD_W + PAGE_FRAC * (1 - LOAD_W); // ≈ 0.84
  // Finalization estimate: output writing + font subsetting + (if strong) image dedup scan.
  // File size drives most of the cost (image data compression); pages drive font subsetting.
  // Old divisor of 300_000 made large files contribute almost nothing — bumped to 50_000
  // so a 50 MB PDF estimates ~17 s instead of ~10 s, keeping the bar from flatlining early.
  const nominalFinalizeMs = Math.max(4000, totalPages * 150 + input.byteLength / 50_000);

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

    // Compression-phase fallback timer: advances the bar through the page-processing
    // window when GS page events are absent or sparse.
    // Capped at PAGE_FRAC of compression range; once saturated it hands off to the
    // finalize timer so the bar keeps moving through the output-writing phase.
    // Nominal: 1.2 s/page (minimum 6 s).
    let compressTimer: ReturnType<typeof setInterval> | undefined;
    let compressStart = 0;
    const NOMINAL_COMPRESS_MS = Math.max(6000, totalPages * 1200);
    const startCompressTimer = () => {
      compressStart = Date.now();
      compressTimer = setInterval(() => {
        const t = Math.min(PAGE_FRAC, (Date.now() - compressStart) / NOMINAL_COMPRESS_MS);
        onProgress?.(LOAD_W + t * (1 - LOAD_W));
        // Timer saturated → hand off to finalization phase.
        if (t >= PAGE_FRAC * 0.98) startFinalizeTimer();
      }, 300);
    };
    const stopCompressTimer = () => {
      if (compressTimer) {
        clearInterval(compressTimer);
        compressTimer = undefined;
      }
    };

    // Finalization timer: runs after all pages are processed (or after the compress
    // timer saturates). Creeps from compressEnd toward 0.99 with a "Finalizing PDF…"
    // label so the user sees forward motion instead of a frozen bar.
    let finalizeTimer: ReturnType<typeof setInterval> | undefined;
    let finalizeStart = 0;
    const startFinalizeTimer = () => {
      if (finalizeTimer) return; // idempotent
      stopCompressTimer();
      finalizeStart = Date.now();
      finalizeTimer = setInterval(() => {
        // Asymptotic easing: bar always moves but decelerates (~92% of range at 1x nominal,
        // ~99% at 2x nominal). Never freezes regardless of actual GS finalization duration.
        const t = 1 - Math.exp((-2.5 * (Date.now() - finalizeStart)) / nominalFinalizeMs);
        onProgress?.(compressEnd + t * (0.99 - compressEnd), 'Finalizing PDF...');
      }, 150);
    };
    const stopFinalizeTimer = () => {
      if (finalizeTimer) {
        clearInterval(finalizeTimer);
        finalizeTimer = undefined;
      }
    };

    const cleanup = () => {
      stopLoadTimer();
      stopCompressTimer();
      stopFinalizeTimer();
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
      } else if (msg.type === 'pages_total') {
        // GS emits "Processing pages 1 through N" before the first Page event.
        // Use it as a fallback when pdf-lib couldn't determine the count.
        if (totalPages === 0) totalPages = msg.total as number;
      } else if (msg.type === 'page') {
        stopLoadTimer();
        const p = msg.page as number;
        console.log(
          `[bento:pdf-compress] Compressing page ${p}${totalPages ? `/${totalPages}` : ''}`
        );
        if (totalPages > 0) {
          // Map pages into the first PAGE_FRAC of the compression window.
          // The remaining fraction is reserved for the finalization pass.
          const pageFrac =
            LOAD_W + Math.min(PAGE_FRAC, (p / totalPages) * PAGE_FRAC) * (1 - LOAD_W);
          onProgress?.(pageFrac, `Compressing page ${p} of ${totalPages}...`);
          if (p >= totalPages) startFinalizeTimer();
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
