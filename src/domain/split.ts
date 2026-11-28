// Deterministic money math (spec 8.3 rule 3): never done by the LLM.
import type { Expense, UserId, VND } from './types';

/** Pseudo-user id for money paid from the group fund (Quỹ Nhóm). */
export const FUND_ID = 'fund';

/**
 * Split an integer amount across ids by weight (equal by default).
 * Uses largest-remainder rounding, so the parts always sum exactly to `total`.
 */
export function allocate(total: VND, ids: UserId[], weights?: Record<UserId, number>): Record<UserId, VND> {
  const out: Record<UserId, VND> = {};
  if (!ids.length) return out;
  const w = ids.map((id) => Math.max(0, weights?.[id] ?? 1));
  const sumW = w.reduce((a, b) => a + b, 0);
  if (sumW === 0) return allocate(total, ids);

  let assigned = 0;
  const parts = ids.map((id, i) => {
    const exact = (total * w[i]) / sumW;
    const base = Math.floor(exact);
    assigned += base;
    return { id, i, base, frac: exact - base };
  });
  let rest = total - assigned;
  for (const p of [...parts].sort((a, b) => b.frac - a.frac || a.i - b.i)) {
    if (rest <= 0) break;
    p.base += 1;
    rest -= 1;
  }
  if (rest > 0) parts[0].base += rest; // float safety net; keeps the sum exact
  for (const p of parts) out[p.id] = p.base;
  return out;
}

export function computeShares(expenses: Expense[], members: UserId[]): Record<UserId, VND> {
  const shares: Record<UserId, VND> = Object.fromEntries(members.map((m) => [m, 0]));
  for (const e of expenses) {
    const picked = e.sharedBy === 'all' ? members : e.sharedBy.filter((id) => members.includes(id));
    const part = allocate(e.amount, picked.length ? picked : members, e.weights);
    for (const [id, v] of Object.entries(part)) shares[id] = (shares[id] ?? 0) + v;
  }
  return shares;
}

export interface Debt { from: UserId; to: UserId; amount: VND; }

/** Greedy debt simplification: at most n−1 transfers, all positive integers. */
export function simplifyDebts(net: Record<UserId, VND>): Debt[] {
  const byAmount = (a: { id: string; v: number }, b: { id: string; v: number }) => b.v - a.v || a.id.localeCompare(b.id);
  const creditors = Object.entries(net).filter(([, v]) => v > 0).map(([id, v]) => ({ id, v })).sort(byAmount);
  const debtors = Object.entries(net).filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v })).sort(byAmount);
  const out: Debt[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].v, creditors[j].v);
    if (amount > 0) out.push({ from: debtors[i].id, to: creditors[j].id, amount });
    debtors[i].v -= amount;
    creditors[j].v -= amount;
    if (debtors[i].v === 0) i++;
    if (creditors[j].v === 0) j++;
  }
  return out;
}

export interface SplitInput { members: UserId[]; expenses: Expense[]; contributions?: Record<UserId, VND>; }
export interface SplitResult {
  total: VND;
  shares: Record<UserId, VND>;
  paid: Record<UserId, VND>;
  contributed: Record<UserId, VND>;
  /** Leftover fund money handed back first, pro rata to what each person put in. */
  refunds: Record<UserId, VND>;
  leftover: VND;
  net: Record<UserId, VND>;
  transfers: Debt[];
}

/**
 * net = paid out of pocket + put into the fund − refunded from the fund − fair share.
 * Expenses with paidBy === FUND_ID were paid from the fund.
 */
export function computeSplit({ members, expenses, contributions = {} }: SplitInput): SplitResult {
  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const shares = computeShares(expenses, members);

  const paid: Record<UserId, VND> = Object.fromEntries(members.map((m) => [m, 0]));
  let fundSpent = 0;
  for (const e of expenses) {
    if (e.paidBy === FUND_ID) fundSpent += e.amount;
    else paid[e.paidBy] = (paid[e.paidBy] ?? 0) + e.amount;
  }

  const contributed: Record<UserId, VND> = Object.fromEntries(members.map((m) => [m, 0]));
  for (const [id, v] of Object.entries(contributions)) contributed[id] = (contributed[id] ?? 0) + v;
  const contribTotal = Object.values(contributed).reduce((a, b) => a + b, 0);
  const leftover = Math.max(0, contribTotal - fundSpent);
  const contributors = Object.keys(contributed).filter((id) => contributed[id] > 0);
  const refunds = leftover > 0 ? allocate(leftover, contributors, contributed) : {};

  const ids = Array.from(new Set([...members, ...Object.keys(paid), ...contributors]));
  const net: Record<UserId, VND> = {};
  for (const id of ids) {
    net[id] = (paid[id] ?? 0) + (contributed[id] ?? 0) - (refunds[id] ?? 0) - (shares[id] ?? 0);
  }
  return { total, shares, paid, contributed, refunds, leftover, net, transfers: simplifyDebts(net) };
}
