import type { Metadata } from 'next';
import { OrdersView } from '@/features/guest/orders/orders-view';

export const metadata: Metadata = { title: 'Your orders' };

export default function GuestOrdersPage() {
  return <OrdersView />;
}
