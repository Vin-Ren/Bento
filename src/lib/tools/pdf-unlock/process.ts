import { PDFDocument } from 'pdf-lib';
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { bytesToBlob } from '../_shared/blob';

export const process: ProcessFn = async ({ file }, { onProgress }) => {
  console.log('[bento:pdf-unlock] Starting', { file: file.name, size: file.size });
  const bytes = await file.arrayBuffer();
  console.log('[bento:pdf-unlock] Loading and stripping encryption');
  onProgress?.(0.4, 'Reading…');

  let doc: PDFDocument;
  try {
    // ignoreEncryption loads owner-restricted PDFs; re-saving drops the encryption.
    doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  } catch {
    throw new Error('Could not open this PDF - it may be protected by an open password.');
  }

  onProgress?.(0.8, 'Saving…');
  const out = await doc.save();
  onProgress?.(1);
  const blob = bytesToBlob(out, 'application/pdf');
  const baseName = file.name.replace(/\.pdf$/i, '');
  console.log('[bento:pdf-unlock] Done', { output: `${baseName}-unlocked.pdf`, size: blob.size });
  return {
    blob,
    name: `${baseName}-unlocked.pdf`,
    meta: `restrictions removed · ${formatSize(blob.size)}`,
    cat: 'pdf'
  };
};

export default process;
