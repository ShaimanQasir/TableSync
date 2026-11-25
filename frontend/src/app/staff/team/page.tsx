import type { Metadata } from 'next';
import { TeamBoard } from '@/features/staff/team/team-board';

export const metadata: Metadata = { title: 'Team' };

export default function TeamPage() {
  return <TeamBoard />;
}
