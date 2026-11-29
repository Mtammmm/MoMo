'use client';
import Link from 'next/link';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cx } from '@/lib/util';
import { formatVND } from '@/domain/format';
import { budgetLevel } from '@/domain/budget';
import type { Category, User, VND } from '@/domain/types';
import { t, type CopyKey } from '@/i18n/vi';
import { Check } from './icons';

// ---------- Spinner / Button ----------

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cx('inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent', className)} />;
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-primary text-primary-on hover:bg-primary-hover active:bg-primary-hover',
  secondary: 'border border-primary bg-surface text-primary hover:bg-primary-soft active:bg-primary-soft',
  ghost: 'text-primary hover:bg-primary-soft active:bg-primary-soft',
  danger: 'bg-error text-white hover:brightness-95 active:brightness-90',
};
const DISABLED: Record<Variant, string> = {
  primary: 'bg-disabled text-white',
  danger: 'bg-disabled text-white',
  secondary: 'border border-disabled bg-surface text-text-3',
  ghost: 'text-text-3',
};

export function buttonClass(variant: Variant = 'primary', size: 'lg' | 'md' = 'lg', opts: { disabled?: boolean; full?: boolean } = {}) {
  return cx(
    'relative inline-flex select-none items-center justify-center gap-2 rounded-md px-4 text-body-strong',
    'transition-[background-color,transform] duration-fast ease-standard active:scale-[.98] disabled:cursor-not-allowed disabled:active:scale-100',
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
    size === 'lg' ? 'h-12' : 'h-10',
    (opts.full ?? size === 'lg') && 'w-full',
    opts.disabled ? DISABLED[variant] : VARIANT[variant],
  );
}

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  variant?: Variant; size?: 'lg' | 'md'; loading?: boolean; full?: boolean;
}

/** Spec Button: primary / secondary / ghost / danger; lg (48, full width) / md (40). */
export function Button({ variant = 'primary', size = 'lg', loading = false, full, disabled, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button {...rest} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cx(buttonClass(variant, size, { disabled: disabled && !loading, full }), className)}>
      <span className={cx('inline-flex items-center gap-2', loading && 'invisible')}>{children}</span>
      {loading && <span className="absolute inset-0 flex items-center justify-center"><Spinner /></span>}
    </button>
  );
}

export function ButtonLink({ href, variant = 'primary', size = 'lg', full, className, children }: {
  href: string; variant?: Variant; size?: 'lg' | 'md'; full?: boolean; className?: string; children: ReactNode;
}) {
  return <Link href={href} className={cx(buttonClass(variant, size, { full }), className)}>{children}</Link>;
}

export function IconButton({ label, className, children, type = 'button', ...rest }: ComponentPropsWithRef<'button'> & { label: string }) {
  return (
    <button {...rest} type={type} aria-label={label} title={label}
      className={cx('relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-pill transition-colors duration-fast',
        'hover:bg-black/5 active:bg-black/10 disabled:text-disabled focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary', className)}>
      {children}
    </button>
  );
}

// ---------- Card / Chip ----------

export function Card({ hero, href, onClick, className, children }: {
  hero?: boolean; href?: string; onClick?: () => void; className?: string; children: ReactNode;
}) {
  const cls = cx(
    'block rounded-lg p-4 shadow-card',
    hero ? 'banknote text-white' : 'bg-surface',
    (href || onClick) && 'transition-transform duration-fast ease-standard active:scale-[.99]',
    className,
  );
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cx(cls, 'w-full text-left')}>{children}</button>;
  return <div className={cls}>{children}</div>;
}

export function Chip({ selected, disabled, onClick, onRemove, children, className }: {
  selected?: boolean; disabled?: boolean; onClick?: () => void; onRemove?: () => void; children: ReactNode; className?: string;
}) {
  return (
    <span className={cx('inline-flex shrink-0 items-center rounded-pill border text-caption transition-colors duration-fast',
      selected ? 'border-primary/40 bg-primary-soft font-semibold text-primary' : 'border-border bg-surface text-text',
      disabled && 'opacity-50', className)}>
      <button type="button" onClick={onClick} disabled={disabled} aria-pressed={selected}
        className="min-h-[36px] whitespace-nowrap px-3.5 disabled:cursor-not-allowed">
        {children}
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} disabled={disabled} aria-label="Bỏ" className="-ml-1.5 min-h-[36px] pr-3 text-text-3">×</button>
      )}
    </span>
  );
}

// ---------- StatusPill ----------

export type PillKind = 'contributed' | 'notContributed' | 'paid' | 'unpaid' | 'overdue' | 'booked' | 'voted' | 'notVoted';
const PILL: Record<PillKind, [CopyKey, string]> = {
  contributed: ['status.contributed', 'bg-success-soft text-success-ink'],
  notContributed: ['status.notContributed', 'bg-warning-soft text-warning-ink'],
  paid: ['status.paid', 'bg-success-soft text-success-ink'],
  unpaid: ['status.unpaid', 'bg-warning-soft text-warning-ink'],
  overdue: ['status.overdue', 'bg-error-soft text-error-ink'],
  booked: ['status.booked', 'bg-info-soft text-info-ink'],
  voted: ['status.voted', 'bg-success-soft text-success-ink'],
  notVoted: ['status.notVoted', 'bg-warning-soft text-warning-ink'],
};

export function StatusPill({ kind, className }: { kind: PillKind; className?: string }) {
  const [key, cls] = PILL[kind];
  return <span className={cx('inline-flex h-6 shrink-0 items-center rounded-pill px-2.5 text-micro', cls, className)}>{t(key)}</span>;
}

// ---------- Avatar ----------

const BG = ['#FDE2EF', '#E3EEFF', '#E3F6EC', '#FFF0DB', '#ECE6FF', '#DDF4F4'];
const INK = ['#B0186E', '#1F4FB8', '#0E7A40', '#8A5300', '#5B3CC4', '#0F6F6F'];
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export type AvatarStatus = 'done' | 'pending' | 'error';

export function Avatar({ user, size = 32, status }: { user?: User; size?: 24 | 32 | 40 | 48; status?: AvatarStatus }) {
  const name = user?.name ?? '?';
  const i = hash(user?.id ?? name) % BG.length;
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      {user?.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={user.avatarUrl} alt="" className="h-full w-full rounded-pill object-cover" />
      ) : (
        <span aria-hidden className="flex h-full w-full items-center justify-center rounded-pill font-semibold"
          style={{ background: BG[i], color: INK[i], fontSize: Math.round(size * 0.42) }}>
          {name.charAt(0).toUpperCase()}
        </span>
      )}
      <span className="sr-only">{name}</span>
      {status && (
        <span className={cx('absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-pill ring-2 ring-surface',
          status === 'done' ? 'bg-success' : status === 'error' ? 'bg-error' : 'bg-warning')} />
      )}
    </span>
  );
}

export function AvatarStack({ users, size = 24, max = 4, statusOf }: {
  users: User[]; size?: 24 | 32 | 40; max?: number; statusOf?: (u: User) => AvatarStatus | undefined;
}) {
  const shown = users.slice(0, max);
  const rest = users.length - shown.length;
  return (
    <span className="flex items-center" aria-label={`${users.length} người: ${users.map((u) => u.name).join(', ')}`}>
      {shown.map((u, i) => (
        <span key={u.id} className={cx('rounded-pill ring-2 ring-surface', i > 0 && '-ml-2')}>
          <Avatar user={u} size={size} status={statusOf?.(u)} />
        </span>
      ))}
      {rest > 0 && (
        <span className="-ml-2 inline-flex items-center justify-center rounded-pill bg-divider text-micro text-text-2 ring-2 ring-surface"
          style={{ width: size, height: size }}>+{rest}</span>
      )}
    </span>
  );
}

// ---------- EmptyState / BudgetBar / MoneyRow ----------

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-pill bg-primary-soft text-primary">{icon ?? <span className="text-3xl" aria-hidden>🗓️</span>}</div>
      <h2 className="text-title-2">{title}</h2>
      {body && <p className="mt-1 max-w-[280px] text-body text-text-2">{body}</p>}
      {action && <div className="mt-5 w-full max-w-[280px]">{action}</div>}
    </div>
  );
}

export function BudgetBar({ est, budget }: { est: VND; budget: VND }) {
  const level = budgetLevel(est, budget);
  const pct = budget > 0 ? Math.min(100, Math.round((est / budget) * 100)) : 100;
  const bar = level === 'over' ? 'bg-error' : level === 'near' ? 'bg-warning' : 'bg-success';
  return (
    <div className="rounded-lg bg-surface p-4 shadow-card">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-caption text-text-2">Dự kiến <span className="text-amount tabular text-text">{formatVND(est)}</span>/người</p>
        <p className="text-caption text-text-2">Ngân sách {formatVND(budget)}</p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-pill bg-divider" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Dự kiến so với ngân sách">
        <div className={cx('h-full rounded-pill transition-[width] duration-slow ease-standard', bar)} style={{ width: `${pct}%` }} />
      </div>
      {level === 'over' && <p className="mt-2 text-caption font-semibold text-error-ink">{t('budget.over', { amount: formatVND(est - budget) })}</p>}
      {level === 'near' && <p className="mt-2 text-caption text-warning-ink">Sắp chạm ngân sách</p>}
    </div>
  );
}

export function MoneyRow({ user, label, amount, pill, note, action }: {
  user?: User; label?: string; amount?: VND; pill?: PillKind; note?: string; action?: ReactNode;
}) {
  return (
    <div className="flex min-h-[56px] items-center gap-3 py-2">
      <Avatar user={user} size={40} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-body-strong">{label ?? user?.name}</p>
        {note && <p className="truncate text-caption text-text-2">{note}</p>}
      </div>
      <div className="flex flex-col items-end gap-1">
        {amount !== undefined && <span className="text-amount tabular">{formatVND(amount)}</span>}
        {pill && <StatusPill kind={pill} />}
      </div>
      {action}
    </div>
  );
}

// ---------- misc ----------

export const CATEGORY_ICON: Record<Category, string> = {
  cinema: '🎬', food: '🍲', cafe: '☕', tour: '🏞️', flight: '✈️', bus: '🚌', train: '🚆', hotel: '🏨', other: '📍',
};

export const CATEGORY_BG: Record<Category, string> = {
  cinema: 'linear-gradient(135deg,#FFE3EF,#FFC7DF)',
  food: 'linear-gradient(135deg,#FFF0DB,#FFD9A8)',
  cafe: 'linear-gradient(135deg,#F3E9DF,#E2CDB8)',
  tour: 'linear-gradient(135deg,#DFF5E8,#BDE8CF)',
  flight: 'linear-gradient(135deg,#E3EEFF,#C5DAFF)',
  bus: 'linear-gradient(135deg,#E3EEFF,#C5DAFF)',
  train: 'linear-gradient(135deg,#E3F6EC,#C2EBD5)',
  hotel: 'linear-gradient(135deg,#ECE6FF,#D6CCFF)',
  other: 'linear-gradient(135deg,#F0F0F3,#E0E0E6)',
};

export function CheckBadge() {
  return (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-pill bg-success text-white" aria-label="Đã xác nhận">
      <Check size={14} strokeWidth={3} />
    </span>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between first:mt-0">
      <h2 className="text-title-2">{children}</h2>
      {right}
    </div>
  );
}
