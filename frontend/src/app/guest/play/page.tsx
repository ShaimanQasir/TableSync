import type { Metadata } from 'next';
import { PlayView } from '@/features/guest/play/play-view';

export const metadata: Metadata = { title: 'Play' };

export default function GuestPlayPage() {
  return <PlayView />;
}
