import { create } from 'zustand';
import {
  WsGatewayStatusPayload,
  WsLevelUpdatePayload,
  WsNodeStatusPayload,
} from '../services/alertSocket';
import { fetchGatewaysApi, fetchNodesApi } from '../services/api';
import { Gateway, SensorNode } from '../types';
import { isNewerTimestamp } from '../utils/deviceSignal';

interface DeviceState {
  gateways: Gateway[];
  nodes: SensorNode[];
  isLoading: boolean;
  error: string | null;
  lastUpdated: string | null;

  fetchDevices: (options?: { silent?: boolean }) => Promise<void>;
  updateNodeStatus: (update: WsNodeStatusPayload) => void;
  updateGatewayStatus: (update: WsGatewayStatusPayload) => void;
  updateNodeReading: (update: WsLevelUpdatePayload) => void;
  clearError: () => void;
}

export const useDeviceStore = create<DeviceState>((set) => ({
  gateways: [],
  nodes: [],
  isLoading: false,
  error: null,
  lastUpdated: null,

  fetchDevices: async (options) => {
    const silent = Boolean(options?.silent);
    if (!silent) {
      set({ isLoading: true, error: null });
    }
    try {
      const [gatewaysData, nodesData] = await Promise.all([
        fetchGatewaysApi().catch(() => [] as Gateway[]),
        fetchNodesApi().catch(() => [] as SensorNode[]),
      ]);

      set({
        gateways: gatewaysData,
        nodes: nodesData,
        isLoading: false,
        error: null,
        lastUpdated: new Date().toISOString(),
      });
    } catch (error: unknown) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Gagal memuat status perangkat',
      });
    }
  },

  updateNodeStatus: (update) => {
    if (!update.status) return;
    set((state) => {
      if (!state.nodes.length) return state;
      const targetId = update.sensorNodeId?.toLowerCase();
      const targetCode = update.nodeCode?.toLowerCase();
      let changed = false;

      const updatedNodes = state.nodes.map((node) => {
        if (update.tankId && node.tankId !== update.tankId) return node;
        const matchesId = Boolean(targetId && node.id.toLowerCase() === targetId);
        const matchesCode = Boolean(
          targetCode &&
            (node.deviceCode.toLowerCase() === targetCode || node.id.toLowerCase() === targetCode)
        );
        const matches = targetId || targetCode
          ? matchesId || matchesCode
          : Boolean(update.tankId && node.tankId === update.tankId);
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

      return changed
        ? { nodes: updatedNodes, lastUpdated: new Date().toISOString() }
        : state;
    });
  },

  updateGatewayStatus: (update) => {
    if (!update.status) return;
    set((state) => {
      if (!state.gateways.length) return state;
      const targetId = update.gatewayId?.toLowerCase();
      const targetCode = update.deviceCode?.toLowerCase();
      if (!targetId && !targetCode) return state;
      let changed = false;

      const updatedGateways = state.gateways.map((gw) => {
        const matches = Boolean(
          (targetId && gw.id.toLowerCase() === targetId) ||
            (targetCode &&
              (gw.deviceCode.toLowerCase() === targetCode || gw.id.toLowerCase() === targetCode))
        );
        if (
          !matches ||
          (update.lastHeartbeat && !isNewerTimestamp(update.lastHeartbeat, gw.lastHeartbeat, true))
        ) {
          return gw;
        }
        changed = true;
        return {
          ...gw,
          status: update.status ?? gw.status,
          lastHeartbeat: update.lastHeartbeat ?? gw.lastHeartbeat,
        };
      });

      return changed
        ? { gateways: updatedGateways, lastUpdated: new Date().toISOString() }
        : state;
    });
  },

  updateNodeReading: (update) => {
    if (update.isBuffered || !update.sensorNodeId) return;
    set((state) => {
      if (!state.nodes.length) return state;
      const targetId = update.sensorNodeId!.toLowerCase();
      let changed = false;

      const updatedNodes = state.nodes.map((node) => {
        if (node.id.toLowerCase() !== targetId) return node;
        if (!isNewerTimestamp(update.recordedAt, node.lastSeen)) return node;
        changed = true;
        return {
          ...node,
          status: 'active' as const,
          lastRssi: update.rssi !== undefined ? update.rssi : node.lastRssi,
          lastSeen: update.recordedAt,
        };
      });

      return changed
        ? { nodes: updatedNodes, lastUpdated: new Date().toISOString() }
        : state;
    });
  },

  clearError: () => set({ error: null }),
}));
