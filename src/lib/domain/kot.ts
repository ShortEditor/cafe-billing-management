import type { KotItem, KotStatus, OrderItemSnapshot, ServiceStatus } from '@/types';

function itemSignature(item: OrderItemSnapshot): string {
  const mods = [...item.modifiers]
    .map((m) => m.id)
    .sort()
    .join(',');
  return `${item.itemId}::${item.variantId ?? ''}::${mods}::${item.notes ?? ''}`;
}

/**
 * Computes immutable amendment KOT items between an order's previous items and next items.
 * Never mutates original KOTs; emits positive or negative quantity deltas for kitchen visibility.
 */
export function computeOrderDeltaForAmendment(
  previousItems: OrderItemSnapshot[],
  nextItems: OrderItemSnapshot[]
): KotItem[] {
  const prevByKey = new Map<string, OrderItemSnapshot>();
  for (const item of previousItems) {
    if (item.rejected) continue;
    const key = itemSignature(item);
    const existing = prevByKey.get(key);
    if (existing) {
      prevByKey.set(key, {
        ...existing,
        quantity: existing.quantity + item.quantity,
      });
    } else {
      prevByKey.set(key, { ...item });
    }
  }

  const nextByKey = new Map<string, OrderItemSnapshot>();
  for (const item of nextItems) {
    if (item.rejected) continue;
    const key = itemSignature(item);
    const existing = nextByKey.get(key);
    if (existing) {
      nextByKey.set(key, {
        ...existing,
        quantity: existing.quantity + item.quantity,
      });
    } else {
      nextByKey.set(key, { ...item });
    }
  }

  const deltas: KotItem[] = [];
  const allKeys = new Set([...prevByKey.keys(), ...nextByKey.keys()]);

  for (const key of allKeys) {
    const prev = prevByKey.get(key);
    const next = nextByKey.get(key);
    const prevQty = prev?.quantity ?? 0;
    const nextQty = next?.quantity ?? 0;
    const delta = nextQty - prevQty;
    if (delta === 0) continue;

    const source = next ?? prev!;
    deltas.push({
      lineId: source.lineId,
      itemId: source.itemId,
      name: source.name,
      variantName: source.variantName ?? null,
      quantityDelta: delta,
      quantity: Math.abs(delta),
      modifiers: source.modifiers,
      notes: source.notes,
      ready: false,
      rejected: false,
    });
  }

  return deltas;
}

const KOT_TRANSITIONS: Record<KotStatus, KotStatus[]> = {
  new: ['accepted', 'preparing', 'rejected'],
  accepted: ['preparing', 'ready', 'rejected'],
  preparing: ['ready', 'rejected'],
  ready: [],
  rejected: [],
};

export function canTransitionKotStatus(
  current: KotStatus,
  next: KotStatus
): boolean {
  if (current === next) return true;
  return KOT_TRANSITIONS[current]?.includes(next) ?? false;
}

const SERVICE_TRANSITIONS: Record<ServiceStatus, ServiceStatus[]> = {
  pending: ['ready'],
  ready: ['assigned', 'delivered'],
  assigned: ['delivered'],
  delivered: [],
};

export function canTransitionServiceStatus(
  current: ServiceStatus,
  next: ServiceStatus
): boolean {
  if (current === next) return true;
  return SERVICE_TRANSITIONS[current]?.includes(next) ?? false;
}
