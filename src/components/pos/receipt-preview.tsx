'use client';

import React from 'react';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import type { Bill, Payment } from '@/types';

export type ReceiptLayout = '58mm' | '80mm' | 'standard';

export function ReceiptPreview({
  bill,
  payments,
  layout,
}: {
  bill: Bill;
  payments: Payment[];
  layout: ReceiptLayout;
}) {
  const currency = bill.restaurantSnapshot.currency || 'INR';
  const layoutClass =
    layout === '58mm'
      ? 'receipt-58mm w-[240px] text-[11px]'
      : layout === '80mm'
        ? 'receipt-80mm w-[320px] text-xs'
        : 'receipt-standard w-full max-w-xl text-sm';

  const paidMethods = [
    ...new Set(
      payments.filter((p) => p.status === 'paid').map((p) => p.method.toUpperCase())
    ),
  ];

  return (
    <div
      className={`receipt-print-area mx-auto rounded-lg border border-stone-200 bg-white p-4 font-mono text-stone-900 shadow-xs ${layoutClass}`}
    >
      <div className="text-center border-b border-dashed border-stone-400 pb-3">
        {bill.restaurantSnapshot.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={bill.restaurantSnapshot.logoUrl}
            alt={bill.restaurantSnapshot.restaurantName}
            className="mx-auto mb-1.5 h-10 w-10 rounded object-cover"
          />
        )}
        <p className="font-bold text-sm uppercase">
          {bill.restaurantSnapshot.restaurantName}
        </p>
        {bill.restaurantSnapshot.receiptHeader &&
          bill.restaurantSnapshot.receiptHeader !==
            bill.restaurantSnapshot.restaurantName && (
            <p className="text-[11px]">{bill.restaurantSnapshot.receiptHeader}</p>
          )}
        <p className="text-[11px] text-stone-600">
          {bill.restaurantSnapshot.address}
        </p>
        <p className="text-[11px] text-stone-600">
          Tel: {bill.restaurantSnapshot.phone}
        </p>
      </div>

      <div className="py-2.5 border-b border-dashed border-stone-400 space-y-0.5 text-[11px]">
        <div className="flex justify-between">
          <span>Bill #:</span>
          <span className="font-semibold">{bill.billNumber}</span>
        </div>
        <div className="flex justify-between">
          <span>Order #:</span>
          <span>{bill.orderNumber}</span>
        </div>
        <div className="flex justify-between">
          <span>Type:</span>
          <span>
            {bill.orderType === 'dine_in'
              ? `Dine-In (${bill.tableName || `Table #${bill.tableNumber}`})`
              : 'Takeaway'}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Date:</span>
          <span>{formatDateTime(bill.createdAt)}</span>
        </div>
      </div>

      <div className="py-2.5 border-b border-dashed border-stone-400">
        <div className="flex justify-between font-bold pb-1 border-b border-stone-200">
          <span>Item</span>
          <span>Amt</span>
        </div>
        <div className="space-y-1.5 pt-1.5">
          {bill.items.map((item) => (
            <div key={item.lineId}>
              <div className="flex justify-between gap-2">
                <span className="flex-1">
                  {item.quantity}x {item.name}
                  {item.variantName ? ` (${item.variantName})` : ''}
                </span>
                <span className="tabular-nums">
                  {formatCurrency(item.lineSubtotal, currency)}
                </span>
              </div>
              {item.modifiers?.length > 0 && (
                <p className="text-[10px] text-stone-500 pl-3">
                  + {item.modifiers.map((m) => m.name).join(', ')}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="py-2.5 border-b border-dashed border-stone-400 space-y-1">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="tabular-nums">
            {formatCurrency(bill.subtotal, currency)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Tax</span>
          <span className="tabular-nums">{formatCurrency(bill.tax, currency)}</span>
        </div>
        {bill.discount > 0 && (
          <div className="flex justify-between text-emerald-700">
            <span>Discount</span>
            <span className="tabular-nums">
              -{formatCurrency(bill.discount, currency)}
            </span>
          </div>
        )}
        <div className="flex justify-between font-bold text-sm pt-1 border-t border-stone-200">
          <span>TOTAL</span>
          <span className="tabular-nums">
            {formatCurrency(bill.total, currency)}
          </span>
        </div>
        <div className="flex justify-between text-[11px] pt-1">
          <span>Paid</span>
          <span className="tabular-nums">
            {formatCurrency(bill.paidAmount, currency)}
          </span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span>Status</span>
          <span className="uppercase font-semibold">{bill.paymentStatus}</span>
        </div>
        {paidMethods.length > 0 && (
          <div className="flex justify-between text-[11px]">
            <span>Method</span>
            <span>{paidMethods.join(', ')}</span>
          </div>
        )}
      </div>

      <div className="pt-3 text-center text-[11px] text-stone-600">
        <p>{bill.restaurantSnapshot.receiptFooter || 'Thank you!'}</p>
        <p className="mt-1 text-[10px] text-stone-400">Powered by CafeFlow</p>
      </div>
    </div>
  );
}
