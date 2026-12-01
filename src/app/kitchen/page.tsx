'use client';

import React, { useMemo, useState } from 'react';
import {
  ChefHat,
  Clock,
  CheckCircle2,
  Flame,
  AlertTriangle,
  Ban,
} from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import { useRealtimeKots } from '@/hooks/use-restaurant-realtime';
import { apiFetch } from '@/lib/client/api';
import { formatTimeAgo } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { KOT, KotStatus } from '@/types';

const KOT_STATUS_BADGE: Record<
  KotStatus,
  { label: string; variant: 'warning' | 'info' | 'default' | 'success' | 'destructive' }
> = {
  new: { label: 'New', variant: 'warning' },
  accepted: { label: 'Accepted', variant: 'info' },
  preparing: { label: 'Preparing', variant: 'default' },
  ready: { label: 'Ready', variant: 'success' },
  rejected: { label: 'Rejected', variant: 'destructive' },
};

export default function KitchenDisplayPage() {
  const { user } = useAuth();
  const { data: kots, loading } = useRealtimeKots(user?.restaurantId);
  const [filter, setFilter] = useState<'active' | 'ready' | 'all'>('active');

  const visibleKots = useMemo(() => {
    const ordered = [...kots].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
    if (filter === 'active') {
      return ordered.filter((k) =>
        ['new', 'accepted', 'preparing'].includes(k.status)
      );
    }
    if (filter === 'ready') {
      return ordered.filter((k) => k.status === 'ready');
    }
    return ordered;
  }, [kots, filter]);

  async function updateKot(kotId: string, body: Record<string, unknown>) {
    try {
      await apiFetch(`/api/restaurant/kots/${kotId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'KOT update failed.');
    }
  }

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin', 'kitchen_manager']}>
      <AppShell title="Kitchen Display System (KDS)">
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              value={filter}
              onValueChange={(v) => setFilter(v as 'active' | 'ready' | 'all')}
            >
              <TabsList>
                <TabsTrigger value="active">
                  Active Queue (
                  {
                    kots.filter((k) =>
                      ['new', 'accepted', 'preparing'].includes(k.status)
                    ).length
                  }
                  )
                </TabsTrigger>
                <TabsTrigger value="ready">
                  Ready ({kots.filter((k) => k.status === 'ready').length})
                </TabsTrigger>
                <TabsTrigger value="all">All ({kots.length})</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full font-medium">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Firestore Sync
            </div>
          </div>

          {loading ? (
            <p className="py-12 text-center text-sm text-stone-500">
              Connecting to kitchen queue...
            </p>
          ) : visibleKots.length === 0 ? (
            <Card>
              <CardContent className="py-14 text-center space-y-2">
                <ChefHat className="h-10 w-10 text-stone-300 mx-auto" />
                <p className="text-sm font-medium text-stone-700">
                  No kitchen tickets in this view.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {visibleKots.map((kot: KOT) => {
                const badge = KOT_STATUS_BADGE[kot.status];
                const isAmendment = kot.type === 'amendment';
                const isCancellation = kot.type === 'cancellation';

                return (
                  <Card
                    key={kot.kotId}
                    className={`flex flex-col justify-between border-2 ${
                      isCancellation
                        ? 'border-red-400 bg-red-50/30'
                        : isAmendment
                          ? 'border-amber-500 bg-amber-50/30'
                          : kot.status === 'new'
                            ? 'border-amber-300'
                            : 'border-stone-200'
                    }`}
                  >
                    <CardHeader className="pb-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-base text-stone-900">
                            {kot.kotNumber}
                          </span>
                          {isAmendment && (
                            <Badge variant="warning" className="gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              AMENDMENT
                            </Badge>
                          )}
                          {isCancellation && (
                            <Badge variant="destructive">CANCELLATION</Badge>
                          )}
                        </div>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </div>

                      <div className="flex items-center justify-between text-xs text-stone-600">
                        <span className="font-semibold">
                          {kot.orderNumber} •{' '}
                          {kot.orderType === 'dine_in'
                            ? kot.tableName || `Table #${kot.tableNumber}`
                            : 'Takeaway'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-stone-500">
                          <Clock className="h-3 w-3" />
                          {formatTimeAgo(kot.createdAt)}
                        </span>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      <div className="divide-y divide-stone-100 border-y border-stone-200 py-1">
                        {kot.items.map((item) => (
                          <div
                            key={`${kot.kotId}_${item.lineId}`}
                            className="py-2 flex items-start justify-between gap-2"
                          >
                            <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                              <input
                                type="checkbox"
                                checked={item.ready}
                                disabled={
                                  kot.status === 'ready' ||
                                  kot.status === 'rejected' ||
                                  item.rejected
                                }
                                onChange={(e) =>
                                  updateKot(kot.kotId, {
                                    toggleItemLineId: item.lineId,
                                    itemReady: e.target.checked,
                                  })
                                }
                                className="mt-1 h-4 w-4 accent-emerald-600"
                              />
                              <div className="text-sm">
                                <p
                                  className={`font-semibold ${
                                    item.rejected
                                      ? 'line-through text-red-500'
                                      : item.ready
                                        ? 'line-through text-emerald-700'
                                        : 'text-stone-900'
                                  }`}
                                >
                                  {isAmendment ? (
                                    <span
                                      className={
                                        item.quantityDelta >= 0
                                          ? 'text-emerald-700 mr-1'
                                          : 'text-red-600 mr-1'
                                      }
                                    >
                                      {item.quantityDelta >= 0
                                        ? `+${item.quantityDelta}`
                                        : item.quantityDelta}
                                    </span>
                                  ) : (
                                    <span className="mr-1.5">
                                      {item.quantity}x
                                    </span>
                                  )}
                                  {item.name}
                                  {item.variantName
                                    ? ` (${item.variantName})`
                                    : ''}
                                </p>
                                {item.modifiers?.length > 0 && (
                                  <p className="text-xs text-stone-500">
                                    +{' '}
                                    {item.modifiers
                                      .map((m) => m.name)
                                      .join(', ')}
                                  </p>
                                )}
                                {item.notes && (
                                  <p className="text-xs italic text-amber-800">
                                    Note: {item.notes}
                                  </p>
                                )}
                              </div>
                            </label>

                            {!item.rejected &&
                              kot.status !== 'ready' &&
                              kot.status !== 'rejected' && (
                                <button
                                  type="button"
                                  title="Mark item unavailable / reject"
                                  onClick={() =>
                                    updateKot(kot.kotId, {
                                      rejectItemLineId: item.lineId,
                                      rejectionNote: 'Unavailable in kitchen',
                                    })
                                  }
                                  className="text-stone-400 hover:text-red-600 p-1 cursor-pointer"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </button>
                              )}
                          </div>
                        ))}
                      </div>

                      {kot.notes && (
                        <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                          Order Note: {kot.notes}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {kot.status === 'new' && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1"
                            onClick={() =>
                              updateKot(kot.kotId, { status: 'accepted' })
                            }
                          >
                            Accept Ticket
                          </Button>
                        )}
                        {(kot.status === 'new' || kot.status === 'accepted') && (
                          <Button
                            size="sm"
                            className="flex-1"
                            onClick={() =>
                              updateKot(kot.kotId, { status: 'preparing' })
                            }
                          >
                            <Flame className="h-3.5 w-3.5" />
                            Start Preparing
                          </Button>
                        )}
                        {(kot.status === 'accepted' ||
                          kot.status === 'preparing') && (
                          <Button
                            size="sm"
                            className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                            onClick={() =>
                              updateKot(kot.kotId, { status: 'ready' })
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Mark Ready
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </AppShell>
    </RoleGuard>
  );
}
