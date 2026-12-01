import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { createNotification, writeRestaurantAuditLog } from '@/lib/server/audit';
import { canTransitionServiceStatus } from '@/lib/domain/kot';
import { captainActionSchema } from '@/lib/validators';
import type { Order } from '@/types';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'captain'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const { orderId } = await context.params;

    const body = await request.json();
    const parsed = captainActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid service action payload.');
    }

    const { action, captainUid } = parsed.data;
    const db = getAdminDb();
    const restRef = db.collection('restaurants').doc(restaurantId);
    const orderRef = restRef.collection('orders').doc(orderId);

    const updatedOrder = await db.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) {
        throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      }
      const order = snap.data() as Order;
      const now = new Date().toISOString();

      if (action === 'assign') {
        if (!canTransitionServiceStatus(order.serviceStatus, 'assigned')) {
          throw new ApiError(
            400,
            'INVALID_SERVICE_TRANSITION',
            `Cannot assign order when service status is "${order.serviceStatus}".`
          );
        }

        let targetUid = ctx.uid;
        let targetName = ctx.user.name;

        if (
          captainUid &&
          captainUid !== ctx.uid &&
          (ctx.user.role === 'restaurant_admin' || ctx.user.role === 'super_admin')
        ) {
          const staffSnap = await tx.get(restRef.collection('staff').doc(captainUid));
          if (staffSnap.exists) {
            targetUid = captainUid;
            targetName = staffSnap.data()?.name || targetName;
          }
        }

        tx.update(orderRef, {
          assignedCaptain: targetUid,
          assignedCaptainName: targetName,
          serviceStatus: 'assigned',
          updatedAt: now,
        });

        return {
          ...order,
          assignedCaptain: targetUid,
          assignedCaptainName: targetName,
          serviceStatus: 'assigned' as const,
          updatedAt: now,
        };
      }

      // action === 'deliver'
      if (!canTransitionServiceStatus(order.serviceStatus, 'delivered')) {
        throw new ApiError(
          400,
          'INVALID_SERVICE_TRANSITION',
          `Cannot mark delivered when service status is "${order.serviceStatus}".`
        );
      }

      const isAlreadyPaid = order.paymentStatus === 'paid';
      const nextOrderStatus = isAlreadyPaid ? 'completed' : 'delivered';

      tx.update(orderRef, {
        assignedCaptain: order.assignedCaptain ?? ctx.uid,
        assignedCaptainName: order.assignedCaptainName ?? ctx.user.name,
        serviceStatus: 'delivered',
        orderStatus: nextOrderStatus,
        completedAt: isAlreadyPaid ? now : order.completedAt,
        updatedAt: now,
      });

      if (isAlreadyPaid && order.tableId) {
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

      return {
        ...order,
        assignedCaptain: order.assignedCaptain ?? ctx.uid,
        assignedCaptainName: order.assignedCaptainName ?? ctx.user.name,
        serviceStatus: 'delivered' as const,
        orderStatus: nextOrderStatus,
        updatedAt: now,
      };
    });

    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: action === 'assign' ? 'CAPTAIN_ASSIGNED' : 'ORDER_DELIVERED',
      entityType: 'order',
      entityId: orderId,
      details: {
        orderNumber: updatedOrder.orderNumber,
        captainName: updatedOrder.assignedCaptainName,
      },
    });

    if (action === 'deliver') {
      await createNotification(restaurantId, {
        recipientUid: 'all',
        recipientRole: 'cashier',
        type: 'order_delivered',
        title: `Delivered: ${updatedOrder.orderNumber}`,
        message: `${updatedOrder.orderNumber} (${
          updatedOrder.tableName || 'Takeaway'
        }) was delivered by ${updatedOrder.assignedCaptainName}.`,
        relatedOrderId: orderId,
      });
    }

    return NextResponse.json({ order: updatedOrder });
  } catch (error) {
    return handleApiError(error);
  }
}
