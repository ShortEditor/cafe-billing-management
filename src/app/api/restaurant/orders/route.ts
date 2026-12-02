import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { createNotification, writeRestaurantAuditLog } from '@/lib/server/audit';
import { calculateOrderTotals } from '@/lib/domain/calculations';
import {
  generateSequenceCode,
  resolveOrderItemsFromMenu,
} from '@/lib/server/order-helpers';
import { createOrderSchema } from '@/lib/validators';
import type { KOT, Order, RestaurantTable } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'cashier', 'kitchen_manager', 'captain', 'customer'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const statusFilter = request.nextUrl.searchParams.get('status');

    const db = getAdminDb();
    const ordersCol = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('orders');

    let snap;
    if (ctx.user.role === 'customer') {
      snap = await ordersCol
        .where('createdBy', '==', ctx.uid)
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get();
    } else if (statusFilter) {
      snap = await ordersCol
        .where('orderStatus', '==', statusFilter)
        .orderBy('createdAt', 'desc')
        .limit(150)
        .get();
    } else {
      snap = await ordersCol.orderBy('createdAt', 'desc').limit(150).get();
    }

    const orders = snap.docs.map((d) => d.data() as Order);
    return NextResponse.json({ orders });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request, 'create-order', 60, 60_000);
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'cashier', 'customer'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;

    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid order payload.'
      );
    }

    const rawInput = parsed.data;
    const isCustomer = ctx.user.role === 'customer';
    const input = {
      ...rawInput,
      isDraft: isCustomer ? false : rawInput.isDraft,
      discount: isCustomer ? 0 : rawInput.discount,
    };
    if (input.orderType === 'dine_in' && !input.tableId) {
      throw new ApiError(
        400,
        'TABLE_REQUIRED',
        'Please select a table for dine-in orders.'
      );
    }

    const db = getAdminDb();
    const restRef = db.collection('restaurants').doc(restaurantId);

    // Prevent duplicate submission if idempotencyKey is provided
    if (input.idempotencyKey) {
      const existingSnap = await restRef
        .collection('orders')
        .where('idempotencyKey', '==', input.idempotencyKey)
        .limit(1)
        .get();
      if (!existingSnap.empty) {
        return NextResponse.json(
          { order: existingSnap.docs[0]!.data(), deduplicated: true },
          { status: 200 }
        );
      }
    }

    // Authoritative server-side menu resolution & total calculation
    const items = await resolveOrderItemsFromMenu(
      restaurantId,
      input.items,
      !input.isDraft
    );
    const totals = calculateOrderTotals(items, input.discount);

    const now = new Date().toISOString();
    const orderRef = restRef.collection('orders').doc();
    const orderNumber = generateSequenceCode('ORD');

    const result = await db.runTransaction(async (tx) => {
      let tableName: string | null = null;
      let tableNumber: number | null = null;

      if (input.orderType === 'dine_in' && input.tableId) {
        const tableRef = restRef.collection('tables').doc(input.tableId);
        const tableSnap = await tx.get(tableRef);
        if (!tableSnap.exists) {
          throw new ApiError(404, 'TABLE_NOT_FOUND', 'Selected table does not exist.');
        }
        const table = tableSnap.data() as RestaurantTable;
        if (!table.active || table.status === 'disabled') {
          throw new ApiError(
            400,
            'TABLE_DISABLED',
            `Table "${table.tableName}" is currently disabled.`
          );
        }
        if (!input.isDraft && table.status === 'occupied' && table.currentOrderId) {
          throw new ApiError(
            409,
            'TABLE_OCCUPIED',
            `Table "${table.tableName}" is already occupied. Open its existing order to add items.`
          );
        }
        tableName = table.tableName;
        tableNumber = table.tableNumber;

        if (!input.isDraft) {
          tx.update(tableRef, {
            status: 'occupied',
            currentOrderId: orderRef.id,
            updatedAt: now,
          });
        }
      }

      const order: Order & { idempotencyKey?: string } = {
        orderId: orderRef.id,
        orderNumber,
        tableId: input.orderType === 'dine_in' ? (input.tableId ?? null) : null,
        tableName,
        tableNumber,
        orderType: input.orderType,
        createdBy: ctx.uid,
        createdByName: ctx.user.name,
        assignedCaptain: null,
        assignedCaptainName: null,
        items,
        subtotal: totals.subtotal,
        tax: totals.tax,
        discount: totals.discount,
        total: totals.total,
        orderStatus: input.isDraft ? 'draft' : 'placed',
        kitchenStatus: input.isDraft ? 'none' : 'new',
        serviceStatus: 'pending',
        paymentStatus: 'unpaid',
        billId: null,
        notes: input.notes || '',
        cancellationReason: null,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
      };

      tx.set(orderRef, order);

      let createdKot: KOT | null = null;
      if (!input.isDraft) {
        const kotRef = restRef.collection('kots').doc();
        createdKot = {
          kotId: kotRef.id,
          orderId: order.orderId,
          orderNumber: order.orderNumber,
          tableId: order.tableId,
          tableName: order.tableName,
          tableNumber: order.tableNumber,
          orderType: order.orderType,
          kotNumber: generateSequenceCode('KOT'),
          type: 'initial',
          items: items.map((item) => ({
            lineId: item.lineId,
            itemId: item.itemId,
            name: item.name,
            variantName: item.variantName ?? null,
            quantityDelta: item.quantity,
            quantity: item.quantity,
            modifiers: item.modifiers,
            notes: item.notes,
            ready: false,
            rejected: false,
          })),
          status: 'new',
          priority: 'normal',
          notes: order.notes,
          createdAt: now,
          updatedAt: now,
          createdBy: ctx.uid,
          createdByName: ctx.user.name,
        };
        tx.set(kotRef, createdKot);
      }

      return { order, kot: createdKot };
    });

    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: input.isDraft ? 'DRAFT_ORDER_SAVED' : 'ORDER_CREATED',
      entityType: 'order',
      entityId: result.order.orderId,
      details: {
        orderNumber: result.order.orderNumber,
        orderType: result.order.orderType,
        total: result.order.total,
      },
    });

    if (result.kot) {
      await Promise.all([
        writeRestaurantAuditLog(restaurantId, {
          actorUid: ctx.uid,
          actorRole: ctx.user.role,
          actorName: ctx.user.name,
          action: 'KOT_GENERATED',
          entityType: 'kot',
          entityId: result.kot.kotId,
          details: {
            kotNumber: result.kot.kotNumber,
            orderNumber: result.order.orderNumber,
            type: 'initial',
          },
        }),
        createNotification(restaurantId, {
          recipientUid: 'all',
          recipientRole: 'kitchen_manager',
          type: 'kot_received',
          title: `New KOT ${result.kot.kotNumber}`,
          message: `${result.order.orderNumber} (${
            result.order.tableName || 'Takeaway'
          }) — ${result.order.items.length} line item(s)`,
          relatedOrderId: result.order.orderId,
        }),
      ]);
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
