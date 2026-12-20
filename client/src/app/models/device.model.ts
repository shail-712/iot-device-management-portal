// Shapes of the device JSON the API sends and receives (architecture.md §5 and §6).

export type DeviceType = 'sensor' | 'gateway' | 'camera' | 'thermostat';
export type DeviceStatus = 'online' | 'offline';

/** Same lists as DEVICE_TYPES and DEVICE_STATUSES in server/src/models/Device.js. */
export const DEVICE_TYPES: readonly DeviceType[] = ['sensor', 'gateway', 'camera', 'thermostat'];
export const DEVICE_STATUSES: readonly DeviceStatus[] = ['online', 'offline'];

/** A device as returned by the API. Never has deviceKey. */
export interface Device {
  _id: string;
  name: string;
  serialNumber: string;
  type: DeviceType;
  location: string;
  status: DeviceStatus; // set by the server only
  lastSeen: string | null; // ISO date string; null = never seen
  simulatedDown: boolean; // demo switch: true = switched off, heartbeats ignored
  assignedTo: { _id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

/** Payload of the device:status socket event (architecture.md §7). */
export interface DeviceStatusEvent {
  id: string;
  status: DeviceStatus;
  lastSeen: string | null;
  simulatedDown: boolean;
}

/** Body for POST and PUT /api/devices. The server ignores any other field. */
export interface DeviceInput {
  name: string;
  serialNumber: string;
  type: DeviceType;
  location: string;
}

/** Response of GET /api/devices. `page` starts at 1. */
export interface DevicePage {
  items: Device[];
  total: number;
  page: number;
  pageSize: number;
}

/** Query for GET /api/devices. Empty values are left out of the URL. */
export interface DeviceQuery {
  page: number;
  status: DeviceStatus | '';
  type: DeviceType | '';
  q: string;
}

/** Same limits as server/src/models/Device.js and the route validators. */
export const DEVICE_LIMITS = {
  nameMin: 2,
  nameMax: 50,
  serialMin: 4,
  serialMax: 30,
  serialPattern: /^[A-Za-z0-9-]+$/, // lowercase is fine: the server stores it uppercase
  locationMax: 100,
} as const;
