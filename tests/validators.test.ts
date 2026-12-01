import { describe, expect, it } from 'vitest';
import {
  createOrderSchema,
  createStaffSchema,
  recordPaymentSchema,
  registerRestaurantSchema,
} from '@/lib/validators';

describe('Zod request validators', () => {
  it('validates restaurant registration payload', () => {
    const valid = registerRestaurantSchema.safeParse({
      restaurantName: 'Brew Haven',
      ownerName: 'Priya',
      email: 'priya@brewhaven.com',
      phone: '+91 9876543210',
      password: 'password123',
      address: '12 Church Street, Bengaluru',
    });
    expect(valid.success).toBe(true);

    const invalid = registerRestaurantSchema.safeParse({
      restaurantName: 'A',
      ownerName: 'P',
      email: 'not-an-email',
      phone: '123',
      address: 'No',
    });
    expect(invalid.success).toBe(false);
  });

  it('validates order creation requires at least one item and positive quantities', () => {
    expect(
      createOrderSchema.safeParse({
        orderType: 'takeaway',
        items: [],
      }).success
    ).toBe(false);

    expect(
      createOrderSchema.safeParse({
        orderType: 'dine_in',
        tableId: 't1',
        items: [{ itemId: 'i1', quantity: 2, modifierIds: [] }],
        isDraft: false,
      }).success
    ).toBe(true);
  });

  it('rejects non-positive payments or invalid roles', () => {
    expect(
      recordPaymentSchema.safeParse({
        billId: 'b1',
        amount: 0,
        method: 'upi',
      }).success
    ).toBe(false);

    expect(
      createStaffSchema.safeParse({
        name: 'Rogue',
        email: 'rogue@cafe.com',
        phone: '9999999999',
        password: 'password123',
        role: 'super_admin',
      }).success
    ).toBe(false);
  });
});
