'use client';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useKeo } from '@/store/keo';
import { t } from '@/i18n/vi';
import { cx } from '@/lib/util';
import { appScroller, usePortalContainer } from '@/lib/screen';
import { ChevronLeft, More } from './icons';
import { IconButton } from './ui';
import { Sheet } from './Sheet';

const DEMO_TOOLS = process.env.NODE_ENV === 'development' || process.env.NEXT_PUBLIC_DEMO_TOOLS === '1';

export interface MenuItem { label: string; onSelect: () => void; danger?: boolean; }

const itemCls = 'flex min-h-[44px] cursor-pointer select-none items-center gap-2 rounded-sm px-3 text-body outline-none data-[highlighted]:bg-bg';

/** Overflow menu: screen actions + Thông báo + prototype info + demo user switcher. */
export function AppMenu({ items = [], triggerClassName }: { items?: MenuItem[]; triggerClassName?: string }) {
  const router = useRouter();
  const users = useKeo((s) => s.users);
  const current = useKeo((s) => s.currentUserId);
  const notifications = useKeo((s) => s.notifications);
  const [notiOpen, setNotiOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const container = usePortalContainer();
  const mine = notifications.filter((n) => n.userId === current);
  const unread = mine.filter((n) => !n.read).length;

  function openNotifications() {
    setNotiOpen(true);
    useKeo.setState((s) => ({ notifications: s.notifications.map((n) => (n.userId === current ? { ...n, read: true } : n)) }));
  }

  return (
    <>
      <Menu.Root>
        <Menu.Trigger asChild>
          <IconButton label={unread ? `Mở menu, ${unread} thông báo mới` : 'Mở menu'} className={triggerClassName}>
            <More />
            {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-pill bg-error ring-2 ring-surface" />}
          </IconButton>
        </Menu.Trigger>
        <Menu.Portal container={container}>
          <Menu.Content align="end" sideOffset={4} className="z-50 max-h-[calc(var(--app-h)*0.7)] w-[260px] animate-fade-in overflow-y-auto rounded-md bg-surface p-1 shadow-sheet">
            {items.map((it) => (
              <Menu.Item key={it.label} onSelect={it.onSelect} className={cx(itemCls, it.danger && 'text-error-ink')}>{it.label}</Menu.Item>
            ))}
            {items.length > 0 && <Menu.Separator className="my-1 h-px bg-divider" />}
            <Menu.Item onSelect={openNotifications} className={itemCls}>
              Thông báo {unread > 0 && <span className="rounded-pill bg-error px-1.5 text-micro text-white">{unread}</span>}
            </Menu.Item>
            <Menu.Item onSelect={() => setInfoOpen(true)} className={itemCls}>Về bản thử nghiệm</Menu.Item>
            {DEMO_TOOLS && (
              <>
                <Menu.Separator className="my-1 h-px bg-divider" />
                <Menu.Label className="px-3 py-1 text-micro text-text-2">Xem với vai (demo)</Menu.Label>
                {Object.values(users).map((u) => (
                  <Menu.Item key={u.id} onSelect={() => useKeo.getState().setCurrentUser(u.id)} className={itemCls}>
                    <span className="w-4 text-primary">{u.id === current ? '✓' : ''}</span>
                    {u.name}
                    {!u.hasMoMo && <span className="text-caption text-text-2">· không có MoMo</span>}
                  </Menu.Item>
                ))}
                <Menu.Item onSelect={() => { useKeo.getState().reset(); router.push('/'); }} className={itemCls}>
                  Khôi phục dữ liệu demo
                </Menu.Item>
              </>
            )}
            <p className="border-t border-divider px-3 py-2 text-micro text-primary">{t('badge.prototype')}</p>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>

      <Sheet open={notiOpen} onOpenChange={setNotiOpen} title="Thông báo">
        {mine.length === 0 ? (
          <p className="py-6 text-center text-body text-text-2">Chưa có thông báo nào.</p>
        ) : (
          <ul className="divide-y divide-divider">
            {mine.map((n) => (
              <li key={n.id}>
                <button type="button" className="w-full py-3 text-left" onClick={() => { setNotiOpen(false); router.push(n.deepLink); }}>
                  <p className="text-body-strong">{n.title}</p>
                  <p className="text-caption text-text-2">{n.body}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      <Sheet open={infoOpen} onOpenChange={setInfoOpen} title={t('badge.prototype')}>
        <div className="space-y-3 text-body text-text-2">
          <p>Lên Kèo là ý tưởng dự thi: trợ lý AI trong MoMo đưa một buổi đi chơi nhóm từ “đi đâu đó đi” tới “mọi người đã trả xong”.</p>
          <p>Mọi dịch vụ MoMo ở đây (đặt chỗ, Quỹ Nhóm, chuyển tiền) đều là mô phỏng. Không có tiền thật, không có dữ liệu người dùng thật.</p>
        </div>
      </Sheet>
    </>
  );
}

/** Spec AppHeader: title, back, right action, optional prototype badge; border once scrolled. */
export function AppHeader({ title, subtitle, back, right, menuItems, showBadge, onTitleClick }: {
  title: string; subtitle?: string; back?: string | true; right?: ReactNode; menuItems?: MenuItem[];
  showBadge?: boolean; onTitleClick?: () => void;
}) {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const el = appScroller();
    if (!el) return;
    const on = () => setScrolled(el.scrollTop > 4);
    on();
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, []);

  const heading = (
    <>
      <h1 className="truncate text-title-2">{title}</h1>
      {subtitle && <p className="truncate text-caption text-text-2">{subtitle}</p>}
      {showBadge && <p className="truncate text-micro text-primary">Bản thử nghiệm ý tưởng</p>}
    </>
  );

  return (
    <header className={cx('sticky top-0 z-30 flex h-14 items-center gap-1 bg-surface px-2 transition-[border-color] duration-fast',
      'border-b', scrolled ? 'border-border' : 'border-transparent')}>
      {back ? (
        <IconButton label="Quay lại" onClick={() => (back === true ? router.back() : router.push(back))}><ChevronLeft /></IconButton>
      ) : <span className="w-2" />}
      {onTitleClick ? (
        <button type="button" onClick={onTitleClick} className="min-w-0 flex-1 text-left" aria-label={`${title}, bấm để đổi tên`}>{heading}</button>
      ) : (
        <div className="min-w-0 flex-1">{heading}</div>
      )}
      {right}
      <AppMenu items={menuItems} />
    </header>
  );
}
