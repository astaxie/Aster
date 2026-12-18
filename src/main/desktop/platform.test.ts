import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, test, vi } from 'vitest';

import { AgentBrowserPartition } from '../../shared/browserWebAccess/constants';
import { LegacyDesktop } from '../../shared/migration/legacyDesktop';
import { DB_FILENAME, LEGACY_DATABASE_FILE } from '../appConstants';
import { app, preserveLegacyWebViewStorage } from './app';
import { dialog, nativeImage, protocol, safeStorage, session } from './platform';
import { incoming, request, send } from './transport';

vi.mock('./transport', async () => {
  const { EventEmitter } = await import('node:events');
  return { incoming: new EventEmitter(), send: vi.fn(), request: vi.fn() };
});
vi.mock('@napi-rs/keyring', () => ({
  Entry: class {
    getSecret(): number[] { return Array.from({ length: 32 }, (_, i) => i); }
  },
}));

describe('GPUI native desktop bridges', () => {
  test('round trips BGRA pixels through PNG and crops at native coordinates', () => {
    const pixels = Buffer.from([255, 0, 0, 255, 0, 0, 255, 255]);
    const image = nativeImage.createFromBitmap(pixels, { width: 2, height: 1 });
    const decoded = nativeImage.createFromDataURL(image.toDataURL());
    expect(decoded.toBitmap()).toEqual(pixels);
    expect(decoded.crop({ x: 1, y: 0, width: 1, height: 1 }).toRGBA()).toEqual(Buffer.from([255, 0, 0, 255]));
    expect(decoded.resize({ width: 8 }).getSize()).toEqual({ width: 8, height: 4 });
    expect(nativeImage.createFromBuffer(Buffer.from('invalid image')).isEmpty()).toBe(true);
  });

  test('rejects tampered records and randomizes the nonce', () => {
    const first = safeStorage.encryptString('测试');
    expect(safeStorage.decryptString(first)).toBe('测试');
    expect(first).not.toEqual(safeStorage.encryptString('测试'));
    first[first.length - 1] ^= 1;
    expect(() => safeStorage.decryptString(first)).toThrow();
  });

  test('denies requests on isolated partitions until the callback permits them', async () => {
    const isolated = session.fromPartition('preview');
    isolated.webRequest.onBeforeRequest(({ url }, done) => done({ cancel: !url.startsWith('blob:') }));
    expect(session.fromPartition('preview')).toBe(isolated);
    expect(isolated.webRequest.allows('blob:ok')).toBe(true);
    await expect(isolated.fetch('https://example.invalid/')).rejects.toThrow('blocked');
    expect(session.defaultSession.webRequest.allows('https://example.invalid/')).toBe(true);
  });

  test('only an in-place upgrade keeps the previous WebView origin across restarts', () => {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-webview-'));
    const directory = path.join(profile, 'lock');
    try {
      fs.mkdirSync(directory);
      expect(preserveLegacyWebViewStorage(profile, directory)).toBe(false);
      fs.writeFileSync(path.join(profile, LEGACY_DATABASE_FILE), '');
      expect(preserveLegacyWebViewStorage(profile, directory)).toBe(true);
      fs.renameSync(path.join(profile, LEGACY_DATABASE_FILE), path.join(profile, DB_FILENAME));
      expect(preserveLegacyWebViewStorage(profile, directory)).toBe(true);
      expect(preserveLegacyWebViewStorage(profile, profile)).toBe(false);
    } finally {
      fs.rmSync(profile, { recursive: true, force: true });
    }
  });

  test('web views and cache clearing reuse the account-specific browser data store across upgrades', async ({ onTestFinished }) => {
    const storage = vi.spyOn(app, 'usesLegacyWebViewStorage', 'get').mockReturnValue(true);
    onTestFinished(() => storage.mockRestore());
    const first = session.fromPartition(`${AgentBrowserPartition.Default}-alice`);
    const second = session.fromPartition(`${AgentBrowserPartition.Default}-bob`);
    expect(first.nativePartition).toBe(`persist:${LegacyDesktop.ShortId}-agent-browser-alice`);
    expect(first.nativePartition).not.toBe(second.nativePartition);
    await first.clearCache();
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ partition: first.nativePartition }));
  });

  test('dispatches custom protocols only to the registered scheme', async () => {
    const scheme = 'test-preview';
    const handler = vi.fn(() => new Response('ok', { status: 206 }));
    expect(() => protocol.registerSchemesAsPrivileged([{ scheme, privileges: { bypassCSP: true } }])).toThrow();
    protocol.registerSchemesAsPrivileged([{ scheme, privileges: { secure: true } }]);
    protocol.handle(scheme, handler);
    incoming.emit('protocol', { scheme, url: `${scheme}://localhost/object`, request: 42 });
    await vi.waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({ request: 42, status: 206, body: 'b2s=' })));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('preserves cancel and multi-selection for native open dialogs', async () => {
    vi.mocked(request).mockResolvedValueOnce([]).mockResolvedValueOnce(['/a', '/b']);
    expect((await dialog.showOpenDialog({})).canceled).toBe(true);
    expect(await dialog.showOpenDialog({ properties: ['multiSelections'] })).toEqual({ canceled: false, filePaths: ['/a', '/b'] });
  });
});
