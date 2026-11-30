import axios from 'axios';
import { decodeOfflineUserFromJwt, useAuthStore } from '../src/stores/authStore';
import { resetSessionStores } from '../src/stores/sessionReset';
import { useAlertStore } from '../src/stores/alertStore';
import { useAuditLogStore } from '../src/stores/auditLogStore';
import { useDeviceStore } from '../src/stores/deviceStore';
import { useReportStore } from '../src/stores/reportStore';
import { useTankStore } from '../src/stores/tankStore';
import { useUserStore } from '../src/stores/userStore';
import * as secureStore from '../src/services/secureStore';

// Mock secureStore
jest.mock('../src/services/secureStore', () => ({
  saveAuthToken: jest.fn().mockResolvedValue(undefined),
  getAuthToken: jest.fn().mockResolvedValue(null),
  removeAuthToken: jest.fn().mockResolvedValue(undefined),
}));

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

describe('AuthStore Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    useAuthStore.setState({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
    });
  });

  it('harus memiliki initial state yang bersih (unauthenticated)', () => {
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.isLoading).toBe(false);
    expect(state.error).toBeNull();
  });

  it('harus membersihkan error saat clearError dipanggil', () => {
    useAuthStore.setState({ error: 'Username atau password salah' });
    expect(useAuthStore.getState().error).toBe('Username atau password salah');

    useAuthStore.getState().clearError();
    expect(useAuthStore.getState().error).toBeNull();
  });

  it('harus mereset sesi pengguna saat logout dipanggil', async () => {
    useAuthStore.setState({
      user: {
        id: 'user-01',
        username: 'admin',
        role: 'admin',
        isActive: true,
      },
      token: 'jwt-token-sample',
      isAuthenticated: true,
    });

    await useAuthStore.getState().logout();

    expect(secureStore.removeAuthToken).toHaveBeenCalledTimes(1);
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });

  it('memulihkan sesi dari token tersimpan saat /api/auth/me sukses', async () => {
    const token = makeFakeJwt({ id: 'u-op', username: 'operator', role: 'operator' });
    jest.mocked(secureStore.getAuthToken).mockResolvedValue(token);
    const getSpy = jest.spyOn(axios, 'get').mockResolvedValue({
      data: {
        success: true,
        data: { id: 'u-op', username: 'operator', role: 'operator', isActive: true },
      },
    });

    await expect(useAuthStore.getState().initAuth()).resolves.toBe(true);

    expect(getSpy).toHaveBeenCalledTimes(1);
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.token).toBe(token);
    expect(state.user?.role).toBe('operator');
  });

  it('menghapus token tersimpan saat /api/auth/me mengembalikan 401', async () => {
    jest.mocked(secureStore.getAuthToken).mockResolvedValue('expired-token');
    const unauthorizedError = new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config: {} as never,
      data: {},
    });
    jest.spyOn(axios, 'get').mockRejectedValue(unauthorizedError);

    await expect(useAuthStore.getState().initAuth()).resolves.toBe(false);

    expect(secureStore.removeAuthToken).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('menggunakan role dari payload JWT saat offline dan fallback aman viewer bila token rusak', () => {
    const operatorJwt = makeFakeJwt({ id: 'u-2', username: 'budi', role: 'operator' });
    expect(decodeOfflineUserFromJwt(operatorJwt)).toEqual({
      id: 'u-2',
      username: 'budi',
      role: 'operator',
      isActive: true,
    });

    expect(decodeOfflineUserFromJwt('not-a-jwt')).toEqual({
      id: 'local-session',
      username: 'pengguna',
      role: 'viewer',
      isActive: true,
    });
  });

  it('mereset seluruh data store sensitif saat resetSessionStores dipanggil', () => {
    useTankStore.setState({
      tanks: [{ id: 't1', name: 'T1', capacityLiters: 1000, minThresholdPercent: 30, maxThresholdPercent: 90 }],
    });
    useAlertStore.setState({
      alerts: [{ id: 1, tankId: 't1', level: 'WARNING', message: 'Low', status: 'active', createdAt: '2026-11-30T00:00:00Z' }],
    });
    useDeviceStore.setState({
      gateways: [{ id: 'g1', deviceCode: 'GW-1', status: 'online' }],
      nodes: [{ id: 'n1', deviceCode: 'N-1', sensorType: 'ultrasonic', status: 'active' }],
      lastUpdated: '2026-11-30T00:00:00Z',
    });
    useReportStore.setState({ selectedTankId: 't1', range: '7d', readings: [{ id: 1, tankId: 't1', levelPercent: 50, volumeLiters: 500, recordedAt: '2026-11-30T00:00:00Z' }] });
    useAuditLogStore.setState({ logs: [{ id: 1, action: 'LOGIN', createdAt: '2026-11-30T00:00:00Z' }] });
    useUserStore.setState({ users: [{ id: 'u1', username: 'admin', role: 'admin', isActive: true }], successMessage: 'ok' });

    resetSessionStores();

    expect(useTankStore.getState().tanks).toEqual([]);
    expect(useAlertStore.getState().alerts).toEqual([]);
    expect(useDeviceStore.getState().gateways).toEqual([]);
    expect(useDeviceStore.getState().nodes).toEqual([]);
    expect(useReportStore.getState().selectedTankId).toBeNull();
    expect(useReportStore.getState().range).toBe('24h');
    expect(useReportStore.getState().readings).toEqual([]);
    expect(useAuditLogStore.getState().logs).toEqual([]);
    expect(useUserStore.getState().users).toEqual([]);
    expect(useUserStore.getState().successMessage).toBeNull();
  });
});
