import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { Providers } from '@/components/Providers';
import './globals.css';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam-pro',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Lên Kèo – Bản thử nghiệm ý tưởng',
  description: 'Bản thử nghiệm ý tưởng – MoMo Tech Contest 2026',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#D42A87' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="font-sans antialiased">
        {/* Phone frame: 390 px wide, centred on desktop (spec 0.3). No overflow clip, so sticky bars work. */}
        <div className="relative mx-auto min-h-dvh w-full max-w-[390px] bg-bg sm:my-6 sm:min-h-[844px] sm:rounded-xl sm:shadow-sheet">
          <Providers>{children}</Providers>
        </div>
      </body>
    </html>
  );
}
