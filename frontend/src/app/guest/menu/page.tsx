import type { Metadata } from 'next';
import { MenuView } from '@/features/guest/menu/menu-view';

export const metadata: Metadata = { title: 'Menu' };

export default function GuestMenuPage() {
  return <MenuView />;
}
