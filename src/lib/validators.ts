import { z } from 'zod';

export const registerCustomerSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().max(20).optional().default(''),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128).optional(),
});

export const registerRestaurantSchema = z.object({
  restaurantName: z.string().trim().min(2, 'Restaurant name is required').max(120),
  ownerName: z.string().trim().min(2, 'Owner name is required').max(100),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().min(7, 'Valid phone number is required').max(20),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128).optional(),
  address: z.string().trim().min(5, 'Restaurant address is required').max(300),
  logoUrl: z.string().url().nullable().optional(),
});

export const lifecycleActionSchema = z.object({
  action: z.enum(['approve', 'reject', 'activate', 'suspend', 'reactivate', 'deactivate', 'renew']),
  reason: z.string().trim().max(500).optional(),
  expiryDate: z.string().datetime({ offset: true }).or(z.string().min(4)).nullable().optional(),
  activateImmediately: z.boolean().optional(),
});

export const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(20),
  password: z.string().min(6).max(128),
  role: z.enum(['restaurant_admin', 'cashier', 'kitchen_manager', 'captain']),
});

export const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  role: z.enum(['restaurant_admin', 'cashier', 'kitchen_manager', 'captain']).optional(),
  active: z.boolean().optional(),
});

export const menuCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).default(''),
  displayOrder: z.number().int().min(0).max(9999).default(0),
  active: z.boolean().default(true),
});

export const menuVariantSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  price: z.number().min(0).max(1000000),
});

export const menuModifierSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  price: z.number().min(0).max(1000000),
});

export const menuItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).default(''),
  categoryId: z.string().min(1),
  imageUrl: z.string().url().nullable().optional(),
  price: z.number().min(0).max(1000000),
  taxRate: z.number().min(0).max(100).default(5),
  available: z.boolean().default(true),
  preparationTime: z.number().int().min(1).max(240).default(15),
  variants: z.array(menuVariantSchema).default([]),
  modifiers: z.array(menuModifierSchema).default([]),
});

export const tableSchema = z.object({
  tableName: z.string().trim().min(1).max(50),
  tableNumber: z.number().int().min(1).max(9999),
  capacity: z.number().int().min(1).max(50),
  status: z.enum(['available', 'occupied', 'reserved', 'disabled']).default('available'),
  active: z.boolean().default(true),
});

export const orderItemInputSchema = z.object({
  lineId: z.string().min(1).optional(),
  itemId: z.string().min(1),
  variantId: z.string().nullable().optional(),
  modifierIds: z.array(z.string()).default([]),
  quantity: z.number().int().min(1).max(999),
  notes: z.string().trim().max(250).optional(),
});

export const createOrderSchema = z.object({
  orderType: z.enum(['dine_in', 'takeaway']),
  tableId: z.string().nullable().optional(),
  items: z.array(orderItemInputSchema).min(1, 'At least one item is required'),
  discount: z.number().min(0).max(1000000).default(0),
  notes: z.string().trim().max(500).optional(),
  isDraft: z.boolean().default(false),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const modifyOrderSchema = z.object({
  items: z.array(orderItemInputSchema).min(1, 'Order must retain at least one item'),
  discount: z.number().min(0).max(1000000).optional(),
  notes: z.string().trim().max(500).optional(),
  submitDraft: z.boolean().optional(),
});

export const kotStatusUpdateSchema = z.object({
  status: z.enum(['accepted', 'preparing', 'ready', 'rejected']).optional(),
  toggleItemLineId: z.string().optional(),
  itemReady: z.boolean().optional(),
  rejectItemLineId: z.string().optional(),
  rejectionNote: z.string().trim().max(300).optional(),
});

export const captainActionSchema = z.object({
  action: z.enum(['assign', 'deliver']),
  captainUid: z.string().optional(),
});

export const recordPaymentSchema = z.object({
  billId: z.string().min(1),
  amount: z.number().positive('Amount must be greater than zero'),
  method: z.enum(['cash', 'upi', 'card', 'other']),
  transactionReference: z.string().trim().max(120).default(''),
  notes: z.string().trim().max(300).optional(),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const restaurantSettingsSchema = z.object({
  restaurantName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  address: z.string().trim().min(5).max(300).optional(),
  logoUrl: z.string().url().nullable().optional(),
  settings: z
    .object({
      currency: z.string().trim().min(3).max(5),
      defaultTaxRate: z.number().min(0).max(100),
      serviceChargeRate: z.number().min(0).max(100),
      receiptHeader: z.string().trim().max(300),
      receiptFooter: z.string().trim().max(300),
      allowOrderModification: z.boolean(),
      autoAssignCaptain: z.boolean(),
    })
    .optional(),
});

export const platformSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(80),
  defaultTrialDays: z.number().int().min(1).max(3650),
  autoApproveRestaurants: z.boolean(),
  supportEmail: z.string().trim().email(),
  maintenanceMode: z.boolean(),
});
