import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { menuCategorySchema } from '@/lib/validators';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ categoryId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const { categoryId } = await context.params;
    const body = await request.json();
    const parsed = menuCategorySchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid category update.');
    }

    const db = getAdminDb();
    const ref = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('menuCategories')
      .doc(categoryId);

    const snap = await ref.get();
    if (!snap.exists) {
      throw new ApiError(404, 'NOT_FOUND', 'Category not found.');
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
      action: 'MENU_CATEGORY_UPDATED',
      entityType: 'menuCategory',
      entityId: categoryId,
      details: parsed.data,
    });

    return NextResponse.json({ category: { ...snap.data(), ...updates } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ categoryId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const { categoryId } = await context.params;

    const db = getAdminDb();
    const ref = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('menuCategories')
      .doc(categoryId);

    const snap = await ref.get();
    if (!snap.exists) {
      throw new ApiError(404, 'NOT_FOUND', 'Category not found.');
    }

    await ref.delete();
    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'MENU_CATEGORY_DELETED',
      entityType: 'menuCategory',
      entityId: categoryId,
      details: { name: snap.data()?.name },
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
