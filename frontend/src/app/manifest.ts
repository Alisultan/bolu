import type { MetadataRoute } from 'next';

// Lets people install the website on their phone's home screen like an app.
export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Bolu: Split Expenses',
    short_name: 'Bolu',
    description: 'Split expenses with family and friends, in any currency.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f4f5f7',
    theme_color: '#059669',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
