import type { OrderItemSnapshot, OrderPaymentStatus, Payment } from '@/types';

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateUnitPrice(
  basePrice: number,
  modifierPrices: number[]
): number {
  const modSum = modifierPrices.reduce((acc, price) => acc + price, 0);
  return roundCurrency(Math.max(0, basePrice) + Math.max(0, modSum));
}

export function calculateOrderTotals(
  items: Pick<OrderItemSnapshot, 'unitPrice' | 'quantity' | 'taxRate' | 'rejected'>[],
  requestedDiscount = 0
): {
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
} {
  let subtotal = 0;
  let tax = 0;

  for (const item of items) {
    if (item.rejected) continue;
    const qty = Math.max(0, item.quantity);
    const lineSub = roundCurrency(item.unitPrice * qty);
    const lineTax = roundCurrency((lineSub * Math.max(0, item.taxRate)) / 100);
    subtotal = roundCurrency(subtotal + lineSub);
    tax = roundCurrency(tax + lineTax);
  }

  const gross = roundCurrency(subtotal + tax);
  const discount = roundCurrency(Math.min(Math.max(0, requestedDiscount), gross));
  const total = roundCurrency(Math.max(0, gross - discount));

  return { subtotal, tax, discount, total };
}

export function computePaymentSummary(
  billTotal: number,
  payments: Pick<Payment, 'amount' | 'status'>[]
): {
  paidAmount: number;
  refundedAmount: number;
  netPaid: number;
  remainingDue: number;
  paymentStatus: OrderPaymentStatus;
} {
  let paidAmount = 0;
  let refundedAmount = 0;
  let hasVoidedOnly = false;
  let paidCount = 0;

  for (const payment of payments) {
    if (payment.status === 'paid') {
      paidAmount = roundCurrency(paidAmount + payment.amount);
      paidCount += 1;
    } else if (payment.status === 'refunded') {
      refundedAmount = roundCurrency(refundedAmount + payment.amount);
    } else if (payment.status === 'voided') {
      hasVoidedOnly = true;
    }
  }

  const netPaid = roundCurrency(Math.max(0, paidAmount - refundedAmount));
  const remainingDue = roundCurrency(Math.max(0, billTotal - netPaid));

  let paymentStatus: OrderPaymentStatus = 'unpaid';
  if (refundedAmount > 0 && netPaid <= 0 && paidCount === 0) {
    paymentStatus = 'refunded';
  } else if (netPaid >= billTotal && billTotal > 0) {
    paymentStatus = 'paid';
  } else if (billTotal === 0 && paidCount > 0) {
    paymentStatus = 'paid';
  } else if (netPaid > 0) {
    paymentStatus = 'partially_paid';
  } else if (hasVoidedOnly && payments.every((p) => p.status === 'voided')) {
    paymentStatus = 'voided';
  }

  return {
    paidAmount,
    refundedAmount,
    netPaid,
    remainingDue,
    paymentStatus,
  };
}
