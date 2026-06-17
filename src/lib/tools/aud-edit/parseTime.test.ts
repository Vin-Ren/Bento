import { describe, it, expect } from 'vitest';
import { parseTime } from './process';

describe('parseTime', () => {
  it('returns null for blank / nullish input', () => {
    expect(parseTime('')).toBeNull();
    expect(parseTime(null)).toBeNull();
    expect(parseTime(undefined)).toBeNull();
    expect(parseTime('   ')).toBeNull();
  });

  it('parses plain seconds', () => {
    expect(parseTime('0')).toBe(0);
    expect(parseTime('30')).toBe(30);
    expect(parseTime('90.5')).toBe(90.5);
  });

  it('parses mm:ss', () => {
    expect(parseTime('1:00')).toBe(60);
    expect(parseTime('1:30')).toBe(90);
    expect(parseTime('0:45')).toBe(45);
  });

  it('parses h:mm:ss', () => {
    expect(parseTime('1:00:00')).toBe(3600);
    expect(parseTime('1:01:30')).toBe(3690);
    expect(parseTime('0:00:05')).toBe(5);
  });

  it('parses fractional seconds in mm:ss.f', () => {
    expect(parseTime('1:00.5')).toBe(60.5);
  });

  it('returns null for non-numeric input', () => {
    expect(parseTime('abc')).toBeNull();
    expect(parseTime('1:xx')).toBeNull();
  });

  it('returns null for negative results', () => {
    expect(parseTime('-5')).toBeNull();
  });
});
