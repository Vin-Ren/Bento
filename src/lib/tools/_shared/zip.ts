// Multi-file output → a single .zip Blob, via fflate (tiny, no deps).
import { zip as fflateZip, type Zippable } from 'fflate';

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/** Zip a set of files into one Blob. Store-only (level 0) for already-compressed
 *  payloads like PNG/JPG; pass `level` to deflate text-y content. */
export function zip(
  entries: ZipEntry[],
  level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 = 6
): Promise<Blob> {
  const tree: Zippable = {};
  for (const e of entries) tree[e.name] = [e.data, { level }];
  return new Promise((resolve, reject) => {
    fflateZip(tree, (err, data) => {
      if (err) reject(err);
      else resolve(new Blob([data], { type: 'application/zip' }));
    });
  });
}

export async function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}
