import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { handleApiError, ApiError } from '@/lib/server/auth';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { writePlatformAuditLog, writeRestaurantAuditLog } from '@/lib/server/audit';
import { registerRestaurantSchema } from '@/lib/validators';
import type { PlatformSettings, Restaurant, StaffMember, UserProfile } from '@/types';

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request, 'register-restaurant', 10, 60_000);

    const body = await request.json();
    const parsed = registerRestaurantSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid registration data.'
      );
    }

    const data = parsed.data;
    if (!data.password) {
      throw new ApiError(400, 'PASSWORD_REQUIRED', 'Password is required.');
    }

    const auth = getAdminAuth();
    const db = getAdminDb();

    let createdUid: string | null = null;
    try {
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
        displayName: data.ownerName,
        disabled: false,
      });
      createdUid = authUser.uid;

      const settingsSnap = await db.collection('platformSettings').doc('default').get();
      const platformSettings = settingsSnap.exists
        ? (settingsSnap.data() as PlatformSettings)
        : null;

      const autoApprove = platformSettings?.autoApproveRestaurants ?? false;
      const now = new Date().toISOString();
      const restaurantRef = db.collection('restaurants').doc();
      const restaurantId = restaurantRef.id;

      await auth.setCustomUserClaims(createdUid, {
        role: 'restaurant_admin',
        restaurantId,
      });

      const restaurant: Restaurant = {
        restaurantId,
        restaurantName: data.restaurantName,
        ownerUid: createdUid,
        ownerName: data.ownerName,
        email: data.email,
        phone: data.phone,
        address: data.address,
        logoUrl: data.logoUrl ?? null,
        status: autoApprove ? 'active' : 'pending',
        approved: autoApprove,
        rejectionReason: null,
        suspensionReason: null,
        expiryDate: null,
        settings: {
          currency: 'INR',
          defaultTaxRate: 5,
          serviceChargeRate: 0,
          receiptHeader: data.restaurantName,
          receiptFooter: 'Thank you for visiting! Please come again.',
          allowOrderModification: true,
          autoAssignCaptain: false,
        },
        createdAt: now,
        updatedAt: now,
      };

      const userProfile: UserProfile = {
        uid: createdUid,
        name: data.ownerName,
        email: data.email,
        phone: data.phone,
        role: 'restaurant_admin',
        restaurantId,
        active: true,
        createdAt: now,
        updatedAt: now,
      };

      const staffDoc: StaffMember = {
        uid: createdUid,
        name: data.ownerName,
        email: data.email,
        phone: data.phone,
        role: 'restaurant_admin',
        active: true,
        createdAt: now,
        updatedAt: now,
      };

      const batch = db.batch();
      batch.set(restaurantRef, restaurant);
      batch.set(db.collection('users').doc(createdUid), userProfile);
      batch.set(restaurantRef.collection('staff').doc(createdUid), staffDoc);
      await batch.commit();

      await Promise.all([
        writePlatformAuditLog({
          actorUid: createdUid,
          actorRole: 'public',
          actorName: data.ownerName,
          action: 'RESTAURANT_REGISTERED',
          entityType: 'restaurant',
          entityId: restaurantId,
          details: {
            restaurantName: data.restaurantName,
            email: data.email,
            autoApproved: autoApprove,
          },
        }),
        writeRestaurantAuditLog(restaurantId, {
          actorUid: createdUid,
          actorRole: 'restaurant_admin',
          actorName: data.ownerName,
          action: 'RESTAURANT_REGISTERED',
          entityType: 'restaurant',
          entityId: restaurantId,
          details: { status: restaurant.status },
        }),
      ]);

      return NextResponse.json(
        {
          restaurantId,
          uid: createdUid,
          status: restaurant.status,
          message: autoApprove
            ? 'Restaurant registered and activated.'
            : 'Registration submitted and pending Super Admin approval.',
        },
        { status: 201 }
      );
    } catch (innerError) {
      if (createdUid) {
        await auth.deleteUser(createdUid).catch(() => {});
      }
      throw innerError;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
