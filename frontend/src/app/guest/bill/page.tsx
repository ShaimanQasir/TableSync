import type { Metadata } from 'next';
import { BillView } from '@/features/guest/bill/bill-view';

export const metadata: Metadata = { title: 'Bill' };

export default function GuestBillPage() {
  return <BillView />;
}
