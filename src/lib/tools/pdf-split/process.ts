import { PDFDocument } from 'pdf-lib';
import type { ProcessFn } from '../types';
import { zip, type ZipEntry } from '../_shared/zip';
import { parseRanges } from '../_shared/ranges';

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  const bytes = await file.arrayBuffer();
  let src: PDFDocument;
  try {
    src = await PDFDocument.load(bytes);
  } catch {
    throw new Error('Could not read this PDF — is it valid and unencrypted?');
  }
  const total = src.getPageCount();
  const base = file.name.replace(/\.pdf$/i, '');

  const groups: Array<{ name: string; indices: number[] }> = [];
  if (values.mode === 'each') {
    for (let i = 0; i < total; i++) {
      groups.push({ name: `${base}-p${i + 1}.pdf`, indices: [i] });
    }
  } else {
    const ranges = parseRanges(String(values.range ?? ''), total);
    for (const [a, b] of ranges) {
      const indices: number[] = [];
      for (let p = a; p <= b; p++) indices.push(p - 1);
      groups.push({ name: `${base}-${a === b ? a : `${a}-${b}`}.pdf`, indices });
    }
  }

  const entries: ZipEntry[] = [];
  for (let i = 0; i < groups.length; i++) {
    onProgress?.(i / groups.length, `Extracting ${i + 1} of ${groups.length}…`);
    const doc = await PDFDocument.create();
    const pages = await doc.copyPages(src, groups[i].indices);
    pages.forEach((p) => doc.addPage(p));
    entries.push({ name: groups[i].name, data: await doc.save() });
  }

  onProgress?.(0.97, 'Zipping…');
  const blob = await zip(entries, 0);
  onProgress?.(1);
  return {
    blob,
    name: `${base}-split.zip`,
    meta: `${entries.length} file${entries.length === 1 ? '' : 's'} · zipped`,
    cat: null
  };
};

export default process;
