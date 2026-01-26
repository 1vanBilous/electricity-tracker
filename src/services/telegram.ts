import { Bot } from 'grammy';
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
