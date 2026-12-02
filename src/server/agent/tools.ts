import 'server-only';
import type { Category } from '@/domain/types';
import { catalog, isHCM, transportOptions } from '@/mocks/catalog';
import { daysBetween } from '@/lib/util';
import { computeSplit } from '@/domain/split';
import { estPerPerson } from '@/domain/budget';
import { parseAmount, parseDateRange } from '@/domain/parse';
import { webSearch, type LlmTool, type WebSource } from '@/server/llm';
import { suggestPlaces } from '@/server/places';
import { AgentAction, type AgentRequest } from './schemas';
import { INFO_LABEL, missingInfo } from '@/domain/steps';

const CATEGORIES: Category[] = ['cinema', 'food', 'cafe', 'tour', 'flight', 'bus', 'train', 'hotel', 'other'];
const obj = (properties: Record<string, unknown> = {}, required: string[] = []) => ({ type: 'object', properties, required });

/** Tools the model sees (spec 8.2). None of them completes a payment. */
export const TOOLS: LlmTool[] = [
  // ---- read-only, answered on the server ----
  { name: 'search_booking', description: 'Tìm thứ đặt được qua tiện ích có sẵn của MoMo (vé máy bay, tàu hoả, xe khách, khách sạn, vé phim, tour) cho điểm đến của kèo. Chỉ những gì có ở đây mới là "đặt được trên MoMo".',
    parameters: obj({ category: { type: 'string', enum: CATEGORIES }, maxPricePerPerson: { type: 'integer' } }, ['category']) },
  { name: 'tally_votes', description: 'Đếm phiếu bình chọn: ai đã vote, buổi và chỗ đang dẫn đầu, đã đủ 60% để chốt chưa.', parameters: obj() },
  { name: 'compute_split', description: 'Tính chia tiền bằng code (không tự tính): tổng chi, phần mỗi người, ai trả ai.', parameters: obj() },
  { name: 'suggest_places', description: 'Lấy nhanh 3 chỗ đáng đi ở điểm đến của kèo (danh sách soạn sẵn hoặc Wikivoyage), kèm chi phí tham khảo nếu có. Dùng trước web_search khi cần gợi ý chỗ cho bình chọn.',
    parameters: obj() },
  { name: 'web_search', description: 'Tra cứu internet (Google) cho thông tin ngoài dữ liệu MoMo: điểm đến, địa điểm, giá tham khảo, giờ mở cửa, thời tiết, visa… Kết quả chỉ là tham khảo, không đặt được trên MoMo.',
    parameters: obj({ query: { type: 'string', description: 'Câu tra cứu cụ thể, có tên nơi chốn' } }, ['query']) },
  { name: 'budget_check', description: 'Tổng dự kiến mỗi người của lịch trình so với ngân sách.', parameters: obj() },

  // ---- actions, performed by the app after the reply ----
  { name: 'update_outing', description: 'Ghi/sửa thông tin kèo: tên kèo ngắn, điểm đến (city, ví dụ "Kraków, Ba Lan"), ngày đi/về (YYYY-MM-DD), ngân sách mỗi người (số nguyên đồng), số người (2–6), sở thích. Dùng được tới trước khi chốt kèo.',
    parameters: obj({ title: { type: 'string' }, city: { type: 'string' }, dateFrom: { type: 'string' }, dateTo: { type: 'string' }, budgetPerPerson: { type: 'integer' }, memberCount: { type: 'integer' }, preferences: { type: 'array', items: { type: 'string' } } }) },
  { name: 'set_poll_places', description: 'Thay các lựa chọn để cả nhóm bình chọn (2–4 chỗ), thường lấy từ web_search. estCostPerPerson là chi phí dự kiến mỗi người cho riêng hoạt động đó (vé vào cửa, ăn uống tại chỗ), bằng đồng, số nguyên; KHÔNG gồm vé máy bay hay khách sạn (đặt riêng qua MoMo). Phiếu cũ sẽ bị xoá. Dùng được tới trước khi chốt kèo.',
    parameters: obj({ places: { type: 'array', items: obj({ name: { type: 'string' }, category: { type: 'string', enum: CATEGORIES }, estCostPerPerson: { type: 'integer' }, note: { type: 'string' } }, ['name', 'category', 'estCostPerPerson']) } }, ['places']) },
  { name: 'choose_option', description: 'Ghi lựa chọn phương tiện (slot transport) hoặc chỗ ở (slot hotel) khi người tạo kèo nói rõ chọn cái nào. optionId lấy từ search_booking (category flight/bus/train hoặc hotel), hoặc "self" nếu tự túc. Chỉ ghi lựa chọn, chưa đặt, chưa trả tiền.',
    parameters: obj({ slot: { type: 'string', enum: ['transport', 'hotel'] }, optionId: { type: 'string' } }, ['slot', 'optionId']) },
  { name: 'show_invite', description: 'Hiện thẻ mời bạn bè (link vote không cần đăng nhập).', parameters: obj() },
  { name: 'open_poll', description: 'Mở bình chọn giờ rảnh và chỗ đi cho cả nhóm. Dùng khi đã có thông tin kèo và người tạo kèo muốn mở bình chọn.', parameters: obj() },
  { name: 'suggest_lock', description: 'Đề xuất chốt kèo theo phiếu dẫn đầu. Người tạo kèo phải tự bấm xác nhận.', parameters: obj() },
  { name: 'make_cheaper', description: 'Tìm phương án rẻ hơn cho lịch trình (code tự chọn suất rẻ nhất).', parameters: obj() },
  { name: 'add_cafe', description: 'Thêm một quán cà phê vào lịch trình.', parameters: obj() },
  { name: 'add_expense', description: 'Ghi một khoản chi phát sinh, ví dụ "ăn tối 1tr2, Hà trả". amountText giữ nguyên cách người dùng viết số tiền; code sẽ đọc số.',
    parameters: obj({ label: { type: 'string' }, amountText: { type: 'string' }, paidById: { type: 'string', description: 'id thành viên đã trả' } }, ['label', 'amountText', 'paidById']) },
  { name: 'send_reminders', description: 'Nhắc người chưa vote hoặc chưa góp quỹ (giới hạn 1 lần/người/12 giờ).', parameters: obj({ kind: { type: 'string', enum: ['vote', 'fund'] } }, ['kind']) },
  { name: 'show_card', description: 'Gắn thẻ mở một màn hình: vote, plan (lịch trình), book (đặt chỗ), fund (quỹ), split (chia tiền), recap (tổng kết).',
    parameters: obj({ screen: { type: 'string', enum: ['vote', 'plan', 'book', 'fund', 'split', 'recap'] } }, ['screen']) },
];

const ACTION_STATUS: Partial<Record<AgentAction['type'], AgentRequest['outing']['status'][]>> = {
  update_outing: ['draft', 'inviting', 'voting'],
  set_poll_places: ['draft', 'inviting', 'voting'],
  choose_option: ['inviting'],
  show_invite: ['draft', 'inviting', 'voting'],
  open_poll: ['draft', 'inviting'],
  suggest_lock: ['voting'],
  make_cheaper: ['planned', 'funding'],
  add_cafe: ['planned'],
  add_expense: ['booked', 'funding', 'ongoing', 'settling'],
};

/** Builds the tool executor for one request. Queued actions are validated before the app sees them (spec 8.3 rule 2). */
export function makeExecutor(req: AgentRequest) {
  const actions: AgentAction[] = [];
  const sources: WebSource[] = [];
  // Basics confirmed so far, including what update_outing records earlier in this same turn.
  const confirmed = { ...req.outing.confirmed };
  let city = req.outing.city;
  let hasPlaces = req.pollPlaces.length > 0;
  const o = req.outing;
  const memberIds = new Set(req.members.map((m) => m.id));

  async function execute(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    switch (name) {
      case 'search_booking': {
        const category = String(args.category) as Category;
        const max = typeof args.maxPricePerPerson === 'number' ? args.maxPricePerPerson : undefined;
        const nights = Math.max(1, daysBetween(o.dateRange.from, o.dateRange.to).length - 1);
        const options = catalog(category, o.city, nights).filter((x) => x.seatsLeft >= req.members.length && (max === undefined || x.pricePerPerson <= max))
          .sort((a, b) => a.pricePerPerson - b.pricePerPerson)
          .slice(0, 5)
          .map((x) => ({ optionId: x.id, title: x.title, time: x.time, pricePerPerson: x.pricePerPerson, seatsLeft: x.seatsLeft }));
        return { city: o.city, partySize: req.members.length, options, note: options.length ? 'Chỉ dùng đúng các giá/giờ này.' : 'Không có suất phù hợp.' };
      }
      case 'tally_votes': {
        const voted = req.members.filter((m) => m.voted);
        const topSlot = [...req.slotVotes].sort((a, b) => b.count - a.count)[0];
        const topPlace = [...req.pollPlaces].sort((a, b) => b.votes - a.votes || a.estCostPerPerson - b.estCostPerPerson)[0];
        return {
          voted: voted.map((m) => m.name), notVoted: req.members.filter((m) => !m.voted).map((m) => m.name),
          total: req.members.length, quorumReached: voted.length / req.members.length >= 0.6,
          leadingSlot: topSlot ?? null, leadingPlace: topPlace ? { name: topPlace.name, votes: topPlace.votes } : null,
        };
      }
      case 'compute_split': {
        const contributions = Object.fromEntries(req.members.map((m) => [m.id, m.contributed]));
        const r = computeSplit({
          members: req.members.map((m) => m.id),
          expenses: o.expenses.map((e, i) => ({ id: String(i), ...e })),
          contributions,
        });
        const nameOf = (id: string) => req.members.find((m) => m.id === id)?.name ?? (id === 'fund' ? 'Quỹ nhóm' : id);
        return {
          total: r.total, sharePerPerson: Object.fromEntries(Object.entries(r.shares).map(([k, v]) => [nameOf(k), v])),
          leftoverFundRefund: r.leftover, transfers: r.transfers.map((t) => ({ from: nameOf(t.from), to: nameOf(t.to), amount: t.amount })),
        };
      }
      case 'suggest_places': {
        try {
          const places = await suggestPlaces(city);
          for (const p of places) if (p.url && !sources.some((x) => x.url === p.url)) sources.push({ title: `${p.name} (Wikivoyage)`, url: p.url });
          return places.length
            ? { ok: true, places: places.map((p) => ({ name: p.name, category: p.category, estCostPerPerson: p.estCostPerPerson, note: p.note })), note: 'Dùng set_poll_places với các chỗ này (estCostPerPerson = 0 nghĩa là chưa có giá).' }
            : { ok: false, error: 'Không có gợi ý sẵn, thử web_search.' };
        } catch {
          return { ok: false, error: 'Không lấy được gợi ý, thử web_search.' };
        }
      }
      case 'web_search': {
        const query = String(args.query ?? '').slice(0, 200);
        if (!query) return { ok: false, error: 'Thiếu câu tra cứu.' };
        try {
          const r = await webSearch(query);
          for (const src of r.sources) if (!sources.some((x) => x.url === src.url)) sources.push(src);
          return { ok: true, summary: r.summary || 'Không tìm thấy thông tin.', note: 'Thông tin internet chỉ để tham khảo, nói rõ là "dự kiến"/"tham khảo".' };
        } catch (e) {
          console.warn('[agent] web_search failed:', ((e as Error).message ?? '').slice(0, 200));
          return { ok: false, error: 'Không tra cứu được lúc này. Nói thật với người dùng.' };
        }
      }
      case 'budget_check': {
        const items = o.itinerary.map((i) => ({ ...i, id: '' }));
        const est = estPerPerson(items);
        return { estPerPerson: est, budgetPerPerson: o.budgetPerPerson, overBy: Math.max(0, est - o.budgetPerPerson) };
      }
    }

    // ---- actions: validate, then queue ----
    let raw: Record<string, unknown> = { type: name, ...args };
    if (name === 'update_outing') {
      // Values the app filled in as defaults are not facts the user gave (spec 6: never assume).
      const msg = req.message.toLowerCase();
      const saidMoney = /\d\s*(k|tr|triệu|nghìn|ngàn|đ|vnd)|\d{4,}/.test(msg);
      const c = req.outing.confirmed;
      if (!c.budget && !saidMoney) delete raw.budgetPerPerson;
      if (!c.dates && args.dateFrom === req.outing.dateRange.from && args.dateTo === req.outing.dateRange.to && !parseDateRange(req.message, new Date().toISOString().slice(0, 10))) {
        delete raw.dateFrom;
        delete raw.dateTo;
      }
      if (!c.members && args.memberCount === req.members.length && !/\d/.test(msg)) delete raw.memberCount;
    }
    if (name === 'add_expense') {
      const amount = parseAmount(String(args.amountText ?? ''));
      if (!amount) return { ok: false, error: 'Không đọc được số tiền. Hỏi lại người dùng.' };
      if (!memberIds.has(String(args.paidById))) return { ok: false, error: `paidById phải là một trong: ${[...memberIds].join(', ')}` };
      raw = { type: name, label: args.label, amount, paidById: args.paidById };
    }
    const parsed = AgentAction.safeParse(raw);
    if (!parsed.success) return { ok: false, error: 'Tham số không hợp lệ, bỏ qua.' };
    const allowed = ACTION_STATUS[parsed.data.type];
    if (allowed && !allowed.includes(o.status)) return { ok: false, error: `Không làm được ở bước "${o.status}".` };
    if (parsed.data.type === 'suggest_lock' && req.me !== o.organiserId) return { ok: false, error: 'Chỉ người tạo kèo mới chốt được.' };
    // Step gates (spec 4.2): no searching for poll places or opening the poll before the basics are known.
    const a = parsed.data;
    if (a.type === 'set_poll_places' || a.type === 'open_poll' || a.type === 'show_invite') {
      const missing = missingInfo(confirmed);
      if (missing.length) {
        return { ok: false, error: `Chưa làm được: còn thiếu ${missing.map((k) => INFO_LABEL[k]).join(', ')}. Hỏi người dùng trước.` };
      }
    }
    // Transport and stay come before places, also when the info was completed earlier in this same turn.
    const planningOpen = req.outing.nextPlanSlot || (!isHCM(city) && !req.outing.choices.transport);
    if ((a.type === 'open_poll' || a.type === 'set_poll_places') && planningOpen && !actions.some((x) => x.type === 'choose_option')) {
      return { ok: false, error: `Chưa tới bước chọn chỗ đi chơi: cần chọn ${req.outing.nextPlanSlot === 'transport' ? 'phương tiện' : 'chỗ ở'} trước (app đang hiện thẻ lựa chọn).` };
    }
    if (a.type === 'choose_option' && a.optionId !== 'self') {
      const nights = Math.max(1, daysBetween(req.outing.dateRange.from, req.outing.dateRange.to).length - 1);
      const pool = a.slot === 'transport' ? transportOptions(city) : catalog('hotel', city, nights);
      if (!pool.some((x) => x.id === a.optionId)) return { ok: false, error: 'optionId không có trong danh mục MoMo. Dùng search_booking để lấy id đúng.' };
    }
    if (a.type === 'open_poll' && !hasPlaces && !/tp\.?\s*hcm|hồ chí minh|sài gòn|đà lạt/i.test(city)) {
      return { ok: false, error: 'Chưa có lựa chọn chỗ đi cho điểm đến này. Dùng web_search rồi set_poll_places trước.' };
    }
    if (a.type === 'update_outing') {
      if (a.city) { confirmed.destination = true; city = a.city; }
      if (a.memberCount) confirmed.members = true;
      if (a.budgetPerPerson) confirmed.budget = true;
      if (a.dateFrom) confirmed.dates = true;
      const merged = actions.find((x) => x.type === 'update_outing');
      if (merged) { Object.assign(merged, a); return { ok: true, note: 'Đã gộp vào cập nhật trước.' }; }
    }
    if (a.type === 'set_poll_places') hasPlaces = true;
    if (actions.some((x) => x.type === a.type && a.type !== 'add_expense')) return { ok: true, note: 'Đã ghi nhận trước đó.' };
    actions.push(a);
    if (a.type === 'update_outing') {
      const missing = missingInfo(confirmed);
      const known = Object.entries(confirmed).filter(([, v]) => v).map(([k]) => INFO_LABEL[k as keyof typeof INFO_LABEL]);
      const destinationChanged = Boolean(a.city) && a.city !== req.outing.city && ['inviting', 'voting'].includes(req.outing.status);
      if (destinationChanged && !missing.length) {
        return {
          ok: true,
          note: `Điểm đến đã đổi. App tự quay lại bước CHỌN PHƯƠNG TIỆN và hiện thẻ lựa chọn ngay sau câu trả lời (bình chọn cũ bị huỷ). Đã biết: ${known.join(', ')} — KHÔNG hỏi lại. Trả lời ngắn: xin lỗi/xác nhận điểm đến mới và mời chọn phương tiện.`,
        };
      }
      const next = missing.length
        ? `Hỏi người dùng phần còn thiếu. Đã biết: ${known.join(', ') || 'chưa có gì'} — không hỏi lại phần này.`
        : !isHCM(city)
          ? 'Đã đủ thông tin. Bước tiếp theo là CHỌN PHƯƠNG TIỆN: app tự hiện thẻ lựa chọn ngay sau câu trả lời. Chỉ xác nhận thông tin trong 1–2 câu; KHÔNG gợi ý chỗ chơi, KHÔNG mời vote.'
          : 'Đã đủ thông tin: app sẽ gợi ý chỗ đi chơi và mở bình chọn.';
      return { ok: true, stillMissing: missing.map((k) => INFO_LABEL[k]), note: next };
    }
    return { ok: true, note: 'App sẽ thực hiện ngay sau câu trả lời của bạn.' };
  }

  return { execute, actions, sources };
}
