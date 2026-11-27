import { brandIcon } from '@/lib/brand-icon';

/** Served as /icon/<id>; the manifest lists the install sizes. */
export const ICONS = {
  '32': { size: 32, maskable: false },
  '192': { size: 192, maskable: false },
  '512': { size: 512, maskable: false },
  maskable: { size: 512, maskable: true },
} as const;

export function generateImageMetadata() {
  return Object.entries(ICONS).map(([id, { size }]) => ({ id, contentType: 'image/png', size: { width: size, height: size } }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  const icon = ICONS[(await id) as keyof typeof ICONS] ?? ICONS['192'];
  return brandIcon(icon.size, { maskable: icon.maskable });
}
