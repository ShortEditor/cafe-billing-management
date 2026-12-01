'use client';

import React from 'react';
import { Truck, CheckCircle2, UserCheck, Utensils } from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import {
  useRealtimeOrders,
  useRealtimeTables,
} from '@/hooks/use-restaurant-realtime';
import { apiFetch } from '@/lib/client/api';
import { formatTimeAgo } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Order } from '@/types';

export default function CaptainDashboardPage() {
  const { user } = useAuth();
  const { data: orders } = useRealtimeOrders(user?.restaurantId);
  const { data: tables } = useRealtimeTables(user?.restaurantId);

  const readyOrders = orders.filter(
    (o) =>
      o.orderStatus !== 'cancelled' &&
      o.orderStatus !== 'draft' &&
      o.serviceStatus === 'ready'
  );
  const assignedOrders = orders.filter(
    (o) =>
      o.orderStatus !== 'cancelled' && o.serviceStatus === 'assigned'
  );
  const deliveredOrders = orders.filter(
    (o) => o.serviceStatus === 'delivered'
  );

  async function handleServiceAction(
    orderId: string,
    action: 'assign' | 'deliver'
  ) {
    try {
      await apiFetch(`/api/restaurant/orders/${orderId}/service`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      toast.success(
        action === 'assign'
          ? 'Order assigned to you.'
          : 'Order delivery confirmed!'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    }
  }

  function renderCards(list: Order[], mode: 'ready' | 'assigned' | 'delivered') {
    if (list.length === 0) {
      return (
        <Card>
          <CardContent className="py-12 text-center text-sm text-stone-500">
            No orders in this stage.
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.map((order) => (
          <Card key={order.orderId}>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-base">{order.orderNumber}</CardTitle>
                  <p className="text-xs text-stone-500">
                    {order.orderType === 'dine_in'
                      ? order.tableName || `Table #${order.tableNumber}`
                      : 'Takeaway'}{' '}
                    • {formatTimeAgo(order.updatedAt)}
                  </p>
                </div>
                <Badge
                  variant={
                    mode === 'ready'
                      ? 'warning'
                      : mode === 'assigned'
                        ? 'info'
                        : 'success'
                  }
                >
                  {order.serviceStatus}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1 border-y border-stone-100 py-2 text-sm">
                {order.items
                  .filter((i) => !i.rejected)
                  .map((i) => (
                    <div key={i.lineId} className="flex justify-between">
                      <span>
                        {i.quantity}x {i.name}
                        {i.variantName ? ` (${i.variantName})` : ''}
                      </span>
                    </div>
                  ))}
              </div>

              {order.assignedCaptainName && (
                <p className="text-xs text-stone-500">
                  Captain: <strong>{order.assignedCaptainName}</strong>
                </p>
              )}

              <div className="flex gap-2">
                {mode === 'ready' && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => handleServiceAction(order.orderId, 'assign')}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Claim Order
                  </Button>
                )}
                {(mode === 'ready' || mode === 'assigned') && (
                  <Button
                    size="sm"
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                    onClick={() => handleServiceAction(order.orderId, 'deliver')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm Delivery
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
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin', 'captain']}>
      <AppShell title="Captain Service Dashboard">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-stone-600">
              <Truck className="h-4 w-4 text-amber-700" />
              <span>Workflow: Ready → Assigned → Delivered</span>
            </div>
            <Badge variant="success">Live Sync</Badge>
          </div>

          <Tabs defaultValue="ready">
            <TabsList>
              <TabsTrigger value="ready">
                Ready ({readyOrders.length})
              </TabsTrigger>
              <TabsTrigger value="assigned">
                Assigned ({assignedOrders.length})
              </TabsTrigger>
              <TabsTrigger value="delivered">
                Delivered ({deliveredOrders.length})
              </TabsTrigger>
              <TabsTrigger value="tables">
                Tables ({tables.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="ready">
              {renderCards(readyOrders, 'ready')}
            </TabsContent>
            <TabsContent value="assigned">
              {renderCards(assignedOrders, 'assigned')}
            </TabsContent>
            <TabsContent value="delivered">
              {renderCards(deliveredOrders, 'delivered')}
            </TabsContent>
            <TabsContent value="tables">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {tables.map((t) => (
                  <Card key={t.tableId}>
                    <CardContent className="p-4 text-center space-y-1.5">
                      <Utensils className="h-4 w-4 mx-auto text-stone-400" />
                      <p className="font-semibold text-sm">{t.tableName}</p>
                      <Badge
                        variant={
                          t.status === 'available'
                            ? 'success'
                            : t.status === 'occupied'
                              ? 'warning'
                              : 'secondary'
                        }
                      >
                        {t.status}
                      </Badge>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </AppShell>
    </RoleGuard>
  );
}
