'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Send,
  Utensils,
  ShoppingBag,
  Clock,
} from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import {
  useRealtimeMenu,
  useRealtimeTables,
} from '@/hooks/use-restaurant-realtime';
import { getFirebaseDb, isFirebaseConfigured } from '@/lib/firebase/client';
import { usePosStore } from '@/stores/pos-store';
import { calculateOrderTotals } from '@/lib/domain/calculations';
import { apiFetch } from '@/lib/client/api';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { MenuItem, Order, OrderItemModifierSnapshot } from '@/types';

export default function CustomerOrderPortalPage() {
  const { user, restaurant } = useAuth();
  const currency = restaurant?.settings?.currency || 'INR';

  const { categories, items } = useRealtimeMenu(user?.restaurantId);
  const { data: tables } = useRealtimeTables(user?.restaurantId);

  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pos = usePosStore();

  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedModifierIds, setSelectedModifierIds] = useState<string[]>([]);
  const [itemNotes, setItemNotes] = useState('');
  const [itemQty, setItemQty] = useState(1);

  useEffect(() => {
    if (!user?.restaurantId || !user?.uid || !isFirebaseConfigured()) return;
    const db = getFirebaseDb();
    const q = query(
      collection(db, 'restaurants', user.restaurantId, 'orders'),
      where('createdBy', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setMyOrders(snap.docs.map((d) => d.data() as Order)),
      () => {
        // Fallback to REST fetch if index/rules differ
        apiFetch<{ orders: Order[] }>('/api/restaurant/orders')
          .then((res) => setMyOrders(res.orders))
          .catch(() => {});
      }
    );
    return () => unsub();
  }, [user?.restaurantId, user?.uid]);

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
      return item.available && catOk && qOk;
    });
  }, [items.data, selectedCategoryId, search]);

  const totals = useMemo(() => calculateOrderTotals(pos.items, 0), [pos.items]);

  function handleSelectItem(item: MenuItem) {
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

  async function placeCustomerOrder() {
    if (pos.items.length === 0) {
      toast.error('Add at least one item to your order.');
      return;
    }
    if (pos.orderType === 'dine_in' && !pos.tableId) {
      toast.error('Please select your table for dine-in.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        order: { orderNumber: string };
      }>('/api/restaurant/orders', {
        method: 'POST',
        body: JSON.stringify({
          orderType: pos.orderType,
          tableId: pos.orderType === 'dine_in' ? pos.tableId : null,
          items: pos.items.map((i) => ({
            lineId: i.lineId,
            itemId: i.itemId,
            variantId: i.variantId,
            modifierIds: i.modifiers.map((m) => m.id),
            quantity: i.quantity,
            notes: i.notes,
          })),
          discount: 0,
          notes: pos.notes,
          isDraft: false,
          idempotencyKey: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      toast.success(`Order ${res.order.orderNumber} sent to the kitchen!`);
      pos.clearCart();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Order placement failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <RoleGuard allowedRoles={['customer']}>
      <AppShell title={restaurant?.restaurantName || 'Order Menu'}>
        <Tabs defaultValue="menu">
          <TabsList>
            <TabsTrigger value="menu">Browse & Order</TabsTrigger>
            <TabsTrigger value="orders">
              My Orders ({myOrders.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="menu">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 xl:col-span-8 space-y-4">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                  <Input
                    placeholder="Search coffee, sandwiches, pastries..."
                    className="pl-9 bg-white"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <Button
                    size="sm"
                    variant={selectedCategoryId === 'all' ? 'default' : 'outline'}
                    onClick={() => setSelectedCategoryId('all')}
                  >
                    All
                  </Button>
                  {activeCategories.map((cat) => (
                    <Button
                      key={cat.categoryId}
                      size="sm"
                      variant={
                        selectedCategoryId === cat.categoryId
                          ? 'default'
                          : 'outline'
                      }
                      onClick={() => setSelectedCategoryId(cat.categoryId)}
                    >
                      {cat.name}
                    </Button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {filteredItems.map((item) => (
                    <button
                      key={item.itemId}
                      type="button"
                      onClick={() => handleSelectItem(item)}
                      className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-3.5 text-left hover:border-amber-600 hover:shadow-sm cursor-pointer"
                    >
                      <div>
                        <p className="font-semibold text-sm text-stone-900">
                          {item.name}
                        </p>
                        {item.description && (
                          <p className="mt-1 text-xs text-stone-500 line-clamp-2">
                            {item.description}
                          </p>
                        )}
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="font-bold text-sm tabular-nums">
                          {formatCurrency(item.price, currency)}
                        </span>
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-50 text-amber-700 group-hover:bg-amber-700 group-hover:text-white">
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <Card className="lg:col-span-5 xl:col-span-4 p-4 space-y-4 sticky top-20">
                <h2 className="font-semibold text-base text-stone-900">
                  Your Order
                </h2>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={pos.orderType === 'dine_in' ? 'default' : 'outline'}
                    onClick={() => pos.setOrderType('dine_in')}
                  >
                    <Utensils className="h-3.5 w-3.5" />
                    Dine-In
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={pos.orderType === 'takeaway' ? 'default' : 'outline'}
                    onClick={() => pos.setOrderType('takeaway')}
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    Takeaway
                  </Button>
                </div>

                {pos.orderType === 'dine_in' && (
                  <div className="space-y-1">
                    <Label className="text-xs">Select Your Table</Label>
                    <select
                      value={pos.tableId ?? ''}
                      onChange={(e) => pos.setTableId(e.target.value || null)}
                      className="h-9 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
                    >
                      <option value="">Choose a table...</option>
                      {tables
                        .filter((t) => t.active && t.status === 'available')
                        .map((t) => (
                          <option key={t.tableId} value={t.tableId}>
                            #{t.tableNumber} {t.tableName} ({t.capacity} seats)
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div className="max-h-64 overflow-y-auto divide-y divide-stone-100 border-y border-stone-200 py-1">
                  {pos.items.length === 0 ? (
                    <p className="py-8 text-center text-xs text-stone-400">
                      Select items from the menu to start your order.
                    </p>
                  ) : (
                    pos.items.map((line) => (
                      <div
                        key={line.lineId}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-stone-900 truncate">
                            {line.name}
                            {line.variantName ? ` (${line.variantName})` : ''}
                          </p>
                          <p className="text-xs text-stone-500 tabular-nums">
                            {formatCurrency(line.unitPrice, currency)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-7 w-7"
                            onClick={() => pos.updateQuantity(line.lineId, -1)}
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <span className="w-5 text-center text-sm font-semibold tabular-nums">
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

                <div className="space-y-1">
                  <Label className="text-xs">Order Note (Optional)</Label>
                  <Input
                    placeholder="Allergies or preparation notes..."
                    value={pos.notes}
                    onChange={(e) => pos.setNotes(e.target.value)}
                  />
                </div>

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
                  <div className="flex justify-between border-t border-stone-200 pt-1.5 font-bold">
                    <span>Total</span>
                    <span className="tabular-nums">
                      {formatCurrency(totals.total, currency)}
                    </span>
                  </div>
                </div>

                <Button
                  className="w-full"
                  disabled={submitting || pos.items.length === 0}
                  onClick={placeCustomerOrder}
                >
                  <Send className="h-4 w-4" />
                  Place Order
                </Button>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="orders">
            {myOrders.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-sm text-stone-500">
                  You have not placed any orders yet.
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {myOrders.map((order) => (
                  <Card key={order.orderId}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle className="text-base">
                            {order.orderNumber}
                          </CardTitle>
                          <p className="text-xs text-stone-500 flex items-center gap-1 mt-0.5">
                            <Clock className="h-3 w-3" />
                            {formatDateTime(order.createdAt)}
                          </p>
                        </div>
                        <Badge
                          variant={
                            order.orderStatus === 'completed' ||
                            order.orderStatus === 'ready'
                              ? 'success'
                              : order.orderStatus === 'cancelled'
                                ? 'destructive'
                                : 'warning'
                          }
                        >
                          {order.orderStatus}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <div className="space-y-1 border-y border-stone-100 py-2 text-xs">
                        {order.items.map((i) => (
                          <div key={i.lineId} className="flex justify-between">
                            <span>
                              {i.quantity}x {i.name}
                              {i.variantName ? ` (${i.variantName})` : ''}
                            </span>
                            <span className="tabular-nums">
                              {formatCurrency(i.lineSubtotal, currency)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-between font-bold">
                        <span>Total</span>
                        <span className="tabular-nums">
                          {formatCurrency(order.total, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs text-stone-500">
                        <span>Kitchen: {order.kitchenStatus}</span>
                        <span>Payment: {order.paymentStatus}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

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
                    <Label>Choose Size / Variant</Label>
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
                    <Label>Add-ons</Label>
                    <div className="space-y-1.5">
                      {customizingItem.modifiers.map((m) => (
                        <label
                          key={m.id}
                          className="flex items-center justify-between rounded-lg border border-stone-200 p-2.5 text-sm cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={selectedModifierIds.includes(m.id)}
                              onChange={(e) =>
                                setSelectedModifierIds((prev) =>
                                  e.target.checked
                                    ? [...prev, m.id]
                                    : prev.filter((id) => id !== m.id)
                                )
                              }
                            />
                            <span>{m.name}</span>
                          </div>
                          <span className="text-xs tabular-nums text-stone-600">
                            +{formatCurrency(m.price, currency)}
                          </span>
                        </label>
                      ))}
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
                    <Label>Notes</Label>
                    <Input
                      placeholder="Optional..."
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
              <Button onClick={confirmCustomizedItem}>Add to Order</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AppShell>
    </RoleGuard>
  );
}
