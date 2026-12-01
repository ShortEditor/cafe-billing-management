'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { XCircle } from 'lucide-react';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import { useRealtimeOrders } from '@/hooks/use-restaurant-realtime';
import { apiFetch } from '@/lib/client/api';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AdminOrdersPage() {
  const { user, restaurant } = useAuth();
  const currency = restaurant?.settings?.currency || 'INR';
  const { data: orders } = useRealtimeOrders(user?.restaurantId);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const sOk = statusFilter === 'all' || o.orderStatus === statusFilter;
      const qOk =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        (o.tableName || '').toLowerCase().includes(q);
      return sOk && qOk;
    });
  }, [orders, search, statusFilter]);

  async function cancelOrder(orderId: string) {
    try {
      await apiFetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'cancel',
          reason: 'Cancelled by Restaurant Admin',
        }),
      });
      toast.success('Order cancelled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cancel failed.');
    }
  }

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin']}>
      <AppShell title="All Restaurant Orders">
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <CardTitle className="text-base">
              Orders ({filtered.length})
            </CardTitle>
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Search order # or table..."
                className="w-56"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-lg border border-stone-300 bg-white px-3 text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="placed">Placed</option>
                <option value="preparing">Preparing</option>
                <option value="ready">Ready</option>
                <option value="delivered">Delivered</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-left text-xs uppercase text-stone-500">
                    <th className="py-3 pr-4">Order #</th>
                    <th className="py-3 pr-4">Type / Table</th>
                    <th className="py-3 pr-4">Items</th>
                    <th className="py-3 pr-4">Total</th>
                    <th className="py-3 pr-4">Order</th>
                    <th className="py-3 pr-4">Kitchen</th>
                    <th className="py-3 pr-4">Payment</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filtered.map((order) => (
                    <tr key={order.orderId}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-stone-900">
                          {order.orderNumber}
                        </p>
                        <p className="text-[11px] text-stone-400">
                          {formatDateTime(order.createdAt)}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        {order.orderType === 'dine_in'
                          ? order.tableName || `Table #${order.tableNumber}`
                          : 'Takeaway'}
                      </td>
                      <td className="py-3 pr-4 text-xs text-stone-600">
                        {order.items.reduce((s, i) => s + i.quantity, 0)} items
                      </td>
                      <td className="py-3 pr-4 font-semibold tabular-nums">
                        {formatCurrency(order.total, currency)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="outline">{order.orderStatus}</Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="secondary">{order.kitchenStatus}</Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            order.paymentStatus === 'paid'
                              ? 'success'
                              : order.paymentStatus === 'partially_paid'
                                ? 'warning'
                                : 'secondary'
                          }
                        >
                          {order.paymentStatus}
                        </Badge>
                      </td>
                      <td className="py-3 text-right space-x-1">
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/pos/billing?orderId=${order.orderId}`}>
                            Billing
                          </Link>
                        </Button>
                        {order.orderStatus !== 'completed' &&
                          order.orderStatus !== 'cancelled' &&
                          order.paymentStatus !== 'paid' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => cancelOrder(order.orderId)}
                              title="Cancel Order"
                            >
                              <XCircle className="h-4 w-4 text-red-600" />
                            </Button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </AppShell>
    </RoleGuard>
  );
}
