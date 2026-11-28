'use client';
import Link from 'next/link';
import type { OutingStatus } from '@/domain/types';
import { cx } from '@/lib/util';
import { stepOf } from '@/mocks/flow';
import { Check } from './icons';

export const STEPS = ['Hẹn', 'Lên lịch', 'Đặt', 'Góp & chia', 'Tổng kết'] as const;

function pathFor(i: number, status: OutingStatus) {
  return ['vote', 'plan', 'book', status === 'settling' || status === 'done' ? 'split' : 'fund', 'recap'][i];
}

type StepState = 'todo' | 'active' | 'done';
export function stepStates(status: OutingStatus): StepState[] {
  const active = stepOf(status);
  return STEPS.map((_, i) => (status === 'done' || i < active ? 'done' : i === active ? 'active' : 'todo'));
}

/** The 5 stages (spec 3). `mini` = compact bar for list cards. Full version links to each screen. */
export function StepTracker({ outingId, status, mini }: { outingId?: string; status: OutingStatus; mini?: boolean }) {
  const states = stepStates(status);
  if (mini) {
    const active = stepOf(status);
    return (
      <div className="flex items-center gap-2" aria-label={`Giai đoạn: ${STEPS[active]}`}>
        <div className="flex flex-1 gap-1">
          {states.map((s, i) => (
            <span key={i} className={cx('h-1.5 flex-1 rounded-pill', s === 'done' ? 'bg-success' : s === 'active' ? 'bg-primary' : 'bg-divider')} />
          ))}
        </div>
        <span className="text-micro text-text-2">{status === 'done' ? 'Đã xong' : STEPS[active]}</span>
      </div>
    );
  }
  return (
    <nav aria-label="Các giai đoạn của kèo" className="bg-surface px-3 pb-2 pt-1">
      <ol className="flex items-start">
        {STEPS.map((label, i) => {
          const s = states[i];
          const dot = (
            <span className={cx('relative z-10 flex h-6 w-6 items-center justify-center rounded-pill text-micro',
              s === 'done' && 'bg-success text-white',
              s === 'active' && 'bg-primary text-white ring-4 ring-primary-soft',
              s === 'todo' && 'bg-divider text-text-2')}>
              {s === 'done' ? <Check size={14} strokeWidth={3} /> : i + 1}
            </span>
          );
          const content = (
            <>
              {dot}
              <span className={cx('mt-1 text-center text-micro', s === 'active' ? 'font-semibold text-primary' : 'text-text-2')}>{label}</span>
            </>
          );
          return (
            <li key={label} className="relative flex flex-1 flex-col items-center">
              {i > 0 && <span aria-hidden className={cx('absolute right-1/2 top-3 h-0.5 w-full -translate-y-1/2', states[i - 1] === 'done' ? 'bg-success' : 'bg-divider')} />}
              {outingId ? (
                <Link href={`/keo/${outingId}/${pathFor(i, status)}`} aria-current={s === 'active' ? 'step' : undefined}
                  className="relative flex min-h-[44px] w-full flex-col items-center rounded-sm">
                  {content}
                </Link>
              ) : (
                <span className="relative flex flex-col items-center">{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
