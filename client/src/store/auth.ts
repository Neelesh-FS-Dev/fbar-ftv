import { create } from 'zustand';
import { api, setToken, getToken } from '@/lib/api';
import type { User } from '@/lib/types';

interface AuthState {
  user: User | null;
  loading: boolean;
  loginOpen: boolean;
  init: () => Promise<void>;
  openLogin: () => void;
  closeLogin: () => void;
  setUser: (u: User, token: string) => void;
  logout: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  loading: true,
  loginOpen: false,
  init: async () => {
    if (!getToken()) return set({ loading: false });
    try {
      const { data } = await api.get('/auth/me');
      set({ user: data, loading: false });
    } catch {
      setToken(null);
      set({ user: null, loading: false });
    }
  },
  openLogin: () => set({ loginOpen: true }),
  closeLogin: () => set({ loginOpen: false }),
  setUser: (u, token) => {
    setToken(token);
    set({ user: u, loginOpen: false });
  },
  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* ignore */
    }
    setToken(null);
    set({ user: null });
  },
}));
