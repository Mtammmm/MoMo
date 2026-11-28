import type { ExpenseCategory, UserId, VND } from './types';

const UNIT: Record<string, number> = {
  tr: 1e6, 'triệu': 1e6, trieu: 1e6,
  k: 1e3, 'nghìn': 1e3, 'ngàn': 1e3, nghin: 1e3,
};

/** "1tr2" → 1.200.000, "350k" → 350.000, "1.200.000" → 1.200.000, "120" → 120.000. */
export function parseAmount(raw: string): VND | null {
  const s = raw.normalize('NFC').toLowerCase().replace(/\s+/g, '').replace(/(đ|vnd|vnđ)$/, '');
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  const m = s.match(/^(\d+(?:[.,]\d+)?)(tr|triệu|trieu|k|nghìn|ngàn|nghin)?(\d*)$/);
  if (!m) return null;
  const base = Number(m[1].replace(',', '.'));
  if (!m[2]) {
    if (m[3]) return null;
    return base < 1000 ? Math.round(base * 1000) : Math.round(base);
  }
  const tail = m[3] ? Number(`0.${m[3]}`) : 0;
  return Math.round((base + tail) * UNIT[m[2]]);
}

const SELF = ['mình', 'tôi', 'tui', 'tớ', 'em', 'anh', 'chị'];
const EXPENSE_RE =
  /^(.+?)\s+(\d[\d.,]*\s*(?:tr|triệu|trieu|k|nghìn|ngàn|nghin)?\s*\d*)\s*(?:đ|vnd)?\s*,\s*(.+?)\s+trả\.?$/i;

/** Parses chat lines like "ăn tối 1tr2, Hà trả". Returns null when it is not an expense. */
export function parseExpenseMessage(
  text: string,
  people: { id: UserId; name: string }[],
  selfId: UserId,
): { label: string; amount: VND; paidBy: UserId } | null {
  const m = text.normalize('NFC').trim().match(EXPENSE_RE);
  if (!m) return null;
  const amount = parseAmount(m[2]);
  if (!amount) return null;
  const who = m[3].trim().toLowerCase();
  const paidBy = SELF.includes(who) ? selfId : people.find((p) => p.name.toLowerCase() === who)?.id;
  if (!paidBy) return null;
  const label = m[1].trim();
  return { label: label.charAt(0).toUpperCase() + label.slice(1), amount, paidBy };
}

export function guessExpenseCategory(label: string): ExpenseCategory {
  const l = label.toLowerCase();
  if (/ăn|lẩu|nướng|cà phê|cafe|trà|nước|bia|bánh|chè|cơm|phở|bún/.test(l)) return 'an_uong';
  if (/vé|phim|tour|vào cổng/.test(l)) return 've';
  if (/grab|xe|taxi|xăng|bus|be\b|gửi xe/.test(l)) return 'di_chuyen';
  return 'khac';
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function validDay(y: number, m: number, d: number) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Picks this year, or next year if the date is already past. */
function withYear(m: number, d: number, today: string): string | null {
  const y = Number(today.slice(0, 4));
  for (const year of [y, y + 1]) {
    if (validDay(year, m, d) && iso(year, m, d) >= today) return iso(year, m, d);
  }
  return null;
}

/**
 * Reads a date range from Vietnamese chat: "20-24/12", "từ 20 đến 24/12", "28/12 - 2/1", "27/12",
 * "cuối tuần này", "cuối tuần sau". Returns null when there is no date in the text.
 */
export function parseDateRange(text: string, today: string): { from: string; to: string } | null {
  const t = text.normalize('NFC').toLowerCase();
  let m = t.match(/(\d{1,2})\s*\/\s*(\d{1,2})\s*(?:-|–|đến|tới)\s*(\d{1,2})\s*\/\s*(\d{1,2})/);
  if (m) {
    const from = withYear(+m[2], +m[1], today);
    if (!from) return null;
    let to = withYear(+m[4], +m[3], from);
    if (!to) to = from;
    return { from, to };
  }
  m = t.match(/(\d{1,2})\s*(?:-|–|đến|tới)\s*(\d{1,2})\s*\/\s*(\d{1,2})/);
  if (m) {
    const from = withYear(+m[3], +m[1], today);
    const to = from ? withYear(+m[3], +m[2], from) : null;
    return from && to ? { from, to } : null;
  }
  m = t.match(/(?:^|\D)(\d{1,2})\s*\/\s*(\d{1,2})(?!\s*\/?\d)/);
  if (m) {
    const d = withYear(+m[2], +m[1], today);
    return d ? { from: d, to: d } : null;
  }
  const weekend = t.match(/cuối tuần\s*(này|sau|tới)?/);
  if (weekend) {
    const base = new Date(`${today}T00:00:00Z`);
    let add = (6 - base.getUTCDay() + 7) % 7; // days until Saturday
    if (weekend[1] === 'sau' || weekend[1] === 'tới') add += 7;
    const sat = new Date(base.getTime() + add * 86_400_000);
    const sun = new Date(sat.getTime() + 86_400_000);
    return { from: sat.toISOString().slice(0, 10), to: sun.toISOString().slice(0, 10) };
  }
  return null;
}

/** Destinations recognised anywhere in a message, any casing. Short/ambiguous names (Anh, Mỹ, Ý, Đức) need "đi …". */
const KNOWN_PLACES = [
  'Đà Lạt', 'Hà Nội', 'Đà Nẵng', 'Phú Quốc', 'Nha Trang', 'Vũng Tàu', 'Sa Pa', 'Sapa', 'Hội An', 'Huế', 'Hạ Long',
  'Quy Nhơn', 'Côn Đảo', 'Cần Thơ', 'Mũi Né', 'Phan Thiết', 'Ninh Bình', 'Hà Giang',
  'Ba Lan', 'Nhật Bản', 'Hàn Quốc', 'Thái Lan', 'Singapore', 'Trung Quốc', 'Đài Loan', 'Hồng Kông', 'Bangkok', 'Seoul',
  'Tokyo', 'Osaka', 'Paris', 'Bali', 'Kraków', 'Krakow', 'Warszawa', 'Châu Âu', 'Malaysia', 'Indonesia', 'Campuchia',
  'Philippines', 'Dubai', 'Úc', 'Lào',
].sort((a, b) => b.length - a.length);

const HCM = /^(sài gòn|hồ chí minh|tp\.?\s*hcm|thành phố|quận)/i;

/** "Ba Lan 2 người", "Đi Ba Lan", "tới Kraków", "đi Mỹ" → the place name (never HCMC). */
export function detectDestination(text: string): string | undefined {
  const t = text.normalize('NFC');
  const lower = t.toLowerCase();
  for (const place of KNOWN_PLACES) {
    const re = new RegExp(`(?<![\\p{L}])${place.toLowerCase().replace(/\./g, '\\.')}(?![\\p{L}])`, 'u');
    if (re.test(lower)) return place;
  }
  const m = t.match(/(?:^|[\s,.])(?:đi|tới|đến|qua|sang|ra|về)\s+((?:[A-ZĐÀ-Ỹ][\p{L}]*\s?){1,3})/iu);
  const name = m?.[1]?.trim();
  if (!name || HCM.test(name)) return undefined;
  // The "i" flag lets lowercase words through: keep only capitalised words as a place name.
  const words = name.split(/\s+/).filter((w) => /^[A-ZĐÀ-Ỹ]/u.test(w) && w !== w.toLowerCase());
  return words.length ? words.join(' ') : undefined;
}
