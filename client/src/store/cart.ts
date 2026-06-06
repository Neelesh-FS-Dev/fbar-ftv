import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MenuItem } from '@/lib/types';

export interface CartLine {
  item: MenuItem;
  quantity: number;
  instructions?: string;
}

interface CartState {
  lines: CartLine[];
  open: boolean;
  add: (item: MenuItem) => void;
  remove: (id: string) => void;
  setQty: (id: string, qty: number) => void;
  setInstructions: (id: string, text: string) => void;
  clear: () => void;
  toggle: (open?: boolean) => void;
  total: () => number;
  count: () => number;
}

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      open: false,
      add: (item) =>
        set((s) => {
          const existing = s.lines.find((l) => l.item.id === item.id);
          if (existing) {
            return { lines: s.lines.map((l) => (l.item.id === item.id ? { ...l, quantity: l.quantity + 1 } : l)) };
          }
          return { lines: [...s.lines, { item, quantity: 1 }] };
        }),
      remove: (id) => set((s) => ({ lines: s.lines.filter((l) => l.item.id !== id) })),
      setQty: (id, qty) =>
        set((s) => ({
          lines: qty <= 0 ? s.lines.filter((l) => l.item.id !== id) : s.lines.map((l) => (l.item.id === id ? { ...l, quantity: qty } : l)),
        })),
      setInstructions: (id, text) =>
        set((s) => ({ lines: s.lines.map((l) => (l.item.id === id ? { ...l, instructions: text } : l)) })),
      clear: () => set({ lines: [] }),
      toggle: (open) => set((s) => ({ open: open ?? !s.open })),
      total: () => get().lines.reduce((sum, l) => sum + l.item.effectivePrice * l.quantity, 0),
      count: () => get().lines.reduce((sum, l) => sum + l.quantity, 0),
    }),
    { name: 'fbar_cart' }
  )
);
