import type { Metadata } from 'next';
import { MenuBoard } from '@/features/staff/menu/menu-board';

export const metadata: Metadata = { title: 'Menu' };

export default function MenuPage() {
  return <MenuBoard />;
}
