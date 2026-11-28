'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useKeo } from '@/store/keo';
import { formatVND } from '@/domain/format';
import { t } from '@/i18n/vi';
import { cx } from '@/lib/util';
import { sendUserMessage, startNewKeo } from '@/mocks/flow';
import { AppMenu } from '@/components/AppHeader';
import { TabBar } from '@/components/TabBar';
import { toast } from '@/components/Toast';
import {
  Bell, Chat, ChevronRight, Eye, EyeOff, IcBank, IcBill, IcCinema, IcFund, IcGrid, IcKeo, IcPhone, IcQr,
  IcReceive, IcTopup, IcTransfer, IcTravel, IcWallet, Sparkle,
} from '@/components/icons';

const ONLY_REAL = () => toast(t('home.onlyReal'));

function Service({ label, icon, color, href, badge }: { label: string; icon: ReactNode; color: string; href?: string; badge?: string }) {
  const inner = (
    <>
      <span className="relative" style={{ color }}>
        {icon}
        {badge && <span className="absolute -right-4 -top-2 rounded-pill bg-error px-1.5 text-[10px] font-semibold leading-4 text-white">{badge}</span>}
      </span>
      <span className="mt-1.5 text-center text-caption leading-tight text-text">{label}</span>
    </>
  );
  const cls = 'flex min-h-[84px] flex-col items-center justify-start rounded-md px-1 pt-2 active:bg-black/5';
  return href ? <Link href={href} className={cls}>{inner}</Link> : <button type="button" onClick={ONLY_REAL} className={cls}>{inner}</button>;
}

/** K00 Mock MoMo home: frames Lên Kèo inside the MoMo app for the demo. */
export default function Home() {
  const router = useRouter();
  const me = useKeo((s) => s.users[s.currentUserId]);
  const funds = useKeo((s) => s.funds);
  const [show, setShow] = useState(false);
  const [q, setQ] = useState('');
  const myFunds = Object.values(funds).filter((f) => f.open && f.memberIds.includes(me?.id ?? ''));

  function ask(e: React.FormEvent) {
    e.preventDefault();
    const text = q.trim();
    if (!text) return router.push('/keo');
    const id = startNewKeo();
    router.push(`/keo/${id}`);
    void sendUserMessage(id, text);
  }

  return (
    <div className="flex min-h-dvh flex-col bg-surface sm:min-h-[844px]">
      <div className="momo-sky px-4 pb-4 pt-4">
        <div className="flex items-center gap-2">
          <form onSubmit={ask} className="flex h-12 flex-1 items-center gap-2 rounded-pill bg-white px-4 shadow-card">
            <Sparkle size={22} />
            <label htmlFor="ask" className="sr-only">Hỏi và tìm kiếm bất cứ điều gì</label>
            <input id="ask" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hỏi và tìm kiếm bất cứ điều gì"
              className="min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-text-2" />
          </form>
          <button type="button" onClick={ONLY_REAL} aria-label="Thông báo" className="flex h-11 w-11 items-center justify-center rounded-pill bg-white/80 text-text"><Bell size={22} /></button>
          <AppMenu triggerClassName="h-11 w-11 bg-white/80" />
        </div>
        <p className="mt-2 text-micro text-text-2">Thử gõ: “rủ hội xem phim rồi ăn lẩu, 4 người, 300k”</p>

        <div className="mt-4 grid grid-cols-4 gap-2">
          {[
            { label: 'Nạp/Rút', icon: <IcTopup size={28} /> },
            { label: 'Nhận tiền', icon: <IcReceive size={28} /> },
            { label: 'QR Thanh toán', icon: <IcQr size={28} /> },
            { label: 'Ví tiện ích', icon: <IcWallet size={28} /> },
          ].map((a) => (
            <button key={a.label} type="button" onClick={ONLY_REAL} className="flex flex-col items-center gap-1.5">
              <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-white text-primary-bright shadow-card">{a.icon}</span>
              <span className="text-caption font-medium">{a.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mx-4 -mt-1 rounded-lg bg-white p-3 shadow-card">
        <div className="flex items-center">
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Ẩn số dư' : 'Hiện số dư'} className="flex h-11 w-9 items-center justify-center text-text-2">
            {show ? <EyeOff size={22} /> : <Eye size={22} />}
          </button>
          <div className="flex-1 border-r border-divider px-2">
            <p className="text-caption text-text-2">Ví MoMo</p>
            <p className="text-amount tabular">{show ? formatVND(2_450_000) : '•••••• đ'}</p>
          </div>
          <div className="flex-1 border-r border-divider px-3">
            <p className="text-caption text-text-2">Túi Thần Tài</p>
            <p className="text-amount tabular">{show ? '0đ' : '•••• đ'}</p>
          </div>
          <Link href="/quy" className="flex-1 px-3">
            <p className="text-caption text-text-2">Quỹ</p>
            <p className="text-body-strong text-primary">Xem chi tiết</p>
          </Link>
        </div>
        <button type="button" onClick={ONLY_REAL} className="mt-3 flex w-full items-center gap-2 rounded-md bg-info-soft px-3 py-2.5 text-left text-body text-info-ink">
          <span aria-hidden>💠</span><span className="flex-1">Trung Tâm Tài Chính của bạn</span><ChevronRight size={18} />
        </button>
      </div>

      <section className="mt-3 grid grid-cols-4 gap-y-1 px-2" aria-label="Dịch vụ">
        <Service label="Chuyển tiền" icon={<IcTransfer size={34} />} color="#E5383B" />
        <Service label="Chuyển tiền Ngân hàng" icon={<IcBank size={34} />} color="#2F6FED" />
        <Service label="Thanh toán hóa đơn" icon={<IcBill size={34} />} color="#13A89E" />
        <Service label="Nạp tiền điện thoại" icon={<IcPhone size={34} />} color="#2F6FED" />
        <Service label="Lên Kèo" icon={<IcKeo size={34} />} color="#D42A87" href="/keo" badge="Mới" />
        <Service label="Quỹ" icon={<IcFund size={34} />} color="#C2338F" href="/quy" />
        <Service label="Du lịch - Đi lại" icon={<IcTravel size={34} />} color="#2F6FED" />
        <Service label="Xem thêm dịch vụ" icon={<IcGrid size={34} />} color="#9A9AA6" />
      </section>

      <section className="mt-2 px-4" aria-label="MoMo đề xuất">
        <h2 className="text-title-1">MoMo đề xuất</h2>
        <Link href="/keo" className="banknote mt-3 flex items-center gap-3 rounded-lg p-4 text-white shadow-card">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-white/20 text-2xl" aria-hidden>🗓️</span>
          <span className="flex-1">
            <span className="block text-body-strong">Lên Kèo với trợ lý AI</span>
            <span className="block text-caption opacity-90">Rủ hội bạn đi chơi: hẹn giờ, đặt chỗ, góp quỹ, chia tiền.</span>
          </span>
          <ChevronRight />
        </Link>
        <div className="no-scrollbar -mx-4 mt-3 flex gap-1 overflow-x-auto px-2">
          {[
            { label: 'Mua vé xem phim', icon: <IcCinema size={32} />, color: '#F59E0B' },
            { label: 'Quỹ nhóm', icon: <IcFund size={32} />, color: '#C2338F', href: '/quy' },
            { label: 'Du lịch', icon: <IcTravel size={32} />, color: '#2F6FED' },
            { label: 'Hóa đơn', icon: <IcBill size={32} />, color: '#13A89E' },
          ].map((s) => <div key={s.label} className="w-[88px] shrink-0"><Service {...s} /></div>)}
        </div>
        {myFunds.length > 0 && (
          <p className={cx('mt-2 text-caption text-text-2')}>Bạn đang ở {myFunds.length} quỹ nhóm.</p>
        )}
      </section>

      <p className="mx-4 my-4 rounded-md bg-primary-soft px-3 py-2 text-center text-micro text-primary">{t('badge.prototype')}</p>
      <div className="flex-1" />
      <TabBar />
    </div>
  );
}
