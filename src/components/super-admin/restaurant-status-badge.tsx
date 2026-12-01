import { Badge } from '@/components/ui/badge';
import type { RestaurantStatus } from '@/types';

const STATUS_STYLE: Record<
  RestaurantStatus,
  { label: string; variant: 'success' | 'warning' | 'info' | 'destructive' | 'secondary' }
> = {
  active: { label: 'Active', variant: 'success' },
  pending: { label: 'Pending Approval', variant: 'warning' },
  approved: { label: 'Approved', variant: 'info' },
  suspended: { label: 'Suspended', variant: 'destructive' },
  expired: { label: 'Expired', variant: 'destructive' },
  rejected: { label: 'Rejected', variant: 'destructive' },
  deactivated: { label: 'Deactivated', variant: 'secondary' },
};

export function RestaurantStatusBadge({ status }: { status: RestaurantStatus }) {
  const cfg = STATUS_STYLE[status] ?? { label: status, variant: 'secondary' as const };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
