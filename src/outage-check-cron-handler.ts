import { getAllDevices, tryTurnDeviceOff } from './db';
import { notifyElectricityOff } from './services';
import type { DeviceRecord } from './types';
import { isValidNumber, isPositiveNumber } from './utils';

function isValidDeviceRecord(device: DeviceRecord): boolean {
  const { updatedAt, stateChangedAt, offlineThreshold } = device;
  return (
    isValidNumber(updatedAt) && isValidNumber(stateChangedAt) && isPositiveNumber(offlineThreshold)
  );
}

async function checkDevice(device: DeviceRecord, now: number): Promise<void> {
  const { deviceId, state, updatedAt, stateChangedAt, offlineThreshold, tgBotToken, tgChatId } =
    device;

  if (state !== 'ON') {
    return;
  }

  if (!isValidDeviceRecord(device)) {
    console.error(`[${deviceId}] Invalid device record:`, {
      updatedAt,
      stateChangedAt,
      offlineThreshold,
    });
    return;
  }

  const msSinceLastHeartbeat = now - updatedAt;
  if (msSinceLastHeartbeat <= offlineThreshold) {
    return;
  }

  const updated = await tryTurnDeviceOff(deviceId, now, updatedAt);
  if (!updated) {
    return;
  }

  if (tgBotToken && tgChatId) {
    const onDurationMs = now - stateChangedAt;
    await notifyElectricityOff(tgBotToken, tgChatId, onDurationMs).catch((err) => {
      console.error(`[${deviceId}] Failed to send Telegram notification:`, err);
    });
  }
}

export async function handler(): Promise<void> {
  const now = Date.now();
  const devices = await getAllDevices();
  await Promise.all(devices.map((device) => checkDevice(device, now)));
}
