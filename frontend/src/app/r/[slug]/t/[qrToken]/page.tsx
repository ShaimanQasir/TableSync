import type { Metadata } from 'next';
import { TableEntry } from '@/features/guest/entry/table-entry';

export const metadata: Metadata = { title: 'Your table' };

export default async function TablePage({ params }: PageProps<'/r/[slug]/t/[qrToken]'>) {
  const { slug, qrToken } = await params;
  return <TableEntry slug={slug} qrToken={qrToken} />;
}
