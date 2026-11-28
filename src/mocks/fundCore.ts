// Pure Quỹ Nhóm rules (spec 7.3). Services wrap these with latency and the store.
import type { Fund, FundTx, UserId, VND } from '@/domain/types';
import { ServiceError } from './errors';

/** Limits copied from MoMo's Quỹ Nhóm page (spec section 1). */
export const FUND_LIMITS = {
  maxOwnedOpen: 2,
  maxMembers: 200,
  maxBalance: 25_000_000,
  minContribution: 1_000,
} as const;

export interface FundState { funds: Record<string, Fund>; fundTxs: FundTx[]; }

function getFund(s: FundState, fundId: string): Fund {
  const f = s.funds[fundId];
  if (!f) throw new ServiceError('NOT_FOUND');
  return f;
}

function withFund(s: FundState, f: Fund, tx: FundTx): FundState {
  return { funds: { ...s.funds, [f.id]: f }, fundTxs: [...s.fundTxs, tx] };
}

export function createFund(
  s: FundState,
  p: { id: string; ownerId: UserId; name: string; target?: VND; memberIds: UserId[]; outingId?: string },
): FundState {
  const owned = Object.values(s.funds).filter((f) => f.ownerId === p.ownerId && f.open).length;
  if (owned >= FUND_LIMITS.maxOwnedOpen) throw new ServiceError('FUND_LIMIT');
  const memberIds = Array.from(new Set([p.ownerId, ...p.memberIds]));
  if (memberIds.length > FUND_LIMITS.maxMembers) throw new ServiceError('MEMBER_LIMIT');
  const fund: Fund = { id: p.id, name: p.name, ownerId: p.ownerId, memberIds, target: p.target, balance: 0, open: true, outingId: p.outingId };
  return { ...s, funds: { ...s.funds, [fund.id]: fund } };
}

export function contribute(s: FundState, fundId: string, userId: UserId, amount: VND, txId: string, at: string): FundState {
  const f = getFund(s, fundId);
  if (!Number.isInteger(amount) || amount < FUND_LIMITS.minContribution) throw new ServiceError('MIN_AMOUNT');
  if (f.balance + amount > FUND_LIMITS.maxBalance) throw new ServiceError('BALANCE_CAP');
  return withFund(s, { ...f, balance: f.balance + amount }, { id: txId, fundId, kind: 'contribute', userId, amount, memo: 'Nạp quỹ', at });
}

/** "Thanh toán bằng nguồn tiền Quỹ Nhóm": owner only. */
export function payFromFund(s: FundState, fundId: string, ownerId: UserId, amount: VND, memo: string, txId: string, at: string): FundState {
  const f = getFund(s, fundId);
  if (f.ownerId !== ownerId) throw new ServiceError('NOT_OWNER');
  if (amount > f.balance) throw new ServiceError('INSUFFICIENT');
  return withFund(s, { ...f, balance: f.balance - amount }, { id: txId, fundId, kind: 'pay', userId: ownerId, amount, memo, at });
}

/** Owner hands leftover money back to a member (an approved "Rút quỹ"). */
export function refundFromFund(s: FundState, fundId: string, ownerId: UserId, toUserId: UserId, amount: VND, memo: string, txId: string, at: string): FundState {
  const f = getFund(s, fundId);
  if (f.ownerId !== ownerId) throw new ServiceError('NOT_OWNER');
  if (amount > f.balance) throw new ServiceError('INSUFFICIENT');
  return withFund(s, { ...f, balance: f.balance - amount }, { id: txId, fundId, kind: 'refund', userId: toUserId, amount, memo, at, status: 'approved' });
}

/** "Rút quỹ" by a member: recorded as pending until the owner approves. */
export function requestWithdraw(s: FundState, fundId: string, userId: UserId, amount: VND, txId: string, at: string): FundState {
  const f = getFund(s, fundId);
  if (amount > f.balance) throw new ServiceError('INSUFFICIENT');
  return withFund(s, f, { id: txId, fundId, kind: 'withdraw_request', userId, amount, memo: 'Yêu cầu rút quỹ', at, status: 'pending' });
}

export function contributionsOf(fundTxs: FundTx[], fundId: string | undefined): Record<UserId, VND> {
  const out: Record<UserId, VND> = {};
  if (!fundId) return out;
  for (const tx of fundTxs) if (tx.fundId === fundId && tx.kind === 'contribute') out[tx.userId] = (out[tx.userId] ?? 0) + tx.amount;
  return out;
}
