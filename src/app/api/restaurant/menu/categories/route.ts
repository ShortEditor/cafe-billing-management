import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { menuCategorySchema } from '@/lib/validators';
import type { MenuCategory } from '@/types';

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
      .collection('menuCategories')
      .orderBy('displayOrder', 'asc')
      .get();

    const categories = snap.docs.map((d) => d.data() as MenuCategory);
    return NextResponse.json({ categories });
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
    const parsed = menuCategorySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid category data.'
      );
    }

    const db = getAdminDb();
    const ref = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('menuCategories')
      .doc();
    const now = new Date().toISOString();

    const category: MenuCategory = {
      categoryId: ref.id,
      ...parsed.data,
      createdAt: now,
      updatedAt: now,
    };

    await ref.set(category);
    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'MENU_CATEGORY_CREATED',
      entityType: 'menuCategory',
      entityId: category.categoryId,
      details: { name: category.name },
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
