import { create } from 'zustand';
import axios from 'axios';
import { User, UserRole, ApiResponse } from '../types';
import { ENV } from '../config/env';
import { saveAuthToken, getAuthToken, removeAuthToken } from '../services/secureStore';
import { setUnauthorizedHandler } from '../services/api';

const VALID_ROLES: ReadonlyArray<UserRole> = ['admin', 'operator', 'viewer'];

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  if (typeof atob === 'function') {
    return atob(padded);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function decodeOfflineUserFromJwt(token: string): User {
  const fallback: User = {
    id: 'local-session',
    username: 'pengguna',
    role: 'viewer',
    isActive: true,
  };
  try {
    const parts = token.split('.');
    if (parts.length < 2 || !parts[1]) return fallback;
    const payload = JSON.parse(decodeBase64Url(parts[1])) as Record<string, unknown>;
    const roleCandidate = typeof payload.role === 'string' ? payload.role : '';
    const role: UserRole = VALID_ROLES.includes(roleCandidate as UserRole)
      ? (roleCandidate as UserRole)
      : 'viewer';
    return {
      id: typeof payload.id === 'string' && payload.id ? payload.id : fallback.id,
      username:
        typeof payload.username === 'string' && payload.username
          ? payload.username
          : fallback.username,
      role,
      isActive: true,
    };
  } catch {
    return fallback;
  }
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  login: (username: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  initAuth: () => Promise<boolean>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  clearError: () => set({ error: null }),

  /**
   * Inisialisasi status autentikasi saat aplikasi pertama kali dimuat (Splash Screen)
   * Mengembalikan true jika pengguna memiliki token valid, false jika harus login
   */
  initAuth: async () => {
    try {
      const savedToken = await getAuthToken();
      if (!savedToken) {
        set({ user: null, token: null, isAuthenticated: false });
        return false;
      }

      // Verifikasi token ke endpoint Web BFF /api/auth/me
      const res = await axios.get<ApiResponse<User>>(`${ENV.BFF_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${savedToken}` },
        timeout: 4000,
      });

      if (res.data?.success && res.data.data) {
        set({
          user: res.data.data,
          token: savedToken,
          isAuthenticated: true,
          error: null,
        });
        return true;
      } else {
        await removeAuthToken();
        set({ user: null, token: null, isAuthenticated: false });
        return false;
      }
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        await removeAuthToken();
        set({ user: null, token: null, isAuthenticated: false });
        return false;
      }

      // Jika BFF tidak dapat dijangkau (offline/timeout) namun token tersimpan di SecureStore,
      // pulihkan profil minimal dari JWT payload (fallback aman viewer jika gagal decode)
      const savedToken = await getAuthToken();
      if (savedToken) {
        set({
          token: savedToken,
          isAuthenticated: true,
          user: get().user || decodeOfflineUserFromJwt(savedToken),
        });
        return true;
      }

      set({ user: null, token: null, isAuthenticated: false });
      return false;
    }
  },

  /**
   * Login ke Web BFF (/api/auth/login)
   * Menyimpan token JWT ke Hardware SecureStore
   */
  login: async (username: string, password: string) => {
    set({ isLoading: true, error: null });
    try {
      const res = await axios.post<ApiResponse<{ token: string; user: User }>>(
        `${ENV.BFF_URL}/api/auth/login`,
        { username, password },
        { timeout: 8000 }
      );

      const payload = res.data?.data;
      if (res.data?.success && payload?.token) {
        await saveAuthToken(payload.token);
        set({
          user: payload.user,
          token: payload.token,
          isAuthenticated: true,
          isLoading: false,
          error: null,
        });
        return true;
      } else {
        set({
          error: res.data?.message || 'Login gagal. Periksa username dan password.',
          isLoading: false,
        });
        return false;
      }
    } catch (err: any) {
      const message =
        err.response?.data?.message ||
        err.message ||
        'Gagal terhubung ke Web BFF. Pastikan server aktif.';
      set({ error: message, isLoading: false });
      return false;
    }
  },

  /**
   * Logout aman: membersihkan token JWT di SecureStore dan reset state sesi
   */
  logout: async () => {
    try {
      await removeAuthToken();
    } catch (e) {
      console.warn('Gagal menghapus token SecureStore:', e);
    }
    set({ user: null, token: null, isAuthenticated: false, error: null });
  },
}));

// Hubungkan interceptor 401 di api.ts agar otomatis reset sesi ke LoginScreen
setUnauthorizedHandler(() => {
  void removeAuthToken();
  useAuthStore.setState({
    user: null,
    token: null,
    isAuthenticated: false,
    error: 'Sesi berakhir. Silakan login kembali.',
  });
});
