// Line icons in the style of the MoMo app (2px stroke, rounded joins).
import type { ReactNode, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 24, children, ...rest }: P & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const ChevronLeft = (p: P) => <Svg {...p}><path d="M15 18l-6-6 6-6" /></Svg>;
export const ChevronRight = (p: P) => <Svg {...p}><path d="M9 18l6-6-6-6" /></Svg>;
export const ChevronDown = (p: P) => <Svg {...p}><path d="M6 9l6 6 6-6" /></Svg>;
export const More = (p: P) => (
  <Svg {...p}><circle cx="5" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="19" cy="12" r="1.2" fill="currentColor" /></Svg>
);
export const Send = (p: P) => <Svg {...p}><path d="M5 12h13M13 6l6 6-6 6" /></Svg>;
export const Mic = (p: P) => <Svg {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" /></Svg>;
export const Check = (p: P) => <Svg {...p}><path d="M20 6L9 17l-5-5" /></Svg>;
export const Plus = (p: P) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>;
export const Close = (p: P) => <Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>;
export const Bell = (p: P) => <Svg {...p}><path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15L6 16z" /><path d="M10 20.5a2 2 0 004 0" /></Svg>;
export const Chat = (p: P) => <Svg {...p}><path d="M4 5h16v11H9l-4 3.5V16H4z" /><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" strokeWidth={2.6} /></Svg>;
export const Eye = (p: P) => <Svg {...p}><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></Svg>;
export const EyeOff = (p: P) => <Svg {...p}><path d="M3 3l18 18M10.6 5.6A10 10 0 0112 5.5c6.4 0 10 6.5 10 6.5a17 17 0 01-3.3 4M6.5 6.6A17 17 0 002 12s3.6 6.5 10 6.5a9.6 9.6 0 004.3-1" /></Svg>;
export const Copy = (p: P) => <Svg {...p}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" /></Svg>;
export const Share = (p: P) => <Svg {...p}><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6" /></Svg>;
export const Sparkle = (p: P) => (
  <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" aria-hidden="true" className={p.className}>
    <defs>
      <linearGradient id="spk" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#7B61FF" /><stop offset=".55" stopColor="#EB2F96" /><stop offset="1" stopColor="#FF8A3D" />
      </linearGradient>
    </defs>
    <circle cx="10" cy="11" r="6.5" fill="none" stroke="url(#spk)" strokeWidth="2" />
    <path d="M15 16l4.5 4.5" stroke="url(#spk)" strokeWidth="2" strokeLinecap="round" />
    <path d="M18.5 2.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="url(#spk)" />
  </svg>
);

// ---- Service icons (multi-colour, like the MoMo home grid) ----
export const IcTransfer = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8" /><path d="M14.5 9.5c-.5-.9-1.5-1.3-2.5-1.3-1.4 0-2.4.7-2.4 1.8 0 2.6 5.1 1.4 5.1 4 0 1.1-1.1 1.9-2.6 1.9-1.1 0-2.1-.5-2.6-1.4M12 6.8v1.4M12 15.8v1.4" /><path d="M2.5 7.5l2-2.5M3.5 4h3" /></Svg>;
export const IcBank = (p: P) => <Svg {...p}><path d="M3 9l9-5 9 5M5 9v9M19 9v9M3 20h18" /><path d="M14 11.2c-.4-.6-1.1-.9-1.9-.9-1 0-1.8.5-1.8 1.3 0 1.9 3.8 1 3.8 2.9 0 .8-.8 1.4-2 1.4-.8 0-1.6-.4-2-1M12 9.4v.9M12 16.2v.9" /></Svg>;
export const IcBill = (p: P) => <Svg {...p}><path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z" /><path d="M9 8h6M9 11.5h6M9 15h4" /></Svg>;
export const IcPhone = (p: P) => <Svg {...p}><rect x="7" y="2.5" width="11" height="19" rx="2.5" /><path d="M3 12h7M7.5 9.5L10 12l-2.5 2.5" /><path d="M14.5 9c-.3-.5-.8-.7-1.4-.7-.8 0-1.3.4-1.3 1 0 1.4 2.8.7 2.8 2.1 0 .6-.6 1-1.5 1-.6 0-1.1-.3-1.4-.7" /></Svg>;
export const IcFund = (p: P) => <Svg {...p}><circle cx="12" cy="6" r="2.5" /><circle cx="5.5" cy="9" r="2" /><circle cx="18.5" cy="9" r="2" /><path d="M3 15.5a3 3 0 015-2.2M21 15.5a3 3 0 00-5-2.2" /><circle cx="12" cy="15.5" r="4.5" /><path d="M13.3 14c-.3-.4-.8-.6-1.3-.6-.7 0-1.2.3-1.2.9 0 1.2 2.6.6 2.6 1.9 0 .6-.6 1-1.4 1-.6 0-1.1-.3-1.4-.7" /></Svg>;
export const IcTravel = (p: P) => <Svg {...p}><rect x="6" y="6" width="12" height="13.5" rx="2" /><path d="M9.5 6V3.5h5V6M9.5 9.5v6.5M14.5 9.5v6.5M8.5 19.5v1.5M15.5 19.5v1.5" /></Svg>;
export const IcCinema = (p: P) => <Svg {...p}><circle cx="7.5" cy="6" r="2.8" /><circle cx="14" cy="5.5" r="2.3" /><rect x="3" y="9.5" width="13" height="9" rx="1.5" /><path d="M16 12.5l5-2.5v8l-5-2.5" /></Svg>;
export const IcGrid = (p: P) => <Svg {...p}><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><circle cx="17" cy="7" r="3.5" /><path d="M7 13.5l3.5 7h-7z" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></Svg>;
export const IcKeo = (p: P) => <Svg {...p}><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /><path d="M9 14.2l2 2 4-4" /></Svg>;
export const IcTopup = (p: P) => <Svg {...p}><rect x="3.5" y="5" width="17" height="14" rx="3" /><path d="M8 12h8M13 9l3 3-3 3" /></Svg>;
export const IcReceive = (p: P) => <Svg {...p}><rect x="3.5" y="6" width="17" height="12" rx="2.5" /><path d="M12.8 10.2c-.3-.4-.7-.6-1.2-.6-.7 0-1.1.3-1.1.8 0 1.1 2.4.6 2.4 1.7 0 .5-.5.9-1.3.9-.5 0-1-.2-1.3-.6M11.6 9v.6M11.6 13.4v.6M17 9.5l-1.5 1.5L17 12.5" /></Svg>;
export const IcQr = (p: P) => <Svg {...p}><rect x="4" y="4" width="6" height="6" rx="1.2" /><rect x="14" y="4" width="6" height="6" rx="1.2" /><rect x="4" y="14" width="6" height="6" rx="1.2" /><path d="M14 14h2v2M20 14v6M17 18v2M14 18v2" /></Svg>;
export const IcWallet = (p: P) => <Svg {...p}><path d="M4 8h16v11a1 1 0 01-1 1H5a1 1 0 01-1-1z" /><path d="M4 8l2.5-4h11L20 8M9 12h6" /></Svg>;
export const IcScan = (p: P) => <Svg {...p}><path d="M4 9V6a2 2 0 012-2h3M15 4h3a2 2 0 012 2v3M20 15v3a2 2 0 01-2 2h-3M9 20H6a2 2 0 01-2-2v-3M4 12h16" /></Svg>;
export const IcHome = (p: P) => <Svg {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" /><path d="M7.5 10.5v-1a1.5 1.5 0 013 0v1M10.5 10.5v-1a1.5 1.5 0 013 0v1M7.5 16v-1a1.5 1.5 0 013 0v1M10.5 16v-1a1.5 1.5 0 013 0v1" strokeWidth={1.5} /></Svg>;
export const IcGift = (p: P) => <Svg {...p}><rect x="3.5" y="8" width="17" height="12.5" rx="2" /><path d="M3.5 12h17M12 8v12.5M12 8c-1-3-5-4-5-1.5S12 8 12 8zm0 0c1-3 5-4 5-1.5S12 8 12 8z" /><path d="M9 17.5l6-4" /></Svg>;
export const IcHistory = (p: P) => <Svg {...p}><path d="M15 3H6a2 2 0 00-2 2v14a2 2 0 002 2h5" /><path d="M8 8h6M8 12h4" /><circle cx="16.5" cy="16.5" r="4.5" /><path d="M16.5 14.5v2l1.4 1.2" /></Svg>;
export const IcUser = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="10" r="3" /><path d="M6.5 18.2c1.2-2 3.2-3 5.5-3s4.3 1 5.5 3" /></Svg>;
export const IcGuard = (p: P) => <Svg {...p}><path d="M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z" /><path d="M9 12l2 2 4-4" /></Svg>;
