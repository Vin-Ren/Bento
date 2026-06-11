export function parseRanges(input: string, pageCount: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const part of input.split(',')) {
    const s = part.trim();
    if (!s) continue;
    const m = /^(\d+)\s*-\s*(\d+)$/.exec(s);
    if (m) {
      let a = parseInt(m[1], 10);
      let b = parseInt(m[2], 10);
      if (a > b) [a, b] = [b, a];
      out.push([clamp(a, pageCount), clamp(b, pageCount)]);
    } else if (/^\d+$/.test(s)) {
      const n = clamp(parseInt(s, 10), pageCount);
      out.push([n, n]);
    } else {
      throw new Error(`Bad page range: "${s}"`);
    }
  }
  if (out.length === 0) throw new Error('No valid page ranges.');
  return out;
}

function clamp(n: number, max: number): number {
  return Math.max(1, Math.min(max, n));
}
