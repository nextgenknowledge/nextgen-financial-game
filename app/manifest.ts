import type { MetadataRoute } from 'next';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

// Static export: the manifest is written once at build time
export const dynamic = 'force-static';

/**
 * Lets Fin City be added to a phone's Home Screen and open full screen like an app, with no
 * browser address bar or tab bar over the game.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Fin City',
    short_name: 'Fin City',
    description: 'A free financial literacy game for kids and teens by NextGen Knowledge.',
    start_url: `${BASE}/`,
    scope: `${BASE}/`,
    display: 'fullscreen',
    orientation: 'landscape',
    background_color: '#0f1a3d',
    theme_color: '#0f1a3d',
    icons: [
      { src: `${BASE}/icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${BASE}/icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `${BASE}/icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
