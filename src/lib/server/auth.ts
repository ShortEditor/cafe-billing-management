import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { validateRestaurantOperationalAccess } from '@/lib/domain/lifecycle';
import { DEFAULT_RESTAURANT_ID } from '@/lib/constants';
import type { Restaurant, UserProfile, UserRole } from '@/types';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface AuthContext {
  uid: string;
  email: string;
  user: UserProfile;
  restaurant: Restaurant | null;
}

export function extractBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  if (!authHeader) return null;
  const [scheme, token] = authHeader.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim();
}

export async function requireAuthContext(
  request: NextRequest,
  options: {
    allowedRoles?: UserRole[];
    restaurantId?: string | null;
    requireOperationalRestaurant?: boolean;
    allowExpiredReadOnly?: boolean;
  } = {}
): Promise<AuthContext> {
  const token = extractBearerToken(request);
  if (!token) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Authentication token is required.');
  }

  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(token, true);
  } catch {
    throw new ApiError(401, 'INVALID_TOKEN', 'Invalid or expired authentication session.');
  }

  const db = getAdminDb();
  const userSnap = await db.collection('users').doc(decoded.uid).get();
  if (!userSnap.exists) {
    throw new ApiError(403, 'USER_PROFILE_MISSING', 'User profile does not exist.');
  }

  const user = userSnap.data() as UserProfile;
  if (!user.active) {
    throw new ApiError(403, 'ACCOUNT_DISABLED', 'Your user account has been disabled.');
  }

  if (options.allowedRoles && !options.allowedRoles.includes(user.role)) {
    throw new ApiError(
      403,
      'FORBIDDEN_ROLE',
      'You do not have permission to perform this action.'
    );
  }

  const targetRestaurantId =
    options.restaurantId ??
    user.restaurantId ??
    (user.role === 'super_admin' ? DEFAULT_RESTAURANT_ID : null);
  let restaurant: Restaurant | null = null;

  if (user.role === 'super_admin' && !user.restaurantId && targetRestaurantId) {
    user.restaurantId = targetRestaurantId;
  }

  if (user.role !== 'super_admin') {
    if (!user.restaurantId) {
      throw new ApiError(403, 'NO_RESTAURANT', 'User is not linked to any restaurant.');
    }
    if (options.restaurantId && options.restaurantId !== user.restaurantId) {
      throw new ApiError(
        403,
        'TENANT_ISOLATION_VIOLATION',
        'Access to another restaurant tenant is strictly prohibited.'
      );
    }
  }

  if (targetRestaurantId) {
    const restSnap = await db.collection('restaurants').doc(targetRestaurantId).get();
    if (!restSnap.exists) {
      throw new ApiError(404, 'RESTAURANT_NOT_FOUND', 'Restaurant not found.');
    }
    restaurant = restSnap.data() as Restaurant;

    const shouldCheckOperational = options.requireOperationalRestaurant ?? true;
    if (shouldCheckOperational && user.role !== 'super_admin') {
      const access = validateRestaurantOperationalAccess(restaurant);
      if (!access.allowed) {
        if (access.code === 'RESTAURANT_EXPIRED' && restaurant.status === 'active') {
          await restSnap.ref.update({
            status: 'expired',
            updatedAt: new Date().toISOString(),
          });
          restaurant.status = 'expired';
        }
        if (!options.allowExpiredReadOnly || access.code !== 'RESTAURANT_EXPIRED') {
          throw new ApiError(
            403,
            access.code ?? 'RESTAURANT_INACTIVE',
            access.reason ?? 'Restaurant cannot perform operational actions.'
          );
        }
      }
    }
  }

  return {
    uid: decoded.uid,
    email: decoded.email ?? user.email,
    user,
    restaurant,
  };
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status }
    );
  }
  console.error('[CafeFlow API Error]', error);
  const message =
    error instanceof Error ? error.message : 'An unexpected server error occurred.';
  return NextResponse.json(
    { error: message, code: 'INTERNAL_SERVER_ERROR' },
    { status: 500 }
  );
}
