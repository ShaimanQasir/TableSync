import { BarChart3, BellRing, ChefHat, ClipboardList, LayoutGrid, QrCode, UtensilsCrossed, Users, type LucideIcon } from 'lucide-react';
import type { MemberRole } from '@tablesync/contracts';
import { canOpen, ROUTES } from '@/config/routes';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const ITEMS: NavItem[] = [
  { href: ROUTES.staff.floor, label: 'Floor', icon: LayoutGrid },
  { href: ROUTES.staff.orders, label: 'Orders', icon: ClipboardList },
  { href: ROUTES.staff.kitchen, label: 'Kitchen', icon: ChefHat },
  { href: ROUTES.staff.calls, label: 'Service requests', icon: BellRing },
  { href: ROUTES.staff.menu, label: 'Menu', icon: UtensilsCrossed },
  { href: ROUTES.staff.tables, label: 'Tables & QR', icon: QrCode },
  { href: ROUTES.staff.reports, label: 'Reports', icon: BarChart3 },
  { href: ROUTES.staff.team, label: 'Team', icon: Users },
];

/** The sidebar entries one role may open (the same rule the proxy enforces). */
export const navFor = (role: MemberRole | null): NavItem[] => ITEMS.filter((item) => canOpen(role, item.href));
