'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Edit3, Receipt, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import { useRealtimeOrders } from '@/hooks/use-restaurant-realtime';
import { usePosStore } from '@/stores/pos-store';
import { apiFetch } from '@/lib/client/api';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Order } from '@/types';

export default function PosOrdersPage() {
  const { user, restaurant } = useAuth();
  const router = useRouter();
  const loadOrder = usePosStore((s) => s.loadOrder);
  const currency = restaurant?.settings?.currency || 'INR';

  const { data: orders } = useRealtimeOrders(user?.restaurantId);

  const drafts = orders.filter((o) => o.orderStatus === 'draft');
  const active = orders.filter((o) =>
    ['placed', 'preparing', 'ready', 'delivered'].includes(o.orderStatus)
  );
  const history = orders.filter((o) =>
    ['completed', 'cancelled'].includes(o.orderStatus)
  );

  function openInPos(order: Order) {
    loadOrder(order);
    router.push('/pos');
  }

  async function cancelOrder(orderId: string) {
    try {
      await apiFetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'cancel', reason: 'Cancelled by cashier' }),
      });
      toast.success('Order cancelled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cancel failed.');
    }
  }

  function renderOrderList(list: Order[], allowEdit: boolean) {
    if (list.length === 0) {
      return (
        <Card>
          <CardContent className="py-10 text-center text-sm text-stone-500">
            No orders in this category.
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.map((order) => (
          <Card key={order.orderId}>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-stone-900">{order.orderNumber}</p>
                  <p className="text-xs text-stone-500">
                    {order.orderType === 'dine_in'
                      ? order.tableName || `Table #${order.tableNumber}`
                      : 'Takeaway'}{' '}
                    • {formatDateTime(order.createdAt)}
                  </p>
                </div>
                <Badge variant="outline">{order.orderStatus}</Badge>
              </div>

              <div className="text-xs text-stone-600 space-y-1 border-y border-stone-100 py-2">
                {order.items.slice(0, 4).map((i) => (
                  <div key={i.lineId} className="flex justify-between">
                    <span className={i.rejected ? 'line-through text-red-500' : ''}>
                      {i.quantity}x {i.name}
                    </span>
                    <span className="tabular-nums">
                      {formatCurrency(i.lineSubtotal, currency)}
                    </span>
                  </div>
                ))}
                {order.items.length > 4 && (
                  <p className="text-[11px] text-stone-400">
                    +{order.items.length - 4} more item(s)
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between">
                <span className="font-bold text-sm tabular-nums">
                  Total: {formatCurrency(order.total, currency)}
                </span>
                <Badge
                  variant={order.paymentStatus === 'paid' ? 'success' : 'secondary'}
                >
                  {order.paymentStatus}
                </Badge>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {allowEdit && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openInPos(order)}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {order.orderStatus === 'draft' ? 'Resume Draft' : 'Modify'}
                  </Button>
                )}
                {order.orderStatus !== 'draft' &&
                  order.orderStatus !== 'cancelled' && (
                    <Button size="sm" asChild>
                      <Link href={`/pos/billing?orderId=${order.orderId}`}>
                        <Receipt className="h-3.5 w-3.5" />
                        {order.billId ? 'View Bill' : 'Generate Bill'}
                      </Link>
                    </Button>
                  )}
                {allowEdit && order.paymentStatus !== 'paid' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => cancelOrder(order.orderId)}
                  >
                    <XCircle className="h-3.5 w-3.5 text-red-600" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin', 'cashier']}>
      <AppShell title="Orders & Drafts">
        <Tabs defaultValue="active">
          <TabsList>
            <TabsTrigger value="active">Active ({active.length})</TabsTrigger>
            <TabsTrigger value="drafts">Drafts ({drafts.length})</TabsTrigger>
            <TabsTrigger value="history">History ({history.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="active">{renderOrderList(active, true)}</TabsContent>
          <TabsContent value="drafts">{renderOrderList(drafts, true)}</TabsContent>
          <TabsContent value="history">
            {renderOrderList(history, false)}
          </TabsContent>
        </Tabs>
      </AppShell>
    </RoleGuard>
  );
}
