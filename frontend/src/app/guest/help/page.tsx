import type { Metadata } from 'next';
import { HelpView } from '@/features/guest/help/help-view';

export const metadata: Metadata = { title: 'Help' };

export default function GuestHelpPage() {
  return <HelpView />;
}
