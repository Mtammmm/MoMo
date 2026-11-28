// What "MoMo can book" in the prototype (spec 7.2). Shared by the browser mock service and the server agent tools.
// Places found on the internet are suggestions only; anything bookable must come from here.
import bookingData from './data/booking.json';
import type { BookingOptionRecord, Category } from '@/domain/types';

const STATIC = bookingData as unknown as BookingOptionRecord[];

/** MoMo Travel sells flights everywhere, so flights are generated per destination (mock prices). */
const DOMESTIC: Record<string, number> = {
  'hà nội': 1_450_000, 'đà nẵng': 1_150_000, 'phú quốc': 1_250_000, 'nha trang': 1_050_000, 'đà lạt': 990_000,
  'huế': 1_200_000, 'hải phòng': 1_400_000, 'quy nhơn': 1_100_000, 'côn đảo': 2_200_000,
};
const REGION: [RegExp, number][] = [
  [/thái lan|bangkok|singapore|malaysia|kuala|indonesia|bali|campuchia|lào|philippines/i, 3_900_000],
  [/hàn quốc|seoul|busan|nhật|tokyo|osaka|đài loan|hồng kông|trung quốc|bắc kinh|thượng hải/i, 7_800_000],
  [/úc|sydney|melbourne|new zealand|ấn độ|dubai/i, 12_500_000],
];
const LONG_HAUL = 19_500_000; // Europe, Americas, …

function slug(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function isHCM(city: string) {
  return /tp\.?\s*hcm|hồ chí minh|sài gòn|saigon/i.test(city);
}

function flightOptions(city: string): BookingOptionRecord[] {
  if (!city || isHCM(city)) return [];
  const key = city.toLowerCase().split(',')[0].trim();
  const domestic = DOMESTIC[key];
  const base = domestic ?? REGION.find(([re]) => re.test(city))?.[1] ?? LONG_HAUL;
  const intl = domestic === undefined;
  const carriers = intl
    ? [['Vietnam Airlines', '23:45', 1.12, ''], ['Qatar Airways', '20:10', 1, ' · 1 điểm dừng'], ['Turkish Airlines', '22:30', 0.94, ' · 1 điểm dừng']]
    : [['Vietnam Airlines', '07:00', 1.15, ''], ['Vietjet Air', '06:15', 0.82, ''], ['Bamboo Airways', '09:30', 0.95, '']];
  return carriers.map(([name, time, k, note], i) => ({
    id: `fl-${slug(city)}-${i + 1}`,
    category: 'flight' as Category,
    city,
    title: `${name} · TP.HCM ⇄ ${city.split(',')[0]}${note}`,
    time: time as string,
    pricePerPerson: Math.round((base * (k as number)) / 10_000) * 10_000,
    seatsLeft: 9 + i * 5,
    imageUrl: '',
  }));
}

/** All options MoMo could book for this category + city (mock). */
export function catalog(category: Category, city: string): BookingOptionRecord[] {
  if (category === 'flight') return flightOptions(city);
  return STATIC.filter((o) => o.category === category && o.city === city);
}

/** True when a MoMo service can actually book this kind of item in this city. */
export function momoCanBook(category: Category, city: string): boolean {
  return catalog(category, city).length > 0;
}
