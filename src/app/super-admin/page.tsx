'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Clock,
  ShieldAlert,
  CalendarOff,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { RestaurantStatusBadge } from '@/components/super-admin/restaurant-status-badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/client/api';
import { formatDateTime } from '@/lib/utils';
import type { Restaurant } from '@/types';

interface RestaurantsResponse {
  restaurants: Restaurant[];
  stats: {
    total: number;
    active: number;
    pending: number;
    approved: number;
    suspended: number;
    expired: number;
    rejected: number;
    deactivated: number;
  };
}

export default function SuperAdminDashboardPage() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['super-admin-restaurants'],
    queryFn: () => apiFetch<RestaurantsResponse>('/api/super-admin/restaurants'),
  });

  const approveMutation = useMutation({
    mutationFn: (restaurantId: string) =>
      apiFetch(`/api/super-admin/restaurants/${restaurantId}/lifecycle`, {
        method: 'POST',
        body: JSON.stringify({ action: 'approve', activateImmediately: true }),
      }),
    onSuccess: () => {
      toast.success('Restaurant approved and activated.');
      queryClient.invalidateQueries({ queryKey: ['super-admin-restaurants'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    },
  });

  const stats = data?.stats;
  const pendingList = (data?.restaurants ?? []).filter((r) => r.status === 'pending');
  const recentList = (data?.restaurants ?? []).slice(0, 6);

  return (
    <RoleGuard allowedRoles={['super_admin']} requireOperational={false}>
      <AppShell title="Super Admin Overview">
        <div className="space-y-6">
          {/* Metric Cards */}
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                {
                  label: 'Total Restaurants',
                  value: stats?.total ?? 0,
                  icon: Building2,
                  tone: 'text-stone-700 bg-stone-100',
                },
                {
                  label: 'Active',
                  value: stats?.active ?? 0,
                  icon: CheckCircle2,
                  tone: 'text-emerald-700 bg-emerald-50',
                },
                {
                  label: 'Pending Approvals',
                  value: stats?.pending ?? 0,
                  icon: Clock,
                  tone: 'text-amber-700 bg-amber-50',
                },
                {
                  label: 'Suspended',
                  value: stats?.suspended ?? 0,
                  icon: ShieldAlert,
                  tone: 'text-red-700 bg-red-50',
                },
                {
                  label: 'Expired',
                  value: stats?.expired ?? 0,
                  icon: CalendarOff,
                  tone: 'text-orange-700 bg-orange-50',
                },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <Card key={stat.label}>
                    <CardContent className="p-5 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-stone-500">
                          {stat.label}
                        </p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">
                          {stat.value}
                        </p>
                      </div>
                      <div className={`rounded-lg p-2.5 ${stat.tone}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Pending Approval Queue */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Pending Approvals</CardTitle>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/super-admin/restaurants">
                    Manage All <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {pendingList.length === 0 ? (
                  <p className="py-6 text-center text-sm text-stone-500">
                    No restaurants awaiting approval.
                  </p>
                ) : (
                  pendingList.map((rest) => (
                    <div
                      key={rest.restaurantId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-stone-200 p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900 truncate">
                          {rest.restaurantName}
                        </p>
                        <p className="text-xs text-stone-500">
                          {rest.ownerName} • {rest.email}
                        </p>
                        <p className="text-[11px] text-stone-400">
                          Applied {formatDateTime(rest.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          onClick={() => approveMutation.mutate(rest.restaurantId)}
                          disabled={approveMutation.isPending}
                        >
                          Approve & Activate
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Recent Registrations */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Recent Registrations</CardTitle>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/super-admin/audit-logs">
                    Audit Logs <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="divide-y divide-stone-100">
                {recentList.length === 0 ? (
                  <p className="py-6 text-center text-sm text-stone-500">
                    No restaurants registered yet.
                  </p>
                ) : (
                  recentList.map((rest) => (
                    <div
                      key={rest.restaurantId}
                      className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-stone-900 truncate">
                          {rest.restaurantName}
                        </p>
                        <p className="text-xs text-stone-500 truncate">
                          {rest.address}
                        </p>
                      </div>
                      <RestaurantStatusBadge status={rest.status} />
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
