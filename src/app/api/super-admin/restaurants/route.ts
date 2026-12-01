import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { handleApiError, requireAuthContext } from '@/lib/server/auth';
import { isRestaurantExpired } from '@/lib/domain/lifecycle';
import type { Restaurant } from '@/types';

export async function GET(request: NextRequest) {
  try {
    await requireAuthContext(request, {
      allowedRoles: ['super_admin'],
      requireOperationalRestaurant: false,
    });

    const db = getAdminDb();
    const snap = await db
      .collection('restaurants')
      .orderBy('createdAt', 'desc')
      .get();

    const now = new Date();
    const restaurants: Restaurant[] = snap.docs.map((doc) => {
      const data = doc.data() as Restaurant;
      if (data.status === 'active' && isRestaurantExpired(data, now)) {
        return { ...data, status: 'expired' };
      }
      return data;
    });

    const stats = {
      total: restaurants.length,
      active: restaurants.filter((r) => r.status === 'active').length,
      pending: restaurants.filter((r) => r.status === 'pending').length,
      approved: restaurants.filter((r) => r.status === 'approved').length,
      suspended: restaurants.filter((r) => r.status === 'suspended').length,
      expired: restaurants.filter((r) => r.status === 'expired').length,
      rejected: restaurants.filter((r) => r.status === 'rejected').length,
      deactivated: restaurants.filter((r) => r.status === 'deactivated').length,
    };

    return NextResponse.json({ restaurants, stats });
  } catch (error) {
    return handleApiError(error);
  }
}
