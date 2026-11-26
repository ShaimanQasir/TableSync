import type { Metadata } from 'next';
import { TablesManager } from '@/features/staff/tables/tables-manager';

export const metadata: Metadata = { title: 'Tables and QR' };

export default function TablesPage() {
  return <TablesManager />;
}
