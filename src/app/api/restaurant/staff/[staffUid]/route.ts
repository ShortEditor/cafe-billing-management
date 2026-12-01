import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { writeRestaurantAuditLog } from '@/lib/server/audit';
import { updateStaffSchema } from '@/lib/validators';
import type { StaffMember } from '@/types';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ staffUid: string }> }
) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: true,
    });
    const restaurantId = ctx.user.restaurantId!;
    const { staffUid } = await context.params;

    const body = await request.json();
    const parsed = updateStaffSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid staff update payload.'
      );
    }

    if (staffUid === ctx.uid && parsed.data.active === false) {
      throw new ApiError(400, 'CANNOT_DISABLE_SELF', 'You cannot disable your own account.');
    }
    if (staffUid === ctx.restaurant?.ownerUid && parsed.data.role && parsed.data.role !== 'restaurant_admin') {
      throw new ApiError(
        400,
        'CANNOT_DEMOTE_OWNER',
        'Restaurant owner role must remain Restaurant Admin.'
      );
    }

    const db = getAdminDb();
    const staffRef = db
      .collection('restaurants')
      .doc(restaurantId)
      .collection('staff')
      .doc(staffUid);
    const staffSnap = await staffRef.get();

    if (!staffSnap.exists) {
      throw new ApiError(404, 'STAFF_NOT_FOUND', 'Staff member not found.');
    }

    const existing = staffSnap.data() as StaffMember;
    const now = new Date().toISOString();
    const updates = {
      ...parsed.data,
      updatedAt: now,
    };

    const batch = db.batch();
    batch.update(staffRef, updates);
    batch.update(db.collection('users').doc(staffUid), updates);
    await batch.commit();

    const auth = getAdminAuth();
    if (parsed.data.active !== undefined) {
      await auth.updateUser(staffUid, { disabled: !parsed.data.active });
    }
    if (parsed.data.role) {
      await auth.setCustomUserClaims(staffUid, {
        role: parsed.data.role,
        restaurantId,
      });
    }

    const updated = { ...existing, ...updates };
    await writeRestaurantAuditLog(restaurantId, {
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action:
        parsed.data.active === false
          ? 'STAFF_DISABLED'
          : parsed.data.active === true
          ? 'STAFF_ENABLED'
          : 'STAFF_UPDATED',
      entityType: 'staff',
      entityId: staffUid,
      details: parsed.data,
    });

    return NextResponse.json({ staff: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
