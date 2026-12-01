import { getAdminDb } from '@/lib/firebase/admin';
import { ApiError } from '@/lib/server/auth';
import { calculateUnitPrice, roundCurrency } from '@/lib/domain/calculations';
import type {
  MenuItem,
  OrderItemModifierSnapshot,
  OrderItemSnapshot,
} from '@/types';

export interface OrderItemInput {
  lineId?: string;
  itemId: string;
  variantId?: string | null;
  modifierIds: string[];
  quantity: number;
  notes?: string;
}

/**
 * Resolves client item IDs, variants, and modifiers against authoritative Firestore menuItems
 * so clients can never tamper with prices, names, or tax rates.
 */
export async function resolveOrderItemsFromMenu(
  restaurantId: string,
  inputs: OrderItemInput[],
  requireAvailable = true
): Promise<OrderItemSnapshot[]> {
  const db = getAdminDb();
  const uniqueIds = [...new Set(inputs.map((i) => i.itemId))];
  const itemMap = new Map<string, MenuItem>();

  await Promise.all(
    uniqueIds.map(async (itemId) => {
      const snap = await db
        .collection('restaurants')
        .doc(restaurantId)
        .collection('menuItems')
        .doc(itemId)
        .get();
      if (snap.exists) {
        itemMap.set(itemId, snap.data() as MenuItem);
      }
    })
  );

  const snapshots: OrderItemSnapshot[] = [];

  for (let idx = 0; idx < inputs.length; idx += 1) {
    const input = inputs[idx]!;
    const menuItem = itemMap.get(input.itemId);
    if (!menuItem) {
      throw new ApiError(
        400,
        'MENU_ITEM_NOT_FOUND',
        `Menu item "${input.itemId}" no longer exists.`
      );
    }

    if (requireAvailable && !menuItem.available) {
      throw new ApiError(
        400,
        'MENU_ITEM_UNAVAILABLE',
        `"${menuItem.name}" is currently marked unavailable.`
      );
    }

    let basePrice = menuItem.price;
    let variantId: string | null = null;
    let variantName: string | null = null;

    if (input.variantId) {
      const variant = menuItem.variants?.find((v) => v.id === input.variantId);
      if (!variant) {
        throw new ApiError(
          400,
          'INVALID_VARIANT',
          `Selected variant for "${menuItem.name}" is invalid.`
        );
      }
      basePrice = variant.price;
      variantId = variant.id;
      variantName = variant.name;
    }

    const modifiers: OrderItemModifierSnapshot[] = [];
    for (const modId of input.modifierIds ?? []) {
      const mod = menuItem.modifiers?.find((m) => m.id === modId);
      if (!mod) {
        throw new ApiError(
          400,
          'INVALID_MODIFIER',
          `Selected modifier for "${menuItem.name}" is invalid.`
        );
      }
      modifiers.push({ id: mod.id, name: mod.name, price: mod.price });
    }

    const unitPrice = calculateUnitPrice(
      basePrice,
      modifiers.map((m) => m.price)
    );
    const lineSubtotal = roundCurrency(unitPrice * input.quantity);
    const lineTax = roundCurrency((lineSubtotal * menuItem.taxRate) / 100);

    snapshots.push({
      lineId:
        input.lineId ||
        `line_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      itemId: menuItem.itemId,
      name: menuItem.name,
      categoryId: menuItem.categoryId,
      variantId,
      variantName,
      basePrice,
      unitPrice,
      quantity: input.quantity,
      taxRate: menuItem.taxRate,
      lineSubtotal,
      lineTax,
      modifiers,
      notes: input.notes?.trim() || '',
      ready: false,
      rejected: false,
    });
  }

  return snapshots;
}

export function generateSequenceCode(prefix: string): string {
  const now = new Date();
  const datePart = `${now.getFullYear().toString().slice(-2)}${String(
    now.getMonth() + 1
  ).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${datePart}-${rand}`;
}
