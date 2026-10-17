import { create } from "zustand";
import { persist } from "zustand/middleware";
import { authApi, type RegisterPayload, type UpdateProfilePayload } from "@/api/endpoints";
import { setToken } from "@/api/client";
import type { Role, User } from "@/types";

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isHydrating: boolean;

  login: (email: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  loginWithToken: (token: string) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<void>;
  uploadAvatar: (file: Blob | File) => Promise<void>;
  removeAvatar: () => Promise<void>;
  setHydrated: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isHydrating: true,

      async login(email, password) {
        const { user, token } = await authApi.login(email, password);
        setToken(token);
        set({ user, token, isAuthenticated: true });
        return user;
      },

      async register(payload) {
        const { user, token } = await authApi.register(payload);
        setToken(token);
        set({ user, token, isAuthenticated: true });
        return user;
      },

      async loginWithToken(token: string) {
        setToken(token);
        set({ token, isAuthenticated: true });
        try {
          const user = await authApi.me();
          set({ user });
        } catch {
          setToken(null);
          set({ token: null, isAuthenticated: false });
        }
      },

      logout() {
        setToken(null);
        set({ user: null, token: null, isAuthenticated: false });
      },

      async refreshMe() {
        try {
          const user = await authApi.me();
          set({ user });
        } catch (err) {
          const response = (err as { response?: { status?: number; data?: { code?: string } } })?.response;
          const status = response?.status;
          const isStaleSession =
            status === 401 || status === 404 || response?.data?.code === "AUTH_USER_NOT_FOUND";
          if (isStaleSession) {
            set({ user: null, token: null, isAuthenticated: false });
            setToken(null);
          }
        }
      },

      async updateProfile(payload) {
        await authApi.updateMe(payload);
        const current = get().user;
        if (!current) return;
        set({
          user: {
            ...current,
            firstName: payload.firstName,
            lastName: payload.lastName ?? "",
            ...(payload.phone ? { phone: payload.phone } : {}),
          },
        });
      },

      async uploadAvatar(file) {
        const avatarUrl = await authApi.uploadAvatar(file);
        const current = get().user;
        if (!current) return;
        set({ user: { ...current, avatarUrl } });
      },

      async removeAvatar() {
        await authApi.deleteAvatar();
        const current = get().user;
        if (!current) return;
        set({ user: { ...current, avatarUrl: undefined } });
      },

      setHydrated() {
        set({ isHydrating: false });
      },
    }),
    {
      name: "hl_auth",
      partialize: (s) => ({ user: s.user, token: s.token, isAuthenticated: s.isAuthenticated }),
      onRehydrateStorage: () => (state) => {
        if (state?.token) setToken(state.token);
        state?.setHydrated();
      },
    },
  ),
);

export const useRole = (): Role | null => useAuthStore((s) => s.user?.role ?? null);
export const useIsAdmin = (): boolean => useAuthStore((s) => s.user?.role === "admin");
export const useIsTrainer = (): boolean => useAuthStore((s) => s.user?.role === "trainer");
export const useIsTrainerOrAdmin = (): boolean =>
  useAuthStore((s) => s.user?.role === "trainer" || s.user?.role === "admin");
