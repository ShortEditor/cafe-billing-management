'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/client/api';
import type { Restaurant } from '@/types';

export default function SuperAdminReportsPage() {
  const { data } = useQuery({
    queryKey: ['super-admin-restaurants'],
    queryFn: () =>
      apiFetch<{
        restaurants: Restaurant[];
        stats: Record<string, number>;
      }>('/api/super-admin/restaurants'),
  });

  const restaurants = data?.restaurants ?? [];
  const stats = data?.stats ?? {};
  const total = Math.max(1, stats.total ?? restaurants.length);

  const buckets = [
    { label: 'Active', count: stats.active ?? 0, color: 'bg-emerald-500' },
    { label: 'Pending', count: stats.pending ?? 0, color: 'bg-amber-500' },
    { label: 'Approved', count: stats.approved ?? 0, color: 'bg-sky-500' },
    { label: 'Suspended', count: stats.suspended ?? 0, color: 'bg-red-500' },
    { label: 'Expired', count: stats.expired ?? 0, color: 'bg-orange-500' },
    { label: 'Rejected', count: stats.rejected ?? 0, color: 'bg-rose-400' },
    { label: 'Deactivated', count: stats.deactivated ?? 0, color: 'bg-stone-400' },
  ];

  // Registration activity by date
  const byMonth = new Map<string, number>();
  for (const r of restaurants) {
    const key = r.createdAt.slice(0, 7);
    byMonth.set(key, (byMonth.get(key) ?? 0) + 1);
  }

  return (
    <RoleGuard allowedRoles={['super_admin']} requireOperational={false}>
      <AppShell title="Platform Reports">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Restaurant Lifecycle Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {buckets.map((b) => {
                const pct = Math.round((b.count / total) * 100);
                return (
                  <div key={b.label} className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium text-stone-700">{b.label}</span>
                      <span className="tabular-nums text-stone-600">
                        {b.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${b.color}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Monthly Registration Activity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {byMonth.size === 0 ? (
                <p className="text-sm text-stone-500">No registration history yet.</p>
              ) : (
                [...byMonth.entries()]
                  .sort((a, b) => b[0].localeCompare(a[0]))
                  .map(([month, count]) => (
                    <div
                      key={month}
                      className="flex items-center justify-between rounded-lg border border-stone-200 px-4 py-2.5 text-sm"
                    >
                      <span className="font-medium text-stone-800">{month}</span>
                      <span className="font-semibold tabular-nums text-amber-700">
                        {count} restaurant{count === 1 ? '' : 's'}
                      </span>
                    </div>
                  ))
              )}
            </CardContent>
          </Card>
        </div>
      </AppShell>
    </RoleGuard>
  );
}
