import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { computePaymentSummary, roundCurrency } from '@/lib/domain/calculations';
import { recordPaymentSchema } from '@/lib/validators';
import type { Bill, Order, Payment } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'cashier'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const db = getAdminDb();

    const snap = await db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('payments')
      .orderBy('createdAt', 'desc')
      .limit(150)
      .get();

    const payments = snap.docs.map((d) => d.data() as Payment);
    return NextResponse.json({ payments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request, 'record-payment', 40, 60_000);
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'cashier'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;

    const body = await request.json();
    const parsed = recordPaymentSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid payment payload.'
      );
    }

    const input = parsed.data;
    const db = getAdminDb();
    const restRef = db.collection('restaurants').doc(restaurantId);

    if (input.idempotencyKey) {
      const existingSnap = await restRef
        .collection('payments')
        .where('idempotencyKey', '==', input.idempotencyKey)
        .limit(1)
        .get();
      if (!existingSnap.empty) {
        return NextResponse.json({
          payment: existingSnap.docs[0]!.data(),
          deduplicated: true,
        });
      }
    }

    const result = await db.runTransaction(async (tx) => {
      const billRef = restRef.collection('bills').doc(input.billId);
      const billSnap = await tx.get(billRef);
      if (!billSnap.exists) {
        throw new ApiError(404, 'BILL_NOT_FOUND', 'Bill not found.');
      }
      const bill = billSnap.data() as Bill;

      const orderRef = restRef.collection('orders').doc(bill.orderId);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      }
      const order = orderSnap.data() as Order;

      const existingPaymentsSnap = await tx.get(
        restRef.collection('payments').where('billId', '==', bill.billId)
      );
      const existingPayments = existingPaymentsSnap.docs.map((d) => d.data() as Payment);
      const currentSummary = computePaymentSummary(bill.total, existingPayments);

      if (currentSummary.paymentStatus === 'paid') {
        throw new ApiError(
          409,
          'BILL_ALREADY_PAID',
          `Bill ${bill.billNumber} is already fully paid.`
        );
      }

      const incomingAmount = roundCurrency(input.amount);
      if (incomingAmount > roundCurrency(currentSummary.remainingDue + 0.01)) {
        throw new ApiError(
          400,
          'PAYMENT_EXCEEDS_DUE',
          `Payment amount (${incomingAmount}) exceeds remaining balance (${currentSummary.remainingDue}).`
        );
      }

      const now = new Date().toISOString();
      const paymentRef = restRef.collection('payments').doc();
      const payment: Payment & { idempotencyKey?: string } = {
        paymentId: paymentRef.id,
        orderId: bill.orderId,
        orderNumber: bill.orderNumber,
        billId: bill.billId,
        billNumber: bill.billNumber,
        amount: incomingAmount,
        method: input.method,
        status: 'paid',
        transactionReference: input.transactionReference,
        notes: input.notes || '',
        createdAt: now,
        createdBy: ctx.uid,
        createdByName: ctx.user.name,
        ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
      };

      const updatedSummary = computePaymentSummary(bill.total, [
        ...existingPayments,
        payment,
      ]);

      tx.set(paymentRef, payment);
      tx.update(billRef, {
        paidAmount: updatedSummary.netPaid,
        paymentStatus: updatedSummary.paymentStatus,
      });

      const shouldCompleteOrder =
        updatedSummary.paymentStatus === 'paid' &&
        (order.serviceStatus === 'delivered' ||
          order.orderType === 'takeaway' ||
          order.kitchenStatus === 'ready');

      const nextOrderStatus = shouldCompleteOrder ? 'completed' : order.orderStatus;

      tx.update(orderRef, {
        paymentStatus: updatedSummary.paymentStatus,
        orderStatus: nextOrderStatus,
        completedAt: shouldCompleteOrder ? now : order.completedAt,
        updatedAt: now,
      });

      if (updatedSummary.paymentStatus === 'paid' && order.tableId) {
        const tableRef = restRef.collection('tables').doc(order.tableId);
        const tableSnap = await tx.get(tableRef);
        if (tableSnap.exists && tableSnap.data()?.currentOrderId === order.orderId) {
          tx.update(tableRef, {
            status: 'available',
            currentOrderId: null,
            updatedAt: now,
          });
        }
      }

      return {
        payment,
        bill: {
          ...bill,
          paidAmount: updatedSummary.netPaid,
          paymentStatus: updatedSummary.paymentStatus,
        },
        summary: updatedSummary,
      };
    });

    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'PAYMENT_RECORDED',
      entityType: 'payment',
      entityId: result.payment.paymentId,
      details: {
        billNumber: result.bill.billNumber,
        amount: result.payment.amount,
        method: result.payment.method,
        paymentStatus: result.summary.paymentStatus,
      },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
