import type { MetadataRoute } from 'next';

// Lets members add Velox Connect to their phone's home screen, with POS and directory shortcuts.
export default function manifest(): MetadataRoute.Manifest {
  const icon = [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }];
  return {
    name: 'Velox Connect',
    short_name: 'Velox',
    description: 'Your NFC business card, catalog, leads and Velox Pay wallets.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#09090b',
    theme_color: '#09090b',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Velox Pay POS', short_name: 'POS', url: '/pos', icons: icon },
      { name: 'Founder directory', short_name: 'Directory', url: '/directory', icons: icon },
    ],
  };
}
