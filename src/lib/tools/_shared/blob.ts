// Wrap raw bytes into a Blob. Centralizes the Uint8Array→BlobPart cast that
// TS 5.7+ flags (Uint8Array is now generic over ArrayBufferLike).
export function bytesToBlob(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes as BlobPart], { type });
}
