import { describe, expect, test, vi } from 'vitest';

import { DshMcpTransport } from '../../shared/dshEngine/hostConstants';
import { APPLE_MCP_COMMAND, AppleApp, isAppleApp } from '../../shared/mcp/appleApps';
import { LegacyDesktop } from '../../shared/migration/legacyDesktop';
import { bundledMarketplace, selectMarketplaceRegistry } from '../data/mcpRegistry';
import { clearLegacyMcpMarketplaceCache } from './mcpMarketplaceCache';
import { buildAppleAppInstallData } from './mcpMarketplaceInstall';
import { getRegistryEntryExamples, getRegistryEntryRequiredKeyCount } from './mcpRegistryPresentation';

describe('local connector marketplace', () => {
  test('clears old remote listings in both environments and preserves user data', () => {
    const keys = new Set(['mcpMarketplaceCache.v1', 'mcpMarketplaceCache.v2:prod', 'mcpMarketplaceCache.v2:test', 'settings']);
    clearLegacyMcpMarketplaceCache({ localStorage: { removeItem: key => keys.delete(key) } });
    expect([...keys]).toEqual(['settings']);
  });

  test('can load the bundled catalog even with storage disabled', () => {
    const host = { get localStorage(): Storage { throw new Error('storage unavailable'); } };
    expect(() => clearLegacyMcpMarketplaceCache(host)).not.toThrow();
    expect(bundledMarketplace.registry.map(entry => entry.id)).toEqual([
      'aster-mail', 'connector-wecom', 'qichacha', 'connector-feishu', 'connector-dingtalk',
      'connector-github', 'notion-oauth', 'pkulaw', 'tencent-map', 'baidu-maps', 'canva', 'tushare', 'edgeone-pages',
      'tencent-docs', 'qq-mail', 'tencent-survey', 'tencent-weiyun', 'lexiang',
      'flomo', 'getnote', 'cnki-edu', 'qingflow', 'tianyancha',
      'qixinhuiyan', 'neodata', 'westock', 'morningstar',
    ]);
    const catalog = JSON.stringify(bundledMarketplace);
    expect(catalog.toLowerCase()).not.toContain(LegacyDesktop.Id);
    expect(catalog).not.toMatch(/https?:\/\/[^" ]+\.(?:zip|webp|png)\b/i);
  });

  test('keeps only trusted Mac app launch settings on first load and after catalog refresh', async () => {
    vi.stubGlobal('window', { aster: { platform: 'darwin' } });
    try {
      vi.resetModules();
      const { bundledMarketplace: local, selectMarketplaceRegistry: refresh } = await import('../data/mcpRegistry');
      const stale = { id: AppleApp.Mail, name: 'Stale', category: 'productivity', transportType: DshMcpTransport.Stdio, command: 'other' };
      for (const entries of [local.registry, refresh([]), refresh([stale, stale]), refresh(undefined, true)]) {
        const apps = entries.filter(entry => isAppleApp(entry.id));
        expect(apps.map(entry => entry.id)).toEqual(Object.values(AppleApp));
        for (const entry of apps) {
          if (!isAppleApp(entry.id)) throw new Error(entry.id);
          expect(entry.command).toBe(APPLE_MCP_COMMAND);
          expect(getRegistryEntryRequiredKeyCount(entry)).toBe(0);
          expect(getRegistryEntryExamples(entry, 'zh')[0]).toMatch(/[一-龥]/);
          expect(getRegistryEntryExamples(entry, 'en')[0]).toMatch(/^[A-Z]/);
          expect(buildAppleAppInstallData(entry.id, { name: entry.name, description: '' })).toEqual({
            name: entry.name, description: '', registryId: entry.id, isBuiltIn: true,
            transportType: DshMcpTransport.Stdio, command: APPLE_MCP_COMMAND, args: [entry.id],
          });
        }
      }
      vi.stubGlobal('window', { aster: { platform: 'win32' } });
      expect(refresh([stale])).toEqual([expect.objectContaining({ id: 'aster-mail' })]);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });

  test('uses local server definitions for listings that reference them by ID', () => {
    const id = 'connector-feishu';
    const server = { id, name: 'Feishu', category: 'productivity', transportType: 'skill', examples_zh: ['查找日程'] };
    const entries = selectMarketplaceRegistry([{ id, enabled: true }], false, [server]);
    expect(entries[0].connector?.examples_zh).toEqual(server.examples_zh);
  });
});
