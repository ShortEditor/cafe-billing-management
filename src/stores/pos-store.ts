import { create } from 'zustand';
import type { Order, OrderItemModifierSnapshot, OrderType } from '@/types';
import { calculateUnitPrice, roundCurrency } from '@/lib/domain/calculations';

export interface PosCartLine {
  lineId: string;
  itemId: string;
  name: string;
  variantId: string | null;
  variantName: string | null;
  basePrice: number;
  unitPrice: number;
  taxRate: number;
  quantity: number;
  modifiers: OrderItemModifierSnapshot[];
  notes: string;
}

interface PosStoreState {
  editingOrderId: string | null;
  editingOrderStatus: Order['orderStatus'] | null;
  orderType: OrderType;
  tableId: string | null;
  items: PosCartLine[];
  discount: number;
  notes: string;
  setOrderType: (type: OrderType) => void;
  setTableId: (tableId: string | null) => void;
  setDiscount: (discount: number) => void;
  setNotes: (notes: string) => void;
  addItem: (item: Omit<PosCartLine, 'lineId' | 'unitPrice'>) => void;
  updateQuantity: (lineId: string, delta: number) => void;
  removeItem: (lineId: string) => void;
  loadOrder: (order: Order) => void;
  clearCart: () => void;
}

function makeSignature(
  itemId: string,
  variantId: string | null,
  modifiers: OrderItemModifierSnapshot[],
  notes: string
) {
  const mods = modifiers
    .map((m) => m.id)
    .sort()
    .join(',');
  return `${itemId}::${variantId ?? ''}::${mods}::${notes.trim()}`;
}

export const usePosStore = create<PosStoreState>((set) => ({
  editingOrderId: null,
  editingOrderStatus: null,
  orderType: 'dine_in',
  tableId: null,
  items: [],
  discount: 0,
  notes: '',

  setOrderType: (orderType) =>
    set((state) => ({
      orderType,
      tableId: orderType === 'takeaway' ? null : state.tableId,
    })),

  setTableId: (tableId) => set({ tableId }),
  setDiscount: (discount) => set({ discount: Math.max(0, roundCurrency(discount)) }),
  setNotes: (notes) => set({ notes }),

  addItem: (incoming) =>
    set((state) => {
      const sig = makeSignature(
        incoming.itemId,
        incoming.variantId,
        incoming.modifiers,
        incoming.notes
      );
      const unitPrice = calculateUnitPrice(
        incoming.basePrice,
        incoming.modifiers.map((m) => m.price)
      );

      const existingIdx = state.items.findIndex(
        (line) =>
          makeSignature(line.itemId, line.variantId, line.modifiers, line.notes) ===
          sig
      );

      if (existingIdx >= 0) {
        const updated = [...state.items];
        const target = updated[existingIdx]!;
        updated[existingIdx] = {
          ...target,
          quantity: target.quantity + incoming.quantity,
        };
        return { items: updated };
      }

      const lineId = `line_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      return {
        items: [
          ...state.items,
          {
            ...incoming,
            lineId,
            unitPrice,
          },
        ],
      };
    }),

  updateQuantity: (lineId, delta) =>
    set((state) => ({
      items: state.items
        .map((item) =>
          item.lineId === lineId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0),
    })),

  removeItem: (lineId) =>
    set((state) => ({
      items: state.items.filter((item) => item.lineId !== lineId),
    })),

  loadOrder: (order) =>
    set({
      editingOrderId: order.orderId,
      editingOrderStatus: order.orderStatus,
      orderType: order.orderType,
      tableId: order.tableId,
      discount: order.discount,
      notes: order.notes ?? '',
      items: order.items
        .filter((item) => !item.rejected)
        .map((item) => ({
          lineId: item.lineId,
          itemId: item.itemId,
          name: item.name,
          variantId: item.variantId ?? null,
          variantName: item.variantName ?? null,
          basePrice: item.basePrice,
          unitPrice: item.unitPrice,
          taxRate: item.taxRate,
          quantity: item.quantity,
          modifiers: item.modifiers,
          notes: item.notes ?? '',
        })),
    }),

  clearCart: () =>
    set({
      editingOrderId: null,
      editingOrderStatus: null,
      orderType: 'dine_in',
      tableId: null,
      items: [],
      discount: 0,
      notes: '',
    }),
}));
