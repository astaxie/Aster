import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';

import { Entry } from '@napi-rs/keyring';

import { APP_NAME } from '../appConstants';

const VERSION = Buffer.from('LA1');
const NONCE_SIZE = 12;
const TAG_SIZE = 16;
const KEY_SIZE = 32;
let cachedKey: Buffer | undefined;

function key(): Buffer {
  if (cachedKey) return cachedKey;
  const entry = new Entry(`${APP_NAME} GPUI`, APP_NAME, { linux: { store: 'secret-service' } });
  const stored = entry.getSecret();
  const bytes = stored ? Buffer.from(stored) : randomBytes(KEY_SIZE);
  if (bytes.length !== KEY_SIZE) throw new Error('Invalid desktop encryption key');
  if (!stored) entry.setSecret(bytes);
  cachedKey = bytes;
  return bytes;
}

// Existing macOS installations use the Chromium v10 envelope in the Cowork database.
function readLegacyMacValue(data: Buffer): string {
  const password = new Entry(`${APP_NAME} Safe Storage`, APP_NAME).getPassword();
  if (!password) throw new Error('Original macOS application key unavailable');
  const legacyKey = pbkdf2Sync(password, 'saltysalt', 1003, 16, 'sha1');
  const decipher = createDecipheriv('aes-128-cbc', legacyKey, Buffer.alloc(16, 32));
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export const safeStorage = {
  getSelectedStorageBackend(): string {
    if (process.platform === 'linux') return 'secret-service';
    return process.platform === 'darwin' ? 'keychain' : 'credential-manager';
  },
  isEncryptionAvailable(): boolean {
    try { key(); return true; } catch { return false; }
  },
  encryptString(value: string): Buffer {
    const nonce = randomBytes(NONCE_SIZE);
    const cipher = createCipheriv('aes-256-gcm', key(), nonce);
    return Buffer.concat([VERSION, nonce, cipher.update(value, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  },
  decryptString(data: Buffer): string {
    const version = data.subarray(0, VERSION.length);
    if (process.platform === 'darwin' && version.toString('ascii') === 'v10') {
      return readLegacyMacValue(data.subarray(version.length));
    }
    const start = VERSION.length + NONCE_SIZE;
    if (!version.equals(VERSION) || data.length < start + TAG_SIZE) throw new Error('Unsupported encrypted record');
    const decipher = createDecipheriv('aes-256-gcm', key(), data.subarray(VERSION.length, start));
    decipher.setAuthTag(data.subarray(-TAG_SIZE));
    return Buffer.concat([decipher.update(data.subarray(start, -TAG_SIZE)), decipher.final()]).toString('utf8');
  },
};
