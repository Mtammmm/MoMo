'use client';
import type { PlaceOption, TimeSlot, User } from '@/domain/types';
import { formatVND } from '@/domain/format';
import { cx, formatDate, PART_LABEL } from '@/lib/util';
import { AvatarStack, CATEGORY_BG, CATEGORY_ICON } from './ui';
import { Check } from './icons';

const PARTS: TimeSlot['part'][] = ['sang', 'chieu', 'toi'];

/** Spec AvailabilityGrid: days × (sáng / chiều / tối); heat = how many are free. */
export function AvailabilityGrid({ days, mine, heat, total, onToggle, locked, lockedKey }: {
  days: string[]; mine: Set<string>; heat: Map<string, number>; total: number;
  onToggle?: (key: string) => void; locked?: boolean; lockedKey?: string;
}) {
  return (
    <div role="grid" aria-label="Lịch rảnh" className="rounded-lg bg-surface p-3 shadow-card">
      <div role="row" className="grid grid-cols-[76px_repeat(3,1fr)] gap-1.5 pb-1">
        <span />
        {PARTS.map((p) => <span key={p} role="columnheader" className="text-center text-micro text-text-2">{PART_LABEL[p]}</span>)}
      </div>
      {days.map((d) => (
        <div role="row" key={d} className="grid grid-cols-[76px_repeat(3,1fr)] items-center gap-1.5 py-0.5">
          <span role="rowheader" className="text-caption font-semibold">{formatDate(d)}</span>
          {PARTS.map((p) => {
            const key = `${d}|${p}`;
            const n = heat.get(key) ?? 0;
            const ratio = total ? n / total : 0;
            const selected = mine.has(key);
            const isLocked = lockedKey === key;
            return (
              <button key={key} type="button" role="gridcell" aria-pressed={selected} disabled={locked}
                aria-label={`${PART_LABEL[p]} ${formatDate(d)}: ${n}/${total} người rảnh${selected ? ', bạn rảnh' : ''}`}
                onClick={() => onToggle?.(key)}
                className={cx('relative flex h-12 flex-col items-center justify-center rounded-md border text-micro transition-colors duration-fast',
                  selected ? 'border-primary border-2' : 'border-border',
                  isLocked && 'ring-2 ring-success ring-offset-1', locked && !isLocked && 'opacity-60')}
                style={{ background: n ? `rgba(212,42,135,${0.1 + ratio * 0.75})` : '#fff', color: ratio > 0.45 ? '#fff' : 'var(--color-text-2)' }}>
                {selected && <Check size={14} strokeWidth={3} className={ratio > 0.45 ? 'text-white' : 'text-primary'} />}
                <span className="tabular">{n}/{total}</span>
              </button>
            );
          })}
        </div>
      ))}
      <p className="mt-2 text-micro text-text-2">Ô càng đậm càng nhiều người rảnh. Bấm để chọn buổi bạn rảnh.</p>
    </div>
  );
}

/** Spec PollOption: unvoted, voted-by-me, leading, locked. */
export function PollOption({ place, count, total, voters, selected, leading, locked, chosen, onSelect }: {
  place: PlaceOption; count: number; total: number; voters: User[]; selected?: boolean; leading?: boolean;
  locked?: boolean; chosen?: boolean; onSelect?: () => void;
}) {
  const pct = total ? Math.round((count / total) * 100) : 0;
  return (
    <button type="button" onClick={onSelect} disabled={locked} aria-pressed={selected}
      className={cx('flex w-full gap-3 rounded-lg border-2 bg-surface p-3 text-left shadow-card transition-colors duration-fast',
        selected ? 'border-primary' : 'border-transparent', locked && !chosen && 'opacity-50', chosen && 'border-success')}>
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md text-3xl" style={{ background: CATEGORY_BG[place.category] }} aria-hidden>
        {CATEGORY_ICON[place.category]}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-body-strong">{place.name}</span>
          {leading && !locked && <span className="shrink-0 rounded-pill bg-primary-soft px-2 text-micro text-primary">Dẫn đầu</span>}
          {chosen && <span className="shrink-0 rounded-pill bg-success-soft px-2 text-micro text-success-ink">Đã chốt</span>}
        </span>
        <span className="block text-caption text-text-2">
          {place.estCostPerPerson ? `Dự kiến ${formatVND(place.estCostPerPerson)}/người` : 'Chưa có giá dự kiến'}{place.distanceKm ? ` · ${place.distanceKm} km` : ''}
        </span>
        <span className="mt-2 flex items-center gap-2">
          <span className="h-1.5 flex-1 overflow-hidden rounded-pill bg-divider">
            <span className={cx('block h-full rounded-pill', selected || leading ? 'bg-primary' : 'bg-text-3')} style={{ width: `${pct}%` }} />
          </span>
          <span className="text-micro tabular text-text-2">{count} phiếu</span>
          {voters.length > 0 && <AvatarStack users={voters} size={24} max={3} />}
        </span>
      </span>
    </button>
  );
}
