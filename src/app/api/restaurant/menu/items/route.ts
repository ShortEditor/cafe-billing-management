import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { menuItemSchema } from '@/lib/validators';
import type { MenuItem } from '@/types';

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
      .collection('menuItems')
      .orderBy('name', 'asc')
      .get();

    const items = snap.docs.map((d) => d.data() as MenuItem);
    return NextResponse.json({ items });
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
    const parsed = menuItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid menu item data.'
      );
    }

    const db = getAdminDb();
    const catSnap = await db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('menuCategories')
      .doc(parsed.data.categoryId)
      .get();

    if (!catSnap.exists) {
      throw new ApiError(400, 'INVALID_CATEGORY', 'Selected menu category does not exist.');
    }

    const ref = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('menuItems')
      .doc();
    const now = new Date().toISOString();

    const item: MenuItem = {
      itemId: ref.id,
      ...parsed.data,
      imageUrl: parsed.data.imageUrl ?? null,
      createdAt: now,
      updatedAt: now,
    };

    await ref.set(item);
    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'MENU_ITEM_CREATED',
      entityType: 'menuItem',
      entityId: item.itemId,
      details: { name: item.name, price: item.price },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
