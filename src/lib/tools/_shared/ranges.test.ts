import { describe, it, expect } from 'vitest';
import { parseRanges } from './ranges';

describe('parseRanges', () => {
  it('parses a single page', () => {
    expect(parseRanges('3', 10)).toEqual([[3, 3]]);
  });

  it('parses a simple range', () => {
    expect(parseRanges('2-5', 10)).toEqual([[2, 5]]);
  });

  it('normalises reversed ranges', () => {
    expect(parseRanges('5-2', 10)).toEqual([[2, 5]]);
  });

  it('parses multiple comma-separated entries', () => {
    expect(parseRanges('1, 3-5, 7', 10)).toEqual([
      [1, 1],
      [3, 5],
      [7, 7]
    ]);
  });

  it('clamps pages below 1 to 1', () => {
    expect(parseRanges('0-3', 10)).toEqual([[1, 3]]);
  });

  it('clamps pages above pageCount to pageCount', () => {
    expect(parseRanges('8-15', 10)).toEqual([[8, 10]]);
  });

  it('throws on bad page range syntax', () => {
    expect(() => parseRanges('abc', 10)).toThrow('Bad page range');
  });

  it('throws when input is empty / all whitespace', () => {
    expect(() => parseRanges('', 10)).toThrow('No valid page ranges');
    expect(() => parseRanges('  ,  ', 10)).toThrow('No valid page ranges');
  });
});
