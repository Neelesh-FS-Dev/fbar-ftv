import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface TableState {
  number: string | null;
  setTable: (n: string | null) => void;
}

export const useTable = create<TableState>()(
  persist(
    (set) => ({
      number: null,
      setTable: (n) => set({ number: n }),
    }),
    { name: 'fbar_table' }
  )
);
