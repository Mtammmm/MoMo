import { describe, expect, it } from 'vitest';
import { catalog, momoCanBook } from './catalog';

describe('MoMo booking catalog (what can be booked inside MoMo)', () => {
  it('sells flights to any destination outside TP.HCM, priced by distance', () => {
    const poland = catalog('flight', 'Ba Lan');
    const hanoi = catalog('flight', 'Hà Nội');
    expect(poland).toHaveLength(3);
    expect(Math.min(...poland.map((o) => o.pricePerPerson))).toBeGreaterThan(10_000_000);
    expect(Math.max(...hanoi.map((o) => o.pricePerPerson))).toBeLessThan(3_000_000);
    expect(catalog('flight', 'TP.HCM')).toEqual([]);
  });

  it('only marks internet-suggested places bookable when MoMo has them', () => {
    expect(momoCanBook('tour', 'Đà Lạt')).toBe(true);
    expect(momoCanBook('tour', 'Ba Lan')).toBe(false);
    expect(momoCanBook('hotel', 'Ba Lan')).toBe(false);
    expect(momoCanBook('cinema', 'TP.HCM')).toBe(true);
  });
});
