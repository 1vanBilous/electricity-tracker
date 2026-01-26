import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { constants } from './config';
import { getDevice, createDevice, updateDeviceHeartbeat, turnDeviceOn } from './db';
import { notifyElectricityOn } from './services';
import type { ValidatedHeartbeatRequest } from './types';
import { isValidNumber, isNonEmptyString, errorResponse, successResponse } from './utils';

type ValidationResult =
  | { success: true; data: ValidatedHeartbeatRequest }
  | { success: false; error: string };

function validateRequestBody(body: string | null): ValidationResult {
  if (!body) {
    return { success: false, error: 'Request body is required' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { success: false, error: 'Invalid JSON in request body' };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { success: false, error: 'Request body must be an object' };
  }

  const obj = parsed as Record<string, unknown>;
  const missingFields: string[] = [];

  if (!isNonEmptyString(obj.deviceId)) {
    missingFields.push('deviceId');
  }
  if (!isNonEmptyString(obj.tgBotToken)) {
    missingFields.push('tgBotToken');
  }
  if (!isNonEmptyString(obj.tgChatId)) {
    missingFields.push('tgChatId');
  }

  if (missingFields.length > 0) {
    return {
      success: false,
      error: `Missing or invalid required fields: ${missingFields.join(', ')}`,
    };
  }

  const offlineThreshold = isValidNumber(obj.offlineThreshold) && obj.offlineThreshold > 0
    ? obj.offlineThreshold
    : constants.defaultOfflineThreshold;

  return {
    success: true,
    data: {
      deviceId: obj.deviceId as string,
      tgBotToken: obj.tgBotToken as string,
      tgChatId: obj.tgChatId as string,
      offlineThreshold,
    },
  };
}

function logRequest(requestBody: ValidatedHeartbeatRequest | null, rawBody: string | null): void {
  const logData = requestBody ? { ...requestBody, tgBotToken: '[REDACTED]' } : rawBody;
  console.log('Heartbeat request:', logData);
}

async function handleNewDevice(
  deviceId: string,
  now: number,
  tgBotToken: string,
  tgChatId: string,
  offlineThreshold: number
): Promise<APIGatewayProxyResult> {
  await createDevice(deviceId, now, tgBotToken, tgChatId, offlineThreshold);
  console.log(`Created new device: ${deviceId}`);
  return successResponse({
    message: 'Device registered',
    deviceId,
    state: 'ON',
    isNewDevice: true,
  });
}

async function handleDeviceOn(
  deviceId: string,
  now: number,
  tgBotToken: string,
  tgChatId: string,
  offlineThreshold: number
): Promise<APIGatewayProxyResult> {
  await updateDeviceHeartbeat(deviceId, now, tgBotToken, tgChatId, offlineThreshold);
  return successResponse({ message: 'Heartbeat received', stateChanged: false });
}

async function handleDeviceOff(
  deviceId: string,
  now: number,
  stateChangedAt: number | undefined,
  tgBotToken: string,
  tgChatId: string,
  offlineThreshold: number
): Promise<APIGatewayProxyResult> {
  const offDurationMs = isValidNumber(stateChangedAt) ? now - stateChangedAt : null;

  await turnDeviceOn(deviceId, now, tgBotToken, tgChatId, offlineThreshold);

  const telegramSent = await notifyElectricityOn(tgBotToken, tgChatId, offDurationMs)
    .then(() => true)
    .catch((err) => {
      console.error('Failed to send Telegram notification:', err);
      return false;
    });

  return successResponse({
    message: 'Heartbeat received',
    stateChanged: true,
    previousState: 'OFF',
    telegramSent,
  });
}

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const validation = validateRequestBody(event.body);

  if (!validation.success) {
    logRequest(null, event.body);
    return errorResponse(400, validation.error);
  }

  const requestBody = validation.data;
  logRequest(requestBody, event.body);

  const { deviceId, tgBotToken, tgChatId, offlineThreshold } = requestBody;

  try {
    const now = Date.now();
    const device = await getDevice(deviceId);

    // If device doesn't exist, create a new one with ON state
    if (!device) {
      return handleNewDevice(deviceId, now, tgBotToken, tgChatId, offlineThreshold);
    }

    const { state, stateChangedAt } = device;

    if (state !== 'ON' && state !== 'OFF') {
      return errorResponse(500, `Invalid device state: ${state}`);
    }

    // Device is ON - just update heartbeat
    if (state === 'ON') {
      return handleDeviceOn(deviceId, now, tgBotToken, tgChatId, offlineThreshold);
    }

    // Device was OFF - turn it ON and notify
    return handleDeviceOff(deviceId, now, stateChangedAt, tgBotToken, tgChatId, offlineThreshold);
  } catch (error) {
    console.error('Error processing heartbeat:', error);
    return errorResponse(500, 'Failed to process heartbeat');
  }
}
