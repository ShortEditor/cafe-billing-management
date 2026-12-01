import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { handleApiError, requireAuthContext } from '@/lib/server/auth';

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin', 'cashier', 'kitchen_manager', 'captain'],
      requireOperationalRestaurant: false,
    });
    const restaurantId = ctx.user.restaurantId!;
    const body = await request.json();
    const notificationId =
      typeof body?.notificationId === 'string' ? body.notificationId : null;

    const db = getAdminDb();
    const col = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('notifications');

    if (notificationId) {
      await col.doc(notificationId).update({ read: true });
    } else if (Array.isArray(body?.notificationIds)) {
      const batch = db.batch();
      for (const id of body.notificationIds.slice(0, 50)) {
        if (typeof id === 'string') {
          batch.update(col.doc(id), { read: true });
        }
      }
      await batch.commit();
    }

    return NextResponse.json({ updated: true });
  } catch (error) {
    return handleApiError(error);
  }
}
