'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Printer, Receipt, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import {
  ReceiptPreview,
  type ReceiptLayout,
} from '@/components/pos/receipt-preview';
import { useAuth } from '@/providers/auth-provider';
import {
  useRealtimeBills,
  useRealtimeOrders,
  useRealtimePayments,
} from '@/hooks/use-restaurant-realtime';
import { computePaymentSummary } from '@/lib/domain/calculations';
import { apiFetch } from '@/lib/client/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { PaymentMethod } from '@/types';

function BillingContent() {
  const searchParams = useSearchParams();
  const initialOrderId = searchParams.get('orderId');

  const { user, restaurant } = useAuth();
  const currency = restaurant?.settings?.currency || 'INR';

  const { data: orders } = useRealtimeOrders(user?.restaurantId);
  const { data: bills } = useRealtimeBills(user?.restaurantId);
  const { data: payments } = useRealtimePayments(user?.restaurantId);

  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [layout, setLayout] = useState<ReceiptLayout>('80mm');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [amount, setAmount] = useState<number>(0);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);

  const unbilledOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          !o.billId &&
          o.orderStatus !== 'draft' &&
          o.orderStatus !== 'cancelled'
      ),
    [orders]
  );

  useEffect(() => {
    if (initialOrderId) {
      const matchedBill = bills.find((b) => b.orderId === initialOrderId);
      if (matchedBill) {
        setSelectedBillId(matchedBill.billId);
      }
    } else if (!selectedBillId && bills.length > 0) {
      setSelectedBillId(bills[0]!.billId);
    }
  }, [initialOrderId, bills, selectedBillId]);

  const selectedBill = useMemo(
    () => bills.find((b) => b.billId === selectedBillId) ?? null,
    [bills, selectedBillId]
  );

  const billPayments = useMemo(
    () =>
      selectedBill
        ? payments.filter((p) => p.billId === selectedBill.billId)
        : [],
    [payments, selectedBill]
  );

  const paymentSummary = useMemo(() => {
    if (!selectedBill) return null;
    return computePaymentSummary(selectedBill.total, billPayments);
  }, [selectedBill, billPayments]);

  useEffect(() => {
    if (paymentSummary) {
      setAmount(paymentSummary.remainingDue);
    }
  }, [paymentSummary]);

  async function generateBill(orderId: string) {
    setBusy(true);
    try {
      const res = await apiFetch<{ bill: { billId: string; billNumber: string } }>(
        '/api/restaurant/bills',
        {
          method: 'POST',
          body: JSON.stringify({ orderId }),
        }
      );
      toast.success(`Bill ${res.bill.billNumber} generated.`);
      setSelectedBillId(res.bill.billId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bill generation failed.');
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment() {
    if (!selectedBill) return;
    setBusy(true);
    try {
      const res = await apiFetch<{
        summary: { paymentStatus: string; remainingDue: number };
      }>('/api/restaurant/payments', {
        method: 'POST',
        body: JSON.stringify({
          billId: selectedBill.billId,
          amount,
          method,
          transactionReference: reference.trim(),
          idempotencyKey: `pay_${selectedBill.billId}_${Date.now()}`,
        }),
      });
      toast.success(
        `Payment recorded (${res.summary.paymentStatus.toUpperCase()}).`
      );
      setReference('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment recording failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Unbilled Orders + Bills List */}
      <div className="lg:col-span-4 space-y-4">
        {unbilledOrders.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Orders Ready for Billing</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {unbilledOrders.map((order) => (
                <div
                  key={order.orderId}
                  className={`flex items-center justify-between rounded-lg border p-3 text-sm ${
                    initialOrderId === order.orderId
                      ? 'border-amber-600 bg-amber-50/50'
                      : 'border-stone-200'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-stone-900">
                      {order.orderNumber}
                    </p>
                    <p className="text-xs text-stone-500">
                      {order.tableName || 'Takeaway'} •{' '}
                      {formatCurrency(order.total, currency)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => generateBill(order.orderId)}
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Bill
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Generated Bills ({bills.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[500px] overflow-y-auto">
            {bills.length === 0 ? (
              <p className="text-xs text-stone-500 py-4 text-center">
                No bills generated yet.
              </p>
            ) : (
              bills.map((bill) => (
                <button
                  key={bill.billId}
                  type="button"
                  onClick={() => setSelectedBillId(bill.billId)}
                  className={`w-full flex items-center justify-between rounded-lg border p-3 text-left text-sm cursor-pointer ${
                    selectedBillId === bill.billId
                      ? 'border-amber-700 bg-amber-50'
                      : 'border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-stone-900">
                      {bill.billNumber}
                    </p>
                    <p className="text-xs text-stone-500">
                      {bill.orderNumber} • {bill.tableName || 'Takeaway'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold tabular-nums">
                      {formatCurrency(bill.total, currency)}
                    </p>
                    <Badge
                      variant={
                        bill.paymentStatus === 'paid'
                          ? 'success'
                          : bill.paymentStatus === 'partially_paid'
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {bill.paymentStatus}
                    </Badge>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Right: Payment Recording + Receipt Preview & Print */}
      <div className="lg:col-span-8 space-y-6">
        {!selectedBill ? (
          <Card className="p-12 text-center text-sm text-stone-500">
            Select a bill or generate one from an active order to collect payment and print receipts.
          </Card>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            {/* Payment Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center justify-between">
                  <span>Collect Payment</span>
                  <Badge
                    variant={
                      paymentSummary?.paymentStatus === 'paid'
                        ? 'success'
                        : 'warning'
                    }
                  >
                    {paymentSummary?.paymentStatus}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg bg-stone-50 p-3 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-stone-500">Bill Total</span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(selectedBill.total, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Paid So Far</span>
                    <span className="tabular-nums text-emerald-700">
                      {formatCurrency(paymentSummary?.netPaid ?? 0, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold border-t border-stone-200 pt-1">
                    <span>Remaining Due</span>
                    <span className="tabular-nums text-amber-800">
                      {formatCurrency(paymentSummary?.remainingDue ?? 0, currency)}
                    </span>
                  </div>
                </div>

                {paymentSummary && paymentSummary.remainingDue > 0 && (
                  <>
                    <div className="space-y-1.5">
                      <Label>Payment Method</Label>
                      <div className="grid grid-cols-4 gap-2">
                        {(['cash', 'upi', 'card', 'other'] as const).map((m) => (
                          <Button
                            key={m}
                            type="button"
                            size="sm"
                            variant={method === m ? 'default' : 'outline'}
                            onClick={() => setMethod(m)}
                            className="uppercase text-xs"
                          >
                            {m}
                          </Button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Amount</Label>
                      <Input
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(Number(e.target.value) || 0)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label>Transaction Reference (Optional)</Label>
                      <Input
                        placeholder="UPI Ref / Last 4 digits..."
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                      />
                    </div>

                    <Button
                      className="w-full"
                      disabled={busy || amount <= 0}
                      onClick={recordPayment}
                    >
                      <CreditCard className="h-4 w-4" />
                      Record Payment
                    </Button>
                  </>
                )}

                {billPayments.length > 0 && (
                  <div className="border-t border-stone-200 pt-3 space-y-2">
                    <p className="text-xs font-semibold uppercase text-stone-500">
                      Recorded Transactions
                    </p>
                    {billPayments.map((p) => (
                      <div
                        key={p.paymentId}
                        className="flex items-center justify-between text-xs bg-stone-50 rounded p-2"
                      >
                        <span className="uppercase font-medium">
                          {p.method}{' '}
                          {p.transactionReference && `(${p.transactionReference})`}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(p.amount, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Receipt Print Card */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-base">Receipt Preview</CardTitle>
                <div className="flex items-center gap-2">
                  <select
                    value={layout}
                    onChange={(e) => setLayout(e.target.value as ReceiptLayout)}
                    className="h-8 rounded-md border border-stone-300 bg-white px-2 text-xs"
                  >
                    <option value="58mm">58mm Thermal</option>
                    <option value="80mm">80mm Thermal</option>
                    <option value="standard">Standard Page</option>
                  </select>
                  <Button size="sm" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="bg-stone-100/70 p-4 rounded-b-xl overflow-x-auto">
                <ReceiptPreview
                  bill={selectedBill}
                  payments={billPayments}
                  layout={layout}
                />
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

export default function BillingPage() {
  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin', 'cashier']}>
      <AppShell title="Billing & Receipts">
        <Suspense
          fallback={
            <p className="py-10 text-center text-sm text-stone-500">
              Loading billing terminal...
            </p>
          }
        >
          <BillingContent />
        </Suspense>
      </AppShell>
    </RoleGuard>
  );
}
