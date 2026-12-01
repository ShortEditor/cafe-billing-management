import type { Restaurant, RestaurantStatus } from '@/types';

export type RestaurantLifecycleAction =
  | 'approve'
  | 'reject'
  | 'activate'
  | 'suspend'
  | 'reactivate'
  | 'deactivate'
  | 'renew';

export function isRestaurantExpired(
  restaurant: Pick<Restaurant, 'expiryDate' | 'status'>,
  now: Date = new Date()
): boolean {
  if (restaurant.status === 'expired') return true;
  if (!restaurant.expiryDate) return false;
  const expiryMs = new Date(restaurant.expiryDate).getTime();
  if (Number.isNaN(expiryMs)) return false;
  return expiryMs <= now.getTime();
}

export function validateRestaurantOperationalAccess(
  restaurant: Pick<Restaurant, 'status' | 'approved' | 'expiryDate' | 'rejectionReason' | 'suspensionReason'>,
  now: Date = new Date()
): {
  allowed: boolean;
  code?:
    | 'RESTAURANT_PENDING'
    | 'RESTAURANT_REJECTED'
    | 'RESTAURANT_SUSPENDED'
    | 'RESTAURANT_DEACTIVATED'
    | 'RESTAURANT_EXPIRED'
    | 'RESTAURANT_NOT_ACTIVE';
  reason?: string;
} {
  if (restaurant.status === 'pending' || !restaurant.approved) {
    if (restaurant.status === 'rejected') {
      return {
        allowed: false,
        code: 'RESTAURANT_REJECTED',
        reason: restaurant.rejectionReason || 'Restaurant registration was rejected.',
      };
    }
    return {
      allowed: false,
      code: 'RESTAURANT_PENDING',
      reason: 'Restaurant is awaiting Super Admin approval.',
    };
  }

  if (restaurant.status === 'suspended') {
    return {
      allowed: false,
      code: 'RESTAURANT_SUSPENDED',
      reason: restaurant.suspensionReason || 'Restaurant is currently suspended.',
    };
  }

  if (restaurant.status === 'deactivated') {
    return {
      allowed: false,
      code: 'RESTAURANT_DEACTIVATED',
      reason: 'Restaurant has been deactivated.',
    };
  }

  if (isRestaurantExpired(restaurant, now)) {
    return {
      allowed: false,
      code: 'RESTAURANT_EXPIRED',
      reason: 'Restaurant subscription has expired. Contact Super Admin to renew.',
    };
  }

  if (restaurant.status !== 'active') {
    return {
      allowed: false,
      code: 'RESTAURANT_NOT_ACTIVE',
      reason: `Restaurant status is "${restaurant.status}" and cannot perform operational actions.`,
    };
  }

  return { allowed: true };
}

const VALID_LIFECYCLE_SOURCES: Record<RestaurantLifecycleAction, RestaurantStatus[]> = {
  approve: ['pending', 'rejected'],
  reject: ['pending'],
  activate: ['approved', 'suspended', 'expired', 'deactivated'],
  suspend: ['active', 'approved'],
  reactivate: ['suspended', 'expired', 'deactivated', 'approved'],
  deactivate: ['active', 'approved', 'suspended', 'expired'],
  renew: ['active', 'expired', 'suspended', 'approved'],
};

export function canPerformLifecycleAction(
  currentStatus: RestaurantStatus,
  action: RestaurantLifecycleAction
): boolean {
  return VALID_LIFECYCLE_SOURCES[action]?.includes(currentStatus) ?? false;
}
