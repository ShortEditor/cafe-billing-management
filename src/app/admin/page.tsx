'use client';

import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  IndianRupee,
  ShoppingBag,
  Clock,
  CheckCircle2,
  Grid2x2,
  Users,
} from 'lucide-react';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/providers/auth-provider';
import {
  useRealtimeOrders,
  useRealtimeTables,
} from '@/hooks/use-restaurant-realtime';
import { apiFetch } from '@/lib/client/api';
import { formatCurrency } from '@/lib/utils';
import type { StaffMember } from '@/types';

export default function RestaurantAdminDashboardPage() {
  const { user, restaurant } = useAuth();
  const currency = restaurant?.settings?.currency || 'INR';

  const { data: orders } = useRealtimeOrders(user?.restaurantId);
  const { data: tables } = useRealtimeTables(user?.restaurantId);

  const { data: staffData } = useQuery({
    queryKey: ['restaurant-staff'],
    queryFn: () => apiFetch<{ staff: StaffMember[] }>('/api/restaurant/staff'),
    enabled: Boolean(user?.restaurantId),
  });

  const { data: weeklyReport } = useQuery({
    queryKey: ['restaurant-reports-weekly'],
    queryFn: () =>
      apiFetch<{
        dailySeries: { date: string; sales: number; orders: number }[];
        bestSellingItems: { itemId: string; name: string; quantity: number; revenue: number }[];
      }>('/api/restaurant/reports?range=weekly'),
    enabled: Boolean(user?.restaurantId),
  });

  const metrics = useMemo(() => {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const todayOrders = orders.filter(
      (o) =>
        o.createdAt.startsWith(todayPrefix) &&
        o.orderStatus !== 'draft' &&
        o.orderStatus !== 'cancelled'
    );
    const todaySales = todayOrders.reduce((acc, o) => acc + o.total, 0);
    const pendingOrders = orders.filter((o) =>
      ['placed', 'preparing'].includes(o.orderStatus)
    ).length;
    const readyOrders = orders.filter((o) => o.orderStatus === 'ready').length;
    const activeStaff = (staffData?.staff ?? []).filter((s) => s.active).length;

    return {
      todaySales,
      todayOrdersCount: todayOrders.length,
      pendingOrders,
      readyOrders,
      totalTables: tables.length,
      activeStaff,
    };
  }, [orders, tables, staffData?.staff]);

  const series = weeklyReport?.dailySeries ?? [];
  const maxSales = Math.max(1, ...series.map((d) => d.sales));

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin']}>
      <AppShell title="Restaurant Dashboard">
        <div className="space-y-6">
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {[
              {
                label: "Today's Sales",
                value: formatCurrency(metrics.todaySales, currency),
                icon: IndianRupee,
                tone: 'bg-emerald-50 text-emerald-700',
              },
              {
                label: "Today's Orders",
                value: metrics.todayOrdersCount,
                icon: ShoppingBag,
                tone: 'bg-amber-50 text-amber-700',
              },
              {
                label: 'Pending Orders',
                value: metrics.pendingOrders,
                icon: Clock,
                tone: 'bg-sky-50 text-sky-700',
              },
              {
                label: 'Ready Orders',
                value: metrics.readyOrders,
                icon: CheckCircle2,
                tone: 'bg-violet-50 text-violet-700',
              },
              {
                label: 'Total Tables',
                value: metrics.totalTables,
                icon: Grid2x2,
                tone: 'bg-stone-100 text-stone-700',
              },
              {
                label: 'Active Staff',
                value: metrics.activeStaff,
                icon: Users,
                tone: 'bg-orange-50 text-orange-700',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <Card key={card.label}>
                  <CardContent className="p-4 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-stone-500 truncate">
                        {card.label}
                      </p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-stone-900 truncate">
                        {card.value}
                      </p>
                    </div>
                    <div className={`rounded-lg p-2 shrink-0 ${card.tone}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Sales Chart */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">7-Day Sales Trend</CardTitle>
              </CardHeader>
              <CardContent>
                {series.length === 0 ? (
                  <p className="py-12 text-center text-sm text-stone-500">
                    Place orders to visualize daily sales trends.
                  </p>
                ) : (
                  <div className="flex items-end gap-3 h-52 pt-4">
                    {series.map((day) => {
                      const heightPct = Math.max(
                        8,
                        Math.round((day.sales / maxSales) * 100)
                      );
                      return (
                        <div
                          key={day.date}
                          className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                        >
                          <span className="text-[11px] font-medium tabular-nums text-stone-600">
                            {formatCurrency(day.sales, currency)}
                          </span>
                          <div
                            className="w-full max-w-12 rounded-t-md bg-amber-600 transition-all"
                            style={{ height: `${heightPct}%` }}
                            title={`${day.date}: ${day.orders} orders`}
                          />
                          <span className="text-[11px] text-stone-500">
                            {day.date.slice(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Popular Menu Items */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Popular Menu Items</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(weeklyReport?.bestSellingItems ?? []).length === 0 ? (
                  <p className="py-10 text-center text-sm text-stone-500">
                    No item sales recorded yet.
                  </p>
                ) : (
                  (weeklyReport?.bestSellingItems ?? []).slice(0, 6).map((item, idx) => (
                    <div
                      key={item.itemId}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant="secondary">{idx + 1}</Badge>
                        <span className="truncate font-medium text-stone-800">
                          {item.name}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-semibold tabular-nums text-stone-900">
                          {item.quantity} sold
                        </p>
                        <p className="text-[11px] text-stone-500 tabular-nums">
                          {formatCurrency(item.revenue, currency)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </AppShell>
    </RoleGuard>
  );
}
