import { describe, it, expect } from 'vitest';
import { formatSize, pct } from '../src/lib/utils/formatSize';
import { catFromName, parseSize } from '../src/lib/bench/media';
import { parseRanges } from '../src/lib/tools/_shared/ranges';

describe('formatSize', () => {
  it('formats bytes / KB / MB', () => {
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(2048)).toBe('2 KB');
    expect(formatSize(1024 * 1024 * 3)).toBe('3.0 MB');
  });
});

describe('pct', () => {
  it('signs reductions and growth', () => {
    expect(pct(58)).toBe('−58%');
    expect(pct(-10)).toBe('+10%');
    expect(pct(0)).toBe('+0%');
  });
});

describe('catFromName', () => {
  it('maps extensions to media categories', () => {
    expect(catFromName('a.pdf')).toBe('pdf');
    expect(catFromName('b.PNG')).toBe('img');
    expect(catFromName('c.webp')).toBe('img');
    expect(catFromName('d.mp4')).toBe('vid');
    expect(catFromName('e.zip')).toBeNull();
  });
});

describe('parseSize', () => {
  it('parses trailing size tokens', () => {
    expect(parseSize('−58% · 320 KB')).toBe(320 * 1024);
    expect(parseSize('1.2 MB')).toBe(Math.round(1.2 * 1048576));
    expect(parseSize('no size', 42)).toBe(42);
  });
});

describe('parseRanges', () => {
  it('parses singles and ranges, clamps to page count', () => {
    expect(parseRanges('1-3, 8, 12-14', 20)).toEqual([
      [1, 3],
      [8, 8],
      [12, 14]
    ]);
    expect(parseRanges('25', 20)).toEqual([[20, 20]]);
    expect(parseRanges('5-2', 20)).toEqual([[2, 5]]);
  });
  it('rejects garbage', () => {
    expect(() => parseRanges('abc', 10)).toThrow();
    expect(() => parseRanges('', 10)).toThrow();
  });
});
