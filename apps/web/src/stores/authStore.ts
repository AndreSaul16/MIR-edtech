import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface AuthUser {
  email: string;
  display_name?: string;
}

interface AuthStore {
  user: AuthUser | null;
  isAuthenticated: boolean;
  error: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  register: (input: {
    display_name: string;
    email: string;
    password: string;
  }) => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      error: null,
      loading: false,

      login: async (email, password) => {
        set({ loading: true, error: null });
        try {
          const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          });
          if (!res.ok) {
            const data: unknown = await res.json().catch(() => ({}));
            const message =
              data && typeof data === 'object' && 'error' in data
                ? String((data as { error: unknown }).error)
                : 'Credenciales incorrectas';
            set({ error: message, loading: false });
            return false;
          }
          set({ user: { email }, isAuthenticated: true, loading: false });
          return true;
        } catch {
          set({ error: 'No se pudo conectar con el servidor', loading: false });
          return false;
        }
      },

      register: async (input) => {
        set({ loading: true, error: null });
        try {
          const res = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
          });
          if (!res.ok) {
            const data: unknown = await res.json().catch(() => ({}));
            const message =
              data && typeof data === 'object' && 'error' in data
                ? String((data as { error: unknown }).error)
                : 'No se pudo completar el registro';
            set({ error: message, loading: false });
            return false;
          }
          set({
            user: { email: input.email, display_name: input.display_name },
            isAuthenticated: true,
            loading: false,
          });
          return true;
        } catch {
          set({ error: 'No se pudo conectar con el servidor', loading: false });
          return false;
        }
      },

      logout: async () => {
        await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
        set({ user: null, isAuthenticated: false });
      },

      clearError: () => set({ error: null }),
    }),
    {
      name: 'mir-auth',
      // Solo persistimos datos no sensibles; el JWT vive en la cookie HttpOnly.
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);
