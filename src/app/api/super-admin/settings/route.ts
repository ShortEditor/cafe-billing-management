import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError, handleApiError, requireAuthContext } from '@/lib/server/auth';
import { writePlatformAuditLog } from '@/lib/server/audit';
import { platformSettingsSchema } from '@/lib/validators';
import type { PlatformSettings } from '@/types';

const DEFAULT_SETTINGS: PlatformSettings = {
  id: 'default',
  platformName: 'CafeFlow',
  defaultTrialDays: 30,
  autoApproveRestaurants: false,
  supportEmail: 'support@cafeflow.app',
  maintenanceMode: false,
  updatedAt: new Date().toISOString(),
};

export async function GET(request: NextRequest) {
  try {
    await requireAuthContext(request, {
      allowedRoles: ['super_admin'],
      requireOperationalRestaurant: false,
    });

    const db = getAdminDb();
    const snap = await db.collection('platformSettings').doc('default').get();
    const settings = snap.exists
      ? (snap.data() as PlatformSettings)
      : DEFAULT_SETTINGS;

    return NextResponse.json({ settings });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin'],
      requireOperationalRestaurant: false,
    });

    const body = await request.json();
    const parsed = platformSettingsSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.errors[0]?.message || 'Invalid platform settings.'
      );
    }

    const db = getAdminDb();
    const settings: PlatformSettings = {
      id: 'default',
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };

    await db.collection('platformSettings').doc('default').set(settings, { merge: true });

    await writePlatformAuditLog({
      actorUid: ctx.uid,
      actorRole: ctx.user.role,
      actorName: ctx.user.name,
      action: 'PLATFORM_SETTINGS_UPDATED',
      entityType: 'platformSettings',
      entityId: 'default',
      details: parsed.data,
    });

    return NextResponse.json({ settings });
  } catch (error) {
    return handleApiError(error);
  }
}
