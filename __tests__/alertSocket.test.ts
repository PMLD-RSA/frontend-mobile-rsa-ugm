import { parseAlertSocketEvent } from '../src/services/alertSocket';

jest.mock('../src/services/secureStore', () => ({
  getAuthToken: jest.fn(),
}));

describe('alertSocket parser', () => {
  it('parses live and buffered LEVEL_UPDATE payloads with sensor_node_id', () => {
    const live = parseAlertSocketEvent(
      JSON.stringify({
        type: 'LEVEL_UPDATE',
        data: {
          tank_id: 'tank-01',
          sensor_node_id: 'node-101',
          level_percent: 64.5,
          volume_liters: 6450,
          distance_cm: 95,
          rssi: -71,
          is_buffered: false,
          timestamp: '2026-11-30T06:00:00.000Z',
        },
      })
    );

    expect(live).toEqual({
      type: 'LEVEL_UPDATE',
      data: {
        tankId: 'tank-01',
        sensorNodeId: 'node-101',
        levelPercent: 64.5,
        volumeLiters: 6450,
        distanceCm: 95,
        rssi: -71,
        isBuffered: false,
        recordedAt: '2026-11-30T06:00:00.000Z',
      },
    });

    const buffered = parseAlertSocketEvent(
      JSON.stringify({
        type: 'LEVEL_UPDATE',
        data: {
          tank_id: 'tank-01',
          level_percent: 60,
          volume_liters: 6000,
          is_buffered: true,
        },
      })
    );
    expect(buffered?.type).toBe('LEVEL_UPDATE');
    if (buffered?.type === 'LEVEL_UPDATE') {
      expect(buffered.data.isBuffered).toBe(true);
    }
  });

  it('parses Watchdog NODE_STATUS with sensor_node_id, device_code, and inactive -> offline', () => {
    const parsed = parseAlertSocketEvent(
      JSON.stringify({
        type: 'NODE_STATUS',
        data: {
          sensor_node_id: 'node-101',
          device_code: 'STM32-A01',
          status: 'inactive',
          last_seen: null,
          timestamp: '2026-11-30T06:05:00.000Z',
        },
      })
    );

    expect(parsed).toEqual({
      type: 'NODE_STATUS',
      data: {
        sensorNodeId: 'node-101',
        nodeCode: 'STM32-A01',
        tankId: undefined,
        status: 'offline',
        rssi: null,
        lastSeen: '2026-11-30T06:05:00.000Z',
      },
    });
  });

  it('parses Watchdog GATEWAY_STATUS event', () => {
    const parsed = parseAlertSocketEvent(
      JSON.stringify({
        type: 'GATEWAY_STATUS',
        data: {
          gateway_id: 'gw-101',
          device_code: 'GW-HUB-01',
          status: 'offline',
          last_heartbeat: '2026-11-30T06:00:00.000Z',
        },
      })
    );

    expect(parsed).toEqual({
      type: 'GATEWAY_STATUS',
      data: {
        gatewayId: 'gw-101',
        deviceCode: 'GW-HUB-01',
        status: 'offline',
        lastHeartbeat: '2026-11-30T06:00:00.000Z',
      },
    });
  });

  it('parses ALERT_TRIGGERED and ALERT_RESOLVED including tankId', () => {
    const triggered = parseAlertSocketEvent(
      JSON.stringify({
        type: 'ALERT_TRIGGERED',
        data: {
          id: 12,
          tank_id: 'tank-01',
          tank_name: 'Tangki Utama',
          level: 'CRITICAL',
          message: 'Kritis',
          timestamp: '2026-11-30T06:10:00.000Z',
        },
      })
    );
    expect(triggered).toEqual({
      type: 'ALERT_TRIGGERED',
      data: {
        id: 12,
        tankId: 'tank-01',
        tankName: 'Tangki Utama',
        level: 'CRITICAL',
        message: 'Kritis',
        status: 'active',
        createdAt: '2026-11-30T06:10:00.000Z',
      },
    });

    const resolved = parseAlertSocketEvent(
      JSON.stringify({
        type: 'ALERT_RESOLVED',
        data: { id: 12, tank_id: 'tank-01' },
      })
    );
    expect(resolved).toEqual({
      type: 'ALERT_RESOLVED',
      data: { id: 12, tankId: 'tank-01' },
    });
  });
});
