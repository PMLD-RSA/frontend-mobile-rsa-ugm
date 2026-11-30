import { create } from 'zustand';
import { Alert, NodeStatus, Tank } from '../types';
import { fetchTanksApi, updateTankThresholdApi } from '../services/api';
import { useAuthStore } from './authStore';
import { isNewerTimestamp } from '../utils/deviceSignal';
import { sortTanksBySeverity } from '../utils/tankMetrics';

interface NodeStatusUpdate {
  sensorNodeId?: string;
  nodeCode?: string;
  tankId?: string;
  status?: NodeStatus;
  rssi?: number | null;
  lastSeen?: string;
}

interface TankState {
  tanks: Tank[];
  isLoading: boolean;
  error: string | null;

  fetchTanks: () => Promise<void>;
  updateLevel: (
    tankId: string,
    levelPercent: number | string,
    volumeLiters: number | string,
    meta?: {
      sensorNodeId?: string;
      distanceCm?: number | null;
      rssi?: number | null;
      isBuffered?: boolean;
      recordedAt?: string;
    }
  ) => void;
  updateNodeStatus: (update: NodeStatusUpdate) => void;
  setTankActiveAlert: (tankId: string, alert: Alert | null) => void;
  updateThreshold: (
    tankId: string,
    minThresholdPercent: number,
    maxThresholdPercent: number
  ) => Promise<boolean>;
}

export const useTankStore = create<TankState>((set) => ({
  tanks: [],
  isLoading: false,
  error: null,

  fetchTanks: async () => {
    set({ isLoading: true, error: null });
    try {
      const data = await fetchTanksApi();
      const sorted = sortTanksBySeverity(data);
      set({ tanks: sorted, isLoading: false, error: null });
    } catch (err: any) {
      set({
        error: err.response?.data?.message || err.message || 'Gagal mengambil data dari Web BFF',
        isLoading: false,
      });
    }
  },

  updateLevel: (tankId, levelPercent, volumeLiters, meta) => {
    if (meta?.isBuffered) return;
    set((state) => ({
      tanks: sortTanksBySeverity(
        state.tanks.map((tank) => {
          if (tank.id !== tankId) return tank;
          const recordedAt = meta?.recordedAt || new Date().toISOString();
          if (!isNewerTimestamp(recordedAt, tank.latestReading?.recordedAt)) {
            return tank;
          }
          return {
            ...tank,
            latestReading: tank.latestReading
              ? {
                  ...tank.latestReading,
                  sensorNodeId: meta?.sensorNodeId ?? tank.latestReading.sensorNodeId ?? null,
                  levelPercent,
                  volumeLiters,
                  distanceCm: meta?.distanceCm ?? tank.latestReading.distanceCm,
                  rssi: meta?.rssi !== undefined ? meta.rssi : tank.latestReading.rssi,
                  recordedAt,
                }
              : {
                  id: Date.now(),
                  tankId,
                  sensorNodeId: meta?.sensorNodeId ?? null,
                  levelPercent,
                  volumeLiters,
                  distanceCm: meta?.distanceCm ?? null,
                  rssi: meta?.rssi ?? null,
                  recordedAt,
                },
          };
        })
      ),
    }));
  },

  updateNodeStatus: (update) => {
    if (!update.status) return;
    set((state) => ({
      tanks: state.tanks.map((tank) => {
        if (!tank.nodes?.length) return tank;
        if (update.tankId && tank.id !== update.tankId) return tank;
        let changed = false;
        const targetId = update.sensorNodeId?.toLowerCase();
        const targetCode = update.nodeCode?.toLowerCase();
        const updatedNodes = tank.nodes.map((node) => {
          const matchesId = Boolean(targetId && node.id.toLowerCase() === targetId);
          const matchesCode = Boolean(
            targetCode &&
              (node.deviceCode.toLowerCase() === targetCode ||
                node.id.toLowerCase() === targetCode)
          );
          const matches = targetId || targetCode
            ? matchesId || matchesCode
            : Boolean(update.tankId && tank.id === update.tankId);
          if (!matches || (update.lastSeen && !isNewerTimestamp(update.lastSeen, node.lastSeen, true))) {
            return node;
          }
          changed = true;
          return {
            ...node,
            status: update.status ?? node.status,
            lastRssi: update.rssi !== undefined ? update.rssi : node.lastRssi,
            lastSeen: update.lastSeen ?? node.lastSeen,
          };
        });
        return changed ? { ...tank, nodes: updatedNodes } : tank;
      }),
    }));
  },

  setTankActiveAlert: (tankId, alert) => {
    set((state) => ({
      tanks: sortTanksBySeverity(
        state.tanks.map((tank) => (tank.id === tankId ? { ...tank, activeAlert: alert } : tank))
      ),
    }));
  },

  updateThreshold: async (tankId, minThresholdPercent, maxThresholdPercent) => {
    if (useAuthStore.getState().user?.role !== 'admin') {
      set({ error: 'Hanya Admin yang dapat mengubah ambang batas tangki' });
      return false;
    }

    set({ isLoading: true, error: null });
    try {
      const updatedTank = await updateTankThresholdApi(tankId, {
        minThresholdPercent,
        maxThresholdPercent,
      });
      set((state) => ({
        tanks: sortTanksBySeverity(
          state.tanks.map((tank) => (tank.id === tankId ? { ...tank, ...updatedTank } : tank))
        ),
        isLoading: false,
        error: null,
      }));
      return true;
    } catch (err: unknown) {
      const message =
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof err.response === 'object' &&
        err.response !== null &&
        'data' in err.response &&
        typeof err.response.data === 'object' &&
        err.response.data !== null &&
        'message' in err.response.data &&
        typeof err.response.data.message === 'string'
          ? err.response.data.message
          : err instanceof Error
            ? err.message
            : 'Gagal memperbarui ambang batas tangki';
      set({ isLoading: false, error: message });
      return false;
    }
  },
}));
