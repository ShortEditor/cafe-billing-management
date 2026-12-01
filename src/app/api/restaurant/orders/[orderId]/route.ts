import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { createNotification, writeRestaurantAuditLog } from '@/lib/server/audit';
import { calculateOrderTotals } from '@/lib/domain/calculations';
import { computeOrderDeltaForAmendment } from '@/lib/domain/kot';
import {
  generateSequenceCode,
  resolveOrderItemsFromMenu,
} from '@/lib/server/order-helpers';
import { modifyOrderSchema } from '@/lib/validators';
import type { KOT, Order, RestaurantTable } from '@/types';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'cashier'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const { orderId } = await context.params;
    const body = await request.json();

    const db = getAdminDb();
    const restRef = db.collection('restaurants').doc(restaurantId);
    const orderRef = restRef.collection('orders').doc(orderId);

    // Handle cancellation separately
    if (body?.action === 'cancel') {
      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim()
          : 'Cancelled by staff';

      const cancelledOrder = await db.runTransaction(async (tx) => {
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists) {
          throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.');
        }
        const order = orderSnap.data() as Order;

        if (order.orderStatus === 'completed' || order.orderStatus === 'cancelled') {
          throw new ApiError(
            400,
            'CANNOT_CANCEL_ORDER',
            `Cannot cancel an order that is already ${order.orderStatus}.`
          );
        }
        if (order.paymentStatus === 'paid') {
          throw new ApiError(
            400,
            'CANNOT_CANCEL_PAID_ORDER',
            'Cannot cancel a paid order.'
          );
        }

        const now = new Date().toISOString();
        tx.update(orderRef, {
          orderStatus: 'cancelled',
          cancellationReason: reason,
          updatedAt: now,
        });

        if (order.tableId) {
          const tableRef = restRef.collection('tables').doc(order.tableId);
          const tableSnap = await tx.get(tableRef);
          if (tableSnap.exists && tableSnap.data()?.currentOrderId === orderId) {
            tx.update(tableRef, {
              status: 'available',
              currentOrderId: null,
              updatedAt: now,
            });
          }
        }

        if (order.orderStatus !== 'draft') {
          const kotRef = restRef.collection('kots').doc();
          const cancellationKot: KOT = {
            kotId: kotRef.id,
            orderId: order.orderId,
            orderNumber: order.orderNumber,
            tableId: order.tableId,
            tableName: order.tableName,
            tableNumber: order.tableNumber,
            orderType: order.orderType,
            kotNumber: generateSequenceCode('KOT-CXL'),
            type: 'cancellation',
            items: order.items
              .filter((i) => !i.rejected)
              .map((i) => ({
                lineId: i.lineId,
                itemId: i.itemId,
                name: i.name,
                variantName: i.variantName ?? null,
                quantityDelta: -i.quantity,
                quantity: i.quantity,
                modifiers: i.modifiers,
                notes: reason,
                ready: false,
                rejected: false,
              })),
            status: 'new',
            priority: 'high',
            notes: reason,
            createdAt: now,
            updatedAt: now,
            createdBy: ctx.uid,
            createdByName: ctx.user.name,
          };
          tx.set(kotRef, cancellationKot);
        }

        return { ...order, orderStatus: 'cancelled' as const, cancellationReason: reason };
      });

      await writeRestaurantAuditLog(restaurantId, {
        actorUid: ctx.uid,
        actorRole: ctx.user.role,
        actorName: ctx.user.name,
        action: 'ORDER_CANCELLED',
        entityType: 'order',
        entityId: orderId,
        details: { orderNumber: cancelledOrder.orderNumber, reason },
      });

      return NextResponse.json({ order: cancelledOrder });
    }

    const parsed = modifyOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid order modification payload.'
      );
    }

    const input = parsed.data;
    const preSnap = await orderRef.get();
    if (!preSnap.exists) {
      throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    }
    const existingOrder = preSnap.data() as Order;

    if (
      existingOrder.orderStatus === 'completed' ||
      existingOrder.orderStatus === 'cancelled'
    ) {
      throw new ApiError(
        400,
        'ORDER_CLOSED',
        `Cannot modify a ${existingOrder.orderStatus} order.`
      );
    }

    if (
      existingOrder.orderStatus !== 'draft' &&
      ctx.restaurant?.settings?.allowOrderModification === false &&
      ctx.user.role !== 'restaurant_admin' &&
      ctx.user.role !== 'super_admin'
    ) {
      throw new ApiError(
        403,
        'MODIFICATION_DISABLED',
        'Order modifications after submission are disabled in restaurant settings.'
      );
    }

    const nextItems = await resolveOrderItemsFromMenu(
      restaurantId,
      input.items,
      Boolean(input.submitDraft || existingOrder.orderStatus !== 'draft')
    );

    const nextDiscount = input.discount ?? existingOrder.discount;
    const totals = calculateOrderTotals(nextItems, nextDiscount);
    const now = new Date().toISOString();

    const result = await db.runTransaction(async (tx) => {
      const freshSnap = await tx.get(orderRef);
      const order = freshSnap.data() as Order;

      const isSubmittingDraft =
        order.orderStatus === 'draft' && input.submitDraft === true;
      const isLiveModification = order.orderStatus !== 'draft';

      let generatedKot: KOT | null = null;

      if (isSubmittingDraft) {
        if (order.orderType === 'dine_in' && order.tableId) {
          const tableRef = restRef.collection('tables').doc(order.tableId);
          const tableSnap = await tx.get(tableRef);
          if (!tableSnap.exists) {
            throw new ApiError(404, 'TABLE_NOT_FOUND', 'Table does not exist.');
          }
          const table = tableSnap.data() as RestaurantTable;
          if (table.status === 'occupied' && table.currentOrderId && table.currentOrderId !== orderId) {
            throw new ApiError(
              409,
              'TABLE_OCCUPIED',
              `Table "${table.tableName}" is currently occupied by another order.`
            );
          }
          tx.update(tableRef, {
            status: 'occupied',
            currentOrderId: orderId,
            updatedAt: now,
          });
        }

        const kotRef = restRef.collection('kots').doc();
        generatedKot = {
          kotId: kotRef.id,
          orderId: order.orderId,
          orderNumber: order.orderNumber,
          tableId: order.tableId,
          tableName: order.tableName,
          tableNumber: order.tableNumber,
          orderType: order.orderType,
          kotNumber: generateSequenceCode('KOT'),
          type: 'initial',
          items: nextItems.map((i) => ({
            lineId: i.lineId,
            itemId: i.itemId,
            name: i.name,
            variantName: i.variantName ?? null,
            quantityDelta: i.quantity,
            quantity: i.quantity,
            modifiers: i.modifiers,
            notes: i.notes,
            ready: false,
            rejected: false,
          })),
          status: 'new',
          priority: 'normal',
          notes: input.notes ?? order.notes,
          createdAt: now,
          updatedAt: now,
          createdBy: ctx.uid,
          createdByName: ctx.user.name,
        };
        tx.set(kotRef, generatedKot);
      } else if (isLiveModification) {
        const deltas = computeOrderDeltaForAmendment(order.items, nextItems);
        if (deltas.length > 0) {
          const kotRef = restRef.collection('kots').doc();
          generatedKot = {
            kotId: kotRef.id,
            orderId: order.orderId,
            orderNumber: order.orderNumber,
            tableId: order.tableId,
            tableName: order.tableName,
            tableNumber: order.tableNumber,
            orderType: order.orderType,
            kotNumber: generateSequenceCode('KOT-AMD'),
            type: 'amendment',
            items: deltas,
            status: 'new',
            priority: 'high',
            notes: 'Order amendment',
            createdAt: now,
            updatedAt: now,
            createdBy: ctx.uid,
            createdByName: ctx.user.name,
          };
          tx.set(kotRef, generatedKot);
        }
      }

      const nextOrderStatus = isSubmittingDraft ? 'placed' : order.orderStatus;
      const nextKitchenStatus = isSubmittingDraft
        ? 'new'
        : generatedKot
          ? 'new'
          : order.kitchenStatus;

      const updatedOrder: Order = {
        ...order,
        items: nextItems,
        subtotal: totals.subtotal,
        tax: totals.tax,
        discount: totals.discount,
        total: totals.total,
        notes: input.notes ?? order.notes,
        orderStatus: nextOrderStatus,
        kitchenStatus: nextKitchenStatus,
        updatedAt: now,
      };

      tx.update(orderRef, {
        items: updatedOrder.items,
        subtotal: updatedOrder.subtotal,
        tax: updatedOrder.tax,
        discount: updatedOrder.discount,
        total: updatedOrder.total,
        notes: updatedOrder.notes,
        orderStatus: updatedOrder.orderStatus,
        kitchenStatus: updatedOrder.kitchenStatus,
        updatedAt: now,
      });

      return { order: updatedOrder, kot: generatedKot };
    });

    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: existingOrder.orderStatus === 'draft' && input.submitDraft ? 'ORDER_CREATED' : 'ORDER_MODIFIED',
      entityType: 'order',
      entityId: orderId,
      details: {
        orderNumber: result.order.orderNumber,
        total: result.order.total,
        amendmentKot: result.kot?.kotNumber ?? null,
      },
    });

    if (result.kot) {
      await Promise.all([
        writeRestaurantAuditLog(restaurantId, {
          actorUid: ctx.uid,
          actorRole: ctx.user.role,
          actorName: ctx.user.name,
          action:
            result.kot.type === 'amendment'
              ? 'KOT_AMENDMENT_GENERATED'
              : 'KOT_GENERATED',
          entityType: 'kot',
          entityId: result.kot.kotId,
          details: {
            kotNumber: result.kot.kotNumber,
            orderNumber: result.order.orderNumber,
            deltas: result.kot.items.map((i) => ({
              name: i.name,
              delta: i.quantityDelta,
            })),
          },
        }),
        createNotification(restaurantId, {
          recipientUid: 'all',
          recipientRole: 'kitchen_manager',
          type: result.kot.type === 'amendment' ? 'kot_amendment' : 'kot_received',
          title:
            result.kot.type === 'amendment'
              ? `Amendment ${result.kot.kotNumber}`
              : `New KOT ${result.kot.kotNumber}`,
          message: `${result.order.orderNumber} (${
            result.order.tableName || 'Takeaway'
          }) updated`,
          relatedOrderId: orderId,
        }),
      ]);
    }

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
