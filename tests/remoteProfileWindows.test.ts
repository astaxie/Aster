import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { build } from 'esbuild';
import { expect, test, vi } from 'vitest';

import { safeStorage } from '../src/main/desktop/storage';

// Neither the test process nor the isolated child accesses the user's keychain.
vi.mock('@napi-rs/keyring', () => ({
  Entry: class { getSecret() { return Buffer.alloc(32, 42); } },
}));

function exchange<T>(args: string[], input: object): Promise<T> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'], windowsHide: true,
      env: { ...process.env, NODE_PATH: path.resolve('node_modules') },
    });
    let reply: T | undefined;
    const timer = setTimeout(() => child.kill(), 20000);
    child.once('message', (value: T) => { reply = value; });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => {
      clearTimeout(timer);
      if (!code && reply !== undefined) resolve(reply);
      else reject(new Error('Isolated desktop profile exited without a reply'));
    });
    child.send(input, error => { if (error) child.kill(); });
  });
}

test('desktop storage round-trips synthetic data and reports unsupported Windows records', () => {
  const value = randomUUID();
  expect(safeStorage.decryptString(safeStorage.encryptString(value))).toBe(value);
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
  try {
    Object.defineProperty(process, 'platform', { value: 'win32' });
    expect(() => safeStorage.decryptString(Buffer.from('v10-synthetic-legacy-record'))).toThrow('Unsupported encrypted record');
  } finally {
    Object.defineProperty(process, 'platform', platform);
  }
});

test.runIf(process.platform === 'win32')('Windows desktop child reads new data and preserves unsupported legacy profile files', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'aster-native-probe-'));
  const profile = path.join(root, 'profile');
  const entry = path.join(root, 'resources', 'desktop-entry.cjs');
  const keyring = path.join(root, 'synthetic-keyring.cjs');
  const identity = JSON.stringify({ installationId: randomUUID(), databaseId: randomUUID(), deviceKey: randomBytes(32).toString('base64url') });
  try {
    await fs.mkdir(profile);
    await fs.mkdir(path.dirname(entry));
    await fs.copyFile('resources/desktop-entry.cjs', entry);
    await fs.writeFile(keyring, 'exports.Entry = class { getSecret() { return Buffer.alloc(32, 42); } };');
    await build({
      entryPoints: ['src/main/desktop/index.ts'], outfile: path.join(root, 'dist-desktop/index.js'),
      tsconfig: 'desktop-tsconfig.json', platform: 'node', bundle: true, packages: 'external',
      alias: { '@napi-rs/keyring': keyring },
    });
    const state = path.join(profile, 'Local State');
    const original = JSON.stringify({ os_crypt: { encrypted_key: 'synthetic-test-placeholder' } });
    await fs.writeFile(state, original);
    const probe = (bytes: Buffer) => exchange<{ match: boolean; values?: string[] }>(
      [entry, '--aster-remote-profile-check', '--user-data-dir=' + profile], { ciphertexts: [bytes.toString('base64')] });
    const match = await probe(safeStorage.encryptString(identity));
    expect(match.match).toBe(true);
    expect(JSON.parse(match.values![0])).toEqual(JSON.parse(identity));
    expect(await probe(Buffer.from('v10-synthetic-legacy-record'))).toEqual({ match: false });
    expect(await fs.readFile(state, 'utf8')).toBe(original);
  } finally { await fs.rm(root, { recursive: true, force: true, maxRetries: 3 }); }
}, 70000);
