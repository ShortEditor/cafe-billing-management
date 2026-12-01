'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { apiFetch } from '@/lib/client/api';
import type { PlatformSettings } from '@/types';

export default function SuperAdminSettingsPage() {
  const { data } = useQuery({
    queryKey: ['platform-settings'],
    queryFn: () =>
      apiFetch<{ settings: PlatformSettings }>('/api/super-admin/settings'),
  });

  const [form, setForm] = useState({
    platformName: 'CafeFlow',
    defaultTrialDays: 30,
    autoApproveRestaurants: false,
    supportEmail: 'support@cafeflow.app',
    maintenanceMode: false,
  });

  useEffect(() => {
    if (data?.settings) {
      setForm({
        platformName: data.settings.platformName,
        defaultTrialDays: data.settings.defaultTrialDays,
        autoApproveRestaurants: data.settings.autoApproveRestaurants,
        supportEmail: data.settings.supportEmail,
        maintenanceMode: data.settings.maintenanceMode,
      });
    }
  }, [data?.settings]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/super-admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(form),
      }),
    onSuccess: () => toast.success('Platform settings saved.'),
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Failed to save settings.'),
  });

  return (
    <RoleGuard allowedRoles={['super_admin']} requireOperational={false}>
      <AppShell title="Platform Settings">
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-base">Global Platform Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label>Platform Name</Label>
              <Input
                value={form.platformName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, platformName: e.target.value }))
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Default Trial / Subscription Days</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.defaultTrialDays}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      defaultTrialDays: Number(e.target.value) || 30,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Support Email</Label>
                <Input
                  type="email"
                  value={form.supportEmail}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, supportEmail: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-stone-200 p-4">
              <div>
                <p className="text-sm font-medium text-stone-900">
                  Auto-Approve New Restaurants
                </p>
                <p className="text-xs text-stone-500">
                  When enabled, new registrations are activated immediately without manual review.
                </p>
              </div>
              <Switch
                checked={form.autoApproveRestaurants}
                onCheckedChange={(checked) =>
                  setForm((f) => ({ ...f, autoApproveRestaurants: checked }))
                }
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-stone-200 p-4">
              <div>
                <p className="text-sm font-medium text-stone-900">
                  Maintenance Mode
                </p>
                <p className="text-xs text-stone-500">
                  Signal scheduled maintenance across the platform.
                </p>
              </div>
              <Switch
                checked={form.maintenanceMode}
                onCheckedChange={(checked) =>
                  setForm((f) => ({ ...f, maintenanceMode: checked }))
                }
              />
            </div>

            <Button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
            >
              Save Settings
            </Button>
          </CardContent>
        </Card>
      </AppShell>
    </RoleGuard>
  );
}
