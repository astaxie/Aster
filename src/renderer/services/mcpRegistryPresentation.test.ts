import { describe, expect, test, vi } from 'vitest';

import { AgentId } from '../../shared/agent/constants';
import { AsterMail } from '../../shared/asterMail/constants';
import { AppleApp } from '../../shared/mcp/appleApps';
import { asterMailEntry, qichachaEntry, selectMarketplaceRegistry } from '../data/mcpRegistry';
import type { McpRegistryEntry, McpServerConfig } from '../types/mcp';
import { McpRegistryEntryKind } from '../types/mcp';
import { i18nService } from './i18n';
import { matchesMarketplaceQuery } from './marketplace';
import {
  buildInstalledMcpItems,
  getConnectorPrompt,
  getConnectorSearchText,
  getEnabledAgentMcpServers,
  getRegistryEntryDisplayName,
  getRegistryEntryLocalizedDescription,
} from './mcpRegistryPresentation';

function registryEntry(id: string, overrides: Partial<McpRegistryEntry> = {}): McpRegistryEntry {
  return {
    id,
    name: id,
    descriptionKey: '',
    category: 'developer',
    categoryKey: '',
    transportType: 'stdio',
    command: 'npx',
    defaultArgs: [],
    ...overrides,
  };
}

function server(id: string, registryId?: string): McpServerConfig {
  return {
    id,
    name: id,
    description: '',
    enabled: true,
    transportType: 'http',
    url: `https://example.com/${id}`,
    isBuiltIn: Boolean(registryId),
    registryId,
    createdAt: 1,
    updatedAt: 1,
  };
}

describe('curated connector marketplace', () => {
  test('starts Mac app examples on the main agent and keeps existing connector prompts intact', () => {
    const text = 'Use the connector.\nSummarize today.';
    for (const id of Object.values(AppleApp)) {
      expect(getConnectorPrompt(registryEntry(id), 'Summarize today.', 'Use the connector.'))
        .toEqual({ text, agentId: AgentId.Main });
    }
    expect(getConnectorPrompt(asterMailEntry, 'Summarize today.', 'Use the connector.')).toBe(text);
    const skill = registryEntry('connector-feishu', { transportType: 'skill' });
    expect(getConnectorPrompt(skill, 'Summarize today.', 'Use the connector.'))
      .toEqual({ text: 'Summarize today.', skillId: skill.id });
  });

  test('includes enabled Apple connectors only in the main agent’s capabilities on Mac', () => {
    const global = server('custom');
    const apps = Object.values(AppleApp).map(id => server(id, id));
    const servers = [global, ...apps, { ...server('disabled'), enabled: false }];
    vi.stubGlobal('window', { aster: { platform: 'darwin' } });
    try {
      expect(getEnabledAgentMcpServers(servers, true)).toEqual([global, ...apps]);
      expect(getEnabledAgentMcpServers(servers, false)).toEqual([global]);
      vi.stubGlobal('window', { aster: { platform: 'win32' } });
      expect(getEnabledAgentMcpServers(servers, true)).toEqual([global]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('hides installed Mac apps on unsupported platforms while preserving other records', () => {
    const servers = [server('custom'), server('local', AppleApp.Mail)];
    expect(buildInstalledMcpItems(servers, []).map(item => item.id)).toEqual(['custom']);
    expect(buildInstalledMcpItems(servers, [registryEntry(AppleApp.Mail)]).map(item => item.id))
      .toEqual(['custom', 'local']);
  });

  test('puts Aster Mail before the bundled providers for a legacy catalog', () => {
    expect(selectMarketplaceRegistry().map(entry => entry.id)).toEqual([
      AsterMail.RegistryId, 'tdx', 'connector-wecom', 'connector-feishu', 'connector-dingtalk', 'connector-github', 'notion-oauth', 'pkulaw', 'baidu-drive',
      'tencent-map', 'baidu-maps', 'canva', 'tushare', 'edgeone-pages',
      'tencent-docs', 'qq-mail', 'tencent-survey', 'tencent-weiyun', 'lexiang',
      'flomo', 'getnote', 'cnki-edu', 'qingflow', 'tianyancha',
      'qixinhuiyan', 'neodata', 'westock', 'morningstar',
    ]);
    expect(selectMarketplaceRegistry(undefined, true)[3]).toBe(qichachaEntry);
    expect(selectMarketplaceRegistry([])).toEqual([]);
  });

  test('applies listing switches and stable numeric order to all providers in either environment', () => {
    const feishu = { id: 'connector-feishu', name: 'Feishu', transportType: 'skill', category: 'productivity' };
    const mail = { id: AsterMail.RegistryId, sortOrder: 20 };
    const qcc = { id: qichachaEntry.id, name: 'QCC', transportType: 'http', category: 'data-api', sortOrder: 5 };
    for (const testMode of [true, false]) {
      expect(selectMarketplaceRegistry([feishu, mail, qcc], testMode)).toEqual([
        qichachaEntry, asterMailEntry, expect.objectContaining({ id: feishu.id }),
      ]);
      expect(selectMarketplaceRegistry([mail, { ...qcc, sortOrder: 20 }], testMode)).toEqual([asterMailEntry, qichachaEntry]);
      expect(selectMarketplaceRegistry([mail, qcc, feishu].map(entry => ({ ...entry, enabled: false })), testMode)).toEqual([]);
      expect(selectMarketplaceRegistry([{ ...feishu, enabled: true }], testMode).map(entry => entry.id)).toEqual([feishu.id]);
    }
    expect(selectMarketplaceRegistry([feishu], true).map(entry => entry.id)).toEqual([asterMailEntry.id, feishu.id, qichachaEntry.id]);
  });

  test('keeps only supported providers in published order and uses their bundled icons', () => {
    const feishu = { id: 'connector-feishu', name: 'Feishu', category: 'productivity', transportType: 'skill', icon: 'old.png' };
    const github = { ...feishu, id: 'connector-github', name: 'GitHub' };
    const retired = { ...feishu, id: 'tavily', transportType: 'stdio' };
    const mail = { ...feishu, id: AsterMail.RegistryId, transportType: 'http' };
    const result = selectMarketplaceRegistry([github, retired, mail, feishu, github]);
    expect(result[0]).toMatchObject({
      transportType: 'http', connector: { auth: 'oauth', url: 'https://api.githubcopilot.com/mcp/' },
    });
    expect(result.map(entry => [entry.id, entry.icon])).toEqual([
      ['connector-github', 'connector-icons/connector-github.png'],
      [AsterMail.RegistryId, 'email.svg'],
      ['connector-feishu', 'connector-icons/connector-feishu.png'],
    ]);
  });
});

describe('connector search', () => {
  test('matches every term across IDs, names, descriptions and examples in both languages', () => {
    const entry = registryEntry('geo-provider', {
      name: 'Atlas', name_zh: '地图',
      description_zh: '路线规划', description_en: 'Driving directions',
      connector: { examples_zh: ['查附近的加油站'], examples_en: ['Compare commute times'] },
    });
    const text = getConnectorSearchText(entry, i18nService);
    expect(matchesMarketplaceQuery(text, '  加油站  GEO-provider 地图  driving   ')).toBe(true);
    expect(matchesMarketplaceQuery(text, 'COMMUTE 路线 atlas')).toBe(true);
    expect(matchesMarketplaceQuery(text, '地图 missing')).toBe(false);
    expect(matchesMarketplaceQuery(text, '  ')).toBe(true);
  });

  test('includes both translations for connectors with local description keys', () => {
    const text = getConnectorSearchText(qichachaEntry, i18nService);
    expect(matchesMarketplaceQuery(text, '知识产权 executive')).toBe(true);
  });

  test('finds installed aliases and group members even when their listing is unavailable', () => {
    const first = { ...server('first', 'legacy'), name: '工作邮箱' };
    const second = { ...server('second', 'legacy'), description: 'Calendar integration' };
    const text = getConnectorSearchText(undefined, i18nService, [first, second]);
    expect(matchesMarketplaceQuery(text, 'legacy 日历')).toBe(false);
    expect(matchesMarketplaceQuery(text, 'legacy first 邮箱 Calendar')).toBe(true);
    const installed = getConnectorSearchText(asterMailEntry, i18nService, [first]);
    expect(matchesMarketplaceQuery(installed, '工作邮箱 unread')).toBe(true);
  });

  test('excludes endpoints, credentials, command arguments and URLs inside descriptions', () => {
    const entry = registryEntry('custom', {
      command: 'private-command', defaultArgs: ['private-argument'],
      connector: { url: 'https://private-endpoint.test/' },
    });
    const config = {
      ...server('local'), description: '资料 https://private-link.test/，可搜索',
      url: 'https://private-server.test/', headers: { Authorization: 'private-bearer' },
      tokenValues: { key: 'private-token' }, env: { KEY: 'private-env' },
    };
    const text = getConnectorSearchText(entry, i18nService, [config]);
    expect(matchesMarketplaceQuery(text, '资料 可搜索')).toBe(true);
    expect(matchesMarketplaceQuery(text, 'private')).toBe(false);
  });
});

describe('buildInstalledMcpItems', () => {
  test('groups servers for registry entries declared as bundles', () => {
    const bundle = registryEntry('bundle', { kind: McpRegistryEntryKind.Bundle });
    const items = buildInstalledMcpItems([server('one', 'bundle')], [bundle]);

    expect(items).toEqual([expect.objectContaining({
      kind: 'registryGroup',
      registryId: 'bundle',
      servers: [expect.objectContaining({ id: 'one' })],
    })]);
  });

  test('infers a group from multiple historical records with the same registry id', () => {
    const items = buildInstalledMcpItems([
      server('first'),
      server('bundle-one', 'bundle'),
      server('bundle-two', 'bundle'),
      server('last'),
    ], []);

    expect(items.map(item => item.id)).toEqual(['first', 'bundle', 'last']);
    expect(items[1]).toEqual(expect.objectContaining({
      kind: 'registryGroup',
      servers: [
        expect.objectContaining({ id: 'bundle-one' }),
        expect.objectContaining({ id: 'bundle-two' }),
      ],
    }));
  });

  test('keeps an ordinary single registry server as an individual item', () => {
    const single = registryEntry('single');
    const items = buildInstalledMcpItems([server('one', 'single')], [single]);

    expect(items).toEqual([expect.objectContaining({ kind: 'server', id: 'one' })]);
  });
});


describe('localized registry text', () => {
  test('uses the Chinese name in zh and the plain name in en', () => {
    const entry = registryEntry('amap', { name: 'Amap Maps', name_zh: '高德地图' });
    expect(getRegistryEntryDisplayName(entry, 'zh')).toBe('高德地图');
    expect(getRegistryEntryDisplayName(entry, 'en')).toBe('Amap Maps');
  });

  test('falls back to the plain name when no Chinese name is published', () => {
    const legacy = registryEntry('amap', { name: 'Amap Maps' });
    expect(getRegistryEntryDisplayName(legacy, 'zh')).toBe('Amap Maps');
  });

  test('ignores a blank Chinese name', () => {
    const entry = registryEntry('amap', { name: 'Amap Maps', name_zh: '   ' });
    expect(getRegistryEntryDisplayName(entry, 'zh')).toBe('Amap Maps');
  });

  test('resolves descriptions from the per-language pair', () => {
    const entry = registryEntry('amap', { description_zh: '地图服务', description_en: 'Maps' });
    expect(getRegistryEntryLocalizedDescription(entry, 'zh')).toBe('地图服务');
    expect(getRegistryEntryLocalizedDescription(entry, 'en')).toBe('Maps');
    expect(getRegistryEntryLocalizedDescription(registryEntry('x'), 'zh')).toBe('');
  });

  test('falls back to the other language when one description is missing', () => {
    const zhOnly = registryEntry('amap', { description_zh: '地图服务' });
    expect(getRegistryEntryLocalizedDescription(zhOnly, 'en')).toBe('地图服务');
  });
});
