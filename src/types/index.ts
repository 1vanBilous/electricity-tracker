export type DeviceState = 'ON' | 'OFF';

export interface DeviceRecord {
  deviceId: string;
  state: DeviceState | string;
  updatedAt: number;
  stateChangedAt: number;
  offlineThreshold: number;
  tgBotToken?: string;
  tgChatId?: string;
}

export interface HeartbeatRequest {
  deviceId: string;
  tgBotToken: string;
  tgChatId: string;
  offlineThreshold?: number;
}

export interface ValidatedHeartbeatRequest {
  deviceId: string;
  tgBotToken: string;
  tgChatId: string;
  offlineThreshold: number;
}
