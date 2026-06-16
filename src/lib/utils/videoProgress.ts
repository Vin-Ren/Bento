/**
 * Parse an ffmpeg timecode string (HH:MM:SS.ss) to fractional seconds.
 * Returns null if the string doesn't match.
 */
export function parseTc(tc: string): number | null {
  const m = tc.match(/^(\d+):(\d{2}):(\d{2})[.,](\d+)$/);
  if (!m) return null;
  return +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / Math.pow(10, m[4].length);
}

/**
 * Format a human-readable progress note for video encoding.
 * Shows "frame N / total" when total is known, otherwise "frame N".
 */
export function frameNote(current: number, total: number | null): string {
  return total != null
    ? `Compressing… frame ${current} / ${total}`
    : `Compressing… frame ${current}`;
}

/**
 * Extract the stage prefix from a progress note for log deduplication.
 * "Compressing… frame 5 / 100" → "Compressing"
 * "Downloading engine…" → "Downloading engine"
 */
export function stagePrefix(note: string): string {
  return note.split(/[…\-–]/)[0].trim();
}
