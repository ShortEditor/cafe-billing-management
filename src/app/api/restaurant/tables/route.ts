import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { tableSchema } from '@/lib/validators';
import type { RestaurantTable } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'cashier', 'kitchen_manager', 'captain', 'customer'],
      requireOperationalRestaurant: true,
    });
    const db = getAdminDb();
    const snap = await db
      .collection('restaurants')
      .doc(ctx.user.restaurantId!)
      .collection('tables')
      .orderBy('tableNumber', 'asc')
      .get();

    const tables = snap.docs.map((d) => d.data() as RestaurantTable);
    return NextResponse.json({ tables });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const body = await request.json();
    const parsed = tableSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid table details.'
      );
    }

    const db = getAdminDb();
    const existing = await db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('tables')
      .where('tableNumber', '==', parsed.data.tableNumber)
      .limit(1)
      .get();

    if (!existing.empty) {
      throw new ApiError(
        409,
        'TABLE_NUMBER_EXISTS',
        `Table #${parsed.data.tableNumber} already exists.`
      );
    }

    const ref = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('tables')
      .doc();
    const now = new Date().toISOString();

    const table: RestaurantTable = {
      tableId: ref.id,
      ...parsed.data,
      currentOrderId: null,
      createdAt: now,
      updatedAt: now,
    };

    await ref.set(table);
    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'TABLE_CREATED',
      entityType: 'table',
      entityId: table.tableId,
      details: { tableNumber: table.tableNumber, tableName: table.tableName },
    });

    return NextResponse.json({ table }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
