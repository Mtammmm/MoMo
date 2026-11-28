export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Fake network latency for mock services: 300–800 ms (spec 7.2). */
export const latency = () => sleep(300 + Math.random() * 500);

let counter = 0;
export function uid(prefix = 'id'): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export const nowISO = () => new Date().toISOString();

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** "2026-12-27" → "CN, 27/12" */
export function formatDate(iso: string): string {
  const d = utc(iso);
  return `${DOW[d.getUTCDay()]}, ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}

/** "2026-12-27" → "27/12" */
export function formatDayMonth(iso: string): string {
  const d = utc(iso);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}

export function formatRange(from: string, to: string): string {
  return from === to ? formatDate(from) : `${formatDayMonth(from)}–${formatDayMonth(to)}`;
}

export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const d = utc(from);
  const end = utc(to);
  while (d <= end && out.length < 14) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export const PART_LABEL = { sang: 'Sáng', chieu: 'Chiều', toi: 'Tối' } as const;

export function addMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
