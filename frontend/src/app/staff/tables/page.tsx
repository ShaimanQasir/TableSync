import type { Metadata } from 'next';
import { QrBoard } from '@/features/staff/tables/qr-board';

export const metadata: Metadata = { title: 'Tables and QR' };

export default function QrPage() {
  return <QrBoard />;
}
