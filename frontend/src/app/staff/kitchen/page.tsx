import type { Metadata } from 'next';
import { KitchenBoard } from '@/features/staff/kitchen/kitchen-board';

export const metadata: Metadata = { title: 'Kitchen' };

export default function KitchenPage() {
  return <KitchenBoard />;
}
