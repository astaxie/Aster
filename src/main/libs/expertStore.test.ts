import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { afterEach, describe, expect, test, vi } from 'vitest';

import { isRemoteExpertImageKey } from '../../shared/agent/avatar';
import { createExpertCatalogFixture } from '../../shared/agent/expertCatalogFixture';
import * as marketplace from '../marketplace/localCatalog';
import { ExpertStore } from './expertStore';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('bundled expert catalog', () => {
  test('loads local avatar files and resolves the tool archives with their advertised hashes in both languages', async () => {
    const store = new ExpertStore();
    const catalog = await store.getCatalog();
    expect(catalog.experts.length).toBeGreaterThan(0);
    const keys = store.getRemoteAvatarKeys()!;
    expect(keys.size).toBeGreaterThan(0);
    for (const [icon, key] of keys) {
      expect(icon).toMatch(/^marketplace\/experts\//u);
      expect((await readFile(path.join('public', icon))).length).toBeGreaterThan(0);
      expect(isRemoteExpertImageKey(key)).toBe(true);
    }
    for (const expert of catalog.experts) {
      for (const prompt of [expert.systemPrompt, expert.systemPromptEn]) {
        expect(prompt).not.toMatch(/https?:\/\/(?!cn\.bing\.com\/)|\{\{expertTools\}\}/iu);
        for (const [, file] of prompt.matchAll(/`([^`]+\/expert-tools\/[^`]+\.zip)`/gu)) {
          expect(path.isAbsolute(file)).toBe(true);
          expect(prompt).toContain(createHash('sha256').update(await readFile(file)).digest('hex'));
        }
      }
    }
  });

  test('shares local reads with desktop projection and retains the last validated catalog during edits', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const data = createExpertCatalogFixture();
    data.experts[0].icon = 'marketplace/experts/test.webp';
    const read = vi.spyOn(marketplace, 'readCatalogText').mockResolvedValue(JSON.stringify(data));
    const changed = vi.fn();
    const store = new ExpertStore({ onRemoteAvatarKeysChanged: changed });
    expect(store.getRemoteAvatarKeys()).toBeUndefined();
    expect(await Promise.all([store.getCatalog(), store.getCatalog()])).toEqual([data, data]);
    expect(read).toHaveBeenCalledTimes(1);
    const keys = store.getRemoteAvatarKeys();
    expect(keys?.has(data.experts[0].icon)).toBe(true);
    read.mockResolvedValueOnce('{');
    vi.advanceTimersByTime(300001);
    expect(await store.getCatalog()).toEqual(data);
    expect(store.getRemoteAvatarKeys()).toBe(keys);
    expect(changed).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30001);
    read.mockResolvedValueOnce(JSON.stringify(createExpertCatalogFixture()));
    await store.getCatalog();
    expect(store.getRemoteAvatarKeys()?.size).toBe(0);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  test('rejects absent or corrupt local catalogs on cold start and permits manual retry', async () => {
    const data = createExpertCatalogFixture();
    vi.spyOn(marketplace, 'readCatalogText').mockRejectedValueOnce(new Error('Missing'))
      .mockResolvedValueOnce(JSON.stringify({ ...data, schemaVersion: 99 }))
      .mockResolvedValueOnce(JSON.stringify(data));
    const store = new ExpertStore();
    await expect(store.getCatalog()).rejects.toThrow('Missing');
    await expect(store.getCatalog()).rejects.toThrow('Unsupported');
    await expect(store.getCatalog()).resolves.toEqual(data);
  });
});
