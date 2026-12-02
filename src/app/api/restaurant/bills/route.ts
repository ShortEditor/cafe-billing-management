import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { calculateOrderTotals } from '@/lib/domain/calculations';
import { generateSequenceCode } from '@/lib/server/order-helpers';
import type { Bill, Order } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'cashier', 'customer'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const db = getAdminDb();

    const billsCol = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('bills');

    const snap =
      ctx.user.role === 'customer'
        ? await billsCol
            .where('customerUid', '==', ctx.uid)
            .orderBy('createdAt', 'desc')
            .limit(50)
            .get()
        : await billsCol.orderBy('createdAt', 'desc').limit(150).get();

    const bills = snap.docs.map((d) => d.data() as Bill);
    return NextResponse.json({ bills });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'cashier'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const body = await request.json();
    const orderId = typeof body?.orderId === 'string' ? body.orderId : '';

    if (!orderId) {
      throw new ApiError(400, 'ORDER_ID_REQUIRED', 'Order ID is required to generate a bill.');
    }

    const db = getAdminDb();
    const restRef = db.collection('restaurants').doc(restaurantId);
    const orderRef = restRef.collection('orders').doc(orderId);

    const createdBill = await db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      }
      const order = orderSnap.data() as Order;

      if (order.orderStatus === 'draft') {
        throw new ApiError(
          400,
          'CANNOT_BILL_DRAFT',
          'Submit the draft order before generating a bill.'
        );
      }
      if (order.orderStatus === 'cancelled') {
        throw new ApiError(
          400,
          'CANNOT_BILL_CANCELLED',
          'Cannot generate a bill for a cancelled order.'
        );
      }
      if (order.billId) {
        const existingBillSnap = await tx.get(
          restRef.collection('bills').doc(order.billId)
        );
        if (existingBillSnap.exists) {
          throw new ApiError(
            409,
            'BILL_ALREADY_EXISTS',
            `Bill ${existingBillSnap.data()?.billNumber} has already been generated for this order.`
          );
        }
      }

      const activeItems = order.items.filter((i) => !i.rejected);
      if (activeItems.length === 0) {
        throw new ApiError(
          400,
          'NO_BILLABLE_ITEMS',
          'Order has no active items to bill.'
        );
      }

      const totals = calculateOrderTotals(activeItems, order.discount);
      const now = new Date().toISOString();
      const billRef = restRef.collection('bills').doc();

      const bill: Bill = {
        billId: billRef.id,
        orderId: order.orderId,
        orderNumber: order.orderNumber,
        billNumber: generateSequenceCode('BILL'),
        customerUid: order.createdBy,
        tableNumber: order.tableNumber,
        tableName: order.tableName,
        orderType: order.orderType,
        restaurantSnapshot: {
          restaurantName: ctx.restaurant?.restaurantName || 'CafeFlow Restaurant',
          address: ctx.restaurant?.address || '',
          phone: ctx.restaurant?.phone || '',
          logoUrl: ctx.restaurant?.logoUrl ?? null,
          receiptHeader: ctx.restaurant?.settings?.receiptHeader || '',
          receiptFooter: ctx.restaurant?.settings?.receiptFooter || '',
          currency: ctx.restaurant?.settings?.currency || 'INR',
        },
        items: activeItems,
        subtotal: totals.subtotal,
        tax: totals.tax,
        discount: totals.discount,
        total: totals.total,
        paidAmount: 0,
        paymentStatus: 'unpaid',
        createdAt: now,
        createdBy: ctx.uid,
        createdByName: ctx.user.name,
      };

      tx.set(billRef, bill);
      tx.update(orderRef, {
        billId: bill.billId,
        subtotal: totals.subtotal,
        tax: totals.tax,
        discount: totals.discount,
        total: totals.total,
        updatedAt: now,
      });

      return bill;
    });

    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'BILL_GENERATED',
      entityType: 'bill',
      entityId: createdBill.billId,
      details: {
        billNumber: createdBill.billNumber,
        orderNumber: createdBill.orderNumber,
        total: createdBill.total,
      },
    });

    return NextResponse.json({ bill: createdBill }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
