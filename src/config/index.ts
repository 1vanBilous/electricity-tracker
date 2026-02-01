export const config = {
  devicesTableName: process.env.DEVICES_TABLE_NAME ?? 'electricity-tracker-devices',
  stateChangesTableName: process.env.STATE_CHANGES_TABLE_NAME ?? 'electricity-tracker-state-changes',
  encryptionKey: process.env.ENCRYPTION_KEY,
} as const;

export const constants = {
  defaultOfflineThreshold: 300_000, // 5 minutes
  encryption: {
    algorithm: 'aes-256-gcm' as const,
    ivLength: 12,
    authTagLength: 16,
    keyLength: 32,
  },
} as const;
