import type { Metadata } from 'next';
import { OrdersBoard } from '@/features/staff/orders/orders-board';

export const metadata: Metadata = { title: 'Orders' };

export default function OrdersPage() {
  return <OrdersBoard />;
}
