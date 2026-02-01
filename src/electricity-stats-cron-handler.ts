import { getAllDevices, getElectricityStats } from './db';
import { notifyDailyStats } from './services';
import type { DeviceRecord } from './types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_WEEK = 7 * MS_PER_DAY;

async function processDevice(device: DeviceRecord, now: number): Promise<void> {
  const { deviceId, tgBotToken, tgChatId } = device;

  if (!tgBotToken || !tgChatId) {
    console.log(`[${deviceId}] Skipping: no Telegram credentials configured`);
    return;
  }

  const dayAgo = now - MS_PER_DAY;
  const weekAgo = now - MS_PER_WEEK;

  const [dailyStats, weeklyStats] = await Promise.all([
    getElectricityStats(deviceId, dayAgo, now),
    getElectricityStats(deviceId, weekAgo, now),
  ]);

  await notifyDailyStats(tgBotToken, tgChatId, dailyStats, weeklyStats);
  console.log(`[${deviceId}] Stats sent successfully`);
}

export async function handler(): Promise<void> {
  const now = Date.now();
  const devices = await getAllDevices();

  console.log(`Processing ${devices.length} devices for daily stats`);

  const results = await Promise.allSettled(devices.map((device) => processDevice(device, now)));

  const failed = results.filter((r) => r.status === 'rejected');
  if (failed.length > 0) {
    console.error(`Failed to process ${failed.length} devices:`, failed);
  }
}
