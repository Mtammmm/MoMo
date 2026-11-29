'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { t } from '@/i18n/vi';

const DEVICE_H = 844 + 2 * 12; // screen + bezel

function useClock() {
  const [now, setNow] = useState('');
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false }));
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** iOS-style status bar: time on the left, signal / wifi / battery on the right, island in the middle. */
function StatusBar() {
  const time = useClock();
  return (
    <div className="device-status" aria-hidden>
      <span className="w-[86px] text-center text-[16px] font-semibold tracking-tight">{time}</span>
      <span className="flex w-[86px] items-center justify-center gap-[5px]">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 11.5l2.3-2.6a3.2 3.2 0 00-4.6 0L8 11.5z" /><path d="M3.9 7a5.9 5.9 0 018.2 0l1.4-1.6a8.1 8.1 0 00-11 0L3.9 7z" /><path d="M1.4 4.2a9.6 9.6 0 0113.2 0L16 2.6a11.8 11.8 0 00-16 0l1.4 1.6z" /></svg>
        <svg width="27" height="13" viewBox="0 0 27 13" fill="none"><rect x=".5" y=".5" width="22" height="12" rx="3.5" stroke="currentColor" opacity=".4" /><rect x="2" y="2" width="16" height="9" rx="2" fill="currentColor" /><path d="M24.5 4.5v4c.8-.3 1.5-1.1 1.5-2s-.7-1.7-1.5-2z" fill="currentColor" opacity=".4" /></svg>
      </span>
    </div>
  );
}

/**
 * Desktop: the app runs inside an iPhone frame (like an Xcode preview), scaled to fit the window.
 * Phone: the frame disappears and the app fills the screen (installable as a PWA).
 * The screen is the containing block for fixed elements, and #portal-root hosts sheets and menus,
 * so everything that pops up stays inside the phone.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerHeight - 72) / DEVICE_H));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // New screen → start at the top (the window no longer scrolls, the phone screen does).
  // Layout effect: runs before the page's own effects, so the chat can still scroll to its last message.
  useLayoutEffect(() => {
    document.getElementById('app-scroll')?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="device-stage">
      <div className="device-wrap" style={{ zoom: scale }}>
        <p className="device-label" aria-hidden>iPhone · 390 × 844</p>
        <div className="device">
          <span className="device-btn device-btn-action" aria-hidden />
          <span className="device-btn device-btn-vol-up" aria-hidden />
          <span className="device-btn device-btn-vol-down" aria-hidden />
          <span className="device-btn device-btn-power" aria-hidden />
          <div className="device-screen">
            <StatusBar />
            <div className="device-island" aria-hidden />
            <div id="app-scroll" className="device-scroll">{children}</div>
            <div id="portal-root" />
            <div className="device-home" aria-hidden />
          </div>
        </div>
        <p className="device-caption">{t('badge.prototype')}</p>
      </div>
    </div>
  );
}
