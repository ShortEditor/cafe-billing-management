import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { restaurantSettingsSchema } from '@/lib/validators';
import type { Restaurant } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: false,
    });
    return NextResponse.json({ restaurant: ctx.restaurant });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;

    const body = await request.json();
    const parsed = restaurantSettingsSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid settings payload.'
      );
    }

    const db = getAdminDb();
    const ref = db.collection('restaurants').doc(restaurantId);
    const updates: Partial<Restaurant> = {
      updatedAt: new Date().toISOString(),
    };

    if (parsed.data.restaurantName) updates.restaurantName = parsed.data.restaurantName;
    if (parsed.data.phone) updates.phone = parsed.data.phone;
    if (parsed.data.address) updates.address = parsed.data.address;
    if (parsed.data.logoUrl !== undefined) updates.logoUrl = parsed.data.logoUrl;
    if (parsed.data.settings) updates.settings = parsed.data.settings;

    await ref.update(updates);
    const updated = (await ref.get()).data() as Restaurant;

    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'RESTAURANT_SETTINGS_UPDATED',
      entityType: 'restaurant',
      entityId: restaurantId,
      details: parsed.data,
    });

    return NextResponse.json({ restaurant: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
