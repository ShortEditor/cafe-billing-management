import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { extractBearerToken, handleApiError, ApiError } from '@/lib/server/auth';
import { validateRestaurantOperationalAccess } from '@/lib/domain/lifecycle';
import { DEFAULT_RESTAURANT_ID } from '@/lib/constants';
import type { Restaurant, UserProfile } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const token = extractBearerToken(request);
    if (!token) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication token is required.');
    }

    let decoded;
    try {
      decoded = await getAdminAuth().verifyIdToken(token, true);
    } catch {
      throw new ApiError(401, 'INVALID_TOKEN', 'Invalid or expired session.');
    }

    const db = getAdminDb();
    const userSnap = await db.collection('users').doc(decoded.uid).get();
    if (!userSnap.exists) {
      throw new ApiError(404, 'USER_PROFILE_MISSING', 'User profile not found.');
    }

    const user = userSnap.data() as UserProfile;
    const resolvedRestaurantId =
      user.restaurantId ||
      (user.role === 'super_admin' ? DEFAULT_RESTAURANT_ID : null);
    if (user.role === 'super_admin' && !user.restaurantId) {
      user.restaurantId = resolvedRestaurantId;
    }

    let restaurant: Restaurant | null = null;
    let operationalAccess: ReturnType<typeof validateRestaurantOperationalAccess> = {
      allowed: true,
    };

    if (resolvedRestaurantId) {
      const restSnap = await db.collection('restaurants').doc(resolvedRestaurantId).get();
      if (restSnap.exists) {
        restaurant = restSnap.data() as Restaurant;
        operationalAccess = validateRestaurantOperationalAccess(restaurant);
        if (
          !operationalAccess.allowed &&
          operationalAccess.code === 'RESTAURANT_EXPIRED' &&
          restaurant.status === 'active'
        ) {
          await restSnap.ref.update({
            status: 'expired',
            updatedAt: new Date().toISOString(),
          });
          restaurant.status = 'expired';
        }
      }
    }

    return NextResponse.json({
      user,
      restaurant,
      operationalAccess,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
