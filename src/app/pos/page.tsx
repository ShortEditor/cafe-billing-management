'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Save,
  Send,
  Utensils,
  ShoppingBag,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import {
  useRealtimeMenu,
  useRealtimeOrders,
  useRealtimeTables,
} from '@/hooks/use-restaurant-realtime';
import { usePosStore } from '@/stores/pos-store';
import { calculateOrderTotals } from '@/lib/domain/calculations';
import { apiFetch } from '@/lib/client/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { MenuItem, OrderItemModifierSnapshot } from '@/types';

export default function PosTerminalPage() {
  const { user, restaurant } = useAuth();
  const router = useRouter();
  const currency = restaurant?.settings?.currency || 'INR';

  const { categories, items } = useRealtimeMenu(user?.restaurantId);
  const { data: tables } = useRealtimeTables(user?.restaurantId);
  const { data: orders } = useRealtimeOrders(user?.restaurantId);

  const pos = usePosStore();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Item customization dialog
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedModifierIds, setSelectedModifierIds] = useState<string[]>([]);
  const [itemNotes, setItemNotes] = useState('');
  const [itemQty, setItemQty] = useState(1);

  const activeCategories = useMemo(
    () => categories.data.filter((c) => c.active),
    [categories.data]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.data.filter((item) => {
      const catOk =
        selectedCategoryId === 'all' || item.categoryId === selectedCategoryId;
      const qOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [items.data, selectedCategoryId, search]);

  const editableOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.orderStatus !== 'completed' && o.orderStatus !== 'cancelled'
      ),
    [orders]
  );

  const totals = useMemo(
    () => calculateOrderTotals(pos.items, pos.discount),
    [pos.items, pos.discount]
  );

  function handleSelectMenuItem(item: MenuItem) {
    if (!item.available) {
      toast.error(`${item.name} is currently unavailable.`);
      return;
    }

    const hasOptions =
      (item.variants?.length ?? 0) > 0 || (item.modifiers?.length ?? 0) > 0;
    if (!hasOptions) {
      pos.addItem({
        itemId: item.itemId,
        name: item.name,
        variantId: null,
        variantName: null,
        basePrice: item.price,
        taxRate: item.taxRate,
        quantity: 1,
        modifiers: [],
        notes: '',
      });
      return;
    }

    setCustomizingItem(item);
    setSelectedVariantId(item.variants?.[0]?.id ?? null);
    setSelectedModifierIds([]);
    setItemNotes('');
    setItemQty(1);
  }

  function confirmCustomizedItem() {
    if (!customizingItem) return;
    const variant = customizingItem.variants?.find(
      (v) => v.id === selectedVariantId
    );
    const modifiers: OrderItemModifierSnapshot[] = (
      customizingItem.modifiers ?? []
    )
      .filter((m) => selectedModifierIds.includes(m.id))
      .map((m) => ({ id: m.id, name: m.name, price: m.price }));

    pos.addItem({
      itemId: customizingItem.itemId,
      name: customizingItem.name,
      variantId: variant?.id ?? null,
      variantName: variant?.name ?? null,
      basePrice: variant ? variant.price : customizingItem.price,
      taxRate: customizingItem.taxRate,
      quantity: itemQty,
      modifiers,
      notes: itemNotes,
    });
    setCustomizingItem(null);
  }

  async function submitOrder(isDraft: boolean) {
    if (pos.items.length === 0) {
      toast.error('Add at least one item to the cart.');
      return;
    }
    if (pos.orderType === 'dine_in' && !pos.tableId) {
      toast.error('Please select a table for dine-in orders.');
      return;
    }

    setSubmitting(true);
    try {
      const itemInputs = pos.items.map((i) => ({
        lineId: i.lineId,
        itemId: i.itemId,
        variantId: i.variantId,
        modifierIds: i.modifiers.map((m) => m.id),
        quantity: i.quantity,
        notes: i.notes,
      }));

      if (pos.editingOrderId) {
        const res = await apiFetch<{
          order: { orderId: string; orderNumber: string };
          kot?: { kotNumber: string; type: string } | null;
        }>(`/api/restaurant/orders/${pos.editingOrderId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            items: itemInputs,
            discount: pos.discount,
            notes: pos.notes,
            submitDraft: !isDraft && pos.editingOrderStatus === 'draft',
          }),
        });
        toast.success(
          res.kot
            ? `${res.order.orderNumber} updated — ${res.kot.type.toUpperCase()} KOT ${res.kot.kotNumber} sent to kitchen.`
            : `${res.order.orderNumber} updated.`
        );
        pos.clearCart();
      } else {
        const res = await apiFetch<{
          order: { orderId: string; orderNumber: string };
          kot?: { kotNumber: string } | null;
        }>('/api/restaurant/orders', {
          method: 'POST',
          body: JSON.stringify({
            orderType: pos.orderType,
            tableId: pos.orderType === 'dine_in' ? pos.tableId : null,
            items: itemInputs,
            discount: pos.discount,
            notes: pos.notes,
            isDraft,
            idempotencyKey: `pos_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          }),
        });
        toast.success(
          isDraft
            ? `Draft ${res.order.orderNumber} saved.`
            : `Order ${res.order.orderNumber} placed — KOT ${res.kot?.kotNumber} sent!`
        );
        pos.clearCart();
        if (!isDraft) {
          router.push(`/pos/billing?orderId=${res.order.orderId}`);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Order submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin', 'cashier']}>
      <AppShell title="POS Terminal">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Category Sidebar + Menu Grid */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                <Input
                  placeholder="Search menu items..."
                  className="pl-9 bg-white"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                value={pos.editingOrderId ?? ''}
                onChange={(e) => {
                  const found = editableOrders.find(
                    (o) => o.orderId === e.target.value
                  );
                  if (found) pos.loadOrder(found);
                  else pos.clearCart();
                }}
                className="h-9 rounded-lg border border-stone-300 bg-white px-3 text-sm sm:w-64"
              >
                <option value="">+ New Order</option>
                {editableOrders.map((o) => (
                  <option key={o.orderId} value={o.orderId}>
                    Edit: {o.orderNumber} ({o.orderStatus}) —{' '}
                    {o.tableName || 'Takeaway'}
                  </option>
                ))}
              </select>
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <Button
                size="sm"
                variant={selectedCategoryId === 'all' ? 'default' : 'outline'}
                onClick={() => setSelectedCategoryId('all')}
              >
                All Items
              </Button>
              {activeCategories.map((cat) => (
                <Button
                  key={cat.categoryId}
                  size="sm"
                  variant={
                    selectedCategoryId === cat.categoryId ? 'default' : 'outline'
                  }
                  onClick={() => setSelectedCategoryId(cat.categoryId)}
                >
                  {cat.name}
                </Button>
              ))}
            </div>

            {/* Menu Item Grid */}
            {filteredItems.length === 0 ? (
              <Card className="p-10 text-center text-sm text-stone-500">
                No menu items available. Add menu items in Admin → Menu.
              </Card>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {filteredItems.map((item) => (
                  <button
                    key={item.itemId}
                    type="button"
                    disabled={!item.available}
                    onClick={() => handleSelectMenuItem(item)}
                    className={`group flex flex-col justify-between rounded-xl border bg-white p-3.5 text-left transition-all ${
                      item.available
                        ? 'border-stone-200 hover:border-amber-600 hover:shadow-sm cursor-pointer active:scale-[0.99]'
                        : 'border-stone-200 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <div>
                      {item.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="mb-2.5 h-24 w-full rounded-lg object-cover"
                        />
                      )}
                      <p className="font-semibold text-sm text-stone-900 line-clamp-2">
                        {item.name}
                      </p>
                      {(item.variants?.length > 0 ||
                        item.modifiers?.length > 0) && (
                        <p className="mt-0.5 text-[11px] text-amber-700">
                          Customizable
                        </p>
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="font-bold text-sm tabular-nums text-stone-900">
                        {formatCurrency(item.price, currency)}
                      </span>
                      {!item.available ? (
                        <Badge variant="destructive">Out</Badge>
                      ) : (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-50 text-amber-700 group-hover:bg-amber-700 group-hover:text-white transition-colors">
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Cart & Order Builder */}
          <Card className="lg:col-span-5 xl:col-span-4 p-4 space-y-4 sticky top-20">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-base text-stone-900">
                  {pos.editingOrderId ? 'Editing Order' : 'Current Ticket'}
                </h2>
                {pos.editingOrderId && (
                  <Badge variant="warning" className="mt-0.5">
                    {pos.editingOrderStatus === 'draft'
                      ? 'Draft Order'
                      : 'Live Amendment Mode'}
                  </Badge>
                )}
              </div>
              {pos.items.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => pos.clearCart()}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </Button>
              )}
            </div>

            {/* Order Type + Table */}
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={pos.orderType === 'dine_in' ? 'default' : 'outline'}
                size="sm"
                disabled={Boolean(pos.editingOrderId)}
                onClick={() => pos.setOrderType('dine_in')}
              >
                <Utensils className="h-3.5 w-3.5" />
                Dine-In
              </Button>
              <Button
                type="button"
                variant={pos.orderType === 'takeaway' ? 'default' : 'outline'}
                size="sm"
                disabled={Boolean(pos.editingOrderId)}
                onClick={() => pos.setOrderType('takeaway')}
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                Takeaway
              </Button>
            </div>

            {pos.orderType === 'dine_in' && (
              <div className="space-y-1">
                <Label className="text-xs">Select Table</Label>
                <select
                  value={pos.tableId ?? ''}
                  disabled={Boolean(pos.editingOrderId)}
                  onChange={(e) => pos.setTableId(e.target.value || null)}
                  className="h-9 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="">Choose a table...</option>
                  {tables
                    .filter((t) => t.active && t.status !== 'disabled')
                    .map((t) => (
                      <option
                        key={t.tableId}
                        value={t.tableId}
                        disabled={
                          t.status === 'occupied' &&
                          t.tableId !== pos.tableId
                        }
                      >
                        #{t.tableNumber} {t.tableName} ({t.status})
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* Cart Lines */}
            <div className="max-h-72 overflow-y-auto divide-y divide-stone-100 border-y border-stone-200 py-1">
              {pos.items.length === 0 ? (
                <p className="py-8 text-center text-xs text-stone-400">
                  Tap menu items on the left to build an order.
                </p>
              ) : (
                pos.items.map((line) => (
                  <div
                    key={line.lineId}
                    className="py-2.5 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-stone-900 truncate">
                        {line.name}
                        {line.variantName ? ` (${line.variantName})` : ''}
                      </p>
                      {line.modifiers.length > 0 && (
                        <p className="text-[11px] text-stone-500">
                          + {line.modifiers.map((m) => m.name).join(', ')}
                        </p>
                      )}
                      {line.notes && (
                        <p className="text-[11px] italic text-amber-700">
                          Note: {line.notes}
                        </p>
                      )}
                      <p className="text-xs tabular-nums text-stone-500 mt-0.5">
                        {formatCurrency(line.unitPrice, currency)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-7 w-7"
                        onClick={() => pos.updateQuantity(line.lineId, -1)}
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="w-6 text-center text-sm font-semibold tabular-nums">
                        {line.quantity}
                      </span>
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-7 w-7"
                        onClick={() => pos.updateQuantity(line.lineId, 1)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => pos.removeItem(line.lineId)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Discount & Notes */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Discount</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={pos.discount}
                  onChange={(e) => pos.setDiscount(Number(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Kitchen Note</Label>
                <Input
                  placeholder="Optional..."
                  value={pos.notes}
                  onChange={(e) => pos.setNotes(e.target.value)}
                />
              </div>
            </div>

            {/* Totals */}
            <div className="rounded-lg bg-stone-50 p-3 space-y-1 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatCurrency(totals.subtotal, currency)}
                </span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Tax</span>
                <span className="tabular-nums">
                  {formatCurrency(totals.tax, currency)}
                </span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span className="tabular-nums">
                    -{formatCurrency(totals.discount, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-stone-200 pt-1.5 font-bold text-base text-stone-900">
                <span>Total (Est.)</span>
                <span className="tabular-nums">
                  {formatCurrency(totals.total, currency)}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="grid grid-cols-2 gap-2">
              {(!pos.editingOrderId || pos.editingOrderStatus === 'draft') && (
                <Button
                  variant="outline"
                  disabled={submitting || pos.items.length === 0}
                  onClick={() => submitOrder(true)}
                >
                  <Save className="h-4 w-4" />
                  Save Draft
                </Button>
              )}
              <Button
                className={
                  pos.editingOrderId && pos.editingOrderStatus !== 'draft'
                    ? 'col-span-2'
                    : ''
                }
                disabled={submitting || pos.items.length === 0}
                onClick={() => submitOrder(false)}
              >
                <Send className="h-4 w-4" />
                {pos.editingOrderId && pos.editingOrderStatus !== 'draft'
                  ? 'Save & Send Amendment KOT'
                  : 'Place Order'}
              </Button>
            </div>
          </Card>
        </div>

        {/* Item Customization Modal */}
        <Dialog
          open={Boolean(customizingItem)}
          onOpenChange={(open) => !open && setCustomizingItem(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{customizingItem?.name}</DialogTitle>
            </DialogHeader>
            {customizingItem && (
              <div className="space-y-4">
                {customizingItem.variants?.length > 0 && (
                  <div className="space-y-2">
                    <Label>Select Variant</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {customizingItem.variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVariantId(v.id)}
                          className={`rounded-lg border p-2.5 text-left text-sm cursor-pointer ${
                            selectedVariantId === v.id
                              ? 'border-amber-700 bg-amber-50 font-semibold'
                              : 'border-stone-200'
                          }`}
                        >
                          <p>{v.name}</p>
                          <p className="text-xs text-stone-500">
                            {formatCurrency(v.price, currency)}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {customizingItem.modifiers?.length > 0 && (
                  <div className="space-y-2">
                    <Label>Add-ons / Modifiers</Label>
                    <div className="space-y-1.5">
                      {customizingItem.modifiers.map((m) => {
                        const checked = selectedModifierIds.includes(m.id);
                        return (
                          <label
                            key={m.id}
                            className="flex items-center justify-between rounded-lg border border-stone-200 p-2.5 text-sm cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setSelectedModifierIds((prev) =>
                                    e.target.checked
                                      ? [...prev, m.id]
                                      : prev.filter((id) => id !== m.id)
                                  );
                                }}
                              />
                              <span>{m.name}</span>
                            </div>
                            <span className="text-xs tabular-nums text-stone-600">
                              +{formatCurrency(m.price, currency)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label>Quantity</Label>
                    <Input
                      type="number"
                      min={1}
                      value={itemQty}
                      onChange={(e) =>
                        setItemQty(Math.max(1, Number(e.target.value) || 1))
                      }
                    />
                  </div>
                  <div className="col-span-2 space-y-1.5">
                    <Label>Special Instructions</Label>
                    <Input
                      placeholder="Less sugar, extra hot..."
                      value={itemNotes}
                      onChange={(e) => setItemNotes(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setCustomizingItem(null)}
              >
                Cancel
              </Button>
              <Button onClick={confirmCustomizedItem}>Add to Cart</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AppShell>
    </RoleGuard>
  );
}
