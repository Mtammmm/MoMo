import { describe, expect, it } from 'vitest';
import { catalog, momoCanBook, transportOptions } from './catalog';

describe('MoMo booking catalog (what can be booked inside MoMo)', () => {
  it('sells round-trip flights to any destination outside TP.HCM, priced by distance', () => {
    const poland = catalog('flight', 'Ba Lan');
    const hanoi = catalog('flight', 'Hà Nội');
    expect(poland).toHaveLength(3);
    expect(Math.min(...poland.map((o) => o.pricePerPerson))).toBeGreaterThan(10_000_000);
    expect(Math.max(...hanoi.map((o) => o.pricePerPerson))).toBeLessThan(4_000_000);
    expect(catalog('flight', 'TP.HCM')).toEqual([]);
  });

  it('offers coaches and trains where they exist, flights only abroad', () => {
    expect(transportOptions('Nha Trang').map((o) => o.category)).toEqual(expect.arrayContaining(['bus', 'train', 'flight']));
    expect(transportOptions('Đà Lạt').some((o) => o.category === 'bus')).toBe(true);
    expect(new Set(transportOptions('Ba Lan').map((o) => o.category))).toEqual(new Set(['flight']));
  });

  it('lists coaches first for Đà Lạt, however the city is written', () => {
    for (const city of ['Đà Lạt', 'Đà Lạt, Lâm Đồng', 'đà lạt']) {
      const opts = transportOptions(city);
      expect(opts.filter((o) => o.category === 'bus').length).toBeGreaterThanOrEqual(4);
      expect(opts[0].category).toBe('bus');
      expect(opts.some((o) => o.category === 'flight')).toBe(true);
    }
  });

  it('prices hotel stays for the number of nights', () => {
    const two = catalog('hotel', 'Ba Lan', 2);
    const four = catalog('hotel', 'Ba Lan', 4);
    expect(two).toHaveLength(3);
    expect(four[0].pricePerPerson).toBe(two[0].pricePerPerson * 2);
    expect(four[0].title).toContain('4 đêm');
    expect(catalog('hotel', 'TP.HCM', 2)).toEqual([]);
  });

  it('only marks internet-suggested activities bookable when MoMo has them', () => {
    expect(momoCanBook('tour', 'Đà Lạt')).toBe(true);
    expect(momoCanBook('tour', 'Ba Lan')).toBe(false);
    expect(momoCanBook('cinema', 'TP.HCM')).toBe(true);
  });
});
