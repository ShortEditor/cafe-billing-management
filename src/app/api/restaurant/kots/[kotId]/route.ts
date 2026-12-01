import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { createNotification, writeRestaurantAuditLog } from '@/lib/server/audit';
import { calculateOrderTotals } from '@/lib/domain/calculations';
import { canTransitionKotStatus } from '@/lib/domain/kot';
import { kotStatusUpdateSchema } from '@/lib/validators';
import type { KOT, KotStatus, Order } from '@/types';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ kotId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'kitchen_manager'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const { kotId } = await context.params;

    const body = await request.json();
    const parsed = kotStatusUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid KOT update payload.');
    }

    const input = parsed.data;
    const db = getAdminDb();
    const restRef = db.collection('restaurants').doc(restaurantId);
    const kotRef = restRef.collection('kots').doc(kotId);

    const result = await db.runTransaction(async (tx) => {
      const kotSnap = await tx.get(kotRef);
      if (!kotSnap.exists) {
        throw new ApiError(404, 'KOT_NOT_FOUND', 'Kitchen ticket not found.');
      }
      const kot = kotSnap.data() as KOT;
      const orderRef = restRef.collection('orders').doc(kot.orderId);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new ApiError(404, 'ORDER_NOT_FOUND', 'Parent order not found.');
      }
      const order = orderSnap.data() as Order;

      const allKotsSnap = await tx.get(
        restRef.collection('kots').where('orderId', '==', kot.orderId)
      );

      let nextKotStatus: KotStatus = kot.status;
      let nextKotItems = [...kot.items];
      let nextOrderItems = [...order.items];
      const now = new Date().toISOString();

      if (input.toggleItemLineId) {
        nextKotItems = nextKotItems.map((item) =>
          item.lineId === input.toggleItemLineId
            ? { ...item, ready: input.itemReady ?? !item.ready }
            : item
        );
        nextOrderItems = nextOrderItems.map((item) =>
          item.lineId === input.toggleItemLineId
            ? { ...item, ready: input.itemReady ?? !item.ready }
            : item
        );
        if (nextKotStatus === 'new' || nextKotStatus === 'accepted') {
          nextKotStatus = 'preparing';
        }
        if (
          nextKotItems.length > 0 &&
          nextKotItems.every((i) => i.ready || i.rejected)
        ) {
          nextKotStatus = 'ready';
        }
      }

      if (input.rejectItemLineId) {
        nextKotItems = nextKotItems.map((item) =>
          item.lineId === input.rejectItemLineId
            ? { ...item, rejected: true, notes: input.rejectionNote || item.notes }
            : item
        );
        nextOrderItems = nextOrderItems.map((item) =>
          item.lineId === input.rejectItemLineId
            ? { ...item, rejected: true }
            : item
        );
      }

      if (input.status) {
        if (!canTransitionKotStatus(kot.status, input.status)) {
          throw new ApiError(
            400,
            'INVALID_KOT_TRANSITION',
            `Cannot transition KOT from "${kot.status}" to "${input.status}".`
          );
        }
        nextKotStatus = input.status;
        if (input.status === 'ready') {
          nextKotItems = nextKotItems.map((item) =>
            item.rejected ? item : { ...item, ready: true }
          );
          const kotLineIds = new Set(nextKotItems.map((i) => i.lineId));
          nextOrderItems = nextOrderItems.map((item) =>
            kotLineIds.has(item.lineId) && !item.rejected
              ? { ...item, ready: true }
              : item
          );
        }
      }

      tx.update(kotRef, {
        status: nextKotStatus,
        items: nextKotItems,
        updatedAt: now,
      });

      // Roll up status across all KOTs for this order
      const otherKots = allKotsSnap.docs
        .map((d) => d.data() as KOT)
        .filter((k) => k.kotId !== kotId && k.type !== 'cancellation');

      const activeKots = [
        ...otherKots,
        ...(kot.type === 'cancellation'
          ? []
          : [{ ...kot, status: nextKotStatus }]),
      ];

      let rolledKitchenStatus = order.kitchenStatus;
      let nextOrderStatus = order.orderStatus;
      let nextServiceStatus = order.serviceStatus;

      if (activeKots.length > 0) {
        const nonRejected = activeKots.filter((k) => k.status !== 'rejected');
        if (nonRejected.length === 0) {
          rolledKitchenStatus = 'rejected';
        } else if (nonRejected.every((k) => k.status === 'ready')) {
          rolledKitchenStatus = 'ready';
          if (order.orderStatus === 'placed' || order.orderStatus === 'preparing') {
            nextOrderStatus = 'ready';
          }
          if (order.serviceStatus === 'pending') {
            nextServiceStatus = 'ready';
          }
        } else if (nonRejected.some((k) => k.status === 'preparing')) {
          rolledKitchenStatus = 'preparing';
          if (order.orderStatus === 'placed') {
            nextOrderStatus = 'preparing';
          }
        } else if (nonRejected.some((k) => k.status === 'accepted')) {
          rolledKitchenStatus = 'accepted';
        }
      }

      const totals = calculateOrderTotals(nextOrderItems, order.discount);

      tx.update(orderRef, {
        items: nextOrderItems,
        subtotal: totals.subtotal,
        tax: totals.tax,
        discount: totals.discount,
        total: totals.total,
        kitchenStatus: rolledKitchenStatus,
        orderStatus: nextOrderStatus,
        serviceStatus: nextServiceStatus,
        updatedAt: now,
      });

      return {
        kot: { ...kot, status: nextKotStatus, items: nextKotItems, updatedAt: now },
        orderNumber: order.orderNumber,
        tableName: order.tableName,
        becameReady:
          kot.status !== 'ready' &&
          nextKotStatus === 'ready' &&
          rolledKitchenStatus === 'ready',
      };
    });

    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'KOT_UPDATED',
      entityType: 'kot',
      entityId: kotId,
      details: {
        kotNumber: result.kot.kotNumber,
        status: result.kot.status,
        orderNumber: result.orderNumber,
      },
    });

    if (result.becameReady) {
      await createNotification(restaurantId, {
        recipientUid: 'all',
        recipientRole: 'captain',
        type: 'order_ready',
        title: `Order Ready: ${result.orderNumber}`,
        message: `${result.orderNumber} (${
          result.tableName || 'Takeaway'
        }) is ready for pickup/delivery.`,
        relatedOrderId: result.kot.orderId,
      });
    }

    return NextResponse.json({ kot: result.kot });
  } catch (error) {
    return handleApiError(error);
  }
}
