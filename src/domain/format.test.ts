import { describe, expect, it } from 'vitest';
import { formatVND } from './format';

describe('formatVND', () => {
  it('uses dot separators and đ suffix', () => {
    expect(formatVND(1250000)).toBe('1.250.000đ');
    expect(formatVND(1000)).toBe('1.000đ');
    expect(formatVND(0)).toBe('0đ');
    expect(formatVND(-25000)).toBe('-25.000đ');
  });
});
