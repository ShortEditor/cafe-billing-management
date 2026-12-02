export type UserRole =
  | 'super_admin'
  | 'restaurant_admin'
  | 'cashier'
  | 'kitchen_manager'
  | 'captain'
  | 'customer';

export const STAFF_ROLES: UserRole[] = [
  'restaurant_admin',
  'cashier',
  'kitchen_manager',
  'captain',
];

export type RestaurantStatus =
  | 'pending'
  | 'approved'
  | 'active'
  | 'suspended'
  | 'expired'
  | 'rejected'
  | 'deactivated';

export type TableStatus = 'available' | 'occupied' | 'reserved' | 'disabled';

export type OrderType = 'dine_in' | 'takeaway';

export type OrderStatus =
  | 'draft'
  | 'placed'
  | 'preparing'
  | 'ready'
  | 'delivered'
  | 'completed'
  | 'cancelled';

export type KitchenStatus =
  | 'none'
  | 'new'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'rejected';

export type ServiceStatus = 'pending' | 'ready' | 'assigned' | 'delivered';

export type OrderPaymentStatus =
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'refunded'
  | 'voided';

export type KotType = 'initial' | 'amendment' | 'cancellation';

export type KotStatus = 'new' | 'accepted' | 'preparing' | 'ready' | 'rejected';

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'other';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'voided';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  restaurantId: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantSettings {
  currency: string;
  defaultTaxRate: number;
  serviceChargeRate: number;
  receiptHeader: string;
  receiptFooter: string;
  allowOrderModification: boolean;
  autoAssignCaptain: boolean;
}

export interface Restaurant {
  restaurantId: string;
  restaurantName: string;
  ownerUid: string;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  logoUrl: string | null;
  status: RestaurantStatus;
  approved: boolean;
  rejectionReason: string | null;
  suspensionReason: string | null;
  expiryDate: string | null;
  settings: RestaurantSettings;
  createdAt: string;
  updatedAt: string;
}

export interface StaffMember {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: Exclude<UserRole, 'super_admin'>;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MenuCategory {
  categoryId: string;
  name: string;
  description: string;
  displayOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MenuVariant {
  id: string;
  name: string;
  price: number;
}

export interface MenuModifier {
  id: string;
  name: string;
  price: number;
}

export interface MenuItem {
  itemId: string;
  name: string;
  description: string;
  categoryId: string;
  imageUrl: string | null;
  price: number;
  taxRate: number;
  available: boolean;
  preparationTime: number;
  variants: MenuVariant[];
  modifiers: MenuModifier[];
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantTable {
  tableId: string;
  tableName: string;
  tableNumber: number;
  capacity: number;
  status: TableStatus;
  active: boolean;
  currentOrderId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemModifierSnapshot {
  id: string;
  name: string;
  price: number;
}

export interface OrderItemSnapshot {
  lineId: string;
  itemId: string;
  name: string;
  categoryId: string;
  variantId?: string | null;
  variantName?: string | null;
  basePrice: number;
  unitPrice: number;
  quantity: number;
  taxRate: number;
  lineSubtotal: number;
  lineTax: number;
  modifiers: OrderItemModifierSnapshot[];
  notes?: string;
  ready?: boolean;
  rejected?: boolean;
}

export interface Order {
  orderId: string;
  orderNumber: string;
  tableId: string | null;
  tableName: string | null;
  tableNumber: number | null;
  orderType: OrderType;
  createdBy: string;
  createdByName: string;
  assignedCaptain: string | null;
  assignedCaptainName: string | null;
  items: OrderItemSnapshot[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  orderStatus: OrderStatus;
  kitchenStatus: KitchenStatus;
  serviceStatus: ServiceStatus;
  paymentStatus: OrderPaymentStatus;
  billId: string | null;
  notes?: string;
  cancellationReason?: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface KotItem {
  lineId: string;
  itemId: string;
  name: string;
  variantName?: string | null;
  quantityDelta: number;
  quantity: number;
  modifiers: OrderItemModifierSnapshot[];
  notes?: string;
  ready: boolean;
  rejected?: boolean;
}

export interface KOT {
  kotId: string;
  orderId: string;
  orderNumber: string;
  tableId: string | null;
  tableName: string | null;
  tableNumber: number | null;
  orderType: OrderType;
  kotNumber: string;
  type: KotType;
  items: KotItem[];
  status: KotStatus;
  priority: 'normal' | 'high';
  notes?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  createdByName: string;
}

export interface Bill {
  billId: string;
  orderId: string;
  orderNumber: string;
  billNumber: string;
  customerUid?: string | null;
  tableNumber: number | null;
  tableName: string | null;
  orderType: OrderType;
  restaurantSnapshot: {
    restaurantName: string;
    address: string;
    phone: string;
    logoUrl: string | null;
    receiptHeader: string;
    receiptFooter: string;
    currency: string;
  };
  items: OrderItemSnapshot[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paidAmount: number;
  paymentStatus: OrderPaymentStatus;
  createdAt: string;
  createdBy: string;
  createdByName: string;
}

export interface Payment {
  paymentId: string;
  orderId: string;
  orderNumber: string;
  billId: string;
  billNumber: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  transactionReference: string;
  notes?: string;
  createdAt: string;
  createdBy: string;
  createdByName: string;
}

export interface AppNotification {
  notificationId: string;
  recipientUid: string;
  recipientRole?: UserRole | 'all';
  type: string;
  title: string;
  message: string;
  relatedOrderId: string | null;
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  logId: string;
  actorUid: string;
  actorRole: UserRole | 'system' | 'public';
  actorName?: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  timestamp: string;
}

export interface PlatformSettings {
  id: string;
  platformName: string;
  defaultTrialDays: number;
  autoApproveRestaurants: boolean;
  supportEmail: string;
  maintenanceMode: boolean;
  updatedAt: string;
}
