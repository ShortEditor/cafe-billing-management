import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { createStaffSchema } from '@/lib/validators';
import type { StaffMember, UserProfile } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: false,
    });
    const restaurantId = ctx.user.restaurantId!;
    const db = getAdminDb();

    const snap = await db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('staff')
      .orderBy('createdAt', 'desc')
      .get();

    const staff = snap.docs.map((d) => d.data() as StaffMember);
    return NextResponse.json({ staff });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request, 'create-staff', 20, 60_000);
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;

    const body = await request.json();
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid staff details.'
      );
    }

    const data = parsed.data;
    const auth = getAdminAuth();
    const db = getAdminDb();

    const existing = await auth.getUserByEmail(data.email).catch(() => null);
    if (existing) {
      throw new ApiError(409, 'EMAIL_EXISTS', 'A user with this email already exists.');
    }

    let createdUid: string | null = null;
    try {
      const authUser = await auth.createUser({
        email: data.email,
        password: data.password,
        displayName: data.name,
        disabled: false,
      });
      createdUid = authUser.uid;

      await auth.setCustomUserClaims(createdUid, {
        role: data.role,
        restaurantId,
      });

      const now = new Date().toISOString();
      const userProfile: UserProfile = {
        uid: createdUid,
        name: data.name,
        email: data.email,
        phone: data.phone,
        role: data.role,
        restaurantId,
        active: true,
        createdAt: now,
        updatedAt: now,
      };

      const staffDoc: StaffMember = {
        uid: createdUid,
        name: data.name,
        email: data.email,
        phone: data.phone,
        role: data.role,
        active: true,
        createdAt: now,
        updatedAt: now,
      };

      const batch = db.batch();
      batch.set(db.collection('users').doc(createdUid), userProfile);
      batch.set(
        db.collection('restaurants').doc(restaurantId).collection('staff').doc(createdUid),
        staffDoc
      );
      await batch.commit();

      await writeRestaurantAuditLog(restaurantId, {
        actorUid: ctx.uid,
        actorRole: ctx.user.role,
        actorName: ctx.user.name,
        action: 'STAFF_CREATED',
        entityType: 'staff',
        entityId: createdUid,
        details: { name: data.name, email: data.email, role: data.role },
      });

      return NextResponse.json({ staff: staffDoc }, { status: 201 });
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
