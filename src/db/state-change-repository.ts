import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { config } from '../config';
import type { DeviceState, StateChangeRecord, ElectricityStats } from '../types';
import { ddb } from './client';

const { stateChangesTableName } = config;

export async function logStateChange(
  deviceId: string,
  state: DeviceState,
  createdAt: number
): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: stateChangesTableName,
      Item: {
        deviceId,
        createdAt,
        state,
      },
    })
  );
}

async function getInitialState(
  deviceId: string,
  beforeTimestamp: number
): Promise<StateChangeRecord | null> {
  const { Items } = await ddb.send(
    new QueryCommand({
      TableName: stateChangesTableName,
      KeyConditionExpression: 'deviceId = :deviceId AND createdAt < :beforeTimestamp',
      ExpressionAttributeValues: {
        ':deviceId': deviceId,
        ':beforeTimestamp': beforeTimestamp,
      },
      ScanIndexForward: false,
      Limit: 1,
    })
  );

  if (!Items || Items.length === 0) {
    return null;
  }

  return Items[0] as StateChangeRecord;
}

async function getStateChangesInPeriod(
  deviceId: string,
  periodStart: number,
  periodEnd: number
): Promise<StateChangeRecord[]> {
  const { Items } = await ddb.send(
    new QueryCommand({
      TableName: stateChangesTableName,
      KeyConditionExpression:
        'deviceId = :deviceId AND createdAt BETWEEN :periodStart AND :periodEnd',
      ExpressionAttributeValues: {
        ':deviceId': deviceId,
        ':periodStart': periodStart,
        ':periodEnd': periodEnd,
      },
      ScanIndexForward: true,
    })
  );

  return (Items ?? []) as StateChangeRecord[];
}

function calculateDurations(
  periodStart: number,
  periodEnd: number,
  initialStateRecord: StateChangeRecord | null,
  stateChanges: StateChangeRecord[]
): ElectricityStats {
  // If no prior record and no changes in period, we have no data
  if (!initialStateRecord && stateChanges.length === 0) {
    return { hoursOn: 0, hoursOff: 0, isComplete: false };
  }

  // Determine if we have complete coverage (data from before the period started)
  const isComplete = initialStateRecord !== null;

  // Start from periodStart if we have prior data, otherwise from first change
  const effectiveStart = isComplete ? periodStart : stateChanges[0].createdAt;
  const initialState: DeviceState = initialStateRecord?.state ?? stateChanges[0].state;

  let msOn = 0;
  let msOff = 0;
  let currentState = initialState;
  let lastTimestamp = effectiveStart;

  for (const change of stateChanges) {
    // Skip changes that happened before our effective start
    if (change.createdAt <= effectiveStart) {
      currentState = change.state;
      continue;
    }

    const duration = change.createdAt - lastTimestamp;

    if (currentState === 'ON') {
      msOn += duration;
    } else {
      msOff += duration;
    }

    currentState = change.state;
    lastTimestamp = change.createdAt;
  }

  // Account for time from last change to period end
  const finalDuration = periodEnd - lastTimestamp;
  if (currentState === 'ON') {
    msOn += finalDuration;
  } else {
    msOff += finalDuration;
  }

  return {
    hoursOn: msOn / (1000 * 60 * 60),
    hoursOff: msOff / (1000 * 60 * 60),
    isComplete,
  };
}

export async function getElectricityStats(
  deviceId: string,
  periodStart: number,
  periodEnd: number
): Promise<ElectricityStats> {
  const [initialStateRecord, stateChanges] = await Promise.all([
    getInitialState(deviceId, periodStart),
    getStateChangesInPeriod(deviceId, periodStart, periodEnd),
  ]);

  return calculateDurations(periodStart, periodEnd, initialStateRecord, stateChanges);
}
