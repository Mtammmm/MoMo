import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { Providers } from '@/components/Providers';
import { PhoneFrame } from '@/components/PhoneFrame';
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
  applicationName: 'Lên Kèo',
  appleWebApp: { capable: true, title: 'Lên Kèo', statusBarStyle: 'default' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#FFFFFF' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="font-sans antialiased">
        {/* Spec 0.3: on desktop the app runs inside a 390 × 844 iPhone frame; on a phone it fills the screen. */}
        <PhoneFrame>
          <Providers>{children}</Providers>
        </PhoneFrame>
      </body>
    </html>
  );
}
