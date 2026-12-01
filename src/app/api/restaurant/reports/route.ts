import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { handleApiError, requireAuthContext } from '@/lib/server/auth';
import { roundCurrency } from '@/lib/domain/calculations';
import type { MenuCategory, Order, Payment, StaffMember } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request, {
      allowedRoles: ['super_admin', 'restaurant_admin'],
      requireOperationalRestaurant: false,
    });
    const restaurantId = ctx.user.restaurantId!;
    const range = request.nextUrl.searchParams.get('range') || 'daily';
    const startParam = request.nextUrl.searchParams.get('start');
    const endParam = request.nextUrl.searchParams.get('end');

    const now = new Date();
    let startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let endDate = new Date(now.getTime() + 86_400_000);

    if (range === 'weekly') {
      startDate = new Date(now.getTime() - 7 * 86_400_000);
    } else if (range === 'monthly') {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (range === 'custom' && startParam && endParam) {
      startDate = new Date(startParam);
      endDate = new Date(new Date(endParam).getTime() + 86_400_000);
    }

    const startIso = startDate.toISOString();
    const endIso = endDate.toISOString();

    const db = getAdminDb();
    const restRef = db.collection('restaurants').doc(restaurantId);

    const [ordersSnap, paymentsSnap, categoriesSnap, staffSnap] = await Promise.all([
      restRef
        .collection('orders')
        .where('createdAt', '>=', startIso)
        .where('createdAt', '<=', endIso)
        .get(),
      restRef
        .collection('payments')
        .where('createdAt', '>=', startIso)
        .where('createdAt', '<=', endIso)
        .get(),
      restRef.collection('menuCategories').get(),
      restRef.collection('staff').get(),
    ]);

    const orders = ordersSnap.docs.map((d) => d.data() as Order);
    const payments = paymentsSnap.docs.map((d) => d.data() as Payment);
    const categories = new Map(
      categoriesSnap.docs.map((d) => {
        const c = d.data() as MenuCategory;
        return [c.categoryId, c.name];
      })
    );
    const staffMap = new Map(
      staffSnap.docs.map((d) => {
        const s = d.data() as StaffMember;
        return [s.uid, s];
      })
    );

    const validOrders = orders.filter(
      (o) => o.orderStatus !== 'draft' && o.orderStatus !== 'cancelled'
    );
    const cancelledOrders = orders.filter((o) => o.orderStatus === 'cancelled');

    const totalSales = roundCurrency(
      validOrders.reduce((acc, o) => acc + o.total, 0)
    );
    const totalTax = roundCurrency(validOrders.reduce((acc, o) => acc + o.tax, 0));
    const totalDiscounts = roundCurrency(
      validOrders.reduce((acc, o) => acc + o.discount, 0)
    );
    const avgOrderValue =
      validOrders.length > 0 ? roundCurrency(totalSales / validOrders.length) : 0;

    // Best selling items & category performance
    const itemStats = new Map<
      string,
      { itemId: string; name: string; quantity: number; revenue: number }
    >();
    const categoryStats = new Map<
      string,
      { categoryId: string; name: string; quantity: number; revenue: number }
    >();
    const staffStats = new Map<
      string,
      { uid: string; name: string; role: string; ordersCount: number; sales: number }
    >();

    for (const order of validOrders) {
      const staffMember = staffMap.get(order.createdBy);
      const sEntry = staffStats.get(order.createdBy) ?? {
        uid: order.createdBy,
        name: order.createdByName || staffMember?.name || 'Staff',
        role: staffMember?.role || 'cashier',
        ordersCount: 0,
        sales: 0,
      };
      sEntry.ordersCount += 1;
      sEntry.sales = roundCurrency(sEntry.sales + order.total);
      staffStats.set(order.createdBy, sEntry);

      for (const item of order.items) {
        if (item.rejected) continue;
        const iEntry = itemStats.get(item.itemId) ?? {
          itemId: item.itemId,
          name: item.name,
          quantity: 0,
          revenue: 0,
        };
        iEntry.quantity += item.quantity;
        iEntry.revenue = roundCurrency(iEntry.revenue + item.lineSubtotal);
        itemStats.set(item.itemId, iEntry);

        const cName = categories.get(item.categoryId) || 'Uncategorized';
        const cEntry = categoryStats.get(item.categoryId) ?? {
          categoryId: item.categoryId,
          name: cName,
          quantity: 0,
          revenue: 0,
        };
        cEntry.quantity += item.quantity;
        cEntry.revenue = roundCurrency(cEntry.revenue + item.lineSubtotal);
        categoryStats.set(item.categoryId, cEntry);
      }
    }

    // Payment method breakdown
    const paymentBreakdown: Record<string, { method: string; count: number; amount: number }> = {};
    for (const p of payments) {
      if (p.status !== 'paid') continue;
      const entry = paymentBreakdown[p.method] ?? {
        method: p.method,
        count: 0,
        amount: 0,
      };
      entry.count += 1;
      entry.amount = roundCurrency(entry.amount + p.amount);
      paymentBreakdown[p.method] = entry;
    }

    // Daily sales series
    const dailyMap = new Map<string, { date: string; sales: number; orders: number }>();
    for (const order of validOrders) {
      const dayKey = order.createdAt.slice(0, 10);
      const entry = dailyMap.get(dayKey) ?? { date: dayKey, sales: 0, orders: 0 };
      entry.sales = roundCurrency(entry.sales + order.total);
      entry.orders += 1;
      dailyMap.set(dayKey, entry);
    }

    return NextResponse.json({
      range,
      startIso,
      endIso,
      summary: {
        totalSales,
        totalOrders: validOrders.length,
        cancelledOrders: cancelledOrders.length,
        avgOrderValue,
        totalTax,
        totalDiscounts,
      },
      bestSellingItems: [...itemStats.values()]
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 10),
      categoryPerformance: [...categoryStats.values()].sort(
        (a, b) => b.revenue - a.revenue
      ),
      paymentBreakdown: Object.values(paymentBreakdown),
      staffActivity: [...staffStats.values()].sort((a, b) => b.sales - a.sales),
      dailySeries: [...dailyMap.values()].sort((a, b) =>
        a.date.localeCompare(b.date)
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
