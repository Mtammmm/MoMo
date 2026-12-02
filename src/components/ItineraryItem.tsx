'use client';
import { useState } from 'react';
import type { ItineraryItem as Item } from '@/domain/types';
import { formatVND } from '@/domain/format';
import { cx } from '@/lib/util';
import { Button, CATEGORY_BG, CATEGORY_ICON, StatusPill } from './ui';

export const SOURCE_LABEL = { momo: 'giá MoMo', ref: 'tham khảo', estimate: 'ước tính' } as const;

/** Spec ItineraryItem: default, booked, not-bookable, editing. */
export function ItineraryItem({ item, editable, editing, onEdit, onSave, onCancel }: {
  item: Item; editable?: boolean; editing?: boolean; onEdit?: () => void;
  onSave?: (patch: Partial<Item>) => void; onCancel?: () => void;
}) {
  const [start, setStart] = useState(item.start);
  const [title, setTitle] = useState(item.title);
  return (
    <div className="flex gap-3">
      <div className="flex w-12 shrink-0 flex-col items-center">
        <span className="text-caption font-semibold tabular">{item.start}</span>
        <span className="mt-1 w-px flex-1 bg-border" aria-hidden />
      </div>
      <div className={cx('mb-3 flex-1 rounded-lg bg-surface p-3 shadow-card', editing && 'ring-2 ring-primary')}>
        {editing ? (
          <div className="space-y-3">
            <label className="block text-caption text-text-2">Giờ
              <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="mt-1 h-11 w-full rounded-md border border-border px-3 text-body" />
            </label>
            <label className="block text-caption text-text-2">Hoạt động / địa điểm
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 h-11 w-full rounded-md border border-border px-3 text-body" />
            </label>
            <div className="flex gap-2">
              <Button size="md" variant="secondary" className="flex-1" onClick={onCancel}>Huỷ</Button>
              <Button size="md" className="flex-1" onClick={() => onSave?.({ start, title: title.trim() || item.title })}>Lưu</Button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={editable ? onEdit : undefined} disabled={!editable}
            className="flex w-full items-start gap-3 text-left disabled:cursor-default" aria-label={editable ? `Sửa ${item.title}` : undefined}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-xl" style={{ background: CATEGORY_BG[item.category] }} aria-hidden>
              {CATEGORY_ICON[item.category]}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-body-strong">{item.title}</span>
              <span className="block text-caption text-text-2">{item.estCostPerPerson ? `Dự kiến ${formatVND(item.estCostPerPerson)}/người` : 'Chưa có giá dự kiến'}
                {item.estCostPerPerson > 0 && item.estSource && <span className="text-text-3"> · {SOURCE_LABEL[item.estSource]}</span>}
                {item.end ? ` · đến ${item.end}` : ''}</span>
              <span className="mt-1.5 flex flex-wrap gap-1.5">
                {item.reservation && <span className="inline-flex h-6 items-center rounded-pill bg-info-soft px-2.5 text-micro text-info-ink">Đã giữ bàn</span>}
                {item.bookingId ? <StatusPill kind="booked" /> : item.selfArranged ? (
                  <span className="inline-flex h-6 items-center rounded-pill bg-divider px-2.5 text-micro text-text-2">Tự túc</span>
                ) : item.bookable && item.optionId ? (
                  <span className="inline-flex h-6 items-center rounded-pill bg-success-soft px-2.5 text-micro text-success-ink">Đã chọn suất · chờ quỹ</span>
                ) : item.bookable ? (
                  <span className="inline-flex h-6 items-center rounded-pill bg-primary-soft px-2.5 text-micro text-primary">Đặt được trên MoMo</span>
                ) : (
                  <span className="inline-flex h-6 items-center rounded-pill bg-divider px-2.5 text-micro text-text-2">Tự túc</span>
                )}
              </span>
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
