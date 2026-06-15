import type { ProcessFn } from '../types';
import { formatSize, pct } from '$lib/utils/formatSize';
import { bytesToBlob } from '../_shared/blob';
import GsWorker from './gs.worker?worker';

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

  console.log('[bento:pdf-compress] Loading Ghostscript', { level, dpi });
  onProgress?.(-1, 'Loading ghostscript (first run ~16 MB)…');

  return new Promise((resolve, reject) => {
    const worker = new GsWorker();
    const cleanup = () => worker.terminate();

    signal?.addEventListener('abort', () => {
      cleanup();
      reject(new Error('Cancelled.'));
    });

    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg.type === 'page') {
        console.log(`[bento:pdf-compress] Compressing page ${msg.page}`);
        onProgress?.(-1, `Compressing page ${msg.page}…`);
      } else if (msg.type === 'done') {
        cleanup();
        onProgress?.(1);
        console.log('[bento:pdf-compress] Done', { inputSize: file.size, outputSize: msg.out.byteLength });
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
