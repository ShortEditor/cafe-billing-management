'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  CheckCircle2,
  XCircle,
  PauseCircle,
  PlayCircle,
  CalendarClock,
  Eye,
  PowerOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { RestaurantStatusBadge } from '@/components/super-admin/restaurant-status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { apiFetch } from '@/lib/client/api';
import { formatDateTime } from '@/lib/utils';
import type { Restaurant, RestaurantStatus } from '@/types';
import type { RestaurantLifecycleAction } from '@/lib/domain/lifecycle';

export default function SuperAdminRestaurantsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(
    null
  );
  const [actionDialog, setActionDialog] = useState<{
    restaurant: Restaurant;
    action: RestaurantLifecycleAction;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [expiryDateInput, setExpiryDateInput] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['super-admin-restaurants'],
    queryFn: () =>
      apiFetch<{ restaurants: Restaurant[] }>('/api/super-admin/restaurants'),
  });

  const lifecycleMutation = useMutation({
    mutationFn: (payload: {
      restaurantId: string;
      action: RestaurantLifecycleAction;
      reason?: string;
      expiryDate?: string | null;
    }) =>
      apiFetch(
        `/api/super-admin/restaurants/${payload.restaurantId}/lifecycle`,
        {
          method: 'POST',
          body: JSON.stringify({
            action: payload.action,
            reason: payload.reason,
            expiryDate: payload.expiryDate,
            activateImmediately: true,
          }),
        }
      ),
    onSuccess: (_, vars) => {
      toast.success(`Action "${vars.action}" completed.`);
      setActionDialog(null);
      setReason('');
      setExpiryDateInput('');
      queryClient.invalidateQueries({ queryKey: ['super-admin-restaurants'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Lifecycle action failed.');
    },
  });

  const filtered = useMemo(() => {
    const list = data?.restaurants ?? [];
    return list.filter((r) => {
      const matchesStatus =
        statusFilter === 'all' || r.status === (statusFilter as RestaurantStatus);
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        r.restaurantName.toLowerCase().includes(q) ||
        r.ownerName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [data?.restaurants, search, statusFilter]);

  function openAction(restaurant: Restaurant, action: RestaurantLifecycleAction) {
    setReason('');
    if (action === 'renew' || action === 'reactivate' || action === 'approve') {
      const d = new Date(Date.now() + 30 * 86_400_000);
      setExpiryDateInput(d.toISOString().slice(0, 10));
    } else {
      setExpiryDateInput('');
    }
    setActionDialog({ restaurant, action });
  }

  function submitActionDialog() {
    if (!actionDialog) return;
    const expiryIso = expiryDateInput
      ? new Date(`${expiryDateInput}T23:59:59.000Z`).toISOString()
      : undefined;
    lifecycleMutation.mutate({
      restaurantId: actionDialog.restaurant.restaurantId,
      action: actionDialog.action,
      reason: reason.trim() || undefined,
      expiryDate: expiryIso,
    });
  }

  return (
    <RoleGuard allowedRoles={['super_admin']} requireOperational={false}>
      <AppShell title="Restaurant Management">
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <CardTitle className="text-base">Registered Restaurants</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-stone-400" />
                  <Input
                    placeholder="Search name, owner, email..."
                    className="pl-8"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-9 rounded-lg border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="active">Active</option>
                  <option value="approved">Approved</option>
                  <option value="suspended">Suspended</option>
                  <option value="expired">Expired</option>
                  <option value="rejected">Rejected</option>
                  <option value="deactivated">Deactivated</option>
                </select>
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <p className="py-8 text-center text-sm text-stone-500">
                  Loading restaurants...
                </p>
              ) : filtered.length === 0 ? (
                <p className="py-8 text-center text-sm text-stone-500">
                  No matching restaurants found.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 text-left text-xs uppercase text-stone-500">
                        <th className="py-3 pr-4">Restaurant</th>
                        <th className="py-3 pr-4">Owner</th>
                        <th className="py-3 pr-4">Status</th>
                        <th className="py-3 pr-4">Expiry Date</th>
                        <th className="py-3 pr-4">Registered</th>
                        <th className="py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {filtered.map((rest) => (
                        <tr key={rest.restaurantId} className="hover:bg-stone-50/60">
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-stone-900">
                              {rest.restaurantName}
                            </p>
                            <p className="text-xs text-stone-500">{rest.phone}</p>
                          </td>
                          <td className="py-3 pr-4">
                            <p className="text-stone-900">{rest.ownerName}</p>
                            <p className="text-xs text-stone-500">{rest.email}</p>
                          </td>
                          <td className="py-3 pr-4">
                            <RestaurantStatusBadge status={rest.status} />
                          </td>
                          <td className="py-3 pr-4 text-xs text-stone-600">
                            {rest.expiryDate
                              ? new Date(rest.expiryDate).toLocaleDateString()
                              : 'No expiry'}
                          </td>
                          <td className="py-3 pr-4 text-xs text-stone-500">
                            {formatDateTime(rest.createdAt)}
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setSelectedRestaurant(rest)}
                                title="View Details"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>

                              {rest.status === 'pending' && (
                                <>
                                  <Button
                                    size="sm"
                                    onClick={() => openAction(rest, 'approve')}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => openAction(rest, 'reject')}
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Reject
                                  </Button>
                                </>
                              )}

                              {rest.status === 'approved' && (
                                <Button
                                  size="sm"
                                  onClick={() => openAction(rest, 'activate')}
                                >
                                  <PlayCircle className="h-3.5 w-3.5" />
                                  Activate
                                </Button>
                              )}

                              {rest.status === 'active' && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openAction(rest, 'renew')}
                                  >
                                    <CalendarClock className="h-3.5 w-3.5" />
                                    Expiry
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => openAction(rest, 'suspend')}
                                  >
                                    <PauseCircle className="h-3.5 w-3.5" />
                                    Suspend
                                  </Button>
                                </>
                              )}

                              {(rest.status === 'suspended' ||
                                rest.status === 'expired' ||
                                rest.status === 'deactivated') && (
                                <Button
                                  size="sm"
                                  onClick={() => openAction(rest, 'reactivate')}
                                >
                                  <PlayCircle className="h-3.5 w-3.5" />
                                  Reactivate
                                </Button>
                              )}

                              {rest.status === 'active' && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => openAction(rest, 'deactivate')}
                                  title="Deactivate"
                                >
                                  <PowerOff className="h-3.5 w-3.5 text-stone-500" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Details Dialog */}
        <Dialog
          open={Boolean(selectedRestaurant)}
          onOpenChange={(open) => !open && setSelectedRestaurant(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{selectedRestaurant?.restaurantName}</DialogTitle>
              <DialogDescription>
                Tenant ID: {selectedRestaurant?.restaurantId}
              </DialogDescription>
            </DialogHeader>
            {selectedRestaurant && (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-stone-500">Status</span>
                  <RestaurantStatusBadge status={selectedRestaurant.status} />
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Owner</span>
                  <span className="font-medium">{selectedRestaurant.ownerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Email</span>
                  <span>{selectedRestaurant.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Phone</span>
                  <span>{selectedRestaurant.phone}</span>
                </div>
                <div>
                  <span className="text-stone-500 block">Address</span>
                  <p className="mt-0.5 text-stone-800">{selectedRestaurant.address}</p>
                </div>
                {selectedRestaurant.rejectionReason && (
                  <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
                    <strong>Rejection Reason:</strong>{' '}
                    {selectedRestaurant.rejectionReason}
                  </div>
                )}
                {selectedRestaurant.suspensionReason && (
                  <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
                    <strong>Suspension Reason:</strong>{' '}
                    {selectedRestaurant.suspensionReason}
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Lifecycle Action Dialog */}
        <Dialog
          open={Boolean(actionDialog)}
          onOpenChange={(open) => !open && setActionDialog(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="capitalize">
                {actionDialog?.action} Restaurant
              </DialogTitle>
              <DialogDescription>
                {actionDialog?.restaurant.restaurantName}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {(actionDialog?.action === 'reject' ||
                actionDialog?.action === 'suspend' ||
                actionDialog?.action === 'deactivate') && (
                <div className="space-y-1.5">
                  <Label>Reason</Label>
                  <Textarea
                    placeholder="Provide a clear reason (shown to restaurant owner)..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
              )}

              {(actionDialog?.action === 'approve' ||
                actionDialog?.action === 'renew' ||
                actionDialog?.action === 'reactivate') && (
                <div className="space-y-1.5">
                  <Label>Expiry Date</Label>
                  <Input
                    type="date"
                    value={expiryDateInput}
                    onChange={(e) => setExpiryDateInput(e.target.value)}
                  />
                </div>
              )}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setActionDialog(null)}>
                Cancel
              </Button>
              <Button
                variant={
                  actionDialog?.action === 'reject' ||
                  actionDialog?.action === 'suspend'
                    ? 'destructive'
                    : 'default'
                }
                onClick={submitActionDialog}
                disabled={lifecycleMutation.isPending}
              >
                Confirm {actionDialog?.action}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AppShell>
    </RoleGuard>
  );
}
