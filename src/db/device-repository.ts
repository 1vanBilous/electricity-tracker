import { GetCommand, PutCommand, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { config } from '../config';
import { DeviceRecord } from '../types';
import { encrypt, decrypt } from '../utils';
import { ddb } from './client';

const { devicesTableName } = config;

function decryptDeviceRecord(record: DeviceRecord): DeviceRecord {
  if (record.tgBotToken) {
    return { ...record, tgBotToken: decrypt(record.tgBotToken) };
  }
  return record;
}

export async function getDevice(deviceId: string): Promise<DeviceRecord | null> {
  const { Item } = await ddb.send(
    new GetCommand({
      TableName: devicesTableName,
      Key: { deviceId },
    })
  );
  if (!Item) return null;
  return decryptDeviceRecord(Item as DeviceRecord);
}

export async function createDevice(
  deviceId: string,
  now: number,
  tgBotToken: string,
  tgChatId: string,
  offlineThreshold: number
): Promise<DeviceRecord> {
  const record: DeviceRecord = {
    deviceId,
    state: 'ON',
    updatedAt: now,
    stateChangedAt: now,
    offlineThreshold,
    tgBotToken: encrypt(tgBotToken),
    tgChatId,
  };

  await ddb.send(
    new PutCommand({
      TableName: devicesTableName,
      Item: record,
    })
  );

  // Return decrypted record for consistency
  return { ...record, tgBotToken };
}

export async function getAllDevices(): Promise<DeviceRecord[]> {
  const { Items } = await ddb.send(
    new ScanCommand({
      TableName: devicesTableName,
    })
  );
  if (!Items) return [];
  return (Items as DeviceRecord[]).map(decryptDeviceRecord);
}

export async function updateDeviceHeartbeat(
  deviceId: string,
  now: number,
  tgBotToken: string,
  tgChatId: string,
  offlineThreshold: number
): Promise<void> {
  await ddb.send(
    new UpdateCommand({
      TableName: devicesTableName,
      Key: { deviceId },
      UpdateExpression:
        'SET updatedAt = :now, tgBotToken = :tgBotToken, tgChatId = :tgChatId, offlineThreshold = :offlineThreshold',
      ExpressionAttributeValues: {
        ':now': now,
        ':tgBotToken': encrypt(tgBotToken),
        ':tgChatId': tgChatId,
        ':offlineThreshold': offlineThreshold,
      },
    })
  );
}

export async function turnDeviceOn(
  deviceId: string,
  now: number,
  tgBotToken: string,
  tgChatId: string,
  offlineThreshold: number
): Promise<void> {
  await ddb.send(
    new UpdateCommand({
      TableName: devicesTableName,
      Key: { deviceId },
      UpdateExpression:
        'SET #state = :on, stateChangedAt = :now, updatedAt = :now, tgBotToken = :tgBotToken, tgChatId = :tgChatId, offlineThreshold = :offlineThreshold',
      ExpressionAttributeNames: { '#state': 'state' },
      ExpressionAttributeValues: {
        ':now': now,
        ':on': 'ON',
        ':tgBotToken': encrypt(tgBotToken),
        ':tgChatId': tgChatId,
        ':offlineThreshold': offlineThreshold,
      },
    })
  );
}

export async function tryTurnDeviceOff(
  deviceId: string,
  now: number,
  expectedUpdatedAt: number
): Promise<boolean> {
  try {
    await ddb.send(
      new UpdateCommand({
        TableName: devicesTableName,
        Key: { deviceId },
        UpdateExpression: 'SET #state = :off, stateChangedAt = :now, updatedAt = :now',
        ConditionExpression: '#state = :on AND updatedAt = :prev',
        ExpressionAttributeNames: { '#state': 'state' },
        ExpressionAttributeValues: {
          ':now': now,
          ':off': 'OFF',
          ':on': 'ON',
          ':prev': expectedUpdatedAt,
        },
      })
    );
    return true;
  } catch {
    return false;
  }
}
