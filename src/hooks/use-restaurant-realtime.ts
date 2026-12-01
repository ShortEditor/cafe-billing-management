'use client';

import { useEffect, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  type QueryConstraint,
} from 'firebase/firestore';
import { getFirebaseDb, isFirebaseConfigured } from '@/lib/firebase/client';

export function useRestaurantCollection<T>(
  restaurantId: string | null | undefined,
  subcollection: string,
  constraints: QueryConstraint[] = []
): { data: T[]; loading: boolean; error: string | null } {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId || !isFirebaseConfigured()) {
      setData([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const db = getFirebaseDb();
    const ref = collection(db, 'restaurants', restaurantId, subcollection);
    const q = constraints.length > 0 ? query(ref, ...constraints) : ref;

    const unsub = onSnapshot(
      q,
      (snap) => {
        setData(snap.docs.map((doc) => doc.data() as T));
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurantId, subcollection]);

  return { data, loading, error };
}

export function useRealtimeMenu(restaurantId: string | null | undefined) {
  const categories = useRestaurantCollection<import('@/types').MenuCategory>(
    restaurantId,
    'menuCategories',
    [orderBy('displayOrder', 'asc')]
  );
  const items = useRestaurantCollection<import('@/types').MenuItem>(
    restaurantId,
    'menuItems',
    [orderBy('name', 'asc')]
  );
  return { categories, items };
}

export function useRealtimeTables(restaurantId: string | null | undefined) {
  return useRestaurantCollection<import('@/types').RestaurantTable>(
    restaurantId,
    'tables',
    [orderBy('tableNumber', 'asc')]
  );
}

export function useRealtimeOrders(restaurantId: string | null | undefined) {
  return useRestaurantCollection<import('@/types').Order>(
    restaurantId,
    'orders',
    [orderBy('createdAt', 'desc'), limit(150)]
  );
}

export function useRealtimeKots(restaurantId: string | null | undefined) {
  return useRestaurantCollection<import('@/types').KOT>(
    restaurantId,
    'kots',
    [orderBy('createdAt', 'desc'), limit(150)]
  );
}

export function useRealtimeBills(restaurantId: string | null | undefined) {
  return useRestaurantCollection<import('@/types').Bill>(
    restaurantId,
    'bills',
    [orderBy('createdAt', 'desc'), limit(150)]
  );
}

export function useRealtimePayments(restaurantId: string | null | undefined) {
  return useRestaurantCollection<import('@/types').Payment>(
    restaurantId,
    'payments',
    [orderBy('createdAt', 'desc'), limit(150)]
  );
}

export function useRealtimeNotifications(restaurantId: string | null | undefined) {
  return useRestaurantCollection<import('@/types').AppNotification>(
    restaurantId,
    'notifications',
    [orderBy('createdAt', 'desc'), limit(30)]
  );
}
