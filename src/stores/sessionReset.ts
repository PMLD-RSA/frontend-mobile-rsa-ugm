import { useAlertStore } from './alertStore';
import { useAuditLogStore } from './auditLogStore';
import { useDeviceStore } from './deviceStore';
import { useReportStore } from './reportStore';
import { useTankStore } from './tankStore';
import { useUserStore } from './userStore';

/**
 * Membersihkan seluruh data & pilihan layar di store agar sesi antar akun/role terisolasi.
 */
export function resetSessionStores(): void {
  useTankStore.setState({
    tanks: [],
    isLoading: false,
    error: null,
  });
  useAlertStore.setState({
    alerts: [],
    isLoading: false,
    resolvingAlertId: null,
    error: null,
  });
  useDeviceStore.setState({
    gateways: [],
    nodes: [],
    isLoading: false,
    error: null,
    lastUpdated: null,
  });
  useReportStore.setState({
    selectedTankId: null,
    range: '24h',
    readings: [],
    isLoading: false,
    error: null,
  });
  useAuditLogStore.setState({
    logs: [],
    isLoading: false,
    error: null,
  });
  useUserStore.setState({
    users: [],
    isLoading: false,
    updatingUserId: null,
    error: null,
    successMessage: null,
  });
}
