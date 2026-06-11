/** Bytes → human string, matching the prototype's formatSize exactly. */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

/** Signed percentage delta, e.g. pct(58) => "−58%", pct(-10) => "+10%". */
export function pct(n: number): string {
  return (n > 0 ? '−' : '+') + Math.abs(n) + '%';
}
