// Seed data (spec 7.6). Every person and number here is made up for the demo.
import type {
  AgentCard, AppNotification, Availability, Booking, ChatMsg, Fund, FundTx, Hold, Outing,
  PaymentRequest, PlaceOption, PlaceVote, User, UserId,
} from '@/domain/types';
import { computeSplit } from '@/domain/split';
import { formatVND } from '@/domain/format';

export interface SeedState {
  users: Record<UserId, User>;
  outings: Record<string, Outing>;
  places: Record<string, PlaceOption>;
  pollPlaces: Record<string, string[]>;
  availability: Availability[];
  votes: PlaceVote[];
  funds: Record<string, Fund>;
  fundTxs: FundTx[];
  holds: Record<string, Hold>;
  bookings: Record<string, Booking>;
  requests: PaymentRequest[];
  chats: Record<string, ChatMsg[]>;
  notifications: AppNotification[];
  /** `${kind}:${outingId}:${userId}` → last reminder time (ms), for the 12h rate limit. */
  reminders: Record<string, number>;
  currentUserId: UserId;
}

export const ORGANISER_ID = 'vy';
const ALL_CONFIRMED = { destination: true, members: true, budget: true, dates: true };

const USERS: User[] = [
  { id: 'vy', name: 'Vy', hasMoMo: true, phoneMasked: '090***1234' },
  { id: 'khoa', name: 'Khoa', hasMoMo: true },
  { id: 'ha', name: 'Hà', hasMoMo: false },
  { id: 'minh', name: 'Minh', hasMoMo: true },
  { id: 'lan', name: 'Lan', hasMoMo: true },
  { id: 'tu', name: 'Tú', hasMoMo: false },
];

const PLACES: PlaceOption[] = [
  { id: 'dl-caudat', name: 'Săn mây Cầu Đất', imageUrl: '', category: 'tour', estCostPerPerson: 450000, distanceKm: 25 },
  { id: 'dl-langbiang', name: 'Langbiang & Thung lũng Vàng', imageUrl: '', category: 'tour', estCostPerPerson: 380000, distanceKm: 12 },
  { id: 'dl-tuyenlam', name: 'Hồ Tuyền Lâm & đồi chè', imageUrl: '', category: 'tour', estCostPerPerson: 320000, distanceKm: 6 },
  { id: 'hcm-cgv', name: 'Xem phim CGV Vincom Đồng Khởi', imageUrl: '', category: 'cinema', estCostPerPerson: 150000, distanceKm: 3 },
  { id: 'hcm-lau', name: 'Lẩu nấm Quận 1', imageUrl: '', category: 'food', estCostPerPerson: 280000, distanceKm: 4 },
  { id: 'hcm-cafe', name: 'Cà phê sân vườn Quận 3', imageUrl: '', category: 'cafe', estCostPerPerson: 90000, distanceKm: 2 },
];

export const NEW_KEO_PLACES = ['hcm-cgv', 'hcm-lau', 'hcm-cafe'];

let seq = 0;
const msg = (role: ChatMsg['role'], text: string, at: string, card?: AgentCard): ChatMsg => ({
  id: `seed_${++seq}`, role, text, at, card,
});

export function buildSeed(): SeedState {
  seq = 0;
  const users = Object.fromEntries(USERS.map((u) => [u.id, u]));
  const places = Object.fromEntries(PLACES.map((p) => [p.id, p]));

  // ---- Outing A: Đà Lạt, voting, 4/6 voted ----
  const A: Outing = {
    id: 'dalat', title: 'Đà Lạt cuối năm', organiserId: 'vy',
    memberIds: ['vy', 'khoa', 'ha', 'minh', 'lan', 'tu'], status: 'voting',
    budgetPerPerson: 2_000_000, city: 'Đà Lạt',
    dateRange: { from: '2026-12-27', to: '2026-12-29' },
    preferences: ['không đi khuya'], itinerary: [], expenses: [],
    createdAt: '2026-11-25T08:00:00.000Z',
    confirmed: ALL_CONFIRMED,
  };
  const availability: Availability[] = [
    { outingId: A.id, userId: 'vy', slots: [{ date: '2026-12-27', part: 'sang' }, { date: '2026-12-27', part: 'chieu' }, { date: '2026-12-28', part: 'sang' }] },
    { outingId: A.id, userId: 'khoa', slots: [{ date: '2026-12-27', part: 'sang' }, { date: '2026-12-28', part: 'chieu' }] },
    { outingId: A.id, userId: 'minh', slots: [{ date: '2026-12-27', part: 'sang' }, { date: '2026-12-27', part: 'toi' }] },
    { outingId: A.id, userId: 'lan', slots: [{ date: '2026-12-27', part: 'chieu' }, { date: '2026-12-28', part: 'sang' }] },
  ];
  const votes: PlaceVote[] = [
    { outingId: A.id, userId: 'vy', placeId: 'dl-caudat' },
    { outingId: A.id, userId: 'khoa', placeId: 'dl-caudat' },
    { outingId: A.id, userId: 'minh', placeId: 'dl-langbiang' },
    { outingId: A.id, userId: 'lan', placeId: 'dl-caudat' },
  ];

  // ---- Outing B: phim + lẩu, settling, one overdue ----
  const B: Outing = {
    id: 'phim-lau', title: 'Xem phim + lẩu tối thứ 7', organiserId: 'vy',
    memberIds: ['vy', 'khoa', 'ha', 'minh', 'lan'], status: 'settling',
    budgetPerPerson: 350_000, city: 'TP.HCM',
    dateRange: { from: '2026-11-21', to: '2026-11-21' }, preferences: [],
    lockedSlot: { date: '2026-11-21', part: 'toi' }, lockedPlaceId: 'hcm-cgv',
    itinerary: [
      { id: 'b-it1', day: '2026-11-21', start: '18:30', title: 'Xem phim CGV Vincom Đồng Khởi', category: 'cinema', placeId: 'hcm-cgv', estCostPerPerson: 110000, bookable: true, bookingId: 'bk_b1' },
      { id: 'b-it2', day: '2026-11-21', start: '21:00', title: 'Lẩu nấm Quận 1', category: 'food', estCostPerPerson: 180000, bookable: false },
    ],
    expenses: [
      { id: 'b-e1', label: 'Vé xem phim CGV', amount: 550000, paidBy: 'vy', sharedBy: 'all', category: 've' },
      { id: 'b-e2', label: 'Lẩu nấm', amount: 900000, paidBy: 'ha', sharedBy: 'all', category: 'an_uong' },
      { id: 'b-e3', label: 'Trà sữa', amount: 150000, paidBy: 'khoa', sharedBy: 'all', category: 'an_uong' },
      { id: 'b-e4', label: 'Grab về', amount: 180000, paidBy: 'minh', sharedBy: 'all', category: 'di_chuyen' },
    ],
    createdAt: '2026-11-15T08:00:00.000Z',
    confirmed: ALL_CONFIRMED,
  };
  const splitB = computeSplit({ members: B.memberIds, expenses: B.expenses });
  const reqB: PaymentRequest[] = splitB.transfers.map((tr, i, arr) => ({
    requestId: `req_b${i}`, outingId: B.id, from: tr.from, to: tr.to, amount: tr.amount,
    memo: `Chia tiền "${B.title}"`, kind: 'debt',
    status: i === 0 ? 'paid' : i === arr.length - 1 ? 'overdue' : 'pending',
    txId: i === 0 ? 'tx_b0' : undefined,
  }));
  const overdue = reqB[reqB.length - 1];

  // ---- Outing C: cà phê họp lớp, done ----
  const C: Outing = {
    id: 'cafe-lop', title: 'Cà phê họp lớp', organiserId: 'vy',
    memberIds: ['vy', 'khoa', 'lan', 'tu'], status: 'done',
    budgetPerPerson: 150_000, city: 'TP.HCM',
    dateRange: { from: '2026-11-15', to: '2026-11-15' }, preferences: [],
    lockedSlot: { date: '2026-11-15', part: 'chieu' }, lockedPlaceId: 'hcm-cafe',
    itinerary: [{ id: 'c-it1', day: '2026-11-15', start: '15:00', title: 'Cà phê sân vườn Quận 3', category: 'cafe', placeId: 'hcm-cafe', estCostPerPerson: 90000, bookable: false }],
    expenses: [
      { id: 'c-e1', label: 'Cà phê', amount: 420000, paidBy: 'vy', sharedBy: 'all', category: 'an_uong' },
      { id: 'c-e2', label: 'Bánh ngọt', amount: 180000, paidBy: 'lan', sharedBy: 'all', category: 'an_uong' },
    ],
    createdAt: '2026-11-10T08:00:00.000Z',
    confirmed: ALL_CONFIRMED,
  };
  const reqC: PaymentRequest[] = computeSplit({ members: C.memberIds, expenses: C.expenses }).transfers.map((tr, i) => ({
    requestId: `req_c${i}`, outingId: C.id, from: tr.from, to: tr.to, amount: tr.amount,
    memo: `Chia tiền "${C.title}"`, kind: 'debt', status: 'paid', txId: `tx_c${i}`,
  }));

  // An unrelated open fund owned by Vy, so the "≤ 2 funds" limit can be shown.
  const funds: Record<string, Fund> = {
    fund_vt: { id: 'fund_vt', name: 'Quỹ đi Vũng Tàu', ownerId: 'vy', memberIds: ['vy', 'khoa', 'lan'], target: 1_500_000, balance: 600_000, open: true },
  };
  const fundTxs: FundTx[] = [
    { id: 'tx_vt1', fundId: 'fund_vt', kind: 'contribute', userId: 'khoa', amount: 300_000, memo: 'Nạp quỹ', at: '2026-11-02T10:00:00.000Z' },
    { id: 'tx_vt2', fundId: 'fund_vt', kind: 'contribute', userId: 'lan', amount: 300_000, memo: 'Nạp quỹ', at: '2026-11-03T10:00:00.000Z' },
  ];

  const bookings: Record<string, Booking> = {
    bk_b1: { bookingId: 'bk_b1', code: 'MMB7K2Q1', optionId: 'cin-1', outingId: B.id, itemId: 'b-it1', total: 550000, payerId: 'vy', source: 'wallet' },
  };

  const chats: Record<string, ChatMsg[]> = {
    [A.id]: [
      msg('agent', 'Chào Vy! Hội mình định đi đâu, mấy người, tầm bao nhiêu tiền một người? Cứ nói tự nhiên nha.', '2026-11-25T08:00:00.000Z'),
      msg('user', 'Đà Lạt cuối năm, 6 đứa, tầm 2 triệu một người. Đừng đi khuya quá nha', '2026-11-25T08:01:00.000Z'),
      msg('agent', 'Ok! Mình ghi nhận: Đà Lạt, 6 người, ngân sách 2.000.000đ/người, 27–29/12, không đi khuya. Link mời đã gửi cho cả nhóm.', '2026-11-25T08:01:10.000Z',
        { kind: 'invite', title: 'Đã mời 5 người', body: 'Khoa, Hà, Minh, Lan, Tú', state: 'confirmed', primary: { label: 'Mời thêm', action: { type: 'invite' } } }),
      msg('agent', 'Mình đề xuất 3 hoạt động chính và mở bình chọn giờ rảnh 27–29/12:\n• Săn mây Cầu Đất · dự kiến 450.000đ/người\n• Langbiang & Thung lũng Vàng · dự kiến 380.000đ/người\n• Hồ Tuyền Lâm & đồi chè · dự kiến 320.000đ/người', '2026-11-25T08:02:00.000Z',
        { kind: 'poll', title: 'Bình chọn giờ & chỗ', body: 'Mọi người chọn buổi rảnh và chỗ muốn đi.', state: 'default', primary: { label: 'Vote ngay', action: { type: 'nav', href: `/keo/${A.id}/vote` } } }),
      msg('system', '4/6 người đã vote · còn Hà, Tú', '2026-11-27T12:00:00.000Z'),
    ],
    [B.id]: [
      msg('agent', 'Tối thứ 7 vui ghê! Mình đã chia tiền: tổng 1.780.000đ, mỗi người 356.000đ.', '2026-11-22T02:00:00.000Z',
        { kind: 'split', title: 'Chia tiền', body: `${reqB.length} khoản chuyển · 1 khoản đã trả`, state: 'default', primary: { label: 'Xem chia tiền', action: { type: 'nav', href: `/keo/${B.id}/split` } } }),
      msg('system', `${users[overdue.from].name} quá hạn trả ${formatVND(overdue.amount)} cho ${users[overdue.to].name}`, '2026-11-26T02:00:00.000Z'),
    ],
    [C.id]: [
      msg('agent', 'Cả nhóm đã trả xong. Tổng kết buổi cà phê đây nha!', '2026-11-16T02:00:00.000Z',
        { kind: 'recap', title: 'Tổng kết', body: 'Tổng chi 600.000đ · 150.000đ/người', state: 'confirmed', primary: { label: 'Xem tổng kết', action: { type: 'nav', href: `/keo/${C.id}/recap` } } }),
    ],
  };

  return {
    users,
    outings: { [A.id]: A, [B.id]: B, [C.id]: C },
    places,
    pollPlaces: { [A.id]: ['dl-caudat', 'dl-langbiang', 'dl-tuyenlam'], [B.id]: ['hcm-cgv', 'hcm-lau'], [C.id]: ['hcm-cafe'] },
    availability,
    votes,
    funds,
    fundTxs,
    holds: {},
    bookings,
    requests: [...reqB, ...reqC],
    chats,
    notifications: [],
    reminders: {},
    currentUserId: ORGANISER_ID,
  };
}
