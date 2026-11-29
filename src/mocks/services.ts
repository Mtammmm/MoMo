// Mock MoMo services behind typed interfaces (spec section 7). No real money, no real APIs.
import type {
  BookingOption, BookingOptionRecord, Category, Fund, FundTx, PaySource, UserId, VND,
} from '@/domain/types';
import { formatVND } from '@/domain/format';
import { latency, nowISO, uid } from '@/lib/util';
import { t } from '@/i18n/vi';
import { useKeo } from '@/store/keo';
import { toast } from '@/components/Toast';
import { ServiceError } from './errors';
import * as core from './fundCore';
import { catalog } from './catalog';

/** Options returned by search(), so hold() can find generated ones (e.g. flights) by id. */
const seen = new Map<string, BookingOptionRecord>();

/** spec 7.2: confirm fails with SOLD_OUT 5% of the time; set NEXT_PUBLIC_MOCK_FAIL_RATE=0 for the live demo. */
const FAIL_RATE = Number(process.env.NEXT_PUBLIC_MOCK_FAIL_RATE ?? '0.05');

// ---------- 7.2 Booking ----------

export interface BookingQuery {
  category: Category; city: string; date: string; partySize: number; maxPricePerPerson?: VND;
  /** Prototype extension: keep tour options to the place the group voted for. */
  placeId?: string;
  /** Prototype extension: hotel stays are priced for this many nights. */
  nights?: number;
}
export interface BookingService {
  search(q: BookingQuery): Promise<BookingOption[]>;
  hold(optionId: string, partySize: number): Promise<{ holdId: string; expiresAt: string; total: VND }>;
  confirm(holdId: string, payer: { userId: UserId; source: PaySource }): Promise<{ bookingId: string; code: string }>;
}

function applyFund(fn: (s: core.FundState) => core.FundState) {
  const s = useKeo.getState();
  const next = fn({ funds: s.funds, fundTxs: s.fundTxs }); // throws before anything changes
  useKeo.setState({ funds: next.funds, fundTxs: next.fundTxs });
}

export const bookingService: BookingService = {
  async search(q) {
    await latency();
    const found = catalog(q.category, q.city, q.nights).filter(
      (o) =>
        o.seatsLeft >= q.partySize &&
        (q.maxPricePerPerson === undefined || o.pricePerPerson <= q.maxPricePerPerson) &&
        (!q.placeId || !o.placeId || o.placeId === q.placeId),
    )
      .sort((a, b) => a.pricePerPerson - b.pricePerPerson);
    for (const o of found) seen.set(o.id, o);
    return found.map(({ city: _c, placeId: _p, ...o }) => o);
  },

  async hold(optionId, partySize) {
    await latency();
    const o = seen.get(optionId);
    if (!o) throw new ServiceError('NOT_FOUND');
    if (o.seatsLeft < partySize) throw new ServiceError('SOLD_OUT');
    const hold = {
      holdId: uid('hold'), optionId, partySize, total: o.pricePerPerson * partySize,
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    };
    useKeo.setState((s) => ({ holds: { ...s.holds, [hold.holdId]: hold } }));
    return { holdId: hold.holdId, expiresAt: hold.expiresAt, total: hold.total };
  },

  async confirm(holdId, payer) {
    await latency();
    const h = useKeo.getState().holds[holdId];
    if (!h || Date.parse(h.expiresAt) < Date.now()) throw new ServiceError('HOLD_EXPIRED');
    if (Math.random() < FAIL_RATE) throw new ServiceError('SOLD_OUT');
    const o = seen.get(h.optionId);
    if (!o) throw new ServiceError('NOT_FOUND');
    const source = payer.source;
    if (source !== 'wallet') {
      applyFund((s) => core.payFromFund(s, source.fundId, payer.userId, h.total, `Đặt ${o.title}`, uid('tx'), nowISO()));
    }
    useKeo.setState((s) => {
      const { [holdId]: _gone, ...holds } = s.holds;
      return { holds };
    });
    return { bookingId: uid('bk'), code: `MM${Math.random().toString(36).slice(2, 8).toUpperCase()}` };
  },
};

export function findOption(id: string): BookingOption | undefined {
  return seen.get(id);
}

// ---------- 7.3 Quỹ Nhóm ----------

export interface GroupFundService {
  create(p: { ownerId: UserId; name: string; target?: VND; memberIds: UserId[]; outingId?: string }): Promise<Fund>;
  contribute(fundId: string, userId: UserId, amount: VND): Promise<FundTx>;
  pay(fundId: string, ownerId: UserId, amount: VND, memo: string): Promise<FundTx>;
  requestWithdraw(fundId: string, userId: UserId, amount: VND): Promise<FundTx>;
  remind(fundId: string, userIds: UserId[]): Promise<void>;
  ledger(fundId: string): Promise<FundTx[]>;
  /** Prototype extension: owner refunds leftover money to a member. */
  refund(fundId: string, ownerId: UserId, toUserId: UserId, amount: VND, memo: string): Promise<FundTx>;
}

const txById = (id: string) => useKeo.getState().fundTxs.find((x) => x.id === id) as FundTx;

export const groupFundService: GroupFundService = {
  async create(p) {
    await latency();
    const id = uid('fund');
    applyFund((s) => core.createFund(s, { ...p, id }));
    return useKeo.getState().funds[id];
  },
  async contribute(fundId, userId, amount) {
    await latency();
    const id = uid('tx');
    applyFund((s) => core.contribute(s, fundId, userId, amount, id, nowISO()));
    return txById(id);
  },
  async pay(fundId, ownerId, amount, memo) {
    await latency();
    const id = uid('tx');
    applyFund((s) => core.payFromFund(s, fundId, ownerId, amount, memo, id, nowISO()));
    return txById(id);
  },
  async refund(fundId, ownerId, toUserId, amount, memo) {
    await latency();
    const id = uid('tx');
    applyFund((s) => core.refundFromFund(s, fundId, ownerId, toUserId, amount, memo, id, nowISO()));
    return txById(id);
  },
  async requestWithdraw(fundId, userId, amount) {
    await latency();
    const id = uid('tx');
    applyFund((s) => core.requestWithdraw(s, fundId, userId, amount, id, nowISO()));
    return txById(id);
  },
  async remind(fundId, userIds) {
    await latency();
    const s = useKeo.getState();
    const f = s.funds[fundId];
    if (!f) throw new ServiceError('NOT_FOUND');
    const paid = core.contributionsOf(s.fundTxs, fundId);
    const share = f.target ? Math.ceil(f.target / f.memberIds.length / 1000) * 1000 : 0;
    for (const u of userIds) {
      const owed = Math.max(share - (paid[u] ?? 0), 1000);
      notificationService.push(u, {
        title: 'Nhắc đóng quỹ',
        body: t('remind.fund', { amount: formatVND(owed), title: f.name }),
        deepLink: f.outingId ? `/keo/${f.outingId}/fund` : '/quy',
      });
    }
  },
  async ledger(fundId) {
    await latency();
    return useKeo.getState().fundTxs.filter((x) => x.fundId === fundId).sort((a, b) => b.at.localeCompare(a.at));
  },
};

// ---------- 7.4 Transfers ----------

export interface TransferService {
  requestPayment(p: { from: UserId; to: UserId; amount: VND; memo: string; outingId: string }): Promise<{ requestId: string }>;
  pay(requestId: string, payerId: UserId): Promise<{ txId: string }>;
}

export const transferService: TransferService = {
  async requestPayment(p) {
    await latency();
    const requestId = uid('req');
    useKeo.setState((s) => ({
      requests: [...s.requests, { requestId, outingId: p.outingId, from: p.from, to: p.to, amount: p.amount, memo: p.memo, status: 'pending', kind: 'debt' }],
    }));
    return { requestId };
  },
  async pay(requestId, payerId) {
    await latency();
    const r = useKeo.getState().requests.find((x) => x.requestId === requestId);
    if (!r) throw new ServiceError('NOT_FOUND');
    if (r.from !== payerId) throw new ServiceError('NOT_PAYER');
    if (r.status === 'paid' && r.txId) return { txId: r.txId };
    const txId = uid('tx');
    useKeo.setState((s) => ({ requests: s.requests.map((x) => (x.requestId === requestId ? { ...x, status: 'paid', txId } : x)) }));
    return { txId };
  },
};

// ---------- 7.5 Notifications ----------

export const notificationService = {
  push(userId: UserId, n: { title: string; body: string; deepLink: string }) {
    const s = useKeo.getState();
    useKeo.setState({
      notifications: [{ id: uid('n'), userId, ...n, at: nowISO(), read: false }, ...s.notifications].slice(0, 100),
    });
    if (userId === s.currentUserId) toast(`${n.title}: ${n.body}`);
  },
};
