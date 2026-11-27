import type { MetadataRoute } from 'next';
import { ROUTES } from '@/config/routes';
import { BRAND_COLOR } from '@/lib/brand-icon';

/** Makes TableSync installable ("Add to Home screen"); the installed app opens the right screen for whoever uses it. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'TableSync',
    short_name: 'TableSync',
    description: 'Scan, order and split the bill. Live kitchen display and table management for restaurants.',
    start_url: ROUTES.start,
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: BRAND_COLOR,
    theme_color: BRAND_COLOR,
    categories: ['food', 'business', 'productivity'],
    icons: [
      { src: '/icon/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon/maskable', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Scan a table', url: ROUTES.scan },
      { name: 'Staff sign in', url: ROUTES.login },
    ],
  };
}
