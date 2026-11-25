import type { ItemState, OrderState, TableStatus } from '@tablesync/contracts';
import { Badge } from '@/components/ui/badge';
import { humanize } from '@/lib/format';
import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'brand';

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'bg-muted text-muted-foreground',
  info: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  warning: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  success: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  danger: 'bg-red-500/15 text-red-700 dark:text-red-300',
  brand: 'bg-primary/15 text-primary',
};

const TABLE_TONE: Record<TableStatus, Tone> = {
  FREE: 'neutral', SEATED: 'info', ORDERED: 'brand', FOOD_READY: 'success', NEEDS_HELP: 'danger', BILL_REQUESTED: 'warning', PAYING: 'warning',
};
const ORDER_TONE: Record<OrderState, Tone> = { PENDING_APPROVAL: 'warning', APPROVED: 'success', REJECTED: 'danger', CANCELLED: 'neutral' };
const ITEM_TONE: Record<ItemState, Tone> = { QUEUED: 'neutral', COOKING: 'brand', READY: 'success', SERVED: 'info', VOIDED: 'danger' };

export const TABLE_TONE_CLASS = (status: TableStatus): string => TONE_CLASS[TABLE_TONE[status]];

function Pill({ tone, label, className }: { tone: Tone; label: string; className?: string }) {
  return <Badge variant="secondary" className={cn('border-0 font-medium', TONE_CLASS[tone], className)}>{label}</Badge>;
}

export const TableStatusBadge = ({ status }: { status: TableStatus }) => <Pill tone={TABLE_TONE[status]} label={humanize(status)} />;
export const OrderStateBadge = ({ state }: { state: OrderState }) => <Pill tone={ORDER_TONE[state]} label={humanize(state)} />;
export const ItemStateBadge = ({ state }: { state: ItemState }) => <Pill tone={ITEM_TONE[state]} label={humanize(state)} />;
export const ToneBadge = ({ tone, children }: { tone: Tone; children: string }) => <Pill tone={tone} label={children} />;
