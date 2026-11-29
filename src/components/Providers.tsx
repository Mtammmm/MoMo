'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { clearStreaming, useKeo } from '@/store/keo';
import { t } from '@/i18n/vi';
import { Toaster } from './Toast';

function Splash() {
  return (
    <div className="splash-screen banknote flex min-h-[var(--app-h)] flex-col items-center justify-center px-8 text-center text-white">
      <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-white text-4xl shadow-sheet" aria-hidden>🗓️</div>
      <h1 className="mt-5 text-display">Lên Kèo</h1>
      <p className="mt-1 text-body opacity-90">Rủ hội bạn đi chơi, MoMo lo phần còn lại</p>
      <p className="mt-8 rounded-pill bg-white/20 px-3 py-1.5 text-micro">{t('badge.prototype')}</p>
    </div>
  );
}

/** Rehydrates the persisted demo store on the client, then shows the app (splash on first open). */
export function Providers({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [splash, setSplash] = useState(true);

  useEffect(() => {
    void Promise.resolve(useKeo.persist.rehydrate()).then(() => {
      clearStreaming();
      setReady(true);
    });
    const seen = sessionStorage.getItem('lenkeo-splash');
    sessionStorage.setItem('lenkeo-splash', '1');
    const timer = setTimeout(() => setSplash(false), seen ? 0 : 1100);
    return () => clearTimeout(timer);
  }, []);

  if (!ready || splash) return <Splash />;
  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
