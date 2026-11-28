'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import type { Outing } from '@/domain/types';
import { useKeo } from '@/store/keo';
import { cx } from '@/lib/util';
import { AppHeader, type MenuItem } from './AppHeader';
import { ButtonLink, EmptyState } from './ui';

const TABS = [
  { path: '', label: 'Trò chuyện' },
  { path: 'vote', label: 'Bình chọn' },
  { path: 'plan', label: 'Lịch trình' },
  { path: 'book', label: 'Đặt chỗ' },
  { path: 'fund', label: 'Quỹ' },
  { path: 'split', label: 'Chia tiền' },
  { path: 'recap', label: 'Tổng kết' },
];

export function KeoTabs({ id }: { id: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Mục của kèo" className="no-scrollbar sticky top-14 z-20 flex gap-1 overflow-x-auto border-b border-border bg-surface px-2">
      {TABS.map((tab) => {
        const href = `/keo/${id}${tab.path ? `/${tab.path}` : ''}`;
        const active = pathname === href;
        return (
          <Link key={tab.label} href={href} aria-current={active ? 'page' : undefined}
            className={cx('relative flex min-h-[44px] shrink-0 items-center px-3 text-caption',
              active ? 'font-semibold text-primary' : 'text-text-2')}>
            {tab.label}
            {active && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-pill bg-primary" />}
          </Link>
        );
      })}
    </nav>
  );
}

export function KeoNotFound() {
  return (
    <>
      <AppHeader title="Lên Kèo" back="/keo" />
      <EmptyState title="Không tìm thấy kèo" body="Kèo này không còn hoặc link đã sai." action={<ButtonLink href="/keo">Về danh sách kèo</ButtonLink>} />
    </>
  );
}

/** Shared layout for K04–K09: header, section tabs, body, sticky footer. */
export function KeoShell({ id, title, children, footer, menuItems }: {
  id: string; title: string; children: (o: Outing) => ReactNode; footer?: (o: Outing) => ReactNode; menuItems?: MenuItem[];
}) {
  const outing = useKeo((s) => s.outings[id]);
  if (!outing) return <KeoNotFound />;
  const foot = footer?.(outing);
  return (
    <div className="flex min-h-dvh flex-col sm:min-h-[844px]">
      <AppHeader title={title} subtitle={outing.title} back={`/keo/${id}`} menuItems={menuItems} />
      <KeoTabs id={id} />
      {outing.status === 'cancelled' && <p className="bg-error-soft px-4 py-2 text-caption text-error-ink">Kèo này đã huỷ.</p>}
      <main className="flex-1 px-4 py-4">{children(outing)}</main>
      {foot && <div className="sticky bottom-0 z-20 space-y-2 border-t border-border bg-surface px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">{foot}</div>}
    </div>
  );
}
