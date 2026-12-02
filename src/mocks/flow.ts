// Outing flow + scripted agent (DEMO_SCRIPTED mode, spec 8.6).
// Money only moves in functions the UI calls after a tap on ConfirmSheet (spec 8.3 rule 1):
// confirmBooking, contributeToFund, payExpenseFromFund, sendPaymentRequests (refunds), payRequest.
import type {
  AgentCard, Availability, Category, ChatMsg, ChosenOption, PlanSlot, CardAction, Expense, ItineraryItem, Outing, OutingStatus, PaySource,
  PlaceVote, TimeSlot, UserId, VND, BookingOption,
} from '@/domain/types';
import { formatVND } from '@/domain/format';
import { estPerPerson, expenseCategoryOf } from '@/domain/budget';
import { computeSplit, FUND_ID, type SplitResult } from '@/domain/split';
import { detectDestination, guessExpenseCategory, parseAmount, parseDateRange, parseExpenseMessage } from '@/domain/parse';
import { addMinutes, daysBetween, formatDate, formatRange, nowISO, PART_LABEL, sleep, uid } from '@/lib/util';
import { t } from '@/i18n/vi';
import { nameOf, patchOuting, pushChat, removeChat, updateChat, useKeo, type KeoState } from '@/store/keo';
import { NEW_KEO_PLACES } from './seed';
import { contributionsOf } from './fundCore';
import { errorMessage, ServiceError } from './errors';
import { catalog, isHCM, momoCanBook, transportOptions } from './catalog';
import { INFO_LABEL, missingInfo } from '@/domain/steps';
import { bookingService, findOption, groupFundService, notificationService, transferService } from './services';
import { AgentResponse, type AgentAction, type AgentRequest } from '@/server/agent/schemas';

/** [ASSUMPTION] spec K04: organiser can lock once ≥ 60% of members voted. */
export const LOCK_QUORUM = 0.6;
const REMIND_WINDOW_MS = 12 * 3600_000; // spec 8.2: 1 reminder per person per 12h

const get = () => useKeo.getState();
// Feedback 2026-12-02: the group fills the Quỹ Nhóm first, then bookings are paid from it (one source of money).
const ORDER: OutingStatus[] = ['draft', 'inviting', 'voting', 'planned', 'funding', 'booked', 'ongoing', 'settling', 'done'];
export const atLeast = (o: Outing, st: OutingStatus) => o.status !== 'cancelled' && ORDER.indexOf(o.status) >= ORDER.indexOf(st);
const href = (oid: string, p = '') => `/keo/${oid}${p ? `/${p}` : ''}`;

// ---------------- votes ----------------

export const slotKey = (s: TimeSlot) => `${s.date}|${s.part}`;
export const slotLabel = (s: TimeSlot) => `${PART_LABEL[s.part]} ${formatDate(s.date)}`;

export function votersOf(av: Availability[], votes: PlaceVote[], oid: string): UserId[] {
  const set = new Set<UserId>();
  for (const a of av) if (a.outingId === oid && a.slots.length) set.add(a.userId);
  for (const v of votes) if (v.outingId === oid) set.add(v.userId);
  return [...set];
}

export function tallyOf(av: Availability[], votes: PlaceVote[], oid: string) {
  const slots = new Map<string, number>();
  const places = new Map<string, number>();
  for (const a of av) if (a.outingId === oid) for (const sl of a.slots) slots.set(slotKey(sl), (slots.get(slotKey(sl)) ?? 0) + 1);
  for (const v of votes) if (v.outingId === oid) places.set(v.placeId, (places.get(v.placeId) ?? 0) + 1);
  return { slots, places };
}

export function bestChoice(o: Outing, s: KeoState = get()): { slot: TimeSlot; placeId: string } | null {
  const { slots, places } = tallyOf(s.availability, s.votes, o.id);
  let slot: TimeSlot | undefined;
  let slotN = -1;
  for (const date of daysBetween(o.dateRange.from, o.dateRange.to)) {
    for (const part of ['sang', 'chieu', 'toi'] as const) {
      const n = slots.get(`${date}|${part}`) ?? 0;
      if (n > slotN) { slotN = n; slot = { date, part }; }
    }
  }
  const opts = s.pollPlaces[o.id] ?? [];
  let placeId = opts[0];
  let placeN = -1;
  for (const pid of opts) {
    const n = places.get(pid) ?? 0;
    const cheaper = (s.places[pid]?.estCostPerPerson ?? 0) < (s.places[placeId]?.estCostPerPerson ?? Infinity);
    if (n > placeN || (n === placeN && cheaper)) { placeN = n; placeId = pid; }
  }
  return slot && placeId ? { slot, placeId } : null;
}

// ---------------- chat helpers ----------------

function card(kind: AgentCard['kind'], title: string, body: string, extra: Partial<AgentCard> = {}): AgentCard {
  return { kind, title, body, state: 'default', ...extra };
}

export async function agentSay(oid: string, text: string, c?: AgentCard, sources?: ChatMsg['sources']) {
  const id = uid('m');
  pushChat(oid, { id, role: 'agent', text: '', streaming: true, at: nowISO() });
  await sleep(450);
  const parts = text.split(/(\s+)/);
  let acc = '';
  for (let i = 0; i < parts.length; i += 4) {
    acc += parts.slice(i, i + 4).join('');
    updateChat(oid, id, { text: acc });
    await sleep(28);
  }
  updateChat(oid, id, { text, streaming: false, card: c, ...(sources?.length ? { sources } : {}) });
}

function systemNote(oid: string, text: string) {
  pushChat(oid, { id: uid('m'), role: 'system', text, at: nowISO() });
}

/** Shows "Đang …" while a tool runs (spec K02). */
async function tool<T>(oid: string, label: string, fn: () => Promise<T>): Promise<T> {
  const id = uid('m');
  pushChat(oid, { id, role: 'system', text: label, at: nowISO() });
  try {
    return await fn();
  } finally {
    removeChat(oid, id);
  }
}

function markCards(oid: string, match: (a: CardAction) => boolean) {
  useKeo.setState((s) => ({
    chats: {
      ...s.chats,
      [oid]: (s.chats[oid] ?? []).map((m) =>
        m.card && ((m.card.primary && match(m.card.primary.action)) || (m.card.secondary && match(m.card.secondary.action)))
          ? { ...m, card: { ...m.card, state: 'confirmed' } }
          : m,
      ),
    },
  }));
}

const itineraryCard = (o: Outing): AgentCard =>
  card('itinerary', 'Lịch trình dự kiến', `Dự kiến ${formatVND(estPerPerson(o.itinerary))}/người · Ngân sách ${formatVND(o.budgetPerPerson)}/người`, {
    primary: { label: 'Xem & chọn suất', action: { type: 'nav', href: href(o.id, 'plan') } },
    secondary: { label: 'Rẻ hơn', action: { type: 'say', text: 'Rẻ hơn' } },
  });

const pollCard = (o: Outing): AgentCard =>
  card('poll', 'Bình chọn giờ & chỗ', 'Mọi người chọn buổi rảnh và chỗ muốn đi.', {
    primary: { label: 'Vote ngay', action: { type: 'nav', href: href(o.id, 'vote') } },
  });

const fundCard = (o: Outing): AgentCard => {
  const f = o.fundId ? get().funds[o.fundId] : undefined;
  return card('fund', f ? `Quỹ "${f.name}"` : 'Quỹ nhóm', f ? `Đang có ${formatVND(f.balance)}${f.target ? ` / ${formatVND(f.target)}` : ''}` : 'Góp tiền chung cho chi tiêu trong chuyến', {
    primary: { label: f ? 'Xem quỹ' : 'Tạo quỹ nhóm', action: { type: 'nav', href: href(o.id, 'fund') } },
  });
};

const splitCard = (o: Outing, body: string): AgentCard =>
  card('split', 'Chia tiền', body, { primary: { label: 'Xem chia tiền', action: { type: 'nav', href: href(o.id, 'split') } } });

const recapCard = (o: Outing): AgentCard => {
  const total = o.expenses.reduce((a, e) => a + e.amount, 0);
  return card('recap', 'Tổng kết', `Tổng chi ${formatVND(total)} · ${formatVND(Math.round(total / o.memberIds.length))}/người`, {
    state: 'confirmed',
    primary: { label: 'Xem tổng kết', action: { type: 'nav', href: href(o.id, 'recap') } },
  });
};

export function quickRepliesFor(o: Outing): string[] {
  switch (o.status) {
    case 'draft': return ['Đi Đà Lạt 4 người, 2 triệu/người, 27–29/12', 'Xem phim rồi ăn lẩu, 4 người, 300k, cuối tuần này'];
    case 'inviting': {
      const slot = nextPlanSlot(o);
      if (slot === 'transport') return ['Chọn rẻ nhất', 'Đi máy bay cho nhanh'];
      if (slot === 'hotel') return ['Chọn rẻ nhất', 'Ở khách sạn 4★'];
      return ['Mở bình chọn'];
    }
    case 'voting': return ['Ai chưa vote?', 'Chốt kèo'];
    case 'planned': return ['Rẻ hơn', 'Thêm quán cà phê', 'Đổi ngày'];
    case 'booked':
    case 'funding': return ['Quỹ còn bao nhiêu?', 'Rẻ hơn'];
    case 'ongoing': return ['ăn tối 1tr2, Hà trả', 'cà phê 480k, Khoa trả'];
    case 'settling': return ['Ai chưa trả?'];
    case 'done': return ['Xem tổng kết'];
    default: return [];
  }
}

// ---------------- new kèo + scripted agent ----------------

const MEMBER_POOL: UserId[] = ['vy', 'khoa', 'minh', 'lan', 'ha', 'tu'];

export function startNewKeo(memberIds?: UserId[]): string {
  const s = get();
  const me = s.currentUserId;
  const id = uid('keo');
  const members = Array.from(new Set([me, ...(memberIds ?? ['khoa', 'minh', 'lan'])]));
  const outing: Outing = {
    id, title: 'Kèo mới', organiserId: me, memberIds: members, status: 'draft',
    budgetPerPerson: 300_000, city: 'TP.HCM',
    dateRange: { from: '2026-12-05', to: '2026-12-06' },
    preferences: [], itinerary: [], expenses: [], createdAt: nowISO(),
    confirmed: memberIds ? { members: true } : {},
  };
  useKeo.setState((st) => ({
    outings: { ...st.outings, [id]: outing },
    pollPlaces: { ...st.pollPlaces, [id]: [] },
    chats: { ...st.chats, [id]: [{ id: uid('m'), role: 'agent', text: t('agent.greeting', { name: nameOf(me) }), at: nowISO() }] },
  }));
  return id;
}

export function cloneKeo(oid: string): string {
  const o = get().outings[oid];
  return startNewKeo(o?.memberIds);
}

export async function sendUserMessage(oid: string, text: string) {
  pushChat(oid, { id: uid('m'), role: 'user', text, at: nowISO() });
  await runAgent(oid, text);
}

export async function retryAgent(oid: string, errorMsgId: string, text: string) {
  removeChat(oid, errorMsgId);
  await runAgent(oid, text);
}

/** NEXT_PUBLIC_DEMO_SCRIPTED=1 forces the offline script (spec 8.6). Otherwise Gemini answers, script is the fallback. */
const SCRIPTED_ONLY = process.env.NEXT_PUBLIC_DEMO_SCRIPTED === '1';

async function runAgent(oid: string, text: string) {
  try {
    // Clear planning picks ("rẻ nhất", "máy bay", "4★"…) are handled by the app directly: fast and deterministic.
    const o = get().outings[oid];
    const slot = o && o.status === 'inviting' && !missingInfo(o.confirmed).length ? nextPlanSlot(o) : null;
    const pick = slot ? scriptedPick(o, slot, text.normalize('NFC').toLowerCase()) : undefined;
    if (slot && pick) {
      await chooseOption(oid, slot, pick);
      return;
    }
    if (!SCRIPTED_ONLY) {
      if (await llmAgent(oid, text)) return;
      systemNote(oid, 'Trợ lý AI đang bận, mình trả lời ở chế độ cơ bản');
    }
    await scriptedAgent(oid, text);
  } catch {
    pushChat(oid, { id: uid('m'), role: 'agent', text: t('error.generic'), error: true, retryText: text, at: nowISO() });
  }
}

// ---------------- Gemini agent (server route /api/agent) ----------------

function buildAgentRequest(oid: string, message: string): AgentRequest {
  const s = get();
  const o = s.outings[oid];
  const voters = votersOf(s.availability, s.votes, oid);
  const paid = contributionsOf(s.fundTxs, o.fundId);
  const { slots, places } = tallyOf(s.availability, s.votes, oid);
  const history = (s.chats[oid] ?? [])
    .filter((m) => (m.role === 'user' || m.role === 'agent') && m.text && !m.error && !m.streaming)
    .map((m) => ({ role: m.role as 'user' | 'agent', text: m.text.slice(0, 2000) }));
  if (history.length && history[history.length - 1].role === 'user' && history[history.length - 1].text === message) history.pop();
  const fund = o.fundId ? s.funds[o.fundId] : undefined;
  const lockedPlace = o.lockedPlaceId ? s.places[o.lockedPlaceId] : undefined;
  return {
    message,
    me: s.currentUserId,
    history: history.slice(-12),
    outing: {
      id: o.id, title: o.title, status: o.status, organiserId: o.organiserId, budgetPerPerson: o.budgetPerPerson,
      city: o.city, dateRange: o.dateRange, preferences: o.preferences,
      locked: o.lockedSlot ? `${slotLabel(o.lockedSlot)} tại ${lockedPlace?.name ?? ''}` : undefined,
      confirmed: o.confirmed ?? {},
      choices: { transport: o.choices?.transport?.title, hotel: o.choices?.hotel?.title },
      nextPlanSlot: nextPlanSlot(o) ?? undefined,
      planOptions: (() => {
        const slot = nextPlanSlot(o);
        if (!slot || o.status !== 'inviting') return [];
        const opts = slot === 'transport' ? transportOptions(o.city) : catalog('hotel', o.city, nightsOf(o));
        return opts.map((x) => ({ id: x.id, title: x.title, category: x.category, pricePerPerson: slot === 'transport' ? tripCost(x) : x.pricePerPerson }));
      })(),
      itinerary: o.itinerary.map((i) => ({ day: i.day, start: i.start, title: i.title, category: i.category, estCostPerPerson: i.estCostPerPerson, bookable: i.bookable, booked: Boolean(i.bookingId) })),
      expenses: o.expenses.map((e) => ({ label: e.label, amount: e.amount, paidBy: e.paidBy, sharedBy: e.sharedBy })),
    },
    members: o.memberIds.map((id) => ({ id, name: nameOf(id), hasMoMo: s.users[id]?.hasMoMo ?? false, voted: voters.includes(id), contributed: paid[id] ?? 0 })),
    pollPlaces: (s.pollPlaces[oid] ?? []).map((pid) => s.places[pid]).filter(Boolean)
      .map((p) => ({ id: p.id, name: p.name, category: p.category, estCostPerPerson: p.estCostPerPerson, votes: places.get(p.id) ?? 0 })),
    slotVotes: [...slots.entries()].map(([k, count]) => {
      const [date, part] = k.split('|');
      return { slot: slotLabel({ date, part: part as TimeSlot['part'] }), count };
    }),
    fund: fund ? { name: fund.name, balance: fund.balance, target: fund.target } : undefined,
    requests: s.requests.filter((r) => r.outingId === oid && r.kind === 'debt')
      .map((r) => ({ from: nameOf(r.from), to: nameOf(r.to), amount: r.amount, status: r.status })),
  };
}

/** Returns false when the LLM is unavailable, so the caller can fall back to the script. Throws on bad output. */
async function llmAgent(oid: string, text: string): Promise<boolean> {
  const body = buildAgentRequest(oid, text);
  const thinkingId = uid('m');
  pushChat(oid, { id: thinkingId, role: 'system', text: 'Trợ lý đang suy nghĩ…', at: nowISO() });
  let res: Response;
  try {
    res = await fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    removeChat(oid, thinkingId);
    return false;
  }
  removeChat(oid, thinkingId);
  if (res.status === 503) return false;
  if (!res.ok) throw new Error(`agent ${res.status}`);
  const parsed = AgentResponse.safeParse(await res.json());
  if (!parsed.success) throw new Error('agent output');
  await applyAgentResponse(oid, keepClaimsTrue(oid, text, parsed.data));
  return true;
}

/**
 * Small free models sometimes say "mình đã đổi điểm đến sang X" without calling update_outing.
 * When the reply claims a destination change that the user's message asked for, add the action so the claim is true.
 */
function keepClaimsTrue(oid: string, text: string, r: AgentResponse): AgentResponse {
  const o = get().outings[oid];
  if (!o) return r;
  // "đi Ba Lan mà, sao lại Đà Nẵng": skip the current city so the new one is found.
  const dest = detectDestination(text.normalize('NFC').replace(new RegExp(o.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu'), ' '));
  if (!dest || atLeast(o, 'planned') || dest.toLowerCase() === o.city.toLowerCase()) return r;
  if (r.actions.some((a) => a.type === 'update_outing' && a.city)) return r;
  const reply = r.reply.normalize('NFC').toLowerCase();
  if (!reply.includes(dest.toLowerCase()) || !/đổi|chuyển/.test(reply)) return r;
  return { ...r, actions: [{ type: 'update_outing', city: dest, title: `Đi ${dest}` }, ...r.actions] };
}

const SCREEN_CARD: Record<'vote' | 'plan' | 'book' | 'split', [AgentCard['kind'], string, string]> = {
  vote: ['poll', 'Bình chọn giờ & chỗ', 'Vote ngay'],
  plan: ['itinerary', 'Lịch trình', 'Xem lịch trình'],
  book: ['booking', 'Đặt chỗ', 'Xem đặt chỗ'],
  split: ['split', 'Chia tiền', 'Xem chia tiền'],
};

function cardForScreen(o: Outing, screen: 'vote' | 'plan' | 'book' | 'fund' | 'split' | 'recap'): AgentCard {
  if (screen === 'fund') return fundCard(o);
  if (screen === 'recap') return recapCard(o);
  if (screen === 'plan' && o.itinerary.length) return itineraryCard(o);
  const [kind, title, label] = SCREEN_CARD[screen];
  return card(kind, title, o.title, { primary: { label, action: { type: 'nav', href: href(o.id, screen) } } });
}

function lockCard(o: Outing): AgentCard | undefined {
  const best = bestChoice(o);
  if (!best) return undefined;
  return card('poll', 'Chốt kèo?', `${slotLabel(best.slot)} · ${get().places[best.placeId]?.name ?? ''}`, {
    state: 'awaiting',
    primary: { label: t('cta.lockPlan'), action: { type: 'lock' } },
    secondary: { label: 'Xem phiếu', action: { type: 'nav', href: href(o.id, 'vote') } },
  });
}

function applyOutingUpdate(oid: string, a: Extract<AgentAction, { type: 'update_outing' }>) {
  const o = get().outings[oid];
  const me = get().currentUserId;
  const memberIds = a.memberCount ? [me, ...MEMBER_POOL.filter((u) => u !== me)].slice(0, a.memberCount) : o.memberIds;
  const from = a.dateFrom ?? o.dateRange.from;
  const to = a.dateTo && a.dateTo >= from ? a.dateTo : a.dateFrom ? from : o.dateRange.to;
  const datesChanged = from !== o.dateRange.from || to !== o.dateRange.to;
  // "Đà Nẵng, Việt Nam" → "Đà Nẵng": the app is Vietnamese, the country is implied.
  if (a.city) a = { ...a, city: a.city.replace(/,\s*(việt nam|vietnam|vn)\s*$/i, '').trim() };
  patchOuting(oid, {
    ...(a.title ? { title: a.title } : {}),
    ...(a.city ? { city: a.city } : {}),
    ...(a.budgetPerPerson ? { budgetPerPerson: a.budgetPerPerson } : {}),
    ...(a.preferences ? { preferences: a.preferences } : {}),
    dateRange: { from, to },
    memberIds,
  });
  const confirmed = {
    ...o.confirmed,
    ...(a.city ? { destination: true } : {}),
    ...(a.memberCount ? { members: true } : {}),
    ...(a.budgetPerPerson ? { budget: true } : {}),
    ...(a.dateFrom ? { dates: true } : {}),
  };
  // Leave the intake step only once all four basics are known.
  patchOuting(oid, { confirmed, status: o.status === 'draft' && !missingInfo(confirmed).length ? 'inviting' : get().outings[oid].status });
  if (a.city && a.city !== o.city && !atLeast(o, 'planned')) {
    // New destination before the plan is locked: old transport, stay, places and votes no longer apply.
    // Go back to the planning steps (transport → stay → places).
    useKeo.setState((st) => ({
      pollPlaces: { ...st.pollPlaces, [oid]: [] },
      votes: st.votes.filter((v) => v.outingId !== oid),
      availability: st.availability.filter((x) => x.outingId !== oid),
    }));
    patchOuting(oid, (cur) => ({ choices: undefined, status: cur.status === 'voting' ? 'inviting' : cur.status }));
    if (o.status === 'voting') systemNote(oid, 'Đổi điểm đến: bình chọn cũ được huỷ, mình lên kế hoạch lại từ phương tiện');
  }
  if (datesChanged) {
    // Old availability no longer matches the dates: everyone picks again.
    useKeo.setState((s) => ({ availability: s.availability.filter((x) => x.outingId !== oid) }));
    if (o.status === 'voting') systemNote(oid, `Đã đổi ngày sang ${formatRange(from, to)}, mọi người chọn lại giờ rảnh nha`);
  }
  if (a.city && a.city !== o.city) systemNote(oid, `Điểm đến: ${a.city}`);
}

/** Places found on the web become the poll options. Estimates only; they are never bookable. */
function applyPollPlaces(oid: string, places: Extract<AgentAction, { type: 'set_poll_places' }>['places']) {
  const created = places.map((p) => ({ id: uid('web'), name: p.name, imageUrl: '', category: p.category, estCostPerPerson: p.estCostPerPerson }));
  useKeo.setState((s) => ({
    places: { ...s.places, ...Object.fromEntries(created.map((p) => [p.id, p])) },
    pollPlaces: { ...s.pollPlaces, [oid]: created.map((p) => p.id) },
    votes: s.votes.filter((v) => v.outingId !== oid),
  }));
  const o = get().outings[oid];
  if (o.status === 'voting') systemNote(oid, 'Đã thay lựa chọn bình chọn, phiếu cũ được xoá');
}

async function applyAgentResponse(oid: string, resp: AgentResponse) {
  // State updates the reply talks about happen first, so attached cards show fresh data.
  for (const a of resp.actions) {
    if (a.type === 'update_outing') applyOutingUpdate(oid, a);
    if (a.type === 'set_poll_places') applyPollPlaces(oid, a.places);
  }
  const o = get().outings[oid];
  const placesChanged = resp.actions.some((a) => a.type === 'set_poll_places');

  let attached: AgentCard | undefined;
  for (const a of resp.actions) {
    if (a.type === 'show_invite') attached = inviteCard(o);
    else if (a.type === 'suggest_lock') attached = lockCard(o) ?? attached;
    else if (a.type === 'show_card' && !attached) attached = cardForScreen(o, a.screen);
  }
  if (!attached && placesChanged && o.status === 'voting') attached = pollCard(o);
  if (attached?.kind === 'invite' && missingInfo(o.confirmed).length) attached = undefined; // ask first, invite later
  if (!attached && o.status === 'inviting' && resp.actions.some((a) => a.type === 'update_outing' || a.type === 'set_poll_places')) attached = inviteCard(o);
  await agentSay(oid, resp.reply, attached, resp.sources);

  for (const a of resp.actions) {
    switch (a.type) {
      case 'open_poll': await proposePoll(oid); break;
      case 'make_cheaper': await cheaper(oid); break;
      case 'add_cafe': await addCafe(oid); break;
      case 'add_expense': {
        const cur = get().outings[oid];
        if (!cur.memberIds.includes(a.paidById)) break; // guardrail 2: unknown ids are dropped
        addExpense(oid, { label: a.label, amount: a.amount, paidBy: a.paidById, sharedBy: 'all', category: guessExpenseCategory(a.label) });
        systemNote(oid, `Đã ghi khoản chi: ${a.label} ${formatVND(a.amount)} · ${nameOf(a.paidById)} trả`);
        break;
      }
      case 'send_reminders': {
        const r = a.kind === 'vote' ? remindVotes(oid) : await remindFund(oid);
        systemNote(oid, r.sent ? `Đã nhắc ${r.sent} người` : r.skipped ? 'Đã nhắc trong 12 giờ qua, chưa nhắc lại' : 'Không còn ai cần nhắc');
        break;
      }
      case 'choose_option': await chooseOption(oid, a.slot, a.optionId); break;
      default: break;
    }
  }
  // The app drives the planning order itself, whatever the model did this turn.
  const after = get().outings[oid];
  if (after.status === 'inviting' && !missingInfo(after.confirmed).length && !resp.actions.some((a) => a.type === 'choose_option' || a.type === 'open_poll')) {
    const alreadyAsked = (get().chats[oid] ?? []).some((m) => m.card && m.card.kind === nextPlanSlot(after) && !m.card.chosenId);
    if (!alreadyAsked) await continuePlanning(oid);
  }
}

function guessTitle(lower: string): string {
  const parts: string[] = [];
  if (/phim/.test(lower)) parts.push('xem phim');
  if (/lẩu/.test(lower)) parts.push('lẩu');
  else if (/ăn|nướng|bbq/.test(lower)) parts.push('đi ăn');
  if (/cà phê|cafe|cf\b/.test(lower)) parts.push('cà phê');
  if (!parts.length) return 'Kèo cuối tuần';
  const s = `${parts.join(' + ')} cuối tuần`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

async function scriptedAgent(oid: string, text: string) {
  const s = get();
  const o = s.outings[oid];
  if (!o) throw new Error('missing outing');
  const lower = text.normalize('NFC').toLowerCase();
  const me = s.currentUserId;

  const exp = parseExpenseMessage(text, o.memberIds.map((id) => ({ id, name: s.users[id]?.name ?? '' })), me);
  if (exp) {
    if (!atLeast(o, 'planned') || o.status === 'done') {
      await agentSay(oid, 'Mình ghi khoản chi được khi kèo đã chốt và chưa tổng kết nha.');
      return;
    }
    if (o.status === 'settling' && s.requests.some((r) => r.outingId === oid)) {
      await agentSay(oid, 'Yêu cầu thanh toán đã gửi rồi nên mình không thêm khoản chi mới được nữa.');
      return;
    }
    await tool(oid, 'Đang ghi khoản chi…', () => sleep(500));
    addExpense(oid, { ...exp, sharedBy: 'all', category: guessExpenseCategory(exp.label) });
    await agentSay(oid, `Đã ghi: ${exp.label} ${formatVND(exp.amount)}, ${nameOf(exp.paidBy)} trả. Chia đều cho ${o.memberIds.length} người, mỗi người ${formatVND(Math.round(exp.amount / o.memberIds.length))}.`,
      splitCard(o, `${get().outings[oid].expenses.length} khoản chi`));
    return;
  }

  if (/rẻ hơn|tiết kiệm/.test(lower)) return cheaper(oid);
  if (/vẫn giữ/.test(lower)) return agentSay(oid, 'Ok, mình giữ phương án này. Bạn xem lịch trình rồi đặt nha.', itineraryCard(o));
  if (/cà phê|cafe/.test(lower) && o.itinerary.length && o.status === 'planned') return addCafe(oid);
  if (/đổi ngày/.test(lower)) {
    return agentSay(oid, `Hiện kèo đang tính ${formatRange(o.dateRange.from, o.dateRange.to)}. Bạn muốn dời sang ngày nào? Mình sẽ mở lại bình chọn giờ rảnh cho cả nhóm.`);
  }

  switch (o.status) {
    case 'draft': return intake(oid, text);
    case 'inviting': {
      const slot = nextPlanSlot(o);
      if (slot && !missingInfo(o.confirmed).length) {
        const pick = scriptedPick(o, slot, lower);
        if (pick) return chooseOption(oid, slot, pick);
        if (!/\d/.test(text) && !detectDestination(text)) return offer(oid, slot);
      }
      if (/bình chọn|vote|mở/.test(lower)) return proposePoll(oid);
      if (/\d/.test(text) || detectDestination(text)) return intake(oid, text); // more details: record them
      return agentSay(oid, 'Mời đủ người rồi thì bấm "Mở bình chọn" nha. Mình sẽ đề xuất giờ và chỗ.', inviteCard(o));
    }
    case 'voting': return tallyReply(oid);
    case 'planned':
      return agentSay(oid, 'Lịch trình đã sẵn sàng. Bạn chọn suất cho các mục "Đặt được trên MoMo" (chưa trừ tiền), rồi tạo Quỹ Nhóm để cả hội góp. Đủ quỹ là mình thanh toán đặt chỗ bằng quỹ.', itineraryCard(o));
    case 'funding':
      return agentSay(oid, pendingBookings(o).length ? `Quỹ cần ${formatVND(pendingTotal(o))} để thanh toán đặt chỗ. Đây là tình hình quỹ:` : 'Đây là tình hình quỹ nhóm:', fundCard(o));
    case 'booked':
      return agentSay(oid, 'Đặt chỗ đã thanh toán xong bằng quỹ. Tới ngày đi thì bấm "Bắt đầu chuyến đi" nha.', fundCard(o));
    case 'ongoing':
      return agentSay(oid, 'Có khoản nào phát sinh cứ nhắn mình kiểu "ăn tối 1tr2, Hà trả", mình ghi và chia giúp.');
    case 'settling': {
      const pending = s.requests.filter((r) => r.outingId === oid && r.kind === 'debt' && r.status !== 'paid');
      return agentSay(oid, pending.length ? `Còn ${pending.length} khoản chưa trả: ${pending.map((r) => `${nameOf(r.from)} → ${nameOf(r.to)} ${formatVND(r.amount)}`).join('; ')}.` : 'Mình tính xong phần chia tiền rồi, bạn gửi yêu cầu thanh toán nha.', splitCard(o, pending.length ? `${pending.length} khoản chưa trả` : 'Sẵn sàng gửi yêu cầu'));
    }
    case 'done': return agentSay(oid, 'Kèo này đã xong. Tổng kết đây nha!', recapCard(o));
    default: return agentSay(oid, 'Kèo này đã huỷ. Bạn lên kèo mới nhé.');
  }
}

const inviteCard = (o: Outing): AgentCard =>
  card('invite', 'Mời bạn bè', `${o.memberIds.length} người · vote bằng link, không cần đăng nhập`, {
    primary: { label: 'Mời bạn bè', action: { type: 'invite' } },
    secondary: { label: 'Mở bình chọn', action: { type: 'propose' } },
  });


// ---------------- planning: transport → hotel → places ----------------

export const nightsOf = (o: Outing) => Math.max(1, daysBetween(o.dateRange.from, o.dateRange.to).length - 1);
export const needsTransport = (o: Outing) => !isHCM(o.city);
export const needsHotel = (o: Outing) => !isHCM(o.city) && daysBetween(o.dateRange.from, o.dateRange.to).length > 1;

/** The next planning slot still to choose, or null once transport and stay are settled. */
export function nextPlanSlot(o: Outing): PlanSlot | null {
  if (needsTransport(o) && !o.choices?.transport) return 'transport';
  if (needsHotel(o) && !o.choices?.hotel) return 'hotel';
  return null;
}

const SELF: Record<PlanSlot, string> = { transport: 'Tự túc (xe riêng, tự đặt)', hotel: 'Tự túc (ở nhà người quen, tự đặt)' };
const MODE: Partial<Record<Category, string>> = { flight: 'Máy bay', bus: 'Xe khách', train: 'Tàu hoả' };

function choiceCard(o: Outing, slot: PlanSlot): AgentCard {
  const opts = slot === 'transport' ? transportOptions(o.city) : catalog('hotel', o.city, nightsOf(o));
  const n = o.memberIds.length;
  return card(slot, slot === 'transport' ? 'Chọn phương tiện đi lại' : `Chọn chỗ ở · ${nightsOf(o)} đêm`,
    `Đặt được trên MoMo · giá mỗi người${slot === 'transport' ? '' : ' cho cả kỳ nghỉ'}, ${n} người`, {
      options: [
        ...opts.map((x) => ({
          id: x.id,
          title: x.title,
          detail: slot === 'transport'
            ? `${MODE[x.category] ?? ''} · khởi hành ${x.time}${x.category === 'flight' ? ' · khứ hồi' : ` · một chiều, đi + về ${formatVND(tripCost(x))}`}`
            : `Nhận phòng ${x.time} · còn ${x.seatsLeft} phòng`,
          price: x.pricePerPerson,
          badge: x === opts.reduce((a, b) => (tripCost(b) < tripCost(a) ? b : a)) ? 'Rẻ nhất' : undefined,
          action: { type: 'choose' as const, slot, optionId: x.id },
        })),
        { id: 'self', title: SELF[slot], detail: 'Không đặt qua MoMo', action: { type: 'choose' as const, slot, optionId: 'self' } },
      ],
    });
}

async function offer(oid: string, slot: PlanSlot) {
  const o = get().outings[oid];
  await tool(oid, slot === 'transport' ? `Đang tìm cách đi ${o.city} trên MoMo…` : `Đang tìm chỗ ở tại ${o.city} trên MoMo…`, () => sleep(700));
  await agentSay(oid,
    slot === 'transport'
      ? `Bước tiếp theo: chọn phương tiện đi ${o.city}. Đây là các lựa chọn đặt được trên MoMo:`
      : `Giờ tới chỗ ở ${nightsOf(o)} đêm ở ${o.city}. Mình lọc vài chỗ hợp ngân sách ${formatVND(o.budgetPerPerson)}/người:`,
    choiceCard(o, slot));
}

/** Cost per person for the whole trip: flights are round-trip fares, coaches/trains are one-way (×2). */
const tripCost = (x: { category: Category; pricePerPerson: VND }) => (x.category === 'bus' || x.category === 'train' ? x.pricePerPerson * 2 : x.pricePerPerson);

/** Script understanding of "rẻ nhất", "máy bay", "tàu", "4★"… while choosing transport / stay. */
function scriptedPick(o: Outing, slot: PlanSlot, lower: string): string | undefined {
  const opts = slot === 'transport' ? transportOptions(o.city) : catalog('hotel', o.city, nightsOf(o));
  const cheapest = (xs: typeof opts) => [...xs].sort((a, b) => tripCost(a) - tripCost(b))[0]?.id;
  if (/tự túc/.test(lower)) return 'self';
  if (slot === 'transport') {
    if (/máy bay|bay/.test(lower)) return cheapest(opts.filter((x) => x.category === 'flight'));
    if (/tàu/.test(lower)) return cheapest(opts.filter((x) => x.category === 'train'));
    if (/xe khách|xe|bus/.test(lower)) return cheapest(opts.filter((x) => x.category === 'bus'));
  } else {
    if (/4\s*(★|sao)|hồ bơi/.test(lower)) return opts.find((x) => /4★/.test(x.title))?.id;
    if (/3\s*(★|sao)/.test(lower)) return opts.find((x) => /3★/.test(x.title))?.id;
    if (/homestay/.test(lower)) return opts.find((x) => /Homestay/.test(x.title))?.id;
  }
  if (/rẻ nhất|rẻ|tiết kiệm/.test(lower)) return cheapest(opts);
  return undefined;
}

/** Runs the planning steps in order; finishes by suggesting places and opening the vote. */
export async function continuePlanning(oid: string) {
  const o = get().outings[oid];
  if (!o || o.status !== 'inviting' || missingInfo(o.confirmed).length) return;
  const slot = nextPlanSlot(o);
  if (slot) return offer(oid, slot);
  await proposePoll(oid);
}

/** Organiser picks a transport or hotel option (from the chat card or by message). Nothing is paid here. */
export async function chooseOption(oid: string, slot: PlanSlot, optionId: string) {
  const o = get().outings[oid];
  if (!o) return;
  if (get().currentUserId !== o.organiserId) throw new Error('organiser only');
  let chosen: ChosenOption;
  if (optionId === 'self') {
    chosen = { optionId: 'self', title: SELF[slot], category: slot === 'transport' ? 'other' : 'hotel', pricePerPerson: 0 };
  } else {
    const opt = (slot === 'transport' ? transportOptions(o.city) : catalog('hotel', o.city, nightsOf(o))).find((x) => x.id === optionId);
    if (!opt) return; // guardrail 2: unknown ids are dropped
    chosen = { optionId: opt.id, title: opt.title, category: opt.category, pricePerPerson: opt.pricePerPerson, time: opt.time };
  }
  patchOuting(oid, (cur) => ({ choices: { ...cur.choices, [slot]: chosen } }));
  useKeo.setState((s) => ({
    chats: {
      ...s.chats,
      [oid]: (s.chats[oid] ?? []).map((m) => (m.card?.kind === slot && !m.card.chosenId ? { ...m, card: { ...m.card, chosenId: optionId, state: 'confirmed' } } : m)),
    },
  }));
  systemNote(oid, `${slot === 'transport' ? 'Phương tiện' : 'Chỗ ở'}: ${chosen.title}${chosen.pricePerPerson ? ` · ${formatVND(chosen.pricePerPerson)}/người` : ''}`);
  await continuePlanning(oid);
}

/** Fills the poll with places for the destination: built-in for HCMC/Đà Lạt, otherwise /api/places (curated list or Wikivoyage). */
async function autoSuggestPlaces(oid: string): Promise<{ count: number; sources: ChatMsg['sources'] }> {
  const o = get().outings[oid];
  if ((get().pollPlaces[oid] ?? []).length) return { count: get().pollPlaces[oid].length, sources: [] };
  if (/đà lạt/i.test(o.city) || /tp\.?\s*hcm|sài gòn|hồ chí minh/i.test(o.city)) {
    const ids = /đà lạt/i.test(o.city) ? ['dl-caudat', 'dl-langbiang', 'dl-tuyenlam'] : NEW_KEO_PLACES;
    useKeo.setState((st) => ({ pollPlaces: { ...st.pollPlaces, [oid]: ids } }));
    return { count: ids.length, sources: [] };
  }
  const found = await tool(oid, `Đang tìm chỗ chơi ở ${o.city} trên internet…`, async () => {
    try {
      const res = await fetch(`/api/places?city=${encodeURIComponent(o.city)}`);
      const data = (await res.json()) as { places?: { name: string; category: Category; estCostPerPerson: number; url?: string }[] };
      return data.places ?? [];
    } catch {
      return [];
    }
  });
  if (!found.length) return { count: 0, sources: [] };
  const created = found.map((p) => ({ id: uid('web'), name: p.name, imageUrl: '', category: p.category, estCostPerPerson: p.estCostPerPerson }));
  useKeo.setState((st) => ({
    places: { ...st.places, ...Object.fromEntries(created.map((p) => [p.id, p])) },
    pollPlaces: { ...st.pollPlaces, [oid]: created.map((p) => p.id) },
  }));
  const sources = found.filter((p) => p.url).map((p) => ({ title: `${p.name} (Wikivoyage)`, url: p.url! })).slice(0, 4);
  return { count: created.length, sources };
}

const placeLine = (p: { name: string; estCostPerPerson: number }) =>
  `• ${p.name}${p.estCostPerPerson ? ` · tham khảo ${formatVND(p.estCostPerPerson)}/người` : ''}`;

async function intake(oid: string, text: string) {
  const o = get().outings[oid];
  const me = get().currentUserId;
  const lower = text.normalize('NFC').toLowerCase();
  const confirmed = { ...o.confirmed };
  const patch: Partial<Outing> = {};

  const city = detectDestination(text);
  const activity = guessTitle(lower);
  if (city) { patch.city = city; patch.title = `Đi ${city}`; confirmed.destination = true; }
  else if (activity !== 'Kèo cuối tuần') { patch.city = 'TP.HCM'; patch.title = activity; confirmed.destination = true; }

  const count = lower.match(/(\d+)\s*(?:người|đứa|bạn|mạng)/);
  if (count) {
    const n = Math.min(Math.max(Number(count[1]), 2), MEMBER_POOL.length);
    patch.memberIds = [me, ...MEMBER_POOL.filter((u) => u !== me)].slice(0, n);
    confirmed.members = true;
  }
  const budgetToken = lower.match(/(\d+(?:[.,]\d+)?\s*(?:tr|triệu|k|nghìn|ngàn)\s*\d*)/);
  const budget = budgetToken && parseAmount(budgetToken[1]);
  if (budget) { patch.budgetPerPerson = budget; confirmed.budget = true; }
  const dates = parseDateRange(text, nowISO().slice(0, 10));
  if (dates) { patch.dateRange = dates; confirmed.dates = true; }
  const prefs = [/chay/.test(lower) && 'ăn chay', /khuya/.test(lower) && 'không đi khuya'].filter(Boolean) as string[];
  if (prefs.length) patch.preferences = prefs;

  await tool(oid, 'Đang ghi nhận thông tin kèo…', () => sleep(600));
  const missing = missingInfo(confirmed);
  patchOuting(oid, { ...patch, confirmed, status: missing.length ? 'draft' : 'inviting' });
  const next = get().outings[oid];

  if (missing.length) {
    const known = [
      confirmed.destination && `"${next.title}"`,
      confirmed.members && `${next.memberIds.length} người`,
      confirmed.budget && `tầm ${formatVND(next.budgetPerPerson)}/người`,
      confirmed.dates && formatRange(next.dateRange.from, next.dateRange.to),
    ].filter(Boolean).join(', ');
    await agentSay(oid, `${known ? `Ok, mình ghi nhận: ${known}. ` : ''}Cho mình biết thêm ${missing.map((k) => INFO_LABEL[k]).join(', ')} nha.`);
    return;
  }
  // Enough info: confirm, then walk through transport → stay → places.
  const others = next.memberIds.filter((m) => m !== me).map(nameOf).join(', ');
  await agentSay(oid,
    `Đủ thông tin rồi: "${next.title}", ${next.memberIds.length} người (bạn và ${others}), tầm ${formatVND(next.budgetPerPerson)}/người, ${formatRange(next.dateRange.from, next.dateRange.to)}.`,
    inviteCard(next));
  await continuePlanning(oid);
}

export async function proposePoll(oid: string) {
  const o = get().outings[oid];
  if (!o || atLeast(o, 'voting')) return;
  const missing = missingInfo(o.confirmed);
  if (missing.length) {
    await agentSay(oid, `Trước khi mở bình chọn, cho mình biết ${missing.map((k) => INFO_LABEL[k]).join(', ')} nha.`);
    return;
  }
  if (nextPlanSlot(o)) return continuePlanning(oid); // transport / stay first
  const { sources } = (get().pollPlaces[oid] ?? []).length
    ? { sources: [] as ChatMsg['sources'] }
    : await autoSuggestPlaces(oid);
  const opts = (get().pollPlaces[oid] ?? []).map((id) => get().places[id]).filter(Boolean);
  if (!opts.length) {
    await agentSay(oid, `Mạng đang chập chờn nên mình chưa tìm được chỗ ở ${o.city}. Mình thử lại khi bạn nhắn "mở bình chọn" lần nữa nha.`);
    return;
  }
  patchOuting(oid, { status: 'voting' });
  markCards(oid, (a) => a.type === 'propose');
  await agentSay(oid,
    `${needsTransport(o) ? 'Cuối cùng là chỗ đi chơi! ' : ''}Mình gợi ý ${opts.length} chỗ và mở bình chọn cho cả nhóm (giờ rảnh ${formatRange(o.dateRange.from, o.dateRange.to)}):\n${opts.map(placeLine).join('\n')}\nMời bạn bè vào vote rồi chốt kèo nha.`,
    pollCard(o), sources);
  void simulateFriendsVoting(oid);
}

/** Demo only: a few friends "vote" a moment later so the organiser can reach quorum. */
async function simulateFriendsVoting(oid: string) {
  await sleep(3500);
  const s = get();
  const o = s.outings[oid];
  if (!o || o.status !== 'voting') return;
  const voted = new Set(votersOf(s.availability, s.votes, oid));
  const needed = Math.max(0, Math.ceil(o.memberIds.length * LOCK_QUORUM) - 1);
  const friends = o.memberIds.filter((u) => u !== o.organiserId && !voted.has(u)).slice(0, needed);
  if (!friends.length) return;
  const days = daysBetween(o.dateRange.from, o.dateRange.to);
  const opts = s.pollPlaces[oid] ?? [];
  useKeo.setState((st) => ({
    availability: [
      ...st.availability.filter((a) => !(a.outingId === oid && friends.includes(a.userId))),
      ...friends.map((u, i) => ({
        outingId: oid, userId: u,
        slots: [{ date: days[0], part: 'toi' as const }, ...(i % 2 ? [{ date: days[days.length - 1], part: 'chieu' as const }] : [])],
      })),
    ],
    votes: [
      ...st.votes.filter((v) => !(v.outingId === oid && friends.includes(v.userId))),
      ...friends.map((u, i) => ({ outingId: oid, userId: u, placeId: opts[i % 2 === 0 ? 0 : Math.min(1, opts.length - 1)] })),
    ],
  }));
  systemNote(oid, `${friends.map(nameOf).join(', ')} vừa vote`);
}

async function tallyReply(oid: string) {
  await tool(oid, 'Đang đếm phiếu…', () => sleep(500));
  const s = get();
  const o = s.outings[oid];
  const voters = votersOf(s.availability, s.votes, oid);
  const missing = o.memberIds.filter((u) => !voters.includes(u)).map(nameOf);
  const best = bestChoice(o, s);
  const quorum = voters.length / o.memberIds.length >= LOCK_QUORUM;
  if (best && quorum) {
    const place = s.places[best.placeId];
    await agentSay(oid,
      `Đã có ${voters.length}/${o.memberIds.length} người vote${missing.length ? ` (còn ${missing.join(', ')})` : ''}. Đang dẫn đầu: ${slotLabel(best.slot)} tại ${place.name}. Chốt luôn nhé?`,
      card('poll', 'Chốt kèo?', `${slotLabel(best.slot)} · ${place.name}`, {
        state: 'awaiting',
        primary: { label: t('cta.lockPlan'), action: { type: 'lock' } },
        secondary: { label: 'Xem phiếu', action: { type: 'nav', href: href(oid, 'vote') } },
      }));
    return;
  }
  await agentSay(oid,
    `Mới có ${voters.length}/${o.memberIds.length} người vote${missing.length ? `, còn ${missing.join(', ')}` : ''}. Cần ít nhất ${Math.ceil(o.memberIds.length * LOCK_QUORUM)} người để chốt. Mình nhắc giúp nhé?`,
    card('poll', 'Bình chọn đang mở', `${voters.length}/${o.memberIds.length} người đã vote`, {
      primary: { label: 'Vote ngay', action: { type: 'nav', href: href(oid, 'vote') } },
      secondary: { label: t('cta.remindVote'), action: { type: 'say', text: 'Nhắc người chưa vote' } },
    }));
}

// ---------------- lock + itinerary ----------------

export function submitVote(oid: string, userId: UserId, slots: TimeSlot[], placeId?: string) {
  useKeo.setState((s) => ({
    availability: [...s.availability.filter((a) => !(a.outingId === oid && a.userId === userId)), { outingId: oid, userId, slots }],
    votes: [
      ...s.votes.filter((v) => !(v.outingId === oid && v.userId === userId)),
      ...(placeId ? [{ outingId: oid, userId, placeId }] : []),
    ],
  }));
  const s = get();
  const o = s.outings[oid];
  const n = votersOf(s.availability, s.votes, oid).length;
  systemNote(oid, `${nameOf(userId)} đã vote · ${n}/${o.memberIds.length} người`);
  if (userId !== o.organiserId) {
    notificationService.push(o.organiserId, { title: 'Có người vừa vote', body: `${nameOf(userId)} đã vote cho "${o.title}"`, deepLink: href(oid, 'vote') });
  }
}

/** Organiser tap (spec 8.2 lock_plan). */
export async function lockPlan(oid: string) {
  const s = get();
  const o = s.outings[oid];
  if (!o || o.status !== 'voting') return;
  if (s.currentUserId !== o.organiserId) throw new Error('organiser only');
  const best = bestChoice(o, s);
  if (!best) throw new Error('no votes');
  const place = s.places[best.placeId];
  patchOuting(oid, { lockedSlot: best.slot, lockedPlaceId: best.placeId, status: 'planned' });
  markCards(oid, (a) => a.type === 'lock');
  systemNote(oid, `Đã chốt: ${slotLabel(best.slot)} tại ${place.name}`);
  for (const u of o.memberIds) {
    if (u !== o.organiserId) notificationService.push(u, { title: 'Kèo đã chốt', body: `"${o.title}": ${slotLabel(best.slot)} tại ${place.name}`, deepLink: href(oid, 'plan') });
  }
  const items = await tool(oid, 'Đang lên lịch trình…', async () => {
    await sleep(800);
    return draftItinerary(get().outings[oid]);
  });
  patchOuting(oid, { itinerary: items });
  await announceItinerary(oid, 'Mình đã lên lịch trình dự kiến');
}

async function announceItinerary(oid: string, lead: string) {
  const o = get().outings[oid];
  const est = estPerPerson(o.itinerary);
  const bookable = o.itinerary.filter((i) => i.bookable && !i.bookingId).length;
  await agentSay(oid,
    `${lead}: ${o.itinerary.length} hoạt động, dự kiến ${formatVND(est)}/người.` +
      (bookable ? ` ${bookable} mục đặt được trên MoMo: bạn chọn suất trước (chưa trừ tiền), cả nhóm góp Quỹ Nhóm, đủ quỹ thì thanh toán một lần bằng quỹ.` : ''),
    itineraryCard(o));
  if (est > o.budgetPerPerson) await agentSay(oid, t('agent.overBudgetAsk', { amount: formatVND(est - o.budgetPerPerson) }));
}

const byTime = (a: ItineraryItem, b: ItineraryItem) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start);
const item = (p: Omit<ItineraryItem, 'id'>): ItineraryItem => ({ id: uid('it'), ...p });

export function draftItinerary(o: Outing): ItineraryItem[] {
  const s = get();
  const place = o.lockedPlaceId ? s.places[o.lockedPlaceId] : undefined;
  if (o.city === 'Đà Lạt' && !o.choices) {
    const days = daysBetween(o.dateRange.from, o.dateRange.to);
    const [d0, d1 = d0] = days;
    const last = days[days.length - 1];
    return [
      item({ day: d0, start: '06:00', end: '13:00', title: 'Xe khách TP.HCM → Đà Lạt', category: 'bus', estCostPerPerson: 300000, bookable: true, estSource: 'momo' }),
      // TODO(open): confirm MoMo still sells hotel stays (spec section 1).
      item({ day: d0, start: '14:00', title: 'Nhận phòng homestay', category: 'hotel', estCostPerPerson: 350000, bookable: true, estSource: 'momo' }),
      item({ day: d0, start: '18:30', title: 'Lẩu gà lá é', category: 'food', estCostPerPerson: 150000, bookable: false, estSource: 'estimate' }),
      item({ day: d1, start: '05:00', title: place?.name ?? 'Tour trong ngày', category: 'tour', placeId: place?.id, estCostPerPerson: place?.estCostPerPerson ?? 400000, bookable: true, estSource: 'ref' }),
      item({ day: d1, start: '12:30', title: 'Cà phê view đồi', category: 'cafe', estCostPerPerson: 80000, bookable: false, estSource: 'estimate' }),
      item({ day: d1, start: '19:00', title: 'Chợ đêm Đà Lạt', category: 'food', estCostPerPerson: 120000, bookable: false, estSource: 'estimate' }),
      item({ day: last, start: '13:00', end: '20:00', title: 'Xe khách Đà Lạt → TP.HCM', category: 'bus', estCostPerPerson: 300000, bookable: true, estSource: 'momo' }),
    ].sort(byTime);
  }
  // Anywhere else: internet-suggested places are "tự túc" unless a MoMo service sells them;
  // getting there and staying use what the organiser chose (booked later through MoMo).
  const days = daysBetween(o.dateRange.from, o.dateRange.to);
  const day = o.lockedSlot?.date ?? days[0];
  const start = { sang: '09:00', chieu: '14:00', toi: '18:30' }[o.lockedSlot?.part ?? 'toi'];
  const out: ItineraryItem[] = [];
  const away = !isHCM(o.city);
  const last = days[days.length - 1];
  const tr = o.choices?.transport;
  if (away) {
    if (tr && tr.optionId !== 'self') {
      const roundTrip = tr.category === 'flight';
      out.push(item({ day: days[0], start: tr.time ?? '06:00', title: roundTrip ? tr.title : `Đi: ${tr.title}`, category: tr.category, estCostPerPerson: tr.pricePerPerson, bookable: true, optionId: tr.optionId, estSource: 'momo' }));
      if (!roundTrip && days.length > 1) {
        out.push(item({ day: last, start: '13:00', title: `Về: ${tr.title.replace(/TP\.HCM → (.+)$|Sài Gòn → (.+)$/, (_m, a, b) => `${a ?? b} → TP.HCM`)}`, category: tr.category, estCostPerPerson: tr.pricePerPerson, bookable: true, optionId: tr.optionId, estSource: 'momo' }));
      }
    } else if (tr) {
      out.push(item({ day: days[0], start: '06:00', title: `Di chuyển tới ${o.city} (tự túc)`, category: 'other', estCostPerPerson: 0, bookable: false }));
    } else if (momoCanBook('flight', o.city)) {
      const f = catalog('flight', o.city)[0];
      out.push(item({ day: days[0], start: f.time, title: f.title, category: 'flight', estCostPerPerson: f.pricePerPerson, bookable: true, optionId: f.id, estSource: 'momo' }));
    }
  }
  const ho = o.choices?.hotel;
  if (away && days.length > 1) {
    if (ho && ho.optionId !== 'self') {
      out.push(item({ day: days[0], start: '14:00', title: ho.title, category: 'hotel', estCostPerPerson: ho.pricePerPerson, bookable: true, optionId: ho.optionId, estSource: 'momo' }));
    } else {
      out.push(item({ day: days[0], start: '14:00', title: `Chỗ ở tại ${o.city} (tự túc)`, category: 'hotel', estCostPerPerson: 0, bookable: false }));
    }
  }
  out.push(item({
    day, start: away && day === days[0] ? '16:00' : start, title: place?.name ?? 'Hoạt động chính', category: place?.category ?? 'other', placeId: place?.id,
    estCostPerPerson: place?.estCostPerPerson ?? 0, bookable: place ? momoCanBook(place.category, o.city) : false,
    estSource: place && momoCanBook(place.category, o.city) ? 'momo' : 'ref',
  }));
  if (!away) {
    if (place?.category === 'cinema') out.push(item({ day, start: addMinutes(start, 150), title: 'Ăn tối gần rạp', category: 'food', estCostPerPerson: 120000, bookable: false, estSource: 'estimate' }));
    if (place?.category !== 'cafe') out.push(item({ day, start: addMinutes(start, 240), title: 'Cà phê tán gẫu', category: 'cafe', estCostPerPerson: 50000, bookable: false, estSource: 'estimate' }));
  }
  // Other places from the poll are kept as optional extras on the following days.
  if (away) {
    const extras = (s.pollPlaces[o.id] ?? []).filter((id) => id !== place?.id).map((id) => s.places[id]).filter(Boolean);
    extras.forEach((p, i) => out.push(item({ day: days[Math.min(i + 1, days.length - 1)], start: '10:00', title: p.name, category: p.category, placeId: p.id, estCostPerPerson: p.estCostPerPerson, bookable: momoCanBook(p.category, o.city), estSource: 'ref' })));
  }
  return out.sort(byTime);
}

async function cheaper(oid: string) {
  const o = get().outings[oid];
  if (!o.itinerary.length) return agentSay(oid, 'Chốt kèo xong mình mới tìm được phương án rẻ hơn nha.');
  const before = estPerPerson(o.itinerary);
  const next = await tool(oid, 'Đang tìm phương án rẻ hơn…', () =>
    Promise.all(o.itinerary.map(async (it) => {
      if (it.bookingId) return it;
      if (it.bookable) {
        const opts = await bookingService.search({ category: it.category, city: o.city, date: it.day, partySize: o.memberIds.length, placeId: it.placeId, nights: nightsOf(o) });
        const cheapest = opts[0];
        return cheapest && cheapest.pricePerPerson < it.estCostPerPerson ? { ...it, estCostPerPerson: cheapest.pricePerPerson, optionId: cheapest.id, estSource: 'momo' as const } : it;
      }
      return { ...it, estCostPerPerson: Math.round((it.estCostPerPerson * 0.8) / 10000) * 10000, estSource: 'estimate' as const };
    })),
  );
  patchOuting(oid, { itinerary: next });
  const after = estPerPerson(next);
  if (after >= before) return agentSay(oid, 'Đây đã là phương án tiết kiệm nhất mình tìm được. Mình giữ nguyên nha.');
  await announceItinerary(oid, `Mình đổi sang suất rẻ hơn và quán bình dân hơn, bớt ${formatVND(before - after)}/người`);
}

async function addCafe(oid: string) {
  const o = get().outings[oid];
  const last = o.itinerary[o.itinerary.length - 1];
  await tool(oid, 'Đang tìm quán cà phê…', () => sleep(700));
  patchOuting(oid, {
    itinerary: [...o.itinerary, item({ day: last?.day ?? o.dateRange.to, start: '15:30', title: 'Cà phê thư giãn', category: 'cafe', estCostPerPerson: 70000, bookable: false, estSource: 'estimate' })].sort(byTime),
  });
  await announceItinerary(oid, 'Đã thêm một quán cà phê');
}

export function updateItineraryItem(oid: string, itemId: string, patch: Partial<ItineraryItem>) {
  patchOuting(oid, (o) => ({ itinerary: o.itinerary.map((i) => (i.id === itemId ? { ...i, ...patch } : i)).sort(byTime) }));
}

// ---------------- booking: choose now, pay from the group fund later ----------------
// Feedback 2026-12-02: money must come from one source. The organiser picks options (no payment),
// the group fills the Quỹ Nhóm, then the organiser pays every booking from the fund in one confirmation.

export interface PendingBooking { item: ItineraryItem; total: VND; }

/** Items picked on the Đặt chỗ screen that are not paid yet. */
export function pendingBookings(o: Outing): PendingBooking[] {
  return o.itinerary
    .filter((i) => i.bookable && i.optionId && !i.bookingId && !i.selfArranged)
    .map((item) => ({ item, total: item.estCostPerPerson * o.memberIds.length }));
}
export const pendingTotal = (o: Outing) => pendingBookings(o).reduce((a, p) => a + p.total, 0);

/** Organiser picks an option for a bookable item. Nothing is paid here. */
export function selectOption(oid: string, itemId: string, option: BookingOption) {
  patchOuting(oid, (o) => ({
    itinerary: o.itinerary.map((i) => (i.id === itemId ? { ...i, optionId: option.id, estCostPerPerson: option.pricePerPerson, estSource: 'momo' as const, selfArranged: false } : i)),
  }));
  syncFundTarget(oid);
}

/** "Để tự túc": the item stays in the plan but is not booked through MoMo. */
export function setSelfArranged(oid: string, itemId: string, self: boolean) {
  patchOuting(oid, (o) => ({ itinerary: o.itinerary.map((i) => (i.id === itemId ? { ...i, selfArranged: self } : i)) }));
  syncFundTarget(oid);
}

/** What the fund has to cover: bookings picked on MoMo + spending during the trip. */
export function fundBreakdown(o: Outing): { bookings: VND; onTrip: VND } {
  const n = o.memberIds.length;
  const viaMoMo = (i: ItineraryItem) => i.bookable && Boolean(i.optionId) && !i.selfArranged;
  return {
    bookings: o.itinerary.filter(viaMoMo).reduce((a, i) => a + i.estCostPerPerson, 0) * n,
    onTrip: o.itinerary.filter((i) => !viaMoMo(i)).reduce((a, i) => a + i.estCostPerPerson, 0) * n,
  };
}

export function fundTarget(o: Outing): VND {
  const { bookings, onTrip } = fundBreakdown(o);
  return Math.max(100_000, Math.ceil((bookings + onTrip) / 10_000) * 10_000);
}

function syncFundTarget(oid: string) {
  const o = get().outings[oid];
  const f = o?.fundId ? get().funds[o.fundId] : undefined;
  if (!f || !f.open) return;
  useKeo.setState((s) => ({ funds: { ...s.funds, [f.id]: { ...f, target: fundTarget(o) } } }));
}

export function fundSharePerPerson(o: Outing): VND {
  const f = o.fundId ? get().funds[o.fundId] : undefined;
  const target = f?.target ?? fundTarget(o);
  return Math.ceil(target / o.memberIds.length / 1000) * 1000;
}

/**
 * Runs only from ConfirmSheet: pays every picked booking from the Quỹ Nhóm in one go.
 * Needs the fund balance to cover all of them; items that fail (e.g. sold out) are reported, the rest go through.
 */
export async function payBookingsFromFund(oid: string) {
  const s = get();
  const o = s.outings[oid];
  const me = s.currentUserId;
  if (me !== o.organiserId) throw new ServiceError('NOT_OWNER');
  const fundId = o.fundId;
  if (!fundId) throw new ServiceError('NOT_FOUND');
  const pend = pendingBookings(o);
  if (!pend.length) return;
  if (s.funds[fundId].balance < pend.reduce((a, p) => a + p.total, 0)) throw new ServiceError('INSUFFICIENT');
  const n = o.memberIds.length;
  const done: string[] = [];
  const failed: string[] = [];
  for (const { item } of pend) {
    try {
      // Refresh availability, then hold and pay from the fund.
      await bookingService.search({ category: item.category, city: o.city, date: item.day, partySize: n, placeId: item.placeId, nights: nightsOf(o) });
      const hold = await bookingService.hold(item.optionId!, n);
      const { bookingId, code } = await bookingService.confirm(hold.holdId, { userId: me, source: { fundId } });
      const opt = findOption(item.optionId!);
      useKeo.setState((st) => ({
        bookings: { ...st.bookings, [bookingId]: { bookingId, code, optionId: item.optionId!, outingId: oid, itemId: item.id, total: hold.total, payerId: me, source: { fundId } } },
      }));
      patchOuting(oid, (cur) => ({
        itinerary: cur.itinerary.map((i) => (i.id === item.id ? { ...i, bookingId } : i)),
        expenses: [...cur.expenses, { id: uid('ex'), label: opt?.title ?? item.title, amount: hold.total, paidBy: FUND_ID, sharedBy: 'all', category: expenseCategoryOf(item.category) }],
      }));
      done.push(`${opt?.title ?? item.title} · mã ${code}`);
    } catch (e) {
      failed.push(`${item.title}: ${errorMessage(e)}`);
    }
  }
  if (!failed.length) patchOuting(oid, { status: 'booked' });
  void agentSay(oid,
    (done.length ? `Đã thanh toán ${done.length} mục bằng Quỹ Nhóm:\n${done.map((d) => `• ${d}`).join('\n')}` : '') +
      (failed.length ? `\nChưa đặt được: ${failed.join('; ')}. Bạn chọn suất khác ở màn Đặt chỗ nha.` : '\nĐặt xong hết rồi! Tới ngày đi thì bấm "Bắt đầu chuyến đi" nha.'),
    card('booking', failed.length ? 'Đặt chỗ chưa xong' : t('status.booked'), `${done.length} mục đã thanh toán từ quỹ`, {
      state: failed.length ? 'failed' : 'confirmed', primary: { label: 'Xem đặt chỗ', action: { type: 'nav', href: href(oid, 'book') } },
    }));
  if (failed.length && !done.length) throw new Error(failed[0]);
}

/**
 * "Nhờ AI đặt bàn" (like Grab Dine Out). No money moves: the group pays at the restaurant.
 * TODO(open): needs a MoMo for Business feature so restaurants can accept table bookings through MoMo. Mocked here.
 */
export async function reserveTable(oid: string, itemId: string) {
  const o = get().outings[oid];
  const it = o.itinerary.find((i) => i.id === itemId);
  if (!it) return;
  const n = o.memberIds.length;
  await tool(oid, `Đang liên hệ "${it.title}" để giữ bàn…`, () => sleep(1300));
  const code = `BAN${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  patchOuting(oid, (cur) => ({ itinerary: cur.itinerary.map((i) => (i.id === itemId ? { ...i, reservation: { code, partySize: n } } : i)) }));
  void agentSay(oid, `Quán đã xác nhận giữ bàn ${n} người lúc ${it.start}, ${formatDate(it.day)} cho "${it.title}". Mã giữ bàn ${code}. Không cần cọc, cả nhóm thanh toán tại quán (có thể trả bằng Quỹ Nhóm) nha.`);
  return code;
}

// ---------------- fund ----------------

/** Organiser tap (spec 8.2 create_fund). */
export async function createFundForOuting(oid: string) {
  const o = get().outings[oid];
  const fund = await groupFundService.create({ ownerId: o.organiserId, name: o.title, target: fundTarget(o), memberIds: o.memberIds, outingId: oid });
  patchOuting(oid, (cur) => ({ fundId: fund.id, status: atLeast(cur, 'funding') ? cur.status : 'funding' }));
  const share = fundSharePerPerson(get().outings[oid]);
  const { bookings, onTrip } = fundBreakdown(get().outings[oid]);
  for (const u of o.memberIds) {
    if (u !== o.organiserId) notificationService.push(u, { title: 'Quỹ nhóm mới', body: `Góp ${formatVND(share)} vào quỹ "${fund.name}" nha`, deepLink: href(oid, 'fund') });
  }
  void agentSay(oid,
    `Đã tạo Quỹ Nhóm "${fund.name}", mục tiêu ${formatVND(fund.target ?? 0)}` +
      (bookings ? ` (đặt chỗ qua MoMo ${formatVND(bookings)} + chi tiêu trong chuyến ${formatVND(onTrip)})` : '') +
      `, mỗi người góp ${formatVND(share)}. ${bookings ? 'Đủ tiền đặt chỗ là mình thanh toán bằng quỹ luôn. ' : ''}${t('fund.transparency')}`,
    fundCard(get().outings[oid]));
  return fund;
}

/** Runs only from ConfirmSheet ("Nạp quỹ"). */
export async function contributeToFund(oid: string, amount: VND) {
  const s = get();
  const o = s.outings[oid];
  if (!o.fundId) throw new Error('no fund');
  const me = s.currentUserId;
  await groupFundService.contribute(o.fundId, me, amount);
  systemNote(oid, `${nameOf(me)} đã góp ${formatVND(amount)} vào quỹ`);
  if (me !== o.organiserId) notificationService.push(o.organiserId, { title: 'Có người góp quỹ', body: `${nameOf(me)} vừa góp ${formatVND(amount)}`, deepLink: href(oid, 'fund') });
  const after = get().outings[oid];
  const due = pendingTotal(after);
  const bal = get().funds[after.fundId!].balance;
  if (due && bal >= due && bal - amount < due) {
    void agentSay(oid, `Quỹ đã đủ ${formatVND(due)} để thanh toán đặt chỗ. ${nameOf(after.organiserId)} xác nhận thanh toán bằng quỹ ở màn Đặt chỗ nha.`,
      card('booking', 'Sẵn sàng thanh toán đặt chỗ', `${pendingBookings(after).length} mục · ${formatVND(due)} từ Quỹ Nhóm`, { primary: { label: 'Thanh toán bằng quỹ', action: { type: 'nav', href: href(oid, 'book') } } }));
  }
}

function rateLimited(kind: string, oid: string, userIds: UserId[]): { send: UserId[]; skipped: UserId[] } {
  const now = Date.now();
  const r = get().reminders;
  const send = userIds.filter((u) => !r[`${kind}:${oid}:${u}`] || now - r[`${kind}:${oid}:${u}`] >= REMIND_WINDOW_MS);
  const skipped = userIds.filter((u) => !send.includes(u));
  useKeo.setState((s) => ({ reminders: { ...s.reminders, ...Object.fromEntries(send.map((u) => [`${kind}:${oid}:${u}`, now])) } }));
  return { send, skipped };
}

export function membersNotContributed(o: Outing, s: KeoState = get()): UserId[] {
  const paid = contributionsOf(s.fundTxs, o.fundId);
  const share = fundSharePerPerson(o);
  return o.memberIds.filter((u) => (paid[u] ?? 0) < share);
}

export async function remindFund(oid: string) {
  const o = get().outings[oid];
  if (!o.fundId) return { sent: 0, skipped: 0 };
  const { send, skipped } = rateLimited('fund', oid, membersNotContributed(o).filter((u) => u !== get().currentUserId));
  if (send.length) await groupFundService.remind(o.fundId, send);
  return { sent: send.length, skipped: skipped.length };
}

export function remindVotes(oid: string) {
  const s = get();
  const o = s.outings[oid];
  const voters = votersOf(s.availability, s.votes, oid);
  const { send, skipped } = rateLimited('vote', oid, o.memberIds.filter((u) => !voters.includes(u)));
  for (const u of send) notificationService.push(u, { title: 'Nhắc vote', body: t('remind.vote', { name: nameOf(u), title: o.title }), deepLink: href(oid, 'vote') });
  return { sent: send.length, skipped: skipped.length };
}

// ---------------- the outing itself ----------------

export function startOuting(oid: string) {
  patchOuting(oid, { status: 'ongoing' });
  void agentSay(oid, 'Chúc cả nhóm đi chơi vui! Có khoản nào phát sinh cứ nhắn mình kiểu "ăn tối 1tr2, Hà trả", mình ghi và chia giúp.');
}

export function finishOuting(oid: string) {
  patchOuting(oid, { status: 'settling' });
  const o = get().outings[oid];
  const split = outingSplit(o);
  void agentSay(oid, `Về tới nhà rồi ha! Tổng chi ${formatVND(split.total)}. Mình đã tính cách chia ít lượt chuyển nhất: ${split.transfers.length} lượt${split.leftover ? `, hoàn trước ${formatVND(split.leftover)} quỹ dư` : ''}.`,
    splitCard(o, `${split.transfers.length} lượt chuyển${split.leftover ? ` · hoàn quỹ ${formatVND(split.leftover)}` : ''}`));
}

export function addExpense(oid: string, e: Omit<Expense, 'id'>) {
  patchOuting(oid, (o) => ({ expenses: [...o.expenses, { id: uid('ex'), ...e }] }));
}

export function updateExpense(oid: string, id: string, patch: Partial<Expense>) {
  patchOuting(oid, (o) => ({ expenses: o.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
}

/** Runs only from ConfirmSheet ("Thanh toán bằng quỹ"). */
export async function payExpenseFromFund(oid: string, e: { label: string; amount: VND; category?: Expense['category'] }) {
  const s = get();
  const o = s.outings[oid];
  if (!o.fundId) throw new Error('no fund');
  await groupFundService.pay(o.fundId, s.currentUserId, e.amount, e.label);
  addExpense(oid, { label: e.label, amount: e.amount, paidBy: FUND_ID, sharedBy: 'all', category: e.category ?? guessExpenseCategory(e.label) });
}

export function addSampleExpenses(oid: string) {
  const o = get().outings[oid];
  const m = o.memberIds;
  const pick = (i: number) => m[Math.min(i, m.length - 1)];
  const samples: Omit<Expense, 'id'>[] = o.city === 'Đà Lạt'
    ? [
        { label: 'Lẩu gà lá é', amount: 1_200_000, paidBy: pick(2), sharedBy: 'all', category: 'an_uong' },
        { label: 'Cà phê view đồi', amount: 480_000, paidBy: pick(1), sharedBy: 'all', category: 'an_uong' },
        { label: 'Grab đi chợ đêm', amount: 210_000, paidBy: pick(3), sharedBy: 'all', category: 'di_chuyen' },
        { label: 'Ăn vặt chợ đêm', amount: 650_000, paidBy: o.organiserId, sharedBy: 'all', category: 'an_uong' },
      ]
    : [
        { label: 'Ăn tối', amount: 900_000, paidBy: pick(1), sharedBy: 'all', category: 'an_uong' },
        { label: 'Cà phê', amount: 240_000, paidBy: pick(2), sharedBy: 'all', category: 'an_uong' },
        { label: 'Grab về', amount: 120_000, paidBy: o.organiserId, sharedBy: 'all', category: 'di_chuyen' },
      ];
  for (const e of samples) addExpense(oid, e);
}

export function outingSplit(o: Outing, s: KeoState = get()): SplitResult {
  return computeSplit({ members: o.memberIds, expenses: o.expenses, contributions: contributionsOf(s.fundTxs, o.fundId) });
}

/** Runs only from ConfirmSheet: refunds leftover fund money, then requests the transfers. */
export async function sendPaymentRequests(oid: string) {
  const s = get();
  const o = s.outings[oid];
  const me = s.currentUserId;
  if (me !== o.organiserId) throw new Error('organiser only');
  if (s.requests.some((r) => r.outingId === oid)) return;
  const split = outingSplit(o, s);

  if (o.fundId && split.leftover > 0) {
    const fundId = o.fundId;
    await Promise.all(Object.entries(split.refunds).filter(([, v]) => v > 0).map(async ([u, amount]) => {
      await groupFundService.refund(fundId, me, u, amount, `Hoàn quỹ dư "${o.title}"`);
      useKeo.setState((st) => ({
        requests: [...st.requests, { requestId: uid('req'), outingId: oid, from: FUND_ID, to: u, amount, memo: 'Hoàn quỹ dư', status: 'paid', kind: 'refund' }],
      }));
    }));
  }
  if (o.fundId) {
    const f = get().funds[o.fundId];
    if (f && f.balance === 0) useKeo.setState((st) => ({ funds: { ...st.funds, [f.id]: { ...f, open: false } } }));
  }

  await Promise.all(split.transfers.map(async (tr) => {
    await transferService.requestPayment({ from: tr.from, to: tr.to, amount: tr.amount, memo: `Chia tiền "${o.title}"`, outingId: oid });
    notificationService.push(tr.from, { title: 'Yêu cầu thanh toán', body: `Bạn cần trả ${formatVND(tr.amount)} cho ${nameOf(tr.to)}`, deepLink: href(oid, 'split') });
  }));

  if (!split.transfers.length) {
    patchOuting(oid, { status: 'done' });
    void agentSay(oid, 'Không ai phải chuyển thêm. Kèo xong rồi, tổng kết đây nha!', recapCard(get().outings[oid]));
    return;
  }
  void agentSay(oid, `Đã gửi ${split.transfers.length} yêu cầu thanh toán${split.leftover ? ` và hoàn ${formatVND(split.leftover)} quỹ dư` : ''}. Mình sẽ báo khi mọi người trả xong.`,
    splitCard(o, `${split.transfers.length} yêu cầu đang chờ`));
}

/** Runs only from ConfirmSheet ("Trả ngay"). */
export async function payRequest(requestId: string) {
  const s = get();
  const r = s.requests.find((x) => x.requestId === requestId);
  if (!r) throw new Error('missing request');
  await transferService.pay(requestId, s.currentUserId);
  notificationService.push(r.to, { title: 'Đã nhận tiền', body: `${nameOf(r.from)} đã trả bạn ${formatVND(r.amount)}`, deepLink: href(r.outingId, 'split') });
  systemNote(r.outingId, `${nameOf(r.from)} đã trả ${formatVND(r.amount)} cho ${nameOf(r.to)}`);
  const left = get().requests.filter((x) => x.outingId === r.outingId && x.kind === 'debt' && x.status !== 'paid');
  if (!left.length) {
    patchOuting(r.outingId, { status: 'done' });
    void agentSay(r.outingId, 'Cả nhóm đã trả xong! Tổng kết đây nha.', recapCard(get().outings[r.outingId]));
  }
}

// ---------------- members / misc ----------------

export function joinWithName(oid: string, rawName: string): UserId {
  const name = rawName.trim().normalize('NFC');
  const s = get();
  const o = s.outings[oid];
  const existing = o.memberIds.find((u) => s.users[u]?.name.toLowerCase() === name.toLowerCase());
  let id = existing;
  if (!id) {
    id = uid('guest');
    const guest = { id, name, hasMoMo: false };
    useKeo.setState((st) => ({ users: { ...st.users, [guest.id]: guest } }));
    patchOuting(oid, (cur) => ({ memberIds: [...cur.memberIds, guest.id] }));
    systemNote(oid, `${name} vừa tham gia qua link mời`);
  }
  get().setCurrentUser(id);
  return id;
}

export function addMember(oid: string, userId: UserId) {
  patchOuting(oid, (o) => ({ memberIds: o.memberIds.includes(userId) ? o.memberIds : [...o.memberIds, userId] }));
  systemNote(oid, `Đã mời ${nameOf(userId)}`);
}

export function renameKeo(oid: string, title: string) {
  if (title.trim()) patchOuting(oid, { title: title.trim() });
}

export function cancelKeo(oid: string) {
  const o = get().outings[oid];
  if (o && !atLeast(o, 'ongoing')) {
    patchOuting(oid, { status: 'cancelled' });
    systemNote(oid, 'Kèo đã huỷ');
  }
}

export function stepOf(status: OutingStatus): number {
  switch (status) {
    case 'planned': return 1;
    case 'funding': return 2;
    case 'booked': return 3;
    case 'ongoing':
    case 'settling':
    case 'done': return 4;
    default: return 0;
  }
}

export function nextActionLabel(o: Outing, s: KeoState): string {
  switch (o.status) {
    case 'draft': return 'Đang trò chuyện với trợ lý';
    case 'inviting': return 'Mời bạn bè rồi mở bình chọn';
    case 'voting': {
      const n = o.memberIds.length - votersOf(s.availability, s.votes, o.id).length;
      return n ? `${n} người chưa vote` : 'Đủ phiếu, chốt kèo thôi';
    }
    case 'planned': return 'Chọn suất đặt chỗ & tạo quỹ';
    case 'funding': {
      const n = membersNotContributed(o, s).length;
      if (pendingBookings(o).length && o.fundId && (s.funds[o.fundId]?.balance ?? 0) >= pendingTotal(o)) return 'Đủ quỹ: thanh toán đặt chỗ';
      return n ? `${n} người chưa góp quỹ` : 'Quỹ đã đủ';
    }
    case 'booked': return 'Đã đặt xong, chờ ngày đi';
    case 'ongoing': return 'Đang đi chơi';
    case 'settling': {
      const n = s.requests.filter((r) => r.outingId === o.id && r.kind === 'debt' && r.status !== 'paid').length;
      return n ? `${n} khoản chưa trả` : 'Gửi yêu cầu thanh toán';
    }
    case 'done': return 'Xem tổng kết';
    default: return 'Đã huỷ';
  }
}
