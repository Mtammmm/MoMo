import { describe, expect, it } from 'vitest';
import type { Expense } from './types';
import { allocate, computeSplit, FUND_ID, simplifyDebts } from './split';

// Small deterministic PRNG so failures are reproducible.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe('allocate', () => {
  it('splits remainders so parts sum exactly', () => {
    expect(allocate(100, ['a', 'b', 'c'])).toEqual({ a: 34, b: 33, c: 33 });
    expect(sum(allocate(1_200_000, ['a', 'b', 'c', 'd', 'e', 'f', 'g']))).toBe(1_200_000);
  });
  it('respects weights', () => {
    expect(allocate(300, ['a', 'b'], { a: 2, b: 1 })).toEqual({ a: 200, b: 100 });
  });
});

describe('computeSplit', () => {
  it('"ăn tối 1tr2, Hà trả" among 6 → 5 people pay Hà 200k', () => {
    const members = ['vy', 'khoa', 'ha', 'minh', 'lan', 'tu'];
    const r = computeSplit({ members, expenses: [{ id: '1', label: 'Ăn tối', amount: 1_200_000, paidBy: 'ha', sharedBy: 'all' }] });
    expect(r.transfers).toHaveLength(5);
    for (const tr of r.transfers) expect(tr).toMatchObject({ to: 'ha', amount: 200_000 });
  });

  it('refunds leftover fund money first, pro rata to contributions', () => {
    const r = computeSplit({
      members: ['a', 'b'],
      expenses: [{ id: '1', label: 'x', amount: 100_000, paidBy: FUND_ID, sharedBy: 'all' }],
      contributions: { a: 150_000, b: 50_000 },
    });
    expect(r.leftover).toBe(100_000);
    expect(r.refunds).toEqual({ a: 75_000, b: 25_000 });
    // a put in 150k, got 75k back, owes 50k share → +25k; b: 50 − 25 − 50 = −25k
    expect(r.transfers).toEqual([{ from: 'b', to: 'a', amount: 25_000 }]);
  });

  it('property: shares sum to total and transfers settle everyone exactly', () => {
    const rand = rng(42);
    for (let run = 0; run < 500; run++) {
      const n = 2 + Math.floor(rand() * 7);
      const members = Array.from({ length: n }, (_, i) => `u${i}`);
      const expenses: Expense[] = [];
      let fundSpent = 0;
      const count = 1 + Math.floor(rand() * 6);
      for (let i = 0; i < count; i++) {
        const amount = 1_000 + Math.floor(rand() * 5_000_000);
        const fromFund = rand() < 0.25;
        if (fromFund) fundSpent += amount;
        const subset = members.filter(() => rand() < 0.7);
        expenses.push({
          id: `e${i}`, label: 'x', amount,
          paidBy: fromFund ? FUND_ID : members[Math.floor(rand() * n)],
          sharedBy: rand() < 0.5 || !subset.length ? 'all' : subset,
          weights: rand() < 0.2 ? Object.fromEntries(members.map((m) => [m, 1 + Math.floor(rand() * 3)])) : undefined,
        });
      }
      const contributors = members.filter(() => rand() < 0.6);
      const contributions = fundSpent > 0 || rand() < 0.3
        ? allocate(fundSpent + Math.floor(rand() * 500_000), contributors.length ? contributors : [members[0]])
        : {};

      const r = computeSplit({ members, expenses, contributions });
      const total = expenses.reduce((a, e) => a + e.amount, 0);

      expect(sum(r.shares)).toBe(total);
      expect(sum(r.net)).toBe(0);
      expect(sum(r.refunds)).toBe(r.leftover);
      expect(r.transfers.length).toBeLessThanOrEqual(Math.max(0, Object.keys(r.net).length - 1));

      const after = { ...r.net };
      for (const tr of r.transfers) {
        expect(Number.isInteger(tr.amount)).toBe(true);
        expect(tr.amount).toBeGreaterThan(0);
        after[tr.from] += tr.amount;
        after[tr.to] -= tr.amount;
      }
      for (const v of Object.values(after)) expect(v).toBe(0);
    }
  });
});

describe('simplifyDebts', () => {
  it('returns nothing when everyone is even', () => {
    expect(simplifyDebts({ a: 0, b: 0 })).toEqual([]);
  });
});
