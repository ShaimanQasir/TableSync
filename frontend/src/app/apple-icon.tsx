import { brandIcon } from '@/lib/brand-icon';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** iOS rounds the corners itself, so the square is filled edge to edge. */
export default function AppleIcon() {
  return brandIcon(180, { maskable: true });
}
