import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { handleApiError, requireAuthContext } from '@/lib/server/auth';
import type { AuditLog } from '@/types';

export async function GET(request: NextRequest) {
  try {
    await requireAuthContext(request, {
      allowedRoles: ['super_admin'],
      requireOperationalRestaurant: false,
    });

    const db = getAdminDb();
    const snap = await db
      .collection('platformAuditLogs')
      .orderBy('timestamp', 'desc')
      .limit(200)
      .get();

    const logs = snap.docs.map((d) => d.data() as AuditLog);
    return NextResponse.json({ logs });
  } catch (error) {
    return handleApiError(error);
  }
}
