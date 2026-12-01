'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  IndianRupee,
  ShoppingBag,
  Clock,
  CheckCircle2,
  Grid2x2,
  Users,
  ArrowRight,
  UtensilsCrossed,
  ChefHat,
  BarChart3,
} from 'lucide-react';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/providers/auth-provider';
import {
  useRealtimeOrders,
  useRealtimeTables,
} from '@/hooks/use-restaurant-realtime';
import { apiFetch } from '@/lib/client/api';
import { formatCurrency } from '@/lib/utils';
import type { StaffMember } from '@/types';

export default function SuperAdminDashboardPage() {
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
        bestSellingItems: {
          itemId: string;
          name: string;
          quantity: number;
          revenue: number;
        }[];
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
    const staffList = staffData?.staff ?? [];
    const activeStaff = staffList.filter((s) => s.active).length;

    return {
      todaySales,
      todayOrdersCount: todayOrders.length,
      pendingOrders,
      readyOrders,
      totalTables: tables.length,
      activeStaff,
      staffList,
    };
  }, [orders, tables, staffData?.staff]);

  return (
    <RoleGuard allowedRoles={['super_admin']} requireOperational={false}>
      <AppShell title="Super Admin — Cafe Control Center">
        <div className="space-y-6">
          {/* KPI Row */}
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
                label: 'Active Kitchen',
                value: metrics.pendingOrders,
                icon: Clock,
                tone: 'bg-sky-50 text-sky-700',
              },
              {
                label: 'Ready to Serve',
                value: metrics.readyOrders,
                icon: CheckCircle2,
                tone: 'bg-violet-50 text-violet-700',
              },
              {
                label: 'Tables',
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

          {/* Quick Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                title: 'Staff & Roles',
                desc: 'Create Cashiers, Kitchen Managers, Captains & Managers',
                href: '/admin/staff',
                icon: Users,
              },
              {
                title: 'Menu & Categories',
                desc: 'Edit items, prices, taxes, variants & availability',
                href: '/admin/menu',
                icon: UtensilsCrossed,
              },
              {
                title: 'POS & Kitchen',
                desc: 'Open live counter POS or Kitchen Display',
                href: '/pos',
                icon: ChefHat,
              },
              {
                title: 'Sales Reports',
                desc: 'Daily, weekly & monthly sales & staff activity',
                href: '/admin/reports',
                icon: BarChart3,
              },
            ].map((q) => {
              const Icon = q.icon;
              return (
                <Link key={q.href} href={q.href}>
                  <Card className="h-full hover:border-amber-600 transition-colors cursor-pointer">
                    <CardContent className="p-4 flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm text-stone-900">
                          {q.title}
                        </p>
                        <p className="mt-1 text-xs text-stone-500">{q.desc}</p>
                      </div>
                      <Icon className="h-5 w-5 text-amber-700 shrink-0" />
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Staff Roster */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">
                  Cafe Staff ({metrics.staffList.length})
                </CardTitle>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/admin/staff">
                    Manage Staff <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="divide-y divide-stone-100">
                {metrics.staffList.length === 0 ? (
                  <p className="py-8 text-center text-sm text-stone-500">
                    No staff added yet. Create your team in Staff Management.
                  </p>
                ) : (
                  metrics.staffList.slice(0, 8).map((member) => (
                    <div
                      key={member.uid}
                      className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-stone-900 truncate">
                          {member.name}
                        </p>
                        <p className="text-xs text-stone-500 truncate">
                          {member.email}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline">{member.role}</Badge>
                        <Badge
                          variant={member.active ? 'success' : 'secondary'}
                        >
                          {member.active ? 'Active' : 'Disabled'}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Popular Items */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Top Selling Items</CardTitle>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/admin/reports">
                    Full Reports <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {(weeklyReport?.bestSellingItems ?? []).length === 0 ? (
                  <p className="py-8 text-center text-sm text-stone-500">
                    No item sales recorded yet.
                  </p>
                ) : (
                  (weeklyReport?.bestSellingItems ?? [])
                    .slice(0, 6)
                    .map((item, idx) => (
                      <div
                        key={item.itemId}
                        className="flex items-center justify-between text-sm"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Badge variant="secondary">{idx + 1}</Badge>
                          <span className="truncate font-medium text-stone-800">
                            {item.name}
                          </span>
                        </div>
                        <span className="tabular-nums text-stone-600 shrink-0">
                          {item.quantity} sold •{' '}
                          {formatCurrency(item.revenue, currency)}
                        </span>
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
