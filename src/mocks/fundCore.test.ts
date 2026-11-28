import { describe, expect, it } from 'vitest';
import { ServiceError, errorMessage } from './errors';
import { contribute, createFund, FUND_LIMITS, payFromFund, type FundState } from './fundCore';

const empty: FundState = { funds: {}, fundTxs: [] };
const at = '2026-11-28T00:00:00.000Z';

function code(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof ServiceError ? e.code : 'OTHER';
  }
  return undefined;
}

describe('Quỹ Nhóm limits (spec 7.3)', () => {
  const one = createFund(empty, { id: 'f1', ownerId: 'vy', name: 'A', memberIds: ['khoa'] });
  const two = createFund(one, { id: 'f2', ownerId: 'vy', name: 'B', memberIds: ['khoa'] });

  it('an owner can have at most 2 open funds', () => {
    expect(code(() => createFund(two, { id: 'f3', ownerId: 'vy', name: 'C', memberIds: [] }))).toBe('FUND_LIMIT');
    const closed: FundState = { ...two, funds: { ...two.funds, f1: { ...two.funds.f1, open: false } } };
    expect(code(() => createFund(closed, { id: 'f3', ownerId: 'vy', name: 'C', memberIds: [] }))).toBeUndefined();
  });

  it('a fund has at most 200 members', () => {
    const many = Array.from({ length: FUND_LIMITS.maxMembers }, (_, i) => `u${i}`);
    expect(code(() => createFund(empty, { id: 'f', ownerId: 'vy', name: 'X', memberIds: many }))).toBe('MEMBER_LIMIT');
  });

  it('contribution must be at least 1.000đ', () => {
    expect(code(() => contribute(one, 'f1', 'khoa', 999, 't', at))).toBe('MIN_AMOUNT');
    expect(code(() => contribute(one, 'f1', 'khoa', 1_000, 't', at))).toBeUndefined();
  });

  it('balance is capped at 25.000.000đ', () => {
    const full = contribute(one, 'f1', 'khoa', 25_000_000, 't1', at);
    expect(full.funds.f1.balance).toBe(25_000_000);
    expect(code(() => contribute(full, 'f1', 'vy', 1_000, 't2', at))).toBe('BALANCE_CAP');
  });

  it('only the owner pays from the fund, and only within its balance', () => {
    const s = contribute(one, 'f1', 'khoa', 500_000, 't1', at);
    expect(code(() => payFromFund(s, 'f1', 'khoa', 100_000, 'x', 't2', at))).toBe('NOT_OWNER');
    expect(code(() => payFromFund(s, 'f1', 'vy', 600_000, 'x', 't2', at))).toBe('INSUFFICIENT');
    expect(payFromFund(s, 'f1', 'vy', 200_000, 'x', 't2', at).funds.f1.balance).toBe(300_000);
  });

  it('errors come with Vietnamese messages', () => {
    expect(errorMessage(new ServiceError('BALANCE_CAP'))).toBe('Quỹ chỉ chứa tối đa 25.000.000đ');
  });
});
