'use client';

import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import { useRealtimeTables } from '@/hooks/use-restaurant-realtime';
import { apiFetch } from '@/lib/client/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { RestaurantTable, TableStatus } from '@/types';

const STATUS_BADGE: Record<
  TableStatus,
  { label: string; variant: 'success' | 'warning' | 'info' | 'secondary' }
> = {
  available: { label: 'Available', variant: 'success' },
  occupied: { label: 'Occupied', variant: 'warning' },
  reserved: { label: 'Reserved', variant: 'info' },
  disabled: { label: 'Disabled', variant: 'secondary' },
};

export default function TablesManagementPage() {
  const { user } = useAuth();
  const { data: tables } = useRealtimeTables(user?.restaurantId);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RestaurantTable | null>(null);
  const [form, setForm] = useState({
    tableName: '',
    tableNumber: 1,
    capacity: 4,
    status: 'available' as TableStatus,
    active: true,
  });

  function openNew() {
    setEditing(null);
    const nextNumber =
      tables.length > 0 ? Math.max(...tables.map((t) => t.tableNumber)) + 1 : 1;
    setForm({
      tableName: `Table ${nextNumber}`,
      tableNumber: nextNumber,
      capacity: 4,
      status: 'available',
      active: true,
    });
    setModalOpen(true);
  }

  function openEdit(table: RestaurantTable) {
    setEditing(table);
    setForm({
      tableName: table.tableName,
      tableNumber: table.tableNumber,
      capacity: table.capacity,
      status: table.status,
      active: table.active,
    });
    setModalOpen(true);
  }

  async function saveTable() {
    try {
      if (editing) {
        await apiFetch(`/api/restaurant/tables/${editing.tableId}`, {
          method: 'PATCH',
          body: JSON.stringify(form),
        });
        toast.success('Table updated.');
      } else {
        await apiFetch('/api/restaurant/tables', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        toast.success('Table created.');
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save table.');
    }
  }

  async function deleteTable(tableId: string) {
    try {
      await apiFetch(`/api/restaurant/tables/${tableId}`, { method: 'DELETE' });
      toast.success('Table deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin']}>
      <AppShell title="Table Management">
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-stone-600">
              Manage dining tables, seating capacity, and real-time availability.
            </p>
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" />
              Add Table
            </Button>
          </div>

          {tables.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-stone-500">
                No tables configured yet. Add your first table to enable dine-in POS orders.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {tables.map((table) => {
                const badge = STATUS_BADGE[table.status];
                return (
                  <Card key={table.tableId}>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-xs font-medium text-stone-400">
                            #{table.tableNumber}
                          </p>
                          <h3 className="text-base font-bold text-stone-900">
                            {table.tableName}
                          </h3>
                        </div>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-stone-600">
                        <Users className="h-3.5 w-3.5" />
                        <span>Capacity: {table.capacity} seats</span>
                      </div>
                      <div className="flex justify-end gap-1 border-t border-stone-100 pt-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(table)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => deleteTable(table.tableId)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? 'Edit Table' : 'Add Table'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Table Number</Label>
                  <Input
                    type="number"
                    min={1}
                    value={form.tableNumber}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        tableNumber: Number(e.target.value) || 1,
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Seating Capacity</Label>
                  <Input
                    type="number"
                    min={1}
                    value={form.capacity}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        capacity: Number(e.target.value) || 2,
                      }))
                    }
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Table Name</Label>
                <Input
                  value={form.tableName}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, tableName: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      status: e.target.value as TableStatus,
                      active: e.target.value !== 'disabled',
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="available">Available</option>
                  <option value="reserved">Reserved</option>
                  <option value="occupied">Occupied</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={saveTable}>Save Table</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AppShell>
    </RoleGuard>
  );
}
