// Bench output Blobs live in IndexedDB (§R3): sessionStorage is strings-only,
// so it holds metadata while the real bytes persist here, keyed by item id.
import { get, set, del, clear, keys } from 'idb-keyval';

const PREFIX = 'bench-blob:';

export function putBlob(id: string, blob: Blob): Promise<void> {
  return set(PREFIX + id, blob);
}

export function getBlob(id: string): Promise<Blob | undefined> {
  return get<Blob>(PREFIX + id);
}

export function delBlob(id: string): Promise<void> {
  return del(PREFIX + id);
}

export async function clearBlobs(): Promise<void> {
  await clear();
}

/** Ids (without prefix) that currently have a Blob stored. */
export async function blobIds(): Promise<string[]> {
  const ks = await keys();
  return ks
    .map((k) => String(k))
    .filter((k) => k.startsWith(PREFIX))
    .map((k) => k.slice(PREFIX.length));
}
