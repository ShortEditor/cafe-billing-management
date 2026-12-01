import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { canPerformLifecycleAction } from '@/lib/domain/lifecycle';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import {
  createNotification,
  writePlatformAuditLog,
  writeRestaurantAuditLog,
} from '@/lib/server/audit';
import { lifecycleActionSchema } from '@/lib/validators';
import type { PlatformSettings, Restaurant } from '@/types';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ restaurantId: string }> }
) {
  try {
    enforceRateLimit(request, 'super-admin-lifecycle', 40, 60_000);
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin'],
      requireOperationalRestaurant: false,
    });

    const { restaurantId } = await context.params;
    const body = await request.json();
    const parsed = lifecycleActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid lifecycle payload.'
      );
    }

    const { action, reason, expiryDate, activateImmediately } = parsed.data;
    const db = getAdminDb();
    const restRef = db.collection('restaurants').doc(restaurantId);
    const restSnap = await restRef.get();

    if (!restSnap.exists) {
      throw new ApiError(404, 'RESTAURANT_NOT_FOUND', 'Restaurant not found.');
    }

    const restaurant = restSnap.data() as Restaurant;
    if (!canPerformLifecycleAction(restaurant.status, action)) {
      throw new ApiError(
        400,
        'INVALID_LIFECYCLE_TRANSITION',
        `Cannot perform "${action}" when restaurant status is "${restaurant.status}".`
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const updates: Partial<Restaurant> = {
      updatedAt: nowIso,
    };

    let notificationTitle = '';
    let notificationMessage = '';

    if (action === 'approve') {
      const settingsSnap = await db.collection('platformSettings').doc('default').get();
      const defaultTrialDays = settingsSnap.exists
        ? ((settingsSnap.data() as PlatformSettings).defaultTrialDays ?? 30)
        : 30;
      const defaultExpiry = new Date(
        now.getTime() + defaultTrialDays * 86_400_000
      ).toISOString();

      updates.approved = true;
      updates.rejectionReason = null;
      updates.status = activateImmediately === false ? 'approved' : 'active';
      updates.expiryDate = expiryDate ?? restaurant.expiryDate ?? defaultExpiry;
      notificationTitle = 'Restaurant Approved';
      notificationMessage =
        updates.status === 'active'
          ? 'Your restaurant has been approved and activated!'
          : 'Your restaurant has been approved and is awaiting activation.';
    } else if (action === 'reject') {
      updates.approved = false;
      updates.status = 'rejected';
      updates.rejectionReason = reason || 'Application did not meet approval criteria.';
      notificationTitle = 'Restaurant Registration Rejected';
      notificationMessage = updates.rejectionReason;
    } else if (action === 'activate') {
      updates.approved = true;
      updates.status = 'active';
      updates.suspensionReason = null;
      if (expiryDate !== undefined) {
        updates.expiryDate = expiryDate;
      }
      notificationTitle = 'Restaurant Activated';
      notificationMessage = 'Your restaurant operational access is now active.';
    } else if (action === 'suspend') {
      updates.status = 'suspended';
      updates.suspensionReason = reason || 'Suspended by platform administrator.';
      notificationTitle = 'Restaurant Suspended';
      notificationMessage = updates.suspensionReason;
    } else if (action === 'reactivate') {
      updates.approved = true;
      updates.status = 'active';
      updates.suspensionReason = null;
      if (expiryDate) {
        updates.expiryDate = expiryDate;
      } else if (
        restaurant.expiryDate &&
        new Date(restaurant.expiryDate).getTime() <= now.getTime()
      ) {
        updates.expiryDate = new Date(now.getTime() + 30 * 86_400_000).toISOString();
      }
      notificationTitle = 'Restaurant Reactivated';
      notificationMessage = 'Your restaurant has been reactivated by the platform administrator.';
    } else if (action === 'deactivate') {
      updates.status = 'deactivated';
      notificationTitle = 'Restaurant Deactivated';
      notificationMessage = reason || 'Your restaurant has been deactivated.';
    } else if (action === 'renew') {
      if (!expiryDate) {
        throw new ApiError(
          400,
          'EXPIRY_REQUIRED',
          'A new expiry date is required for renewal.'
        );
      }
      updates.expiryDate = expiryDate;
      if (restaurant.status === 'expired' || restaurant.status === 'approved') {
        updates.status = 'active';
      }
      notificationTitle = 'Subscription Renewed';
      notificationMessage = `Your restaurant expiry date has been updated to ${new Date(
        expiryDate
      ).toLocaleDateString()}.`;
    }

    await restRef.update(updates);

    const updatedSnap = await restRef.get();
    const updatedRestaurant = updatedSnap.data() as Restaurant;

    await Promise.all([
      writePlatformAuditLog({
        actorUid: ctx.uid,
        actorRole: ctx.user.role,
        actorName: ctx.user.name,
        action: `RESTAURANT_${action.toUpperCase()}`,
        entityType: 'restaurant',
        entityId: restaurantId,
        details: {
          previousStatus: restaurant.status,
          nextStatus: updatedRestaurant.status,
          reason: reason ?? null,
          expiryDate: updatedRestaurant.expiryDate,
        },
      }),
      writeRestaurantAuditLog(restaurantId, {
        actorUid: ctx.uid,
        actorRole: ctx.user.role,
        actorName: ctx.user.name,
        action: `RESTAURANT_${action.toUpperCase()}`,
        entityType: 'restaurant',
        entityId: restaurantId,
        details: {
          previousStatus: restaurant.status,
          nextStatus: updatedRestaurant.status,
          reason: reason ?? null,
          expiryDate: updatedRestaurant.expiryDate,
        },
      }),
      createNotification(restaurantId, {
        recipientUid: restaurant.ownerUid,
        recipientRole: 'restaurant_admin',
        type: `restaurant_${action}`,
        title: notificationTitle,
        message: notificationMessage,
      }),
    ]);

    return NextResponse.json({ restaurant: updatedRestaurant });
  } catch (error) {
    return handleApiError(error);
  }
}
