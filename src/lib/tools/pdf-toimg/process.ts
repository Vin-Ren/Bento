import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ProcessFn } from '../types';
import { zip, type ZipEntry, blobBytes } from '../_shared/zip';
import { makeCanvas, canvasToBlob } from '../_shared/canvas';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:pdf-toimg] Starting', { file: file.name, size: file.size, values });
  const fmt = String(values.fmt ?? 'png');
  const dpi = Number(values.dpi ?? 150);
  const scale = dpi / 72;
  const mime = MIME[fmt] ?? 'image/png';
  const ext = fmt === 'jpg' ? 'jpg' : fmt;

  const data = new Uint8Array(await file.arrayBuffer());
  let pdf;
  try {
    pdf = await pdfjs.getDocument({ data }).promise;
  } catch {
    throw new Error('Could not read this PDF.');
  }

  const base = file.name.replace(/\.pdf$/i, '');
  const entries: ZipEntry[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    onProgress?.((i - 1) / pdf.numPages, `Rendering page ${i} of ${pdf.numPages}…`);
    console.log(`[bento:pdf-toimg] Rendering page ${i}/${pdf.numPages} as ${fmt} @ ${dpi}dpi`);
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const { canvas, ctx } = makeCanvas(viewport.width, viewport.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const blob = await canvasToBlob(canvas, mime, fmt === 'png' ? undefined : 0.9);
    entries.push({ name: `${base}-p${i}.${ext}`, data: await blobBytes(blob) });
  }

  if (entries.length === 1) {
    onProgress?.(1);
    const only = entries[0];
    console.log('[bento:pdf-toimg] Done', { output: only.name, pages: 1, fmt, dpi });
    return {
      blob: new Blob([only.data as BlobPart], { type: mime }),
      name: only.name,
      meta: `1 page · ${ext.toUpperCase()} @ ${dpi} dpi`,
      cat: 'img'
    };
  }

  onProgress?.(0.97, 'Zipping…');
  const blob = await zip(entries, 0);
  onProgress?.(1);
  console.log('[bento:pdf-toimg] Done', {
    output: `${base}-${ext}.zip`,
    pages: entries.length,
    fmt,
    dpi,
    size: blob.size
  });
  return {
    blob,
    name: `${base}-${ext}.zip`,
    meta: `${entries.length} × ${ext.toUpperCase()} @ ${dpi} dpi`,
    cat: null
  };
};

export default process;
