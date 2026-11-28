'use client';
import { t } from '@/i18n/vi';
import { cx } from '@/lib/util';
import { IcGift, IcHistory, IcHome, IcScan, IcUser } from './icons';
import { toast } from './Toast';

/** Bottom tab bar of the MoMo app: MoMo · Ưu đãi · Quét mọi QR · Giao dịch · Tôi. */
export function TabBar() {
  const other = () => toast(t('home.onlyReal'));
  const tab = (label: string, icon: React.ReactNode, active = false, dot = false) => (
    <button type="button" onClick={active ? undefined : other} aria-current={active ? 'page' : undefined}
      className={cx('relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-micro', active ? 'text-primary' : 'text-text-2')}>
      {active && <span className="absolute top-0 h-0.5 w-10 rounded-pill bg-primary" />}
      <span className="relative">{icon}{dot && <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-pill bg-error" />}</span>
      {label}
    </button>
  );
  return (
    <nav aria-label="Thanh điều hướng" className="sticky bottom-0 z-30 flex items-end border-t border-divider bg-surface px-1 pb-[env(safe-area-inset-bottom)]">
      {tab('MoMo', <IcHome size={26} />, true)}
      {tab('Ưu đãi', <IcGift size={26} />, false, true)}
      <div className="flex flex-1 flex-col items-center">
        <button type="button" onClick={other} aria-label="Quét mọi QR"
          className="-mt-6 flex h-14 w-14 items-center justify-center rounded-pill bg-primary-bright text-white shadow-[0_6px_16px_rgba(235,47,150,.45)] ring-4 ring-surface">
          <IcScan size={28} />
        </button>
        <span className="mb-1.5 mt-1 rounded-pill bg-primary px-2 whitespace-nowrap text-[10px] font-semibold leading-4 text-white">Quét mọi QR</span>
      </div>
      {tab('Giao dịch', <IcHistory size={26} />)}
      {tab('Tôi', <IcUser size={26} />)}
    </nav>
  );
}
