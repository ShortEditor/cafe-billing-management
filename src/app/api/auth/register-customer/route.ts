import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { extractBearerToken, handleApiError, ApiError } from '@/lib/server/auth';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { registerCustomerSchema } from '@/lib/validators';
import { DEFAULT_RESTAURANT_ID } from '@/lib/constants';
import type { UserProfile } from '@/types';

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request, 'register-customer', 20, 60_000);

    const body = await request.json();
    const parsed = registerCustomerSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid customer registration data.'
      );
    }

    const data = parsed.data;
    const auth = getAdminAuth();
    const db = getAdminDb();
    const bearerToken = extractBearerToken(request);

    let uid: string;
    let createdNewAuthUser = false;
    let resolvedEmail = data.email;
    let resolvedName = data.name;

    if (bearerToken) {
      let decoded;
      try {
        decoded = await auth.verifyIdToken(bearerToken, true);
      } catch {
        throw new ApiError(401, 'INVALID_TOKEN', 'Invalid Google authentication session.');
      }
      uid = decoded.uid;
      resolvedEmail = decoded.email || data.email;
      resolvedName = decoded.name || data.name;

      const existingProfile = await db.collection('users').doc(uid).get();
      if (existingProfile.exists) {
        return NextResponse.json(
          { user: existingProfile.data() as UserProfile },
          { status: 200 }
        );
      }
    } else {
      if (!data.password) {
        throw new ApiError(400, 'PASSWORD_REQUIRED', 'Password is required.');
      }

      const existing = await auth.getUserByEmail(data.email).catch(() => null);
      if (existing) {
        throw new ApiError(
          409,
          'EMAIL_EXISTS',
          'An account with this email already exists.'
        );
      }

      const authUser = await auth.createUser({
        email: data.email,
        password: data.password,
        displayName: data.name,
        disabled: false,
      });
      uid = authUser.uid;
      createdNewAuthUser = true;
    }

    try {
      const now = new Date().toISOString();
      await auth.setCustomUserClaims(uid, {
        role: 'customer',
        restaurantId: DEFAULT_RESTAURANT_ID,
      });

      const userProfile: UserProfile = {
        uid,
        name: resolvedName,
        email: resolvedEmail,
        phone: data.phone || '',
        role: 'customer',
        restaurantId: DEFAULT_RESTAURANT_ID,
        active: true,
        createdAt: now,
        updatedAt: now,
      };

      await db.collection('users').doc(uid).set(userProfile);

      await writeRestaurantAuditLog(DEFAULT_RESTAURANT_ID, {
        actorUid: uid,
        actorRole: 'customer',
        actorName: resolvedName,
        action: 'CUSTOMER_REGISTERED',
        entityType: 'user',
        entityId: uid,
        details: {
          email: resolvedEmail,
          authMethod: bearerToken ? 'google' : 'email_password',
        },
      });

      return NextResponse.json({ user: userProfile }, { status: 201 });
    } catch (innerError) {
      if (createdNewAuthUser) {
        await auth.deleteUser(uid).catch(() => {});
      }
      throw innerError;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
