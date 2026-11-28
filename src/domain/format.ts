import type { VND } from './types';

/** 1250000 → "1.250.000đ" (spec 2.2). */
export function formatVND(n: VND): string {
  const sign = n < 0 ? '-' : '';
  const digits = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${digits}đ`;
}
