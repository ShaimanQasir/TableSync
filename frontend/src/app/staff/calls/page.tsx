import type { Metadata } from 'next';
import { CallsBoard } from '@/features/staff/calls/calls-board';

export const metadata: Metadata = { title: 'Calls' };

export default function CallsPage() {
  return <CallsBoard />;
}
