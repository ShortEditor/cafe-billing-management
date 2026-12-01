import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { tableSchema } from '@/lib/validators';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ tableId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'cashier', 'captain'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const { tableId } = await context.params;
    const body = await request.json();

    const parsed =
      ctx.user.role === 'restaurant_admin' || ctx.user.role === 'super_admin'
        ? tableSchema.partial().safeParse(body)
        : tableSchema.pick({ status: true }).safeParse(body);

    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid table update.');
    }

    const db = getAdminDb();
    const ref = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('tables')
      .doc(tableId);
    const snap = await ref.get();

    if (!snap.exists) {
      throw new ApiError(404, 'NOT_FOUND', 'Table not found.');
    }

    const updates = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    await ref.update(updates);

    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'TABLE_UPDATED',
      entityType: 'table',
      entityId: tableId,
      details: parsed.data,
    });

    return NextResponse.json({ table: { ...snap.data(), ...updates } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ tableId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const { tableId } = await context.params;

    const db = getAdminDb();
    const ref = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('tables')
      .doc(tableId);
    const snap = await ref.get();

    if (!snap.exists) {
      throw new ApiError(404, 'NOT_FOUND', 'Table not found.');
    }
    if (snap.data()?.status === 'occupied') {
      throw new ApiError(
        400,
        'TABLE_OCCUPIED',
        'Cannot delete an occupied table while an active order is running.'
      );
    }

    await ref.delete();
    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'TABLE_DELETED',
      entityType: 'table',
      entityId: tableId,
      details: { tableNumber: snap.data()?.tableNumber },
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
