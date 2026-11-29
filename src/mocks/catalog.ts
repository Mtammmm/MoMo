// What "MoMo can book" in the prototype (spec 7.2). Shared by the browser mock service and the server agent tools.
// Places found on the internet are suggestions only; anything bookable must come from here.
// All prices are mock data.
import bookingData from './data/booking.json';
import type { BookingOptionRecord, Category } from '@/domain/types';

const STATIC = bookingData as unknown as BookingOptionRecord[];

export const isHCM = (city: string) => /tp\.?\s*hcm|hồ chí minh|sài gòn|saigon/i.test(city);

const key = (city: string) => city.toLowerCase().split(',')[0].trim();
const short = (city: string) => city.split(',')[0].trim();
const round10k = (n: number) => Math.round(n / 10_000) * 10_000;

function slug(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// ---------- transport (MoMo Travel: vé máy bay, xe khách, tàu hoả) ----------

/** Round-trip airfare per person by destination (mock). */
const DOMESTIC_FLIGHT: Record<string, number> = {
  'hà nội': 2_900_000, 'đà nẵng': 2_300_000, 'phú quốc': 2_500_000, 'nha trang': 2_100_000, 'đà lạt': 1_980_000,
  'huế': 2_400_000, 'hải phòng': 2_800_000, 'quy nhơn': 2_200_000, 'côn đảo': 4_400_000, 'hội an': 2_300_000,
};
const REGION_FLIGHT: [RegExp, number][] = [
  [/thái lan|bangkok|singapore|malaysia|kuala|indonesia|bali|campuchia|lào|philippines/i, 3_900_000],
  [/hàn quốc|seoul|busan|nhật|tokyo|osaka|đài loan|hồng kông|trung quốc|bắc kinh|thượng hải/i, 7_800_000],
  [/úc|sydney|melbourne|new zealand|ấn độ|dubai/i, 12_500_000],
];
const LONG_HAUL = 19_500_000; // Europe, Americas, …

/** One-way coach fare per person (mock). Đà Lạt coaches come from booking.json. */
const BUS: Record<string, number> = {
  'vũng tàu': 180_000, 'nha trang': 350_000, 'phan thiết': 200_000, 'mũi né': 220_000, 'cần thơ': 170_000, 'hội an': 650_000, 'đà nẵng': 650_000,
};
/** One-way train fare per person (mock). */
const TRAIN: Record<string, number> = {
  'hà nội': 1_300_000, 'đà nẵng': 950_000, 'huế': 1_000_000, 'nha trang': 450_000, 'phan thiết': 250_000, 'quy nhơn': 700_000,
};

function flightOptions(city: string): BookingOptionRecord[] {
  if (!city || isHCM(city)) return [];
  const domestic = DOMESTIC_FLIGHT[key(city)];
  const base = domestic ?? REGION_FLIGHT.find(([re]) => re.test(city))?.[1] ?? LONG_HAUL;
  const carriers: [string, string, number, string][] = domestic === undefined
    ? [['Vietnam Airlines', '23:45', 1.12, ''], ['Qatar Airways', '20:10', 1, ' · 1 điểm dừng'], ['Turkish Airlines', '22:30', 0.94, ' · 1 điểm dừng']]
    : [['Vietnam Airlines', '07:00', 1.15, ''], ['Vietjet Air', '06:15', 0.82, ''], ['Bamboo Airways', '09:30', 0.95, '']];
  return carriers.map(([name, time, k, note], i) => ({
    id: `fl-${slug(city)}-${i + 1}`, category: 'flight' as Category, city,
    title: `${name} · khứ hồi TP.HCM ⇄ ${short(city)}${note}`, time,
    pricePerPerson: round10k(base * k), seatsLeft: 9 + i * 5, imageUrl: '',
  }));
}

function busOptions(city: string): BookingOptionRecord[] {
  const price = BUS[key(city)];
  if (!price) return STATIC.filter((o) => o.category === 'bus' && o.city === city);
  return [['Phương Trang · giường nằm', '06:00', 1], ['Limousine 9 chỗ', '07:30', 1.4]].map(([name, time, k], i) => ({
    id: `bus-${slug(city)}-${i + 1}`, category: 'bus' as Category, city,
    title: `${name} · TP.HCM → ${short(city)}`, time: time as string,
    pricePerPerson: round10k(price * (k as number)), seatsLeft: 12 + i * 4, imageUrl: '',
  }));
}

function trainOptions(city: string): BookingOptionRecord[] {
  const price = TRAIN[key(city)];
  if (!price) return [];
  return [['Tàu SE · giường nằm khoang 4', '19:30', 1], ['Tàu SE · ghế mềm điều hoà', '08:00', 0.7]].map(([name, time, k], i) => ({
    id: `train-${slug(city)}-${i + 1}`, category: 'train' as Category, city,
    title: `${name} · Sài Gòn → ${short(city)}`, time: time as string,
    pricePerPerson: round10k(price * (k as number)), seatsLeft: 20, imageUrl: '',
  }));
}

// ---------- hotels ----------
// TODO(open): confirm MoMo still sells hotel stays (spec section 1). Kept because the user asked for a hotel step.

/** Per person per night, sharing a room (mock). */
function nightlyBase(city: string): number {
  if (DOMESTIC_FLIGHT[key(city)] !== undefined || BUS[key(city)] || TRAIN[key(city)] || /đà lạt|sa ?pa|vũng tàu|hạ long|ninh bình|hà giang|mũi né/i.test(city)) return 300_000;
  if (REGION_FLIGHT[0][0].test(city)) return 700_000;
  if (REGION_FLIGHT[1][0].test(city)) return 1_100_000;
  if (REGION_FLIGHT[2][0].test(city)) return 1_400_000;
  return 1_600_000;
}

function hotelOptions(city: string, nights: number): BookingOptionRecord[] {
  if (!city || isHCM(city)) return [];
  const n = Math.max(1, nights);
  const base = nightlyBase(city);
  const tiers: [string, number, number][] = [['Homestay trung tâm', 0.6, 4], ['Khách sạn 3★', 1, 8], ['Khách sạn 4★ có hồ bơi', 1.8, 6]];
  return tiers.map(([name, k, seats], i) => ({
    id: `ht-${slug(city)}-${i + 1}-${n}n`, category: 'hotel' as Category, city,
    title: `${name} · ${short(city)} · ${n} đêm`, time: '14:00',
    pricePerPerson: round10k(base * k * n), seatsLeft: seats, imageUrl: '',
  }));
}

/** All options MoMo could book for this category + city (mock). `nights` only matters for hotels. */
export function catalog(category: Category, city: string, nights = 2): BookingOptionRecord[] {
  switch (category) {
    case 'flight': return flightOptions(city);
    case 'bus': return busOptions(city);
    case 'train': return trainOptions(city);
    case 'hotel': return hotelOptions(city, nights);
    default: return STATIC.filter((o) => o.category === category && o.city === city);
  }
}

/** Ways to get there that MoMo sells, cheapest per mode first. */
export function transportOptions(city: string): BookingOptionRecord[] {
  const modes = [catalog('bus', city), catalog('train', city), catalog('flight', city)].filter((m) => m.length);
  return modes.flatMap((m) => [...m].sort((a, b) => a.pricePerPerson - b.pricePerPerson).slice(0, modes.length > 1 ? 2 : 3));
}

/** True when a MoMo service can actually book this kind of item in this city. */
export function momoCanBook(category: Category, city: string): boolean {
  return catalog(category, city).length > 0;
}
