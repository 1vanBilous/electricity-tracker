import { Bot } from 'grammy';
import type { ElectricityStats } from '../types';
import { formatDuration } from '../utils/format';

export async function notifyElectricityOn(
  tgBotToken: string,
  tgChatId: string,
  offDurationMs: number | null
): Promise<void> {
  const bot = new Bot(tgBotToken);
  const duration = offDurationMs != null ? ` (було відсутнє ${formatDuration(offDurationMs)})` : '';
  await bot.api.sendMessage(tgChatId, `✅ З'явилося світло${duration}`);
}

export async function notifyElectricityOff(
  tgBotToken: string,
  tgChatId: string,
  onDurationMs: number | null
): Promise<void> {
  const bot = new Bot(tgBotToken);
  const duration = onDurationMs != null ? ` (було присутнє ${formatDuration(onDurationMs)})` : '';
  await bot.api.sendMessage(tgChatId, `❌ Світло зникло${duration}`);
}

function buildProgressBar(percentOn: number): string {
  const yellowSquares = Math.round(percentOn / 10);
  const whiteSquares = 10 - yellowSquares;
  return '🟨'.repeat(yellowSquares) + '⬜️'.repeat(whiteSquares);
}

function formatStatsMessage(label: string, stats: ElectricityStats): string {
  const hoursOn = Math.round(stats.hoursOn);
  const hoursOff = Math.round(stats.hoursOff);

  if (stats.isComplete) {
    const total = stats.hoursOn + stats.hoursOff;
    const percentOn = total > 0 ? Math.round((stats.hoursOn / total) * 100) : 0;
    const percentOff = total > 0 ? Math.round((stats.hoursOff / total) * 100) : 0;
    const progressBar = buildProgressBar(percentOn);

    return [
      `${label}:`,
      `☀️ - ${hoursOn} год (${percentOn}%), 🌚 - ${hoursOff} год (${percentOff}%).`,
      '',
      progressBar,
    ].join('\n');
  }

  // Incomplete data - no percentages or progress bar
  return [`${label}:`, `☀️ - ${hoursOn} год, 🌚 - ${hoursOff} год.`].join('\n');
}

export async function notifyDailyStats(
  tgBotToken: string,
  tgChatId: string,
  dailyStats: ElectricityStats,
  weeklyStats: ElectricityStats
): Promise<void> {
  const bot = new Bot(tgBotToken);

  const dailyMessage = formatStatsMessage('Протягом минулої доби', dailyStats);
  const weeklyMessage = formatStatsMessage('Протягом минулого тижня', weeklyStats);

  await bot.api.sendMessage(tgChatId, dailyMessage);
  await bot.api.sendMessage(tgChatId, weeklyMessage);
}
