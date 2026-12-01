import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { menuItemSchema } from '@/lib/validators';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'kitchen_manager'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const { itemId } = await context.params;
    const body = await request.json();

    // Kitchen manager may only toggle availability
    const parsed =
      ctx.user.role === 'kitchen_manager'
        ? menuItemSchema.pick({ available: true }).safeParse(body)
        : menuItemSchema.partial().safeParse(body);

    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid menu item update.');
    }

    const db = getAdminDb();
    const ref = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('menuItems')
      .doc(itemId);

    const snap = await ref.get();
    if (!snap.exists) {
      throw new ApiError(404, 'NOT_FOUND', 'Menu item not found.');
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
      action: 'MENU_ITEM_UPDATED',
      entityType: 'menuItem',
      entityId: itemId,
      details: parsed.data,
    });

    return NextResponse.json({ item: { ...snap.data(), ...updates } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const { itemId } = await context.params;

    const db = getAdminDb();
    const ref = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('menuItems')
      .doc(itemId);

    const snap = await ref.get();
    if (!snap.exists) {
      throw new ApiError(404, 'NOT_FOUND', 'Menu item not found.');
    }

    await ref.delete();
    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'MENU_ITEM_DELETED',
      entityType: 'menuItem',
      entityId: itemId,
      details: { name: snap.data()?.name },
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
