import type { Metadata } from 'next';
import { MenuScreen } from '@/features/staff/menu/menu-screen';

export const metadata: Metadata = { title: 'Menu' };

export default function MenuPage() {
  return <MenuScreen />;
}
