'use client';
import { create } from 'zustand';
import { cx, uid } from '@/lib/util';

type ToastKind = 'info' | 'success' | 'error';
interface ToastItem { id: string; kind: ToastKind; text: string; }

const useToasts = create<{ items: ToastItem[] }>(() => ({ items: [] }));

/** Spec Toast: info / success / error, auto-dismiss after 3s. */
export function toast(text: string, kind: ToastKind = 'info') {
  const id = uid('t');
  useToasts.setState((s) => ({ items: [...s.items.slice(-2), { id, kind, text }] }));
  setTimeout(() => useToasts.setState((s) => ({ items: s.items.filter((x) => x.id !== id) })), 3000);
}

const KIND: Record<ToastKind, string> = {
  info: 'bg-[#2B2B33] text-white',
  success: 'bg-success-soft text-success-ink border border-success/30',
  error: 'bg-error-soft text-error-ink border border-error/30',
};

export function Toaster() {
  const items = useToasts((s) => s.items);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(var(--status-h)+10px)] z-[70] mx-auto flex w-full max-w-[390px] flex-col items-center gap-2 px-4">
      {items.map((i) => (
        <div key={i.id} role="status" className={cx('pointer-events-auto w-full animate-fade-in rounded-md px-4 py-3 text-caption shadow-sheet', KIND[i.kind])}>
          {i.text}
        </div>
      ))}
    </div>
  );
}
