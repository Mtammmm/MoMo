import { describe, expect, it } from 'vitest';
import { parseAmount, parseExpenseMessage } from './parse';

describe('parseAmount', () => {
  it.each([
    ['1tr2', 1_200_000], ['1tr', 1_000_000], ['1,5tr', 1_500_000], ['350k', 350_000],
    ['1.200.000', 1_200_000], ['120', 120_000], ['200 nghìn', 200_000], ['2 triệu', 2_000_000],
  ])('%s → %i', (s, n) => expect(parseAmount(s)).toBe(n));
  it('rejects junk', () => expect(parseAmount('abc')).toBeNull());
});

describe('parseExpenseMessage', () => {
  const people = [{ id: 'ha', name: 'Hà' }, { id: 'khoa', name: 'Khoa' }];
  it('reads "ăn tối 1tr2, Hà trả"', () => {
    expect(parseExpenseMessage('ăn tối 1tr2, Hà trả', people, 'vy')).toEqual({ label: 'Ăn tối', amount: 1_200_000, paidBy: 'ha' });
  });
  it('maps "mình trả" to the current user', () => {
    expect(parseExpenseMessage('grab 120k, mình trả', people, 'vy')?.paidBy).toBe('vy');
  });
  it('ignores ordinary chat', () => {
    expect(parseExpenseMessage('Rẻ hơn', people, 'vy')).toBeNull();
  });
});

import { parseDateRange } from './parse';

describe('parseDateRange', () => {
  const today = '2026-11-28'; // a Saturday
  it.each([
    ['từ 20 đến 24/12', { from: '2026-12-20', to: '2026-12-24' }],
    ['20-24/12', { from: '2026-12-20', to: '2026-12-24' }],
    ['28/12 - 2/1', { from: '2026-12-28', to: '2027-01-02' }],
    ['ngày 27/12 nha', { from: '2026-12-27', to: '2026-12-27' }],
    ['5/1', { from: '2027-01-05', to: '2027-01-05' }],
    ['cuối tuần này', { from: '2026-11-28', to: '2026-11-29' }],
    ['cuối tuần sau', { from: '2026-12-05', to: '2026-12-06' }],
  ])('%s', (text, want) => expect(parseDateRange(text, today)).toEqual(want));
  it('returns null without a date', () => expect(parseDateRange('đi Ba Lan 2 người', today)).toBeNull());
  it('does not read money as a date', () => expect(parseDateRange('tầm 300k một người', today)).toBeNull());
});

import { detectDestination } from './parse';

describe('detectDestination', () => {
  it.each([
    ['Ba Lan 2 người 60tr', 'Ba Lan'],
    ['Đi Ba Lan', 'Ba Lan'],
    ['rủ bạn đi ba lan', 'Ba Lan'],
    ['cuối tuần đi Đà Lạt nha', 'Đà Lạt'],
    ['tới Kraków tháng 12', 'Kraków'],
    ['đi Mỹ 5 người', 'Mỹ'],
    ['Đi Sài Gòn chơi', undefined],
    ['đi xem phim rồi ăn lẩu', undefined],
    ['anh em mình đi ăn', undefined],
  ])('%s → %s', (text, want) => expect(detectDestination(text)).toBe(want));
});
