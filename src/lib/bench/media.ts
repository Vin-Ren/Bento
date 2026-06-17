// Media inference + size parsing (ported from the prototype's bench.jsx).
import type { Cat } from '$lib/tools/types';

/** Infer a chainable media category from a MIME type (e.g. from clipboard). */
export function catFromMime(mime: string): Cat | null {
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('image/')) return 'img';
  if (mime.startsWith('video/')) return 'vid';
  if (mime.startsWith('audio/')) return 'aud';
  return null;
}

/** Infer a chainable media category from a filename. null = not re-feedable. */
export function catFromName(name: string): Cat | null {
  const ext = (String(name).split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif'].includes(ext)) return 'img';
  if (['mp4', 'mov', 'mkv', 'webm', 'm4v'].includes(ext)) return 'vid';
  if (['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'flac', 'opus'].includes(ext)) return 'aud';
  return null; // zips, archives - not a single re-feedable file
}

/** Pull a trailing size token ("1.2 MB", "184 KB") out of a meta string → bytes. */
export function parseSize(meta: string | undefined, fallback = 0): number {
  const m = /([\d.]+)\s*(B|KB|MB|GB)\b/i.exec(meta || '');
  if (!m) return fallback || 0;
  const n = parseFloat(m[1]);
  const u = m[2].toUpperCase();
  const mult = u === 'GB' ? 1073741824 : u === 'MB' ? 1048576 : u === 'KB' ? 1024 : 1;
  return Math.round(n * mult);
}
