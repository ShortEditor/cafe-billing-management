'use client';

import React, { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import { apiFetch } from '@/lib/client/api';
import { uploadRestaurantAsset } from '@/lib/client/storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function RestaurantSettingsPage() {
  const { user, restaurant, refreshSession } = useAuth();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    restaurantName: '',
    phone: '',
    address: '',
    logoUrl: '' as string | null,
    settings: {
      currency: 'INR',
      defaultTaxRate: 5,
      serviceChargeRate: 0,
      receiptHeader: '',
      receiptFooter: 'Thank you for visiting!',
      allowOrderModification: true,
      autoAssignCaptain: false,
    },
  });

  useEffect(() => {
    if (restaurant) {
      setForm({
        restaurantName: restaurant.restaurantName,
        phone: restaurant.phone,
        address: restaurant.address,
        logoUrl: restaurant.logoUrl,
        settings: restaurant.settings,
      });
    }
  }, [restaurant]);

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !user?.restaurantId) return;
    setUploading(true);
    try {
      const url = await uploadRestaurantAsset(user.restaurantId, 'logo', file);
      setForm((f) => ({ ...f, logoUrl: url }));
      toast.success('Logo uploaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      await apiFetch('/api/restaurant/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          restaurantName: form.restaurantName,
          phone: form.phone,
          address: form.address,
          logoUrl: form.logoUrl || null,
          settings: form.settings,
        }),
      });
      await refreshSession();
      toast.success('Restaurant settings updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin']}>
      <AppShell title="Restaurant Profile & Settings">
        <div className="max-w-3xl space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Restaurant Profile</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Restaurant Name</Label>
                  <Input
                    value={form.restaurantName}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, restaurantName: e.target.value }))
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
              <div className="space-y-1.5">
                <Label>Address</Label>
                <Textarea
                  value={form.address}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, address: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Restaurant Logo</Label>
                <div className="flex items-center gap-3">
                  <Input
                    value={form.logoUrl || ''}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, logoUrl: e.target.value || null }))
                    }
                    placeholder="https://..."
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium hover:bg-stone-50 shrink-0">
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? 'Uploading...' : 'Upload Logo'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleLogoUpload}
                    />
                  </label>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Billing, Receipt & Operational Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label>Currency Code</Label>
                  <Input
                    value={form.settings.currency}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        settings: {
                          ...f.settings,
                          currency: e.target.value.toUpperCase(),
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Default Tax Rate (%)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={form.settings.defaultTaxRate}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        settings: {
                          ...f.settings,
                          defaultTaxRate: Number(e.target.value) || 0,
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Service Charge (%)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={form.settings.serviceChargeRate}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        settings: {
                          ...f.settings,
                          serviceChargeRate: Number(e.target.value) || 0,
                        },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Receipt Header</Label>
                <Input
                  value={form.settings.receiptHeader}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      settings: { ...f.settings, receiptHeader: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Receipt Footer</Label>
                <Input
                  value={form.settings.receiptFooter}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      settings: { ...f.settings, receiptFooter: e.target.value },
                    }))
                  }
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border border-stone-200 p-3.5">
                <div>
                  <p className="text-sm font-medium text-stone-900">
                    Allow Cashier Order Modification
                  </p>
                  <p className="text-xs text-stone-500">
                    Allows cashiers to modify placed orders and emit Amendment KOTs.
                  </p>
                </div>
                <Switch
                  checked={form.settings.allowOrderModification}
                  onCheckedChange={(checked) =>
                    setForm((f) => ({
                      ...f,
                      settings: { ...f.settings, allowOrderModification: checked },
                    }))
                  }
                />
              </div>

              <Button onClick={handleSave} disabled={saving}>
                {saving ? 'Saving...' : 'Save Settings'}
              </Button>
            </CardContent>
          </Card>
        </div>
      </AppShell>
    </RoleGuard>
  );
}
