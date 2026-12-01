'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { apiFetch } from '@/lib/client/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { StaffMember, UserRole } from '@/types';

export default function StaffManagementPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'cashier' as Exclude<UserRole, 'super_admin'>,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['restaurant-staff'],
    queryFn: () => apiFetch<{ staff: StaffMember[] }>('/api/restaurant/staff'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/restaurant/staff', {
        method: 'POST',
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      toast.success('Staff account created.');
      setModalOpen(false);
      setForm({ name: '', email: '', phone: '', password: '', role: 'cashier' });
      queryClient.invalidateQueries({ queryKey: ['restaurant-staff'] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Failed to create staff.'),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: {
      uid: string;
      active?: boolean;
      role?: Exclude<UserRole, 'super_admin'>;
    }) =>
      apiFetch(`/api/restaurant/staff/${payload.uid}`, {
        method: 'PATCH',
        body: JSON.stringify({
          active: payload.active,
          role: payload.role,
        }),
      }),
    onSuccess: () => {
      toast.success('Staff member updated.');
      queryClient.invalidateQueries({ queryKey: ['restaurant-staff'] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Update failed.'),
  });

  const staffList = data?.staff ?? [];

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin']}>
      <AppShell title="Staff Management">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              Restaurant Team ({staffList.length})
            </CardTitle>
            <Button onClick={() => setModalOpen(true)}>
              <UserPlus className="h-4 w-4" />
              Add Staff Member
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="py-8 text-center text-sm text-stone-500">
                Loading staff...
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-xs uppercase text-stone-500">
                      <th className="py-3 pr-4">Name</th>
                      <th className="py-3 pr-4">Email & Phone</th>
                      <th className="py-3 pr-4">Role</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Active</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {staffList.map((member) => (
                      <tr key={member.uid}>
                        <td className="py-3 pr-4 font-medium text-stone-900">
                          {member.name}
                        </td>
                        <td className="py-3 pr-4">
                          <p className="text-stone-800">{member.email}</p>
                          <p className="text-xs text-stone-500">{member.phone}</p>
                        </td>
                        <td className="py-3 pr-4">
                          <select
                            value={member.role}
                            onChange={(e) =>
                              updateMutation.mutate({
                                uid: member.uid,
                                role: e.target.value as Exclude<
                                  UserRole,
                                  'super_admin'
                                >,
                              })
                            }
                            className="h-8 rounded-md border border-stone-300 bg-white px-2 text-xs"
                          >
                            <option value="restaurant_admin">Restaurant Admin</option>
                            <option value="cashier">Cashier</option>
                            <option value="kitchen_manager">Kitchen Manager</option>
                            <option value="captain">Captain</option>
                          </select>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={member.active ? 'success' : 'secondary'}>
                            {member.active ? 'Active' : 'Disabled'}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <Switch
                            checked={member.active}
                            onCheckedChange={(checked) =>
                              updateMutation.mutate({
                                uid: member.uid,
                                active: checked,
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Staff Account</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, email: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Phone</Label>
                  <Input
                    value={form.phone}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, phone: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Initial Password</Label>
                  <Input
                    type="password"
                    value={form.password}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, password: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Role</Label>
                  <select
                    value={form.role}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        role: e.target.value as Exclude<UserRole, 'super_admin'>,
                      }))
                    }
                    className="h-9 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="cashier">Cashier</option>
                    <option value="kitchen_manager">Kitchen Manager</option>
                    <option value="captain">Captain</option>
                    <option value="restaurant_admin">Restaurant Admin</option>
                  </select>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending}
              >
                Create Staff
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AppShell>
    </RoleGuard>
  );
}
