'use client';

import React from 'react';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/providers/auth-provider';
import { useRealtimePayments } from '@/hooks/use-restaurant-realtime';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function PaymentsHistoryPage() {
  const { user, restaurant } = useAuth();
  const currency = restaurant?.settings?.currency || 'INR';
  const { data: payments } = useRealtimePayments(user?.restaurantId);

  return (
    <RoleGuard allowedRoles={['super_admin', 'restaurant_admin', 'cashier']}>
      <AppShell title="Payments Ledger">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Recorded Payments ({payments.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {payments.length === 0 ? (
              <p className="py-8 text-center text-sm text-stone-500">
                No payments recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-xs uppercase text-stone-500">
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Bill / Order</th>
                      <th className="py-2.5 pr-4">Method</th>
                      <th className="py-2.5 pr-4">Reference</th>
                      <th className="py-2.5 pr-4">Cashier</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {payments.map((p) => (
                      <tr key={p.paymentId}>
                        <td className="py-2.5 pr-4 text-xs text-stone-500">
                          {formatDateTime(p.createdAt)}
                        </td>
                        <td className="py-2.5 pr-4">
                          <p className="font-medium text-stone-900">
                            {p.billNumber}
                          </p>
                          <p className="text-xs text-stone-500">{p.orderNumber}</p>
                        </td>
                        <td className="py-2.5 pr-4 uppercase text-xs font-semibold">
                          {p.method}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-stone-600">
                          {p.transactionReference || '—'}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-stone-600">
                          {p.createdByName}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge
                            variant={p.status === 'paid' ? 'success' : 'secondary'}
                          >
                            {p.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-right font-bold tabular-nums">
                          {formatCurrency(p.amount, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </AppShell>
    </RoleGuard>
  );
}
