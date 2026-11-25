import type { Metadata } from 'next';
import { FloorBoard } from '@/features/staff/floor/floor-board';

export const metadata: Metadata = { title: 'Floor' };

export default function FloorPage() {
  return <FloorBoard />;
}
