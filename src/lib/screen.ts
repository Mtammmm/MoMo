'use client';
import { useEffect, useState } from 'react';

/** The app scrolls inside #app-scroll (the phone screen), not the window. */
export const appScroller = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.getElementById('app-scroll'));

/** Radix portals render into the phone screen so sheets and menus stay inside the device frame. */
export function usePortalContainer(): HTMLElement | null {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.getElementById('portal-root')), []);
  return el;
}
