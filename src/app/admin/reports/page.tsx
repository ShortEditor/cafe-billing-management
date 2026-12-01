'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import { apiFetch } from '@/lib/client/api';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface ReportResponse {
  summary: {
    totalSales: number;
    totalOrders: number;
    cancelledOrders: number;
    avgOrderValue: number;
    totalTax: number;
    totalDiscounts: number;
  };
  bestSellingItems: {
    itemId: string;
    name: string;
    quantity: number;
    revenue: number;
  }[];
  categoryPerformance: {
    categoryId: string;
    name: string;
    quantity: number;
    revenue: number;
  }[];
  paymentBreakdown: { method: string; count: number; amount: number }[];
  staffActivity: {
    uid: string;
    name: string;
    role: string;
    ordersCount: number;
    sales: number;
  }[];
}

export default function AdminReportsPage() {
  const { restaurant } = useAuth();
  const currency = restaurant?.settings?.currency || 'INR';
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>(
    'weekly'
  );
  const [startDate, setStartDate] = useState(
    new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));

  const { data, isLoading } = useQuery({
    queryKey: ['restaurant-reports', range, startDate, endDate],
    queryFn: () => {
      const qs =
        range === 'custom'
          ? `range=custom&start=${startDate}&end=${endDate}`
          : `range=${range}`;
      return apiFetch<ReportResponse>(`/api/restaurant/reports?${qs}`);
    },
  });

  const summary = data?.summary;

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin']}>
      <AppShell title="Reports & Analytics">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {(['daily', 'weekly', 'monthly', 'custom'] as const).map((r) => (
              <Button
                key={r}
                variant={range === r ? 'default' : 'outline'}
                size="sm"
                onClick={() => setRange(r)}
                className="capitalize"
              >
                {r}
              </Button>
            ))}
            {range === 'custom' && (
              <div className="flex items-center gap-2 ml-2">
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-40"
                />
                <span className="text-xs text-stone-500">to</span>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-40"
                />
              </div>
            )}
          </div>

          {/* Summary KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              {
                label: 'Total Sales',
                val: formatCurrency(summary?.totalSales ?? 0, currency),
              },
              { label: 'Total Orders', val: summary?.totalOrders ?? 0 },
              {
                label: 'Avg Order Value',
                val: formatCurrency(summary?.avgOrderValue ?? 0, currency),
              },
              {
                label: 'Tax Collected',
                val: formatCurrency(summary?.totalTax ?? 0, currency),
              },
              {
                label: 'Discounts',
                val: formatCurrency(summary?.totalDiscounts ?? 0, currency),
              },
              { label: 'Cancelled Orders', val: summary?.cancelledOrders ?? 0 },
            ].map((item) => (
              <Card key={item.label}>
                <CardContent className="p-4">
                  <p className="text-xs text-stone-500">{item.label}</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-stone-900">
                    {isLoading ? '...' : item.val}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Best-Selling Items</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {(data?.bestSellingItems ?? []).length === 0 ? (
                  <p className="text-sm text-stone-500">No data in range.</p>
                ) : (
                  data!.bestSellingItems.map((i) => (
                    <div
                      key={i.itemId}
                      className="flex justify-between text-sm border-b border-stone-100 pb-2 last:border-0"
                    >
                      <span className="font-medium text-stone-800">{i.name}</span>
                      <span className="tabular-nums text-stone-600">
                        {i.quantity} qty • {formatCurrency(i.revenue, currency)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Category Performance</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {(data?.categoryPerformance ?? []).length === 0 ? (
                  <p className="text-sm text-stone-500">No data in range.</p>
                ) : (
                  data!.categoryPerformance.map((c) => (
                    <div
                      key={c.categoryId}
                      className="flex justify-between text-sm border-b border-stone-100 pb-2 last:border-0"
                    >
                      <span className="font-medium text-stone-800">{c.name}</span>
                      <span className="tabular-nums text-stone-600">
                        {c.quantity} items • {formatCurrency(c.revenue, currency)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Payment Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {(data?.paymentBreakdown ?? []).length === 0 ? (
                  <p className="text-sm text-stone-500">No payments recorded.</p>
                ) : (
                  data!.paymentBreakdown.map((p) => (
                    <div
                      key={p.method}
                      className="flex justify-between text-sm border-b border-stone-100 pb-2 last:border-0"
                    >
                      <span className="uppercase font-medium text-stone-800">
                        {p.method}
                      </span>
                      <span className="tabular-nums text-stone-600">
                        {p.count} txns • {formatCurrency(p.amount, currency)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Staff Activity</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {(data?.staffActivity ?? []).length === 0 ? (
                  <p className="text-sm text-stone-500">No staff order activity.</p>
                ) : (
                  data!.staffActivity.map((s) => (
                    <div
                      key={s.uid}
                      className="flex justify-between text-sm border-b border-stone-100 pb-2 last:border-0"
                    >
                      <div>
                        <span className="font-medium text-stone-800">
                          {s.name}
                        </span>{' '}
                        <span className="text-xs text-stone-400">({s.role})</span>
                      </div>
                      <span className="tabular-nums text-stone-600">
                        {s.ordersCount} orders • {formatCurrency(s.sales, currency)}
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
