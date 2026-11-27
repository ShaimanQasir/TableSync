import type { Metadata } from 'next';
import { StartRedirect } from '@/features/start/start-redirect';

export const metadata: Metadata = { title: 'Opening' };

export default function StartPage() {
  return <StartRedirect />;
}
