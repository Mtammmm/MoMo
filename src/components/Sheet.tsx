'use client';
import * as Dialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import { usePortalContainer } from '@/lib/screen';

/** Bottom sheet (radius xl, top corners only) on Radix Dialog. */
export function Sheet({ open, onOpenChange, title, description, children }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: string; description?: string; children: ReactNode;
}) {
  const container = usePortalContainer();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal container={container}>
        <Dialog.Overlay className="fixed inset-0 z-40 animate-fade-in bg-black/40" />
        <Dialog.Content
          className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[calc(var(--app-h)*0.88)] w-full max-w-[390px] animate-sheet-up overflow-y-auto rounded-t-xl bg-surface px-4 pb-[max(20px,var(--sab))] pt-2 shadow-sheet focus:outline-none"
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-pill bg-border" aria-hidden />
          <Dialog.Title className="text-title-2">{title}</Dialog.Title>
          {description ? (
            <Dialog.Description className="mt-1 text-caption text-text-2">{description}</Dialog.Description>
          ) : (
            <Dialog.Description className="sr-only">{title}</Dialog.Description>
          )}
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
