import type { MetadataRoute } from 'next';

/** PWA manifest: "Thêm vào màn hình chính" opens Lên Kèo full screen, like a native app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Lên Kèo – Bản thử nghiệm ý tưởng',
    short_name: 'Lên Kèo',
    description: 'Bản thử nghiệm ý tưởng – MoMo Tech Contest 2026',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F5F5F7',
    theme_color: '#FFFFFF',
    lang: 'vi',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
