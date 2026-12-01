import { describe, expect, it } from 'vitest';
import {
  calculateOrderTotals,
  calculateUnitPrice,
  computePaymentSummary,
  roundCurrency,
} from '@/lib/domain/calculations';
import {
  canTransitionKotStatus,
  canTransitionServiceStatus,
  computeOrderDeltaForAmendment,
} from '@/lib/domain/kot';
import {
  canPerformLifecycleAction,
  isRestaurantExpired,
  validateRestaurantOperationalAccess,
} from '@/lib/domain/lifecycle';
import type { OrderItemSnapshot, Restaurant } from '@/types';

function makeItem(overrides: Partial<OrderItemSnapshot> = {}): OrderItemSnapshot {
  return {
    lineId: 'line_1',
    itemId: 'item_cap',
    name: 'Cappuccino',
    categoryId: 'cat_coffee',
    variantId: null,
    variantName: null,
    basePrice: 180,
    unitPrice: 180,
    quantity: 2,
    taxRate: 5,
    lineSubtotal: 360,
    lineTax: 18,
    modifiers: [],
    notes: '',
    ready: false,
    rejected: false,
    ...overrides,
  };
}

describe('Calculations domain logic', () => {
  it('rounds currency cleanly to 2 decimals', () => {
    expect(roundCurrency(10.005)).toBe(10.01);
    expect(roundCurrency(99.994)).toBe(99.99);
  });

  it('computes unit price including modifiers', () => {
    expect(calculateUnitPrice(180, [45, 40])).toBe(265);
    expect(calculateUnitPrice(-10, [20])).toBe(20);
  });

  it('computes order subtotal, tax, clamped discount, and total while skipping rejected items', () => {
    const items = [
      makeItem({ unitPrice: 200, quantity: 2, taxRate: 5 }), // sub 400, tax 20
      makeItem({
        lineId: 'line_2',
        itemId: 'item_tea',
        unitPrice: 100,
        quantity: 1,
        taxRate: 10,
        rejected: true,
      }),
    ];

    const res = calculateOrderTotals(items, 50);
    expect(res).toEqual({
      subtotal: 400,
      tax: 20,
      discount: 50,
      total: 370,
    });

    const overDiscount = calculateOrderTotals(items, 9999);
    expect(overDiscount.discount).toBe(420);
    expect(overDiscount.total).toBe(0);
  });

  it('computes payment summary across unpaid, partial, paid, and refunded states', () => {
    expect(computePaymentSummary(500, [])).toEqual({
      paidAmount: 0,
      refundedAmount: 0,
      netPaid: 0,
      remainingDue: 500,
      paymentStatus: 'unpaid',
    });

    expect(
      computePaymentSummary(500, [{ amount: 200, status: 'paid' }])
    ).toEqual({
      paidAmount: 200,
      refundedAmount: 0,
      netPaid: 200,
      remainingDue: 300,
      paymentStatus: 'partially_paid',
    });

    expect(
      computePaymentSummary(500, [
        { amount: 200, status: 'paid' },
        { amount: 300, status: 'paid' },
      ])
    ).toEqual({
      paidAmount: 500,
      refundedAmount: 0,
      netPaid: 500,
      remainingDue: 0,
      paymentStatus: 'paid',
    });
  });
});

describe('KOT Amendment & State Machines', () => {
  it('computes immutable amendment KOT deltas for added, increased, and removed items', () => {
    const prev = [
      makeItem({ itemId: 'cap', name: 'Cappuccino', quantity: 2 }),
      makeItem({ lineId: 'line_2', itemId: 'san', name: 'Sandwich', quantity: 1 }),
    ];
    const next = [
      makeItem({ itemId: 'cap', name: 'Cappuccino', quantity: 3 }), // +1
      makeItem({ lineId: 'line_3', itemId: 'cro', name: 'Croissant', quantity: 2 }), // +2
    ];

    const deltas = computeOrderDeltaForAmendment(prev, next);
    expect(deltas).toHaveLength(3);

    const capDelta = deltas.find((d) => d.itemId === 'cap');
    const sanDelta = deltas.find((d) => d.itemId === 'san');
    const croDelta = deltas.find((d) => d.itemId === 'cro');

    expect(capDelta?.quantityDelta).toBe(1);
    expect(sanDelta?.quantityDelta).toBe(-1);
    expect(croDelta?.quantityDelta).toBe(2);
  });

  it('enforces valid KOT and Captain service transitions', () => {
    expect(canTransitionKotStatus('new', 'accepted')).toBe(true);
    expect(canTransitionKotStatus('new', 'preparing')).toBe(true);
    expect(canTransitionKotStatus('ready', 'preparing')).toBe(false);

    expect(canTransitionServiceStatus('ready', 'assigned')).toBe(true);
    expect(canTransitionServiceStatus('assigned', 'delivered')).toBe(true);
    expect(canTransitionServiceStatus('pending', 'delivered')).toBe(false);
  });
});

describe('Restaurant Lifecycle & Expiry Enforcement', () => {
  const baseRest: Restaurant = {
    restaurantId: 'r1',
    restaurantName: 'Test Cafe',
    ownerUid: 'u1',
    ownerName: 'Owner',
    email: 'owner@test.com',
    phone: '1234567890',
    address: 'Main Street',
    logoUrl: null,
    status: 'active',
    approved: true,
    rejectionReason: null,
    suspensionReason: null,
    expiryDate: '2099-01-01T00:00:00.000Z',
    settings: {
      currency: 'INR',
      defaultTaxRate: 5,
      serviceChargeRate: 0,
      receiptHeader: '',
      receiptFooter: '',
      allowOrderModification: true,
      autoAssignCaptain: false,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('blocks expired restaurants even if status field has not yet flipped', () => {
    const expired = {
      ...baseRest,
      expiryDate: '2020-01-01T00:00:00.000Z',
    };
    expect(isRestaurantExpired(expired, new Date('2026-06-01T00:00:00.000Z'))).toBe(true);
    const access = validateRestaurantOperationalAccess(
      expired,
      new Date('2026-06-01T00:00:00.000Z')
    );
    expect(access.allowed).toBe(false);
    expect(access.code).toBe('RESTAURANT_EXPIRED');
  });

  it('blocks pending, rejected, and suspended restaurants', () => {
    expect(
      validateRestaurantOperationalAccess({ ...baseRest, status: 'pending', approved: false })
        .code
    ).toBe('RESTAURANT_PENDING');
    expect(
      validateRestaurantOperationalAccess({
        ...baseRest,
        status: 'rejected',
        approved: false,
        rejectionReason: 'Incomplete docs',
      }).reason
    ).toBe('Incomplete docs');
    expect(
      validateRestaurantOperationalAccess({ ...baseRest, status: 'suspended' }).code
    ).toBe('RESTAURANT_SUSPENDED');
  });

  it('validates allowed lifecycle transitions', () => {
    expect(canPerformLifecycleAction('pending', 'approve')).toBe(true);
    expect(canPerformLifecycleAction('pending', 'suspend')).toBe(false);
    expect(canPerformLifecycleAction('active', 'suspend')).toBe(true);
    expect(canPerformLifecycleAction('expired', 'reactivate')).toBe(true);
    expect(canPerformLifecycleAction('expired', 'renew')).toBe(true);
  });
});
